import { describe, expect, it } from 'vitest';
import { SAMPLE_NOTES, SAMPLE_TITLE, briefFromNotes, parseNotes } from '../src/engine';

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
