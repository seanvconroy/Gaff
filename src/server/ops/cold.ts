/**
 * Q68: what a server's first answer spends its time on. A new server (after a deployment, or
 * when the host starts another) has to start, load the page's code and connect to the database
 * before it can answer, and the person who asked waits for all of it. Each server says once, in
 * one line of its log, how long each part took: milliseconds since the process began, by a
 * fixed name. Nothing about the request or the person is in it (rule 8).
 */

interface ColdStart {
  /** When the process began, in epoch milliseconds. */
  began: number;
  marks: Record<string, number>;
  said: boolean;
}

const store = globalThis as unknown as { gaffColdStart?: ColdStart };

function state(): ColdStart {
  store.gaffColdStart ??= {
    began: Date.now() - Math.round(process.uptime() * 1000),
    marks: {},
    said: false,
  };
  return store.gaffColdStart;
}

/** The fixed names of what is timed. */
export type ColdMark =
  /** The server's own start is done (src/instrumentation.ts). */
  | 'ready'
  /** The search page's code is loaded. */
  | 'page_code'
  /** The search page began to answer its first request. */
  | 'page'
  /** The database was first asked for a connection, and first gave one. */
  | 'db_asked'
  | 'db_connected'
  /** Who is asking is known; the search's place is; the homes are found. */
  | 'person'
  | 'search'
  | 'homes';

/** Notes the first time something happened on this server. Later times are not kept. */
export function coldMark(name: ColdMark): void {
  const cold = state();
  if (cold.said || name in cold.marks) return;
  cold.marks[name] = Date.now() - cold.began;
}

/** Says the first answer's times, once for each server. */
export function coldSay(): void {
  const cold = state();
  if (cold.said) return;
  cold.said = true;
  console.log(JSON.stringify({ at: 'first_answer', ms: cold.marks }));
}
