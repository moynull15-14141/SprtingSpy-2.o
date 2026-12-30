/**
 * SS-DEV-04X-P01 — WCAG contrast, shared by the CMS and the verification suite.
 *
 * One implementation, so the advice an editor is given in the design panel and
 * the assertion the acceptance suite makes are arithmetically the same thing.
 * SS-DEV-04X.02 recorded that the absence of any contrast feedback in the CMS
 * was the organisational cause of G01 surviving to production; this is the
 * calculation that feedback rests on.
 */

/** AA for normal text. */
export const AA_NORMAL = 4.5;
/** AA for large text (18.66px bold or 24px regular and above). */
export const AA_LARGE = 3;

export type ContrastVerdict = 'pass' | 'large-only' | 'fail' | 'unknown';

export interface ContrastResult {
  /** The ratio, 1–21, or null when it cannot be determined. */
  ratio: number | null;
  verdict: ContrastVerdict;
  /** Plain-language reason, shown to the editor as written. */
  reason: string;
}

const HEX6 = /^#[0-9a-fA-F]{6}$/;

/** Parses `#rrggbb` to its three channels, or null for anything else. */
export function parseHex(value: string | undefined | null): [number, number, number] | null {
  if (!value || !HEX6.test(value.trim())) return null;
  const h = value.trim().slice(1);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Relative luminance, per WCAG 2.1. */
export function luminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast ratio between two `#rrggbb` colours, or null if either is unparseable. */
export function contrastRatio(a: string | undefined | null, b: string | undefined | null): number | null {
  const x = parseHex(a); const y = parseHex(b);
  if (!x || !y) return null;
  const l1 = luminance(x); const l2 = luminance(y);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/**
 * Judges a foreground against a background.
 *
 * `unknown` is a first-class answer, not a failure: over a photograph the
 * contrast depends on the pixels under the text, so no honest single number
 * exists. The directive requires those cases to be identified clearly rather
 * than guessed, so they are reported as undeterminable with the reason why.
 */
export function judgeContrast(foreground: string | undefined | null, background: string | undefined | null, opts?: { overImage?: boolean }): ContrastResult {
  if (opts?.overImage) {
    return {
      ratio: null,
      verdict: 'unknown',
      reason: 'Contrast over a photograph cannot be measured: it depends on the pixels behind the text. Raise the overlay darkness and check the preview at every width.',
    };
  }
  const ratio = contrastRatio(foreground, background);
  if (ratio === null) {
    return { ratio: null, verdict: 'unknown', reason: 'Contrast is measured only between two solid colours.' };
  }
  const rounded = Math.round(ratio * 10) / 10;
  if (ratio >= AA_NORMAL) return { ratio, verdict: 'pass', reason: `${rounded}:1 — passes AA for normal text.` };
  if (ratio >= AA_LARGE) return { ratio, verdict: 'large-only', reason: `${rounded}:1 — passes AA for large headings only. Normal text needs ${AA_NORMAL}:1.` };
  return { ratio, verdict: 'fail', reason: `${rounded}:1 — fails AA. Normal text needs ${AA_NORMAL}:1.` };
}

/**
 * Picks the readable foreground for a surface: whichever of the site's ink
 * values contrasts better with it. This is what "automatic readable foreground
 * selection" means in practice — the editor never has to work it out, and a
 * custom surface cannot produce unreadable text by default.
 */
export const LIGHT_INK = '#f5f5f4';
export const DARK_INK = '#1c1917';
export function readableInk(background: string | undefined | null): string {
  const light = contrastRatio(LIGHT_INK, background);
  const dark = contrastRatio(DARK_INK, background);
  if (light === null || dark === null) return DARK_INK;
  return light >= dark ? LIGHT_INK : DARK_INK;
}

/**
 * The surface each background role actually paints, in each theme. The CMS
 * needs these to tell an editor what a named role will look like, and the
 * acceptance suite needs them to assert the same thing.
 */
export const SURFACE_COLORS: Record<string, { light: string; dark: string }> = {
  surface: { light: '#ffffff', dark: '#121417' },
  subtle: { light: '#f5f5f4', dark: '#1c1917' },
  accent: { light: '#fffbeb', dark: '#2b1d06' },
  inverse: { light: '#1c1917', dark: '#0c0a09' },
  image: { light: '#1c1917', dark: '#1c1917' },
  page: { light: '#fafaf9', dark: '#0c0d0e' },
};
