// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../src/main';
import { copyText } from '../src/ui/dom';
import {
  SHORTCUTS,
  ariaKeyShortcuts,
  installShortcuts,
  isApplePlatform,
  isComposing,
  isEditingText,
  matchShortcut,
  shortcutFor,
  shortcutKeys,
  type KeyInput,
} from '../src/ui/shortcuts';
import { overrideProperty, restoreProperties } from './helpers';

const keys = (init: Partial<KeyInput>): KeyInput => ({
  altKey: false,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  key: '',
  code: '',
  ...init,
});

function press(target: EventTarget, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    altKey: true,
    shiftKey: true,
    key: 'M',
    code: 'KeyM',
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

const SLACK = { key: 'S', code: 'KeyS' };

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

function mockClipboard() {
  const writeText = vi.fn().mockResolvedValue(undefined);
  overrideProperty(navigator, 'clipboard', { value: { writeText } });
  return writeText;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  restoreProperties();
  document.body.replaceChildren();
  document.documentElement.removeAttribute('data-theme');
});

describe('Task 5: matching the key press', () => {
  it.each([
    ['M uppercase', { key: 'M', code: 'KeyM' }, 'markdown'],
    ['m lowercase', { key: 'm', code: 'KeyM' }, 'markdown'],
    ['S uppercase', { key: 'S', code: 'KeyS' }, 'slack'],
    ['s lowercase', { key: 's', code: 'KeyS' }, 'slack'],
    ['Mac Option+Shift+M types a special character', { key: '\u00c2', code: 'KeyM' }, 'markdown'],
    ['Mac Option+Shift+S types a special character', { key: '\u00cd', code: 'KeyS' }, 'slack'],
    ['dead key falls back to the physical key', { key: 'Dead', code: 'KeyS' }, 'slack'],
    ['Dvorak types m on a different physical key', { key: 'm', code: 'KeyB' }, 'markdown'],
    ['Dvorak types s on a different physical key', { key: 's', code: 'Semicolon' }, 'slack'],
    ['Cyrillic layout uses the physical key', { key: '\u044c', code: 'KeyM' }, 'markdown'],
    ['Cyrillic layout uses the physical S key', { key: '\u044b', code: 'KeyS' }, 'slack'],
  ])('Alt+Shift: %s', (_name, key, id) => {
    expect(matchShortcut(keys({ altKey: true, shiftKey: true, ...key }))?.id).toBe(id);
  });

  it.each([
    ['plain letter', { key: 'm', code: 'KeyM' }],
    ['Alt only', { altKey: true, key: 'm', code: 'KeyM' }],
    ['Shift only', { shiftKey: true, key: 'M', code: 'KeyM' }],
    ['Ctrl+C copy', { ctrlKey: true, key: 'c', code: 'KeyC' }],
    ['Cmd+C copy', { metaKey: true, key: 'c', code: 'KeyC' }],
    ['Ctrl+Alt+Shift+M', { altKey: true, shiftKey: true, ctrlKey: true, key: 'M', code: 'KeyM' }],
    ['Cmd+Alt+Shift+M', { altKey: true, shiftKey: true, metaKey: true, key: 'M', code: 'KeyM' }],
    ['another letter', { altKey: true, shiftKey: true, key: 'K', code: 'KeyK' }],
    ['a typed letter that is not ours on a physical M key', { altKey: true, shiftKey: true, key: 'x', code: 'KeyM' }],
    ['no key at all', { altKey: true, shiftKey: true, key: '', code: '' }],
    ['a modifier key itself', { altKey: true, shiftKey: true, key: 'Shift', code: 'ShiftLeft' }],
  ])('does not match %s', (_name, key) => {
    expect(matchShortcut(keys(key))).toBeNull();
  });

  it('does not match when AltGr is held, because layouts use it to type characters', () => {
    const altGr = keys({ altKey: true, shiftKey: true, key: 'M', code: 'KeyM', getModifierState: (k) => k === 'AltGraph' });
    expect(matchShortcut(altGr)).toBeNull();
    expect(matchShortcut({ ...altGr, getModifierState: () => false })?.id).toBe('markdown');
  });

  it('describes each shortcut for ARIA and for the screen', () => {
    expect(SHORTCUTS.map((s) => s.id)).toEqual(['markdown', 'slack']);
    expect(ariaKeyShortcuts(shortcutFor('markdown'))).toBe('Alt+Shift+M');
    expect(ariaKeyShortcuts(shortcutFor('slack'))).toBe('Alt+Shift+S');
    expect(shortcutKeys(shortcutFor('markdown'), false)).toEqual(['Alt', 'Shift', 'M']);
    expect(shortcutKeys(shortcutFor('slack'), true)).toEqual(['Option', 'Shift', 'S']);
    expect(isApplePlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe(true);
    expect(isApplePlatform('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)')).toBe(true);
    expect(isApplePlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe(false);
    expect(isApplePlatform('Mozilla/5.0 (X11; Linux x86_64)')).toBe(false);
  });

  it('recognises input method composition', () => {
    expect(isComposing({ isComposing: true })).toBe(true);
    expect(isComposing({ keyCode: 229 })).toBe(true);
    expect(isComposing({ isComposing: false, keyCode: 77 })).toBe(false);
    expect(isComposing({})).toBe(false);
  });

  it('recognises places where a person types', () => {
    const make = (html: string): HTMLElement => {
      const holder = document.createElement('div');
      holder.innerHTML = html;
      return holder.firstElementChild as HTMLElement;
    };
    for (const html of [
      '<input type="text">',
      '<input type="time">',
      '<textarea></textarea>',
      '<select></select>',
      '<div contenteditable="true"></div>',
      '<div contenteditable=""></div>',
      '<div contenteditable="plaintext-only"></div>',
      '<div contenteditable="true"><span>inner</span></div>',
    ]) {
      const el = make(html);
      const target = el.querySelector('span') ?? el;
      expect(isEditingText(target), html).toBe(true);
    }
    for (const html of ['<button></button>', '<summary>x</summary>', '<div contenteditable="false"></div>', '<p>text</p>']) {
      expect(isEditingText(make(html)), html).toBe(false);
    }
    expect(isEditingText(null)).toBe(false);
    expect(isEditingText(document)).toBe(false);
    expect(isEditingText(document.body)).toBe(false);
  });
});

describe('Task 5: the listener', () => {
  it('runs the action and consumes the key only when the action says it did something', () => {
    const run = vi.fn<(id: string) => boolean>().mockReturnValue(true);
    const remove = installShortcuts(document, run);
    expect(press(document).defaultPrevented).toBe(true);
    expect(run).toHaveBeenLastCalledWith('markdown');
    expect(press(document, SLACK).defaultPrevented).toBe(true);
    expect(run).toHaveBeenLastCalledWith('slack');
    run.mockReturnValue(false);
    expect(press(document).defaultPrevented).toBe(false);
    remove();
  });

  it('removes its listeners', () => {
    const run = vi.fn().mockReturnValue(true);
    installShortcuts(document, run)();
    press(document);
    expect(run).not.toHaveBeenCalled();
  });

  it('ignores key repeat, composition, events already handled and typing places', () => {
    const run = vi.fn().mockReturnValue(true);
    const remove = installShortcuts(document, run);
    const area = document.createElement('textarea');
    document.body.append(area);

    expect(press(document, { repeat: true }).defaultPrevented).toBe(false);
    expect(press(document, { isComposing: true }).defaultPrevented).toBe(false);
    expect(press(document, { keyCode: 229 }).defaultPrevented).toBe(false);
    expect(press(area).defaultPrevented).toBe(false);

    area.focus();
    expect(press(document).defaultPrevented).toBe(false);
    area.blur();

    document.dispatchEvent(new Event('compositionstart'));
    expect(press(document).defaultPrevented).toBe(false);
    document.dispatchEvent(new Event('compositionend'));
    expect(run).not.toHaveBeenCalled();
    expect(press(document).defaultPrevented).toBe(true);
    expect(run).toHaveBeenCalledOnce();

    remove();
  });

  it('ignores a key press that something earlier already handled', () => {
    const run = vi.fn().mockReturnValue(true);
    const earlier = (event: Event) => event.preventDefault();
    document.addEventListener('keydown', earlier);
    const remove = installShortcuts(document, run);
    press(document);
    expect(run).not.toHaveBeenCalled();
    document.removeEventListener('keydown', earlier);
    remove();
  });
});

describe('Task 5: shortcuts in the app', () => {
  it('shows the shortcuts on screen and names them on the buttons', () => {
    const root = setup();
    const legend = root.querySelector('p.shortcuts') as HTMLElement;
    expect([...legend.querySelectorAll('kbd')].map((k) => k.textContent)).toEqual(['Alt', 'Shift', 'M', 'Alt', 'Shift', 'S']);
    expect(legend.textContent).toContain('Copy Markdown');
    expect(legend.textContent).toContain('Copy for Slack');
    expect(legend.textContent).toContain('Not while typing in a field.');
    expect(button(root, 'Copy Markdown').getAttribute('aria-keyshortcuts')).toBe('Alt+Shift+M');
    expect(button(root, 'Copy for Slack').getAttribute('aria-keyshortcuts')).toBe('Alt+Shift+S');
    expect(button(root, 'Download .md').hasAttribute('aria-keyshortcuts')).toBe(false);
    for (const [name, id] of [['Copy Markdown', 'shortcut-markdown'], ['Copy for Slack', 'shortcut-slack']]) {
      const hint = root.querySelector(`#${id}`);
      expect(button(root, name).getAttribute('aria-describedby')).toBe(id);
      expect(hint?.textContent).toContain(name);
    }
  });

  it('shows Option instead of Alt on Apple devices but keeps the ARIA name Alt', () => {
    overrideProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' });
    const root = setup();
    expect([...root.querySelectorAll('p.shortcuts kbd')].map((k) => k.textContent)).toEqual([
      'Option', 'Shift', 'M', 'Option', 'Shift', 'S',
    ]);
    expect(button(root, 'Copy Markdown').getAttribute('aria-keyshortcuts')).toBe('Alt+Shift+M');
  });

  it('does nothing while there is nothing to hand over, and leaves the key to the browser', () => {
    const writeText = mockClipboard();
    const root = setup();
    expect(button(root, 'Copy Markdown').disabled).toBe(true);
    expect(root.querySelector('.shortcuts-state')?.textContent).toBe('Inactive until there is something to hand over.');
    expect(press(document).defaultPrevented).toBe(false);
    expect(press(document, SLACK).defaultPrevented).toBe(false);
    expect(writeText).not.toHaveBeenCalled();
    expect(root.querySelector('.action-status')?.textContent).toBe('');
  });

  it('Alt+Shift+M copies the same Markdown as the button and announces it', async () => {
    const writeText = mockClipboard();
    const root = setup();
    type(notesOf(root), 'INC-1 P1 api down\nCS-2 slow reports');
    expect(root.querySelector('.shortcuts-state')?.textContent).toBe('');

    const event = press(document);
    expect(event.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(root.querySelector('.action-status')?.textContent).toBe('Copied Markdown'));
    button(root, 'Copy Markdown').click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    const [byKey, byButton] = writeText.mock.calls.map((call) => call[0] as string);
    expect(byKey).toBe(byButton);
    expect(byKey).toContain('## Act first');
    expect(byKey).toContain('INC-1');
    expect(byKey).toContain('CS-2');
  });

  it('Alt+Shift+S copies Slack text with no Markdown headings', async () => {
    const writeText = mockClipboard();
    const root = setup();
    type(notesOf(root), 'INC-1 P1 api down');
    expect(press(document, SLACK).defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0][0]).not.toMatch(/^#/m);
    expect(writeText.mock.calls[0][0]).toContain('*Act first*');
    await vi.waitFor(() => expect(root.querySelector('.action-status')?.textContent).toBe('Copied for Slack'));
  });

  it('works with the Mac Option key characters', async () => {
    const writeText = mockClipboard();
    const root = setup();
    type(notesOf(root), 'INC-1 P1 api down');
    press(document, { key: '\u00c2', code: 'KeyM' });
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce());
  });

  it('works while a button has focus and leaves focus where it was', async () => {
    mockClipboard();
    const root = setup();
    type(notesOf(root), 'INC-1 P1 api down');
    const slack = button(root, 'Copy for Slack');
    slack.focus();
    press(slack, SLACK);
    await vi.waitFor(() => expect(root.querySelector('.action-status')?.textContent).toBe('Copied for Slack'));
    expect(document.activeElement).toBe(slack);
  });

  it('never fires while typing in the notes, title, time or previous handover fields', () => {
    const writeText = mockClipboard();
    const root = setup();
    type(notesOf(root), 'INC-1 P1 api down');
    for (const field of [
      notesOf(root),
      root.querySelector('#shift-title') as HTMLElement,
      timeOf(root),
      root.querySelector('#previous-handover') as HTMLElement,
    ]) {
      expect(press(field).defaultPrevented, field.id).toBe(false);
      field.focus();
      expect(press(document, SLACK).defaultPrevented, `${field.id} focused`).toBe(false);
      field.blur();
    }
    expect(writeText).not.toHaveBeenCalled();
  });

  it('leaves regular copy and paste keys alone', () => {
    const writeText = mockClipboard();
    const root = setup();
    type(notesOf(root), 'INC-1 P1 api down');
    for (const init of [
      { ctrlKey: true, altKey: false, shiftKey: false, key: 'c', code: 'KeyC' },
      { metaKey: true, altKey: false, shiftKey: false, key: 'c', code: 'KeyC' },
      { ctrlKey: true, altKey: false, shiftKey: false, key: 'v', code: 'KeyV' },
      { ctrlKey: true, altKey: false, shiftKey: false, key: 'a', code: 'KeyA' },
      { altKey: false, shiftKey: false, key: 'm', code: 'KeyM' },
      { altKey: false, shiftKey: true, key: 'M', code: 'KeyM' },
      { altKey: true, shiftKey: false, key: 'm', code: 'KeyM' },
      { ctrlKey: true, altKey: true, shiftKey: true, key: 'M', code: 'KeyM' },
    ]) {
      expect(press(document, init).defaultPrevented).toBe(false);
    }
    expect(writeText).not.toHaveBeenCalled();
  });

  it('ignores input method composition and key repeat', async () => {
    const writeText = mockClipboard();
    const root = setup();
    type(notesOf(root), 'INC-1 P1 api down');
    expect(press(document, { isComposing: true }).defaultPrevented).toBe(false);
    expect(press(document, { keyCode: 229 }).defaultPrevented).toBe(false);
    document.dispatchEvent(new Event('compositionstart'));
    expect(press(document).defaultPrevented).toBe(false);
    document.dispatchEvent(new Event('compositionend'));
    expect(press(document, { repeat: true }).defaultPrevented).toBe(false);
    expect(writeText).not.toHaveBeenCalled();
    expect(press(document).defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce());
  });

  it('is inactive again after Clear', () => {
    mockClipboard();
    const root = setup();
    type(notesOf(root), 'INC-1 P1 api down');
    expect(press(document).defaultPrevented).toBe(true);
    button(root, 'Clear').click();
    expect(press(document).defaultPrevented).toBe(false);
    expect(root.querySelector('.shortcuts-state')?.textContent).toBe('Inactive until there is something to hand over.');
  });

  it('does not stack listeners when the app is mounted again', async () => {
    const writeText = mockClipboard();
    setup();
    const root = setup();
    type(notesOf(root), 'INC-1 P1 api down');
    press(document);
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(writeText).toHaveBeenCalledOnce();
  });

  it('keeps the 04:59 to 05:00 ghost demo visible in the copied text', async () => {
    const writeText = mockClipboard();
    const root = setup();
    button(root, 'Load sample shift').click();
    const incidentLine = (text: string) => text.split('\n').find((line) => line.includes('INC-4821')) ?? '';

    press(document);
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(incidentLine(writeText.mock.calls[0][0] as string)).not.toContain('STALE');

    type(timeOf(root), '05:00');
    expect(root.querySelector('li.entry .chip.stale .ghost')).not.toBeNull();
    press(document);
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    expect(incidentLine(writeText.mock.calls[1][0] as string)).toContain('STALE');
  });
});

describe('Task 5: the legacy clipboard fallback restores focus', () => {
  function legacyOnly(onCopy?: () => boolean) {
    overrideProperty(navigator, 'clipboard', { value: undefined });
    const focusDuringCopy: Array<string | undefined> = [];
    const exec = vi.fn(() => {
      focusDuringCopy.push(document.activeElement?.tagName);
      return onCopy ? onCopy() : true;
    });
    overrideProperty(document, 'execCommand', { value: exec });
    return { exec, focusDuringCopy };
  }

  it('gives focus back to the button that was focused', async () => {
    const { focusDuringCopy } = legacyOnly();
    const target = document.createElement('button');
    document.body.append(target);
    target.focus();
    await expect(copyText('hello')).resolves.toBe(true);
    expect(focusDuringCopy).toEqual(['TEXTAREA']);
    expect(document.activeElement).toBe(target);
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('gives focus and the text selection back to a field', async () => {
    legacyOnly();
    const field = document.createElement('textarea');
    field.value = 'hello world';
    document.body.append(field);
    field.focus();
    field.setSelectionRange(2, 7, 'backward');
    await copyText('copied text');
    expect(document.activeElement).toBe(field);
    expect([field.selectionStart, field.selectionEnd, field.selectionDirection]).toEqual([2, 7, 'backward']);
    expect(field.value).toBe('hello world');
  });

  it('copes with inputs that have no text selection', async () => {
    legacyOnly();
    const field = document.createElement('input');
    field.type = 'time';
    document.body.append(field);
    field.focus();
    await expect(copyText('x')).resolves.toBe(true);
    expect(document.activeElement).toBe(field);
  });

  it('restores focus when the copy command fails or throws', async () => {
    const target = document.createElement('button');
    document.body.append(target);
    target.focus();

    legacyOnly(() => false);
    await expect(copyText('x')).resolves.toBe(false);
    expect(document.activeElement).toBe(target);

    restoreProperties();
    legacyOnly(() => {
      throw new Error('blocked');
    });
    await expect(copyText('x')).resolves.toBe(false);
    expect(document.activeElement).toBe(target);
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('leaves nothing focused when nothing was focused', async () => {
    legacyOnly();
    (document.activeElement as HTMLElement | null)?.blur();
    await expect(copyText('x')).resolves.toBe(true);
    expect(document.activeElement).toBe(document.body);
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('does not use the fallback, and so never moves focus, when the async clipboard works', async () => {
    const writeText = mockClipboard();
    const exec = vi.fn();
    overrideProperty(document, 'execCommand', { value: exec });
    const target = document.createElement('button');
    document.body.append(target);
    target.focus();
    await copyText('x');
    expect(writeText).toHaveBeenCalledWith('x');
    expect(exec).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(target);
  });
});
