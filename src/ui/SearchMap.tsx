'use client';

import {
  Check,
  MapPinned,
  Maximize2,
  Minimize2,
  Minus,
  Pencil,
  Plus,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  MAP_UNAVAILABLE,
  homesHere,
  homesInView,
  listedRent,
  mapWords,
  markLabel,
} from '@/copy/map';
import { cameraKey, clampToIreland, shouldFit, startBox, type MapArea } from '@/domain/map/camera';
import { liftFor, placeCard } from '@/domain/map/card-place';
import type { MapEvent, MapFailure } from '@/domain/map/counts';
import {
  inListOrder,
  layoutPins,
  marksOf,
  middleOf,
  type MapMark,
  type PinLayout,
} from '@/domain/map/layout';
import { groupByPoint, groupOf, homesIn, type MapPin, type PinGroup } from '@/domain/map/points';
import { MAX_SHAPES, sameShapes, type Shape } from '@/domain/search/shapes';
import { mapScheme } from '@/domain/map/theme';
import { bboxOf, inBBox, type BBox } from '@/domain/places/geo';
import type { MapSettings } from '@/lib/map';
import { type CardPhoto, CardPhotos } from './CardPhotos';
import { reloading } from './MapBoundary';
import { MapDraw, type MapDrawHandle } from './MapDraw';
import { MapErrorBoundary } from './MapErrorBoundary';
import type { MapMove, MapProjection, MapProviderProps } from './map-types';
import { StaticMap } from './StaticMap';
import { useMapScheme } from './useMapScheme';
import styles from './SearchMap.module.css';

// Google's script loads only with this component, and this component only when the map shows.
const GoogleSearchMap = dynamic(() => import('./GoogleSearchMap').then((m) => m.GoogleSearchMap), {
  ssr: false,
});

/** Past 2,000 pins they come a view at a time: asked for as the map comes to rest. */
const POINTS_DELAY_MS = 120;
/** The list follows the map a moment after it comes to rest, so a second nudge is one search. */
const AREA_DELAY_MS = 250;
/** A pin pointed at for this long has its card asked for, ahead of the press. */
const CARD_WARM_MS = 120;
/**
 * The clear space round the homes a count opens onto: half a pin's width and Gaff's controls in
 * the corners, so the pin of the home at the edge is whole and can be pressed.
 */
const OPEN_PADDING = 72;
const NO_SHAPES: Shape[] = [];
const NO_PINS: PinLayout = { sites: [] };
const NO_MARKS: MapMark[] = [];

/** What the map asks of the page: the pins in a view, and a home's mini card. */
export interface MapPins {
  points: MapPin[];
  /** Every pin of the search is here, so moving the map asks for nothing more. */
  complete?: boolean;
}

export interface MapCardData {
  id: string;
  href: string;
  title: string;
  /** Q86: the end of the title that reads at an ordinary weight, as on a card: "a month". */
  per?: string;
  /** Q86: what the home is: "2 bed · 1 bath · Apartment". */
  facts?: string;
  /** Where it is: "Ranelagh, Dublin 6". */
  line: string;
  free: string;
  /** The home's first photos, the cover first, to look through on the card (UX-SR-6). */
  photos: CardPhoto[];
}

/**
 * M57, M117, M119, M120, M127, M131: the map of a search's homes. It loads only once it's on
 * screen, so renters' devices don't call Google otherwise: at once beside the list, and on a
 * phone when the renter opens it (Q69). It fits the search's area when the area changes and at
 * no other time. When the renter moves it, the search follows: the list shows the homes in view
 * (Q60). If the map can't load, for any reason, Gaff's own sentence takes its place and the list
 * carries on (M120).
 *
 * A pin says what it stands for, and the map carries no sentence about its homes (Q71, Q72): a
 * home's rent; the lowest rent of the homes at one place, with a plus; or how many homes are too
 * close to show apart (`layoutPins`). Rents may lie partly over each other, the home nearer the
 * top of the list in front, and pointing at one brings it forward. A home's pin opens its card,
 * with the home's photos to look through; a place's lists its homes; a count goes in on its
 * homes. Each pin is one mark for as long as it is in view (`marksOf`, Q70), so it changes where
 * it is and is never swapped for another. Below 900px the card is at the foot of the map; above,
 * it sits beside its pin, whole inside the map (`placeCard`), and moves with it.
 *
 * The pins come with the page and are the search's homes wherever the map looks, so moving the
 * map shows them at once and asks the server for nothing (past 2,000, a view at a time).
 *
 * Zoom in, Zoom out and, beside the list, a control that gives the map the list's space are
 * Gaff's own, in the top right corner on every map (Q69).
 *
 * UX-SR-13: "Draw" lets the renter draw up to five areas to search instead, and reshape each by
 * its corners (`MapDraw`). While there are drawn areas, moving the map looks around and doesn't
 * change the search.
 */
export function SearchMap({
  settings,
  area,
  pinsKey,
  firstPins,
  loadPins,
  loadCard,
  onSearchArea,
  onShapes,
  hovered,
  onHover,
  count,
  openKind,
  expanded = false,
  onExpand,
  nearby = null,
}: {
  settings: MapSettings;
  area: MapArea;
  /** The search whose homes the pins are: a new key is a new set of pins. */
  pinsKey: string;
  /**
   * Those pins, sent with the page. With none (a search with too many for a page to carry),
   * they are asked for, once for the search.
   */
  firstPins: Promise<MapPins | null> | null;
  /**
   * The search's pins: every one of them without a view (unless there are too many), or those
   * in a view, for a search with too many to hold at once.
   */
  loadPins: (view: BBox | null, signal: AbortSignal) => Promise<MapPins | null>;
  loadCard: (id: string) => Promise<MapCardData | null>;
  /** M57, Q60: the renter moved the map: the search is the homes in view. */
  onSearchArea: (box: BBox) => void;
  /** UX-SR-13: the renter drew, reshaped or removed an area: the search is these areas. */
  onShapes: (shapes: Shape[]) => void;
  /** The home a card in the list is pointing at, and the page's way to hear the map's. */
  hovered: string | null;
  onHover: (id: string | null) => void;
  /** M133: one use of the map, as a fixed code. */
  count: (event: MapEvent, kind?: string) => void;
  /** Where the map opened: on its own (below 900px) or beside the list. */
  openKind: () => 'phone' | 'larger';
  /** Beside the list: whether the map has the list's space too, and the way to change that. */
  expanded?: boolean;
  onExpand?: () => void;
  /**
   * UX-SR-60: no home fits where the map looks, and some that fit are near: a control that goes
   * to them, by its own words ("Show homes nearby"). Null: nothing to offer.
   */
  nearby?: { label: string; onPress: () => void } | null;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<'waiting' | 'loading' | 'ready' | 'failed'>('waiting');
  /** The pins, and the search they are for. */
  const [answer, setAnswer] = useState<(MapPins & { key: string }) | null>(null);
  /** The pins whose card or list is open, by their keys: a home's, or a place's. */
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [cards, setCards] = useState<Record<string, MapCardData | null>>({});
  const requested = useRef(new Set<string>());
  const pointsRequest = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The view the map has. */
  const view = useRef<BBox | null>(null);
  const areaTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The map area the renter's last move made: the map is already there. */
  const [renterBox, setRenterBox] = useState<BBox | null>(null);
  /** UX-SR-13: the drawn areas, as they are on this map: the search's own, then the renter's. */
  const urlShapes = area.kind === 'shapes' ? area.shapes : NO_SHAPES;
  const [shapes, setShapes] = useState<Shape[]>(urlShapes);
  /** The area that shows its corners, to reshape. */
  const [selected, setSelected] = useState<number | null>(null);
  const [drawing, setDrawing] = useState(false);
  /** Corners tapped so far while drawing: three or more can be finished. */
  const [taps, setTaps] = useState(0);
  const [tooSmall, setTooSmall] = useState(false);
  const [projection, setProjection] = useState<MapProjection | null>(null);
  /** The map as it last came to rest: the pins are laid out for this, not for every frame. */
  const [rest, setRest] = useState<{
    projection: MapProjection;
    width: number;
    height: number;
    view: BBox | null;
  } | null>(null);
  const latest = useRef<MapProjection | null>(null);
  /** The zoom buttons, and a pin of several homes: the renter's move, made by Gaff's controls. */
  const [move, setMove] = useState<MapMove | null>(null);
  const draw = useRef<MapDrawHandle>(null);
  /** What a move of the map may do, read as the map comes to rest. */
  const follows = useRef(true);
  useEffect(() => {
    follows.current = shapes.length === 0 && !drawing;
  }, [shapes, drawing]);
  /** Whether the map has drawn or failed, so each is acted on once. */
  const outcome = useRef<'ready' | 'failed' | null>(null);

  const pageScheme = useMapScheme();
  const scheme = mapScheme(
    pageScheme,
    settings.provider !== 'google' || Boolean(settings.mapIdDark),
  );
  // The pins, in the order of the list: the homes at its top are the first to show their rent,
  // and are in front.
  const groups = useMemo(() => {
    const points = answer?.points ?? [];
    return inListOrder(groupByPoint(points), points);
  }, [answer]);
  const layout = useMemo(() => {
    if (!rest) return NO_PINS;
    return layoutPins(groups, {
      toPixel: rest.projection.toPixel,
      width: rest.width,
      height: rest.height,
      label: markLabel,
    });
  }, [groups, rest]);
  // The pins whose card or list is open: found again by their keys when the pins are new.
  const open = useMemo(() => {
    const found = (chosen ?? []).flatMap((key) => groups.find((group) => group.key === key) ?? []);
    return found.length > 0 ? found : null;
  }, [groups, chosen]);
  // The home being looked at: pointed at in the list or on the map, or open.
  const marks = useMemo(() => {
    const pointed = groupOf(groups, hovered);
    return marksOf(layout, { at: pointed ? [pointed] : [], open });
  }, [groups, layout, open, hovered]);
  /** How many homes are on the part of the map in view, for a screen reader. */
  const inView = useMemo(() => {
    const box = rest?.view;
    return box ? homesIn(groups.filter((group) => inBBox(group, box))) : null;
  }, [groups, rest]);

  // M119: nothing loads until the map is on screen. Beside the list that is as the page opens,
  // so the map is there with the homes; below 900px it is when the renter opens the map.
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      // A page swapped in from one without the map loads again first (MapBoundary).
      if (reloading()) return;
      setStage('loading');
      count('opened', openKind());
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [count, openKind]);

  // A search's pins: the ones that came with the page, or, when the page carries none, asked
  // for once. Moving the map changes neither.
  useEffect(() => {
    const asking = new AbortController();
    let current = true;
    Promise.resolve(firstPins)
      .then((sent) => sent ?? loadPins(null, asking.signal))
      .then(
        (found) => {
          if (current && found) setAnswer({ ...found, key: pinsKey });
        },
        () => {},
      );
    return () => {
      current = false;
      asking.abort();
    };
    // What comes with the page is new at every draw of it: only a new search's is taken up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinsKey, loadPins]);

  // M127: the map fits the search's area when the area changes, and at no other time. `fit`
  // is a new object only when a fit is wanted: the providers move the map when it changes.
  const key = cameraKey(area);
  const [fit, setFit] = useState(() => ({ id: 0, box: startBox(area) }));
  const [fittedKey, setFittedKey] = useState(key);
  /** The fit the map last had from the page, as a move of the renter's comes to rest. */
  const fitId = useRef(fit.id);
  useEffect(() => {
    fitId.current = fit.id;
  }, [fit.id]);
  if (fittedKey !== key) {
    setFittedKey(key);
    // The search's drawn areas changed from outside this map (Back, a chip removed, a saved
    // search opened): the map shows the search's.
    if (!sameShapes(urlShapes, shapes)) {
      setShapes(urlShapes);
      setSelected(null);
      setDrawing(false);
    }
    if (shouldFit(fittedKey, area, renterBox, shapes)) {
      setFit({ id: fit.id + 1, box: startBox(area) });
    }
  }

  /**
   * Whether the map should ask for the pins in its view: only for a search with too many to
   * hold at once, and not before its first pins have come with the page.
   */
  const here = answer?.key === pinsKey;
  const byView = here && answer.complete !== true;
  const pinsIn = useCallback(
    (box: BBox) => {
      clearTimeout(timer.current);
      if (!byView) return;
      timer.current = setTimeout(async () => {
        pointsRequest.current?.abort();
        // Every home is in Ireland: a view zoomed out past it asks for the island.
        const asked = clampToIreland(box);
        if (!asked) return;
        const controller = new AbortController();
        pointsRequest.current = controller;
        try {
          const found = await loadPins(asked, controller.signal);
          if (found) setAnswer({ ...found, key: pinsKey });
        } catch {
          // A cancelled request, or the network: the pins stay as they were.
        }
      }, POINTS_DELAY_MS);
    },
    [loadPins, byView, pinsKey],
  );

  // A new search (a filter, say) keeps the map where it is: the pins change, not the view.
  useEffect(() => {
    if (view.current) pinsIn(view.current);
  }, [pinsIn]);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      clearTimeout(areaTimer.current);
      pointsRequest.current?.abort();
    },
    [],
  );

  /** The search becomes the homes in this view (M57, Q60). */
  const searchArea = useCallback(
    (view: BBox) => {
      const box = clampToIreland(view);
      if (!box) return;
      setRenterBox(box);
      count('area_searched');
      onSearchArea(box);
    },
    [count, onSearchArea],
  );

  /**
   * The view changed. When the renter moved it, the search follows (M127 says whose move it
   * was), unless they have drawn areas: then the map only looks around.
   */
  const onMoved = useCallback(
    (box: BBox, byRenter: boolean, settled: MapProjection | null) => {
      view.current = box;
      const element = container.current;
      // The pins are laid out for the view the map has come to rest on, by that view's own
      // projection: the last one heard of can be a frame, or a whole move, behind.
      if (settled) latest.current = settled;
      if (latest.current && element) {
        setRest({
          projection: latest.current,
          width: element.clientWidth,
          height: element.clientHeight,
          view: box,
        });
      }
      pinsIn(box);
      if (!byRenter || !follows.current) return;
      // The search is the view the map has when the moment is up: a change of size meanwhile
      // (a scrollbar coming or going as the list changes) doesn't lose the renter's move. Only
      // the page fitting the map to a new search does: then the search is that one.
      clearTimeout(areaTimer.current);
      const fitted = fitId.current;
      areaTimer.current = setTimeout(() => {
        if (follows.current && fitId.current === fitted && view.current) {
          searchArea(view.current);
        }
      }, AREA_DELAY_MS);
    },
    [pinsIn, searchArea],
  );

  /** UX-SR-13: the drawn areas changed by the renter's hand: the search is these, at once. */
  const changeShapes = (next: Shape[], event: MapEvent) => {
    clearTimeout(areaTimer.current);
    setShapes(next);
    count(event);
    if (next.length > 0) onShapes(next);
    // With the last one gone, the search is what the map shows, as if they had moved it there.
    else if (view.current) searchArea(view.current);
  };
  const startDrawing = () => {
    clearTimeout(areaTimer.current);
    setChosen(null);
    setSelected(null);
    setTooSmall(false);
    setTaps(0);
    setDrawing(true);
  };
  const removeShape = (index: number) => {
    setSelected(null);
    changeShapes(
      shapes.filter((_, i) => i !== index),
      'area_removed',
    );
  };

  /** A home's card, fetched once and kept. */
  const requestCard = useCallback(
    (id: string) => {
      if (requested.current.has(id)) return;
      requested.current.add(id);
      loadCard(id)
        .then((card) => setCards((prev) => ({ ...prev, [id]: card })))
        .catch(() => requested.current.delete(id));
    },
    [loadCard],
  );

  /** Every change of view, as it happens; the first one is also the first the pins are laid on. */
  const onProjection = useCallback((next: MapProjection) => {
    latest.current = next;
    setProjection(next);
    setRest((current) => {
      const element = container.current;
      if (current || !element) return current;
      return {
        projection: next,
        width: element.clientWidth,
        height: element.clientHeight,
        view: view.current,
      };
    });
  }, []);

  const zoomBy = useCallback((levels: number) => {
    setMove((current) => ({ id: (current?.id ?? 0) + 1, zoomBy: levels }));
  }, []);
  /** Opens the map onto these pins, all of them and whole: what a count stood for. */
  const openOnto = useCallback((pins: readonly PinGroup[]) => {
    setMove((current) => ({
      id: (current?.id ?? 0) + 1,
      box: bboxOf(pins),
      padding: OPEN_PADDING,
    }));
  }, []);

  /**
   * A count was chosen: homes too close to show apart. The map opens onto them all, where they
   * have room and come apart into their own pins.
   */
  const onCrowd = useCallback(
    (pins: PinGroup[]) => {
      setChosen(null);
      openOnto(pins);
    },
    [openOnto],
  );

  /**
   * A pin is pointed at: the page hears, and the home's card is asked for a moment later, so it
   * is there by the time the pin is pressed. Sweeping across pins asks for nothing.
   */
  const warming = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onPinHover = useCallback(
    (id: string | null) => {
      onHover(id);
      clearTimeout(warming.current);
      // The homes at one place are listed by its pin: there is no card to fetch.
      if (id && groupOf(groups, id)?.homes.length === 1) {
        warming.current = setTimeout(() => requestCard(id), CARD_WARM_MS);
      }
    },
    [onHover, requestCard, groups],
  );
  useEffect(() => () => clearTimeout(warming.current), []);

  /** A home's pin was chosen, or a place's: its card opens, or the list of its homes (M117). */
  const onChoose = useCallback(
    (pins: PinGroup[]) => {
      const one = pins.length === 1 && pins[0]!.homes.length === 1;
      count(one ? 'pin_opened' : 'group_opened');
      setChosen(pins.map((pin) => pin.key));
    },
    [count],
  );

  const onReady = useCallback(() => {
    if (outcome.current) return;
    outcome.current = 'ready';
    setStage('ready');
    count('shown', openKind());
  }, [count, openKind]);

  /** M120: whatever went wrong, Gaff's own sentence takes the map's place, once. */
  const onFailed = useCallback(
    (kind: MapFailure) => {
      if (outcome.current === 'failed') return;
      outcome.current = 'failed';
      setStage('failed');
      count('failed', kind);
    },
    [count],
  );
  /** Something inside the map threw: the same sentence, and the list carries on. */
  const onError = useCallback(() => onFailed('error'), [onFailed]);

  /** What is open: one home, whose card it is, or the homes at a place, listed. */
  const openHomes = useMemo(() => open?.flatMap((pin) => pin.homes) ?? [], [open]);
  const alone = openHomes.length === 1 ? openHomes[0]! : null;
  useEffect(() => {
    if (alone) requestCard(alone.id);
  }, [alone, requestCard]);
  const card = alone ? (cards[alone.id] ?? null) : null;

  /**
   * M117: at 900px and up the open card sits beside its pin, wherever the map has it now. Its
   * place is set here, after each draw, from the card's own size: below 900px, or on a map too
   * small to hold it, the stylesheet's place at the foot stands.
   */
  const cardBox = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = cardBox.current;
    const box = container.current;
    if (!element || !box) return;
    const place =
      projection && open && window.matchMedia('(width > 900px)').matches
        ? placeCard(
            projection.toPixel(middleOf(open)),
            { width: box.clientWidth, height: box.clientHeight },
            { width: element.offsetWidth, height: element.offsetHeight },
            // Gaff's own controls, in the map's top corners: the card keeps off them.
            [...box.querySelectorAll('[data-map-controls]')].map((controls) => {
              const at = controls.getBoundingClientRect();
              const from = box.getBoundingClientRect();
              return {
                left: at.left - from.left,
                top: at.top - from.top,
                right: at.right - from.left,
                bottom: at.bottom - from.top,
              };
            }),
          )
        : null;
    if (place) {
      element.style.left = `${place.left}px`;
      element.style.top = `${place.top}px`;
      element.dataset.placed = place.side;
    } else {
      element.style.removeProperty('left');
      element.style.removeProperty('top');
      delete element.dataset.placed;
    }
  });

  /**
   * Q72: at the map's foot, the card can lie over the pin that was pressed. Once for each card
   * that opens there, the map slides up by as much as brings that pin into view above it. It is
   * the page's move: the search stays as it is.
   */
  const lifted = useRef<string | null>(null);
  const openKey = chosen?.join(' ') ?? null;
  const hasCard = stage === 'ready' && !drawing && (openHomes.length > 1 || card !== null);
  useEffect(() => {
    if (!openKey || !hasCard) {
      if (!openKey) lifted.current = null;
      return;
    }
    const element = cardBox.current;
    if (!element || !open || !latest.current || lifted.current === openKey) return;
    lifted.current = openKey;
    if (element.dataset.placed) return;
    const y = liftFor(latest.current.toPixel(middleOf(open)), element.offsetTop);
    if (y > 0) setMove((current) => ({ id: (current?.id ?? 0) + 1, panBy: { x: 0, y } }));
  }, [openKey, hasCard, open]);

  const failed = stage === 'failed';
  const shown = stage === 'loading' || stage === 'ready';
  const providerProps: MapProviderProps = {
    fit,
    // The pins go on the map once it has drawn. It is unseen until then, so nothing is lost;
    // and a map Google refuses is never handed markers it would throw on as it is taken apart.
    marks: stage === 'ready' ? marks : NO_MARKS,
    onHover: onPinHover,
    onChoose,
    onCrowd,
    move,
    onMoved,
    onProjection,
    area,
    scheme,
    onReady,
    onFailed,
  };
  const unavailable = (
    <div className={styles.failed} role="status">
      <p>{MAP_UNAVAILABLE}</p>
    </div>
  );

  return (
    <div
      ref={container}
      className={styles.map}
      data-map-scheme={scheme}
      data-stage={stage}
      data-provider={settings.provider}
    >
      <MapErrorBoundary fallback={unavailable} onError={onError}>
        {failed ? (
          unavailable
        ) : shown ? (
          <div className={styles.canvas}>
            {settings.provider === 'google' ? (
              <GoogleSearchMap {...providerProps} settings={settings} />
            ) : (
              <StaticMap {...providerProps} />
            )}
          </div>
        ) : null}
        {stage === 'ready' ? (
          <MapDraw
            ref={draw}
            projection={projection}
            shapes={shapes}
            selected={selected}
            drawing={drawing}
            words={{
              surface: mapWords.drawSurface,
              shape: mapWords.shape,
              corner: mapWords.corner,
              addCorner: mapWords.addCorner,
            }}
            onDrawn={(shape) => {
              setDrawing(false);
              setTooSmall(false);
              setSelected(shapes.length);
              changeShapes([...shapes, shape], 'area_drawn');
            }}
            onTooSmall={() => setTooSmall(true)}
            onCancel={() => setDrawing(false)}
            onTaps={setTaps}
            onReshape={(index, shape) =>
              changeShapes(
                shapes.map((each, i) => (i === index ? shape : each)),
                'area_reshaped',
              )
            }
            onSelect={setSelected}
          />
        ) : null}
      </MapErrorBoundary>
      <p className="visually-hidden" role="status">
        {stage === 'loading'
          ? mapWords.loading
          : stage === 'ready' && inView !== null
            ? homesInView(inView)
            : ''}
      </p>

      {stage === 'ready' ? (
        <div className={styles.moves} data-map-controls>
          {onExpand ? (
            <button
              type="button"
              className={`${styles.move} ${styles.expand}`}
              aria-label={expanded ? mapWords.smaller : mapWords.bigger}
              title={expanded ? mapWords.smaller : mapWords.bigger}
              aria-pressed={expanded}
              onClick={onExpand}
            >
              {expanded ? (
                <Minimize2 size={20} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Maximize2 size={20} strokeWidth={2} aria-hidden="true" />
              )}
            </button>
          ) : null}
          <div className={styles.zoom}>
            <button
              type="button"
              className={styles.move}
              aria-label={mapWords.zoomIn}
              title={mapWords.zoomIn}
              onClick={() => zoomBy(1)}
            >
              <Plus size={20} strokeWidth={2} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={styles.move}
              aria-label={mapWords.zoomOut}
              title={mapWords.zoomOut}
              onClick={() => zoomBy(-1)}
            >
              <Minus size={20} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {stage === 'ready' ? (
        <div className={styles.controls}>
          <div className={styles.tools} data-map-controls>
            {drawing ? (
              <>
                {taps >= 3 ? (
                  <button
                    type="button"
                    className={styles.control}
                    onClick={() => draw.current?.finish()}
                  >
                    <Check size={18} strokeWidth={2} aria-hidden="true" />
                    {mapWords.finish}
                  </button>
                ) : null}
                <button type="button" className={styles.control} onClick={() => setDrawing(false)}>
                  <X size={18} strokeWidth={2} aria-hidden="true" />
                  {mapWords.cancel}
                </button>
              </>
            ) : (
              <>
                {shapes.length < MAX_SHAPES ? (
                  <button
                    type="button"
                    className={styles.control}
                    aria-label={shapes.length === 0 ? undefined : mapWords.drawAnother}
                    onClick={startDrawing}
                  >
                    <Pencil size={18} strokeWidth={2} aria-hidden="true" />
                    {mapWords.draw}
                  </button>
                ) : null}
                {shapes.length > 0 && selected === null ? (
                  <button
                    type="button"
                    className={styles.control}
                    onClick={() => setSelected(shapes.length - 1)}
                  >
                    <SquarePen size={18} strokeWidth={2} aria-hidden="true" />
                    {mapWords.edit}
                  </button>
                ) : null}
                {selected !== null ? (
                  <>
                    <button
                      type="button"
                      className={styles.control}
                      onClick={() => setSelected(null)}
                    >
                      <Check size={18} strokeWidth={2} aria-hidden="true" />
                      {mapWords.done}
                    </button>
                    <button
                      type="button"
                      className={`${styles.control} ${styles.iconControl}`}
                      aria-label={mapWords.remove}
                      title={mapWords.remove}
                      onClick={() => removeShape(selected)}
                    >
                      <Trash2 size={18} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </>
                ) : shapes.length > 0 ? (
                  <button
                    type="button"
                    className={styles.control}
                    onClick={() => changeShapes([], 'area_removed')}
                  >
                    <Trash2 size={18} strokeWidth={2} aria-hidden="true" />
                    {mapWords.clear}
                  </button>
                ) : null}
              </>
            )}
          </div>
          {nearby && !drawing && selected === null ? (
            <button
              type="button"
              className={styles.control}
              data-map-controls
              onClick={nearby.onPress}
            >
              <MapPinned size={18} strokeWidth={2} aria-hidden="true" />
              {nearby.label}
            </button>
          ) : null}
          {drawing || selected !== null ? (
            <p className={styles.note} role="status">
              {drawing ? (tooSmall ? mapWords.drawTooSmall : mapWords.drawHint) : mapWords.editHint}
            </p>
          ) : null}
          {/* M137: a street drawn on the map comes from Gaff's place index. */}
          {area.kind === 'near' && area.line ? (
            <p className={styles.placesCredit}>
              <Link href="/map-and-place-data">{mapWords.placesCredit}</Link>
            </p>
          ) : null}
        </div>
      ) : null}

      {stage !== 'ready' || drawing ? null : open && openHomes.length > 1 ? (
        <article ref={cardBox} className={styles.miniCard} aria-label={homesHere(homesIn(open))}>
          <div className={styles.miniBody}>
            <h2 className={styles.miniTitle}>{homesHere(homesIn(open))}</h2>
            <ul className={styles.miniList}>
              {openHomes.map((home) => (
                <li key={home.id}>
                  <Link href={`/homes/${home.id}`} className={styles.miniRow} prefetch={false}>
                    <span>{listedRent(home)}</span>
                    <span className={styles.miniLine}>{home.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            className={styles.miniClose}
            aria-label={mapWords.close}
            onClick={() => setChosen(null)}
          >
            <span className={styles.miniCloseDisc}>
              <X size={20} strokeWidth={2} aria-hidden="true" />
            </span>
          </button>
        </article>
      ) : card ? (
        <article
          // A new home is a new card: its photos start again at the cover.
          key={card.id}
          ref={cardBox}
          className={styles.miniCard}
          aria-label={mapWords.chosen(card.title)}
        >
          {card.photos.length > 0 ? (
            <div className={styles.miniPhoto}>
              <div className={styles.miniPhotoFill}>
                {card.photos.length > 1 ? (
                  <CardPhotos href={card.href} photos={card.photos} label={card.line} />
                ) : (
                  // A home's own photo, already sized where it is stored. The card says the
                  // home in words beside it, so the picture adds none.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={card.photos[0]!.src} alt="" className={styles.miniImage} />
                )}
              </div>
            </div>
          ) : null}
          <div className={styles.miniBody}>
            <h2 className={styles.miniTitle}>
              <Link href={card.href} className={styles.miniLink} prefetch={false}>
                {card.per && card.title.endsWith(card.per) ? (
                  <>
                    {card.title.slice(0, -card.per.length)}
                    <span className={styles.miniPer}>{card.per}</span>
                  </>
                ) : (
                  card.title
                )}
              </Link>
            </h2>
            {card.facts ? <p>{card.facts}</p> : null}
            <p className={styles.miniLine}>{card.line}</p>
            <p className={styles.miniLine}>{card.free}</p>
          </div>
          <button
            type="button"
            className={styles.miniClose}
            aria-label={mapWords.close}
            onClick={() => setChosen(null)}
          >
            <span className={styles.miniCloseDisc}>
              <X size={20} strokeWidth={2} aria-hidden="true" />
            </span>
          </button>
        </article>
      ) : null}
    </div>
  );
}
