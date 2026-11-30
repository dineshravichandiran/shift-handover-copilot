import { describe, expect, it } from 'vitest';
import { briefFromNotes, isDueSoon, isEmpty, SECTION_IDS, type SectionId } from '../src/engine';

const sectionOf = (text: string, ticket: string): SectionId | undefined =>
  SECTION_IDS.find((id) => briefFromNotes(text).sections[id].some((e) => e.ticket === ticket));

const tickets = (text: string, id: SectionId, now?: string) =>
  briefFromNotes(text, { now }).sections[id].map((e) => e.ticket);

describe('Requirement 3: prioritised brief', () => {
  it('R3.1 puts an open P1 or P2 thread in Act first', () => {
    expect(sectionOf('INC-1 P1 down', 'INC-1')).toBe('actFirst');
    expect(sectionOf('INC-2 SEV2 slow', 'INC-2')).toBe('actFirst');
  });

  it('R3.1 uses the most severe level across the thread', () => {
    expect(sectionOf('INC-1 P3 slow\nINC-1 P1 down', 'INC-1')).toBe('actFirst');
  });

  it('R3.2 puts a lower severity thread that needs action in Do this shift', () => {
    expect(sectionOf('INC-1 P3 please confirm the fix', 'INC-1')).toBe('doThisShift');
  });

  it('R3.2 puts a lower severity thread with a deadline in Do this shift', () => {
    expect(sectionOf('INC-1 P4 cert renewal by 09:00', 'INC-1')).toBe('doThisShift');
  });

  it('R3.3 puts any other open thread in Keep an eye on', () => {
    expect(sectionOf('INC-1 P3 elevated error rate', 'INC-1')).toBe('watch');
    expect(sectionOf('INC-2 queue looks odd', 'INC-2')).toBe('watch');
  });

  it('R3.4 puts a resolved thread in Resolved, even a P1', () => {
    expect(sectionOf('INC-1 P1 down\nINC-1 resolved', 'INC-1')).toBe('resolved');
  });

  it('R3.5 puts a line with no ticket, no severity and no task in FYI', () => {
    const brief = briefFromNotes('the east wing wifi is flaky');
    expect(brief.sections.fyi).toHaveLength(1);
  });

  it('R3.5 does not hide an untracked task or severity line in FYI', () => {
    expect(briefFromNotes('please check the backup job').sections.doThisShift).toHaveLength(1);
    expect(briefFromNotes('P2 something is wrong').sections.actFirst).toHaveLength(1);
  });

  it('R3.5 puts a ticketless line with a deadline in Do this shift, not FYI', () => {
    const brief = briefFromNotes('Vendor reply by 06:00');
    expect(brief.sections.fyi).toHaveLength(0);
    expect(brief.sections.doThisShift).toHaveLength(1);
    expect(brief.sections.doThisShift[0].due).toBe('06:00');
  });

  it('R2.4 keeps a critical thread in Act first when it is "not fully resolved"', () => {
    const brief = briefFromNotes('INC-1 P1 down\nINC-1 resolved\nINC-1 not fully resolved');
    expect(brief.sections.actFirst.map((e) => e.ticket)).toEqual(['INC-1']);
    expect(brief.sections.resolved).toHaveLength(0);
  });

  it('R3.6 places every thread in exactly one section', () => {
    const brief = briefFromNotes('INC-1 P1 a\nCS-2 b\nINC-1 resolved\nnote\nCHG-3 P4 by 10:00\nplease call');
    const placed = SECTION_IDS.flatMap((id) => brief.sections[id].map((e) => e.key));
    expect(new Set(placed).size).toBe(placed.length);
    expect(placed).toHaveLength(brief.stats.total);
    expect(brief.stats.total).toBe(5);
  });

  it('R3.7 orders by severity first', () => {
    expect(tickets('INC-1 P2 a\nINC-2 P1 b', 'actFirst')).toEqual(['INC-2', 'INC-1']);
  });

  it('R3.7 then by earliest deadline, with deadlines before no deadline', () => {
    expect(tickets('INC-1 P1 a\nINC-2 P1 b by 08:00\nINC-3 P1 c by 06:00', 'actFirst')).toEqual([
      'INC-3',
      'INC-2',
      'INC-1',
    ]);
  });

  it('R3.7 then by note order', () => {
    expect(tickets('INC-5 P1 a\nINC-4 P1 b\nINC-6 P1 c', 'actFirst')).toEqual(['INC-5', 'INC-4', 'INC-6']);
  });

  it('R3.7 orders deadlines from the current time when it is set', () => {
    const notes = 'INC-1 P1 a by 01:00\nINC-2 P1 b by 23:30';
    expect(tickets(notes, 'actFirst', '23:00')).toEqual(['INC-2', 'INC-1']);
  });

  it('R3.8 flags an open thread due within two hours', () => {
    const brief = briefFromNotes('INC-1 P1 a by 06:00', { now: '04:30' });
    expect(brief.sections.actFirst[0].dueSoon).toBe(true);
  });

  it('R3.8 includes exactly two hours and excludes more', () => {
    expect(isDueSoon('06:00', '04:00')).toBe(true);
    expect(isDueSoon('06:01', '04:00')).toBe(false);
  });

  it('R3.8 works across midnight', () => {
    expect(isDueSoon('00:45', '23:30')).toBe(true);
    expect(isDueSoon('00:30', '22:00')).toBe(false);
  });

  it('R3.8 needs a current time and ignores resolved threads', () => {
    expect(briefFromNotes('INC-1 P1 a by 06:00').sections.actFirst[0].dueSoon).toBe(false);
    expect(isDueSoon('06:00', '')).toBe(false);
    const resolved = briefFromNotes('INC-1 P1 a by 06:00\nINC-1 resolved', { now: '05:00' });
    expect(resolved.sections.resolved[0].dueSoon).toBe(false);
  });

  it('R3.9 shows a one-line headline with the counts', () => {
    const brief = briefFromNotes(
      'INC-1 P1 down\nINC-2 P2 slow\nINC-3 P3 please confirm\nINC-4 P3 watching\nINC-5 resolved\nnote',
    );
    expect(brief.stats).toMatchObject({ open: 4, p1: 1, p2: 1, needAction: 3, resolved: 1 });
    expect(brief.headline).toBe('4 open, 1 P1, 1 P2, 3 need action, 1 resolved');
    expect(brief.headline).not.toContain('\n');
  });

  it('R3.9 says so when there is nothing to hand over', () => {
    const brief = briefFromNotes('');
    expect(isEmpty(brief)).toBe(true);
    expect(brief.headline).toBe('Nothing to hand over yet.');
  });

  it('uses the shift title or a default label', () => {
    expect(briefFromNotes('x', { shiftLabel: '  Night A ' }).shiftLabel).toBe('Night A');
    expect(briefFromNotes('x').shiftLabel).toBe('Shift handover');
  });
});
