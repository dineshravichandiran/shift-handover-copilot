import type { NoteItem, Severity, Status } from './types';

const LINE_BREAK = /\r\n|\r|\n/;
const TIME_AT_START = /^\s*(\d{1,2}):(\d{2})(?!\d)[\s:\u2013\u2014-]*/;
const DUE_BY = /\bby\s+(\d{1,2}):(\d{2})(?!\d)/gi;
const TICKET = /\b(INC|CS|CASE|TKT|REQ|CHG)[\s#_-]{0,3}(\d+)\b/gi;
const SEVERITY = /\b(?:P|SEV)([1-4])\b/gi;
const CUSTOMER = /\[([^\]]*)\]/g;
const OWNER = /(?:^|[\s(,;])@([A-Za-z0-9_][A-Za-z0-9_.-]*)/g;

/** First matching rule wins, so negations come before the plain words. */
const STATUS_RULES: ReadonlyArray<readonly [RegExp, Status]> = [
  [/\b(?:not\s+(?:(?:yet|fully|completely|entirely|really|actually)\s+)*(?:resolved|fixed|closed|done)|unresolved|re-?opened|still\s+(?:failing|broken|open|down))\b/i, 'open'],
  [/\b(?:resolved|fixed|closed)\b/i, 'resolved'],
  [/\b(?:open|ongoing|investigating)\b/i, 'open'],
];

const ACTION_WORDS =
  /\b(?:todo|to-?do|action|needs?|must|please|pls|follow[\s-]?up|chase|confirm|escalate|verify|call|page|ping|check|review|approve|decide|decision)\b/i;

const pad2 = (n: number): string => String(n).padStart(2, '0');

function toClock(hours: string, minutes: string): string | null {
  const h = Number(hours);
  const m = Number(minutes);
  return h <= 23 && m <= 59 ? `${pad2(h)}:${pad2(m)}` : null;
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
  const time = m ? toClock(m[1], m[2]) : null;
  if (m && time) return { time, summary: raw.slice(m[0].length).trim() };
  return { time: null, summary: raw.trim() };
}

/** First ticket id in the text, normalised to PREFIX-NUMBER, or null. */
export function findTicket(text: string): string | null {
  const m = new RegExp(TICKET.source, 'i').exec(text);
  return m ? `${m[1].toUpperCase()}-${m[2]}` : null;
}

function findSeverity(text: string): Severity | null {
  const levels = [...text.matchAll(SEVERITY)].map((m) => Number(m[1]));
  return levels.length > 0 ? (Math.min(...levels) as Severity) : null;
}

function findCustomer(text: string): string | null {
  for (const m of text.matchAll(CUSTOMER)) {
    const name = m[1].trim();
    if (name) return name;
  }
  return null;
}

function findOwner(text: string): string | null {
  const m = new RegExp(OWNER.source).exec(text);
  return m ? m[1].replace(/[.-]+$/, '') || null : null;
}

function findDue(text: string): string | null {
  for (const m of text.matchAll(DUE_BY)) {
    const clock = toClock(m[1], m[2]);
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

function makeSubject(summary: string): string {
  const cleaned = summary
    .replace(TICKET, ' ')
    .replace(SEVERITY, ' ')
    .replace(CUSTOMER, ' ')
    .replace(OWNER, ' ')
    .replace(DUE_BY, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:,;.|\u2013\u2014-]+|[\s:,;|\u2013\u2014-]+$/g, '');
  return cleaned || summary;
}

/** Turn one non-blank line into a NoteItem. Never throws. */
export function parseLine(raw: string, line: number): NoteItem {
  const { time, summary } = splitTime(raw);
  return {
    line,
    raw,
    time,
    ticket: findTicket(summary),
    customer: findCustomer(summary),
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
