'use client';

import { MapPin, Minus, Plus } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { mapWords } from '@/copy/map';
import { mapScheme } from '@/domain/map/theme';
import type { Point } from '@/domain/places/geo';
import type { MapSettings } from '@/lib/map';
import styles from './HomeMap.module.css';
import { useMapScheme } from './useMapScheme';

/**
 * Where a home is, on its page (section 8, "Home map"; Q89): one map, with the home's pin at its
 * door, or, for a home shown approximately (a private landlord's, M38), an area about it and
 * the words "Approximate location". Google's map where it's set up, asked for only once the map
 * is near the screen; otherwise the stand-in, which draws the streets round the home from Gaff's
 * own place index. Zoom in and Zoom out are Gaff's own, the same on both. A map that can't be
 * drawn says so in one line: the page carries on.
 */

export interface MapStreet {
  name: string;
  line: Point[][];
}

export interface HomeMapWords {
  /** What the map is, for a screen reader: "Map showing where 19 Millbrook Avenue is". */
  label: string;
  approximate: string;
  zoomIn: string;
  zoomOut: string;
  failed: string;
}

export interface HomeMapProps {
  point: Point;
  /** True: drawn as an area about the point, never a pin (M38). */
  approximate: boolean;
  words: HomeMapWords;
}

/** How far out the area reaches: past the 150 metres the point may be from the home. */
export const AREA_METRES = 220;

const GoogleHomeMap = dynamic(() => import('./GoogleHomeMap').then((m) => m.GoogleHomeMap), {
  ssr: false,
});

/** Metres to a pixel at first: closer for a pin than for an area. */
const metresPerPixel = (approximate: boolean) => (approximate ? 2.4 : 1.6);
const DEGREE_METRES = 111_320;
const cosAt = (lat: number) => Math.cos((lat * Math.PI) / 180);

/** The pin Gaff draws on both maps: ink, its tip on the point. */
export function HomePin() {
  return (
    <svg className={styles.pin} width="44" height="48" viewBox="-22 -44 44 48" aria-hidden="true">
      <path d="M0 0 C -5 -11 -14 -17 -14 -27 a 14 14 0 1 1 28 0 C 14 -17 5 -11 0 0 Z" />
      <circle cx={0} cy={-27} r={5} />
    </svg>
  );
}

function StandInMap({
  point,
  approximate,
  streets,
  words,
}: HomeMapProps & { streets: readonly MapStreet[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(0);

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

  const scale = (metresPerPixel(approximate) * 2 ** -zoom) / DEGREE_METRES;
  const px = (p: Point) => ({
    x: (size?.w ?? 0) / 2 + ((p.lng - point.lng) * cosAt(point.lat)) / scale,
    y: (size?.h ?? 0) / 2 - (p.lat - point.lat) / scale,
  });
  // Street names, nearest the middle first, leaving out any that would sit on another or the pin.
  const labels: Array<{ name: string; x: number; y: number; half: number }> = [];
  if (size) {
    for (const street of streets) {
      const points = street.line.flat();
      const middle = points[Math.floor(points.length / 2)];
      if (!middle) continue;
      const q = px(middle);
      const half = street.name.length * 4;
      if (q.x < half + 8 || q.y < 24 || q.x > size.w - half - 8 || q.y > size.h - 24) continue;
      const onPin = Math.abs(q.x - size.w / 2) < half + 24 && Math.abs(q.y - size.h / 2) < 56;
      const clear = labels.every(
        (other) => Math.abs(other.x - q.x) > other.half + half + 8 || Math.abs(other.y - q.y) > 18,
      );
      if (clear && !onPin && !labels.some((other) => other.name === street.name)) {
        labels.push({ name: street.name, x: q.x, y: q.y - 8, half });
      }
    }
  }
  return (
    <div ref={root} className={styles.map} role="group" aria-label={words.label}>
      {size ? (
        <svg width={size.w} height={size.h} className={styles.svg} aria-hidden="true">
          <rect width={size.w} height={size.h} className={styles.land} />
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
          {approximate ? (
            <circle
              cx={size.w / 2}
              cy={size.h / 2}
              r={AREA_METRES / DEGREE_METRES / scale}
              className={styles.area}
              data-area=""
            />
          ) : null}
        </svg>
      ) : null}
      {approximate ? null : (
        <div className={styles.pinAt} data-pin="">
          <HomePin />
        </div>
      )}
      <div className={styles.zoom}>
        <button
          type="button"
          aria-label={words.zoomIn}
          title={words.zoomIn}
          disabled={zoom >= 2}
          onClick={() => setZoom((z) => Math.min(2, z + 1))}
        >
          <Plus size={20} strokeWidth={2} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={words.zoomOut}
          title={words.zoomOut}
          disabled={zoom <= -2}
          onClick={() => setZoom((z) => Math.max(-2, z - 1))}
        >
          <Minus size={20} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function HomeMap({
  settings,
  previewAddress,
  onReady,
  onFailure,
  streets,
  ...props
}: HomeMapProps & {
  settings: MapSettings;
  previewAddress?: string;
  onReady?: () => void;
  onFailure?: () => void;
  /** For the stand-in alone: the streets round the point. */
  streets: readonly MapStreet[];
}) {
  const frame = useRef<HTMLDivElement>(null);
  const page = useMapScheme();
  const scheme = mapScheme(page, settings.provider !== 'google' || Boolean(settings.mapIdDark));
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => {
    setFailed(true);
    onFailure?.();
  }, [onFailure]);

  // Google's map is asked for only when the renter has scrolled near it: most never do.
  useEffect(() => {
    const element = frame.current;
    if (!element || near) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: '400px 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);

  return (
    <div
      ref={frame}
      className={styles.frame}
      data-map-scheme={scheme}
      data-provider={settings.provider}
      data-home-map=""
      data-preview={previewAddress ? true : undefined}
    >
      {failed ? (
        <p className={styles.failed}>{props.words.failed}</p>
      ) : settings.provider === 'google' ? (
        near ? (
          <GoogleHomeMap
            {...props}
            settings={settings}
            scheme={scheme}
            onReady={onReady}
            onFailed={fail}
          />
        ) : null
      ) : (
        <StandInMap {...props} streets={streets} />
      )}
      {previewAddress && settings.provider === 'static' && (
        <span className={styles.credit}>
          <a href="/map-and-place-data" target="_blank" rel="noreferrer">
            {mapWords.placesCredit}
          </a>
        </span>
      )}
      {previewAddress ? (
        <div className={styles.address} aria-live="polite">
          <MapPin size={18} aria-hidden="true" />
          {previewAddress}
        </div>
      ) : props.approximate && !failed ? (
        <p className={styles.approximate}>{props.words.approximate}</p>
      ) : null}
    </div>
  );
}
