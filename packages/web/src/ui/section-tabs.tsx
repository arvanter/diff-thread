import type { JSX } from 'react';
import { Section, addressOf } from '../app/section.js';
import styles from './section-tabs.module.css';

interface SectionTabsProps {
  texts: Readonly<Record<Section, string>>;
  open: Section;
  onReopen: () => void;
}

export const SectionTabs = ({ texts, open, onReopen }: SectionTabsProps): JSX.Element => (
  <nav aria-label="Sections" className={styles.tabs}>
    {Object.values(Section).map((section) => (
      <a
        key={section}
        href={addressOf(section)}
        className={styles.tab}
        {...(section === open ? { 'aria-current': 'page', onClick: onReopen } : {})}
      >
        {texts[section]}
      </a>
    ))}
  </nav>
);
