'use client';

import { useEffect, useRef, useState } from 'react';
import { dotName, mapWords, pinLabel, pinName, stackName } from '@/copy/map';
import { pillWidth, showsPrice } from '@/domain/map/layout';
import { groupOf, homesIn, type PinGroup } from '@/domain/map/points';
import type { BBox, Point } from '@/domain/places/geo';
import type { MapProviderProps } from './map-types';
import styles from './SearchMap.module.css';

/**
 * The stand-in search map for tests, development and any copy without a Google key
 * (MAP_PROVIDER=static; the live line's ADR-0027). Plain SVG on a grid, drawn at the size of its
 * box, with the same behaviour as the real map: pins with the rent, pins for homes that share a
 * point, dots where a price has no room, zooming, dragging to move, and the searched street
 * drawn on it. It fits a search only when asked to, and a change of size is never the renter's
 * move (M127). Never in production.
 */

const FIT_PADDING = 24;
/** The least a view shows: a few streets. */
const MIN_SPAN = 0.004;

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

function cameraFor(box: BBox, size: Size): Camera {
  const lat = (box.minLat + box.maxLat) / 2;
  const lng = (box.minLng + box.maxLng) / 2;
  const tall = Math.max(MIN_SPAN, box.maxLat - box.minLat);
  const wide = Math.max(MIN_SPAN, box.maxLng - box.minLng) * cosAt(lat);
  return {
    lat,
    lng,
    scale: Math.max(
      tall / Math.max(1, size.h - 2 * FIT_PADDING),
      wide / Math.max(1, size.w - 2 * FIT_PADDING),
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

/** The view after going in (a factor under one) or out, on a place where one is given. */
function zoomed(camera: Camera, factor: number, on?: Point): Camera {
  const centre = on ?? camera;
  return { lat: centre.lat, lng: centre.lng, scale: camera.scale * factor };
}

export function StaticMap({
  fit,
  groups,
  layout,
  hovered,
  chosen,
  onHover,
  onChoose,
  onDot,
  onStack,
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
    setAt({ fitId: fit.id, camera: cameraFor(fit.box, size) });
  }
  const settled = at?.camera ?? null;
  const camera = dragging ?? settled;
  const ready = settled !== null;

  useEffect(() => {
    if (ready) callbacks.current.onReady();
  }, [ready]);

  // Every change of view is told to the page: the renter's own moves, the page's fits, and a
  // change of size, which is never the renter's.
  useEffect(() => {
    if (!settled || !size) return;
    callbacks.current.onMoved(boxOf(settled, size), byRenter.current);
    byRenter.current = false;
  }, [settled, size]);

  // UX-SR-13: what is drawn over the map follows every change of view, a drag's included.
  useEffect(() => {
    if (!camera || !size) return;
    const cos = cosAt(camera.lat);
    callbacks.current.onProjection({
      toPixel: (point) => ({
        x: size.w / 2 + ((point.lng - camera.lng) * cos) / camera.scale,
        y: size.h / 2 - (point.lat - camera.lat) / camera.scale,
      }),
      toPoint: (x, y) => ({
        lat: camera.lat - (y - size.h / 2) * camera.scale,
        lng: camera.lng + ((x - size.w / 2) * camera.scale) / cos,
      }),
    });
  }, [camera, size]);

  const move = (next: Camera) => {
    byRenter.current = true;
    setAt((current) => (current ? { ...current, camera: next } : current));
  };

  // Gaff's own zoom controls, and a dot of several homes: the renter's move (M127). One that
  // was made before this map was drawn isn't made again.
  const zoomedFor = useRef(asked?.id ?? 0);
  useEffect(() => {
    if (!asked || asked.id === zoomedFor.current) return;
    zoomedFor.current = asked.id;
    byRenter.current = true;
    setAt((current) =>
      current
        ? { ...current, camera: zoomed(current.camera, 0.5 ** asked.zoomBy, asked.around) }
        : current,
    );
  }, [asked]);

  if (!camera || !size) return <div ref={root} className={styles.staticMap} />;

  const px = (point: Point) => ({
    x: size.w / 2 + ((point.lng - camera.lng) * cosAt(camera.lat)) / camera.scale,
    y: size.h / 2 - (point.lat - camera.lat) / camera.scale,
  });
  const metres = (m: number) => m / 111_320 / camera.scale;
  const path = (points: readonly Point[]) =>
    points
      .map((point) => {
        const p = px(point);
        return `${p.x},${p.y}`;
      })
      .join(' ');
  // The home being looked at shows its price, whether or not there was room for it.
  const lit = [groupOf(groups, chosen), groupOf(groups, hovered)].filter(
    (group, i, all): group is PinGroup => group !== null && all.indexOf(group) === i,
  );
  const raised = lit.filter((group) => !showsPrice(layout, group));
  const isLit = (group: PinGroup) => lit.includes(group);

  return (
    <div ref={root} className={styles.staticMap}>
      <svg
        width={size.w}
        height={size.h}
        className={styles.staticSvg}
        role="group"
        aria-label={mapWords.label}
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
        {layout.dots.map((dot) => {
          const p = px(dot);
          const alone = dot.groups.length === 1 ? dot.groups[0]! : null;
          return (
            <g
              key={`dot-${dot.key}`}
              transform={`translate(${p.x} ${p.y})`}
              className={styles.staticDot}
              data-homes={homesIn(dot.groups)}
              role="button"
              tabIndex={0}
              aria-label={alone ? pinName(alone) : dotName(homesIn(dot.groups))}
              onClick={() => onDot(dot)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onDot(dot);
                }
              }}
              onPointerEnter={() => (alone ? onHover(alone.homes[0]!.id) : undefined)}
              onPointerLeave={() => (alone ? onHover(null) : undefined)}
            >
              {/* 44px to tap, though the dot looks smaller. */}
              <circle r={22} className={styles.hitArea} />
              <circle r={7} />
            </g>
          );
        })}
        {layout.pills.map((pill) => {
          const { group, under } = pill;
          const stack = under.length > 0;
          const choose = () => (stack ? onStack(pill) : onChoose(group));
          const p = px(group);
          const label = pinLabel(group);
          const width = pillWidth(label);
          const first = group.homes[0]!.id;
          return (
            <g
              key={group.key}
              transform={`translate(${p.x} ${p.y})`}
              className={styles.staticPin}
              data-on={isLit(group) || undefined}
              data-homes={group.homes.length}
              data-stack={stack ? homesIn(under) : undefined}
              role="button"
              tabIndex={0}
              aria-label={stack ? stackName(group, homesIn(under)) : pinName(group)}
              aria-pressed={stack ? undefined : group.homes.some((home) => home.id === chosen)}
              onClick={choose}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  choose();
                }
              }}
              onPointerEnter={() => onHover(first)}
              onPointerLeave={() => onHover(null)}
              onFocus={() => onHover(first)}
              onBlur={() => onHover(null)}
            >
              {/* M117: 44px to tap, though the pill looks smaller. */}
              <rect x={-width / 2} y={-22} width={width} height={44} className={styles.hitArea} />
              {stack ? <rect x={-width / 2 + 4} y={-12} width={width} height={32} rx={16} /> : null}
              <rect x={-width / 2} y={-16} width={width} height={32} rx={16} />
              <text textAnchor="middle" dominantBaseline="central">
                {label}
              </text>
            </g>
          );
        })}
        {raised.map((group) => {
          const label = pinLabel(group);
          const width = pillWidth(label);
          const p = px(group);
          return (
            <g
              key={`raised-${group.key}`}
              transform={`translate(${p.x} ${p.y})`}
              className={styles.staticPin}
              data-on
              data-raised
              aria-hidden="true"
            >
              <rect x={-width / 2} y={-16} width={width} height={32} rx={16} />
              <text textAnchor="middle" dominantBaseline="central">
                {label}
              </text>
            </g>
          );
        })}
      </svg>
      <p className={styles.standIn}>{mapWords.standIn}</p>
    </div>
  );
}
