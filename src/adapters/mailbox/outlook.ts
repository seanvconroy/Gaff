import { z } from 'zod';
import { htmlToText } from '@/adapters/email/resend-inbound';
import { bareAddress, PERSONAL_MICROSOFT_TENANT, provenSender } from '@/domain/mailboxes/mailboxes';
import { type ArrivedEmail, type Mailbox, MailboxClosed, type MailboxKey } from '@/ports/mailbox';
import { askTokens, readJson } from './http';

/**
 * Outlook and Microsoft 365, by Microsoft Graph. Gaff asks only to read mail (`Mail.Read`), and
 * to read an inbox someone shares (`Mail.Read.Shared`) only when they name one.
 *
 * It looks for new email rather than waiting to be told: Microsoft's own notices take up to three
 * minutes, don't exist for a shared inbox, and have to be renewed every week.
 */
const SIGN_IN = 'https://login.microsoftonline.com';
const GRAPH = 'https://graph.microsoft.com/v1.0';
const PAGE = 100;
const PAGES = 10;

const scopesFor = (shared: boolean) =>
  [
    'openid',
    'offline_access',
    'User.Read',
    'Mail.Read',
    ...(shared ? ['Mail.Read.Shared'] : []),
  ].join(' ');

const tokensSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().positive(),
  id_token: z.string().optional(),
});

const addressSchema = z
  .object({ emailAddress: z.object({ name: z.string().nullish(), address: z.string().nullish() }) })
  .nullish();

const listSchema = z.object({
  value: z.array(
    z.object({
      id: z.string(),
      receivedDateTime: z.string(),
      from: addressSchema,
      internetMessageId: z.string().nullish(),
    }),
  ),
  '@odata.nextLink': z.string().optional(),
});

const emailSchema = z.object({
  internetMessageId: z.string().nullish(),
  receivedDateTime: z.string(),
  subject: z.string().nullish(),
  from: addressSchema,
  replyTo: z.array(addressSchema).nullish(),
  body: z.object({ contentType: z.string(), content: z.string() }),
  internetMessageHeaders: z.array(z.object({ name: z.string(), value: z.string() })).nullish(),
});

/** "Daft.ie <noreply@daft.ie>", with nothing in the name that could be taken for an address. */
function written(from: z.infer<typeof addressSchema>): string {
  const address = from?.emailAddress.address?.trim();
  if (!address) return '';
  const name = (from?.emailAddress.name ?? '').replace(/[<>"@]/g, ' ').trim();
  return name ? `${name} <${address}>` : address;
}

const inboxPath = (shared: string | null) =>
  shared ? `/users/${encodeURIComponent(shared)}` : '/me';

/** Which organisation signed in, from the ID token Microsoft itself handed over. */
function tenantOf(idToken: string | undefined): string | null {
  try {
    const claims: unknown = JSON.parse(
      Buffer.from(idToken!.split('.')[1]!, 'base64url').toString('utf8'),
    );
    return z.object({ tid: z.string() }).parse(claims).tid;
  } catch {
    return null;
  }
}

export function outlookMailbox(config: { clientId: string; clientSecret: string }): Mailbox {
  const tokens = async (form: Record<string, string>) => {
    const said = tokensSchema.parse(
      await askTokens(`${SIGN_IN}/common/oauth2/v2.0/token`, {
        client_id: config.clientId,
        client_secret: config.clientSecret,
        ...form,
      }),
    );
    const key: MailboxKey = {
      access: said.access_token,
      until: Date.now() + said.expires_in * 1000,
      refresh: said.refresh_token,
    };
    return { key, idToken: said.id_token };
  };

  return {
    signInUrl({ state, redirectUri, shared }) {
      return `${SIGN_IN}/common/oauth2/v2.0/authorize?${new URLSearchParams({
        client_id: config.clientId,
        response_type: 'code',
        response_mode: 'query',
        redirect_uri: redirectUri,
        scope: scopesFor(shared),
        state,
      })}`;
    },

    approvalUrl({ state, redirectUri }) {
      const scope = ['User.Read', 'Mail.Read', 'Mail.Read.Shared']
        .map((each) => `https://graph.microsoft.com/${each}`)
        .join(' ');
      return `${SIGN_IN}/organizations/v2.0/adminconsent?${new URLSearchParams({
        client_id: config.clientId,
        scope,
        redirect_uri: redirectUri,
        state,
      })}`;
    },

    problemOf(query) {
      const why = `${query.get('error')} ${query.get('error_description')}`;
      // 65004 is someone pressing Cancel; these are an organisation that keeps the yes to itself.
      if (/AADSTS(?:90094|90095|65001|900941)|consent_required/.test(why)) return 'needs_it';
      return /access_denied|AADSTS65004/.test(why) ? 'cancelled' : 'failed';
    },

    async finishSignIn({ code, redirectUri }) {
      const { key, idToken } = await tokens({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
      });
      const me = z
        .object({ mail: z.string().nullish(), userPrincipalName: z.string().nullish() })
        .parse(await readJson(`${GRAPH}/me?$select=mail,userPrincipalName`, key.access));
      const account = bareAddress(me.mail ?? '') ?? bareAddress(me.userPrincipalName ?? '');
      if (!account) throw new Error('Outlook gave no address for the account');
      const tenant = tenantOf(idToken);
      return { key, account, mayShare: tenant !== null && tenant !== PERSONAL_MICROSOFT_TENANT };
    },

    async fresh(key) {
      if (key.until - Date.now() > 5 * 60_000) return key;
      return (await tokens({ grant_type: 'refresh_token', refresh_token: key.refresh })).key;
    },

    async arrivedSince(key, { shared, since }) {
      const emails: ArrivedEmail[] = [];
      let to = since;
      let next: string | undefined = `${GRAPH}${inboxPath(shared)}/messages?${new URLSearchParams({
        $select: 'id,from,receivedDateTime,internetMessageId',
        $filter: `receivedDateTime ge ${since.toISOString()}`,
        $orderby: 'receivedDateTime asc',
        $top: String(PAGE),
      })}`;
      for (let page = 0; next && page < PAGES; page += 1) {
        const said = await readJson(next, key.access);
        // An inbox they share that isn't there, or isn't shared with them any more.
        if (said === null) throw new MailboxClosed('404');
        const list = listSchema.parse(said);
        for (const email of list.value) {
          emails.push({
            ref: email.id,
            from: written(email.from),
            messageId: email.internetMessageId ?? null,
          });
          to = new Date(email.receivedDateTime);
        }
        next = list['@odata.nextLink'];
      }
      return next ? { emails, all: false, to } : { emails, all: true };
    },

    async open(key, { shared, ref }) {
      const said = await readJson(
        `${GRAPH}${inboxPath(shared)}/messages/${encodeURIComponent(ref)}?${new URLSearchParams({
          $select:
            'internetMessageId,receivedDateTime,subject,from,replyTo,body,internetMessageHeaders',
        })}`,
        key.access,
        { prefer: 'outlook.body-content-type="text"' },
      );
      if (said === null) return null;
      const email = emailSchema.parse(said);
      const from = written(email.from);
      return {
        messageId: email.internetMessageId || ref,
        from,
        senderProven: provenSender(
          (email.internetMessageHeaders ?? []).map(({ name, value }) => [name, value]),
          from,
        ),
        replyTo: written(email.replyTo?.[0]) || null,
        subject: email.subject ?? '',
        text:
          email.body.contentType.toLowerCase() === 'html'
            ? htmlToText(email.body.content)
            : email.body.content,
        receivedAt: new Date(email.receivedDateTime),
      };
    },

    // Microsoft has nowhere to hand a key back: Gaff destroys its own copy.
    async end() {},
  };
}
