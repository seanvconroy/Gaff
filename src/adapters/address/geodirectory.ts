import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { counties, normaliseEircode } from '@/domain/lettings/new-letting';
import { addressCase, formattedAddress, suggestedAddress } from '@/domain/lettings/irish-address';
import { postal } from '@/domain/lettings/private-listing';

const base = 'https://www.geoaddress-checked.ie/api/v3/';
const id = z.union([z.string().regex(/^\d{1,32}$/), z.number().int().positive().transform(String)]);
const text = z.string().trim().nullish();
const suggestion = z.object({
  identification: id,
  addr_1: text,
  addr_2: text,
  addr_3: text,
  addr_4: text,
  addr_5: text,
  addr_6: text,
  addr_7: text,
  addr_8: text,
  addr_9: text,
  addr_10: text,
  eircode: text,
});
const detail = suggestion.extend({
  county: z.string().trim().min(1),
  locality: text,
  post_town: text,
});
const suggestions = z.object({ results: z.array(suggestion) });
const details = z.object({ results: z.array(detail).length(1) });

function lines(a: z.infer<typeof suggestion>) {
  const parts = [
    a.addr_1,
    a.addr_2,
    a.addr_3,
    a.addr_4,
    a.addr_5,
    a.addr_6,
    a.addr_7,
    a.addr_8,
    a.addr_9,
    a.addr_10,
  ].filter((line): line is string => !!line);
  if (parts[0] && /^\d+[a-z]?$/i.test(parts[0]) && parts[1]) {
    parts.splice(0, 2, parts[0] + ' ' + parts[1]);
  }
  return parts;
}

function decodeAddress(a: z.infer<typeof detail>) {
  const region = a.county.replace(/^(co\.?|county)\s+/i, '').toLowerCase();
  const county = counties.find((c) => c.toLowerCase() === region);
  const area = a.locality || a.post_town;
  const eircode = normaliseEircode(a.eircode ?? '');
  if (!eircode || !area || !county) throw Error('Incomplete address');
  const parts = lines(a).filter((line) => {
    const name = line.replace(/^(co\.?|county)\s+/i, '').toLowerCase();
    return name !== region && name !== area?.toLowerCase() && normaliseEircode(line) !== eircode;
  });
  return postal.parse(
    formattedAddress({
      addressLine1: parts[0] ?? '',
      addressLine2: parts.slice(1).join(', ') || undefined,
      area,
      county,
      eircode,
    }),
  );
}

export class GeoDirectoryUnavailable extends Error {}
export class InvalidSelection extends Error {}

async function post(
  token: string,
  endpoint: 'search-address' | 'search-identification',
  body: Record<string, string>,
) {
  const response = await fetch(base + endpoint, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  });
  // 401 includes exhausted credits (401007). Never forward provider errors or treat them as no matches.
  if (!response.ok) throw new GeoDirectoryUnavailable();
  return response.json();
}

export async function searchGeoDirectory(token: string, query: string) {
  const { results } = suggestions.parse(
    await post(token, 'search-address', { q: normaliseEircode(query) ?? query }),
  );
  return results
    .map((a) => ({
      prefill: suggestedAddress(lines(a), a.eircode),
      title: [...lines(a).map(addressCase), normaliseEircode(a.eircode ?? '')]
        .filter(Boolean)
        .join(', '),
      identification: a.identification,
    }))
    .filter((a) => a.title);
}

export async function geoDirectory(
  config: { token: string; signingKey: string; userId: string },
  { query, link }: { query: string; link?: string },
) {
  // Bind billable selections to a recent suggestion for this user and query.
  function sign(identification: string, expires: string) {
    return createHmac('sha256', config.signingKey)
      .update(JSON.stringify(['geo-v3', config.userId, query, identification, expires]))
      .digest('base64url');
  }
  if (!link) {
    const results = await searchGeoDirectory(config.token, query);
    const expires = String(Date.now() + 10 * 60_000);
    return {
      choices: results.map((a) => ({
        title: a.title,
        link: [a.identification, expires, sign(a.identification, expires)].join('.'),
      })),
    };
  }
  const match = /^(\d{1,32})\.(\d{13})\.([\w-]{43})$/.exec(link);
  if (!match) throw new InvalidSelection();
  const [, identification = '', expires = '', signature = ''] = match;
  if (
    Number(expires) <= Date.now() ||
    !timingSafeEqual(Buffer.from(signature), Buffer.from(sign(identification, expires)))
  )
    throw new InvalidSelection();
  const { results } = details.parse(
    await post(config.token, 'search-identification', { identification }),
  );
  const address = results[0];
  if (!address || address.identification !== identification) throw Error('Address mismatch');
  return { address: decodeAddress(address) };
}
