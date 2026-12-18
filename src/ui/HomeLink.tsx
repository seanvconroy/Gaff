'use client';

import Link from 'next/link';
import { type ComponentProps, createContext, useContext, useLayoutEffect } from 'react';

import type { BBox } from '@/domain/places/geo';

interface ResultPosition {
  scroll: number;
  expanded?: boolean;
  bounds?: BBox;
}

export const ResultMap = createContext<{
  expanded: boolean;
  bounds: () => BBox | undefined;
  remember: (box: BBox) => void;
} | null>(null);

// Only same-tab Next navigations pass this marker. Search parameters remain in
// the original history entry, never in the shared URL or the listing's HTML.
type Origin = 'search' | 'saved' | 'home';
let opening: { path: string; from: Origin } | undefined;

export function HomeLink({
  href,
  ...props
}: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const layout = useContext(ResultMap);
  return (
    <Link
      {...props}
      href={href}
      onNavigate={() => {
        const source = location.pathname;
        if (!href.startsWith('/homes/')) return;
        const from =
          source === '/saved'
            ? 'saved'
            : source.startsWith('/homes/')
              ? 'home'
              : source === '/' || source === '/to-rent' || source.startsWith('/to-rent/')
                ? 'search'
                : null;
        if (!from) return;
        opening = { path: href.split('?')[0]!, from };
        history.replaceState(
          {
            ...history.state,
            gaffResults: {
              scroll: window.scrollY,
              expanded: layout?.expanded,
              bounds: layout?.bounds(),
            },
          },
          '',
        );
      }}
    />
  );
}

export function listingOrigin(): Origin | undefined {
  if (opening?.path === location.pathname) return opening.from;
  if (history.state?.gaffOrigin) return history.state.gaffOrigin;
  // With Google Maps, Saved → listing crosses the document policy boundary.
  const navigation = window.navigation;
  const entry = navigation?.currentEntry;
  const previous = entry && navigation.entries()[entry.index - 1]?.url;
  return previous && new URL(previous).pathname === '/saved' ? 'saved' : undefined;
}

export function keepListingOrigin() {
  if (opening?.path !== location.pathname) return;
  history.replaceState({ ...history.state, gaffOrigin: opening.from }, '');
  opening = undefined;
}

export function resultPosition(): ResultPosition | undefined {
  return typeof window === 'undefined' ? undefined : history.state?.gaffResults;
}

/** Results can stream in after browser scroll restoration has already run. */
export function RestoreResults() {
  useLayoutEffect(() => {
    const position = resultPosition();
    if (!position?.scroll) return;
    const frame = requestAnimationFrame(() => window.scrollTo(0, position.scroll));
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}
