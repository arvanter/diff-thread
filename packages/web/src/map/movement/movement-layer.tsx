import { useReactFlowStoreApi } from '@xyflow/react';
import { Component, createRef, type JSX } from 'react';
import type { AnyLayout } from '../both-maps.js';
import type { GroupLayout } from '../boxes/group-layout.js';
import type { Point } from '../boxes/lane-grid.js';
import type { MapPlace } from '../view.js';
import { IS_BELOW } from './copies.js';
import { goesOut, seenOf } from './fades.js';
import {
  flyingMap,
  linesThatGoOut,
  looksBefore,
  showOnTheWay,
  type FlyingMap,
  type OldLooks,
} from './flying-pieces.js';
import { isSamePlace, useMover, type Mover } from './mover.js';
import { LINES_COME_BACK, spotAt, type MapAtRest } from './pieces.js';
import styles from './movement-layer.module.css';

interface LayerProps {
  layout: GroupLayout;
  mover: Mover;
  hearOfPlaces: (listener: () => void) => () => void;
}

interface MapBefore {
  at: MapAtRest;
  old: OldLooks;
  startedAt: Point | undefined;
}

/** What flies now, and the map that it flies to. */
interface Flying extends FlyingMap {
  after: MapAtRest;
  way: number;
  stopHearing: () => void;
}

class Layer extends Component<LayerProps> {
  private readonly layerRef = createRef<HTMLDivElement>();
  private flying: Flying | undefined;

  override getSnapshotBeforeUpdate({ layout }: LayerProps): MapBefore | null {
    const { layout: next, mover } = this.props;
    const map = this.map();

    if (layout === next || map === null || !mover.canMove()) {
      return null;
    }

    const place = this.placeNow();
    const at = { layout, place };

    const { copies, between } = looksBefore(
      at,
      { layout: next, place },
      { map, window: this.window() },
    );
    const old = this.oldLooks();

    this.flying?.stopHearing();

    return {
      at,
      old: { ...old, copies, between: this.flying ? old.between : between },
      startedAt: mover.pressedAt,
    };
  }

  override componentDidUpdate({ layout }: LayerProps, _: unknown, before: MapBefore | null): void {
    if (before !== null) {
      this.fly(before);
    } else if (layout !== this.props.layout) {
      this.props.mover.endAll();
    }
  }

  private map(): HTMLElement | null {
    return this.layerRef.current?.parentElement?.querySelector<HTMLElement>('.stories') ?? null;
  }

  private window(): { width: number; height: number } {
    const { clientWidth = 0, clientHeight = 0 } = this.layerRef.current ?? {};

    return { width: clientWidth, height: clientHeight };
  }

  /** Not where a slide would end, but where it is seen. */
  private placeNow(): MapPlace {
    return this.flying?.after.place ?? this.props.mover.place();
  }

  private oldLooks(): OldLooks {
    const { pieces: flying = [], after, between, way = 0 } = this.flying ?? {};
    const map = this.map();

    return {
      copies: new Map(),
      flying,
      way,
      between:
        map && after && way > LINES_COME_BACK
          ? linesThatGoOut(map, after.place)
          : between && goesOut(between.element, seenOf(between, way)),
    };
  }

  private fly({ at, old, startedAt }: MapBefore): void {
    const { layout, mover, hearOfPlaces } = this.props;
    const [map, layer] = [this.map(), this.layerRef.current];

    if (map === null || layer === null) {
      return;
    }

    this.flying?.stopHearing();
    mover.goTo(mover.restingPlace());

    const after = { layout, place: mover.place() };
    const flown = flyingMap([at, after], old, { map, window: this.window() });
    const flying: Flying = {
      ...flown,
      after,
      way: 0,
      stopHearing: hearOfPlaces(() => {
        if (!isSamePlace(after.place, mover.place())) {
          this.fly({ at: after, old: this.oldLooks(), startedAt });
        }
      }),
    };

    this.flying = flying;
    layer.replaceChildren(
      ...(flown.between ? [flown.between.element] : []),
      ...flown.pieces.map(({ element }) => element),
    );
    map.toggleAttribute(IS_BELOW, true);
    mover.fly({
      show: (way) => {
        flying.way = way;
        showOnTheWay(flying, map, way);
      },
      onEnd: () => {
        flying.stopHearing();
        this.flying = undefined;
        layer.replaceChildren();
        map.toggleAttribute(IS_BELOW, false);
        map.style.opacity = '';
      },
      seenAt: (point) => {
        const { way, pieces } = flying;

        return spotAt(point, { after, way, pieces: pieces.map(({ piece }) => piece) });
      },
      areLinesSeen: () => flying.way > LINES_COME_BACK,
      startedAt,
    });
  }

  override render(): JSX.Element {
    return <div ref={this.layerRef} aria-hidden="true" inert className={styles.layer} />;
  }
}

/** Shows boxes, files and cards going to their new places. The last thing on a map. */
export const MovementLayer = ({ layout }: { layout: AnyLayout }): JSX.Element | null => {
  const mover = useMover();
  const { viewportStore } = useReactFlowStoreApi();

  return 'groups' in layout ? (
    <Layer layout={layout} mover={mover} hearOfPlaces={viewportStore.subscribe} />
  ) : null;
};
