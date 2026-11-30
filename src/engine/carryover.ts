import { SEVERITY_WORD, findTicket } from './parse';
import { SECTION_TITLES } from './types';

const LINE_BREAK = /\r\n|\r|\n/;
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*\S)[ \t]*$/;
const BULLET = /^\s*[-*+][ \t]+(.*)$/;
const BOLD_LABEL = /^\*\*([^*]*)\*\*/;
/** An optional severity, then a ticket id that starts the text. */
const OWN_TICKET = new RegExp(
  String.raw`^(?:${SEVERITY_WORD}[1-4][\s\u00b7:\u2013-]*)?((?:INC|CS|CASE|TKT|REQ|CHG)[\s#_-]{0,3}\d+\b)`,
  'i',
);
const COUNT_SUFFIX = /\s*\(\d+\)$/;

/** Section headings that hold open work. Resolved and FYI are left out on purpose. */
const OPEN_HEADINGS: ReadonlySet<string> = new Set(
  [SECTION_TITLES.actFirst, SECTION_TITLES.doThisShift, SECTION_TITLES.watch].map((title) => title.toLowerCase()),
);

/** Level 2 headings with an open section name start an open section. Any other heading ends it. */
function opensSection(level: number, title: string): boolean {
  return level === 2 && OPEN_HEADINGS.has(title.replace(COUNT_SUFFIX, '').toLowerCase());
}

/** The ticket that identifies a bullet: the one in its bold label, or at its very start. */
function ownTicket(bulletText: string): string | null {
  const text = bulletText.trim();
  const bold = BOLD_LABEL.exec(text);
  const identifier = OWN_TICKET.exec(bold ? bold[1].trim() : text);
  return identifier ? findTicket(identifier[1]) : null;
}

/**
 * Ticket ids that were open in a previous handover written by renderMarkdown.
 * Only bullets under Act first, Do this shift and Keep an eye on count. Each bullet
 * is identified by its own ticket, never by tickets mentioned in its description.
 */
export function parsePreviousHandover(markdown: string): string[] {
  const found = new Set<string>();
  let inOpenSection = false;
  for (const line of markdown.split(LINE_BREAK)) {
    const heading = HEADING.exec(line);
    if (heading) {
      inOpenSection = opensSection(heading[1].length, heading[2]);
      continue;
    }
    const bullet = inOpenSection ? BULLET.exec(line) : null;
    const ticket = bullet ? ownTicket(bullet[1]) : null;
    if (ticket !== null) found.add(ticket);
  }
  return [...found];
}
