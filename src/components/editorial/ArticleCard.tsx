/**
 * SportingSpy Editorial Article Card
 * Supports lead story tier, standard feature tier, and compact archive tier.
 * Zero-pill discipline: unboxed text kickers and metadata separators.
 *
 * SS-DEV-04C: an optional `cards.presentation = 'editorial'` dresses the
 * card in the Signature Editorial treatment. Absent — which is every card on
 * every non-homepage route — leaves this markup byte-identical.
 *
 * PHASE B: server-rendered. The whole card is clickable through a real
 * link (stretched over the card), so it works before JavaScript loads.
 */

import React from 'react';
import Link from 'next/link';
import type { ArticleSummary } from '../../../server/services/public/content';
import { MetadataRow } from '../ui/MetadataRow';
import { CardImage } from './CardImage';
import { ResponsiveImage } from './ResponsiveImage';
import type { SectionCards } from '../../lib/siteExperience/types';
import { cardAppearance } from './cardAppearance';
import styles from './ArticleCard.module.css';

interface ArticleCardProps {
  article: ArticleSummary;
  variant?: 'lead' | 'standard' | 'compact';
  className?: string;
  /**
   * SS-DEV-03D: optional appearance from the section that owns this card.
   * Every flag defaults to shown, so an unconfigured card is unchanged.
   */
  cards?: SectionCards;
}

const stretched = 'after:absolute after:inset-0 after:content-[""] focus:outline-none';

/**
 * Aspect ratios as literal class names, looked up — never composed. Tailwind
 * sees each of these strings in this file, so all four are generated.
 */
const ASPECT: Record<NonNullable<SectionCards['aspect']>, string> = {
  auto: '',
  square: 'aspect-square',
  '4-3': 'aspect-[4/3]',
  '16-9': 'aspect-video',
};

export const ArticleCard: React.FC<ArticleCardProps> = ({ article, variant = 'standard', className = '', cards }) => {
  // Absent means shown: a card with no configuration renders what it always did.
  const on = (key: keyof SectionCards) => cards?.[key] !== false;
  /**
   * SS-DEV-04C: the dress, not the contents. `ed` appends a CSS-Module hook
   * only in the editorial presentation, so an unconfigured or classic card
   * emits exactly the class strings it emitted before this phase.
   */
  const editorial = cards?.presentation === 'editorial';
  const ed = (key: 'editorial' | 'frame' | 'body' | 'column' | 'kicker' | 'headline' | 'excerpt' | 'meta' | 'muted') =>
    (editorial ? ` ${styles[key]}` : '');
  const edAttrs = editorial ? { 'data-presentation': 'editorial', 'data-variant': variant } : {};
  /*
   * SS-DEV-04X-P01: the shared card appearance, identical to every other card
   * family. `cardAppearance` returns an empty appearance when the section
   * configures none of its fields, so a card keeps the exact class list,
   * attributes and (absent) style it had before this batch.
   */
  const ap = cardAppearance(cards);
  const apAttrs = { ...edAttrs, ...ap.attrs };
  const showImage = on('showImage');
  const showExcerpt = on('showExcerpt');
  const showSport = on('showSport');
  const showType = on('showType');
  const author = on('showAuthor') ? article.authorName : null;
  const reading = on('showReadingTime') ? `${article.readingTimeMinutes} min read` : null;
  const aspectFor = (fallback: string) => (cards?.aspect && cards.aspect !== 'auto' ? ASPECT[cards.aspect] : fallback);
  const formattedDate = new Date(article.publishedAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

  if (variant === 'compact') {
    return (
      <article
        className={`group relative py-3 border-b border-stone-200 dark:border-stone-800/80 cursor-pointer hover:bg-stone-50/50 dark:hover:bg-stone-900/40 transition-colors ${className}${ed('editorial')} ${ap.className}`.trim()}
        {...apAttrs}
        style={ap.style}
      >
        <div className={`flex items-center gap-2 text-xs text-amber-700 dark:text-amber-500 font-semibold mb-1${ed('kicker')}`}>
          {showSport && <span>{article.sportName}</span>}
          {showSport && article.eventShortName && (
            <>
              <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">/</span>
              <span>{article.eventShortName}</span>
            </>
          )}
          {showSport && showType && <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">·</span>}
          {showType && <span className={`text-stone-500 dark:text-stone-400 font-normal${ed('muted')}`}>{article.articleType}</span>}
        </div>
        <h4 className={`text-sm md:text-base font-semibold text-stone-900 dark:text-stone-100 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors leading-snug${ed('headline')}`}>
          <Link href={article.url} className={stretched} data-content-type="article" data-content-id={article.id}>{article.title}</Link>
        </h4>
        <div className={`mt-1.5${ed('meta')}`}>
          <MetadataRow items={[author, on('showDate') ? formattedDate : null, reading]} size="xs" />
        </div>
      </article>
    );
  }

  if (variant === 'lead') {
    // SS-DEV-03D: a defined no-image arrangement. The 12-column split exists to
    // seat the image; without one the text takes the full width rather than
    // leaving an empty column.
    const leadGrid = showImage
      ? 'group relative grid grid-cols-1 lg:grid-cols-12 gap-6 p-6'
      : 'group relative grid grid-cols-1 gap-6 p-6';
    return (
      <article
        className={`${leadGrid} rounded-2xl bg-white dark:bg-[#121417] border border-stone-200 dark:border-stone-800/90 shadow-sm hover:shadow-md transition-all cursor-pointer ${className}${ed('editorial')} ${ap.className}`.trim()}
        {...apAttrs}
        style={ap.style}
        {...(editorial && !showImage ? { 'data-no-image': '' } : {})}
      >
        {showImage && <div className={`lg:col-span-7 overflow-hidden rounded-xl bg-stone-100 dark:bg-stone-900 ${aspectFor('aspect-video')} relative${ed('frame')}`}>
          {article.image ? (
            <ResponsiveImage
              asset={article.image}
              alt={article.image.alt || article.title}
              sizes="(min-width: 1024px) 700px, 100vw"
              priority
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500 ease-out"
            />
          ) : (
          <CardImage
            src={article.featuredImage}
            alt={article.title}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500 ease-out"
            loading="eager"
            fallback={
              <div
                className={
                  editorial
                    ? styles.placeholder
                    : 'w-full h-full flex items-center justify-center bg-gradient-to-br from-stone-800 to-stone-950 text-stone-300 p-8 text-center font-display text-lg'
                }
              >
                {article.sportName} Editorial Lead
              </div>
            }
          />
          )}
        </div>}

        {/* COR-04C-01: the editorial lead balances its text against the
            photograph instead of pinning the byline to the foot of the card,
            so a short excerpt no longer opens a gap. Classic is untouched. */}
        <div className={`${showImage ? 'lg:col-span-5 flex flex-col justify-between py-1' : 'flex flex-col justify-between py-1'}${ed('column')}`}>
          <div>
            <div className={`flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-500 uppercase tracking-wider mb-2${ed('kicker')}`}>
              {showSport && <span>{article.sportName}</span>}
              {showSport && article.editionYear && <span>{article.editionYear}</span>}
              {showSport && showType && <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">·</span>}
              {showType && <span className={`text-stone-500 dark:text-stone-400 font-normal normal-case${ed('muted')}`}>{article.articleType}</span>}
            </div>
            <h2 className={`font-serif text-2xl lg:text-3xl font-bold text-stone-900 dark:text-stone-100 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors leading-tight${ed('headline')}`}>
              <Link href={article.url} className={stretched} data-content-type="article" data-content-id={article.id}>{article.title}</Link>
            </h2>
            {showExcerpt && <p className={`mt-3 text-sm text-stone-600 dark:text-stone-400 line-clamp-3 leading-relaxed${ed('excerpt')}`}>{article.excerpt}</p>}
          </div>

          <div className={`mt-6 pt-4 border-t border-stone-100 dark:border-stone-800/80${ed('meta')}`}>
            <MetadataRow items={[author, on('showDate') ? formattedDate : null, reading]} size="xs" />
          </div>
        </div>
      </article>
    );
  }

  // Standard Card
  return (
    <article
      className={`group relative flex flex-col rounded-xl bg-white dark:bg-[#121417] border border-stone-200 dark:border-stone-800/80 overflow-hidden shadow-sm hover:shadow-md transition-all cursor-pointer ${className}${ed('editorial')} ${ap.className}`.trim()}
      {...apAttrs}
      style={ap.style}
    >
      {showImage && <div className={`${aspectFor('aspect-[4/3]')} bg-stone-100 dark:bg-stone-900 overflow-hidden relative${ed('frame')}`}>
        {article.image ? (
          <ResponsiveImage
            asset={article.image}
            alt={article.image.alt || article.title}
            sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ease-out"
          />
        ) : (
        <CardImage
          src={article.featuredImage}
          alt={article.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ease-out"
          loading="lazy"
          fallback={
            <div
              className={
                editorial
                  ? styles.placeholder
                  : 'w-full h-full flex items-center justify-center bg-stone-800 text-stone-500 text-xs uppercase tracking-wider dark:text-stone-400'
              }
            >
              {article.sportName || 'SportingSpy'}
            </div>
          }
        />
        )}
      </div>}

      <div className={`p-4 flex-1 flex flex-col justify-between${ed('body')}`}>
        <div>
          <div className={`flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-500 font-semibold mb-1.5${ed('kicker')}`}>
            {showSport && <span>{article.sportName}</span>}
            {showSport && article.eventShortName && (
              <>
                <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">/</span>
                <span>{article.eventShortName}</span>
              </>
            )}
            {showSport && showType && <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">·</span>}
            {showType && <span className={`text-stone-500 dark:text-stone-400 font-normal${ed('muted')}`}>{article.articleType}</span>}
          </div>

          <h3 className={`font-serif text-lg font-semibold text-stone-900 dark:text-stone-100 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors leading-snug line-clamp-2${ed('headline')}`}>
            <Link href={article.url} className={stretched} data-content-type="article" data-content-id={article.id}>{article.title}</Link>
          </h3>

          {showExcerpt && <p className={`mt-2 text-xs text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed${ed('excerpt')}`}>{article.excerpt}</p>}
        </div>

        <div className={`mt-4 pt-3 border-t border-stone-100 dark:border-stone-800/80${ed('meta')}`}>
          <MetadataRow items={[author, on('showDate') ? formattedDate : null, reading]} size="xs" />
        </div>
      </div>
    </article>
  );
};
