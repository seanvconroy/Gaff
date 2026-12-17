import { z } from 'zod';
import { capture } from '@/adapters/address/capture';
import {
  geoDirectory,
  searchGeoDirectory,
  GeoDirectoryUnavailable,
  InvalidSelection,
} from '@/adapters/address/geodirectory';
import { sampleAddressSearch } from '@/adapters/address/sample';
import { env } from '@/lib/env';
import { currentUser } from '@/server/auth/member';

export async function POST(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json'))
    return new Response(null, { status: 415 });
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  const input = z
    .object({
      query: z.string().trim().min(3).max(180),
      link: z.string().max(4096).optional(),
      token: z.string().max(1024).optional(),
    })
    .safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  const config = env();
  const send = (data: unknown) =>
    Response.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
  try {
    if (config.GEODIRECTORY_AUTOCOMPLETE_TOKEN && config.GAFF_ENV !== 'production') {
      // Preview never issues a lookup link or accepts a request for billable details.
      if (input.data.link) return new Response(null, { status: 400 });
      const sample = (await sampleAddressSearch.suggest('12 Ranelagh Road'))[0];
      const preview = {
        preview: true,
        sample: sample && { title: sample.label, address: sample.address },
      };
      try {
        const results = await searchGeoDirectory(
          config.GEODIRECTORY_AUTOCOMPLETE_TOKEN,
          input.data.query,
        );
        return send({ ...preview, choices: results.map(({ title }) => ({ title })) });
      } catch {
        return send({ ...preview, unavailable: true, choices: [] });
      }
    }
    if (config.GEODIRECTORY_API_TOKEN)
      return send(
        await geoDirectory(
          { token: config.GEODIRECTORY_API_TOKEN, signingKey: config.AUTH_SECRET, userId: user.id },
          input.data,
        ),
      );
    if (config.AUTOADDRESS_API_KEY)
      return send(await capture(config.AUTOADDRESS_API_KEY, input.data));
    if (
      ['development', 'test', 'staging'].includes(config.GAFF_ENV) &&
      config.ADDRESS_SEARCH === 'sample'
    ) {
      return send({
        choices: (await sampleAddressSearch.suggest(input.data.query)).map(
          ({ label, address }) => ({ title: label, address }),
        ),
      });
    }
  } catch (error) {
    if (error instanceof InvalidSelection) return new Response(null, { status: 400 });
    if (error instanceof GeoDirectoryUnavailable) return new Response(null, { status: 503 });
    return new Response(null, { status: 502 });
  }
  return new Response(null, { status: 503 });
}
