export type ShortcutId = 'markdown' | 'slack';

export interface Shortcut {
  id: ShortcutId;
  /** Lower-case letter the shortcut is named after. */
  letter: string;
  /** Physical key, used when the typed character is not a plain letter (for example Option on a Mac). */
  code: string;
}

/** The two copy shortcuts. Both use Alt+Shift, which browsers and screen readers rarely claim. */
export const SHORTCUTS: readonly Shortcut[] = [
  { id: 'markdown', letter: 'm', code: 'KeyM' },
  { id: 'slack', letter: 's', code: 'KeyS' },
];

/** What a key event needs to expose. A real KeyboardEvent satisfies this. */
export interface KeyInput {
  altKey: boolean;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  key: string;
  code: string;
  isComposing?: boolean;
  keyCode?: number;
  getModifierState?(key: string): boolean;
}

export function shortcutFor(id: ShortcutId): Shortcut {
  const found = SHORTCUTS.find((shortcut) => shortcut.id === id);
  if (!found) throw new Error(`Unknown shortcut ${id}`);
  return found;
}

/** Value for aria-keyshortcuts. ARIA names the Option key "Alt". */
export function ariaKeyShortcuts(shortcut: Shortcut): string {
  return `Alt+Shift+${shortcut.letter.toUpperCase()}`;
}

export function isApplePlatform(userAgent: string): boolean {
  return /Mac|iPhone|iPad|iPod/i.test(userAgent);
}

/** Key names to show on screen: Option on Apple devices, Alt elsewhere. */
export function shortcutKeys(shortcut: Shortcut, apple: boolean): string[] {
  return [apple ? 'Option' : 'Alt', 'Shift', shortcut.letter.toUpperCase()];
}

/**
 * Which shortcut a key press is, or null.
 * Needs exactly Alt+Shift: Ctrl, Cmd and AltGr (which many layouts use to type characters) never match,
 * so normal copy and text entry are untouched.
 * A typed ASCII letter wins, which keeps Dvorak and similar layouts right. Anything else, such as
 * the special characters Option produces on a Mac or a non-Latin layout, falls back to the physical key.
 */
export function matchShortcut(input: KeyInput): Shortcut | null {
  if (!input.altKey || !input.shiftKey || input.ctrlKey || input.metaKey) return null;
  if (input.getModifierState?.('AltGraph')) return null;
  const letter = /^[a-z]$/i.test(input.key) ? input.key.toLowerCase() : null;
  return SHORTCUTS.find((shortcut) => (letter === null ? shortcut.code === input.code : shortcut.letter === letter)) ?? null;
}

/** True while an input method (IME) is composing text. keyCode 229 is how some browsers report it. */
export function isComposing(input: Pick<KeyInput, 'isComposing' | 'keyCode'>): boolean {
  return input.isComposing === true || input.keyCode === 229;
}

/** True when the target is somewhere a person types: any input, textarea, select or editable content. */
export function isEditingText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return true;
  return target.isContentEditable === true || target.closest('[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]') !== null;
}

/**
 * Listen for the shortcuts on a document. run(id) returns true when it did the action.
 * Only then is the key press consumed, so an inactive shortcut leaves the browser's own behaviour alone.
 * Returns a function that removes the listeners.
 */
export function installShortcuts(doc: Document, run: (id: ShortcutId) => boolean): () => void {
  let composing = false;
  const startComposing = () => {
    composing = true;
  };
  const stopComposing = () => {
    composing = false;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.repeat || composing || isComposing(event)) return;
    if (isEditingText(event.target) || isEditingText(doc.activeElement)) return;
    const shortcut = matchShortcut(event);
    if (shortcut && run(shortcut.id)) event.preventDefault();
  };
  doc.addEventListener('keydown', onKeyDown);
  doc.addEventListener('compositionstart', startComposing, true);
  doc.addEventListener('compositionend', stopComposing, true);
  return () => {
    doc.removeEventListener('keydown', onKeyDown);
    doc.removeEventListener('compositionstart', startComposing, true);
    doc.removeEventListener('compositionend', stopComposing, true);
  };
}
