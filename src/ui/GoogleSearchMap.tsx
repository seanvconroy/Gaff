/// <reference types="google.maps" />
'use client';

import { MarkerClusterer, SuperClusterAlgorithm, type Renderer } from '@googlemaps/markerclusterer';
import { AdvancedMarker, ControlPosition, Map, useMap } from '@vis.gl/react-google-maps';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { clusterName, pinLabel, pinName } from '@/copy/map';
import { fitCamera, MAP_BOUNDS } from '@/domain/map/camera';
import { movedByRenter } from '@/domain/map/gestures';
import { groupOf, type PinGroup } from '@/domain/map/points';
import type { BBox } from '@/domain/places/geo';
import { GoogleLoader, MapWatch, literal, type GoogleSettings } from './GoogleLoader';
import type { MapProviderProps } from './map-types';
import styles from './SearchMap.module.css';

/**
 * ADR-0021: Google Maps (the Maps JavaScript API only) for search. Only Gaff's own content goes
 * on it: price pins, clusters and the searched street. Business markers are off in the Map ID's
 * style; Google's logo and terms are never covered. Loaded only when the map is on screen
 * (SearchMap), so renters' devices don't call Google otherwise (M119).
 */

type Marker = google.maps.marker.AdvancedMarkerElement;

const FIT_PADDING = 24;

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

/** How many homes each pin stands for, so a cluster counts homes, not pins (M117). */
const homesOn = new WeakMap<object, number>();

/** M117: a cluster is a ring with the number of homes in it. */
const clusterRenderer: Renderer = {
  render: ({ markers, position }) => {
    const homes = (markers ?? []).reduce((total, marker) => total + (homesOn.get(marker) ?? 1), 0);
    const element = document.createElement('div');
    element.className = styles.cluster!;
    element.textContent = String(homes);
    return new google.maps.marker.AdvancedMarkerElement({
      position,
      content: element,
      title: clusterName(homes),
      zIndex: 1000 + homes,
    });
  },
};

interface PinProps {
  group: PinGroup;
  on: boolean;
  onHover: (homeId: string | null) => void;
  onChoose: (group: PinGroup) => void;
  setMarker: (key: string, marker: Marker | null) => void;
}

/** One pin. Memoised, so pointing at a home redraws its pin and no other. */
const Pin = memo(function Pin({ group, on, onHover, onChoose, setMarker }: PinProps) {
  const first = group.homes[0]!.id;
  const [marker, setOwn] = useState<Marker | null>(null);
  const ref = useCallback(
    (instance: Marker | null) => {
      setOwn(instance);
      setMarker(group.key, instance);
    },
    [group.key, setMarker],
  );
  // The keyboard lights up a home's card as the mouse does (M117).
  useEffect(() => {
    if (!marker) return;
    homesOn.set(marker, group.homes.length);
    const focus = () => onHover(first);
    const blur = () => onHover(null);
    marker.addEventListener('focusin', focus);
    marker.addEventListener('focusout', blur);
    return () => {
      marker.removeEventListener('focusin', focus);
      marker.removeEventListener('focusout', blur);
    };
  }, [marker, group.homes.length, first, onHover]);
  return (
    <AdvancedMarker
      ref={ref}
      position={{ lat: group.lat, lng: group.lng }}
      title={pinName(group)}
      zIndex={on ? 2000 : undefined}
      onClick={() => onChoose(group)}
      onMouseEnter={() => onHover(first)}
      onMouseLeave={() => onHover(null)}
    >
      <span
        className={styles.pin}
        data-on={on || undefined}
        data-homes={group.homes.length > 1 ? group.homes.length : undefined}
      >
        {pinLabel(group)}
      </span>
    </AdvancedMarker>
  );
});

function Pins({
  groups,
  hovered,
  chosen,
  onHover,
  onChoose,
}: Pick<MapProviderProps, 'groups' | 'hovered' | 'chosen' | 'onHover' | 'onChoose'>) {
  const map = useMap();
  const [markers, setMarkers] = useState<Record<string, Marker>>({});
  const clusterer = useRef<MarkerClusterer | null>(null);
  /** Counts the clusterer's passes, so the pin above a cluster is worked out afresh. */
  const [, setPass] = useState(0);

  // One clusterer for each map, taken away with it: a map kept for the next search starts clean.
  useEffect(() => {
    if (!map) return;
    const made = new MarkerClusterer({
      map,
      renderer: clusterRenderer,
      // Pins are pills about 80px wide, so homes closer than that on screen share a cluster
      // (the radius is in the units of a 512px tile: twice the pixels on Google's 256px ones).
      // Past zoom 17 every pin shows on its own; homes at one point already share a pin.
      algorithm: new SuperClusterAlgorithm({ radius: 150, maxZoom: 17 }),
      // M117: a cluster that's chosen opens to its homes, by Gaff's own move: the clusterer's
      // is Google's `fitBounds` (`showBox`).
      onClusterClick: (_event, cluster, clustered) => {
        const box = boxOf(cluster.bounds);
        if (box) showBox(clustered, box);
      },
    });
    const listener = google.maps.event.addListener(made, 'clusteringend', () =>
      setPass((pass) => pass + 1),
    );
    clusterer.current = made;
    return () => {
      clusterer.current = null;
      // When Google refuses a key it takes its own map apart, and its markers then throw as
      // they're removed: there's nothing left to tidy.
      try {
        listener.remove();
        made.clearMarkers(true);
        made.setMap(null);
      } catch {
        // The map is going either way.
      }
    };
  }, [map]);

  // The clusters change only when the pins do: never because a home is pointed at.
  useEffect(() => {
    if (!map || !clusterer.current) return;
    clusterer.current.clearMarkers(true);
    clusterer.current.addMarkers(Object.values(markers));
  }, [map, markers]);

  const setMarker = useCallback(
    (key: string, marker: Marker | null) =>
      setMarkers((current) => {
        if (marker) return current[key] === marker ? current : { ...current, [key]: marker };
        if (!(key in current)) return current;
        const { [key]: _gone, ...rest } = current;
        return rest;
      }),
    [],
  );

  const lit = [groupOf(groups, chosen), groupOf(groups, hovered)].filter(
    (group, i, all): group is PinGroup => group !== null && all.indexOf(group) === i,
  );
  // A pin inside a cluster is off the map: the home being looked at shows above its cluster.
  const raised = lit.filter((group) => markers[group.key] && !markers[group.key]!.map);
  return (
    <>
      {groups.map((group) => (
        <Pin
          key={group.key}
          group={group}
          on={lit.includes(group)}
          onHover={onHover}
          onChoose={onChoose}
          setMarker={setMarker}
        />
      ))}
      {raised.map((group) => (
        <AdvancedMarker
          key={`raised-${group.key}`}
          position={{ lat: group.lat, lng: group.lng }}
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
function Camera({ fit, onMoved }: Pick<MapProviderProps, 'fit' | 'onMoved'>) {
  const map = useMap();
  const gestureAt = useRef<number | null>(null);
  const pageMoveAt = useRef<number | null>(null);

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
        disableDefaultUI
        // M128: pan and zoom buttons, so the map moves without dragging.
        cameraControl
        cameraControlOptions={{ position: ControlPosition.RIGHT_TOP }}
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
        <Camera fit={props.fit} onMoved={props.onMoved} />
        <Projection onProjection={props.onProjection} />
        <AreaOutline area={props.area} />
        <Pins
          groups={props.groups}
          hovered={props.hovered}
          chosen={props.chosen}
          onHover={props.onHover}
          onChoose={props.onChoose}
        />
      </Map>
    </GoogleLoader>
  );
}
