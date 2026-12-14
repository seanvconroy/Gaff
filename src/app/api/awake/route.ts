export const dynamic = 'force-dynamic';

/**
 * Q68 (ADR-0036): the smallest route there is, beside the ones the map and the search bar call.
 * The minute tick asks for it so that their server stays awake (src/server/ops/awake.ts). It
 * reads nothing and says nothing.
 */
export function GET(): Response {
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
