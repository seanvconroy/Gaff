'use client';

import { List, Map as MapIcon } from 'lucide-react';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { BBox } from '@/domain/places/geo';
import { ResultMap, resultPosition } from './HomeLink';
import styles from './ListAndMap.module.css';

/** What the map inside a `ListAndMap` may know of it, and ask of it. */
interface ListAndMapState {
  /** At 900px and up: the map has the list's space too. */
  expanded: boolean;
  toggleExpanded: () => void;
  /** The list is catching up with the map: it is dimmed until it has. */
  setPending: (pending: boolean) => void;
}

const State = createContext<ListAndMapState>({
  expanded: false,
  toggleExpanded: () => {},
  setPending: () => {},
});

/** For the map in a `ListAndMap`: whether it is the bigger one, and the way to say so. */
export function useListAndMap(): ListAndMapState {
  return useContext(State);
}

/**
 * M57, UX-SR-8: a list and its map, and the screen's two layouts for them.
 *
 * At 900px and up the screen is two columns. What's above the list (`head`) and the list are
 * the left one, and scroll with the page. The map is the right one: it starts under the header
 * and is exactly as tall as the screen has left, so it is whole from the first moment and never
 * moves as the list scrolls. The map can ask for the list's space as well (`useListAndMap`,
 * Q69): the list steps aside until the map gives it back.
 *
 * Below 900px one control switches between the two: the list first, complete without the map,
 * and the map only when asked for (so it loads only then: M119). The map then takes the list's
 * place under `head` and fills the rest of the screen, with the control at its foot; the shell
 * holds the page to the screen's height while it is open (`data-map-open`), so no part of the
 * map is ever off it.
 */
export function ListAndMap({
  head,
  list,
  map,
  words,
  toolbar = false,
}: {
  /** What stays above the list: a place's heading, say. */
  head?: ReactNode;
  /** The page supplies its own view switch in the results toolbar at both widths. */
  toolbar?: boolean;
  list: ReactNode;
  map: ReactNode;
  words: { showMap: string; showList: string };
}) {
  const restored = useSyncExternalStore(
    () => () => {},
    resultPosition,
    () => undefined,
  );
  const [view, setView] = useState<'list' | 'map'>('list');
  const [wide, setExpanded] = useState<boolean>();
  const expanded = wide ?? restored?.expanded ?? false;
  const bounds = useRef<BBox>(undefined);
  const layout = useMemo(
    () => ({
      expanded,
      bounds: () => bounds.current,
      remember: (box: BBox) => {
        bounds.current = box;
      },
    }),
    [expanded],
  );
  const [pending, setPending] = useState(false);
  const toggleExpanded = useCallback(() => setExpanded(!expanded), [expanded]);
  const state = useMemo(
    () => ({ expanded, toggleExpanded, setPending }),
    [expanded, toggleExpanded],
  );
  const toMap = !toolbar && view === 'list';
  return (
    <ResultMap.Provider value={layout}>
      <State.Provider value={state}>
        <div
          className={styles.layout}
          data-view={toMap ? 'list' : 'map'}
          data-toolbar={toolbar || undefined}
          data-map-open={toMap ? undefined : ''}
          data-expanded={expanded ? '' : undefined}
        >
          <div className={styles.side}>
            {head ? <div className={styles.head}>{head}</div> : null}
            <div
              className={styles.list}
              data-pending={pending ? '' : undefined}
              aria-busy={pending}
            >
              {list}
            </div>
          </div>
          <div className={styles.map}>{map}</div>
          {!toolbar ? (
            <button
              type="button"
              className={styles.toggle}
              onClick={() => {
                setView(toMap ? 'map' : 'list');
                window.scrollTo({ top: 0 });
              }}
            >
              {toMap ? (
                <MapIcon size={20} strokeWidth={2} aria-hidden="true" />
              ) : (
                <List size={20} strokeWidth={2} aria-hidden="true" />
              )}
              {toMap ? words.showMap : words.showList}
            </button>
          ) : null}
        </div>
      </State.Provider>
    </ResultMap.Provider>
  );
}
