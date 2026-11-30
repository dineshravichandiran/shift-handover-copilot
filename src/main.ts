import './ui/style.css';
import {
  SAMPLE_NOTES,
  SAMPLE_NOW,
  SAMPLE_PREVIOUS,
  SAMPLE_TITLE,
  briefFromNotes,
  isEmpty,
  markdownFileName,
  parsePreviousHandover,
  renderMarkdown,
  renderSlack,
} from './engine';
import { copyText, downloadText, h, readStore, writeStore } from './ui/dom';
import { renderBriefView } from './ui/view';

const STORE_KEY = 'graveyard-shift:v1';
const TITLE = 'Graveyard Shift \u2014 The Haunted Handover Copilot';

interface Saved {
  title: string;
  notes: string;
  now: string;
  previous: string;
}

/** Reads saved state. Older saves without a previous handover load with it empty. */
function loadSaved(): Saved {
  const empty: Saved = { title: '', notes: '', now: '', previous: '' };
  try {
    const parsed: unknown = JSON.parse(readStore(STORE_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return empty;
    const record = parsed as Record<string, unknown>;
    const text = (key: string): string => (typeof record[key] === 'string' ? (record[key] as string) : '');
    return { title: text('title'), notes: text('notes'), now: text('now'), previous: text('previous') };
  } catch {
    return empty;
  }
}

function field(id: string, label: string, control: HTMLElement, hint?: HTMLElement): HTMLElement {
  return h('div', { class: 'field' }, h('label', { for: id }, label), hint, control);
}

/** Build the app inside root and wire it up. */
export function mount(root: HTMLElement): void {
  const saved = loadSaved();
  const title = h('input', { id: 'shift-title', type: 'text', autocomplete: 'off' });
  const now = h('input', { id: 'current-time', type: 'time' });
  const notes = h('textarea', { id: 'notes', rows: 14, spellcheck: false });
  const previous = h('textarea', {
    id: 'previous-handover',
    rows: 8,
    spellcheck: false,
    'aria-describedby': 'previous-hint',
  });
  title.value = saved.title;
  now.value = saved.now;
  notes.value = saved.notes;
  previous.value = saved.previous;

  const headline = h('p', { class: 'headline', role: 'status' });
  const output = h('div', { class: 'output-body' });
  const status = h('span', { class: 'action-status', role: 'status' });

  const actions = {
    markdown: h('button', { type: 'button' }, 'Copy Markdown'),
    slack: h('button', { type: 'button' }, 'Copy for Slack'),
    download: h('button', { type: 'button' }, 'Download .md'),
  };

  const currentBrief = () =>
    briefFromNotes(notes.value, {
      shiftLabel: title.value,
      now: now.value || null,
      previousOpen: parsePreviousHandover(previous.value),
    });

  function update(): void {
    const brief = currentBrief();
    headline.textContent = brief.headline;
    output.replaceChildren(renderBriefView(brief));
    for (const button of Object.values(actions)) button.disabled = isEmpty(brief);
    writeStore(
      STORE_KEY,
      JSON.stringify({ title: title.value, notes: notes.value, now: now.value, previous: previous.value }),
    );
  }

  async function copy(render: typeof renderMarkdown, name: string): Promise<void> {
    const ok = await copyText(render(currentBrief()));
    status.textContent = ok ? `Copied ${name}` : 'Copy failed';
  }

  actions.markdown.addEventListener('click', () => void copy(renderMarkdown, 'Markdown'));
  actions.slack.addEventListener('click', () => void copy(renderSlack, 'for Slack'));
  actions.download.addEventListener('click', () => {
    const brief = currentBrief();
    downloadText(markdownFileName(brief), renderMarkdown(brief));
    status.textContent = 'Downloaded';
  });

  const loadSample = h('button', { type: 'button' }, 'Load sample shift');
  loadSample.addEventListener('click', () => {
    title.value = SAMPLE_TITLE;
    now.value = SAMPLE_NOW;
    notes.value = SAMPLE_NOTES;
    previous.value = SAMPLE_PREVIOUS;
    update();
  });
  const clear = h('button', { type: 'button' }, 'Clear');
  clear.addEventListener('click', () => {
    title.value = '';
    now.value = '';
    notes.value = '';
    previous.value = '';
    status.textContent = '';
    update();
  });
  for (const el of [title, now, notes, previous]) el.addEventListener('input', update);

  document.title = TITLE;
  root.replaceChildren(
    h(
      'main',
      { class: 'app' },
      h(
        'header',
        { class: 'app-header' },
        h('h1', {}, TITLE),
        h('p', { class: 'tagline' }, 'Paste your shift notes and get a short brief for whoever takes over. Everything stays in your browser.'),
      ),
      h(
        'div',
        { class: 'panels' },
        h(
          'section',
          { class: 'panel', 'aria-labelledby': 'input-heading' },
          h('h2', { id: 'input-heading' }, 'Your notes'),
          field('shift-title', 'Shift title', title),
          field('current-time', 'Current time (24-hour, optional)', now),
          field('notes', 'Shift notes, one update per line', notes),
          field(
            'previous-handover',
            'Previous handover (optional)',
            previous,
            h(
              'p',
              { class: 'hint', id: 'previous-hint' },
              'Paste the Markdown brief from the last shift. Tickets it listed under Act first, Do this shift or Keep an eye on are marked Carried over. Nothing leaves your browser.',
            ),
          ),
          h('div', { class: 'button-row' }, loadSample, clear),
        ),
        h(
          'section',
          { class: 'panel', 'aria-labelledby': 'output-heading' },
          h('h2', { id: 'output-heading' }, 'Handover brief'),
          headline,
          h('div', { class: 'button-row' }, actions.markdown, actions.slack, actions.download, status),
          output,
        ),
      ),
    ),
  );
  update();
}

const root = document.getElementById('app');
if (root) mount(root);
