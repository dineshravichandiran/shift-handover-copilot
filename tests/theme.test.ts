// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mount } from '../src/main';
import { DEFAULT_THEME, THEME_KEY, loadTheme, otherTheme, parseTheme, themeButtonLabel } from '../src/ui/theme';
import { overrideProperty, restoreProperties } from './helpers';

const CSS = readFileSync(resolve(__dirname, '..', 'src', 'ui', 'style.css'), 'utf8');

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
const timeOf = (root: HTMLElement) => root.querySelector('#current-time') as HTMLInputElement;
const previousOf = (root: HTMLElement) => root.querySelector('#previous-handover') as HTMLTextAreaElement;
const theme = () => document.documentElement.getAttribute('data-theme');

function entryFor(root: HTMLElement, ticket: string): Element | undefined {
  return [...root.querySelectorAll('li.entry')].find((li) => li.querySelector('strong')?.textContent === ticket);
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  restoreProperties();
  document.documentElement.removeAttribute('data-theme');
});

describe('Task 4: theme choice', () => {
  it('parses only the exact word light as the light theme', () => {
    expect(DEFAULT_THEME).toBe('graveyard');
    expect(parseTheme('light')).toBe('light');
    for (const value of [null, '', 'graveyard', 'Light', 'dark', 'neon']) expect(parseTheme(value)).toBe('graveyard');
    expect(otherTheme('graveyard')).toBe('light');
    expect(otherTheme('light')).toBe('graveyard');
    expect(themeButtonLabel('graveyard')).toBe('Switch to light theme');
    expect(themeButtonLabel('light')).toBe('Switch to graveyard theme');
  });

  it('starts first-time visitors in the graveyard theme', () => {
    const root = setup();
    expect(theme()).toBe('graveyard');
    expect(button(root, 'Switch to light theme')).toBeTruthy();
  });

  it('has a clear, native theme button in the header whose visible text is its name and says what it does', () => {
    const root = setup();
    const toggle = button(root, 'Switch to light theme');
    expect(toggle.tagName).toBe('BUTTON');
    expect(toggle.getAttribute('type')).toBe('button');
    expect(toggle.closest('header')).not.toBeNull();
    expect(toggle.hasAttribute('aria-label')).toBe(false);
    expect(toggle.hasAttribute('tabindex')).toBe(false);
    expect(toggle.disabled).toBe(false);
  });

  it('switches to the light theme and back, updating the button text', () => {
    const root = setup();
    button(root, 'Switch to light theme').click();
    expect(theme()).toBe('light');
    button(root, 'Switch to graveyard theme').click();
    expect(theme()).toBe('graveyard');
    expect(button(root, 'Switch to light theme')).toBeTruthy();
  });

  it('keeps notes and results when the theme changes', () => {
    const root = setup();
    type(notesOf(root), 'INC-1 P1 down');
    button(root, 'Switch to light theme').click();
    expect(notesOf(root).value).toBe('INC-1 P1 down');
    expect(root.querySelector('.headline')?.textContent).toContain('1 open');
  });

  it('remembers the choice for the next visit', () => {
    button(setup(), 'Switch to light theme').click();
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    const next = setup();
    expect(theme()).toBe('light');
    expect(button(next, 'Switch to graveyard theme')).toBeTruthy();
    button(next, 'Switch to graveyard theme').click();
    expect(localStorage.getItem(THEME_KEY)).toBe('graveyard');
    setup();
    expect(theme()).toBe('graveyard');
  });

  it('falls back to the graveyard theme for an unknown saved value', () => {
    localStorage.setItem(THEME_KEY, 'neon');
    setup();
    expect(theme()).toBe('graveyard');
  });

  it('does not reset the theme when the notes are cleared', () => {
    const root = setup();
    button(root, 'Switch to light theme').click();
    button(root, 'Load sample shift').click();
    button(root, 'Clear').click();
    expect(theme()).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });
});

describe('Task 4: storage errors', () => {
  it('works with the default theme when storage cannot be read', () => {
    overrideProperty(window, 'localStorage', {
      get() {
        throw new Error('denied');
      },
    });
    expect(loadTheme()).toBe('graveyard');
    const root = setup();
    expect(theme()).toBe('graveyard');
    type(notesOf(root), 'INC-1 P1 down');
    expect(root.querySelector('.headline')?.textContent).toContain('1 open');
  });

  it('still switches theme for this visit when storage cannot be read or written', () => {
    overrideProperty(window, 'localStorage', {
      get() {
        throw new Error('denied');
      },
    });
    const root = setup();
    expect(() => button(root, 'Switch to light theme').click()).not.toThrow();
    expect(theme()).toBe('light');
    expect(button(root, 'Switch to graveyard theme')).toBeTruthy();
  });

  it('still switches theme when saving fails, for example when storage is full', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const root = setup();
    expect(() => button(root, 'Switch to light theme').click()).not.toThrow();
    expect(theme()).toBe('light');
    type(notesOf(root), 'INC-1 P1 down');
    expect(root.querySelector('.headline')?.textContent).toContain('1 open');
  });
});

describe('Task 4: stale ghost', () => {
  const notes = '01:00 INC-1 P1 down\n11:00 INC-2 P3 slow\n10:00 INC-3 P2 api\n10:00 INC-3 resolved';

  function staleSetup(): HTMLElement {
    const root = setup();
    type(notesOf(root), notes);
    type(timeOf(root), '12:00');
    return root;
  }

  it('puts a ghost inside the Stale chip only', () => {
    const root = staleSetup();
    const chips = [...root.querySelectorAll('.chip.stale')];
    expect(chips).toHaveLength(1);
    expect(root.querySelectorAll('.ghost')).toHaveLength(1);
    expect(chips[0].querySelector('.ghost')).not.toBeNull();
    for (const chip of root.querySelectorAll('.chip:not(.stale)')) expect(chip.querySelector('.ghost')).toBeNull();
    expect(entryFor(root, 'INC-2')?.querySelector('.ghost')).toBeNull();
    expect(entryFor(root, 'INC-3')?.querySelector('.ghost')).toBeNull();
    expect(entryFor(root, 'INC-1')?.querySelector('.chip.stale .ghost')).not.toBeNull();
  });

  it('keeps the visible word Stale and hides the decorative ghost from assistive technology', () => {
    const root = staleSetup();
    const chip = root.querySelector('.chip.stale') as HTMLElement;
    const ghost = chip.querySelector('.ghost') as HTMLElement;
    expect(chip.textContent).toBe('Stale');
    expect(ghost.getAttribute('aria-hidden')).toBe('true');
    expect(ghost.textContent).toBe('');
    expect(ghost.children).toHaveLength(0);
    expect(ghost.hasAttribute('tabindex')).toBe(false);
    expect(ghost.hasAttribute('role')).toBe(false);
    expect(ghost.hasAttribute('aria-label')).toBe(false);
    expect(ghost.hasAttribute('title')).toBe(false);
  });

  it('draws the ghost with CSS only, with no image and no text', () => {
    expect(CSS).toMatch(/\.ghost\s*{[^}]*clip-path:\s*polygon/);
    expect(CSS).toMatch(/\.ghost\s*{[^}]*radial-gradient/);
    expect(document.querySelector('img, svg, canvas')).toBeNull();
    const ghostCss = /\.ghost\s*{[^}]*}/.exec(CSS)?.[0] ?? '';
    expect(ghostCss).not.toMatch(/url\(|content:/);
  });

  it('adds no ghost to the Markdown or Slack text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    overrideProperty(navigator, 'clipboard', { value: { writeText } });
    const root = staleSetup();
    button(root, 'Copy Markdown').click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toContain('STALE');
    expect(text).not.toMatch(/ghost|\u{1F47B}/u);
  });
});

describe('Task 4: sample boundary', () => {
  it('loads the sample at 04:59, one minute before INC-4821 turns stale', () => {
    const root = setup();
    button(root, 'Load sample shift').click();
    expect(timeOf(root).value).toBe('04:59');
    expect(entryFor(root, 'INC-4821')).toBeTruthy();
    expect(entryFor(root, 'INC-4821')?.querySelector('.chip.stale')).toBeNull();
    expect(entryFor(root, 'INC-4821')?.textContent).not.toContain('Last update');
  });

  it('shows the INC-4821 ghost when the clock moves from 04:59 to 05:00, and removes it going back', () => {
    const root = setup();
    button(root, 'Load sample shift').click();
    const ghosts = () => root.querySelectorAll('.chip.stale .ghost').length;
    const before = ghosts();
    type(timeOf(root), '05:00');
    expect(entryFor(root, 'INC-4821')?.querySelector('.chip.stale .ghost')).not.toBeNull();
    expect(entryFor(root, 'INC-4821')?.textContent).toContain('Last update 02:00');
    expect(ghosts()).toBe(before + 1);
    expect(root.querySelector('.headline')?.textContent).toContain(`${before + 1} stale`);
    type(timeOf(root), '04:59');
    expect(entryFor(root, 'INC-4821')?.querySelector('.chip.stale')).toBeNull();
    expect(ghosts()).toBe(before);
  });

  it('already shows other stale tickets at 04:59, so the ghost is visible on first load', () => {
    const root = setup();
    button(root, 'Load sample shift').click();
    const stale = [...root.querySelectorAll('li.entry')]
      .filter((li) => li.querySelector('.chip.stale .ghost'))
      .map((li) => li.querySelector('strong')?.textContent);
    expect(stale.sort()).toEqual(['CHG-3302', 'TKT-7755']);
  });
});

describe('Task 4: load sample and previous handover layout', () => {
  it('puts Load sample shift above every editor, in the input panel', () => {
    const root = setup();
    const load = button(root, 'Load sample shift');
    expect(load.closest('.panel')).toBe(root.querySelector('.panel'));
    const editors = root.querySelectorAll('textarea, input');
    expect(editors.length).toBeGreaterThan(0);
    for (const editor of editors) {
      expect(load.compareDocumentPosition(editor) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('keeps the input panel first in the document so it also leads on a narrow screen', () => {
    const root = setup();
    const panels = [...root.querySelectorAll('.panel')];
    expect(panels[0].querySelector('#notes')).not.toBeNull();
    expect(panels[1].querySelector('.output-body')).not.toBeNull();
  });

  it('uses a native closed details disclosure for the optional previous handover', () => {
    const root = setup();
    const details = root.querySelector('details.previous') as HTMLDetailsElement;
    expect(details).not.toBeNull();
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')?.textContent?.startsWith('Previous handover (optional)')).toBe(true);
    expect(details.contains(previousOf(root))).toBe(true);
    expect(root.querySelector('label[for="previous-handover"]')?.textContent).toBe('Previous handover (optional)');
    expect(previousOf(root).getAttribute('aria-describedby')).toBe('previous-hint');
  });

  it('updates the results live even while the previous handover is closed', () => {
    const root = setup();
    type(notesOf(root), 'INC-1 P1 down');
    const details = root.querySelector('details.previous') as HTMLDetailsElement;
    type(previousOf(root), '## Act first\n- **P1 \u00b7 INC-1** down');
    expect(details.open).toBe(false);
    expect(root.querySelector('.chip.carried')?.textContent).toBe('Carried over');
    expect(details.querySelector('summary')?.textContent).toBe('Previous handover (optional) 1 open ticket read');
  });

  it('opens for the sample, closes on Clear and opens again when a saved previous handover is restored', () => {
    const root = setup();
    const details = () => root.querySelector('details.previous') as HTMLDetailsElement;
    button(root, 'Load sample shift').click();
    expect(details().open).toBe(true);
    expect(details().querySelector('summary')?.textContent).toBe('Previous handover (optional) 3 open tickets read');
    button(root, 'Clear').click();
    expect(details().open).toBe(false);
    expect(details().querySelector('summary')?.textContent?.trim()).toBe('Previous handover (optional)');
    type(previousOf(root), '## Act first\n- **INC-1** a');
    expect((setup().querySelector('details.previous') as HTMLDetailsElement).open).toBe(true);
  });

  it('reports when a pasted previous handover has no open tickets', () => {
    const root = setup();
    type(previousOf(root), 'just some words');
    expect(root.querySelector('summary')?.textContent).toBe('Previous handover (optional) 0 open tickets read');
  });
});

/* ---- CSS checks: contrast, completeness, no external assets, motion, narrow screens ---- */

function tokens(block: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) found[m[1]] = m[2].toLowerCase();
  return found;
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function blockAfter(css: string, header: string): string {
  const start = css.indexOf(header);
  if (start < 0) return '';
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
  }
  return '';
}

const graveyard = tokens(/:root\s*{([^}]*)}/.exec(CSS)?.[1] ?? '');
const lightOnly = tokens(/:root\[data-theme='light'\]\s*{([^}]*)}/.exec(CSS)?.[1] ?? '');
const light = { ...graveyard, ...lightOnly };

const TEXT_PAIRS: Array<[string, string]> = [
  ['text', 'bg'],
  ['text', 'horizon'],
  ['text', 'panel'],
  ['text', 'field'],
  ['text', 'line'],
  ['muted', 'bg'],
  ['muted', 'horizon'],
  ['muted', 'panel'],
  ['muted', 'field'],
  ['button-text', 'button-bg'],
  ['button-text', 'button-hover-bg'],
  ['disabled-text', 'disabled-bg'],
  ['chip-1-text', 'chip-1-bg'],
  ['chip-2-text', 'chip-2-bg'],
  ['chip-3-text', 'chip-3-bg'],
  ['chip-4-text', 'chip-4-bg'],
  ['chip-due-text', 'chip-due-bg'],
  ['chip-carried-text', 'chip-carried-bg'],
  ['chip-stale-text', 'chip-stale-bg'],
];

const NON_TEXT_PAIRS: Array<[string, string]> = [
  ['field-border', 'field'],
  ['field-border', 'panel'],
  ['focus', 'bg'],
  ['focus', 'panel'],
  ['focus', 'field'],
  ['accent', 'panel'],
  ['accent', 'field'],
  ['ghost-body', 'chip-stale-bg'],
  ['ghost-eye', 'ghost-body'],
];

describe.each([
  ['graveyard', graveyard],
  ['light', light],
] as const)('Task 4: %s theme colours', (_name, palette) => {
  it.each(TEXT_PAIRS)('text %s on %s has at least 4.5:1 contrast (WCAG AA)', (fg, bg) => {
    expect(palette[fg], `--${fg}`).toBeTruthy();
    expect(palette[bg], `--${bg}`).toBeTruthy();
    expect(contrast(palette[fg], palette[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(NON_TEXT_PAIRS)('%s against %s has at least 3:1 contrast', (fg, bg) => {
    expect(contrast(palette[fg], palette[bg])).toBeGreaterThanOrEqual(3);
  });
});

describe('Task 4: stylesheet', () => {
  it('is deep indigo by default and defines a complete light alternative', () => {
    expect(graveyard.bg).toBeTruthy();
    expect(luminance(graveyard.bg)).toBeLessThan(0.02);
    expect(luminance(graveyard.panel)).toBeLessThan(0.05);
    expect(luminance(lightOnly.bg)).toBeGreaterThan(0.8);
    for (const name of Object.keys(graveyard)) expect(lightOnly[name], `light --${name}`).toBeTruthy();
    expect(CSS).toMatch(/:root\s*{\s*color-scheme:\s*dark/);
    expect(CSS).toMatch(/:root\[data-theme='light'\]\s*{\s*color-scheme:\s*light/);
  });

  it('uses electric amber only for the critical accent', () => {
    const amber = (palette: Record<string, string>) =>
      Object.entries(palette)
        .filter(([, value]) => value === '#ffb000')
        .map(([name]) => name)
        .sort();
    expect(amber(graveyard)).toEqual(['chip-1-bg', 'critical']);
    expect(amber(lightOnly)).toEqual(['chip-1-bg']);
    expect(CSS).toMatch(/\.entry-sev-1\s*{[^}]*var\(--critical\)/);
    expect(CSS).toMatch(/\.chip\.sev-1\s*{[^}]*var\(--chip-1-bg\)/);
  });

  it('loads nothing external: no url(), @import, font imports or addresses', () => {
    expect(CSS).not.toMatch(/url\(|@import|@font-face|https?:|\/\/[a-z]/i);
  });

  it('draws the fog and horizon with CSS gradients on decorative pseudo-elements that ignore the pointer', () => {
    expect(CSS).toMatch(/body::before\s*{[^}]*radial-gradient/);
    expect(CSS).toMatch(/body::after\s*{[^}]*linear-gradient/);
    for (const selector of ['body::before', 'body::after']) {
      expect(new RegExp(`${selector}\\s*{[^}]*pointer-events:\\s*none`).test(CSS), selector).toBe(true);
    }
  });

  it('keeps a visible 3px focus outline', () => {
    expect(CSS).toMatch(/:focus-visible\s*{[^}]*outline:\s*3px solid var\(--focus\)/);
  });

  it('only animates when the user has not asked for reduced motion', () => {
    const optIn = blockAfter(CSS, '@media (prefers-reduced-motion: no-preference)');
    const reduce = blockAfter(CSS, '@media (prefers-reduced-motion: reduce)');
    expect(optIn).toMatch(/animation:/);
    expect(reduce).toMatch(/animation:\s*none\s*!important/);
    expect(reduce).toMatch(/transition:\s*none\s*!important/);
    const outside = CSS.replace(optIn, '').replace(reduce, '');
    expect(outside).not.toMatch(/\banimation:/);
    expect(outside.match(/\btransition:/g)?.length).toBe(1);
  });

  it('adapts to a 360px screen: stacked panels, shrinkable grid items and wrapping text', () => {
    expect(CSS).toMatch(/@media \(max-width:\s*800px\)\s*{\s*\.panels\s*{\s*grid-template-columns:\s*1fr;/);
    expect(CSS).toMatch(/\.panels\s*>\s*\*\s*{\s*min-width:\s*0/);
    expect(CSS).toMatch(/\.app-header\s*{[^}]*flex-wrap:\s*wrap/);
    expect(CSS).toMatch(/\.toolbar\s*{[^}]*flex-wrap:\s*wrap/);
    expect(CSS).toMatch(/input,\s*textarea\s*{[^}]*max-width:\s*100%/);
    expect(CSS).toMatch(/\.entry\s*{[^}]*overflow-wrap:\s*anywhere/);
    expect(CSS).toMatch(/\.chips\s*{[^}]*flex-wrap:\s*wrap/);
    expect(CSS).not.toMatch(/(?<![-\w])width:\s*\d{3,}px/);
    expect(CSS).not.toMatch(/min-width:\s*\d{3,}px/);
  });
});
