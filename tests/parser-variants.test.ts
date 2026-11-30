import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  briefFromNotes,
  buildThreads,
  isDueSoon,
  parseClock,
  parseLine,
  parseNotes,
  parsePreviousHandover,
  renderMarkdown,
  renderSlack,
} from '../src/engine';

describe('Task 3: severity forms', () => {
  it.each([
    ['P-1 outage', 1],
    ['p-2 slow', 2],
    ['P-3 elevated', 3],
    ['P-4 cosmetic', 4],
    ['Sev 2 degraded', 2],
    ['sev-3 queue', 3],
    ['SEV 4 typo', 4],
    ['Sev 1 down', 1],
    ['Priority 1 down', 1],
    ['priority 2 slow', 2],
    ['PRIORITY: 3 queue', 3],
    ['Priority-4 later', 4],
    ['P-3 raised to Priority 1', 1],
    ['Sev 2 and P-4', 2],
    ['P1 outage', 1],
    ['sev4 cosmetic', 4],
  ])('R1.4 "%s" has severity %s', (text, level) => {
    expect(parseLine(text, 1).severity).toBe(level);
  });

  it.each([
    'P-5 not a level',
    'P-0 not a level',
    'Sev 9 not a level',
    'Priority 12 not a level',
    'Priority 0 not a level',
    'P - 1 spaced hyphen',
    'Prio 1 abbreviation',
    'TCP-1 handshake',
    'HTTP-2 enabled',
    'sev 12 hosts',
  ])('R1.4 "%s" has no severity', (text) => {
    expect(parseLine(text, 1).severity).toBeNull();
  });

  it.each([
    ['Priority 1 INC-1 db down', 'db down'],
    ['P-2 INC-2 api slow', 'api slow'],
    ['Sev 3 INC-3 queue backed up', 'queue backed up'],
    ['INC-4 Priority: 2 login', 'login'],
  ])('keeps the subject clean for "%s"', (text, subject) => {
    expect(parseLine(text, 1).subject).toBe(subject);
  });
});

describe('Task 3: leading 12-hour and 24-hour times', () => {
  it.each([
    ['3:05pm db slow', '15:05', 'db slow'],
    ['3:05 PM db slow', '15:05', 'db slow'],
    ['03:05pm db slow', '15:05', 'db slow'],
    ['11:59pm backup', '23:59', 'backup'],
    ['11:59 a.m. backup', '11:59', 'backup'],
    ['12:00am cron ran', '00:00', 'cron ran'],
    ['12:30 AM cron ran', '00:30', 'cron ran'],
    ['12:00pm lunch', '12:00', 'lunch'],
    ['12:59 p.m. lunch', '12:59', 'lunch'],
    ['1:00am early', '01:00', 'early'],
    ['9:30 am - INC-5 db', '09:30', 'INC-5 db'],
    ['10:30 amount of requests', '10:30', 'amount of requests'],
    ['05:30 a bridge flapped', '05:30', 'a bridge flapped'],
    ['22:05 db slow', '22:05', 'db slow'],
    ['9:30 backup', '09:30', 'backup'],
    ['0:15 night job', '00:15', 'night job'],
    ['12:30 noon check', '12:30', 'noon check'],
    ['23:59 last call', '23:59', 'last call'],
  ])('R1.2 "%s" has time %s and summary "%s"', (text, time, summary) => {
    const item = parseLine(text, 1);
    expect(item.time).toBe(time);
    expect(item.summary).toBe(summary);
  });

  it.each([
    '13:05pm too late for 12-hour',
    '13:05 am too late for 12-hour',
    '0:30am no hour zero in 12-hour',
    '00:30 pm no hour zero in 12-hour',
    '12:60pm bad minutes',
    '3:60pm bad minutes',
    '3:5pm one-digit minutes',
    '3pm no minutes',
    '3:05p half a suffix',
    '3:05pmx glued letter',
    '3:05amount glued word',
    '3:05 a.m.x glued letter',
    '24:00 not a time',
    '99:99 not a time',
    '25:00pm not a time',
    '103:05pm three-digit hour',
    '10:305 three-digit minutes',
  ])('R1.2 rejects "%s" and keeps it in the summary', (text) => {
    const item = parseLine(text, 1);
    expect(item.time).toBeNull();
    expect(item.summary).toBe(text);
  });

  it('R1.2 only reads a time at the start of the line', () => {
    expect(parseLine('check at 3:05pm please', 1).time).toBeNull();
  });

  it('R1.2 converts every valid 12-hour time', () => {
    const meridiems = ['am', 'pm', 'AM', 'PM', 'a.m.', 'p.m.', 'Am'];
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 0, max: 59 }),
        fc.constantFrom(...meridiems),
        fc.boolean(),
        fc.boolean(),
        (hours, minutes, meridiem, padHour, spaced) => {
          const hourText = padHour ? String(hours).padStart(2, '0') : String(hours);
          const text = `${hourText}:${String(minutes).padStart(2, '0')}${spaced ? ' ' : ''}${meridiem} note`;
          const isPm = meridiem.toLowerCase().startsWith('p');
          const expected = (hours % 12) + (isPm ? 12 : 0);
          const item = parseLine(text, 1);
          expect(item.time).toBe(`${String(expected).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`);
          expect(item.summary).toBe('note');
        },
      ),
    );
  });

  it('R1.2 never reads a 24-hour hour above 12 as a 12-hour time', () => {
    fc.assert(
      fc.property(
        fc.oneof(fc.integer({ min: 13, max: 23 }), fc.constant(0)),
        fc.integer({ min: 0, max: 59 }),
        fc.constantFrom('am', 'pm', ' AM', ' PM'),
        (hours, minutes, meridiem) => {
          const text = `${hours}:${String(minutes).padStart(2, '0')}${meridiem} note`;
          expect(parseLine(text, 1).time).toBeNull();
        },
      ),
    );
  });

  it('keeps the current-time input strictly 24-hour', () => {
    expect(parseClock('15:05')).toBe(905);
    expect(parseClock('3:05pm')).toBeNull();
    expect(parseClock('3:05 PM')).toBeNull();
    expect(parseClock('12:00am')).toBeNull();
  });
});

describe('Task 3: deadlines with am/pm', () => {
  it.each([
    ['INC-1 by 6:30pm', '18:30'],
    ['INC-1 by 6:30 PM', '18:30'],
    ['INC-1 by 12:00am', '00:00'],
    ['INC-1 by 12:15 pm', '12:15'],
    ['INC-1 by 9:15 a.m.', '09:15'],
    ['INC-1 by 11:59pm.', '23:59'],
    ['INC-1 by 06:30', '06:30'],
    ['INC-1 by 6:30', '06:30'],
    ['INC-1 by 23:45', '23:45'],
    ['INC-1 by 0:00', '00:00'],
  ])('R1.5 "%s" has deadline %s', (text, due) => {
    expect(parseLine(text, 1).due).toBe(due);
  });

  it.each([
    'INC-1 by 13:00pm',
    'INC-1 by 0:30am',
    'INC-1 by 6:5pm',
    'INC-1 by 6pm',
    'INC-1 by 6:30p',
    'INC-1 by 6:30pmx',
    'INC-1 by 25:00',
    'INC-1 by 12:60am',
  ])('R1.5 "%s" has no deadline', (text) => {
    expect(parseLine(text, 1).due).toBeNull();
  });

  it('takes the first valid deadline when an invalid one comes first', () => {
    expect(parseLine('INC-1 by 13:00pm, then by 5:00pm', 1).due).toBe('17:00');
  });

  it('removes the deadline from the subject', () => {
    expect(parseLine('INC-1 sign off by 6:30pm', 1).subject).toBe('sign off');
  });

  it('flags a 12-hour deadline as due soon against the 24-hour current time', () => {
    const brief = briefFromNotes('INC-1 P1 api down by 6:30pm', { now: '17:00' });
    expect(brief.sections.actFirst[0].due).toBe('18:30');
    expect(brief.sections.actFirst[0].dueSoon).toBe(true);
    expect(isDueSoon('18:30', '15:00')).toBe(false);
    expect(isDueSoon('18:30', '5:00pm')).toBe(false);
  });
});

describe('Task 3: customers', () => {
  it.each([
    ['[Marlow Freight] [Quillon Labs] INC-1 down', ['Marlow Freight', 'Quillon Labs']],
    ['INC-1 [Marlow Freight] down [Quillon Labs]', ['Marlow Freight', 'Quillon Labs']],
    ['[A] [a] x', ['A']],
    ['[ ] [A] x', ['A']],
    ['[] x', []],
    ['[Marlow Freight] checkout slow', ['Marlow Freight']],
    ['cust: Marlow Freight', ['Marlow Freight']],
    ['CUST : Marlow Freight.', ['Marlow Freight']],
    ['Cust: Marlow Freight, @mira investigating', ['Marlow Freight']],
    ['INC-1 P1 cust: Marlow Freight - api down', ['Marlow Freight']],
    ['cust: Marlow Freight P1 api down', ['Marlow Freight']],
    ['cust: Marlow Freight INC-5 down', ['Marlow Freight']],
    ['cust: Bluebird Bakery by 07:30', ['Bluebird Bakery']],
    ['cust: Quillon Labs @mira', ['Quillon Labs']],
    ['cust: Quillon Labs (EU)', ['Quillon Labs']],
    ['cust: A; cust: B', ['A', 'B']],
    ['[A] and cust: B', ['A', 'B']],
    ['cust: B and [A]', ['B and', 'A']],
    ['cust: A | cust: a', ['A']],
    ['cust:', []],
    ['cust: , x', []],
    ['discust: x', []],
    ['customer: x', []],
    ['nothing here', []],
  ])('R1.5 "%s" has customers %j', (text, customers) => {
    const item = parseLine(text, 1);
    expect(item.customers).toEqual(customers);
    expect(item.customer).toBe(customers[0] ?? null);
  });

  it.each([
    ['[A] [B] INC-1 P1 cust: C @mira api down by 06:00', 'api down'],
    ['[Marlow Freight] INC-4821 P1 API timeouts @mira by 06:00', 'API timeouts'],
    ['INC-1 cust: Marlow Freight - api down', 'api down'],
    ['cust: Marlow Freight P1 INC-2 api down', 'api down'],
    ['3:05pm [A] [B] INC-1 Priority 1 api down by 6:30pm', 'api down'],
  ])('keeps the subject clean for "%s"', (text, subject) => {
    expect(parseLine(text, 1).subject).toBe(subject);
  });

  it('merges customers across a thread without repeats and keeps the newest as customer', () => {
    const [thread] = buildThreads(parseNotes('INC-1 [A] [B] down\nINC-1 [b] [C] update\nINC-1 more news'));
    expect(thread.customers).toEqual(['A', 'B', 'C']);
    expect(thread.customer).toBe('b');
  });

  it('shows every customer in the Markdown and Slack output', () => {
    const brief = briefFromNotes('INC-1 P1 api down [Marlow Freight] [Quillon Labs] cust: Bluebird Bakery, @mira');
    for (const output of [renderMarkdown(brief), renderSlack(brief)]) {
      expect(output).toContain('Marlow Freight / Quillon Labs / Bluebird Bakery');
    }
  });
});

describe('Task 3: robustness with very large input', () => {
  const MANY = 300_000;

  it('R1.4 one very long line with many severity tokens does not throw and keeps the minimum', () => {
    const line = `INC-1 ${'P3 '.repeat(MANY)}Priority 2 ${'Sev 4 '.repeat(10)}api slow`;
    expect(() => parseNotes(line)).not.toThrow();
    const [item] = parseNotes(line);
    expect(item.severity).toBe(2);
    expect(item.ticket).toBe('INC-1');
  });

  it('R1.4 a very long line keeps a most severe token at the very start or very end', () => {
    expect(parseLine(`P1 ${'P4 '.repeat(MANY)}`, 1).severity).toBe(1);
    expect(parseLine(`${'P4 '.repeat(MANY)}P1`, 1).severity).toBe(1);
  });

  it('R1.4 a very long line with no valid level still has no severity', () => {
    expect(parseLine(`INC-1 ${'P9 '.repeat(MANY)}`, 1).severity).toBeNull();
  });

  it('R2.2 a thread with a very large number of updates keeps the most severe level', () => {
    const base = parseLine('INC-1 P3 slow', 1);
    const items = Array.from({ length: MANY }, (_, i) => ({ ...base, line: i + 1 }));
    items[MANY - 1] = { ...base, line: MANY, severity: 1 };
    const [thread] = buildThreads(items);
    expect(thread.updates).toHaveLength(MANY);
    expect(thread.severity).toBe(1);
  });

  it('R2.2 a thread with a very large number of updates and no levels has no severity', () => {
    const base = parseLine('INC-1 slow', 1);
    const items = Array.from({ length: MANY }, (_, i) => ({ ...base, line: i + 1 }));
    expect(buildThreads(items)[0].severity).toBeNull();
  });
});

describe('Task 3: carry-over and parser safety', () => {
  it('still round-trips tickets that use the new forms', () => {
    const brief = briefFromNotes(
      '3:05pm [A] [B] INC-1 Priority 1 down\n4:00pm CS-2 Sev 3 slow cust: C\n5:00pm REQ-3 resolved',
    );
    expect(parsePreviousHandover(renderMarkdown(brief))).toEqual(['INC-1', 'CS-2']);
  });

  it('reads hand-written previous-handover bullets that use the new severity forms', () => {
    const markdown = [
      '## Act first',
      '- Priority 1 \u00b7 INC-9 api',
      '- Sev 2 INC-8 db',
      '- P-1 INC-7 queue',
      '- sev-3: CS-6 login',
    ].join('\n');
    expect(parsePreviousHandover(markdown)).toEqual(['INC-9', 'INC-8', 'INC-7', 'CS-6']);
  });

  it('property 1 holds for lines built from the new patterns', () => {
    const fragments = [
      '3:05pm', '13:05pm', '12:00am', '3:5pm', '3pm', 'cust:', 'cust: A, B', '[A]', '[', ']', 'Priority 1',
      'Priority', 'Sev 2', 'Sev', 'P-', 'P-1', 'by 6:30pm', 'by', '@', 'INC-1', 'x', '\u0000', '\u00b7',
    ];
    const lineArb = fc.array(fc.constantFrom(...fragments), { maxLength: 6 }).map((parts) => parts.join(' '));
    fc.assert(
      fc.property(fc.array(fc.oneof(lineArb, fc.string()), { maxLength: 12 }), (lines) => {
        const text = lines.join('\n');
        const expected = text.split(/\r\n|\r|\n/).filter((line) => line.trim() !== '').length;
        expect(parseNotes(text)).toHaveLength(expected);
      }),
    );
  });
});
