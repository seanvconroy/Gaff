import { z } from 'zod';
import { sealStandInCredential, standInPerson } from '@/adapters/sign-in/stand-in';
import { signInProviderSchema } from '@/domain/auth/methods';
import { env } from '@/lib/env';
import { signInProviderModes } from '@/server/auth/auth';

export const dynamic = 'force-dynamic';

const answerSchema = z.object({
  email: z.email().max(254),
  nonce: z.string().min(1).max(128),
  notHosted: z.boolean().optional(),
});

/**
 * Development stand-in for Google's own prompt on the sign-in screen (UX-SI-18): the tester has
 * said who pressed "Continue as …". It answers the way Google's prompt would, with a credential
 * for that try at signing in: here a sealed note of the made-up person, which only Gaff's
 * stand-in reader accepts. It signs nobody in itself. Google only: Apple has no such prompt.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
): Promise<Response> {
  const provider = signInProviderSchema.safeParse((await params).provider);
  if (!env().DEV_TOOLS || !provider.success) return new Response(null, { status: 404 });
  if (signInProviderModes()[provider.data] !== 'stand_in') {
    return new Response(null, { status: 404 });
  }
  if (provider.data !== 'google') return new Response(null, { status: 404 });
  const answer = answerSchema.safeParse(await request.json().catch(() => null));
  if (!answer.success) return Response.json({ problem: 'email' }, { status: 400 });
  const person = standInPerson('google', {
    name: 'Ann Power',
    email: answer.data.email,
    notHosted: answer.data.notHosted === true,
  });
  return Response.json({ credential: sealStandInCredential(person, answer.data.nonce) });
}
