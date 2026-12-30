'use client';

/**
 * SS-DEV-04X-P02 §3 — appearance preview for one global block.
 *
 * Renders the editor's unsaved block through the public `GlobalBlock`
 * component, in both presentations a homepage placement can ask for, inside
 * the same viewport frame the homepage preview uses. There is no second
 * renderer and no request: a block document holds its own wording, so nothing
 * has to be resolved except a featured story's article, which the preview
 * states it is not showing rather than faking.
 */

import React, { useCallback, useState } from 'react';
import { GlobalBlock as PublicBlock } from '../../site/GlobalBlock';
import { PreviewFrame } from './HomepageVisualPreview';
import type { GlobalBlock } from '../../../lib/siteExperience/types';
import type { ResolvedBlock } from '../../../../server/services/public/siteLayout';

export function GlobalBlockPreview({ block }: { block: GlobalBlock }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [width, setWidth] = useState(768);
  const [height, setHeight] = useState(240);
  const onHeight = useCallback((h: number) => setHeight(h), []);
  const { articleId: _drop, ...rest } = block;
  const resolved: ResolvedBlock = { ...rest, article: null };

  return (
    <details data-block-preview={block.id} className="mt-3 rounded-lg border border-stone-200 dark:border-stone-800">
      <summary className="cursor-pointer px-3 py-2 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        Appearance preview
        <span className="ml-2 font-normal text-[11px] text-stone-500 dark:text-stone-400">Both presentations, as a placement can show them</span>
      </summary>
      <div className="space-y-2 border-t border-stone-200 p-3 dark:border-stone-800">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-pressed={theme === 'dark'}
            className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-semibold dark:border-stone-700">{theme === 'dark' ? 'Dark' : 'Light'}</button>
          <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-300">
            <span className="sr-only">Preview width</span>
            <select aria-label="Preview width" value={width} onChange={(e) => setWidth(Number(e.target.value))}
              className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-semibold dark:border-stone-700 dark:bg-stone-950">
              <option value={390}>390 — phone</option>
              <option value={768}>768 — small tablet</option>
              <option value={1024}>1024 — small laptop</option>
            </select>
          </label>
        </div>
        {block.type === 'featuredStory' && (
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            A featured story’s article is resolved when the page is built, so the preview shows the block’s own wording and dress without it.
          </p>
        )}
        <div className="overflow-hidden rounded-lg border border-stone-300 dark:border-stone-700" style={{ height }}>
          <PreviewFrame width={width} theme={theme} onHeight={onHeight}>
            <div className="space-y-6 p-4" onClickCapture={(e) => { e.preventDefault(); e.stopPropagation(); }}>
              <PublicBlock block={resolved} />
              <PublicBlock block={resolved} presentation="editorial" eyebrow={block.title ? 'Eyebrow' : undefined} />
            </div>
          </PreviewFrame>
        </div>
        <p className="text-[11px] text-stone-500 dark:text-stone-400">
          Above: the classic panel. Below: the Signature Editorial statement a homepage placement can select. The eyebrow belongs to the placement, not to this block.
        </p>
      </div>
    </details>
  );
}
