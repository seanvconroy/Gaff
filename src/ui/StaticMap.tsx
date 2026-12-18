'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { mapWords, markName } from '@/copy/map';
import type { MapMark } from '@/domain/map/layout';
import type { BBox, Point } from '@/domain/places/geo';
import { MapPinFace } from './MapPinFace';
import { fitPadding } from '@/domain/map/camera';
import { besideTheList, type MapProjection, type MapProviderProps } from './map-types';
import styles from './SearchMap.module.css';

/**
 * The stand-in search map for tests, development and any copy without a Google key
 * (MAP_PROVIDER=static; the live line's ADR-0027). Plain SVG on a grid, drawn at the size of its
 * box, with the same behaviour as the real map: pins with the rent, a pin for the homes at one
 * place, counts where homes are too close to show apart, zooming, dragging to move, and the
 * searched street drawn on it. Its pins are the real map's own (`MapPinFace`), laid over the drawing, so
 * what is tried here is what a renter sees (Q70). It fits a search only when asked to, and a
 * change of size is never the renter's move (M127). Never in production.
 */

/** The least a view shows: a few doors, so homes a count stood for come apart (Q72). */
const MIN_SPAN = 0.0002;

interface Size {
  w: number;
  h: number;
}

/** The middle of the view, and how many degrees of latitude one pixel covers. */
interface Camera {
  lat: number;
  lng: number;
  scale: number;
}

const cosAt = (lat: number) => Math.cos((lat * Math.PI) / 180);

function cameraFor(box: BBox, size: Size, padding = fitPadding(besideTheList())): Camera {
  const lat = (box.minLat + box.maxLat) / 2;
  const lng = (box.minLng + box.maxLng) / 2;
  const tall = Math.max(MIN_SPAN, box.maxLat - box.minLat);
  const wide = Math.max(MIN_SPAN, box.maxLng - box.minLng) * cosAt(lat);
  return {
    lat,
    lng,
    scale: Math.max(
      tall / Math.max(1, size.h - 2 * padding),
      wide / Math.max(1, size.w - 2 * padding),
    ),
  };
}

function boxOf(camera: Camera, size: Size): BBox {
  const dLat = (camera.scale * size.h) / 2;
  const dLng = (camera.scale * size.w) / 2 / cosAt(camera.lat);
  return {
    minLat: camera.lat - dLat,
    maxLat: camera.lat + dLat,
    minLng: camera.lng - dLng,
    maxLng: camera.lng + dLng,
  };
}

/** How a view turns places into positions in the map's box, and back. */
function projectionOf(camera: Camera, size: Size): MapProjection {
  const cos = cosAt(camera.lat);
  return {
    toPixel: (point) => ({
      x: size.w / 2 + ((point.lng - camera.lng) * cos) / camera.scale,
      y: size.h / 2 - (point.lat - camera.lat) / camera.scale,
    }),
    toPoint: (x, y) => ({
      lat: camera.lat - (y - size.h / 2) * camera.scale,
      lng: camera.lng + ((x - size.w / 2) * camera.scale) / cos,
    }),
  };
}

/**
 * One pin, laid over the drawing with its middle on its point. It is the same element for as
 * long as the pin is in view: only its place and its face change.
 */
function StaticMark({
  mark,
  at,
  onHover,
  onChoose,
  onCrowd,
}: { mark: MapMark; at: { x: number; y: number } } & Pick<
  MapProviderProps,
  'onHover' | 'onChoose' | 'onCrowd'
>) {
  const element = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!element.current) return;
    element.current.style.translate = `calc(${at.x}px - 50%) calc(${at.y}px - 50%)`;
    // Which pin is in front is the layout's to say.
    element.current.style.zIndex = String(mark.z);
  }, [at.x, at.y, mark.z]);
  const { pins, kind } = mark;
  // A count isn't one home: nothing in the list lights with it.
  const home = kind === 'count' ? null : pins[0]!.homes[0]!.id;
  const press = () => (kind === 'count' ? onCrowd(pins) : onChoose(pins));
  const point = (id: string | null) => (home ? onHover(id) : undefined);
  return (
    // A pin's place on a map is the home's, so pins can sit closer than buttons may (WCAG 2.5.8,
    // "essential"): it is a button by its role, as Google's own marker is.
    <div
      ref={element}
      className={styles.mark}
      data-map-pin
      data-kind={kind}
      data-on={mark.on || undefined}
      role="button"
      tabIndex={0}
      aria-label={markName(mark)}
      // A home's pin, or a place's, says whether its card or list is open. A count has neither.
      aria-pressed={kind === 'count' ? undefined : mark.open}
      onClick={press}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          press();
        }
      }}
      onPointerEnter={() => point(home)}
      onPointerLeave={() => point(null)}
      onFocus={() => point(home)}
      onBlur={() => point(null)}
    >
      <MapPinFace mark={mark} />
    </div>
  );
}

export function StaticMap({
  fit,
  marks,
  onHover,
  onChoose,
  onCrowd,
  move: asked,
  onMoved,
  onProjection,
  area,
  onReady,
}: MapProviderProps) {
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [at, setAt] = useState<{ fitId: number; camera: Camera } | null>(null);
  /** While the renter drags: the view follows the pointer, and the page hears when they let go. */
  const [dragging, setDragging] = useState<Camera | null>(null);
  const drag = useRef<{ x: number; y: number; camera: Camera; to: Camera | null } | null>(null);
  /** Set by the renter's own moves, just before the view changes (M127). */
  const byRenter = useRef(false);
  const callbacks = useRef({ onMoved, onReady, onProjection });

  useEffect(() => {
    callbacks.current = { onMoved, onReady, onProjection };
  });

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      if (width > 0 && height > 0) setSize({ w: Math.round(width), h: Math.round(height) });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // M127: the map fits a search when the page asks (a new `fit`), and at no other time.
  if (size && (!at || at.fitId !== fit.id)) {
    setAt({ fitId: fit.id, camera: cameraFor(fit.box, size, fit.padding) });
  }
  const settled = at?.camera ?? null;
  const camera = dragging ?? settled;
  const ready = settled !== null;

  useEffect(() => {
    if (ready) callbacks.current.onReady();
  }, [ready]);

  // Every change of view is told to the page: the renter's own moves, the page's fits, and a
  // change of size, which is never the renter's. With it goes that view's own projection: the
  // pins are laid out for the view the map is in, not the one before it.
  useEffect(() => {
    if (!settled || !size) return;
    callbacks.current.onMoved(boxOf(settled, size), byRenter.current, projectionOf(settled, size));
    byRenter.current = false;
  }, [settled, size]);

  // UX-SR-13: what is drawn over the map follows every change of view, a drag's included.
  useEffect(() => {
    if (!camera || !size) return;
    callbacks.current.onProjection(projectionOf(camera, size));
  }, [camera, size]);

  const move = (next: Camera) => {
    byRenter.current = true;
    setAt((current) => (current ? { ...current, camera: next } : current));
  };

  // Gaff's own zoom controls, and a count going in on its homes: the renter's move (M127). One that
  // was made before this map was drawn isn't made again.
  const zoomedFor = useRef(asked?.id ?? 0);
  useEffect(() => {
    if (!asked || asked.id === zoomedFor.current) return;
    zoomedFor.current = asked.id;
    // The page keeping a pressed pin in view is its own move, which the search doesn't follow;
    // the rest are the renter's: onto the homes a count stood for, or in or out a level.
    const { panBy } = asked;
    if (!panBy) byRenter.current = true;
    setAt((current) => {
      if (!current) return current;
      const { lat, lng, scale } = current.camera;
      const camera = panBy
        ? { scale, lat: lat - panBy.y * scale, lng: lng + (panBy.x * scale) / cosAt(lat) }
        : asked.box && size
          ? cameraFor(asked.box, size, asked.padding)
          : { ...current.camera, scale: scale * 0.5 ** (asked.zoomBy ?? 0) };
      return { ...current, camera };
    });
  }, [asked, size]);

  if (!camera || !size) return <div ref={root} className={styles.staticMap} />;

  const px: (point: Point) => { x: number; y: number } = projectionOf(camera, size).toPixel;
  const metres = (m: number) => m / 111_320 / camera.scale;
  const path = (points: readonly Point[]) =>
    points
      .map((point) => {
        const p = px(point);
        return `${p.x},${p.y}`;
      })
      .join(' ');

  return (
    <div ref={root} className={styles.staticMap} role="group" aria-label={mapWords.label}>
      <svg
        width={size.w}
        height={size.h}
        className={styles.staticSvg}
        aria-hidden="true"
        onPointerDown={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const where = { x: event.clientX - rect.left, y: event.clientY - rect.top };
          if (
            event.target === event.currentTarget ||
            (event.target as Element).tagName === 'rect'
          ) {
            drag.current = { ...where, camera, to: null };
            // A drag that leaves the map still ends on it, as on a real map.
            event.currentTarget.setPointerCapture(event.pointerId);
          }
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          const rect = event.currentTarget.getBoundingClientRect();
          const where = { x: event.clientX - rect.left, y: event.clientY - rect.top };
          const start = drag.current;
          // The page hears of the move when the drag ends, as when a real map comes to rest.
          start.to = {
            ...start.camera,
            lat: start.camera.lat + (where.y - start.y) * start.camera.scale,
            lng:
              start.camera.lng -
              ((where.x - start.x) * start.camera.scale) / cosAt(start.camera.lat),
          };
          setDragging(start.to);
        }}
        onPointerUp={() => {
          if (!drag.current) return;
          const { to } = drag.current;
          drag.current = null;
          setDragging(null);
          if (to) move(to);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(null);
        }}
      >
        <defs>
          <pattern id="static-grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M 50 0 L 0 0 0 50" className={styles.gridLine} />
          </pattern>
        </defs>
        <rect width={size.w} height={size.h} className={styles.land} />
        <rect width={size.w} height={size.h} fill="url(#static-grid)" />
        {area.kind === 'near'
          ? (area.line ?? []).map((run, i) => (
              <polyline key={i} points={path(run)} className={styles.street} />
            ))
          : null}
        {area.kind === 'near' ? (
          <circle
            cx={px(area.centre).x}
            cy={px(area.centre).y}
            r={metres(area.withinMetres)}
            className={styles.outline}
          />
        ) : null}
      </svg>
      <div className={styles.marks}>
        {marks.map((mark) => (
          <StaticMark
            key={mark.key}
            mark={mark}
            at={px(mark)}
            onHover={onHover}
            onChoose={onChoose}
            onCrowd={onCrowd}
          />
        ))}
      </div>
      <p className={styles.standIn}>{mapWords.standIn}</p>
    </div>
  );
}
