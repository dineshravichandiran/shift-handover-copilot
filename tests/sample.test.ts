import { describe, expect, it } from 'vitest';
import {
  SAMPLE_NOTES,
  SAMPLE_NOW,
  SAMPLE_PREVIOUS,
  SAMPLE_TITLE,
  briefFromNotes,
  parseNotes,
  parsePreviousHandover,
} from '../src/engine';

const FICTIONAL_CUSTOMERS = ['Marlow Freight', 'Bluebird Bakery', 'Quillon Labs'];
const FICTIONAL_PEOPLE = ['mira', 'tomas', 'priya'];

describe('Requirement 5.4: fictional sample', () => {
  const items = parseNotes(SAMPLE_NOTES);

  it('R5.4 uses only invented customers and people', () => {
    for (const item of items) {
      if (item.customer) expect(FICTIONAL_CUSTOMERS).toContain(item.customer);
      if (item.owner) expect(FICTIONAL_PEOPLE).toContain(item.owner);
    }
  });

  it('R5.4 contains no URLs, email addresses or phone numbers', () => {
    const text = `${SAMPLE_TITLE}\n${SAMPLE_NOTES}`;
    expect(text).not.toMatch(/https?:|www\.|[\w.]+@[\w.]+\.\w+|\+?\d[\d ()-]{8,}/i);
  });

  it('R5.4 the previous handover also uses only invented customers, people and tickets', () => {
    const owners = [...SAMPLE_PREVIOUS.matchAll(/@(\w+)/g)].map((m) => m[1]);
    expect(owners.length).toBeGreaterThan(0);
    for (const owner of owners) expect(FICTIONAL_PEOPLE).toContain(owner);
    const customers = [...SAMPLE_PREVIOUS.matchAll(/\(([A-Z][\w ]+?)[,)]/g)].map((m) => m[1]);
    for (const customer of customers) expect(FICTIONAL_CUSTOMERS).toContain(customer);
    expect(SAMPLE_PREVIOUS).not.toMatch(/https?:|www\.|[\w.]+@[\w.]+\.\w+|\+?\d[\d ()-]{8,}/i);
  });

  it('Task 4 ties the previous handover to Tuesday evening', () => {
    expect(SAMPLE_PREVIOUS.split('\n')[0]).toBe('# Tuesday evening shift');
    expect(SAMPLE_PREVIOUS).not.toMatch(/Monday/);
    expect(SAMPLE_TITLE).toBe('Night shift: Tuesday into Wednesday');
  });

  it('Task 4 starts the sample clock at 04:59 and gives INC-4821 a 02:00 update', () => {
    expect(SAMPLE_NOW).toBe('04:59');
    const updates = items.filter((item) => item.ticket === 'INC-4821');
    expect(updates.map((item) => item.time)).toEqual(['22:05', '23:15', '02:00']);
    expect(updates[updates.length - 1].time).toBe('02:00');
  });

  it('Task 4 turns INC-4821 stale at exactly 05:00 and not at 04:59', () => {
    const staleTickets = (now: string) =>
      Object.values(briefFromNotes(SAMPLE_NOTES, { now }).sections)
        .flat()
        .filter((entry) => entry.stale)
        .map((entry) => entry.ticket)
        .sort();
    expect(staleTickets('04:59')).toEqual(['CHG-3302', 'TKT-7755']);
    expect(staleTickets('05:00')).toEqual(['CHG-3302', 'INC-4821', 'TKT-7755']);
    expect(staleTickets(SAMPLE_NOW)).toEqual(staleTickets('04:59'));
  });

  it('Task 4 keeps INC-4821 due soon and carried over at the sample clock', () => {
    const brief = briefFromNotes(SAMPLE_NOTES, { now: SAMPLE_NOW, previousOpen: parsePreviousHandover(SAMPLE_PREVIOUS) });
    const entry = brief.sections.actFirst.find((e) => e.ticket === 'INC-4821');
    expect(entry).toMatchObject({ severity: 1, dueSoon: true, carriedOver: true, stale: false, lastTime: '02:00' });
  });

  it('shows every section so the demo is useful', () => {
    const brief = briefFromNotes(SAMPLE_NOTES, { now: '05:00' });
    expect(brief.sections.actFirst.length).toBeGreaterThan(0);
    expect(brief.sections.doThisShift.length).toBeGreaterThan(0);
    expect(brief.sections.watch.length).toBeGreaterThan(0);
    expect(brief.sections.resolved.length).toBeGreaterThan(0);
    expect(brief.sections.fyi.length).toBeGreaterThan(0);
    expect(brief.sections.actFirst.some((e) => e.dueSoon)).toBe(true);
  });
});
