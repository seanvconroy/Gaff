/// <reference types="google.maps" />
'use client';

import { AdvancedMarker, Map, useMap } from '@vis.gl/react-google-maps';
import { Minus, Plus } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect } from 'react';
import { MAP_BOUNDS } from '@/domain/map/camera';
import type { MapFailure } from '@/domain/map/counts';
import type { Scheme } from '@/domain/map/theme';
import { GoogleLoader, MapWatch, literal, mapRefused, type GoogleSettings } from './GoogleLoader';
import { AREA_METRES, HomePin, type HomeMapProps } from './HomeMap';
import styles from './HomeMap.module.css';

/**
 * Q89: a home's page map on Google's (the Maps JavaScript API only; ADR-0021): the home's pin,
 * or an area about a home shown approximately. Nothing is looked up: the point is the lister's
 * own. Google's buttons are off; Zoom in and Zoom out are Gaff's.
 */

const PIN_ZOOM = 17;
const AREA_ZOOM = 15;

/** Switching visibility changes the camera, not the Google map instance (a billable load). */
function LocationCamera({
  point: { lat, lng },
  approximate,
}: Pick<HomeMapProps, 'point' | 'approximate'>) {
  const map = useMap();
  useLayoutEffect(() => {
    if (!map || mapRefused()) return;
    map.moveCamera({ center: { lat, lng }, zoom: approximate ? AREA_ZOOM : PIN_ZOOM });
  }, [map, lat, lng, approximate]);
  return null;
}

/** The area about an approximate point, in the brand's colour as the stand-in draws it. */
function Area({ point }: Pick<HomeMapProps, 'point'>) {
  const map = useMap();
  useEffect(() => {
    if (!map || mapRefused()) return;
    const colour = getComputedStyle(map.getDiv()).getPropertyValue('--color-brand').trim();
    const circle = new google.maps.Circle({
      map,
      center: point,
      radius: AREA_METRES,
      clickable: false,
      strokeColor: colour,
      strokeWeight: 2,
      fillColor: colour,
      fillOpacity: 0.16,
    });
    return () => circle.setMap(null);
  }, [map, point]);
  return null;
}

function Zoom({ words }: Pick<HomeMapProps, 'words'>) {
  const map = useMap();
  const by = (levels: number) => {
    if (map && !mapRefused()) map.setZoom((map.getZoom() ?? PIN_ZOOM) + levels);
  };
  return (
    <div className={styles.zoom}>
      <button type="button" aria-label={words.zoomIn} title={words.zoomIn} onClick={() => by(1)}>
        <Plus size={20} strokeWidth={2} aria-hidden="true" />
      </button>
      <button type="button" aria-label={words.zoomOut} title={words.zoomOut} onClick={() => by(-1)}>
        <Minus size={20} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );
}

export function GoogleHomeMap({
  settings,
  scheme,
  point,
  approximate,
  words,
  onReady,
  onFailed,
}: HomeMapProps & {
  settings: GoogleSettings;
  scheme: Scheme;
  onReady?: () => void;
  onFailed: () => void;
}) {
  const dark = scheme === 'dark' && Boolean(settings.mapIdDark);
  const failed = useCallback((_kind: MapFailure) => onFailed(), [onFailed]);
  const ready = useCallback(() => onReady?.(), [onReady]);
  return (
    <GoogleLoader settings={settings} onFailed={failed}>
      <div className={styles.map} role="group" aria-label={words.label}>
        <Map
          className={styles.google}
          mapId={dark ? settings.mapIdDark : settings.mapId}
          colorScheme={dark ? 'DARK' : 'LIGHT'}
          defaultCenter={point}
          defaultZoom={approximate ? AREA_ZOOM : PIN_ZOOM}
          restriction={{ latLngBounds: literal(MAP_BOUNDS), strictBounds: false }}
          // One finger scrolls the page; two move the map.
          gestureHandling="cooperative"
          disableDefaultUI
          clickableIcons={false}
          keyboardShortcuts
          tilt={0}
          heading={0}
          tiltInteractionEnabled={false}
          headingInteractionEnabled={false}
        >
          <MapWatch onReady={ready} onFailed={failed} />
          <LocationCamera point={point} approximate={approximate} />
          {approximate ? (
            <Area point={point} />
          ) : (
            <AdvancedMarker position={point} clickable={false}>
              <HomePin />
            </AdvancedMarker>
          )}
        </Map>
        <Zoom words={words} />
      </div>
    </GoogleLoader>
  );
}
