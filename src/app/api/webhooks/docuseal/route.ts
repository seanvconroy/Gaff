import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { env } from '@/lib/env';
import { settleByRef } from '@/server/leases/sign';

export const dynamic = 'force-dynamic';

const eventSchema = z.object({
  data: z.object({
    submission_id: z.number().int().optional(),
    submission: z.object({ id: z.number().int() }).optional(),
    id: z.number().int().optional(),
  }),
});

const isSame = (given: string, kept: string) =>
  given.length === kept.length && timingSafeEqual(Buffer.from(given), Buffer.from(kept));

/**
 * DocuSeal says something happened to a lease. The address holds a secret of Gaff's own, and even
 * then nothing in the payload is believed but which lease it's about: who has signed is read from
 * DocuSeal itself (src/server/leases/sign.ts).
 */
export async function POST(request: Request): Promise<Response> {
  const { SIGNING_PROVIDER, DOCUSEAL_WEBHOOK_SECRET } = env();
  if (SIGNING_PROVIDER !== 'docuseal' || !DOCUSEAL_WEBHOOK_SECRET) {
    return new Response('Not configured', { status: 404 });
  }
  const key = new URL(request.url).searchParams.get('key') ?? '';
  if (!isSame(key, DOCUSEAL_WEBHOOK_SECRET)) return new Response('Not allowed', { status: 401 });
  const event = eventSchema.safeParse(await request.json().catch(() => null));
  if (!event.success) return new Response('Not understood', { status: 400 });
  const { submission_id, submission, id } = event.data.data;
  const ref = submission_id ?? submission?.id ?? id;
  if (ref !== undefined) await settleByRef(String(ref));
  return Response.json({ ok: true });
}
