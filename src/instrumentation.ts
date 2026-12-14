/**
 * Runs once as a server starts, before it answers anything (Next.js's own hook).
 *
 * Q68: a new server's first answer is its slowest: it has to load the page's code, connect to
 * the database and read the place index before it can say anything. So the last two are begun
 * here, the moment the server starts, and go on while the first page's code loads: by the time
 * the page asks, the connection is open and the areas are in memory, or nearly. Nothing waits
 * for it, and if it fails the first request simply does the work itself and says what went wrong.
 *
 * It also notes when the server was ready, for the one line each server logs about its first
 * answer (src/server/ops/cold.ts).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { coldMark } = await import('@/server/ops/cold');
  coldMark('ready');
  // On Vercel, where servers come and go. Not while the app is being built: there is nobody to
  // answer. And not on a developer's machine or in the journeys, where one server stays up and
  // its database may be made again after it has started.
  if (process.env.VERCEL !== '1' || process.env.NEXT_PHASE === 'phase-production-build') return;
  void warm();
}

async function warm(): Promise<void> {
  try {
    const { loadGazetteer } = await import('@/server/places/places');
    await loadGazetteer();
  } catch {
    // The first request will try again, and report what is wrong.
  }
}
