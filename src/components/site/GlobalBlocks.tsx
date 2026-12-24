/**
 * Reusable editorial blocks (PHASE F.1) placed by the Site Experience.
 * Plain text and validated links only; clearly editorial (not advertising —
 * ads stay in Ad Placements with their own labelling and consent rules).
 */
import React from 'react';
import type { ResolvedBlock } from '../../../server/services/public/siteLayout';
import { GlobalBlock } from './GlobalBlock';

export { GlobalBlock };

export function GlobalBlocks({ blocks, className = '' }: { blocks: ResolvedBlock[]; className?: string }) {
  if (!blocks.length) return null;
  return <div className={`space-y-4 ${className}`}>{blocks.map((b) => <GlobalBlock key={b.id} block={b} />)}</div>;
}

/** Blocks for one placement, loaded from this request's Site Experience (cached per request). */
export async function PlacedBlocks({ placement, className = '' }: { placement: 'article_end' | 'sport_top'; className?: string }) {
  const [{ getSiteLayoutForRequest }, { blocksFor }] = await Promise.all([import('../../lib/data'), import('../../../server/services/public/siteLayout')]);
  return <GlobalBlocks blocks={blocksFor(await getSiteLayoutForRequest(), placement)} className={className} />;
}
