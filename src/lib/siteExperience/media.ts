/**
 * SS-DEV-03D — every Media Library image a homepage document refers to.
 *
 * Replaces introMediaReferences, which only walked intro banners. Since a
 * section container can now carry a background image, usage reporting and the
 * deletion guard that reads it would silently under-report without this: the
 * Media Library would offer to delete an image a live section is using.
 *
 * Tolerates corrupt stored JSON — it reads values and never executes them —
 * because it runs over draft, published and scheduled documents alike, any of
 * which may predate the current schema.
 */

/** One reference, with the role it plays so usage reporting can name it. */
export interface HomepageMediaReference {
  mediaId: string;
  /** The section's id, for the usage label. */
  id: string;
  title: string;
  role: 'banner' | 'background';
}

const str = (v: unknown, fallback: string) => (typeof v === 'string' && v ? v : fallback);

export function homepageMediaReferences(doc: unknown): HomepageMediaReference[] {
  if (!doc || typeof doc !== 'object' || !Array.isArray((doc as { sections?: unknown }).sections)) return [];
  return (doc as { sections: unknown[] }).sections.flatMap((s): HomepageMediaReference[] => {
    if (!s || typeof s !== 'object') return [];
    const section = s as {
      type?: unknown; id?: unknown; title?: unknown; label?: unknown;
      appearance?: { mediaId?: unknown };
      container?: { background?: { mediaId?: unknown } };
    };
    const id = str(section.id, 'section');
    const title = str(section.title, str(section.label, section.type === 'intro' ? 'Intro banner' : 'Homepage section'));
    const out: HomepageMediaReference[] = [];
    // The intro banner's own image, exactly as before.
    if (section.type === 'intro' && typeof section.appearance?.mediaId === 'string' && section.appearance.mediaId) {
      out.push({ mediaId: section.appearance.mediaId, id, title, role: 'banner' });
    }
    // A section container's background image, for every type that can have one.
    const background = section.container?.background;
    if (background && typeof background.mediaId === 'string' && background.mediaId) {
      out.push({ mediaId: background.mediaId, id, title, role: 'background' });
    }
    return out;
  });
}

/** Just the distinct ids, for the lookups that only need them. */
export const homepageMediaIds = (doc: unknown): string[] => [...new Set(homepageMediaReferences(doc).map((r) => r.mediaId))];
