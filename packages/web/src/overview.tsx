import type { JSX } from 'react';
import { amount, amountOfPieces } from './amounts.js';
import { FactDetails } from './fact-details.js';
import { WARNING_KINDS } from './model/facts.js';
import { countGaps } from './model/gaps.js';
import type { Review } from './model/review.js';
import {
  countCodeNotInProject,
  countSetAsideFiles,
  countUnnamedFiles,
  hasChangedCode,
} from './model/set-aside.js';
import { Section, addressOf, type SectionProps } from './section.js';
import { SourceText } from './source-text.js';
import { StoryList } from './story-list.js';

const COMMIT_LENGTH = 10;

function whyNoStories({ setAside, unplaced }: Review): string {
  if (unplaced.length > 0) {
    return 'The changed code fits in no story.';
  }

  if (setAside.length === 0) {
    return 'No piece of code changed. There is nothing to review.';
  }

  return `${
    hasChangedCode(setAside) ? 'No story came out of this change.' : 'No piece of code changed.'
  } What did change is set aside.`;
}

function sizeOf(review: Review): string {
  const { lines, pieceCount, stories } = review;

  if (stories.length === 0) {
    return whyNoStories(review);
  }

  const [subject, add, remove] =
    stories.length === 1 ? ['The story', 'adds', 'removes'] : ['The stories', 'add', 'remove'];

  return [
    `${amountOfPieces(pieceCount)} changed, in ${amount(stories.length, 'story', 'stories')}.`,
    `${subject} ${add} ${amount(lines.added, 'line')} and ${remove} ${String(lines.removed)}.`,
  ].join(' ');
}

const Warnings = ({ facts }: Pick<Review, 'facts'>): JSX.Element => {
  const warnings = facts.filter(({ kind }) => WARNING_KINDS.includes(kind));

  return (
    <section>
      <h2>Warnings</h2>
      <p className="note">
        These are facts from the code, not a verdict. Code without a warning can still have bugs.
        Circles and users past the limits of the analysis may be missing.
      </p>
      {warnings.every(({ found }) => found.length === 0) ? (
        <p>None of these were found in this change.</p>
      ) : null}
      {warnings.map((group) => (
        <FactDetails key={group.kind} group={group} />
      ))}
    </section>
  );
};

const OtherFacts = ({ facts }: Pick<Review, 'facts'>): JSX.Element => (
  <section>
    <h2>Also worth knowing</h2>
    {facts
      .filter(({ kind }) => !WARNING_KINDS.includes(kind))
      .map((group) => (
        <FactDetails key={group.kind} group={group} />
      ))}
  </section>
);

interface SectionLink {
  title: string;
  count: number;
  section: Section;
  isShownAtZero?: boolean;
}

function linksOf({ gaps, runWarnings, setAside, unplaced }: Review): SectionLink[] {
  const links: SectionLink[] = [
    {
      title: 'Links DiffThread couldn’t follow',
      count: countGaps(gaps),
      section: Section.gaps,
      isShownAtZero: true,
    },
    { title: 'Limits on this run', count: runWarnings.length, section: Section.gaps },
    { title: 'Changes that fit nowhere', count: unplaced.length, section: Section.gaps },
    {
      title: 'Files set aside, such as tests and formatting',
      count: countSetAsideFiles(setAside),
      section: Section.setAside,
      isShownAtZero: true,
    },
    {
      title: 'Code files the analysis doesn’t cover',
      count: countCodeNotInProject(setAside),
      section: Section.setAside,
    },
    {
      title: 'Files with lines the analysis couldn’t place',
      count: countUnnamedFiles(setAside),
      section: Section.setAside,
    },
  ];

  return links.filter(({ count, isShownAtZero = false }) => count > 0 || isShownAtZero);
}

const NotInStories = ({ review }: { review: Review }): JSX.Element => (
  <section>
    <h2>Not in the stories</h2>
    {linksOf(review).map(({ title, count, section }) => (
      <a key={title} className="row" href={addressOf(section)}>
        <span className="row-title">{title}</span> <b>{count}</b>
      </a>
    ))}
  </section>
);

export const Overview = ({ review, headingRef }: SectionProps): JSX.Element => {
  const { base, facts, head, project, repo, stories } = review;

  return (
    <main className="overview">
      <div className="overview-summary">
        <h1 ref={headingRef} tabIndex={-1}>
          <SourceText>{head.ref}</SourceText>
        </h1>
        <p className="note">
          Commit <SourceText>{head.commit.slice(0, COMMIT_LENGTH)}</SourceText> of{' '}
          <SourceText>{repo}</SourceText>, analysed with <SourceText>{project}</SourceText>.
          Compared with <SourceText>{base.ref}</SourceText> as it was at commit{' '}
          <SourceText>{base.commit.slice(0, COMMIT_LENGTH)}</SourceText>.
        </p>
        <p className="size">{sizeOf(review)}</p>
        <Warnings facts={facts} />
        <OtherFacts facts={facts} />
        <NotInStories review={review} />
      </div>
      <StoryList stories={stories} facts={facts} />
    </main>
  );
};
