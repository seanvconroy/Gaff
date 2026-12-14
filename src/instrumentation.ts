/**
 * Runs once as a server starts, before it answers anything (Next.js's own hook).
 *
 * Q69: it notes when the server was ready, for the one line each server logs about its first
 * answer (src/server/ops/cold.ts).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { coldMark } = await import('@/server/ops/cold');
  coldMark('ready');
}
