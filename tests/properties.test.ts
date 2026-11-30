import fc from 'fast-check';
import { describe, it } from 'vitest';
import { expect } from 'vitest';
import {
  SECTION_IDS,
  buildBrief,
  buildThreads,
  briefFromNotes,
  parseNotes,
  renderMarkdown,
  renderSlack,
} from '../src/engine';

const PREFIXES = ['INC', 'CS', 'CASE', 'TKT', 'REQ', 'CHG'] as const;
const ticketArb = fc
  .tuple(fc.constantFrom(...PREFIXES), fc.integer({ min: 1, max: 99999 }))
  .map(([prefix, n]) => `${prefix}-${n}`);
const severityArb = fc.constantFrom('P1', 'P2', 'P3', 'P4', 'SEV1', 'SEV2', 'SEV3', 'SEV4');
const clockArb = fc
  .tuple(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 }))
  .map(([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
const wordArb = fc.constantFrom(
  'db slow',
  'please confirm',
  'resolved',
  'not resolved',
  'reopened',
  'fixed',
  'investigating',
  'just noting',
  'needs a call',
);

/** A line built from known parts, so the expected ticket is known. */
const structuredArb = fc
  .record({
    time: fc.option(clockArb, { nil: null }),
    ticket: ticketArb,
    severity: fc.option(severityArb, { nil: null }),
    due: fc.option(clockArb, { nil: null }),
    word: wordArb,
  })
  .map((p) => ({
    ticket: p.ticket,
    text: [p.time, p.ticket, p.severity, p.word, p.due ? `by ${p.due}` : null].filter(Boolean).join(' '),
  }));

const looseLineArb = fc.oneof(fc.string(), fc.string({ unit: 'binary' }), wordArb);
const notesArb = fc
  .array(fc.oneof(looseLineArb, structuredArb.map((s) => s.text)), { maxLength: 15 })
  .map((lines) => lines.join('\n'));
const nowArb = fc.option(clockArb, { nil: null });

describe('Correctness properties', () => {
  it('P1 parseNotes never throws and returns one item per non-blank line', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string({ unit: 'binary' }), notesArb), (text) => {
        const expected = text.split(/\r\n|\r|\n/).filter((line) => line.trim() !== '').length;
        expect(parseNotes(text)).toHaveLength(expected);
      }),
    );
  });

  it('P2 every ticket in the input appears in exactly one thread', () => {
    fc.assert(
      fc.property(fc.array(structuredArb, { maxLength: 15 }), (lines) => {
        const threads = buildThreads(parseNotes(lines.map((l) => l.text).join('\n')));
        for (const ticket of new Set(lines.map((l) => l.ticket))) {
          expect(threads.filter((t) => t.ticket === ticket)).toHaveLength(1);
        }
        const updates = threads.reduce((sum, t) => sum + t.updates.length, 0);
        expect(updates).toBe(lines.length);
      }),
    );
  });

  it('P3 every thread lands in exactly one section', () => {
    fc.assert(
      fc.property(notesArb, nowArb, (text, now) => {
        const threads = buildThreads(parseNotes(text));
        const brief = buildBrief(threads, { now });
        for (const thread of threads) {
          const hits = SECTION_IDS.filter((id) => brief.sections[id].some((e) => e.key === thread.key));
          expect(hits).toHaveLength(1);
        }
        const placed = SECTION_IDS.reduce((sum, id) => sum + brief.sections[id].length, 0);
        expect(placed).toBe(threads.length);
      }),
    );
  });

  it('P4 an open P1/P2 thread is never outside Act first', () => {
    fc.assert(
      fc.property(notesArb, nowArb, (text, now) => {
        const threads = buildThreads(parseNotes(text));
        const brief = buildBrief(threads, { now });
        const urgent = threads.filter((t) => t.status === 'open' && t.severity !== null && t.severity <= 2);
        for (const thread of urgent) {
          expect(brief.sections.actFirst.some((e) => e.key === thread.key)).toBe(true);
        }
      }),
    );
  });

  it('P5 appending "<ticket> resolved" always resolves that ticket', () => {
    fc.assert(
      fc.property(notesArb, ticketArb, (text, ticket) => {
        const brief = briefFromNotes(`${text}\n${ticket} resolved`);
        expect(brief.sections.resolved.some((e) => e.ticket === ticket)).toBe(true);
        const open = [...brief.sections.actFirst, ...brief.sections.doThisShift, ...brief.sections.watch];
        expect(open.some((e) => e.ticket === ticket)).toBe(false);
      }),
    );
  });

  it('P6 a thread severity equals the minimum severity across its lines', () => {
    const lineArb = fc.record({
      severity: fc.option(fc.integer({ min: 1, max: 4 }), { nil: null }),
      style: fc.constantFrom('P', 'SEV'),
      word: wordArb,
    });
    fc.assert(
      fc.property(ticketArb, fc.array(lineArb, { minLength: 1, maxLength: 10 }), (ticket, lines) => {
        const text = lines
          .map((l) => `${ticket} ${l.severity === null ? '' : `${l.style}${l.severity}`} ${l.word}`)
          .join('\n');
        const [thread] = buildThreads(parseNotes(text));
        const levels = lines.flatMap((l) => (l.severity === null ? [] : [l.severity]));
        expect(thread.severity).toBe(levels.length > 0 ? Math.min(...levels) : null);
      }),
    );
  });

  it('P7 buildBrief is deterministic and the Markdown mentions every open ticket', () => {
    fc.assert(
      fc.property(notesArb, nowArb, fc.string(), (text, now, label) => {
        const options = { now, shiftLabel: label };
        const first = briefFromNotes(text, options);
        expect(briefFromNotes(text, options)).toEqual(first);
        const markdown = renderMarkdown(first);
        const slack = renderSlack(first);
        const open = [...first.sections.actFirst, ...first.sections.doThisShift, ...first.sections.watch];
        for (const entry of open) {
          if (entry.ticket !== null) {
            expect(markdown).toContain(entry.ticket);
            expect(slack).toContain(entry.ticket);
          }
        }
      }),
    );
  });
});
