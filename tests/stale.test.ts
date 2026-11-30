import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SECTION_IDS, briefFromNotes, isStale, renderMarkdown, renderSlack } from '../src/engine';

const entries = (text: string, now?: string | null) => {
  const brief = briefFromNotes(text, { now });
  return SECTION_IDS.flatMap((id) => brief.sections[id]);
};
const staleTickets = (text: string, now?: string | null) =>
  entries(text, now)
    .filter((e) => e.stale)
    .map((e) => e.ticket);

describe('Task 1: isStale boundary', () => {
  it.each([
    ['10:00', '12:59', false],
    ['10:00', '13:00', true],
    ['10:00', '13:01', true],
    ['10:00', '10:00', false],
    ['10:00', '10:01', false],
  ])('last update %s, now %s -> stale %s', (last, now, expected) => {
    expect(isStale(last, now)).toBe(expected);
  });

  it.each([
    ['23:00', '01:59', false],
    ['23:00', '02:00', true],
    ['22:30', '01:29', false],
    ['22:30', '01:30', true],
    ['23:59', '00:00', false],
    ['23:59', '02:58', false],
    ['23:59', '02:59', true],
    ['00:00', '02:59', false],
    ['00:00', '03:00', true],
  ])('across midnight: last update %s, now %s -> stale %s', (last, now, expected) => {
    expect(isStale(last, now)).toBe(expected);
  });

  it('is not stale without a last update time', () => {
    expect(isStale(null, '12:00')).toBe(false);
  });

  it('is not stale without a valid current time', () => {
    expect(isStale('08:00', null)).toBe(false);
    expect(isStale('08:00', undefined)).toBe(false);
    expect(isStale('08:00', '')).toBe(false);
    expect(isStale('08:00', '99:99')).toBe(false);
  });
});

describe('Task 1: stale flag in the brief', () => {
  it('flags an open thread exactly 180 minutes after its last update, not 179', () => {
    expect(staleTickets('09:00 INC-1 P3 slow', '11:59')).toEqual([]);
    expect(staleTickets('09:00 INC-1 P3 slow', '12:00')).toEqual(['INC-1']);
  });

  it('flags across midnight at exactly 180 minutes', () => {
    expect(staleTickets('23:00 INC-1 P2 down', '01:59')).toEqual([]);
    expect(staleTickets('23:00 INC-1 P2 down', '02:00')).toEqual(['INC-1']);
  });

  it('uses the last recorded update of the thread', () => {
    const notes = '06:00 INC-1 P1 down\n10:30 INC-1 still failing';
    expect(staleTickets(notes, '12:00')).toEqual([]);
    expect(staleTickets(notes, '13:30')).toEqual(['INC-1']);
  });

  it('falls back to the last line that has a time', () => {
    expect(staleTickets('08:00 INC-1 P1 down\nINC-1 still failing', '12:00')).toEqual(['INC-1']);
  });

  it('flags a reopened thread from its last update', () => {
    const notes = '01:00 INC-1 P1 down\n02:00 INC-1 resolved\n09:00 INC-1 reopened';
    expect(staleTickets(notes, '11:59')).toEqual([]);
    expect(staleTickets(notes, '12:00')).toEqual(['INC-1']);
  });

  it('never flags a resolved thread', () => {
    expect(staleTickets('01:00 INC-1 P1 down\n02:00 INC-1 resolved', '23:00')).toEqual([]);
  });

  it('never flags a thread without a time', () => {
    expect(staleTickets('INC-1 P1 down', '23:00')).toEqual([]);
  });

  it('never flags anything without a current time', () => {
    expect(staleTickets('01:00 INC-1 P1 down', null)).toEqual([]);
    expect(staleTickets('01:00 INC-1 P1 down', undefined)).toEqual([]);
    expect(staleTickets('01:00 INC-1 P1 down', '25:00')).toEqual([]);
  });

  it('does not flag an FYI line', () => {
    expect(staleTickets('01:00 the east wing wifi is flaky', '23:00')).toEqual([]);
  });

  it('keeps section placement, ordering and due-soon unchanged', () => {
    const notes = [
      '08:00 INC-1 P1 down by 12:30',
      '11:30 INC-2 P1 latency',
      '09:00 INC-3 P3 please confirm',
      '08:00 INC-4 P4 quiet',
    ].join('\n');
    const withNow = briefFromNotes(notes, { now: '12:00' });
    const keys = (b: typeof withNow) => SECTION_IDS.map((id) => b.sections[id].map((e) => e.key));
    const withoutNow = briefFromNotes(notes);
    expect(keys(withNow)).toEqual(keys(withoutNow));
    expect(withNow.sections.actFirst.map((e) => e.ticket)).toEqual(['INC-1', 'INC-2']);
    expect(withNow.sections.doThisShift.map((e) => e.ticket)).toEqual(['INC-3']);
    expect(withNow.sections.watch.map((e) => e.ticket)).toEqual(['INC-4']);
    const first = withNow.sections.actFirst[0];
    expect(first.stale).toBe(true);
    expect(first.dueSoon).toBe(true);
    expect(withNow.sections.actFirst[1].stale).toBe(false);
  });

  it('counts stale threads in the stats and the headline', () => {
    const brief = briefFromNotes('01:00 INC-1 P1 down\n01:30 INC-2 P3 slow\n11:00 INC-3 P2 slow\n02:00 INC-4 resolved', {
      now: '12:00',
    });
    expect(brief.stats.stale).toBe(2);
    expect(brief.headline).toBe('3 open, 1 P1, 1 P2, 2 need action, 1 resolved, 2 stale');
    expect(brief.headline).not.toContain('\n');
  });

  it('leaves the headline unchanged when nothing is stale', () => {
    const brief = briefFromNotes('11:00 INC-1 P1 down', { now: '12:00' });
    expect(brief.stats.stale).toBe(0);
    expect(brief.headline).toBe('1 open, 1 P1, 0 P2, 1 need action, 0 resolved');
  });

  it('marks stale threads in the Markdown and Slack output', () => {
    const brief = briefFromNotes('01:00 INC-1 P1 down', { now: '12:00' });
    expect(renderMarkdown(brief)).toContain('STALE');
    expect(renderSlack(brief)).toContain('STALE');
    expect(renderMarkdown(brief)).toContain('stale');
  });
});

describe('Task 1: property', () => {
  const clockText = (minutes: number): string =>
    `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  const minutesArb = fc.integer({ min: 0, max: 1439 });
  const tickets = fc.constantFrom('INC-1', 'CS-22', 'CHG-333');

  it('an open thread whose last update is within 3 hours is never stale', () => {
    fc.assert(
      fc.property(minutesArb, fc.integer({ min: 0, max: 179 }), tickets, (last, elapsed, ticket) => {
        const now = clockText((last + elapsed) % 1440);
        const brief = briefFromNotes(`${clockText(last)} ${ticket} P3 slow`, { now });
        for (const entry of SECTION_IDS.flatMap((id) => brief.sections[id])) {
          expect(entry.stale).toBe(false);
        }
        expect(brief.stats.stale).toBe(0);
      }),
    );
  });

  it('an open thread 180 minutes or more after its last update is stale', () => {
    fc.assert(
      fc.property(minutesArb, fc.integer({ min: 180, max: 1439 }), tickets, (last, elapsed, ticket) => {
        const now = clockText((last + elapsed) % 1440);
        const brief = briefFromNotes(`${clockText(last)} ${ticket} P3 slow`, { now });
        expect(brief.stats.stale).toBe(1);
      }),
    );
  });

  it('a resolved thread is never stale', () => {
    fc.assert(
      fc.property(minutesArb, minutesArb, tickets, (last, now, ticket) => {
        const brief = briefFromNotes(`${clockText(last)} ${ticket} P1 down\n${clockText(last)} ${ticket} resolved`, {
          now: clockText(now),
        });
        expect(brief.stats.stale).toBe(0);
      }),
    );
  });
});
