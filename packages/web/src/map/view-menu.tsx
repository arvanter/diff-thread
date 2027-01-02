import { useEffect, useId, useRef, useState, type JSX, type RefObject } from 'react';
import type { PageMemory } from '../app/page-memory.js';
import { Theme, useCanChooseTheme } from '../app/theme.js';
import { Icon, IconSign } from '../ui/icons.js';
import { Joined } from '../ui/joined.js';
import { OnOffSwitch } from '../ui/on-off-switch.js';
import { Tool } from '../ui/tool.js';
import { CARD_WORDS, CardMode } from './card-text.js';
import { showCards, toggleLight } from './map-state.js';
import { useWantsLight } from './pick/reader-wishes.js';
import styles from './view-menu.module.css';

interface Choice {
  name: string;
  /** Absent for the one that is on, which does nothing. */
  onChoose?: () => void;
}

interface ChoicesProps {
  title: string;
  choices: readonly Choice[];
}

const Choices = ({ title, choices }: ChoicesProps): JSX.Element => {
  const titleId = useId();

  return (
    <div role="group" aria-labelledby={titleId} className={styles.choices}>
      <span id={titleId} className={styles.title}>
        {title}
      </span>
      <Joined>
        {choices.map(({ name, onChoose }) => (
          <Tool
            key={name}
            isOn={onChoose === undefined}
            onPress={() => {
              onChoose?.();
            }}
          >
            {name}
          </Tool>
        ))}
      </Joined>
    </div>
  );
};

const THEME_WORDS: Readonly<Record<Theme, string>> = {
  [Theme.system]: 'System',
  [Theme.light]: 'Light',
  [Theme.dark]: 'Dark',
};

interface ViewPanelProps {
  memory: PageMemory;
}

const ViewPanel = ({ memory }: ViewPanelProps): JSX.Element => {
  const { state, change, theme, changeTheme } = memory;
  const wantsLight = useWantsLight();
  const canChooseTheme = useCanChooseTheme();

  return (
    <div role="group" aria-label="View of the map" tabIndex={-1} className={styles.panel}>
      <Choices
        title="Cards"
        choices={Object.values(CardMode).map((mode) => ({
          name: CARD_WORDS[mode],
          ...(state.mode === mode
            ? {}
            : {
                onChoose: () => {
                  change((before) => showCards(before, mode));
                },
              }),
        }))}
      />
      {canChooseTheme ? (
        <Choices
          title="Theme"
          choices={Object.values(Theme).map((each) => ({
            name: THEME_WORDS[each],
            ...(theme === each
              ? {}
              : {
                  onChoose: () => {
                    changeTheme(each);
                  },
                }),
          }))}
        />
      ) : null}
      {wantsLight ? (
        <OnOffSwitch
          isOn={state.isLightOff === undefined}
          onPress={() => {
            change(toggleLight);
          }}
        >
          Shimmer
        </OnOffSwitch>
      ) : null}
    </div>
  );
};

/** What takes the focus of itself when it is pressed. */
const TAKES_FOCUS = 'button, a, input';

/** What is pressed next keeps the focus where it is, unless it takes the focus itself. */
function keepFocusInNextPress(): void {
  const onMouseDown = (event: MouseEvent): void => {
    if (event.target instanceof Element && event.target.closest(TAKES_FOCUS) === null) {
      event.preventDefault();
    }
  };

  document.addEventListener('mousedown', onMouseDown, { capture: true, once: true });
}

/** A press outside does what it does there. */
function usePressOutside(
  partRef: RefObject<HTMLElement | null>,
  isOpen: boolean,
  onPressOutside: () => void,
): void {
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const onPointerDown = ({ target }: PointerEvent): void => {
      if (target instanceof Node && partRef.current?.contains(target) === false) {
        keepFocusInNextPress();
        onPressOutside();
      }
    };

    document.addEventListener('pointerdown', onPointerDown, { capture: true });

    return () => {
      document.removeEventListener('pointerdown', onPointerDown, { capture: true });
    };
  }, [isOpen]);
}

interface ViewMenuProps extends ViewPanelProps {
  /** Whether the focus is due here, from a button of another map. */
  isFocusDueRef: RefObject<boolean>;
}

/** How the map looks. Another map has buttons of its own in place of it. */
export const ViewMenu = ({ memory, isFocusDueRef }: ViewMenuProps): JSX.Element => {
  const [isOpen, setIsOpen] = useState(false);
  const partRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const closeToButton = (): void => {
    buttonRef.current?.focus({ preventScroll: true });
    setIsOpen(false);
  };

  usePressOutside(partRef, isOpen, closeToButton);
  useEffect(() => {
    if (isFocusDueRef.current) {
      isFocusDueRef.current = false;
      buttonRef.current?.focus({ preventScroll: true });
    }
  }, []);

  return (
    <div
      ref={partRef}
      className={styles.menu}
      onKeyDown={(event) => {
        if (isOpen && event.key === 'Escape') {
          event.stopPropagation();
          closeToButton();
        }
      }}
      onBlur={({ relatedTarget }) => {
        if (relatedTarget !== null && partRef.current?.contains(relatedTarget) === false) {
          setIsOpen(false);
        }
      }}
    >
      <Tool
        ref={buttonRef}
        isOpen={isOpen}
        onPress={() => {
          setIsOpen(!isOpen);
        }}
      >
        <span className={styles.words}>
          <Icon sign={IconSign.view} />
          View
          <Icon sign={IconSign.down} />
        </span>
      </Tool>
      {isOpen ? <ViewPanel memory={memory} /> : null}
    </div>
  );
};
