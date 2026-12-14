import type { ReactNode } from 'react';

export const dynamic = 'force-dynamic';

/**
 * Search's pages: the first screen (`/`) and every place's page (`/to-rent/…`). They are the one
 * view, `SearchView`, which draws the shell itself: Search's bar and its filters are part of the
 * header (UX-SR-1, Q69), and only the page knows the search.
 */
export default function SearchLayout({ children }: { children: ReactNode }) {
  return children;
}
