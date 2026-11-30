// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { mount } from '../src/main';
import { overrideProperty, restoreProperties } from './helpers';

const SRC = resolve(__dirname, '..', 'src');
const CSS = readFileSync(join(SRC, 'ui', 'style.css'), 'utf8');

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

function typeNotes(root: HTMLElement, text: string): void {
  const area = root.querySelector('textarea') as HTMLTextAreaElement;
  area.value = text;
  area.dispatchEvent(new Event('input', { bubbles: true }));
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : [path];
  });
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  restoreProperties();
});

describe('Requirement 4: share actions in the UI', () => {
  it('R4.4 disables the share actions while there is nothing to hand over', () => {
    const root = setup();
    for (const name of ['Copy Markdown', 'Copy for Slack', 'Download .md']) {
      expect(button(root, name).disabled).toBe(true);
    }
    typeNotes(root, 'INC-1 P1 down');
    for (const name of ['Copy Markdown', 'Copy for Slack', 'Download .md']) {
      expect(button(root, name).disabled).toBe(false);
    }
    typeNotes(root, '   \n');
    expect(button(root, 'Copy Markdown').disabled).toBe(true);
  });

  it('R4.1 "Copy Markdown" copies Markdown with every open ticket', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    overrideProperty(navigator, 'clipboard', { value: { writeText } });
    const root = setup();
    typeNotes(root, 'INC-1 P1 down\nCS-2 slow reports');
    button(root, 'Copy Markdown').click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toContain('## Act first');
    expect(text).toContain('INC-1');
    expect(text).toContain('CS-2');
    await vi.waitFor(() => expect(root.textContent).toContain('Copied Markdown'));
  });

  it('R4.2 "Copy for Slack" copies text with no Markdown headings', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    overrideProperty(navigator, 'clipboard', { value: { writeText } });
    const root = setup();
    typeNotes(root, 'INC-1 P1 down');
    button(root, 'Copy for Slack').click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(writeText.mock.calls[0][0]).not.toMatch(/^#/m);
  });

  it('shows "Copy failed" when copying fails', async () => {
    overrideProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('no')) } });
    overrideProperty(document, 'execCommand', { value: () => false });
    const root = setup();
    typeNotes(root, 'INC-1 P1 down');
    button(root, 'Copy Markdown').click();
    await vi.waitFor(() => expect(root.textContent).toContain('Copy failed'));
  });

  it('R4.3 "Download .md" downloads the Markdown as a file', () => {
    overrideProperty(URL, 'createObjectURL', { value: vi.fn().mockReturnValue('blob:x') });
    overrideProperty(URL, 'revokeObjectURL', { value: vi.fn() });
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    const root = setup();
    (root.querySelector('#shift-title') as HTMLInputElement).value = 'Night A';
    typeNotes(root, 'INC-1 P1 down');
    button(root, 'Download .md').click();
    expect(names).toEqual(['night-a.md']);
  });
});

describe('Requirement 3.9 and the two-panel UI', () => {
  it('shows the product title and the notes, title and time inputs', () => {
    const root = setup();
    expect(root.querySelector('h1')?.textContent).toBe('Graveyard Shift \u2014 The Haunted Handover Copilot');
    expect(root.querySelector('label[for="shift-title"]')).not.toBeNull();
    expect(root.querySelector('label[for="current-time"]')).not.toBeNull();
    expect(root.querySelector('label[for="notes"]')).not.toBeNull();
    expect(root.querySelectorAll('.panel')).toHaveLength(2);
  });

  it('R3.9 shows the headline for the notes', () => {
    const root = setup();
    typeNotes(root, 'INC-1 P1 down\nINC-2 resolved');
    expect(root.querySelector('.headline')?.textContent).toBe('1 open, 1 P1, 0 P2, 1 need action, 1 resolved');
  });

  it('Task 1 shows a Stale chip and a stale count in the live headline', () => {
    const root = setup();
    typeNotes(root, '09:00 INC-1 P1 down\n11:30 INC-2 P3 slow');
    expect(root.querySelector('.chip.stale')).toBeNull();
    expect(root.querySelector('.headline')?.textContent).not.toContain('stale');
    const time = root.querySelector('#current-time') as HTMLInputElement;
    time.value = '12:00';
    time.dispatchEvent(new Event('input', { bubbles: true }));
    const chips = [...root.querySelectorAll('.chip.stale')];
    expect(chips.map((c) => c.textContent)).toEqual(['Stale']);
    expect(root.querySelector('.headline')?.textContent).toBe('2 open, 1 P1, 0 P2, 1 need action, 0 resolved, 1 stale');
    expect(root.textContent).toContain('Last update 09:00');
    time.value = '11:59';
    time.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelector('.chip.stale')).toBeNull();
  });

  it('Task 2 has a labelled, optional previous handover input after the notes', () => {
    const root = setup();
    const label = root.querySelector('label[for="previous-handover"]');
    expect(label?.textContent).toBe('Previous handover (optional)');
    const areas = root.querySelectorAll('textarea');
    expect(areas).toHaveLength(2);
    expect(areas[0].id).toBe('notes');
    expect(areas[1].id).toBe('previous-handover');
    expect(areas[1].getAttribute('aria-describedby')).toBe('previous-hint');
    expect(root.querySelector('#previous-hint')).not.toBeNull();
    expect(root.querySelector('.chip.carried')).toBeNull();
  });

  it('Task 2 marks carried over tickets live as the previous handover is typed', () => {
    const root = setup();
    typeNotes(root, 'INC-1 P1 down\nINC-2 P3 slow\nINC-3 P2 api\nINC-4 new');
    expect(root.querySelector('.chip.carried')).toBeNull();
    const previous = root.querySelector('#previous-handover') as HTMLTextAreaElement;
    previous.value = [
      '## Act first',
      '- **P1 \u00b7 INC-1** blocked by INC-4',
      '## Resolved',
      '- **P3 \u00b7 INC-2** fixed',
      '## Keep an eye on',
      '- **P2 \u00b7 INC-3** api',
    ].join('\n');
    previous.dispatchEvent(new Event('input', { bubbles: true }));
    const marked = [...root.querySelectorAll('li.entry')]
      .filter((li) => li.querySelector('.chip.carried')?.textContent === 'Carried over')
      .map((li) => li.querySelector('strong')?.textContent);
    expect(marked).toEqual(['INC-1', 'INC-3']);
    expect(root.querySelector('.headline')?.textContent).toBe('4 open, 1 P1, 1 P2, 2 need action, 0 resolved');
    previous.value = '';
    previous.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelector('.chip.carried')).toBeNull();
  });

  it('Task 2 loads a fictional previous handover with the sample so carry-over shows at once', () => {
    const root = setup();
    button(root, 'Load sample shift').click();
    expect((root.querySelector('#previous-handover') as HTMLTextAreaElement).value).toContain('## Act first');
    const marked = [...root.querySelectorAll('li.entry')]
      .filter((li) => li.querySelector('.chip.carried'))
      .map((li) => li.querySelector('strong')?.textContent)
      .sort();
    expect(marked).toEqual(['INC-4821', 'REQ-2088', 'TKT-7755']);
  });

  it('Task 2 Clear resets both notes and the previous handover', () => {
    const root = setup();
    button(root, 'Load sample shift').click();
    button(root, 'Clear').click();
    for (const area of root.querySelectorAll('textarea')) expect((area as HTMLTextAreaElement).value).toBe('');
    expect(root.querySelector('.chip.carried')).toBeNull();
    expect(JSON.parse(localStorage.getItem('graveyard-shift:v1') ?? '{}')).toMatchObject({ notes: '', previous: '' });
  });

  it('Task 2 saves the previous handover and restores it on the next visit', () => {
    const first = setup();
    typeNotes(first, 'INC-1 P1 down');
    const previous = first.querySelector('#previous-handover') as HTMLTextAreaElement;
    previous.value = '## Act first\n- **INC-1** a';
    previous.dispatchEvent(new Event('input', { bubbles: true }));
    const second = setup();
    expect((second.querySelector('#previous-handover') as HTMLTextAreaElement).value).toContain('INC-1');
    expect(second.querySelector('.chip.carried')?.textContent).toBe('Carried over');
  });

  it('Task 2 still reads state saved before the previous handover existed', () => {
    localStorage.setItem('graveyard-shift:v1', JSON.stringify({ title: 'Old', notes: 'INC-7 P1 down', now: '08:00' }));
    const root = setup();
    expect((root.querySelector('textarea') as HTMLTextAreaElement).value).toBe('INC-7 P1 down');
    expect((root.querySelector('#previous-handover') as HTMLTextAreaElement).value).toBe('');
    expect((root.querySelector('#shift-title') as HTMLInputElement).value).toBe('Old');
    expect(root.querySelector('.headline')?.textContent).toContain('1 open');
  });

  it('Task 2 shows previous handover text only as plain text and keeps it out of the page', () => {
    const root = setup();
    typeNotes(root, 'INC-1 P1 down');
    const previous = root.querySelector('#previous-handover') as HTMLTextAreaElement;
    previous.value = '## Act first\n- **INC-1** <img src=x onerror=alert(1)>';
    previous.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('.output-body')?.textContent).not.toContain('<img');
  });

  it('Task 3 shows every customer and reads the new severity and 12-hour time forms', () => {
    const root = setup();
    typeNotes(root, '3:05pm [Marlow Freight] [Quillon Labs] INC-1 Priority 1 api down cust: Bluebird Bakery, @mira');
    expect(root.querySelector('.chip.sev-1')?.textContent).toBe('P1 Critical');
    expect(root.querySelector('.entry-meta')?.textContent).toContain(
      'Customers: Marlow Freight / Quillon Labs / Bluebird Bakery',
    );
    const time = root.querySelector('#current-time') as HTMLInputElement;
    time.value = '18:04';
    time.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelector('.chip.stale')).toBeNull();
    time.value = '18:05';
    time.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelector('.chip.stale')?.textContent).toBe('Stale');
  });

  it('Task 3 labels a single customer in the singular', () => {
    const root = setup();
    typeNotes(root, 'INC-1 P1 api down [Marlow Freight]');
    expect(root.querySelector('.entry-meta')?.textContent).toBe('Customer: Marlow Freight');
  });

  it('loads the fictional sample and flags due soon from its time', () => {
    const root = setup();
    button(root, 'Load sample shift').click();
    expect(root.querySelector('[data-section="actFirst"]')).not.toBeNull();
    expect(root.textContent).toContain('Due soon');
    button(root, 'Clear').click();
    expect((root.querySelector('textarea') as HTMLTextAreaElement).value).toBe('');
    expect(root.textContent).toContain('Nothing to hand over yet.');
  });

  it('restores saved notes on the next visit', () => {
    typeNotes(setup(), 'INC-9 P2 saved line');
    const root = setup();
    expect((root.querySelector('textarea') as HTMLTextAreaElement).value).toBe('INC-9 P2 saved line');
  });
});

describe('Requirement 5: privacy and safety', () => {
  it('R5.1 the app source has no network calls, analytics or external URLs', () => {
    const forbidden = /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|importScripts|https?:\/\//;
    for (const file of sourceFiles(SRC)) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(forbidden);
    }
    const html = readFileSync(resolve(__dirname, '..', 'index.html'), 'utf8');
    expect(html).not.toMatch(/https?:\/\//);
  });

  it('R5.1 the package has no runtime dependencies', () => {
    const pkg = JSON.parse(readFileSync(resolve(__dirname, '..', 'package.json'), 'utf8')) as Record<string, unknown>;
    expect(pkg.dependencies).toBeUndefined();
  });

  it('R5.2 renders note text as plain text, not HTML', () => {
    const root = setup();
    typeNotes(root, '<img src=x onerror=alert(1)> INC-1 P1 <b>bold</b> [<i>Acme</i>] @<u>me</u>');
    const output = root.querySelector('.output-body') as HTMLElement;
    expect(output.querySelector('img, b, i, u, script')).toBeNull();
    expect(output.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(output.textContent).toContain('<b>bold</b>');
  });

  it('R5.3 keeps working when browser storage is unavailable', () => {
    overrideProperty(window, 'localStorage', {
      get() {
        throw new Error('denied');
      },
    });
    const root = setup();
    typeNotes(root, 'INC-1 P1 down');
    expect(root.querySelector('.headline')?.textContent).toContain('1 open');
  });
});

describe('Requirement 6: accessibility and design', () => {
  it('R6.1 every control is a native, keyboard-reachable element with a visible focus style', () => {
    const root = setup();
    const controls = root.querySelectorAll('button, input, textarea');
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      expect(control.hasAttribute('tabindex')).toBe(false);
      expect(control.closest('[aria-hidden="true"]')).toBeNull();
    }
    expect(root.querySelectorAll('[onclick], [role="button"]')).toHaveLength(0);
    expect(CSS).toMatch(/:focus-visible\s*{[^}]*outline:\s*3px solid/);
  });

  it('R6.1 every input has a label', () => {
    const root = setup();
    for (const control of root.querySelectorAll('input, textarea')) {
      expect(root.querySelector(`label[for="${control.id}"]`), control.id).not.toBeNull();
    }
  });

  it('R6.2 severity and section are shown as text, not colour alone', () => {
    const root = setup();
    typeNotes(root, 'INC-1 P1 down\nINC-2 P3 please confirm\nINC-3 P4 slow\nINC-4 resolved\nnote');
    const headings = [...root.querySelectorAll('.brief-section h3')].map((h) => h.textContent);
    expect(headings).toEqual([
      'Act first (1)',
      'Do this shift (1)',
      'Keep an eye on (1)',
      'Resolved (1)',
      'FYI (1)',
    ]);
    const chips = [...root.querySelectorAll('.chip')].map((c) => c.textContent);
    expect(chips).toEqual(['P1 Critical', 'P3 Medium', 'P4 Low']);
  });

  it('R6.2 each severity chip also differs by border style, not only colour', () => {
    const styles = [1, 2, 3, 4].map((n) => new RegExp(`\\.chip\\.sev-${n}\\s*{[^}]*border-style:\\s*(\\w+)`).exec(CSS)?.[1]);
    expect(new Set(styles).size).toBe(4);
  });

  it('R6.3 stacks the panels on a narrow viewport', () => {
    expect(CSS).toMatch(/@media \(max-width:\s*\d+px\)\s*{\s*\.panels\s*{\s*grid-template-columns:\s*1fr;/);
  });

  it('R6.4 removes transitions when reduced motion is preferred', () => {
    expect(CSS).toMatch(/@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*transition:\s*none/);
  });
});
