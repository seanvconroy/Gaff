import { countySize } from '@/server/places/places';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { places } from '@/db/schema';
import { normaliseEircode } from '@/domain/places/eircode';
import { placeQueryWords } from '@/domain/places/normalise';
import { streetOf } from '@/domain/places/street';
import { type AddressSuggestion, SHORTEST_ADDRESS_QUERY } from '@/ports/address-search';

/** Search the public street index only. Never send the house number to the database. */
export async function streetSuggestions(query: string): Promise<AddressSuggestion[]> {
  const typed = query.trim();
  if (normaliseEircode(typed)) return [];
  const street = streetOf(typed);
  const prefix = typed.slice(0, typed.length - street.length).trim();
  const words = placeQueryWords(street);
  if (!words.some(([word]) => word && word.length >= SHORTEST_ADDRESS_QUERY)) return [];

  // Use the prefix index for the first word and match later words against the street
  // and its locality, so "Oaklands Dr Rathgar" disambiguates two Dublin streets.
  const matches = words.map(
    (forms, i) =>
      sql`(${sql.join(
        forms.map((form) =>
          i === 0
            ? sql`${places.searchText} like ${form + '%'}`
            : sql`${places.searchText} like ${'% ' + form + '%'}`,
        ),
        sql` or `,
      )})`,
  );
  const rows = await db()
    .select({ id: places.slug, name: places.name, area: places.context, county: places.county })
    .from(places)
    .where(and(eq(places.kind, 'street'), ...matches))
    .orderBy(sql`${countySize} desc`, places.name, places.slug)
    .limit(8);
  return rows.map(({ id, name, area, county }) => {
    const addressLine1 = [prefix, name].filter(Boolean).join(' ');
    const locality = area || 'County ' + county;
    return {
      id,
      label: addressLine1 + ', ' + locality,
      address: { addressLine1, area: locality === 'County ' + county ? '' : locality, county },
    };
  });
}
