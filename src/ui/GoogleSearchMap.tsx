/// <reference types="google.maps" />
'use client';

import { AdvancedMarker, AdvancedMarkerAnchorPoint, Map, useMap } from '@vis.gl/react-google-maps';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { dotName, pinLabel, pinName, stackName } from '@/copy/map';
import { fitCamera, MAP_BOUNDS } from '@/domain/map/camera';
import { movedByRenter } from '@/domain/map/gestures';
import { type MapDot, type MapPill, showsPrice } from '@/domain/map/layout';
import { groupOf, homesIn, type PinGroup } from '@/domain/map/points';
import type { BBox } from '@/domain/places/geo';
import { GoogleLoader, MapWatch, literal, type GoogleSettings } from './GoogleLoader';
import type { MapProviderProps } from './map-types';
import styles from './SearchMap.module.css';

/**
 * ADR-0021: Google Maps (the Maps JavaScript API only) for search. Only Gaff's own content goes
 * on it: price pins, dots and the searched street. Business markers are off in the Map ID's
 * style; Google's logo and terms are never covered. Loaded only when the map is on screen
 * (SearchMap), so renters' devices don't call Google otherwise (M119). Its own buttons are off:
 * Zoom in and Zoom out are Gaff's, the same on every map (SearchMap).
 */

type Marker = google.maps.marker.AdvancedMarkerElement;

const FIT_PADDING = 24;
/** Where the map is when nothing has said: all of Ireland. */
const DEFAULT_ZOOM = 7;

const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function boxOf(bounds: google.maps.LatLngBounds | undefined): BBox | null {
  if (!bounds) return null;
  const ne = bounds.getNorthEast();
  const sw = bounds.getSouthWest();
  return { minLat: sw.lat(), minLng: sw.lng(), maxLat: ne.lat(), maxLng: ne.lng() };
}

/**
 * M127: moves the map to show the whole of a box, in one step, to a view Gaff works out. Never
 * Google's `fitBounds`, which under the map's `restriction` can end in the wrong place
 * (`fitCamera` says how). False when the map has no size to work a view out for: it is hidden
 * behind the list.
 */
function showBox(map: google.maps.Map, box: BBox): boolean {
  const element = map.getDiv();
  const size = { width: element.clientWidth, height: element.clientHeight };
  if (size.width === 0 || size.height === 0) return false;
  const { centre, zoom } = fitCamera(box, size, FIT_PADDING);
  map.moveCamera({ center: centre, zoom });
  return true;
}

interface PinProps {
  pill: MapPill;
  on: boolean;
  onHover: (homeId: string | null) => void;
  onChoose: (group: PinGroup) => void;
  onStack: (pill: MapPill) => void;
}

/** One price. Memoised, so pointing at a home redraws its pin and no other. */
const Pin = memo(function Pin({ pill, on, onHover, onChoose, onStack }: PinProps) {
  const { group, under } = pill;
  const stack = under.length > 0;
  const first = group.homes[0]!.id;
  const [marker, setMarker] = useState<Marker | null>(null);
  // The keyboard lights up a home's card as the mouse does (M117).
  useEffect(() => {
    if (!marker) return;
    const focus = () => onHover(first);
    const blur = () => onHover(null);
    marker.addEventListener('focusin', focus);
    marker.addEventListener('focusout', blur);
    return () => {
      marker.removeEventListener('focusin', focus);
      marker.removeEventListener('focusout', blur);
    };
  }, [marker, first, onHover]);
  return (
    <AdvancedMarker
      ref={setMarker}
      position={{ lat: group.lat, lng: group.lng }}
      // On the point itself, as the layout counts it (`layoutPins`).
      anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
      title={stack ? stackName(group, homesIn(under)) : pinName(group)}
      zIndex={on ? 2000 : 100}
      onClick={() => (stack ? onStack(pill) : onChoose(group))}
      onMouseEnter={() => onHover(first)}
      onMouseLeave={() => onHover(null)}
    >
      <span className={styles.pin} data-on={on || undefined} data-stack={stack || undefined}>
        {pinLabel(group)}
      </span>
    </AdvancedMarker>
  );
});

/** One dot: a home whose price has no room yet, or several too close to tell apart. */
const Dot = memo(function Dot({
  dot,
  onDot,
  onHover,
}: {
  dot: MapDot;
  onDot: (dot: MapDot) => void;
  onHover: (homeId: string | null) => void;
}) {
  const alone = dot.groups.length === 1 ? dot.groups[0]! : null;
  return (
    <AdvancedMarker
      position={{ lat: dot.lat, lng: dot.lng }}
      anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
      title={alone ? pinName(alone) : dotName(homesIn(dot.groups))}
      zIndex={1}
      onClick={() => onDot(dot)}
      onMouseEnter={() => (alone ? onHover(alone.homes[0]!.id) : undefined)}
      onMouseLeave={() => (alone ? onHover(null) : undefined)}
    >
      <span className={styles.dot} />
    </AdvancedMarker>
  );
});

function Pins({
  groups,
  layout,
  hovered,
  chosen,
  onHover,
  onChoose,
  onDot,
  onStack,
}: Pick<
  MapProviderProps,
  'groups' | 'layout' | 'hovered' | 'chosen' | 'onHover' | 'onChoose' | 'onDot' | 'onStack'
>) {
  const lit = [groupOf(groups, chosen), groupOf(groups, hovered)].filter(
    (group, i, all): group is PinGroup => group !== null && all.indexOf(group) === i,
  );
  // The home being looked at shows its price, whether or not there was room for it.
  const raised = lit.filter((group) => !showsPrice(layout, group));
  return (
    <>
      {layout.dots.map((dot) => (
        <Dot key={`dot-${dot.key}`} dot={dot} onDot={onDot} onHover={onHover} />
      ))}
      {layout.pills.map((pill) => (
        <Pin
          key={pill.group.key}
          pill={pill}
          on={lit.includes(pill.group)}
          onHover={onHover}
          onChoose={onChoose}
          onStack={onStack}
        />
      ))}
      {raised.map((group) => (
        <AdvancedMarker
          key={`raised-${group.key}`}
          position={{ lat: group.lat, lng: group.lng }}
          anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
          zIndex={3000}
          clickable={false}
        >
          <span className={styles.pin} data-on data-raised aria-hidden="true">
            {pinLabel(group)}
          </span>
        </AdvancedMarker>
      ))}
    </>
  );
}

/** The searched street and the distance around it, in the brand colour (M113, M137). */
function AreaOutline({ area }: Pick<MapProviderProps, 'area'>) {
  const map = useMap();
  useEffect(() => {
    if (!map || area.kind !== 'near') return;
    const stroke = token('--color-brand') || undefined;
    const style = { strokeColor: stroke, strokeWeight: 2, fillOpacity: 0, clickable: false };
    const shapes: Array<{ setMap: (m: google.maps.Map | null) => void }> = [
      new google.maps.Circle({ ...style, map, center: area.centre, radius: area.withinMetres }),
      ...(area.line ?? []).map(
        (run) => new google.maps.Polyline({ ...style, strokeWeight: 4, map, path: run }),
      ),
    ];
    return () => shapes.forEach((shape) => shape.setMap(null));
  }, [map, area]);
  return null;
}

/**
 * M127: fits the map when the page asks, and tells the page of every move with whose it was.
 * The renter's moves are the ones they made with a finger, mouse or key on the map; the page's
 * fits and changes of the map's size are not.
 */
function Camera({ fit, move, onMoved }: Pick<MapProviderProps, 'fit' | 'move' | 'onMoved'>) {
  const map = useMap();
  const gestureAt = useRef<number | null>(null);
  const pageMoveAt = useRef<number | null>(null);

  // Gaff's own zoom controls, and a dot of several homes: the renter's move, as a scroll is.
  // One that was made before this map was drawn isn't made again.
  const moved = useRef(move?.id ?? 0);
  useEffect(() => {
    if (!map || !move || move.id === moved.current) return;
    moved.current = move.id;
    gestureAt.current = performance.now();
    // Onto the homes a price or dot stood for, by Gaff's own one move (`showBox`); or a level.
    if (move.box) showBox(map, move.box);
    else map.setZoom((map.getZoom() ?? DEFAULT_ZOOM) + (move.zoomBy ?? 0));
  }, [map, move]);

  // Only a new fit moves the map: `fit.id` changes when the page asks for one, and never
  // because the search changed in some other way.
  const { id, box } = fit;
  const asked = useRef(box);
  useEffect(() => {
    asked.current = box;
  }, [box]);
  /** A fit asked for while the map had no size (hidden behind the list, below 900px). */
  const waiting = useRef(false);
  const fitNow = useCallback(() => {
    if (!map) return;
    pageMoveAt.current = performance.now();
    // A map with no size is fitted when it's next shown.
    waiting.current = !showBox(map, asked.current);
  }, [map]);
  useEffect(() => {
    fitNow();
  }, [fitNow, id]);

  useEffect(() => {
    if (!map) return;
    const element = map.getDiv();
    const touched = () => {
      gestureAt.current = performance.now();
    };
    // A mouse only moves the map while a button is down; a finger or pen is always touching it.
    const pointerMoved = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.buttons !== 0) touched();
    };
    const options = { capture: true, passive: true } as const;
    element.addEventListener('pointerdown', touched, options);
    element.addEventListener('pointermove', pointerMoved, options);
    element.addEventListener('wheel', touched, options);
    element.addEventListener('keydown', touched, options);
    const resized = new ResizeObserver(() => {
      pageMoveAt.current = performance.now();
      if (waiting.current) fitNow();
    });
    resized.observe(element);
    const listeners = [
      map.addListener('dragstart', touched),
      map.addListener('drag', touched),
      map.addListener('dragend', touched),
      map.addListener('idle', () => {
        const box = boxOf(map.getBounds());
        if (!box) return;
        onMoved(
          box,
          movedByRenter({
            gestureAt: gestureAt.current,
            pageMoveAt: pageMoveAt.current,
            settledAt: performance.now(),
          }),
        );
      }),
    ];
    return () => {
      element.removeEventListener('pointerdown', touched, options);
      element.removeEventListener('pointermove', pointerMoved, options);
      element.removeEventListener('wheel', touched, options);
      element.removeEventListener('keydown', touched, options);
      resized.disconnect();
      listeners.forEach((listener) => listener.remove());
    };
  }, [map, onMoved, fitNow]);
  return null;
}

/**
 * UX-SR-13: tells the page how this map turns places into positions in its own box, each time
 * the view changes, so what is drawn over the map (`MapDraw`) stays where it belongs. An
 * overlay is Google's own way to ask: its `draw` runs whenever the view moves.
 */
function Projection({ onProjection }: Pick<MapProviderProps, 'onProjection'>) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const overlay = new google.maps.OverlayView();
    let frame: number | undefined;
    const tell = () => {
      frame = undefined;
      const projection = overlay.getProjection();
      if (!projection) return;
      onProjection({
        toPixel: (point) => {
          const pixel = projection.fromLatLngToContainerPixel(
            new google.maps.LatLng(point.lat, point.lng),
          );
          return { x: pixel?.x ?? 0, y: pixel?.y ?? 0 };
        },
        toPoint: (x, y) => {
          const at = projection.fromContainerPixelToLatLng(new google.maps.Point(x, y));
          return { lat: at?.lat() ?? 0, lng: at?.lng() ?? 0 };
        },
      });
    };
    // Once a frame at most, however often the map says it moved.
    const soon = () => {
      frame ??= requestAnimationFrame(tell);
    };
    overlay.onAdd = () => {};
    overlay.onRemove = () => {};
    overlay.draw = soon;
    overlay.setMap(map);
    const listeners = [
      map.addListener('bounds_changed', soon),
      map.addListener('zoom_changed', soon),
      map.addListener('center_changed', soon),
    ];
    const resized = new ResizeObserver(soon);
    resized.observe(map.getDiv());
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      resized.disconnect();
      listeners.forEach((listener) => listener.remove());
      try {
        overlay.setMap(null);
      } catch {
        // The map is going either way.
      }
    };
  }, [map, onProjection]);
  return null;
}

export function GoogleSearchMap({
  settings,
  ...props
}: MapProviderProps & { settings: GoogleSettings }) {
  const dark = props.scheme === 'dark' && Boolean(settings.mapIdDark);
  return (
    <GoogleLoader settings={settings} onFailed={props.onFailed}>
      <Map
        className={styles.google}
        mapId={dark ? settings.mapIdDark : settings.mapId}
        colorScheme={dark ? 'DARK' : 'LIGHT'}
        defaultBounds={{ ...literal(props.fit.box), padding: FIT_PADDING }}
        restriction={{ latLngBounds: literal(MAP_BOUNDS), strictBounds: false }}
        gestureHandling="greedy"
        // Google's own buttons are off: Zoom in and Zoom out are Gaff's (SearchMap). The map
        // still moves without dragging (M128): the arrow keys pan it, and a double press goes
        // in on the place pressed.
        disableDefaultUI
        clickableIcons={false}
        keyboardShortcuts
        // Flat and north up, as the stand-in is.
        tilt={0}
        heading={0}
        tiltInteractionEnabled={false}
        headingInteractionEnabled={false}
        reuseMaps
      >
        <MapWatch onReady={props.onReady} onFailed={props.onFailed} />
        <Camera fit={props.fit} move={props.move} onMoved={props.onMoved} />
        <Projection onProjection={props.onProjection} />
        <AreaOutline area={props.area} />
        <Pins
          groups={props.groups}
          layout={props.layout}
          hovered={props.hovered}
          chosen={props.chosen}
          onHover={props.onHover}
          onChoose={props.onChoose}
          onDot={props.onDot}
          onStack={props.onStack}
        />
      </Map>
    </GoogleLoader>
  );
}
