// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText, downloadText, h, readStore, writeStore } from '../src/ui/dom';
import { overrideProperty, restoreProperties } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
  restoreProperties();
});

describe('ui/dom helpers', () => {
  it('R5.2 h() renders strings as text, not HTML', () => {
    const el = h('p', {}, '<img src=x onerror=alert(1)><b>hi</b>');
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('b')).toBeNull();
    expect(el.textContent).toBe('<img src=x onerror=alert(1)><b>hi</b>');
  });

  it('R5.2 h() ignores string event-handler attributes', () => {
    const el = h('div', { onclick: 'alert(1)' });
    expect(el.hasAttribute('onclick')).toBe(false);
  });

  it('h() sets attributes and classes, and a disabled button does not fire clicks', () => {
    const onClick = vi.fn();
    const el = h('button', { class: 'a b', disabled: true, 'data-x': 1, hidden: false, onClick }, 'Go');
    expect(el.className).toBe('a b');
    expect(el.hasAttribute('disabled')).toBe(true);
    expect(el.getAttribute('data-x')).toBe('1');
    expect(el.hasAttribute('hidden')).toBe(false);
    el.click();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('h() attaches listeners', () => {
    const onClick = vi.fn();
    const el = h('button', { disabled: true, onClick }, 'Go');
    expect(el.hasAttribute('disabled')).toBe(true);
    el.disabled = false;
    el.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('R4.1 copyText uses the async clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    overrideProperty(navigator, 'clipboard', { value: { writeText } });
    await expect(copyText('hello')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');
  });

  it('copyText falls back to a hidden textarea and execCommand', async () => {
    overrideProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    const exec = vi.fn().mockReturnValue(true);
    overrideProperty(document, 'execCommand', { value: exec });
    await expect(copyText('hello')).resolves.toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('copyText resolves false when every method fails', async () => {
    overrideProperty(navigator, 'clipboard', { value: undefined });
    overrideProperty(document, 'execCommand', {
      value: () => {
        throw new Error('no');
      },
    });
    await expect(copyText('hello')).resolves.toBe(false);
  });

  it('R4.3 downloadText saves the text under the given file name', () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:fake');
    const revokeObjectURL = vi.fn();
    overrideProperty(URL, 'createObjectURL', { value: createObjectURL });
    overrideProperty(URL, 'revokeObjectURL', { value: revokeObjectURL });
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    downloadText('night-a.md', '# Night A');
    expect(names).toEqual(['night-a.md']);
    expect(createObjectURL.mock.calls[0][0]).toBeInstanceOf(Blob);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:fake');
    expect(document.querySelector('a')).toBeNull();
  });

  it('R5.3 storage helpers survive unavailable storage', () => {
    overrideProperty(window, 'localStorage', {
      get() {
        throw new Error('denied');
      },
    });
    expect(readStore('k')).toBeNull();
    expect(writeStore('k', 'v')).toBe(false);
  });

  it('storage helpers round-trip when storage works', () => {
    expect(writeStore('k', 'v')).toBe(true);
    expect(readStore('k')).toBe('v');
    expect(readStore('missing')).toBeNull();
  });

  it('storage, clipboard and execCommand overrides do not leak between tests', () => {
    expect(readStore('missing')).toBeNull();
    expect(() => window.localStorage.getItem('x')).not.toThrow();
    expect(navigator.clipboard).toBeUndefined();
    expect(document.execCommand).toBeUndefined();
  });
});
