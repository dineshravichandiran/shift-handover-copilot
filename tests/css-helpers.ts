import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const CSS = readFileSync(resolve(__dirname, '..', 'src', 'ui', 'style.css'), 'utf8');

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function hexTokens(block: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) found[m[1]] = m[2].toLowerCase();
  return found;
}

export function rgbaTokens(block: string): Record<string, Rgba> {
  const found: Record<string, Rgba> = {};
  const pattern = /--([\w-]+):\s*rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)\s*;/g;
  for (const m of block.matchAll(pattern)) {
    found[m[1]] = { r: Number(m[2]), g: Number(m[3]), b: Number(m[4]), a: Number(m[5]) };
  }
  return found;
}

/** Colour of a translucent overlay on top of an opaque hex colour. */
export function blend(top: Rgba, underHex: string): string {
  const under = [1, 3, 5].map((i) => parseInt(underHex.slice(i, i + 2), 16));
  const mixed = [top.r, top.g, top.b].map((value, i) => Math.round(value * top.a + under[i] * (1 - top.a)));
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two opaque hex colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The full text of a block, from its header to the matching closing brace. */
export function blockAfter(css: string, header: string): string {
  const start = css.indexOf(header);
  if (start < 0) return '';
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
  }
  return '';
}

const graveyardBlock = /:root\s*{([^}]*)}/.exec(CSS)?.[1] ?? '';
const lightBlock = /:root\[data-theme='light'\]\s*{([^}]*)}/.exec(CSS)?.[1] ?? '';

export const THEMES = {
  graveyard: { hex: hexTokens(graveyardBlock), rgba: rgbaTokens(graveyardBlock) },
  light: { hex: hexTokens(lightBlock), rgba: rgbaTokens(lightBlock) },
} as const;

type Theme = (typeof THEMES)[keyof typeof THEMES];

/** Every opaque surface that text or a focus ring can actually sit on, including translucent glow, fog and wash blended in. */
export function surfaces({ hex, rgba }: Theme): Record<string, string> {
  return {
    bg: hex.bg,
    horizon: hex.horizon,
    panel: hex.panel,
    field: hex.field,
    line: hex.line,
    'critical wash on panel': blend(rgba['critical-wash'], hex.panel),
    'glow on bg': blend(rgba.glow, hex.bg),
    'glow on horizon': blend(rgba.glow, hex.horizon),
    'strong glow on bg': blend(rgba['glow-strong'], hex.bg),
    'strong glow on horizon': blend(rgba['glow-strong'], hex.horizon),
    'fog a on bg': blend(rgba['fog-a'], hex.bg),
    'fog a on horizon': blend(rgba['fog-a'], hex.horizon),
    'fog b on bg': blend(rgba['fog-b'], hex.bg),
    'fog b on horizon': blend(rgba['fog-b'], hex.horizon),
  };
}
