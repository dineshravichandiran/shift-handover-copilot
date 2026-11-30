import { describe, expect, it } from 'vitest';
import { parseClock, parseLine, parseNotes } from '../src/engine';

describe('Requirement 1: parse free-text shift notes', () => {
  it('R1.1 creates one item per non-blank line', () => {
    const items = parseNotes('first\n\n   \nsecond\r\nthird\n');
    expect(items.map((i) => i.line)).toEqual([1, 4, 5]);
    expect(items).toHaveLength(3);
  });

  it('R1.1 returns nothing for empty or blank text', () => {
    expect(parseNotes('')).toEqual([]);
    expect(parseNotes('  \n\t\n')).toEqual([]);
  });

  it('R1.2 records a leading 24-hour time and removes it from the summary', () => {
    const item = parseLine('22:05 - database failover done', 1);
    expect(item.time).toBe('22:05');
    expect(item.summary).toBe('database failover done');
  });

  it('R1.2 pads single-digit hours', () => {
    expect(parseLine('9:30 backup finished', 1).time).toBe('09:30');
  });

  it('R1.2 does not treat an invalid time as a time (design: error handling)', () => {
    const item = parseLine('99:99 something odd', 1);
    expect(item.time).toBeNull();
    expect(item.summary).toBe('99:99 something odd');
    expect(parseLine('24:00 midnight', 1).time).toBeNull();
  });

  it('R1.2 only reads a time at the start of the line', () => {
    expect(parseLine('check at 10:30 please', 1).time).toBeNull();
  });

  it.each([
    ['INC-123 down', 'INC-123'],
    ['inc123 down', 'INC-123'],
    ['Inc 123 down', 'INC-123'],
    ['INC#123 down', 'INC-123'],
    ['see cs-9001', 'CS-9001'],
    ['CASE 77 opened', 'CASE-77'],
    ['tkt_55 pending', 'TKT-55'],
    ['REQ 2088 new accounts', 'REQ-2088'],
    ['chg-3302 window', 'CHG-3302'],
  ])('R1.3 normalises "%s" to %s', (text, expected) => {
    expect(parseLine(text, 1).ticket).toBe(expected);
  });

  it('R1.3 ignores words that only start like a prefix', () => {
    expect(parseLine('CSV 12 rows imported', 1).ticket).toBeNull();
  });

  it.each([
    ['P1 outage', 1],
    ['p3 slow', 3],
    ['SEV2 degraded', 2],
    ['sev4 cosmetic', 4],
  ])('R1.4 records severity from "%s"', (text, level) => {
    expect(parseLine(text, 1).severity).toBe(level);
  });

  it('R1.4 keeps the most severe level when a line has several', () => {
    expect(parseLine('P3 upgraded to P1', 1).severity).toBe(1);
  });

  it('R1.4 does not invent a severity', () => {
    expect(parseLine('P5 and SEV9 are not levels', 1).severity).toBeNull();
  });

  it('R1.5 records a bracketed name as customer', () => {
    expect(parseLine('[Marlow Freight] checkout slow', 1).customer).toBe('Marlow Freight');
  });

  it('R1.5 records @name as owner', () => {
    expect(parseLine('INC-1 @mira investigating', 1).owner).toBe('mira');
    expect(parseLine('INC-1 handed to @tomas.', 1).owner).toBe('tomas');
  });

  it('R1.5 records "by HH:MM" as deadline', () => {
    expect(parseLine('INC-1 needs sign off by 6:30', 1).due).toBe('06:30');
    expect(parseLine('INC-1 sign off by 25:00', 1).due).toBeNull();
  });

  it('R1.5 removes recognised parts from the subject', () => {
    const item = parseLine('22:05 [Marlow Freight] INC-4821 P1 API timeouts @mira by 06:00', 1);
    expect(item.subject).toBe('API timeouts');
  });

  it('R1.6 keeps a line with nothing recognisable and does not fail', () => {
    const item = parseLine('the kettle in the kitchen is broken', 7);
    expect(item).toMatchObject({
      line: 7,
      time: null,
      ticket: null,
      severity: null,
      customer: null,
      owner: null,
      due: null,
      status: null,
      action: false,
    });
    expect(item.subject).toBe('the kettle in the kitchen is broken');
  });

  it('R1.6 survives odd input', () => {
    expect(() => parseNotes('[]\n@\nby\n:::\n\u0000\n[')).not.toThrow();
  });

  it('parseClock accepts only valid 24-hour times', () => {
    expect(parseClock('00:00')).toBe(0);
    expect(parseClock('23:59')).toBe(1439);
    expect(parseClock('24:00')).toBeNull();
    expect(parseClock('nope')).toBeNull();
  });
});
