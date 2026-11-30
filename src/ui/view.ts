import { SECTION_IDS, SECTION_TITLES, SEVERITY_NAMES, isEmpty, type Brief, type BriefEntry } from '../engine';
import { h, type Child } from './dom';

function chips(entry: BriefEntry): Child[] {
  return [
    entry.severity === null
      ? null
      : h('span', { class: `chip sev-${entry.severity}` }, `P${entry.severity} ${SEVERITY_NAMES[entry.severity]}`),
    entry.dueSoon ? h('span', { class: 'chip due-soon' }, 'Due soon') : null,
    entry.stale
      ? h('span', { class: 'chip stale' }, h('span', { class: 'ghost', 'aria-hidden': 'true' }), 'Stale')
      : null,
    entry.carriedOver ? h('span', { class: 'chip carried' }, 'Carried over') : null,
  ];
}

function metaParts(entry: BriefEntry): string[] {
  return [
    entry.customers.length === 0
      ? null
      : `${entry.customers.length === 1 ? 'Customer' : 'Customers'}: ${entry.customers.join(' / ')}`,
    entry.owner === null ? null : `Owner: @${entry.owner}`,
    entry.due === null ? null : `Due by ${entry.due}`,
    entry.stale && entry.lastTime !== null ? `Last update ${entry.lastTime}` : null,
    entry.latest === null ? null : `Latest: ${entry.latest}`,
  ].filter((part) => part !== null);
}

function entryItem(entry: BriefEntry): HTMLElement {
  const title = h(
    'p',
    { class: 'entry-title' },
    entry.ticket === null ? null : h('strong', {}, entry.ticket),
    entry.ticket === null ? null : ' ',
    entry.subject,
  );
  const meta = metaParts(entry);
  return h(
    'li',
    { class: entry.severity === null ? 'entry' : `entry entry-sev-${entry.severity}` },
    h('div', { class: 'chips' }, ...chips(entry)),
    title,
    meta.length > 0 ? h('p', { class: 'entry-meta' }, meta.join(' \u00b7 ')) : null,
  );
}

/** Build the brief output as DOM. All note text goes in as text nodes. */
export function renderBriefView(brief: Brief): HTMLElement {
  if (isEmpty(brief)) {
    return h('p', { class: 'empty' }, 'Nothing to hand over yet. Paste notes into the editor, or load the sample shift.');
  }
  const sections = SECTION_IDS.filter((id) => brief.sections[id].length > 0).map((id) =>
    h(
      'section',
      { class: 'brief-section', 'data-section': id },
      h('h3', {}, `${SECTION_TITLES[id]} (${brief.sections[id].length})`),
      h('ul', { class: 'entries' }, ...brief.sections[id].map(entryItem)),
    ),
  );
  return h('div', { class: 'brief' }, ...sections);
}
