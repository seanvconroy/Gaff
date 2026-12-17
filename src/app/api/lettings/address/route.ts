import { addressSearch } from '@/adapters/address';
import { currentUser } from '@/server/auth/member';

// Keep private searches out of URLs and the sequential Server Action queue.
export async function POST(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json'))
    return new Response(null, { status: 415 });
  if (!(await currentUser())) return new Response(null, { status: 401 });
  const query: unknown = await request.json().catch(() => null);
  if (typeof query !== 'string' || query.length > 120) return new Response(null, { status: 400 });
  return Response.json(await addressSearch().suggest(query), {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
