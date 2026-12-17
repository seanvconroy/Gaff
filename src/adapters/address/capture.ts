import { z } from 'zod';
import { counties } from '@/domain/lettings/new-letting';
import { postal } from '@/domain/lettings/private-listing';

const base = 'https://api.autoaddress.com/3.0/';
const value = z.object({ value: z.string() });
const options = z.object({
  options: z.array(z.object({ link: z.object({ title: z.string(), href: z.string() }) })),
});
const result = z.object({
  address: z.object({
    lines: z.array(value),
    region: value,
    city: value,
    postcode: value,
    country: z.object({ iso: z.literal('IE') }),
  }),
});

// Only follow signed continuation links to the two documented Capture endpoints.
export function continuation(link: string) {
  const url = new URL(link, base);
  if (
    url.origin !== new URL(base).origin ||
    url.username ||
    url.password ||
    !/^\/3\.0\/(lookup|drilldown)$/i.test(url.pathname) ||
    !url.searchParams.has('sig')
  )
    throw Error('Invalid continuation');
  return url;
}
export function decodeCapture(data: unknown) {
  const found = result.safeParse(data);
  if (!found.success)
    return {
      choices: options
        .parse(data)
        .options.map((o) => ({ title: o.link.title, link: continuation(o.link.href).href })),
    };
  const a = found.data.address;
  const lines = a.lines.map((l) => l.value.trim()).filter(Boolean);
  const region = a.region.value.trim().replace(/^(co\.?|county)\s+/i, '');
  const county = counties.find(
    (c) =>
      region.toLowerCase() === c.toLowerCase() || (c === 'Dublin' && /^Dublin [0-9]/i.test(region)),
  );
  return {
    address: postal.parse({
      addressLine1: lines[0],
      addressLine2: lines.slice(1).join(', ') || undefined,
      area: a.city.value.trim() || region,
      county,
      eircode: a.postcode.value.trim() || undefined,
    }),
  };
}
export async function capture(
  key: string,
  input: { query: string; token?: string; link?: string },
) {
  async function get(url: URL, auth?: string) {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Gaff Irish rental listings',
        ...(auth ? { Authorization: auth } : {}),
      },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw Error('Address provider unavailable');
    return res.json();
  }
  if (input.link) return decodeCapture(await get(continuation(input.link)));
  const token =
    input.token ||
    z
      .object({ token: z.string() })
      .parse(
        await get(
          new URL('createtoken', base),
          'Basic ' + Buffer.from(key + ':').toString('base64'),
        ),
      ).token;
  const url = new URL('autocomplete', base);
  url.searchParams.set('country', 'IE');
  url.searchParams.set('address', input.query);
  const data = await get(url, 'Bearer ' + token);
  return { token, ...decodeCapture(data) };
}
