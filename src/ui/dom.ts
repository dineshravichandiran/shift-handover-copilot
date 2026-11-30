export type Child = string | Node | null | false | undefined;
export type Props = Record<string, string | number | boolean | EventListener | undefined>;

/**
 * Build an element. Strings become text nodes, never markup.
 * Function props named onX become event listeners; string props named onX are ignored.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (typeof value === 'function') {
      if (name.startsWith('on')) el.addEventListener(name.slice(2).toLowerCase(), value);
    } else if (name.startsWith('on')) {
      continue;
    } else if (name === 'class') {
      el.className = String(value);
    } else {
      el.setAttribute(name, value === true ? '' : String(value));
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    el.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return el;
}

interface FocusSnapshot {
  element: HTMLElement | null;
  selection: { start: number; end: number; direction: 'forward' | 'backward' | 'none' } | null;
}

function takeFocusSnapshot(): FocusSnapshot {
  const active = document.activeElement;
  const element = active instanceof HTMLElement && active !== document.body ? active : null;
  let selection: FocusSnapshot['selection'] = null;
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const { selectionStart, selectionEnd, selectionDirection } = element;
    if (selectionStart !== null && selectionEnd !== null) {
      selection = { start: selectionStart, end: selectionEnd, direction: selectionDirection ?? 'none' };
    }
  }
  return { element, selection };
}

/** Put focus, and any text selection, back where it was before the fallback borrowed focus. */
function restoreFocus({ element, selection }: FocusSnapshot): void {
  if (!element || !element.isConnected) return;
  element.focus({ preventScroll: true });
  if (selection && (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
    try {
      element.setSelectionRange(selection.start, selection.end, selection.direction);
    } catch {
      // Some input types do not support selection ranges.
    }
  }
}

function copyWithTextarea(text: string): boolean {
  const before = takeFocusSnapshot();
  const area = h('textarea', { readonly: true, 'aria-hidden': 'true', tabindex: -1 });
  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.append(area);
  area.focus({ preventScroll: true });
  area.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  area.remove();
  restoreFocus(before);
  return copied;
}

/** Copy text. Falls back to a hidden textarea. Resolves false when both fail. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the textarea fallback
  }
  return copyWithTextarea(text);
}

/** Save text as a local file using a temporary object URL. */
export function downloadText(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const link = h('a', { href: url, download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Read from local storage. Returns null when storage is unavailable. */
export function readStore(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Write to local storage. Returns false when storage is unavailable. */
export function writeStore(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
