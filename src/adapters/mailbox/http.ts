import { MailboxClosed } from '@/ports/mailbox';

const TIMEOUT_MS = 15_000;

/** Errors here carry a status and a code, and never an address or an email's words. */
export async function askTokens(
  url: string,
  form: Record<string, string>,
): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const said = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (response.ok) return said;
  const code = typeof said.error === 'string' ? said.error.slice(0, 60) : 'no code';
  if (['invalid_grant', 'interaction_required', 'consent_required'].includes(code)) {
    throw new MailboxClosed(code);
  }
  throw new Error(`Mailbox sign-in answered ${response.status} (${code})`);
}

/** Reads one thing. Null when it isn't there. */
export async function readJson(
  url: string,
  access: string,
  headers: Record<string, string> = {},
): Promise<unknown> {
  const response = await fetch(url, {
    headers: { authorization: `Bearer ${access}`, ...headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.ok) return response.json();
  if (response.status === 404) return null;
  // Slowing Gaff down is not shutting it out: Google says 403 for both.
  const slower =
    response.status === 403 && /rateLimitExceeded/i.test(await response.text().catch(() => ''));
  if ((response.status === 401 || response.status === 403) && !slower) {
    throw new MailboxClosed(String(response.status));
  }
  throw new Error(`Mailbox answered ${response.status}`);
}
