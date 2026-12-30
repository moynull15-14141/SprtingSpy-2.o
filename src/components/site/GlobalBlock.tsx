/**
 * The pure renderer for one reusable editorial block (PHASE F.1).
 *
 * SS-DEV-03F: split out of GlobalBlocks.tsx — a move, not a redesign. That
 * file also holds `PlacedBlocks`, which loads the request's Site Experience,
 * so importing the renderer from there dragged the whole server data layer
 * into any client bundle that needed it. The renderer itself touches nothing
 * but its props, so it lives here and GlobalBlocks.tsx re-exports it for the
 * callers that already import it from there.
 */
import React from 'react';
import type { ResolvedBlock } from '../../../server/services/public/siteLayout';
import { ArticleCard } from '../editorial/ArticleCard';
import { SiteLink } from './SiteLink';
import styles from './GlobalBlock.module.css';
import type { BlockAppearance } from '../../lib/siteExperience/types';
import { blockAttributes, blockVariables, resolveBlockAppearance } from '../../lib/siteExperience/headerAppearance';

/**
 * SS-DEV-04E: `presentation` and `eyebrow` come from the owning homepage
 * section, never from the block document — the Global Blocks architecture is
 * not expanded. Both are absent everywhere else the renderer is used (the
 * other placements and routes), so those keep the classic panel byte for byte.
 */
export function GlobalBlock({ block, presentation, eyebrow, appearance }: {
  block: ResolvedBlock;
  presentation?: 'classic' | 'editorial';
  eyebrow?: string;
  /**
   * SS-DEV-04X-P02 §7: the PLACEMENT's override of the block's own dress. The
   * two are merged here, placement first, so the precedence is one rule in one
   * place for every placement and route that renders a block.
   */
  appearance?: BlockAppearance;
}) {
  const dress = resolveBlockAppearance(block.appearance, appearance);
  const dressProps = { ...blockAttributes(dress), style: blockVariables(dress) as React.CSSProperties };
  if (presentation === 'editorial') {
    return (
      <aside aria-label={block.title || block.name} data-block-id={block.id} data-presentation="editorial" {...dressProps}
        className={`min-w-0 break-words ${styles.block} ${styles.dress}`}>
        {block.type === 'featuredStory' && block.article ? (
          <div className={styles.story}>
            {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
            {block.title && <h2 className={styles.heading}>{block.title}</h2>}
            <ArticleCard article={block.article} variant="compact" />
          </div>
        ) : (
          <>
            {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
            {block.title && <h2 className={styles.heading}>{block.title}</h2>}
            {block.text && <p className={styles.text}>{block.text}</p>}
            {block.type === 'cta' && block.cta && (
              <SiteLink href={block.cta.href} data-block-cta className={styles.cta}>
                {block.cta.label} <span aria-hidden="true">&rarr;</span>
              </SiteLink>
            )}
          </>
        )}
      </aside>
    );
  }
  return (
    <aside aria-label={block.title || block.name} data-block-id={block.id} {...dressProps}
      className={`${styles.dress} min-w-0 break-words rounded-2xl border border-amber-200 bg-amber-50/60 p-5 sm:p-6 dark:border-amber-900/60 dark:bg-amber-950/20`}>
      {block.type === 'featuredStory' && block.article ? (
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-500">{block.title || 'Featured story'}</p>
          <ArticleCard article={block.article} variant="compact" />
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {/* SS-DEV-04X-P02 §7: semantic ink, so a configured block colour
                reaches the panel's own text as it reaches a card's. */}
            {block.title && <h2 className="font-serif text-xl font-bold text-ink">{block.title}</h2>}
            {block.text && <p className="mt-1 max-w-3xl text-sm text-ink-soft">{block.text}</p>}
          </div>
          {block.type === 'cta' && block.cta && (
            <SiteLink href={block.cta.href} data-block-cta className="inline-block shrink-0 rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2">
              {block.cta.label}
            </SiteLink>
          )}
        </div>
      )}
    </aside>
  );
}
