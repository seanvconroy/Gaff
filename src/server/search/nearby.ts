import { headers } from 'next/headers';
import { coarse, nearbyBox, pointFrom } from '@/domain/map/nearby';
import type { BBox } from '@/domain/places/geo';
import { env } from '@/lib/env';
import { nearestHomeMetres } from './query';

/**
 * UX-SR-28 (Q68): the box Search opens on for this request when the renter hasn't said where,
 * or null for all of Ireland (`nearbyBox`).
 *
 * Where the renter is comes from the host: Vercel works out a town or city from the connection
 * the request arrived on and sends it as two headers (`x-vercel-ip-latitude` and
 * `-longitude`). No other service is asked, the browser is never asked for its location, and
 * the place is rounded to about a kilometre before anything is done with it. It is used for
 * this one answer and let go: never stored, logged, written to an event or put in an address
 * (rule 8). Locally and in tests there are no such headers, so Search opens on all of Ireland
 * unless a test sends them.
 */
export async function nearbyForRequest(): Promise<BBox | null> {
  if (env().SEARCH_NEARBY === 'off') return null;
  const list = await headers();
  const at = pointFrom(list.get('x-vercel-ip-latitude'), list.get('x-vercel-ip-longitude'));
  if (!at) return null;
  const rough = coarse(at);
  // Outside Ireland there is nothing to measure: `nearbyBox` says so without a query.
  if (!nearbyBox(rough, 0)) return null;
  return nearbyBox(rough, await nearestHomeMetres(rough));
}
