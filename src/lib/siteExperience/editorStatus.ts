/**
 * SS-DEV-04X-P02 §8 — what the CMS says about an item's state, and how it
 * reports a validation failure to an editor.
 *
 * Pure, so the contract suites read it without a browser.
 */

import { inWindow } from './types';

export type ItemStatus = 'live' | 'scheduled' | 'expired' | 'disabled';

/**
 * G27: a scheduled window and the on/off switch were reported separately, so a
 * block whose window had passed could read "On" while showing nothing. One
 * answer, in this order: off is off; a window that has passed is Expired; a
 * window that has not started is Scheduled; anything else is Live.
 */
export function itemStatus(item: { enabled: boolean; startAt: string | null; endAt: string | null }, now = Date.now()): ItemStatus {
  if (!item.enabled) return 'disabled';
  if (item.endAt && Date.parse(item.endAt) <= now) return 'expired';
  if (item.startAt && Date.parse(item.startAt) > now) return 'scheduled';
  return inWindow(item, now) ? 'live' : 'expired';
}

export const STATUS_LABEL: Record<ItemStatus, string> = {
  live: 'Live', scheduled: 'Scheduled', expired: 'Expired', disabled: 'Disabled',
};
export const STATUS_TONE: Record<ItemStatus, 'emerald' | 'violet' | 'amber' | 'stone'> = {
  live: 'emerald', scheduled: 'violet', expired: 'amber', disabled: 'stone',
};

/**
 * G25: a failed save showed the validator's own path — `homepage.sections[2]
 * .cards.surface: must be one of …` — which names a document, not anything an
 * editor can see. This turns the path into the words the CMS uses for those
 * places and keeps the original, which the editor can still read: the
 * technical path is available, just not the first thing shown.
 */
const AREA_WORD: Record<string, string> = {
  homepage: 'Homepage', navigation: 'Header & Navigation', footer: 'Footer',
  announcements: 'Announcements', blocks: 'Global Blocks', presets: 'Design presets',
};
const PART_WORD: Record<string, string> = {
  sections: 'Section', items: 'Item', columns: 'Column', links: 'Link', social: 'Social profile',
  container: 'Box', header: 'Heading', cards: 'Cards', grid: 'Grid', tablet: 'Tablet', mobile: 'Phone',
  appearance: 'Appearance', source: 'Content', selection: 'Content', background: 'Background',
  filters: 'Filters', exclude: 'Exclusions', cta: 'Button', primaryCta: 'Primary button', secondaryCta: 'Secondary button',
};
/** `titleSize` → `title size`, matching how the control panels name a control. */
const words = (field: string) => field.replace(/([A-Z])/g, ' $1').toLowerCase();

export function friendlyConfigError(message: string): { friendly: string; technical: string } {
  const technical = message;
  const split = message.indexOf(': ');
  if (split < 0) return { friendly: message, technical };
  const path = message.slice(0, split);
  const reason = message.slice(split + 2);
  const parts: string[] = [];
  for (const raw of path.split('.')) {
    const m = /^([A-Za-z]+)(?:\[(\d+)\])?$/.exec(raw);
    if (!m) { parts.push(raw); continue; }
    const [, name, index] = m;
    const word = AREA_WORD[name] ?? PART_WORD[name] ?? words(name);
    parts.push(index === undefined ? word : `${word} ${Number(index) + 1}`);
  }
  return { friendly: `${parts.join(' → ')}: ${reason}`, technical };
}
