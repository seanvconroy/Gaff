'use client';

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, MapPin, Minus, Plus } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import {
  BIG_NUDGE_METRES,
  NUDGE_METRES,
  directionOf,
  pointToSave,
  nudge,
  type Direction,
} from '@/domain/map/pin';
import { mapScheme } from '@/domain/map/theme';
import type { Point } from '@/domain/places/geo';
import type { MapSettings } from '@/lib/map';
import { useMapScheme } from './useMapScheme';
import styles from './PinPicker.module.css';

/**
 * M38: a map with one pin that can be moved: dragged, put where the map is tapped, nudged with
 * the arrow keys, or moved a step at a time with the four buttons under it, so dragging is never
 * the only way (WCAG 2.2, 2.5.7). Google's map where it's set up; otherwise the stand-in, which
 * draws the streets around the pin from Gaff's own place index, so a pin can still be placed by
 * eye. Nothing here is sent anywhere: the page saves the point.
 */

export interface PickerStreet {
  name: string;
  line: Point[][];
}

export interface PinMapProps {
  navigation?: { zoom: number; onZoom: (zoom: number) => void };
  point: Point;
  /** Open close in (a pin that's placed, or a street that was found), or out at the area. */
  close: boolean;
  streets: PickerStreet[];
  label: string;
  pinLabel: string;
  /** The element that explains the keys, for the pin's description. */
  describedBy?: string;
  onMove: (point: Point) => void;
}

export interface PinPickerWords {
  label: string;
  pin: string;
  keyboard: string;
  movesLabel: string;
  moves: Record<Direction, string>;
  zoomIn: string;
  zoomOut: string;
  standIn: string;
}

const GooglePinMap = dynamic(() => import('./GooglePinMap').then((m) => m.GooglePinMap), {
  ssr: false,
});

/** Degrees of latitude to a pixel: about 0.8 metres close in, and 5 metres at an area. */
const CLOSE = 0.8 / 111_320;
const FAR = 5 / 111_320;

interface Size {
  w: number;
  h: number;
}
interface Camera {
  lat: number;
  lng: number;
  scale: number;
}
const cosAt = (lat: number) => Math.cos((lat * Math.PI) / 180);

function StaticPinMap({
  point,
  close,
  streets,
  label,
  pinLabel,
  describedBy,
  onMove,
  words,
  navigation,
}: PinMapProps & { words: PinPickerWords }) {
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [freeCamera, setCamera] = useState<Camera>(() => ({
    ...point,
    scale: close ? CLOSE : FAR,
  }));
  const camera = navigation ? { ...point, scale: CLOSE * 2 ** (18 - navigation.zoom) } : freeCamera;
  const pan = useRef<{ x: number; y: number; start: Point; moved: boolean } | null>(null);
  /** Where the pin is while it's being dragged. */
  const [dragged, setDragged] = useState<Point | null>(null);
  const dragging = useRef(false);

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

  if (!size) return <div ref={root} className={styles.map} />;

  const px = (p: Point) => ({
    x: size.w / 2 + ((p.lng - camera.lng) * cosAt(camera.lat)) / camera.scale,
    y: size.h / 2 - (p.lat - camera.lat) / camera.scale,
  });
  const pointAt = (x: number, y: number): Point => ({
    lat: Number((camera.lat - (y - size.h / 2) * camera.scale).toFixed(6)),
    lng: Number((camera.lng + ((x - size.w / 2) * camera.scale) / cosAt(camera.lat)).toFixed(6)),
  });
  // A pin moved out of sight (by the keys, or the buttons) brings the view with it.
  const at = px(point);
  const roomy = size.w >= 120 && size.h >= 120;
  if (roomy && !dragged && (at.x < 24 || at.y < 48 || at.x > size.w - 24 || at.y > size.h - 24)) {
    setCamera({ ...camera, lat: point.lat, lng: point.lng });
  }
  const where = (event: PointerEvent<Element>) => {
    const rect = root.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const shown = px(dragged ?? point);
  // Street names, nearest the middle first, leaving out any that would sit on another.
  const labels: Array<{ name: string; x: number; y: number; half: number }> = [];
  for (const street of streets) {
    const points = street.line.flat();
    const middle = points[Math.floor(points.length / 2)];
    if (!middle) continue;
    const q = px(middle);
    const half = street.name.length * 4;
    if (q.x < half || q.y < 24 || q.x > size.w - half || q.y > size.h - 32) continue;
    const clear = labels.every(
      (other) => Math.abs(other.x - q.x) > other.half + half + 8 || Math.abs(other.y - q.y) > 18,
    );
    if (clear && !labels.some((other) => other.name === street.name)) {
      labels.push({ name: street.name, x: q.x, y: q.y - 8, half });
    }
  }
  const zoom = (factor: number) =>
    setCamera({ lat: point.lat, lng: point.lng, scale: camera.scale * factor });

  return (
    <div ref={root} className={styles.map}>
      <svg
        width={size.w}
        height={size.h}
        className={styles.svg}
        role="group"
        aria-label={label}
        onPointerDown={(event) => {
          if (!navigation || !event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pan.current = { x: event.clientX, y: event.clientY, start: point, moved: false };
        }}
        onPointerMove={(event) => {
          const origin = pan.current;
          if (!origin || !event.isPrimary) return;
          const dx = event.clientX - origin.x,
            dy = event.clientY - origin.y;
          if (!origin.moved && Math.hypot(dx, dy) < 3) return;
          origin.moved = true;
          onMove({
            lat: origin.start.lat + dy * camera.scale,
            lng: origin.start.lng - (dx * camera.scale) / cosAt(origin.start.lat),
          });
        }}
        onPointerUp={(event) => {
          if (!pan.current || !event.isPrimary) return;
          if (!pan.current.moved) {
            const to = where(event);
            onMove(pointAt(to.x, to.y));
          }
          pan.current = null;
        }}
        onPointerCancel={() => {
          pan.current = null;
        }}
        onClick={(event) => {
          if (navigation) return;
          // A tap on the map puts the pin there (M38): no dragging needed.
          if ((event.target as Element).closest('[data-pin]')) return;
          const rect = root.current!.getBoundingClientRect();
          onMove(pointAt(event.clientX - rect.left, event.clientY - rect.top));
        }}
      >
        <defs>
          <pattern id="picker-grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M 50 0 L 0 0 0 50" className={styles.gridLine} />
          </pattern>
        </defs>
        <rect width={size.w} height={size.h} className={styles.land} />
        {!navigation && <rect width={size.w} height={size.h} fill="url(#picker-grid)" />}
        <g aria-hidden="true">
          {streets.map((street) =>
            street.line.map((run, i) => (
              <polyline
                key={`${street.name}-${i}`}
                points={run
                  .map((p) => {
                    const q = px(p);
                    return `${q.x},${q.y}`;
                  })
                  .join(' ')}
                className={styles.street}
              />
            )),
          )}
          {labels.map((one) => (
            <text key={one.name} x={one.x} y={one.y} className={styles.streetName}>
              {one.name}
            </text>
          ))}
        </g>
        {!navigation && (
          <g
            data-pin
            transform={`translate(${shown.x} ${shown.y})`}
            className={styles.pin}
            role="button"
            tabIndex={0}
            aria-label={pinLabel}
            aria-describedby={describedBy}
            onKeyDown={(event) => {
              const direction = directionOf(event.key);
              if (!direction) return;
              event.preventDefault();
              onMove(nudge(point, direction, event.shiftKey ? BIG_NUDGE_METRES : NUDGE_METRES));
            }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              dragging.current = true;
            }}
            onPointerMove={(event) => {
              if (!dragging.current) return;
              const to = where(event);
              setDragged(pointAt(to.x, to.y));
            }}
            onPointerUp={() => {
              dragging.current = false;
              if (dragged) onMove(dragged);
              setDragged(null);
            }}
          >
            {/* 44px to take hold of, around a pin whose tip is the point. */}
            <rect x={-22} y={-44} width={44} height={48} className={styles.hitArea} />
            <path d="M0 0 C -5 -11 -14 -17 -14 -27 a 14 14 0 1 1 28 0 C 14 -17 5 -11 0 0 Z" />
            <circle cx={0} cy={-27} r={5} />
          </g>
        )}
      </svg>
      {!navigation && (
        <div className={styles.zoom}>
          <button type="button" aria-label={words.zoomIn} onClick={() => zoom(0.5)}>
            <Plus size={20} strokeWidth={2} aria-hidden="true" />
          </button>
          <button type="button" aria-label={words.zoomOut} onClick={() => zoom(2)}>
            <Minus size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}
      <p className={styles.standIn}>{words.standIn}</p>
    </div>
  );
}

const moves: Array<{ direction: Direction; Icon: typeof ArrowUp }> = [
  { direction: 'north', Icon: ArrowUp },
  { direction: 'south', Icon: ArrowDown },
  { direction: 'west', Icon: ArrowLeft },
  { direction: 'east', Icon: ArrowRight },
];

/**
 * The pin picker: the map, then the four move buttons and how the keys move it. `onFailed` is
 * called once if Google's map can't load (M120); the page says so in its own words.
 */
export function PinPicker({
  settings,
  address,
  point,
  close,
  streets,
  words,
  onMove,
  onReady,
  onFailed,
}: {
  settings: MapSettings;
  /** A confirmed address uses the map centre as the pin, with controls over the map. */
  address?: string;
  point: Point;
  close: boolean;
  streets: PickerStreet[];
  words: PinPickerWords;
  onMove: (point: Point) => void;
  onReady?: () => void;
  onFailed: () => void;
}) {
  const hint = useId();
  const [zoom, setZoom] = useState(close ? 19 : 15);
  const [adjusted, setAdjusted] = useState(false);
  const move = (next: Point) => {
    if (!pointToSave(next)) return;
    setAdjusted(true);
    onMove(next);
  };
  const page = useMapScheme();
  const scheme = mapScheme(page, settings.provider !== 'google' || Boolean(settings.mapIdDark));
  const props: PinMapProps = {
    point,
    close,
    streets,
    label: words.label,
    pinLabel: words.pin,
    ...(address
      ? { navigation: { zoom, onZoom: setZoom }, onMove: move }
      : { describedBy: hint, onMove }),
  };
  const arrows = moves.map(({ direction, Icon }) => (
    <button
      key={direction}
      type="button"
      className={address ? styles.control : styles.move}
      aria-label={words.moves[direction]}
      onClick={() => props.onMove(nudge(point, direction, NUDGE_METRES))}
    >
      <Icon size={20} strokeWidth={2} aria-hidden="true" />
    </button>
  ));
  return (
    <div className={styles.picker}>
      <div
        className={address ? styles.locationFrame : styles.frame}
        data-map-scheme={scheme}
        data-provider={settings.provider}
      >
        {settings.provider === 'google' ? (
          <GooglePinMap
            {...props}
            settings={settings}
            scheme={scheme}
            onFailed={onFailed}
            onReady={onReady}
          />
        ) : (
          <StaticPinMap {...props} words={words} />
        )}
        {address && (
          <>
            <span className={styles.address}>
              <MapPin size={18} aria-hidden="true" />
              {address}
            </span>
            <span className={styles.centrePin} aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 20 20">
                <path
                  fill="currentColor"
                  d="M2 9Q2 8 3 7L9 2Q10 1 11 2L17 7Q18 8 18 9V17Q18 18 17 18H12V12H8V18H3Q2 18 2 17Z"
                />
              </svg>
            </span>
            {!adjusted && <span className={styles.dragHint}>Drag the map to move the pin</span>}
            <div
              className={styles.controls}
              role="group"
              aria-label={words.movesLabel}
              onKeyDown={(event) => {
                const direction = directionOf(event.key);
                if (!direction) return;
                event.preventDefault();
                move(nudge(point, direction, event.shiftKey ? BIG_NUDGE_METRES : NUDGE_METRES));
              }}
            >
              <button
                className={styles.control}
                type="button"
                aria-label={words.zoomIn}
                disabled={zoom >= 21}
                onClick={() => setZoom(Math.min(21, zoom + 1))}
              >
                <Plus size={20} aria-hidden="true" />
              </button>
              <button
                className={styles.control}
                type="button"
                aria-label={words.zoomOut}
                disabled={zoom <= 7}
                onClick={() => setZoom(Math.max(7, zoom - 1))}
              >
                <Minus size={20} aria-hidden="true" />
              </button>
              {arrows}
            </div>
          </>
        )}
      </div>
      {!address && (
        <div className={styles.moves} role="group" aria-label={words.movesLabel}>
          {arrows}
          <p id={hint} className={`${styles.hint} type-body-sm`}>
            {words.keyboard}
          </p>
        </div>
      )}
    </div>
  );
}
