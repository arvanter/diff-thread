import type { ReviewPackage } from '@diffthread/core/types';
import { cardLinks, type LinkedCards } from './card-links.js';
import { cardNotes, type CardNotes } from './card-notes.js';
import { countChangedLines, sumLines, type ChangedLines } from './changed-lines.js';
import { codeFiles, type CodeFile } from './code-files.js';
import { codeLinks } from './code-links.js';
import { codeParts, type CodeParts } from './code-parts.js';
import type { CodeRef } from './code-refs.js';
import { codeUses, type CodeUses } from './code-uses.js';
import { lookupBy } from './collections.js';
import { connectionKey, connectionsOf, type Connection } from './connections.js';
import { editorTargets, type ToOpen } from './editor-target.js';
import { factGroups, type FactGroup } from './facts.js';
import { fileGroups, groupSpots, type FileGroup, type GroupSpotOf } from './file-groups.js';
import { folderLevels, type FolderLevel } from './folders.js';
import { followedCode } from './followed-code.js';
import { gapMarks, type GapMark } from './gap-marks.js';
import { gapGroups, type GapGroup } from './gaps.js';
import { groupLinks, type GroupLink } from './group-links.js';
import { mapFacts, type MapFact } from './map-facts.js';
import { codePaths, type PathOf } from './paths.js';
import { placedCode, type PlacedCode } from './placed-code.js';
import { placeOf } from './places.js';
import { codeReach, type ReachOf } from './reach.js';
import { setAsideGroups, type SetAsideGroup } from './set-aside.js';
import { storiesOf, type ReviewStory } from './stories.js';
import { storyTrees, type StoryTree } from './story-tree.js';
import type { UnplacedChange } from './unplaced-change.js';

export interface Revision {
  /** As it was given to the command. */
  ref: string;
  commit: string;
}

/** The files of the change by the links between their code. */
export interface GroupedFiles {
  /** Empty without a card. */
  groups: FileGroup[];
  links: GroupLink[];
  spotOf: GroupSpotOf;
}

/** Looks up what the page shows of code that the reviewer opens. */
interface CodeDetails extends CodeParts {
  gapsIn: (file: CodeFile) => GapMark[];
  notesOn: (code: CodeRef) => CardNotes;
  linksOf: (code: CodeRef) => CodeUses;
  /** How the one uses the other. */
  connection: (from: CodeRef, to: CodeRef) => Connection | undefined;
  toOpen: ToOpen;
}

export interface Review {
  base: Revision;
  head: Revision;
  repo: string;
  /** The path of the tsconfig the analysis used. */
  project: string;
  stories: ReviewStory[];
  pieceCount: number;
  /** Of the stories' pieces; the lines set aside are not in it. */
  lines: ChangedLines;
  facts: FactGroup[];
  gaps: GapGroup[];
  /** What the map shows of each story, in the order of `stories`. */
  trees: StoryTree[];
  mapFacts: MapFact[];
  /** The same cards by folder, from the highest level to the deepest; empty without a card. */
  folderLevels: FolderLevel[];
  /** Each piece of code with a card once, in reading order. */
  cards: PlacedCode[];
  /** Between two of them, direct or through code without a card. */
  linkedCards: LinkedCards[];
  groupedFiles: GroupedFiles;
  reachOf: ReachOf;
  pathOf: PathOf;
  runWarnings: string[];
  unplaced: UnplacedChange[];
  setAside: SetAsideGroup[];
  details: CodeDetails;
}

function cardsAndGroups(
  trees: readonly StoryTree[],
  connections: readonly Connection[],
): Pick<Review, 'cards' | 'linkedCards' | 'groupedFiles' | 'reachOf'> {
  const cards = placedCode(trees);
  const links = cardLinks(cards, connections);
  const groups = fileGroups(cards, links);

  return {
    cards,
    linkedCards: links,
    groupedFiles: { groups, links: groupLinks(groups, links), spotOf: groupSpots(groups) },
    reachOf: codeReach(cards, connections),
  };
}

export function reviewOf(reviewPackage: ReviewPackage): Review {
  const { walkthrough } = reviewPackage;
  const { metadata } = walkthrough;
  const stories = storiesOf(walkthrough.stories);
  const facts = factGroups(walkthrough, stories);
  const gaps = gapGroups(walkthrough, stories);
  const { frontier } = walkthrough.context;
  const notesOn = cardNotes({ facts, gaps, frontier });
  const links = codeLinks(walkthrough, stories);
  const connections = connectionsOf(links);
  const connectionOf = lookupBy(connections, connectionKey);
  const trees = storyTrees(walkthrough, stories, notesOn);
  const unplaced = walkthrough.unclassifiedChanges.map((change) => ({
    change,
    place: placeOf(change),
    lines: countChangedLines(change.hunks),
  }));
  const files = codeFiles(reviewPackage, { stories, unplaced });

  return {
    base: { ref: metadata.baseRef, commit: metadata.baseCommit },
    head: { ref: metadata.headRef, commit: metadata.headCommit },
    repo: walkthrough.repos.map(({ id }) => id).join(', '),
    project: metadata.project,
    stories,
    pieceCount: stories.reduce((sum, { pieces }) => sum + pieces.length, 0),
    lines: sumLines(stories.map(({ lines }) => lines)),
    facts,
    gaps,
    trees,
    mapFacts: mapFacts(facts, trees),
    folderLevels: folderLevels({ trees, facts, connections }),
    ...cardsAndGroups(trees, connections),
    pathOf: codePaths({
      connections,
      trees,
      notesOf: notesOn,
      isFollowed: followedCode(walkthrough),
    }),
    runWarnings: metadata.warnings,
    unplaced,
    setAside: setAsideGroups(reviewPackage, stories),
    details: {
      ...codeParts(walkthrough, files),
      gapsIn: gapMarks(gaps),
      notesOn,
      linksOf: codeUses(links, stories),
      connection: (from, to) => connectionOf(connectionKey({ from, to }))[0],
      toOpen: editorTargets(reviewPackage, files),
    },
  };
}
