import { readStore, writeStore } from './dom';

export type Theme = 'graveyard' | 'light';

export const THEME_KEY = 'graveyard-shift:theme';
export const DEFAULT_THEME: Theme = 'graveyard';

/** Only the exact string "light" selects the light theme. Anything else is the graveyard default. */
export function parseTheme(value: string | null): Theme {
  return value === 'light' ? 'light' : DEFAULT_THEME;
}

/** Saved theme, or the graveyard default when nothing is saved or storage is unavailable. */
export function loadTheme(): Theme {
  return parseTheme(readStore(THEME_KEY));
}

/** Remember the theme. Returns false when storage is unavailable; the theme still applies for this visit. */
export function saveTheme(theme: Theme): boolean {
  return writeStore(THEME_KEY, theme);
}

/** Set the theme on the page. CSS reads the data-theme attribute. */
export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme);
}

export function otherTheme(theme: Theme): Theme {
  return theme === 'graveyard' ? 'light' : 'graveyard';
}

/** Button text that says what a click does. */
export function themeButtonLabel(theme: Theme): string {
  return `Switch to ${otherTheme(theme)} theme`;
}
