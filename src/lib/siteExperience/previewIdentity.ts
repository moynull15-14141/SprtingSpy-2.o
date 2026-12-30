/**
 * What the CMS preview must ask the server to resolve again (SS-DEV-03F).
 *
 * Deliberately NOT the whole document. Headings, descriptions, links, empty
 * messages and every appearance group render from the editor's own state
 * through the public components, so changing one of those must cost no
 * request; only the inputs the RESOLVER reads belong here.
 *
 * Pure, and free of any rendering import, so suites and the server can use it.
 */

import type { HomepageConfig, HomeSection } from './types';

/** Media ids a section references, in either role: a new one needs resolving. */
export const mediaIdsOf = (s: HomeSection): string[] => [
  // SS-DEV-04X-P02 §7: a global block placement also has an `appearance`, and
  // it holds no media, so the key is read for a media id rather than assumed.
  'appearance' in s ? (s.appearance as { mediaId?: string } | undefined)?.mediaId : undefined,
  'container' in s && s.container?.background?.mediaId,
].filter((x): x is string => typeof x === 'string' && x.length > 0);

export function contentIdentity(document: HomepageConfig): string {
  return JSON.stringify(document.sections.map((s) => {
    const o = s as unknown as Record<string, unknown>;
    return [s.id, s.type, s.enabled, o.count ?? null, o.layout ?? null, o.source ?? null, o.selection ?? null,
      o.blockId ?? null, o.slot ?? null, mediaIdsOf(s)];
  }));
}
