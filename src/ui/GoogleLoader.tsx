/// <reference types="google.maps" />
'use client';

import { APIProvider, useApiIsLoaded, useMap } from '@vis.gl/react-google-maps';
import { useCallback, useEffect, type ReactNode } from 'react';
import type { MapFailure } from '@/domain/map/counts';
import type { MapSettings } from '@/lib/map';
import { documentShowsMaps, reloading } from './MapBoundary';

/**
 * ADR-0021: loads Google's Maps JavaScript API, and notices every way it can fail (M120), so
 * Gaff's own sentence replaces Google's error box:
 *
 * - `script`: the script didn't arrive (a blocker, the network, the content security policy);
 * - `auth`: Google refused the key. `gm_authFailure` is Google's documented hook for it;
 * - `google`: Google drew its own error in place of the map. In development mode (billing, or
 *   the daily cap) Google still draws tiles, darkened, under a dialog, and calls no hook, so
 *   the map's own element is watched for Google's error views;
 * - `timeout`: nothing appeared in time.
 *
 * Google is told only the site's origin when it authorises the key (`auth_referrer_policy`),
 * never the page's address: the address names the place a renter searched (M119).
 *
 * The script is asked for only in a document loaded for a page that shows the map: any other
 * document's content security policy would refuse it (MapBoundary).
 */

export type GoogleSettings = Extract<MapSettings, { provider: 'google' }>;

/** The script has this long to load, and the map this long to draw, before Gaff says so. */
const SCRIPT_TIMEOUT_MS = 20_000;
const TILES_TIMEOUT_MS = 10_000;

/** Google's own error views, inside the map: its error box, and its development-mode dialog. */
const GOOGLE_ERROR_VIEWS = '.gm-err-container, .dismissButton';

const NO_LIBRARIES: string[] = [];

/** Maps that have drawn once. One kept for the next search (`reuseMaps`) is already drawn. */
const drawnMaps = new WeakSet<object>();

/**
 * Google has refused this document's map (the key, billing, the cap). Its script says so once
 * and keeps the map it took apart, so the next search page in the same document is told at once,
 * not left to wait for a map that can't draw.
 */
let refused: Extract<MapFailure, 'auth' | 'google'> | null = null;

/**
 * Whether Google has refused this document's map. From then on nothing more is asked of the map
 * or its markers: Google has taken the map apart, and what it is asked to do to it afterwards it
 * throws on, later, in its own script, where nothing of Gaff's can catch it.
 */
export const mapRefused = (): boolean => refused !== null;

type AuthHook = Window & { gm_authFailure?: () => void };

function ScriptWatch({ onFailed }: { onFailed: (kind: MapFailure) => void }) {
  const loaded = useApiIsLoaded();
  useEffect(() => {
    if (loaded) return;
    const timer = setTimeout(() => onFailed('timeout'), SCRIPT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [loaded, onFailed]);
  return null;
}

export function GoogleLoader({
  settings,
  onFailed,
  children,
}: {
  settings: GoogleSettings;
  /** Must keep its identity between renders: it's a dependency of the loader's effects. */
  onFailed: (kind: MapFailure) => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const hook = window as AuthHook;
    const before = hook.gm_authFailure;
    hook.gm_authFailure = () => {
      refused = 'auth';
      onFailed('auth');
    };
    return () => {
      hook.gm_authFailure = before;
    };
  }, [onFailed]);
  const onError = useCallback(() => onFailed('script'), [onFailed]);
  // A page swapped in from one without the map is about to load again, with its own document:
  // nothing is asked of Google until then. A map on a page that isn't one of the map's pages
  // (src/lib/map-pages.ts) can't load at all, and says so.
  const allowed = documentShowsMaps();
  const already = refused;
  useEffect(() => {
    if (already) onFailed(already);
    else if (!allowed && !reloading()) onFailed('script');
  }, [already, allowed, onFailed]);
  if (already || !allowed) return null;
  return (
    <APIProvider
      apiKey={settings.apiKey}
      version={settings.version}
      libraries={NO_LIBRARIES}
      language="en"
      region="IE"
      authReferrerPolicy="origin"
      // The library's own usage tags for Google: not needed to draw a map, so not sent.
      solutionChannel=""
      disableUsageAttribution
      onError={onError}
    >
      <ScriptWatch onFailed={onFailed} />
      {children}
    </APIProvider>
  );
}

/**
 * Google can paint the map long before tilesloaded (which waits for every visible tile).
 * At the deadline only, look for decoded base imagery under the centre of the map. A camera,
 * the area circle, a marker or Google's logo alone aren't evidence that the map drew.
 */
function hasMapAtCentre(map: google.maps.Map): boolean {
  if (!map.getBounds() || !map.getProjection()) return false;
  const element = map.getDiv();
  const view = element.getBoundingClientRect();
  if (!view.width || !view.height) return false;
  const x = view.left + view.width / 2;
  const y = view.top + view.height / 2;
  const visible = (image: HTMLImageElement) =>
    image.complete &&
    image.naturalWidth > 0 &&
    (image.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true);
  const tiles = Array.from(element.querySelectorAll<HTMLImageElement>('img[src*="/maps/vt?"]'));
  // The initial static image can cover a late tile, but on its own may just be a placeholder.
  if (!tiles.some(visible)) return false;
  const initial = element.querySelector<HTMLImageElement>(
    'img[src*="/maps/api/js/StaticMapService"]',
  );
  if (initial) tiles.push(initial);
  return tiles.some((image) => {
    if (!visible(image)) return false;
    const box = image.getBoundingClientRect();
    return box.left <= x && box.right > x && box.top <= y && box.bottom > y;
  });
}

/**
 * Inside a <Map>: says when the map has drawn (M131), and when Google has drawn an error or
 * nothing at all (M120).
 */
export function MapWatch({
  onReady,
  onFailed,
}: {
  onReady: () => void;
  onFailed: (kind: MapFailure) => void;
}) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const element = map.getDiv();
    let drawn = false;
    let failed = false;
    let frame: number | undefined;
    const googleError = () => element.querySelector(GOOGLE_ERROR_VIEWS) !== null;
    const check = () => {
      if (failed || !googleError()) return;
      failed = true;
      refused = 'google';
      onFailed('google');
    };
    const observer = new MutationObserver(check);
    observer.observe(element, { childList: true, subtree: true });
    check();
    const ready = () => {
      if (drawn || failed) return;
      drawn = true;
      drawnMaps.add(map);
      // Google's dialog can arrive with the tiles: give it a moment before calling the map ready.
      frame = requestAnimationFrame(() => {
        check();
        if (!failed) onReady();
      });
    };
    const tiles = map.addListener('tilesloaded', ready);
    // A map kept from an earlier search has drawn already, and may have no new tiles to load.
    if (drawnMaps.has(map)) ready();

    // The watchdog only counts time the map could be drawing: a tab nobody is looking at draws
    // nothing, so a map opened in one gets its 10 seconds once it's looked at.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const expired = () => {
      timer = undefined;
      if (drawn || failed || document.hidden) return;
      check();
      if (failed || mapRefused()) return;
      if (hasMapAtCentre(map)) {
        ready();
        return;
      }
      failed = true;
      onFailed('timeout');
    };
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(expired, TILES_TIMEOUT_MS);
    };
    const looked = () => {
      if (!document.hidden && !drawn && !failed) arm();
    };
    document.addEventListener('visibilitychange', looked);
    arm();
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      observer.disconnect();
      tiles.remove();
      document.removeEventListener('visibilitychange', looked);
      clearTimeout(timer);
    };
  }, [map, onReady, onFailed]);
  return null;
}

export const literal = (box: {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}): google.maps.LatLngBoundsLiteral => ({
  north: box.maxLat,
  south: box.minLat,
  east: box.maxLng,
  west: box.minLng,
});
