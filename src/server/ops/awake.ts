/**
 * Q68 (ADR-0036): keeping the public pages' servers awake. On Vercel a server that nobody has
 * asked anything of for a few minutes is taken away, and the next visitor waits about a second
 * longer while a new one starts: time that is Vercel's, which no code of Gaff's can shorten. The
 * minute tick is its own server and keeps only itself awake. So after each tick Gaff asks its
 * own first screen, and one small route beside the others the map and the search bar call, for
 * a page: the servers people arrive on stay up, with their code loaded and the places in memory.
 *
 * The requests say what they are, are answered as any robot's are (the list alone, no map, and
 * nothing counted), and carry nothing about anyone. A failure is nothing: the next tick asks
 * again. `KEEP_AWAKE=off` stops it.
 */

/** What is asked for: the pages' server by its first screen, and the routes' by the smallest. */
export const awakePaths = ['/', '/api/awake'] as const;

export const AWAKE_USER_AGENT = 'Gaff-keep-awake (monitor)';
const PATIENCE_MS = 10_000;

export async function keepAwake(
  appUrl: string,
  ask: typeof fetch = fetch,
): Promise<Array<{ path: string; status: number | null }>> {
  return Promise.all(
    awakePaths.map(async (path) => {
      try {
        const answer = await ask(new URL(path, appUrl), {
          headers: { 'user-agent': AWAKE_USER_AGENT },
          cache: 'no-store',
          redirect: 'manual',
          signal: AbortSignal.timeout(PATIENCE_MS),
        });
        // The page is drawn as it is sent: read it to its end, so the whole path has run.
        await answer.arrayBuffer();
        return { path, status: answer.status };
      } catch {
        return { path, status: null };
      }
    }),
  );
}
