/** The map writes the height that it counted for a line in its `style`, and no width. */
export const COUNTED = '[style*="height"]:not([style*="width"])';

const BOX = '[data-open]';
const GROUP = '[data-kind="group"]';
const OPENED_FILE = `:is(${GROUP} > [data-kind="file"])`;
const CARD = `button[data-kind]:not(${GROUP} > *)`;
const OTHER_BUTTON = 'button:not([data-kind])';

/**
 * How the tests of both packages find the parts that the page shares: by what each is, what it says
 * or where it stands, and by the name of a style only where nothing else is there. Each can stand
 * behind another selector, such as that of a card.
 */
export const SHARED_PARTS = {
  box: BOX,
  storyBox: `${BOX}:has(> h2 > [aria-label^="Story "])`,
  folderBox: `${BOX}:has(> h2 > :is([aria-label^="Folder "], [aria-label^="Files directly in "], [aria-label="The top folder"]))`,
  reviewedCount: `:is(${BOX} > p)`,
  warning: `:is(${BOX} > div li)`,
  pathButton: `${OTHER_BUTTON}[aria-label^="Path of story "]`,
  folderLink: `${OTHER_BUTTON}:is([aria-label^="Uses "], [aria-label^="Used "])`,
  circleButton: `${OTHER_BUTTON}:is([aria-label^="Circular dependency: "], [aria-label*=" circular dependencies: "])`,
  glow: '[data-around]',
  light: '[data-light]',
  card: CARD,
  group: GROUP,
  file: `:is(${GROUP} > button[data-kind])`,
  openedFile: OPENED_FILE,
  fileTitle: `:is(${OPENED_FILE} button[aria-label]:not([data-kind], [data-is-check-box], [role="toolbar"] > *))`,
  checkBox: '[data-is-check-box]',
  cardInFile: `:is(${OPENED_FILE} > button[data-kind])`,
  roundButton: `:is(${GROUP} > button:has([data-sign]))`,
  chip: `:is(${CARD} [data-chip])`,
  tick: `:is(${CARD} [data-is-on-corner="true"])`,
  dot: '[data-is-warned]',
  ring: '[data-is-warned="true"]',
  lineOfBoxes: 'g[data-width]',
  layerOfLines: 'g[data-strength]',
  lineThatStandsOut: 'g[data-stands-out]',
  lineWithFocus: 'g[data-stands-out][data-has-focus="true"]',
  frameOfLine: '[data-at-line-end]',
  lineStops: `:is(${GROUP} > [role="toolbar"])`,
  groupName: `:is(${GROUP} [data-picks-box] > span, ${GROUP} > div[aria-hidden="true"] > div > span:first-child)`,
  boxTitle: `:is(${GROUP} [data-picks-box])`,
  square: '[data-is-reviewed]',
  pickedSquare: '[data-is-reviewed][data-is-picked="true"]',
  lineEnd: '[data-line-end]',
  wordsOnLine: '[data-is-in-row]',
  tooltip: '[data-is-tooltip]',
  panelBar: '[data-is-panel-bar]',
  mapRow: '[data-is-map-row]',
  pickCount: '[data-pick-count]',
  unseenWords: '.visually-hidden',
  viewport: '.react-flow__viewport',
  /** The map while its boxes are seen moving above it. */
  belowMovement: '[data-is-below]',
  /** Where they are seen moving. */
  movement: '[inert]',
} as const;
