import { z } from 'zod';
import { capture } from '@/adapters/address/capture';
import { sampleAddressSearch } from '@/adapters/address/sample';
import { env } from '@/lib/env';
import { currentUser } from '@/server/auth/member';

export async function POST(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json'))
    return new Response(null, { status: 415 });
  if (!(await currentUser())) return new Response(null, { status: 401 });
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
  } catch {
    return new Response(null, { status: 502 });
  }
  return new Response(null, { status: 503 });
}
