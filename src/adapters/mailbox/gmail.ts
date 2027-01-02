import { z } from 'zod';
import { htmlToText } from '@/adapters/email/resend-inbound';
import { bareAddress, provenSender } from '@/domain/mailboxes/mailboxes';
import { type ArrivedEmail, type Mailbox, type MailboxKey, NotAllowed } from '@/ports/mailbox';
import { askTokens, readJson } from './http';

/**
 * Gmail and Google Workspace. Google lets Gaff read an inbox only once it has approved it, so
 * without its own credentials Gmail goes to the forwarding rule instead. Google can be asked for
 * the portals' email alone, so Gaff never learns that anything else arrived.
 */
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';
const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const PAGE = 100;
const PAGES = 10;

const tokensSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().positive(),
  scope: z.string().optional(),
});

interface Part {
  mimeType?: string;
  headers?: Array<{ name: string; value: string }>;
  body?: { data?: string };
  parts?: Part[];
}
const partSchema: z.ZodType<Part> = z.lazy(() =>
  z.object({
    mimeType: z.string().optional(),
    headers: z.array(z.object({ name: z.string(), value: z.string() })).optional(),
    body: z.object({ data: z.string().optional() }).optional(),
    parts: z.array(partSchema).optional(),
  }),
);

function bodyOf(part: Part, type: string): string | null {
  if (part.mimeType === type && part.body?.data) {
    return Buffer.from(part.body.data, 'base64url').toString('utf8');
  }
  for (const inner of part.parts ?? []) {
    const found = bodyOf(inner, type);
    if (found) return found;
  }
  return null;
}

export function gmailMailbox(config: { clientId: string; clientSecret: string }): Mailbox {
  const tokens = async (form: Record<string, string>, refresh?: string) => {
    const said = tokensSchema.parse(
      await askTokens('https://oauth2.googleapis.com/token', {
        client_id: config.clientId,
        client_secret: config.clientSecret,
        ...form,
      }),
    );
    const next = said.refresh_token ?? refresh;
    if (!next) throw new NotAllowed('Google gave no lasting key');
    const key: MailboxKey = {
      access: said.access_token,
      until: Date.now() + said.expires_in * 1000,
      refresh: next,
    };
    return { key, scope: said.scope };
  };

  return {
    signInUrl({ state, redirectUri }) {
      return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
        client_id: config.clientId,
        response_type: 'code',
        redirect_uri: redirectUri,
        scope: SCOPE,
        access_type: 'offline',
        // Google gives a lasting key only the first time, unless it is asked to ask again.
        prompt: 'consent',
        state,
      })}`;
    },

    approvalUrl: null,

    problemOf(query) {
      const why = query.get('error');
      if (why === 'admin_policy_enforced') return 'needs_it';
      return why === 'access_denied' ? 'cancelled' : 'failed';
    },

    async finishSignIn({ code, redirectUri }) {
      const { key, scope } = await tokens({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
      });
      // Google shows a box to tick: without it, they're signed in and Gaff can read nothing.
      if (!scope?.split(' ').includes(SCOPE)) throw new NotAllowed('The box wasn’t ticked');
      const profile = z
        .object({ emailAddress: z.string() })
        .parse(await readJson(`${GMAIL}/profile`, key.access));
      const account = bareAddress(profile.emailAddress);
      if (!account) throw new Error('Gmail gave no address for the account');
      return { key, account, mayShare: false };
    },

    async fresh(key) {
      if (key.until - Date.now() > 5 * 60_000) return key;
      return (
        await tokens({ grant_type: 'refresh_token', refresh_token: key.refresh }, key.refresh)
      ).key;
    },

    async arrivedSince(key, { since, senders }) {
      const query = `after:${Math.floor(since.getTime() / 1000)} {${senders
        .map((sender) => `from:${sender}`)
        .join(' ')}}`;
      const refs: string[] = [];
      let next: string | undefined;
      for (let page = 0; page < PAGES; page += 1) {
        const list = z
          .object({
            messages: z.array(z.object({ id: z.string() })).optional(),
            nextPageToken: z.string().optional(),
          })
          .parse(
            await readJson(
              `${GMAIL}/messages?${new URLSearchParams({
                q: query,
                maxResults: String(PAGE),
                ...(next ? { pageToken: next } : {}),
              })}`,
              key.access,
            ),
          );
        refs.push(...(list.messages ?? []).map((message) => message.id));
        next = list.nextPageToken;
        if (!next) break;
      }
      // Google lists the newest first.
      const emails: ArrivedEmail[] = refs
        .reverse()
        .map((ref) => ({ ref, from: null, messageId: null }));
      return { emails, all: true };
    },

    async open(key, { ref }) {
      const said = await readJson(
        `${GMAIL}/messages/${encodeURIComponent(ref)}?format=full`,
        key.access,
      );
      if (said === null) return null;
      const email = z.object({ internalDate: z.string(), payload: partSchema }).parse(said);
      const headers = email.payload.headers ?? [];
      const header = (name: string) =>
        headers.find((each) => each.name.toLowerCase() === name)?.value ?? '';
      const from = header('from');
      const html = bodyOf(email.payload, 'text/html');
      return {
        messageId: header('message-id') || ref,
        from,
        senderProven: provenSender(
          headers.map(({ name, value }) => [name, value]),
          from,
        ),
        replyTo: header('reply-to') || null,
        subject: header('subject'),
        text: bodyOf(email.payload, 'text/plain') ?? (html ? htmlToText(html) : ''),
        receivedAt: new Date(Number(email.internalDate)),
      };
    },

    async end(key) {
      await fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: key.refresh }),
        signal: AbortSignal.timeout(15_000),
      });
    },
  };
}
