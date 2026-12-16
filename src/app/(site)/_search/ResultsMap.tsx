'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useTransition } from 'react';
import { searchCopy } from '@/copy/search';
import type { MapArea } from '@/domain/map/camera';
import type { MapEvent } from '@/domain/map/counts';
import type { BBox } from '@/domain/places/geo';
import {
  searchHref,
  writeBBox,
  type SearchFilters,
  type SearchKeep,
} from '@/domain/search/filters';
import type { Shape } from '@/domain/search/shapes';
import type { MapSettings } from '@/lib/map';
import { useListAndMap } from '@/ui/ListAndMap';
import { openPage } from '@/ui/MapBoundary';
import { type MapCardData, type MapPins, SearchMap } from '@/ui/SearchMap';

/**
 * M57, M117, M133: the search's map, wired to the page. Its pins come with the page (the
 * search's own filters, never what was typed), a pin's card from the home's public reference,
 * and moving the map, or drawing on it, makes a new search with the map area or the drawn areas
 * in place of the place (Q60, UX-SR-13). While the list catches up with the map it is dimmed
 * (`ListAndMap`). A card in the list and its pin light each other up. Each use of the map is
 * counted as a fixed code.
 *
 * UX-SR-60 (Q85): when no home fits where the search looks and some that fit are near, the map
 * offers "Show homes nearby", as Airbnb's does: the same search over the map area that holds
 * them, so the map is never a blank with nowhere to go.
 */

/** M133: one use of the map, through the page's own beacon. No cookies; never the search. */
function countMap(event: MapEvent, kind = ''): void {
  const url = `/api/map/count?m=${event}${kind ? `&k=${kind}` : ''}`;
  try {
    if (!navigator.sendBeacon?.(url)) void fetch(url, { method: 'POST', keepalive: true });
  } catch {
    // Counting never gets in the map's way.
  }
}

/** Where the map opened: on its own (below 900px), or beside the list. */
function openKind(): 'phone' | 'larger' {
  return window.matchMedia('(width > 900px)').matches ? 'larger' : 'phone';
}

export function ResultsMap({
  settings,
  area,
  pinsQuery,
  firstPins,
  nearbyHref,
  filters,
  keep,
}: {
  settings: MapSettings;
  area: MapArea;
  /**
   * The search whose homes are the map's pins, as a query string: the filters' values without
   * the map area, and nothing else (`pinsSearch`).
   */
  pinsQuery: string;
  /** Those pins, sent with the page; null when there are too many for a page to carry. */
  firstPins: Promise<MapPins | null> | null;
  /**
   * UX-SR-60: with no home that fits where the search looks, the address of the same search
   * over the map area that holds the nearest that do. Null (once it has come): there is none.
   */
  nearbyHref: Promise<string | null> | null;
  filters: SearchFilters;
  /** What the search's address carries beside its filters: the order, and `rent=1`. */
  keep: SearchKeep;
}) {
  const router = useRouter();
  const [hovered, setHovered] = useState<string | null>(null);
  const { expanded, toggleExpanded, setPending } = useListAndMap();
  const [pending, startMove] = useTransition();
  useEffect(() => setPending(pending), [pending, setPending]);
  /** UX-SR-60: where "Show homes nearby" leads, for the search it was worked out for. */
  const [nearby, setNearby] = useState<{ of: typeof nearbyHref; href: string } | null>(null);
  useEffect(() => {
    let current = true;
    nearbyHref?.then(
      (href) => {
        if (current && href) setNearby({ of: nearbyHref, href });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [nearbyHref]);
  const showNearby = nearby && nearby.of === nearbyHref ? nearby.href : null;

  const loadPins = useCallback(
    async (view: BBox | null, signal: AbortSignal): Promise<MapPins | null> => {
      const asked = [pinsQuery, view ? `view=${writeBBox(view)}` : ''].filter(Boolean).join('&');
      const response = await fetch(`/api/search/points${asked ? `?${asked}` : ''}`, { signal });
      return response.ok ? ((await response.json()) as MapPins) : null;
    },
    [pinsQuery],
  );
  const loadCard = useCallback(async (id: string): Promise<MapCardData | null> => {
    const response = await fetch(`/api/search/card?id=${encodeURIComponent(id)}`);
    if (!response.ok) return null;
    const card = (await response.json()) as MapCardData;
    // An answer kept from before a card carried photos has none: the card is its words.
    return { ...card, photos: card.photos ?? [] };
  }, []);
  /**
   * The search's place gives way to what the map says: the area in view, or the areas drawn on
   * it. The first step away from a place is a new entry in the browser's history, so Back
   * returns to the place; every move after that replaces it, so Back isn't a replay of the map.
   */
  const searchWhere = useCallback(
    (area: { box: BBox } | { shapes: Shape[] }) => {
      const { where, within: _within, box: _box, shapes: _shapes, ...rest } = filters;
      // A map area or drawn areas have no road to be nearest to.
      const order = keep.order === 'nearest' ? 'newest' : keep.order;
      const href = searchHref({ ...rest, ...area }, { ...keep, order });
      startMove(() => {
        if (where || window.location.pathname !== '/') openPage(router, href);
        else router.replace(href, { scroll: false });
      });
    },
    [filters, keep, router],
  );
  const onSearchArea = useCallback((box: BBox) => searchWhere({ box }), [searchWhere]);
  const onShapes = useCallback((shapes: Shape[]) => searchWhere({ shapes }), [searchWhere]);

  // A card pointed at in the list lights its pin; a pin pointed at lights its card (M117).
  useEffect(() => {
    const homeOf = (target: EventTarget | null) =>
      target instanceof Element
        ? (target.closest('[data-home]')?.getAttribute('data-home') ?? null)
        : null;
    const over = (event: Event) => {
      const home = homeOf(event.target);
      if (home) setHovered(home);
    };
    const out = (event: Event) => {
      const from = homeOf(event.target);
      const to = homeOf((event as PointerEvent | FocusEvent).relatedTarget);
      if (from && from !== to) setHovered(null);
    };
    document.addEventListener('pointerover', over);
    document.addEventListener('focusin', over);
    document.addEventListener('pointerout', out);
    document.addEventListener('focusout', out);
    return () => {
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', over);
      document.removeEventListener('pointerout', out);
      document.removeEventListener('focusout', out);
    };
  }, []);
  useEffect(() => {
    for (const card of document.querySelectorAll('[data-home]')) {
      card.toggleAttribute('data-lit', card.getAttribute('data-home') === hovered);
    }
  }, [hovered]);

  return (
    <SearchMap
      settings={settings}
      area={area}
      pinsKey={pinsQuery}
      firstPins={firstPins}
      loadPins={loadPins}
      loadCard={loadCard}
      onSearchArea={onSearchArea}
      onShapes={onShapes}
      hovered={hovered}
      onHover={setHovered}
      count={countMap}
      openKind={openKind}
      expanded={expanded}
      onExpand={toggleExpanded}
      nearby={
        showNearby
          ? {
              label: searchCopy.showNearby,
              onPress: () => startMove(() => openPage(router, showNearby)),
            }
          : null
      }
    />
  );
}
