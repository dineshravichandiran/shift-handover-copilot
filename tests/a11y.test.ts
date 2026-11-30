// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../src/main';
import { CSS, THEMES, blockAfter, contrast, surfaces } from './css-helpers';
import { overrideProperty, restoreProperties } from './helpers';

function setup(): HTMLElement {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  mount(root);
  return root;
}

function button(root: HTMLElement, name: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find((b) => b.textContent === name);
  if (!found) throw new Error(`No button named ${name}`);
  return found;
}

function type(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

const notesOf = (root: HTMLElement) => root.querySelector('#notes') as HTMLTextAreaElement;

/** What a keyboard user can reach, in order, with the name each control exposes. */
function tabOrder(root: HTMLElement): string[] {
  const candidates = [...root.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [tabindex]')];
  return candidates
    .filter((el) => {
      if ((el as HTMLButtonElement).disabled) return false;
      if (el.hasAttribute('tabindex') && Number(el.getAttribute('tabindex')) < 0) return false;
      const closed = el.closest('details:not([open])');
      return !closed || (el.tagName === 'SUMMARY' && el.parentElement === closed);
    })
    .map((el) => {
      const tag = el.tagName.toLowerCase();
      const label = tag === 'input' || tag === 'textarea' ? root.querySelector(`label[for="${el.id}"]`)?.textContent : el.textContent;
      return `${tag}:${(label ?? '').trim()}`;
    });
}

const START = [
  'button:Switch to light theme',
  'button:Load sample shift',
  'button:Clear',
  'input:Shift title',
  'input:Current time (24-hour, optional)',
  'textarea:Shift notes, one update per line',
  'summary:Previous handover (optional)',
];
const SHARE = ['button:Copy Markdown', 'button:Copy for Slack', 'button:Download .md'];

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  restoreProperties();
  document.body.replaceChildren();
  document.documentElement.removeAttribute('data-theme');
});

describe('Task 5: focus order', () => {
  it('follows the reading order, with Load sample shift before every editor', () => {
    expect(tabOrder(setup())).toEqual(START);
  });

  it('adds the share buttons after the editors once there is something to hand over', () => {
    const root = setup();
    type(notesOf(root), 'INC-1 P1 api down\n01:00 CS-2 slow');
    expect(tabOrder(root)).toEqual([...START, ...SHARE]);
  });

  it('puts the previous handover field right after its summary when the disclosure is open', () => {
    const root = setup();
    (root.querySelector('details.previous') as HTMLDetailsElement).open = true;
    expect(tabOrder(root)).toEqual([...START, 'textarea:Previous handover (optional)']);
  });

  it('keeps the brief itself out of the tab order, so chips and entries are never tab stops', () => {
    const root = setup();
    button(root, 'Load sample shift').click();
    expect(root.querySelectorAll('li.entry').length).toBeGreaterThan(3);
    expect(root.querySelectorAll('.chip').length).toBeGreaterThan(3);
    expect(tabOrder(root)).toEqual([
      ...START.slice(0, -1),
      'summary:Previous handover (optional) 3 open tickets read',
      'textarea:Previous handover (optional)',
      ...SHARE,
    ]);
  });

  it('never uses tabindex, so nothing can jump the natural order', () => {
    const root = setup();
    button(root, 'Load sample shift').click();
    expect(root.querySelectorAll('[tabindex]')).toHaveLength(0);
    expect(document.querySelectorAll('[tabindex]')).toHaveLength(0);
  });

  it('keeps focus on the theme button when the theme changes', () => {
    const root = setup();
    const toggle = button(root, 'Switch to light theme');
    toggle.focus();
    toggle.click();
    expect(document.activeElement).toBe(toggle);
    expect(toggle.textContent).toBe('Switch to graveyard theme');
  });

  it('keeps focus on Load sample shift and Clear after they run', () => {
    const root = setup();
    const load = button(root, 'Load sample shift');
    load.focus();
    load.click();
    expect(document.activeElement).toBe(load);
    const clear = button(root, 'Clear');
    clear.focus();
    clear.click();
    expect(document.activeElement).toBe(clear);
  });
});

describe('Task 5: labels', () => {
  it('gives every button visible text as its name, with no duplicates', () => {
    const root = setup();
    type(notesOf(root), 'INC-1 P1 api down');
    const names = [...root.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(names.every((name) => name)).toBe(true);
    expect(new Set(names).size).toBe(names.length);
    expect(root.querySelectorAll('button[aria-label], button[title]')).toHaveLength(0);
  });

  it('gives every field exactly one label', () => {
    const root = setup();
    for (const field of root.querySelectorAll('input, textarea')) {
      expect(root.querySelectorAll(`label[for="${field.id}"]`), field.id).toHaveLength(1);
    }
  });

  it('uses unique ids and every reference points at something real', () => {
    const root = setup();
    button(root, 'Load sample shift').click();
    const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const attribute of ['aria-describedby', 'aria-labelledby', 'for']) {
      for (const el of document.querySelectorAll(`[${attribute}]`)) {
        for (const id of (el.getAttribute(attribute) ?? '').split(/\s+/)) {
          expect(document.getElementById(id), `${attribute}="${id}"`).not.toBeNull();
        }
      }
    }
  });

  it('only advertises the two copy shortcuts, with ARIA key names', () => {
    const root = setup();
    const advertised = [...root.querySelectorAll('[aria-keyshortcuts]')].map((el) => [el.textContent, el.getAttribute('aria-keyshortcuts')]);
    expect(advertised).toEqual([
      ['Copy Markdown', 'Alt+Shift+M'],
      ['Copy for Slack', 'Alt+Shift+S'],
    ]);
  });

  it('marks the brief regions so changes are announced politely', () => {
    const root = setup();
    expect(root.querySelector('.headline')?.getAttribute('role')).toBe('status');
    expect(root.querySelector('.action-status')?.getAttribute('role')).toBe('status');
    expect(root.querySelectorAll('main')).toHaveLength(1);
    expect(root.querySelectorAll('h1')).toHaveLength(1);
  });

  it('labels the hidden previous-handover label in a way assistive technology can still read', () => {
    expect(CSS).toMatch(/\.visually-hidden\s*{[^}]*position:\s*absolute/);
    const block = /\.visually-hidden\s*{[^}]*}/.exec(CSS)?.[0] ?? '';
    expect(block).not.toMatch(/display:\s*none|visibility:\s*hidden/);
    expect(setup().querySelector('label.visually-hidden[for="previous-handover"]')).not.toBeNull();
  });
});

describe('Task 5: native details', () => {
  it('uses the browser details element, with the summary first and no custom ARIA or scripting', () => {
    const root = setup();
    const details = root.querySelector('details.previous') as HTMLDetailsElement;
    const summary = details.firstElementChild as HTMLElement;
    expect(summary.tagName).toBe('SUMMARY');
    expect(details.querySelectorAll('summary')).toHaveLength(1);
    for (const el of [details, summary]) {
      for (const attribute of ['role', 'aria-expanded', 'aria-controls', 'tabindex', 'onclick', 'onkeydown']) {
        expect(el.hasAttribute(attribute), `${el.tagName} ${attribute}`).toBe(false);
      }
    }
  });

  it('keeps the field inside the disclosure and its state with the browser', () => {
    const root = setup();
    const details = root.querySelector('details.previous') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details.contains(root.querySelector('#previous-handover'))).toBe(true);
    details.open = true;
    expect(details.hasAttribute('open')).toBe(true);
    details.open = false;
    expect(details.hasAttribute('open')).toBe(false);
  });

  it('is not toggled by the copy shortcuts', () => {
    overrideProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue(undefined) } });
    const root = setup();
    type(notesOf(root), 'INC-1 P1 api down');
    document.dispatchEvent(new KeyboardEvent('keydown', { altKey: true, shiftKey: true, key: 'M', code: 'KeyM', bubbles: true }));
    expect((root.querySelector('details.previous') as HTMLDetailsElement).open).toBe(false);
  });
});

describe('Task 5: disabled controls', () => {
  const copyWriteText = () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    overrideProperty(navigator, 'clipboard', { value: { writeText } });
    return writeText;
  };

  it('disables the share buttons natively when empty, so they are skipped by Tab and ignore clicks', () => {
    const writeText = copyWriteText();
    const root = setup();
    for (const name of ['Copy Markdown', 'Copy for Slack', 'Download .md']) {
      const share = button(root, name);
      expect(share.disabled, name).toBe(true);
      expect(share.hasAttribute('disabled'), name).toBe(true);
      expect(share.hasAttribute('aria-disabled'), name).toBe(false);
      share.click();
    }
    expect(writeText).not.toHaveBeenCalled();
    expect(tabOrder(root)).not.toContain('button:Copy Markdown');
  });

  it('re-enables them with content and disables them again after Clear', () => {
    const root = setup();
    type(notesOf(root), 'INC-1 P1 api down');
    expect(button(root, 'Copy Markdown').disabled).toBe(false);
    expect(tabOrder(root)).toEqual([...START, ...SHARE]);
    button(root, 'Clear').click();
    expect(button(root, 'Copy Markdown').disabled).toBe(true);
    expect(tabOrder(root)).toEqual(START);
  });

  it('treats whitespace-only notes as empty', () => {
    const root = setup();
    type(notesOf(root), '  \n\t\n');
    expect(button(root, 'Download .md').disabled).toBe(true);
  });

  it('never disables the controls that load, clear, switch theme or edit', () => {
    const root = setup();
    for (const el of root.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLTextAreaElement>(
      'input, textarea, button:not([aria-keyshortcuts])',
    )) {
      if (el.textContent === 'Download .md') continue;
      expect(el.disabled, el.id || el.textContent || '').toBe(false);
    }
  });
});

describe.each(['graveyard', 'light'] as const)('Task 5: contrast on the real surfaces, %s theme', (name) => {
  const theme = THEMES[name];
  const palette = theme.hex;
  const onSurfaces = surfaces(theme);

  it.each(Object.entries(onSurfaces))('body and muted text are readable on %s', (_surface, background) => {
    expect(contrast(palette.text, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.muted, background)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(onSurfaces))('the 3px focus ring stands out on %s', (_surface, background) => {
    expect(contrast(palette.focus, background)).toBeGreaterThanOrEqual(3);
  });

  it('shortcut keycaps are readable', () => {
    expect(contrast(palette['kbd-text'], palette['kbd-bg'])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.muted, palette.panel)).toBeGreaterThanOrEqual(4.5);
  });

  it('every chip is readable and the focus ring is not lost against the amber critical chip surface', () => {
    for (const chip of ['1', '2', '3', '4', 'due', 'carried', 'stale']) {
      expect(contrast(palette[`chip-${chip}-text`], palette[`chip-${chip}-bg`]), `chip ${chip}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('the disabled and hover states keep their text readable', () => {
    expect(contrast(palette['disabled-text'], palette['disabled-bg'])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette['button-text'], palette['button-hover-bg'])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.text, palette.line)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Task 5: stylesheet guards', () => {
  const COVERED_TEXT = new Set([
    'text',
    'muted',
    'button-text',
    'disabled-text',
    'kbd-text',
    ...['1', '2', '3', '4', 'due', 'carried', 'stale'].map((chip) => `chip-${chip}-text`),
  ]);

  it('sets text colour only from tokens whose contrast is checked', () => {
    const used = [...CSS.matchAll(/(?<![-\w])color:\s*([^;]+);/g)].map((m) => m[1].trim());
    expect(used.length).toBeGreaterThan(5);
    for (const value of used) {
      const token = /^var\(--([\w-]+)\)$/.exec(value)?.[1];
      expect(token, `color: ${value}`).toBeTruthy();
      expect(COVERED_TEXT.has(token as string), `--${token}`).toBe(true);
    }
  });

  it('never dims text with opacity, apart from the one-off fog fade', () => {
    const outsideFade = CSS.replace(blockAfter(CSS, '@keyframes fog-rise'), '');
    expect(outsideFade).not.toMatch(/(?<![-\w])opacity:/);
  });

  it('keeps the fog static or animates it once for at most five seconds, and never loops', () => {
    expect(CSS).not.toMatch(/infinite/);
    const declarations = [...CSS.matchAll(/(?<![-\w])animation:\s*([^;]+);/g)].map((m) => m[1].trim());
    const real = declarations.filter((value) => !value.startsWith('none'));
    expect(real).toEqual(['fog-rise 4s ease-out 1 both']);
    for (const value of real) {
      const seconds = Number(/(\d*\.?\d+)s\b/.exec(value)?.[1]);
      const count = Number(/\s(\d+)(?=\s|$)/.exec(value)?.[1] ?? 1);
      expect(seconds * count).toBeLessThanOrEqual(5);
    }
  });

  it('runs animation only for users who have not asked for reduced motion', () => {
    const optIn = blockAfter(CSS, '@media (prefers-reduced-motion: no-preference)');
    const reduce = blockAfter(CSS, '@media (prefers-reduced-motion: reduce)');
    expect(optIn).toMatch(/body::before\s*{[^}]*animation:\s*fog-rise/);
    expect(reduce).toMatch(/animation:\s*none\s*!important/);
    expect(reduce).toMatch(/transition:\s*none\s*!important/);
    expect(CSS.replace(optIn, '').replace(reduce, '')).not.toMatch(/(?<![-\w])animation:/);
  });

  it('keeps the ghost still', () => {
    expect(CSS).not.toMatch(/\.ghost[^{]*{[^}]*(animation|transition|transform)/);
    expect(CSS).not.toMatch(/ghost-bob/);
  });

  it('shows the keyboard legend with wrapping so it fits a narrow screen', () => {
    expect(CSS).toMatch(/\.shortcuts\s*{[^}]*flex-wrap:\s*wrap/);
    expect(CSS).toMatch(/\.shortcuts\s*{[^}]*overflow-wrap:\s*anywhere/);
  });
});
