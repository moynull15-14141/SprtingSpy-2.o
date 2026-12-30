/**
 * SportingSpy Global Footer
 * Quiet, authoritative editorial footer with structured navigation, legal links, and platform architecture info.
 *
 * PHASE F.1: content comes from the Site Experience footer document
 * (published, or the draft in preview): identity text, columns and links,
 * social profiles and the legal links. Defaults reproduce the original footer.
 *
 * SS-DEV-04E: refined to the approved editorial identity — a single top
 * hairline, eyebrow column titles, serif identity and a level four-column
 * desktop rhythm. Presentation only: every string, link, social profile,
 * privacy control and legal destination still comes from the CMS document,
 * in the order it configures.
 */

import React from 'react';
import { BRANDING } from '../../config/branding';
import { PrivacyChoicesButton } from '../privacy/PrivacyProvider';
import { SiteLink } from '../site/SiteLink';
import { Facebook, Instagram, Linkedin, Music2, Send, Twitter, Youtube, type LucideIcon } from 'lucide-react';
import styles from './Footer.module.css';
import type { FooterConfig, SocialPlatform } from '../../lib/siteExperience/types';
import { footerAttributes, footerVariables } from '../../lib/siteExperience/headerAppearance';

interface FooterProps {
  sports: { id: string; slug: string; name: string }[];
  config: FooterConfig;
  /** PHASE H: site name from Admin → Settings. */
  siteName?: string;
}

const SOCIAL: Record<SocialPlatform, { label: string; icon: LucideIcon }> = {
  x: { label: 'X (Twitter)', icon: Twitter }, facebook: { label: 'Facebook', icon: Facebook }, instagram: { label: 'Instagram', icon: Instagram },
  youtube: { label: 'YouTube', icon: Youtube }, linkedin: { label: 'LinkedIn', icon: Linkedin }, bluesky: { label: 'Bluesky', icon: Send }, tiktok: { label: 'TikTok', icon: Music2 },
};

export const Footer: React.FC<FooterProps> = ({ sports, config, siteName = BRANDING.name }) => {
  const columns = config.columns.filter((c) => c.enabled);
  const social = config.social.filter((s) => s.enabled);

  return (
    /* SS-DEV-04X-P02 §6: appearance only. Every string, link, social profile,
       privacy control and legal destination above is untouched by it. */
    <footer className={styles.footer} {...footerAttributes(config.appearance)} style={footerVariables(config.appearance) as React.CSSProperties}>
      <div className={styles.inner}>
        <div className={styles.grid}>
          {/* Identity, mission and social profiles */}
          <div className={styles.brand}>
            <span className={styles.wordmark}>
              {siteName}
              <span className={styles.dot} aria-hidden="true" />
            </span>
            {config.tagline && <p className={styles.tagline}>{config.tagline}</p>}
            {config.notes.length > 0 && (
              <div className={styles.notes}>
                {config.notes.map((n, i) => <p key={i}>{n}</p>)}
              </div>
            )}
            {social.length > 0 && (
              <ul className={styles.social} aria-label="Social media">
                {social.map((s) => {
                  const { label, icon: Icon } = SOCIAL[s.platform];
                  return (
                    <li key={s.platform}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer me" aria-label={`${siteName} on ${label}`} title={label} className={styles.socialLink}>
                        <Icon size={16} aria-hidden="true" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {columns.map((col) => (
            <div key={col.id} className={styles.column} data-footer-column={col.id}>
              <h2 className={styles.columnTitle}>{col.title}</h2>
              <ul className={styles.links}>
                {col.kind === 'sports' && sports.slice(0, col.sportsCount).map((sp) => (
                  <li key={sp.id}><SiteLink href={`/${sp.slug}/`} className={styles.link}>{sp.name}</SiteLink></li>
                ))}
                {col.links.filter((l) => l.enabled).map((l) => (
                  <li key={l.id}>
                    {l.kind === 'privacyChoices' ? (
                      <PrivacyChoicesButton label={l.label} className={styles.link} />
                    ) : (
                      <SiteLink href={l.href} className={col.kind === 'sports' ? `${styles.link} ${styles.sportsExtra}` : styles.link}>{l.label}</SiteLink>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {/* PHASE 3: no "Staff Login (CMS)" link to /admin — the public site
              must not provide any navigation path to the Admin Panel. */}
        </div>

        <div className={styles.base}>
          {config.copyright && <p>{config.copyright}</p>}
          {config.statusText && (
            <span className={styles.status}>
              <span className={styles.statusDot} aria-hidden="true" />
              {config.statusText}
            </span>
          )}
        </div>
      </div>
    </footer>
  );
};
