import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERSONAL_MICROSOFT_TENANT } from '@/domain/mailboxes/mailboxes';
import { MailboxClosed, NotAllowed } from '@/ports/mailbox';
import { gmailMailbox } from './gmail';
import { outlookMailbox } from './outlook';

/** What each address answers, by the start of its URL, and what was asked. Synthetic throughout. */
let answers: Array<[string, number, unknown]>;
let asked: Array<{ url: string; body: string; headers: Headers }>;
const idToken = (tid: string) =>
  `x.${Buffer.from(JSON.stringify({ tid })).toString('base64url')}.x`;

beforeEach(() => {
  asked = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    asked.push({ url, body: String(init.body ?? ''), headers: new Headers(init.headers) });
    const [, status, body] = answers.find(([start]) => url.startsWith(start)) ?? ['', 500, {}];
    return new Response(JSON.stringify(body), { status });
  });
});
afterEach(() => vi.unstubAllGlobals());

const app = { clientId: 'app', clientSecret: 'secret' };
const key = { access: 'a1', until: Date.now() + 3_600_000, refresh: 'r1' };
const since = new Date('2027-01-05T10:00:00Z');
const MS_TOKEN = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
const GRAPH = 'https://graph.microsoft.com/v1.0';
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';

describe('Outlook', () => {
  const outlook = outlookMailbox(app);

  it('asks to read mail, and a shared inbox only when one is named', () => {
    const scope = (shared: boolean) =>
      new URL(
        outlook.signInUrl({ state: 's', redirectUri: 'https://gaff.test/x', shared }),
      ).searchParams.get('scope');
    expect(scope(false)).toBe('openid offline_access User.Read Mail.Read');
    expect(scope(true)).toBe('openid offline_access User.Read Mail.Read Mail.Read.Shared');
    expect(outlook.approvalUrl!({ state: 's', redirectUri: 'https://gaff.test/x' })).toContain(
      '/organizations/v2.0/adminconsent?',
    );
  });

  it('tells a Cancel from an organisation whose IT person must approve', () => {
    const problem = (query: string) => outlook.problemOf(new URLSearchParams(query));
    expect(problem('error=access_denied&error_description=AADSTS65004: declined')).toBe(
      'cancelled',
    );
    expect(problem('error=access_denied&error_description=AADSTS90094: admin')).toBe('needs_it');
    expect(problem('error=consent_required')).toBe('needs_it');
    expect(problem('error=server_error')).toBe('failed');
  });

  it('says whose account it is, and whether it can have shared inboxes', async () => {
    const signIn = async (tid: string) => {
      answers = [
        [
          MS_TOKEN,
          200,
          { access_token: 'a', refresh_token: 'r', expires_in: 3600, id_token: idToken(tid) },
        ],
        [`${GRAPH}/me`, 200, { mail: null, userPrincipalName: 'Ann@Larkfield.example.ie' }],
      ];
      return outlook.finishSignIn({ code: 'c', redirectUri: 'https://gaff.test/x' });
    };
    expect(await signIn('a-work-tenant')).toMatchObject({
      account: 'ann@larkfield.example.ie',
      mayShare: true,
      key: { access: 'a', refresh: 'r' },
    });
    expect((await signIn(PERSONAL_MICROSOFT_TENANT)).mayShare).toBe(false);
  });

  it('asks only who each new email is from, oldest first, page by page', async () => {
    const email = (id: string, address: string) => ({
      id,
      receivedDateTime: '2027-01-05T10:01:00Z',
      internetMessageId: `<${id}>`,
      from: { emailAddress: { name: 'Daft <x@y.ie>', address } },
    });
    answers = [
      ['https://next.example', 200, { value: [email('2', 'mam@example.ie')] }],
      [
        `${GRAPH}/users/lettings%40larkfield.example.ie/messages`,
        200,
        { value: [email('1', 'noreply@daft.ie')], '@odata.nextLink': 'https://next.example' },
      ],
    ];
    const arrived = await outlook.arrivedSince(key, {
      shared: 'lettings@larkfield.example.ie',
      since,
      senders: [],
    });
    expect(arrived).toEqual({
      all: true,
      emails: [
        // Nothing in a name can pass for an address.
        { ref: '1', from: 'Daft  x y.ie <noreply@daft.ie>', messageId: '<1>' },
        { ref: '2', from: 'Daft  x y.ie <mam@example.ie>', messageId: '<2>' },
      ],
    });
    const query = new URL(asked[0]!.url).searchParams;
    expect(query.get('$select')).toBe('id,from,receivedDateTime,internetMessageId');
    expect(query.get('$filter')).toBe('receivedDateTime ge 2027-01-05T10:00:00.000Z');
  });

  it('opens one, and reads Microsoft’s own finding about who sent it', async () => {
    answers = [
      [
        `${GRAPH}/me/messages/1?`,
        200,
        {
          internetMessageId: '<1@daft>',
          receivedDateTime: '2027-01-05T10:01:00Z',
          subject: 'Enquiry',
          from: { emailAddress: { name: 'Daft.ie', address: 'noreply@daft.ie' } },
          replyTo: [],
          body: { contentType: 'text', content: 'First name: Priya' },
          internetMessageHeaders: [
            { name: 'Authentication-Results', value: 'dkim=pass header.d=daft.ie' },
          ],
        },
      ],
    ];
    expect(await outlook.open(key, { shared: null, ref: '1' })).toEqual({
      messageId: '<1@daft>',
      from: 'Daft.ie <noreply@daft.ie>',
      senderProven: true,
      replyTo: null,
      subject: 'Enquiry',
      text: 'First name: Priya',
      receivedAt: new Date('2027-01-05T10:01:00Z'),
    });
    expect(asked[0]!.headers.get('prefer')).toBe('outlook.body-content-type="text"');
    answers = [[GRAPH, 404, {}]];
    expect(await outlook.open(key, { shared: null, ref: '1' })).toBeNull();
  });

  it('keeps a key that still works, and takes the next one when it’s nearly out', async () => {
    expect(await outlook.fresh(key)).toBe(key);
    answers = [[MS_TOKEN, 200, { access_token: 'a2', refresh_token: 'r2', expires_in: 3600 }]];
    expect(await outlook.fresh({ ...key, until: Date.now() })).toMatchObject({
      access: 'a2',
      refresh: 'r2',
    });
    expect(asked[0]!.body).toContain('refresh_token=r1');
  });

  it('knows an inbox that’s closed from a service that’s having trouble', async () => {
    const look = (status: number, body: unknown = {}) => {
      answers = [[GRAPH, status, body]];
      return outlook.arrivedSince(key, { shared: 'x@y.ie', since, senders: [] });
    };
    await expect(look(401)).rejects.toThrow(MailboxClosed);
    await expect(look(403)).rejects.toThrow(MailboxClosed);
    await expect(look(404)).rejects.toThrow(MailboxClosed);
    await expect(look(503)).rejects.not.toThrow(MailboxClosed);
    answers = [[MS_TOKEN, 400, { error: 'invalid_grant', error_description: 'ann@x.ie' }]];
    const refused = outlook.fresh({ ...key, until: 0 });
    await expect(refused).rejects.toThrow(MailboxClosed);
    // Nothing that could be in a log names anyone.
    await expect(refused).rejects.not.toThrow(/ann@/);
  });
});

describe('Gmail', () => {
  const gmail = gmailMailbox(app);
  const TOKEN = 'https://oauth2.googleapis.com/token';
  const scope = 'https://www.googleapis.com/auth/gmail.readonly';

  it('asks Google for the portals’ email alone', async () => {
    answers = [[`${GMAIL}/messages?`, 200, { messages: [{ id: '2' }, { id: '1' }] }]];
    expect(
      await gmail.arrivedSince(key, { shared: null, since, senders: ['daft.ie', 'myhome.ie'] }),
    ).toEqual({
      all: true,
      emails: [
        { ref: '1', from: null, messageId: null },
        { ref: '2', from: null, messageId: null },
      ],
    });
    expect(new URL(asked[0]!.url).searchParams.get('q')).toBe(
      'after:1799143200 {from:daft.ie from:myhome.ie}',
    );
  });

  it('isn’t connected unless they ticked the box', async () => {
    const signIn = (said: string) => {
      answers = [
        [TOKEN, 200, { access_token: 'a', refresh_token: 'r', expires_in: 3600, scope: said }],
        [`${GMAIL}/profile`, 200, { emailAddress: 'ann@example.ie' }],
      ];
      return gmail.finishSignIn({ code: 'c', redirectUri: 'https://gaff.test/x' });
    };
    expect(await signIn(`openid ${scope}`)).toMatchObject({
      account: 'ann@example.ie',
      mayShare: false,
    });
    await expect(signIn('openid')).rejects.toThrow(NotAllowed);
  });

  it('opens one, in plain words where it has them', async () => {
    const data = (text: string) => ({ data: Buffer.from(text).toString('base64url') });
    answers = [
      [
        `${GMAIL}/messages/1?`,
        200,
        {
          internalDate: String(since.getTime()),
          payload: {
            mimeType: 'multipart/alternative',
            headers: [
              {
                name: 'Authentication-Results',
                value: 'mx.google.com; dkim=pass header.i=@daft.ie',
              },
              { name: 'From', value: 'Daft.ie <noreply@daft.ie>' },
              { name: 'Subject', value: 'Enquiry' },
              { name: 'Message-ID', value: '<1@daft>' },
            ],
            parts: [
              { mimeType: 'text/html', body: data('<p>First name: <b>Priya</b></p>') },
              { mimeType: 'text/plain', body: data('First name: Priya €2,400') },
            ],
          },
        },
      ],
    ];
    expect(await gmail.open(key, { shared: null, ref: '1' })).toMatchObject({
      messageId: '<1@daft>',
      senderProven: true,
      replyTo: null,
      text: 'First name: Priya €2,400',
      receivedAt: since,
    });
  });

  it('keeps its lasting key, which Google says only once, and hands it back at the end', async () => {
    answers = [
      [TOKEN, 200, { access_token: 'a2', expires_in: 3600 }],
      ['https://oauth2.googleapis.com/revoke', 200, {}],
    ];
    expect(await gmail.fresh({ ...key, until: 0 })).toMatchObject({ access: 'a2', refresh: 'r1' });
    await gmail.end(key);
    expect(asked.at(-1)!.body).toBe('token=r1');
  });

  it('isn’t closed by being asked to slow down', async () => {
    answers = [[GMAIL, 403, { error: { errors: [{ reason: 'userRateLimitExceeded' }] } }]];
    await expect(gmail.arrivedSince(key, { shared: null, since, senders: [] })).rejects.not.toThrow(
      MailboxClosed,
    );
  });
});
