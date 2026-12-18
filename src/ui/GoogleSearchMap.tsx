/// <reference types="google.maps" />
'use client';

import { AdvancedMarker, AdvancedMarkerAnchorPoint, Map, useMap } from '@vis.gl/react-google-maps';
import { memo, type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { markName } from '@/copy/map';
import { fitCamera, fitPadding, MAP_BOUNDS } from '@/domain/map/camera';
import { movedByRenter } from '@/domain/map/gestures';
import { type MapMark, sameMark } from '@/domain/map/layout';
import type { PinGroup } from '@/domain/map/points';
import type { BBox } from '@/domain/places/geo';
import { GoogleLoader, MapWatch, literal, mapRefused, type GoogleSettings } from './GoogleLoader';
import { MapPinFace } from './MapPinFace';
import { besideTheList, type MapProjection, type MapProviderProps } from './map-types';
import styles from './SearchMap.module.css';

/**
 * ADR-0021: Google Maps (the Maps JavaScript API only) for search. Only Gaff's own content goes
 * on it: its pins and the searched street. Business markers are off in the Map ID's
 * style; Google's logo and terms are never covered. Loaded only when the map is on screen
 * (SearchMap), so renters' devices don't call Google otherwise (M119). Its own buttons are off:
 * Zoom in and Zoom out are Gaff's, the same on every map (SearchMap).
 */

type Marker = google.maps.marker.AdvancedMarkerElement;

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
function showBox(map: google.maps.Map, box: BBox, padding = fitPadding(besideTheList())): boolean {
  // A map Google has refused is left alone: there is nothing to fit.
  if (mapRefused()) return true;
  const element = map.getDiv();
  const size = { width: element.clientWidth, height: element.clientHeight };
  if (size.width === 0 || size.height === 0) return false;
  const { centre, zoom } = fitCamera(box, size, padding);
  map.moveCamera({ center: centre, zoom });
  return true;
}

interface MarkProps {
  mark: MapMark;
  onHover: (homeId: string | null) => void;
  onChoose: (pins: PinGroup[]) => void;
  onCrowd: (pins: PinGroup[]) => void;
}

/**
 * Q70, Q72: one pin, for as long as it is in view. Google's marker stays the same marker
 * whatever the pin says, and its face changes in place (`MapPinFace`): pointing at a pin never
 * adds a marker over it or takes one away, which is what made a pin flicker under the pointer.
 * Memoised, so pointing at a home redraws its pin and no other.
 */
const Mark = memo(
  function Mark({ mark, onHover, onChoose, onCrowd }: MarkProps) {
    const { pins, kind } = mark;
    // A count isn't one home: nothing in the list lights with it.
    const home = kind === 'count' ? null : pins[0]!.homes[0]!.id;
    const [marker, setMarker] = useState<Marker | null>(null);
    // The keyboard lights up a home's card as the mouse does (M117).
    useEffect(() => {
      if (!marker || !home) return;
      const focus = () => onHover(home);
      const blur = () => onHover(null);
      marker.addEventListener('focusin', focus);
      marker.addEventListener('focusout', blur);
      return () => {
        marker.removeEventListener('focusin', focus);
        marker.removeEventListener('focusout', blur);
      };
    }, [marker, home, onHover]);
    return (
      <AdvancedMarker
        ref={setMarker}
        position={{ lat: mark.lat, lng: mark.lng }}
        // On the point itself, as the layout counts it (`layoutPins`).
        anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
        title={markName(mark)}
        // Which pin is in front is the layout's to say: the top of the list, then the rest.
        zIndex={mark.z}
        onClick={() => (kind === 'count' ? onCrowd(pins) : onChoose(pins))}
        onMouseEnter={home ? () => onHover(home) : undefined}
        onMouseLeave={home ? () => onHover(null) : undefined}
      >
        <MapPinFace mark={mark} />
      </AdvancedMarker>
    );
  },
  (before, after) =>
    // Once Google has refused the map, its markers are left as they are until they are gone.
    mapRefused() ||
    (sameMark(before.mark, after.mark) &&
      before.onHover === after.onHover &&
      before.onChoose === after.onChoose &&
      before.onCrowd === after.onCrowd),
);

function Pins({
  marks,
  onHover,
  onChoose,
  onCrowd,
}: Pick<MapProviderProps, 'marks' | 'onHover' | 'onChoose' | 'onCrowd'>) {
  return (
    <>
      {marks.map((mark) => (
        <Mark key={mark.key} mark={mark} onHover={onHover} onChoose={onChoose} onCrowd={onCrowd} />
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
function Camera({
  fit,
  move,
  onMoved,
  readerRef,
}: Pick<MapProviderProps, 'fit' | 'move' | 'onMoved'> & { readerRef: ProjectionReader }) {
  const map = useMap();
  const gestureAt = useRef<number | null>(null);
  const pageMoveAt = useRef<number | null>(null);

  // Gaff's own zoom controls, and a count going in on its homes: the renter's move, as a scroll is.
  // One that was made before this map was drawn isn't made again.
  const moved = useRef(move?.id ?? 0);
  useEffect(() => {
    if (!map || !move || move.id === moved.current) return;
    moved.current = move.id;
    if (mapRefused()) return;
    // The page keeping a pressed pin in view: its own move, which the search doesn't follow.
    if (move.panBy) {
      pageMoveAt.current = performance.now();
      map.panBy(move.panBy.x, move.panBy.y);
      return;
    }
    gestureAt.current = performance.now();
    // Onto the homes a count stood for, by Gaff's own one move (`showBox`); or a level.
    if (move.box) showBox(map, move.box, move.padding);
    else map.setZoom((map.getZoom() ?? DEFAULT_ZOOM) + (move.zoomBy ?? 0));
  }, [map, move]);

  // Only a new fit moves the map: `fit.id` changes when the page asks for one, and never
  // because the search changed in some other way.
  const { id } = fit;
  const asked = useRef(fit);
  useEffect(() => {
    asked.current = fit;
  }, [fit]);
  /** A fit asked for while the map had no size (hidden behind the list, below 900px). */
  const waiting = useRef(false);
  const fitNow = useCallback(() => {
    if (!map) return;
    pageMoveAt.current = performance.now();
    // A map with no size is fitted when it's next shown.
    waiting.current = !showBox(map, asked.current.box, asked.current.padding);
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
          // Read now, for the view the map has come to rest on.
          readerRef.current?.() ?? null,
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
  }, [map, onMoved, fitNow, readerRef]);
  return null;
}

/** Reads how the map turns places into positions right now; null until the map can say. */
type ProjectionReader = RefObject<(() => MapProjection | null) | null>;

/**
 * UX-SR-13: tells the page how this map turns places into positions in its own box, each time
 * the view changes, so what is drawn over the map (`MapDraw`) stays where it belongs. An
 * overlay is Google's own way to ask: its `draw` runs whenever the view moves. `readerRef` holds
 * the same question to ask on the spot, for the moment the map comes to rest (`Camera`).
 */
function Projection({
  onProjection,
  readerRef,
}: Pick<MapProviderProps, 'onProjection'> & { readerRef: ProjectionReader }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const overlay = new google.maps.OverlayView();
    let frame: number | undefined;
    const read = (): MapProjection | null => {
      const projection = overlay.getProjection();
      if (!projection) return null;
      return {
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
      };
    };
    readerRef.current = read;
    const tell = () => {
      frame = undefined;
      const projection = read();
      if (projection) onProjection(projection);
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
      readerRef.current = null;
      resized.disconnect();
      listeners.forEach((listener) => listener.remove());
      try {
        overlay.setMap(null);
      } catch {
        // The map is going either way.
      }
    };
  }, [map, onProjection, readerRef]);
  return null;
}

export function GoogleSearchMap({
  settings,
  ...props
}: MapProviderProps & { settings: GoogleSettings }) {
  const dark = props.scheme === 'dark' && Boolean(settings.mapIdDark);
  const readerRef = useRef<(() => MapProjection | null) | null>(null);
  return (
    <GoogleLoader settings={settings} onFailed={props.onFailed}>
      <Map
        className={styles.google}
        mapId={dark ? settings.mapIdDark : settings.mapId}
        colorScheme={dark ? 'DARK' : 'LIGHT'}
        defaultBounds={{
          ...literal(props.fit.box),
          padding: props.fit.padding ?? fitPadding(besideTheList()),
        }}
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
        <Camera fit={props.fit} move={props.move} onMoved={props.onMoved} readerRef={readerRef} />
        <Projection onProjection={props.onProjection} readerRef={readerRef} />
        <AreaOutline area={props.area} />
        <Pins
          marks={props.marks}
          onHover={props.onHover}
          onChoose={props.onChoose}
          onCrowd={props.onCrowd}
        />
      </Map>
    </GoogleLoader>
  );
}
