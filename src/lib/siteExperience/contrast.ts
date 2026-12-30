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
 * SS-DEV-04X-P02 §9 — composites a translucent surface over what is behind it.
 *
 * A section painted at 60% opacity is not its own colour: what the eye sees,
 * and what contrast must be measured against, is the mix of it and the page
 * beneath. Returns null when either colour, or the alpha, is not determinable,
 * so an indeterminate case stays indeterminate rather than becoming a guess.
 */
export function composite(surface: string | undefined | null, alpha: number | undefined | null, behind: string | undefined | null): string | null {
  const top = parseHex(surface);
  const base = parseHex(behind);
  if (!top || !base) return null;
  const a = alpha === undefined || alpha === null ? 1 : alpha;
  if (!(a >= 0 && a <= 1)) return null;
  const mix = top.map((c, i) => Math.round(c * a + base[i] * (1 - a))) as [number, number, number];
  return `#${mix.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * SS-DEV-04X-P02 §9 — the gradient washes a section can paint, as the colour
 * each lays over the surface and the alpha it lays it at. Taken from the
 * declarations in SectionShell.module.css: a wash is one `linear-gradient`
 * from a translucent colour to transparent, so the END a reader may be looking
 * at is the surface itself and the START is the surface mixed with the wash.
 * Both ends are therefore determinable, and the conservative answer is the
 * WORSE of the two.
 */
export const GRADIENT_WASHES: Record<string, { onDark: { color: string; alpha: number }; onLight: { color: string; alpha: number } }> = {
  warm: { onDark: { color: '#451a03', alpha: 0.72 }, onLight: { color: '#fbbf24', alpha: 0.22 } },
  cool: { onDark: { color: '#0c0a09', alpha: 0.72 }, onLight: { color: '#78716c', alpha: 0.18 } },
  fade: { onDark: { color: '#000000', alpha: 0.78 }, onLight: { color: '#78716c', alpha: 0.16 } },
};

/**
 * Judges a foreground against a background.
 *
 * `unknown` is a first-class answer, not a failure: over a photograph the
 * contrast depends on the pixels under the text, so no honest single number
 * exists. The directive requires those cases to be identified clearly rather
 * than guessed, so they are reported as undeterminable with the reason why.
 */
export function judgeContrast(
  foreground: string | undefined | null,
  background: string | undefined | null,
  opts?: {
    overImage?: boolean;
    /** SS-DEV-04X-P02 §9: the surface's own opacity, 0–1, when one is set. */
    opacity?: number | null;
    /** What the translucent surface is painted over. Defaults to the page. */
    behind?: string | null;
    /** A named gradient wash laid over the surface, if any. */
    gradient?: string | null;
    /** Whether the surface is one of the two dark roles, for the wash's tint. */
    onDark?: boolean;
    /** A custom gradient: its stops cannot be derived from a vocabulary. */
    customGradient?: boolean;
  },
): ContrastResult {
  if (opts?.overImage) {
    return {
      ratio: null,
      verdict: 'unknown',
      reason: 'Contrast over a photograph cannot be measured: it depends on the pixels behind the text. Raise the overlay darkness and check the preview at every width.',
    };
  }
  /*
   * SS-DEV-04X-P02 §9 — the surface the text is ACTUALLY read against.
   *
   * A translucent surface is composited over what is behind it, and a
   * supported wash is evaluated at BOTH its ends, the worse of which is the
   * answer: a gradient whose light end passes and whose dark end fails is not
   * a pass. Anything indeterminate — an unparseable colour, an opacity over an
   * unknown backdrop, or a custom gradient whose stops are the author's own —
   * returns `unknown`, never a ratio, so an unsupported case can never be
   * reported as PASS.
   */
  let surface = background;
  if (opts?.opacity !== undefined && opts?.opacity !== null && opts.opacity < 1) {
    const behind = opts.behind ?? SURFACE_COLORS.page.light;
    const mixed = composite(background, opts.opacity, behind);
    if (!mixed) {
      return { ratio: null, verdict: 'unknown', reason: 'This surface is translucent and what sits behind it is not known here, so its contrast cannot be measured. Check the preview.' };
    }
    surface = mixed;
  }
  if (opts?.customGradient) {
    return { ratio: null, verdict: 'unknown', reason: 'A custom gradient’s stops are yours to choose, so no single contrast applies across it. Check both ends in the preview.' };
  }
  if (opts?.gradient && opts.gradient !== 'none') {
    const wash = GRADIENT_WASHES[opts.gradient];
    if (!wash) {
      return { ratio: null, verdict: 'unknown', reason: 'This gradient is not one whose contrast can be measured here. Check both ends in the preview.' };
    }
    const end = opts.onDark ? wash.onDark : wash.onLight;
    const washed = composite(end.color, end.alpha, surface);
    const a = judgeContrast(foreground, surface);
    const b = judgeContrast(foreground, washed);
    if (a.verdict === 'unknown' || b.verdict === 'unknown') {
      return { ratio: null, verdict: 'unknown', reason: 'One end of this gradient cannot be measured, so no contrast is claimed for it. Check both ends in the preview.' };
    }
    // Conservative: the worse end is the answer, and it is named as such.
    const worse = (a.ratio ?? 0) <= (b.ratio ?? 0) ? a : b;
    return { ...worse, reason: `${worse.reason} Measured at the weaker end of the gradient.` };
  }
  const ratio = contrastRatio(foreground, surface);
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
