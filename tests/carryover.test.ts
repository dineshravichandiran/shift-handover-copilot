import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  SAMPLE_NOTES,
  SAMPLE_PREVIOUS,
  SECTION_IDS,
  briefFromNotes,
  parsePreviousHandover,
  renderMarkdown,
  renderSlack,
  type Brief,
} from '../src/engine';

const allEntries = (brief: Brief) => SECTION_IDS.flatMap((id) => brief.sections[id]);
const carried = (brief: Brief) => allEntries(brief).filter((e) => e.carriedOver).map((e) => e.ticket);
const withoutCarried = (brief: Brief) =>
  JSON.parse(JSON.stringify(brief, (key, value: unknown) => (key === 'carriedOver' ? undefined : value))) as unknown;

describe('Task 2: parsePreviousHandover', () => {
  it('reads open tickets from Act first, Do this shift and Keep an eye on', () => {
    const markdown = [
      '# Night A',
      '',
      '## Act first',
      '- **P1 \u00b7 INC-1** db down',
      '',
      '## Do this shift',
      '- **REQ-2** confirm accounts',
      '',
      '## Keep an eye on',
      '- **P4 \u00b7 TKT-3** printer',
    ].join('\n');
    expect(parsePreviousHandover(markdown)).toEqual(['INC-1', 'REQ-2', 'TKT-3']);
  });

  it('ignores Resolved and FYI sections', () => {
    const markdown = [
      '## Act first',
      '- **P1 \u00b7 INC-1** still down',
      '## Resolved',
      '- **P2 \u00b7 INC-2** fixed',
      '## FYI',
      '- **CS-3** a note',
      '## Keep an eye on',
      '- **CHG-4** window',
    ].join('\n');
    expect(parsePreviousHandover(markdown)).toEqual(['INC-1', 'CHG-4']);
  });

  it('identifies an item by its own ticket, not by tickets in its description', () => {
    const markdown = [
      '## Act first',
      '- **P1 \u00b7 INC-1** blocked by CS-2 and INC-3 (Marlow Freight) Latest: see CHG-9.',
    ].join('\n');
    expect(parsePreviousHandover(markdown)).toEqual(['INC-1']);
  });

  it('does not take a ticket from an item that has none of its own', () => {
    const markdown = [
      '## Act first',
      '- **P2** check the vendor, related to INC-5',
      '- see INC-6 for details',
      '- remember REQ-7',
      '## Do this shift',
      '- please call about CS-8',
    ].join('\n');
    expect(parsePreviousHandover(markdown)).toEqual([]);
  });

  it('accepts hand-written bullets that start with their ticket', () => {
    const markdown = ['## Act first', '- INC-1 db down, see CS-2', '* P2 \u00b7 cs 22 slow', '+ SEV1 INC#5 api'].join('\n');
    expect(parsePreviousHandover(markdown)).toEqual(['INC-1', 'CS-22', 'INC-5']);
  });

  it('ignores tickets outside bullets and outside open sections', () => {
    const markdown = ['INC-1 before any heading', '- **INC-2** before any heading', '## Act first', 'INC-3 plain text'].join(
      '\n',
    );
    expect(parsePreviousHandover(markdown)).toEqual([]);
  });

  it('only opens a section for a level 2 heading, so a shift title cannot open one', () => {
    const markdown = ['# Act first', '- **INC-1** under a title', '### Act first', '- **INC-2** too deep'].join('\n');
    expect(parsePreviousHandover(markdown)).toEqual([]);
  });

  it('ends an open section at any other heading and can reopen later', () => {
    const markdown = ['## Act first', '- **INC-1** a', '## Notes', '- **INC-2** b', '## Keep an eye on', '- **INC-3** c'].join(
      '\n',
    );
    expect(parsePreviousHandover(markdown)).toEqual(['INC-1', 'INC-3']);
  });

  it('accepts heading case, counts and CRLF line breaks', () => {
    const markdown = '## ACT FIRST (2)\r\n- **INC-1** a\r\n\r\n## keep an eye on\r\n- **INC-2** b\r\n';
    expect(parsePreviousHandover(markdown)).toEqual(['INC-1', 'INC-2']);
  });

  it('lists a ticket once', () => {
    expect(parsePreviousHandover('## Act first\n- **INC-1** a\n## Keep an eye on\n- **inc 1** b')).toEqual(['INC-1']);
  });

  it('returns nothing for empty, blank or unrelated text', () => {
    expect(parsePreviousHandover('')).toEqual([]);
    expect(parsePreviousHandover('  \n\t\n')).toEqual([]);
    expect(parsePreviousHandover('just some words about INC-1\n- a bullet')).toEqual([]);
  });

  it('reads the fictional sample previous handover', () => {
    expect(parsePreviousHandover(SAMPLE_PREVIOUS)).toEqual(['INC-4821', 'REQ-2088', 'TKT-7755']);
  });
});

describe('Task 2: carried over in the brief', () => {
  const previous = '## Act first\n- **P1 \u00b7 INC-1** a\n## Keep an eye on\n- **CS-2** b\n## Resolved\n- **CHG-3** c';

  it('marks current threads whose ticket was open at the start of the shift', () => {
    const brief = briefFromNotes('INC-1 P1 still down\nCS-2 watching\nCHG-3 P2 again\nREQ-4 new', {
      previousOpen: parsePreviousHandover(previous),
    });
    expect(carried(brief)).toEqual(['INC-1', 'CS-2']);
  });

  it('does not mark a ticket that was resolved in the previous handover', () => {
    const brief = briefFromNotes('CHG-3 P2 again', { previousOpen: parsePreviousHandover(previous) });
    expect(carried(brief)).toEqual([]);
  });

  it('does not mark a ticket that is only mentioned in a description', () => {
    const text = '## Act first\n- **P1 \u00b7 INC-1** blocked by CS-9';
    const brief = briefFromNotes('INC-1 P1 down\nCS-9 P3 slow', { previousOpen: parsePreviousHandover(text) });
    expect(carried(brief)).toEqual(['INC-1']);
  });

  it('keeps status, priority, metadata, sections and order exactly as without a previous handover', () => {
    const notes = [
      '08:00 INC-1 P3 slow @mira by 12:30',
      '09:00 INC-1 P1 down [Marlow Freight]',
      '09:30 CS-2 please confirm',
      '10:00 CS-2 resolved',
      '10:30 CHG-5 P2 patch by 14:00',
      'a plain reminder',
    ].join('\n');
    const options = { now: '12:00', shiftLabel: 'Night A' };
    const plain = briefFromNotes(notes, options);
    const marked = briefFromNotes(notes, { ...options, previousOpen: ['INC-1', 'CS-2', 'CHG-5'] });
    expect(withoutCarried(marked)).toEqual(withoutCarried(plain));
    expect(carried(marked)).toEqual(['INC-1', 'CHG-5', 'CS-2']);
  });

  it('marks a carried ticket that has since been resolved, and keeps it resolved', () => {
    const brief = briefFromNotes('INC-1 resolved', { previousOpen: ['INC-1'] });
    expect(brief.sections.resolved[0]).toMatchObject({ ticket: 'INC-1', status: 'resolved', carriedOver: true });
  });

  it('marks nothing for an empty previous handover or none at all', () => {
    expect(carried(briefFromNotes('INC-1 P1 down', { previousOpen: parsePreviousHandover('') }))).toEqual([]);
    expect(carried(briefFromNotes('INC-1 P1 down'))).toEqual([]);
  });

  it('never marks a line without a ticket', () => {
    expect(carried(briefFromNotes('P1 something odd\nplain note', { previousOpen: ['INC-1'] }))).toEqual([]);
  });

  it('carries the fictional sample into the sample shift', () => {
    const brief = briefFromNotes(SAMPLE_NOTES, { now: '05:00', previousOpen: parsePreviousHandover(SAMPLE_PREVIOUS) });
    expect(carried(brief).sort()).toEqual(['INC-4821', 'REQ-2088', 'TKT-7755']);
    const byTicket = new Map(allEntries(brief).map((e) => [e.ticket, e]));
    expect(byTicket.get('CHG-3302')?.carriedOver).toBe(false);
    expect(byTicket.get('CS-1190')?.carriedOver).toBe(false);
  });

  it('shows Carried over in the Markdown and Slack output and still round-trips', () => {
    const brief = briefFromNotes('INC-1 P1 still down\nCS-2 note', { previousOpen: ['INC-1'] });
    expect(renderMarkdown(brief)).toContain('CARRIED OVER');
    expect(renderSlack(brief)).toContain('CARRIED OVER');
    expect(parsePreviousHandover(renderMarkdown(brief))).toEqual(['INC-1', 'CS-2']);
  });
});

describe('Task 2: property', () => {
  const ticketArb = fc
    .tuple(fc.constantFrom('INC', 'CS', 'CASE', 'TKT', 'REQ', 'CHG'), fc.integer({ min: 1, max: 99999 }))
    .map(([prefix, n]) => `${prefix}-${n}`);
  const clockArb = fc
    .tuple(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 }))
    .map(([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  const wordArb = fc.constantFrom('db slow', 'please confirm', 'resolved', 'not resolved', 'reopened', 'fixed', 'just noting');
  const structuredArb = fc
    .record({
      ticket: ticketArb,
      mention: fc.option(ticketArb, { nil: null }),
      severity: fc.option(fc.constantFrom('P1', 'P2', 'P3', 'P4'), { nil: null }),
      due: fc.option(clockArb, { nil: null }),
      word: wordArb,
    })
    .map((p) => [p.ticket, p.severity, p.word, p.due ? `by ${p.due}` : null, p.mention ? `see ${p.mention}` : null]
        .filter(Boolean)
        .join(' '),
    );
  const notesArb = (lineArb: fc.Arbitrary<string>) =>
    fc.array(lineArb, { maxLength: 15 }).map((lines) => lines.join('\n'));

  const openTickets = (brief: Brief): string[] =>
    [...brief.sections.actFirst, ...brief.sections.doThisShift, ...brief.sections.watch].flatMap((e) =>
      e.ticket === null ? [] : [e.ticket],
    );

  it('parse(renderMarkdown(brief)) finds every open ticket of brief', () => {
    const lineArb = fc.oneof(fc.string(), structuredArb);
    fc.assert(
      fc.property(
        notesArb(lineArb),
        fc.option(clockArb, { nil: null }),
        fc.string(),
        fc.array(ticketArb, { maxLength: 5 }),
        (text, now, shiftLabel, previousOpen) => {
          const brief = briefFromNotes(text, { now, shiftLabel, previousOpen });
          const found = new Set(parsePreviousHandover(renderMarkdown(brief)));
          for (const ticket of openTickets(brief)) expect(found.has(ticket)).toBe(true);
        },
      ),
    );
  });

  it('finds exactly the open tickets, never a resolved one', () => {
    fc.assert(
      fc.property(notesArb(structuredArb), (text) => {
        const brief = briefFromNotes(text);
        const found = parsePreviousHandover(renderMarkdown(brief)).sort();
        expect(found).toEqual([...new Set(openTickets(brief))].sort());
      }),
    );
  });

  it('a ticket mentioned only in a description is never found', () => {
    fc.assert(
      fc.property(ticketArb, ticketArb, (own, mentioned) => {
        fc.pre(own !== mentioned);
        const markdown = `## Act first\n- **P1 \u00b7 ${own}** blocked by ${mentioned}\n`;
        expect(parsePreviousHandover(markdown)).toEqual([own]);
      }),
    );
  });
});
