import type { NoteItem, Severity, Status } from './types';

const LINE_BREAK = /\r\n|\r|\n/;

/**
 * Severity word before the level digit: P1, P-1, SEV1, Sev 2, Sev-3, Priority 1, Priority: 2.
 * Shared with the previous-handover reader.
 */
export const SEVERITY_WORD = String.raw`(?:P-?|SEV[\s-]?|PRIORITY[\s:-]{0,2})`;

/**
 * HH:MM with an optional am/pm. Groups: 1 hours, 2 minutes, 3 "a" or "p".
 * Digits or letters may not touch either end, so "3:05p", "3:05pmx" and "10:305" never match.
 * A dotted "a.m." or "p.m." must end cleanly, otherwise the whole time is rejected, never half read.
 */
const CLOCK = String.raw`(\d{1,2}):(\d{2})(?!\d)(?:\s*([ap])\.?m(?:\.(?![A-Za-z0-9])|(?![A-Za-z0-9.])))?(?![A-Za-z0-9])(?!\s*[ap]\.m)`;

const TIME_AT_START = new RegExp(String.raw`^\s*${CLOCK}[\s:\u2013\u2014-]*`, 'i');
const DUE_BY = new RegExp(String.raw`\bby\s+${CLOCK}`, 'gi');
const TICKET = /\b(INC|CS|CASE|TKT|REQ|CHG)[\s#_-]{0,3}(\d+)\b/gi;
const SEVERITY = new RegExp(String.raw`\b${SEVERITY_WORD}([1-4])\b`, 'gi');
const CUSTOMER = /\[([^\]]*)\]/g;
const OWNER = /(?:^|[\s(,;])@([A-Za-z0-9_][A-Za-z0-9_.-]*)/g;

/** Where a "cust: name" value ends when no comma or similar delimiter does it first. */
const NAME_STOP = String.raw`\s[-\u2013\u2014]\s|\b(?:INC|CS|CASE|TKT|REQ|CHG)[\s#_-]{0,3}\d|\b${SEVERITY_WORD}[1-4]\b|\bby\s+\d{1,2}:\d{2}`;
const CUST_LABEL = new RegExp(String.raw`\bcust\s*:\s*((?:(?!${NAME_STOP})[^,;|()\[\]@\n])+)`, 'gi');

/** First matching rule wins, so negations come before the plain words. */
const STATUS_RULES: ReadonlyArray<readonly [RegExp, Status]> = [
  [/\b(?:not\s+(?:(?:yet|fully|completely|entirely|really|actually)\s+)*(?:resolved|fixed|closed|done)|unresolved|re-?opened|still\s+(?:failing|broken|open|down))\b/i, 'open'],
  [/\b(?:resolved|fixed|closed)\b/i, 'resolved'],
  [/\b(?:open|ongoing|investigating)\b/i, 'open'],
];

const ACTION_WORDS =
  /\b(?:todo|to-?do|action|needs?|must|please|pls|follow[\s-]?up|chase|confirm|escalate|verify|call|page|ping|check|review|approve|decide|decision)\b/i;

const pad2 = (n: number): string => String(n).padStart(2, '0');

/**
 * HH:MM in 24-hour form, or null when invalid.
 * With a meridiem ("a" or "p") the hour must be 1 to 12 (12am is 00, 12pm is 12).
 * Without one the hour must be 0 to 23.
 */
function toClock(hours: string, minutes: string, meridiem?: string): string | null {
  const h = Number(hours);
  const m = Number(minutes);
  if (m > 59) return null;
  if (!meridiem) return h <= 23 ? `${pad2(h)}:${pad2(m)}` : null;
  if (h < 1 || h > 12) return null;
  return `${pad2((h % 12) + (meridiem.toLowerCase() === 'p' ? 12 : 0))}:${pad2(m)}`;
}

/** Minutes after midnight for a valid 24-hour HH:MM string, else null. */
export function parseClock(text: string): number | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(text);
  if (!m) return null;
  const clock = toClock(m[1], m[2]);
  if (clock === null) return null;
  return Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
}

function splitTime(raw: string): { time: string | null; summary: string } {
  const m = TIME_AT_START.exec(raw);
  const time = m ? toClock(m[1], m[2], m[3]) : null;
  if (m && time) return { time, summary: raw.slice(m[0].length).trim() };
  return { time: null, summary: raw.trim() };
}

/** First ticket id in the text, normalised to PREFIX-NUMBER, or null. */
export function findTicket(text: string): string | null {
  const m = new RegExp(TICKET.source, 'i').exec(text);
  return m ? `${m[1].toUpperCase()}-${m[2]}` : null;
}

/** Most severe (lowest) level on the line. Iterates the matches so a very long line cannot overflow the stack. */
function findSeverity(text: string): Severity | null {
  let most: number | null = null;
  for (const m of text.matchAll(SEVERITY)) {
    const level = Number(m[1]);
    if (most === null || level < most) most = level;
  }
  return most as Severity | null;
}

interface NamePosition {
  index: number;
  name: string;
}

function bracketNames(text: string): NamePosition[] {
  return [...text.matchAll(CUSTOMER)].map((m) => ({ index: m.index ?? 0, name: m[1].trim() }));
}

function labelledNames(text: string): NamePosition[] {
  return [...text.matchAll(CUST_LABEL)].map((m) => ({
    index: m.index ?? 0,
    name: m[1].replace(/[\s.:]+$/, '').trim(),
  }));
}

/** Customers from [brackets] and "cust: name", in line order, without repeats. */
function findCustomers(text: string): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  const found = [...bracketNames(text), ...labelledNames(text)].sort((a, b) => a.index - b.index);
  for (const { name } of found) {
    const key = name.toLowerCase();
    if (name === '' || seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

function findOwner(text: string): string | null {
  const m = new RegExp(OWNER.source).exec(text);
  return m ? m[1].replace(/[.-]+$/, '') || null : null;
}

function findDue(text: string): string | null {
  for (const m of text.matchAll(DUE_BY)) {
    const clock = toClock(m[1], m[2], m[3]);
    if (clock) return clock;
  }
  return null;
}

function findStatus(text: string): Status | null {
  for (const [pattern, status] of STATUS_RULES) {
    if (pattern.test(text)) return status;
  }
  return null;
}

/** "cust:" values are removed first, because they rely on the ticket and severity still being in the text. */
function makeSubject(summary: string): string {
  const cleaned = summary
    .replace(CUST_LABEL, ' ')
    .replace(CUSTOMER, ' ')
    .replace(TICKET, ' ')
    .replace(SEVERITY, ' ')
    .replace(OWNER, ' ')
    .replace(DUE_BY, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:,;.|\u2013\u2014-]+|[\s:,;|\u2013\u2014-]+$/g, '');
  return cleaned || summary;
}

/** Turn one non-blank line into a NoteItem. Never throws. */
export function parseLine(raw: string, line: number): NoteItem {
  const { time, summary } = splitTime(raw);
  const customers = findCustomers(summary);
  return {
    line,
    raw,
    time,
    ticket: findTicket(summary),
    customer: customers[0] ?? null,
    customers,
    severity: findSeverity(summary),
    status: findStatus(summary),
    owner: findOwner(summary),
    due: findDue(summary),
    subject: makeSubject(summary),
    summary,
    action: ACTION_WORDS.test(summary),
  };
}

/** One item per non-blank line, in note order. */
export function parseNotes(text: string): NoteItem[] {
  return text
    .split(LINE_BREAK)
    .map((raw, index) => ({ raw, line: index + 1 }))
    .filter(({ raw }) => raw.trim() !== '')
    .map(({ raw, line }) => parseLine(raw, line));
}
