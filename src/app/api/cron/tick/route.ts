import { after } from 'next/server';
import { isCronRequest } from '@/app/api/cron/auth';
import { runDueJobs } from '@/jobs/run-due';
import { env } from '@/lib/env';
import { keepAwake } from '@/server/ops/awake';

export const dynamic = 'force-dynamic';
// The runner takes no new job after 45 seconds and lets running ones finish, well inside this.
export const maxDuration = 300;

/**
 * ADR-0014: Supabase Cron calls this every minute (scripts/db/supabase-tick.sql) with
 * CRON_SECRET as a bearer token. It runs the jobs that are due: reminders, deadlines, sends and
 * retries. Counts only in the response: never personal data.
 *
 * Q68: on Vercel it then asks the public pages' servers for a page, so they are awake for the
 * next visitor (src/server/ops/awake.ts). After the answer, so the tick is never held up by it.
 */
export async function GET(request: Request): Promise<Response> {
  const allowed = isCronRequest(request);
  if (allowed !== true) return allowed;
  const config = env();
  if (process.env.VERCEL === '1' && config.KEEP_AWAKE === 'on') {
    after(() => keepAwake(config.APP_URL));
  }
  return Response.json(await runDueJobs({ budgetMs: 45_000 }));
}
