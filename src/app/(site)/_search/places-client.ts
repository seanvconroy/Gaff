import { searchCopy } from '@/copy/search';
import type { WhereGroupKind, WhereOption, WhereSuggestions } from '@/server/search/where';
import type { PlaceIcon, PlaceOption, PlaceSuggestions } from '@/ui/PlaceSearch';
import { recentPlaces } from './recent';

/**
 * Place suggestions in the browser, for the search bar and for "Where" in Filters. They come
 * from Gaff's own place index (/api/places, ADR-0018) and nowhere else: no map or address
 * provider sees what is typed (UX-SR-5, rule 10). Recent searches stay in this browser tab
 * (./recent.ts).
 */

const groupLabels: Record<WhereGroupKind, string> = {
  places: searchCopy.where.groups.places,
  streets: searchCopy.where.groups.streets,
  landmarks: searchCopy.where.groups.landmarks,
  near: searchCopy.where.groups.near,
  popular: searchCopy.where.groups.popular,
};

function iconOf(option: WhereOption): PlaceIcon {
  if (option.kind === 'street') return 'street';
  if (option.kind === 'routing_key') return 'routing_key';
  if (option.kind === 'landmark') return option.landmarkKind ?? 'landmark';
  return 'place';
}

const optionsOf = (found: WhereSuggestions) =>
  found.groups.map((group) => ({
    label: groupLabels[group.kind],
    options: group.items.map((item): PlaceOption => ({
      id: item.slug,
      name: item.name,
      label: item.label,
      description: item.description,
      icon: iconOf(item),
      kind: item.kind,
    })),
  }));

/** Q85: "Near you": the renter's own county, where it is known and has homes. Never in the way. */
async function nearYou(): Promise<WhereSuggestions> {
  try {
    const response = await fetch('/api/places/near');
    if (response.ok) return (await response.json()) as WhereSuggestions;
  } catch {
    // Without it the list is recent searches and the popular places.
  }
  return { groups: [], didYouMean: false };
}

/**
 * Suggestions from Gaff's own place index. Before typing (Q85): recent searches, then the
 * renter's own county, then the popular places, each place once.
 */
export async function findPlaces(query: string, from?: 'bar'): Promise<PlaceSuggestions> {
  const asked = fetch(
    `/api/places?q=${encodeURIComponent(query)}${from === 'bar' && query ? '&bar=1' : ''}`,
  );
  const [response, near] = await Promise.all([asked, query ? null : nearYou()]);
  if (!response.ok) throw new Error(`Place search: ${response.status}`);
  const found = (await response.json()) as WhereSuggestions;
  if (query) return { groups: optionsOf(found), didYouMean: found.didYouMean };
  const recent = recentPlaces();
  const seen = new Set<string>();
  return {
    groups: [
      ...(recent.length ? [{ label: searchCopy.where.groups.recent, options: recent }] : []),
      ...(near ? optionsOf(near) : []),
      ...optionsOf(found),
    ]
      .map((group) => ({
        ...group,
        options: group.options.filter((o) => !seen.has(o.id) && seen.add(o.id)),
      }))
      .filter((group) => group.options.length > 0),
    didYouMean: false,
  };
}
