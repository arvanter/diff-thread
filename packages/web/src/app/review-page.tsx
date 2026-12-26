import { useLayoutEffect, useRef, type JSX } from 'react';
import { leaveFull } from '../code/panel-state.js';
import { GapsSection } from '../lists/gaps-section.js';
import { Header } from './header.js';
import { usePageMemory } from './page-memory.js';
import { MapSection } from '../map/map-section.js';
import { countGaps } from '../model/gaps.js';
import type { Review } from '../model/review.js';
import { countSetAsideFiles } from '../model/set-aside.js';
import { Overview } from '../overview/overview.js';
import { Section, addressOf, useSection, type SectionProps } from './section.js';
import { SetAsideSection } from '../lists/set-aside-section.js';

const SECTIONS: Readonly<Record<Section, (props: SectionProps) => JSX.Element>> = {
  [Section.overview]: Overview,
  [Section.map]: MapSection,
  [Section.gaps]: GapsSection,
  [Section.setAside]: SetAsideSection,
};

function linkTexts(review: Review): Readonly<Record<Section, string>> {
  return {
    [Section.overview]: 'Overview',
    [Section.map]: 'Map',
    [Section.gaps]: `Gaps (${String(countGaps(review.gaps))})`,
    [Section.setAside]: `Set aside (${String(countSetAsideFiles(review.setAside))})`,
  };
}

interface SectionLinksProps {
  texts: Readonly<Record<Section, string>>;
  open: Section;
  onReopen: () => void;
}

const SectionLinks = ({ texts, open, onReopen }: SectionLinksProps): JSX.Element => (
  <nav aria-label="Sections" className="section-links">
    {Object.values(Section).map((section) => (
      <a
        key={section}
        href={addressOf(section)}
        {...(section === open ? { 'aria-current': 'page', onClick: onReopen } : {})}
      >
        {texts[section]}
      </a>
    ))}
  </nav>
);

export const ReviewPage = ({ review }: { review: Review }): JSX.Element => {
  const section = useSection();
  const focusedFor = useRef(section);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const memory = usePageMemory(review);
  const OpenSection = SECTIONS[section];

  const focusHeading = (): void => {
    headingRef.current?.focus();
  };

  useLayoutEffect(() => {
    if (focusedFor.current !== section) {
      focusedFor.current = section;
      focusHeading();
    }
  }, [section]);

  const reopen = (): void => {
    if (section === Section.map) {
      memory.changePanel(leaveFull);
    }

    focusHeading();
  };

  return (
    <>
      <Header>
        <SectionLinks texts={linkTexts(review)} open={section} onReopen={reopen} />
      </Header>
      <OpenSection review={review} headingRef={headingRef} memory={memory} />
    </>
  );
};
