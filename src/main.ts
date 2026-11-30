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
import { ariaKeyShortcuts, installShortcuts, isApplePlatform, shortcutFor } from './ui/shortcuts';
import { applyTheme, loadTheme, otherTheme, saveTheme, themeButtonLabel } from './ui/theme';
import { renderBriefView, renderShortcutHelp, shortcutHintId } from './ui/view';

const STORE_KEY = 'graveyard-shift:v1';
const TITLE = 'Graveyard Shift \u2014 The Haunted Handover Copilot';

/** Removes the previous mount's keyboard listener, so mounting again never leaves two copies active. */
let removeShortcuts: (() => void) | undefined;

function shareButton(id: 'markdown' | 'slack', label: string): HTMLButtonElement {
  return h('button', {
    type: 'button',
    'aria-keyshortcuts': ariaKeyShortcuts(shortcutFor(id)),
    'aria-describedby': shortcutHintId(id),
  }, label);
}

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

function field(id: string, label: string, control: HTMLElement): HTMLElement {
  return h('div', { class: 'field' }, h('label', { for: id }, label), control);
}

function previousNote(count: number, text: string): string {
  if (text.trim() === '') return '';
  return `${count} open ticket${count === 1 ? '' : 's'} read`;
}

/** Build the app inside root and wire it up. */
export function mount(root: HTMLElement): void {
  const saved = loadSaved();
  let theme = loadTheme();
  applyTheme(theme);

  const themeButton = h('button', { type: 'button', class: 'secondary' }, themeButtonLabel(theme));
  themeButton.addEventListener('click', () => {
    theme = otherTheme(theme);
    applyTheme(theme);
    saveTheme(theme);
    themeButton.textContent = themeButtonLabel(theme);
  });

  const title = h('input', { id: 'shift-title', type: 'text', autocomplete: 'off' });
  const now = h('input', { id: 'current-time', type: 'time' });
  const notes = h('textarea', { id: 'notes', rows: 12, spellcheck: false });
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

  const summaryNote = h('span', { class: 'summary-note' });
  const previousDetails = h(
    'details',
    { class: 'previous' },
    h('summary', {}, 'Previous handover (optional)', ' ', summaryNote),
    h(
      'div',
      { class: 'previous-body' },
      h('label', { for: 'previous-handover', class: 'visually-hidden' }, 'Previous handover (optional)'),
      h(
        'p',
        { class: 'hint', id: 'previous-hint' },
        'Paste the Markdown brief from the last shift. Tickets it listed under Act first, Do this shift or Keep an eye on are marked Carried over. Nothing leaves your browser.',
      ),
      previous,
    ),
  );
  previousDetails.open = saved.previous.trim() !== '';

  const headline = h('p', { class: 'headline', role: 'status' });
  const output = h('div', { class: 'output-body' });
  const status = h('span', { class: 'action-status', role: 'status' });
  const shortcutState = h('span', { class: 'shortcuts-state' });
  const shortcutHelp = renderShortcutHelp(isApplePlatform(navigator.userAgent), shortcutState);

  const actions = {
    markdown: shareButton('markdown', 'Copy Markdown'),
    slack: shareButton('slack', 'Copy for Slack'),
    download: h('button', { type: 'button' }, 'Download .md'),
  };

  const currentBrief = (previousOpen = parsePreviousHandover(previous.value)) =>
    briefFromNotes(notes.value, { shiftLabel: title.value, now: now.value || null, previousOpen });

  function update(): void {
    const previousOpen = parsePreviousHandover(previous.value);
    const brief = currentBrief(previousOpen);
    headline.textContent = brief.headline;
    summaryNote.textContent = previousNote(previousOpen.length, previous.value);
    output.replaceChildren(renderBriefView(brief));
    for (const button of Object.values(actions)) button.disabled = isEmpty(brief);
    shortcutState.textContent = isEmpty(brief) ? 'Inactive until there is something to hand over.' : '';
    writeStore(
      STORE_KEY,
      JSON.stringify({ title: title.value, notes: notes.value, now: now.value, previous: previous.value }),
    );
  }

  async function copy(render: typeof renderMarkdown, name: string): Promise<void> {
    const ok = await copyText(render(currentBrief()));
    status.textContent = ok ? `Copied ${name}` : 'Copy failed';
  }

  const copyActions = {
    markdown: () => copy(renderMarkdown, 'Markdown'),
    slack: () => copy(renderSlack, 'for Slack'),
  };
  actions.markdown.addEventListener('click', () => void copyActions.markdown());
  actions.slack.addEventListener('click', () => void copyActions.slack());

  /** The shortcuts run the same copy actions as the buttons, and do nothing while a button is disabled. */
  removeShortcuts?.();
  removeShortcuts = installShortcuts(document, (id) => {
    if (actions[id].disabled) return false;
    void copyActions[id]();
    return true;
  });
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
    previousDetails.open = true;
    update();
  });
  const clear = h('button', { type: 'button', class: 'secondary' }, 'Clear');
  clear.addEventListener('click', () => {
    title.value = '';
    now.value = '';
    notes.value = '';
    previous.value = '';
    previousDetails.open = false;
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
        h(
          'div',
          { class: 'app-title' },
          h('h1', {}, TITLE),
          h('p', { class: 'tagline' }, 'Paste your shift notes and get a short brief for whoever takes over. Everything stays in your browser.'),
        ),
        themeButton,
      ),
      h(
        'div',
        { class: 'panels' },
        h(
          'section',
          { class: 'panel', 'aria-labelledby': 'input-heading' },
          h('h2', { id: 'input-heading' }, 'Your notes'),
          h('div', { class: 'toolbar' }, loadSample, clear),
          field('shift-title', 'Shift title', title),
          field('current-time', 'Current time (24-hour, optional)', now),
          field('notes', 'Shift notes, one update per line', notes),
          previousDetails,
        ),
        h(
          'section',
          { class: 'panel', 'aria-labelledby': 'output-heading' },
          h('h2', { id: 'output-heading' }, 'Handover brief'),
          headline,
          h('div', { class: 'toolbar' }, actions.markdown, actions.slack, actions.download, status),
          shortcutHelp,
          output,
        ),
      ),
    ),
  );
  update();
}

const root = document.getElementById('app');
if (root) mount(root);
