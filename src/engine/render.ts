import { SECTION_IDS, SECTION_TITLES, type Brief, type BriefEntry } from './types';

interface Style {
  bold: (text: string) => string;
  bullet: string;
}

const MARKDOWN: Style = { bold: (t) => `**${t}**`, bullet: '- ' };
const SLACK: Style = { bold: (t) => `*${t}*`, bullet: '\u2022 ' };

function entryLabel(entry: BriefEntry, style: Style): string {
  const label = [entry.severity === null ? null : `P${entry.severity}`, entry.ticket]
    .filter((part) => part !== null)
    .join(' \u00b7 ');
  return label ? `${style.bold(label)} ` : '';
}

function entryMeta(entry: BriefEntry): string[] {
  return [
    entry.customers.length > 0 ? entry.customers.join(' / ') : null,
    entry.owner === null ? null : `@${entry.owner}`,
    entry.due === null ? null : `due by ${entry.due}`,
    entry.dueSoon ? 'DUE SOON' : null,
    entry.stale ? 'STALE' : null,
    entry.carriedOver ? 'CARRIED OVER' : null,
  ].filter((part) => part !== null);
}

function entryLine(entry: BriefEntry, style: Style): string {
  const latest = entry.latest === null ? '' : ` Latest: ${entry.latest}.`;
  const meta = entryMeta(entry);
  const tail = meta.length > 0 ? ` (${meta.join(', ')})` : '';
  return `${style.bullet}${entryLabel(entry, style)}${entry.subject}${tail}${latest}`;
}

function sectionBlock(brief: Brief, id: (typeof SECTION_IDS)[number], style: Style, heading: string): string[] {
  const entries = brief.sections[id];
  if (entries.length === 0) return [];
  return ['', heading, ...entries.map((entry) => entryLine(entry, style))];
}

/** GitHub-flavoured Markdown containing every thread. */
export function renderMarkdown(brief: Brief): string {
  const lines = [`# ${brief.shiftLabel}`, '', brief.headline];
  for (const id of SECTION_IDS) {
    lines.push(...sectionBlock(brief, id, MARKDOWN, `## ${SECTION_TITLES[id]}`));
  }
  return `${lines.join('\n')}\n`;
}

/** Slack text: bold headings, bullets, no Markdown headings. */
export function renderSlack(brief: Brief): string {
  const lines = [SLACK.bold(brief.shiftLabel), brief.headline];
  for (const id of SECTION_IDS) {
    lines.push(...sectionBlock(brief, id, SLACK, SLACK.bold(SECTION_TITLES[id])));
  }
  return `${lines.join('\n')}\n`;
}

/** Safe file name for the Markdown download. */
export function markdownFileName(brief: Brief): string {
  const slug = brief.shiftLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'handover'}.md`;
}
