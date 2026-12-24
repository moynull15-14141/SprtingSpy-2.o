import React from 'react';
import type { HomeSection } from '../../lib/siteExperience/types';
import type { MediaAsset } from '../../lib/media';
import { DEFAULT_INTRO_APPEARANCE } from '../../lib/siteExperience/intro';
import { ResponsiveImage } from '../editorial/ResponsiveImage';
import { SiteLink } from './SiteLink';
import { spacingProps } from './SectionShell';
import styles from './IntroBanner.module.css';

export function IntroBanner({ section: s, image, firstHeading = false, atTop = false, preview = false, mobilePreview = false }: {
  section: Extract<HomeSection, { type: 'intro' }>; image?: MediaAsset | null;
  /** atTop: the first section on the page, so a full-width banner can sit flush under the header. */
  firstHeading?: boolean; atTop?: boolean; preview?: boolean; mobilePreview?: boolean;
}) {
  const a = s.appearance ?? DEFAULT_INTRO_APPEARANCE;
  // SS-DEV-03B: the banner owns its own frame (IntroAppearance), so the shared container
  // contributes spacing only. Nothing is added to the markup when none is configured, and
  // the CMS banner preview is never spaced: it is a box, not a page.
  const spacing = spacingProps(preview ? undefined : s.container);
  const full = a.bannerWidth === 'full';
  const [lead, ...rest] = s.eyebrow.split(' · ');
  const Heading = preview ? 'h3' : firstHeading ? 'h1' : 'h2';
  const desktopHeight = a.heightPx ?? { compact: 300, standard: 420, tall: 580 }[a.height];
  const mobileHeight = a.mobileHeightPx ?? { compact: 320, standard: 420, tall: 560 }[a.height];
  const variables = {
    '--focal-x': `${a.focalX}%`, '--focal-y': `${a.focalY}%`,
    '--mobile-focal-x': `${a.mobileFocalX}%`, '--mobile-focal-y': `${a.mobileFocalY}%`,
    '--zoom': a.zoom / 100, '--scrim': a.overlay / 100,
    '--banner-height': `${desktopHeight}px`, '--banner-height-mobile': `${mobileHeight}px`,
  } as React.CSSProperties;
  const cta = (link: NonNullable<typeof s.primaryCta>, secondary = false) => preview
    ? <span className={secondary ? styles.secondary : styles.primary}>{link.label}</span>
    : <SiteLink href={link.href} className={secondary ? styles.secondary : styles.primary}>{link.label}</SiteLink>;
  const headingId = `${s.id}-heading`;
  // SS-DEV-03C: the banner section had no accessible name. It is named by its own
  // heading, which keeps the existing h1/h2/h3 hierarchy untouched.
  return <section data-section={s.id} aria-labelledby={headingId} data-intro-style={a.style} data-height={a.height} data-text-size={a.textSize}
    data-align={a.align} data-vertical={a.vertical} data-width={a.width} data-device={mobilePreview ? 'mobile' : undefined}
    data-banner-width={full ? 'full' : undefined} data-at-top={full && atTop && !preview ? 'true' : undefined}
    data-preview={preview ? 'true' : undefined}
    className={spacing.className ? `${styles.banner} ${spacing.className}` : styles.banner} style={variables}
    data-space-above={spacing['data-space-above']} data-space-below={spacing['data-space-below']}>
    {image && <div className={styles.background} aria-hidden="true"><ResponsiveImage asset={image} alt="" sizes={preview ? '(max-width: 640px) 100vw, 900px' : full ? '100vw' : '(max-width: 1536px) 100vw, 1536px'} className={styles.image} priority={!preview && firstHeading} /></div>}
    <div className={styles.scrim} aria-hidden="true" />
    <div className={styles.treatment} aria-hidden="true" />
    <div className={styles.content}>
      {s.eyebrow && <div className={styles.eyebrow}><span>{lead}</span>{rest.length > 0 && <><span aria-hidden="true"> · </span><span className={styles.secondaryEyebrow}>{rest.join(' · ')}</span></>}</div>}
      <Heading id={headingId} className={styles.heading}>{s.title}</Heading>
      {s.text && <p className={styles.text}>{s.text}</p>}
      {(s.primaryCta || s.secondaryCta) && <div className={styles.actions}>{s.primaryCta && cta(s.primaryCta)}{s.secondaryCta && cta(s.secondaryCta, true)}</div>}
    </div>
  </section>;
}
