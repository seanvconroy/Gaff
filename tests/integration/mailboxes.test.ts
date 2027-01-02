import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sealStandInAccount } from '@/adapters/mailbox/stand-in';
import { db, withOrg, withSystem } from '@/db/client';
import {
  applications,
  devMailboxEmails,
  devOutbox,
  events,
  inboundEmails,
  lettings,
  mailboxes,
  memberships,
  organisations,
} from '@/db/schema';
import type { MailboxProviderKey } from '@/domain/mailboxes/mailboxes';
import { openJson, sealJson } from '@/lib/crypto';
import { resetEnvForTests } from '@/lib/env';
import { membersOf } from '@/server/auth/member';
import { sendAccountEmail } from '@/server/accounts/emails';
import { askToView, homePageFor } from '@/server/answering/page';
import { forwardingFor } from '@/server/enquiries/forwarding';
import { receiveInboundEmail } from '@/server/enquiries/receive';
import { processInboundEmail } from '@/server/enquiries/process';
import { myHomes, setAnswersNewHomes } from '@/server/home-cards/cards';
import { checkMailbox, closeMailboxesOf, queueMailboxChecks } from '@/server/mailboxes/check';
import {
  approvalCameBack,
  askForApproval,
  cameBack,
  chooseInbox,
  connectionFor,
  disconnectInbox,
  setWebsiteSender,
  signInTo,
} from '@/server/mailboxes/connect';
import { daftEnquiryAsSent } from '../fixtures/emails';
import { createTestMember, createTestPerson, type Member, tokenInMessage } from './helpers';

// The stand-in for Outlook and Gmail comes with the development tools.
const before = process.env.DEV_TOOLS;
beforeAll(() => {
  process.env.DEV_TOOLS = '1';
  resetEnvForTests();
});
afterAll(() => {
  if (before === undefined) delete process.env.DEV_TOOLS;
  else process.env.DEV_TOOLS = before;
  resetEnvForTests();
});

let member: Member;
let inbox: string;
beforeEach(async () => {
  member = await createTestMember();
  await db()
    .update(organisations)
    .set({ newLettingSince: new Date() })
    .where(eq(organisations.id, member.organisationId));
  (member as { newLettingSince: Date | null }).newLettingSince = new Date();
  inbox = `${crypto.randomUUID().slice(0, 8)}@larkfield.example.ie`;
});

/** Signs in at the stand-in and comes back, as the browser would. */
async function signIn(
  as: Member,
  options: {
    provider?: MailboxProviderKey;
    account?: string;
    work?: boolean;
    shared?: string;
    from?: string;
    error?: string;
  } = {},
): Promise<string> {
  const provider = options.provider ?? 'outlook';
  const away = new URL(options.from ?? signInTo(as, provider, options.shared ?? null));
  const query = new URLSearchParams({ state: away.searchParams.get('state')! });
  if (options.error) query.set('error', options.error);
  else {
    query.set(
      'code',
      sealStandInAccount({ account: options.account ?? inbox, work: options.work ?? false }),
    );
  }
  return cameBack(as.userId, provider, query);
}

const put = (
  over: Partial<typeof devMailboxEmails.$inferInsert> & { at?: string } = {},
): Promise<unknown> =>
  db()
    .insert(devMailboxEmails)
    .values({
      inbox,
      fromAddress: daftEnquiryAsSent.from,
      subject: daftEnquiryAsSent.subject,
      text: daftEnquiryAsSent.text,
      messageId: `<${crypto.randomUUID()}@daft>`,
      ...over,
    });

const mine = (organisationId = member.organisationId) =>
  withOrg(organisationId, (tx) => tx.select().from(mailboxes));
const kept = () => withOrg(member.organisationId, (tx) => tx.select().from(inboundEmails));
const happened = (type: string) =>
  withOrg(member.organisationId, (tx) =>
    tx
      .select({ data: events.data })
      .from(events)
      .where(and(eq(events.type, type), eq(events.organisationId, member.organisationId))),
  );

async function look() {
  const [mailbox] = await mine();
  return checkMailbox({ organisationId: member.organisationId, mailboxId: mailbox!.id });
}

/** Reads what the look kept, as its jobs would. */
async function readAll() {
  const outcomes = [];
  for (const email of await kept()) {
    if (email.status !== 'received') continue;
    outcomes.push(
      await processInboundEmail({
        organisationId: member.organisationId,
        inboundEmailId: email.id,
      }),
    );
  }
  return outcomes;
}

describe('Connecting an inbox', () => {
  it('takes one press, and keeps its key sealed', async () => {
    expect(await signIn(member)).toBe('/my-homes');
    const [mailbox] = await mine();
    expect(mailbox).toMatchObject({
      status: 'connected',
      provider: 'outlook',
      address: inbox,
      connectedBy: member.userId,
    });
    expect(mailbox!.key).not.toContain(inbox);
    expect(openJson<{ refresh: string }>(mailbox!.key!).refresh).toBe(inbox);
    expect(await happened('mailbox.connected')).toEqual([
      { data: { mailboxId: mailbox!.id, provider: 'outlook' } },
    ]);
  });

  it('can’t be finished by anyone but whoever began it', async () => {
    const other = await createTestMember();
    const from = signInTo(member, 'outlook');
    expect(await signIn(other, { from })).toBe('/connect?problem=failed');
    const query = new URLSearchParams({ state: 'made-up', code: 'x' });
    expect(await cameBack(member.userId, 'outlook', query)).toBe('/connect?problem=failed');
    // Nor at the other provider.
    const state = new URL(from).searchParams.get('state')!;
    expect(await cameBack(member.userId, 'gmail', new URLSearchParams({ state, code: 'x' }))).toBe(
      '/connect?problem=failed',
    );
    expect(await mine()).toEqual([]);
  });

  it('changes nothing when they cancel', async () => {
    expect(await signIn(member, { error: 'access_denied' })).toBe('/connect?problem=cancelled');
    expect(await mine()).toEqual([]);
  });

  it('asks which inbox only where enquiries don’t reach their own, and reads only that one', async () => {
    const shared = `lettings-${inbox}`;
    expect(await signIn(member, { work: true })).toBe('/connect');
    expect((await connectionFor(member)).started).toMatchObject({
      step: 'choosing',
      account: inbox,
    });
    await expect(chooseInbox(member, 'lettings')).rejects.toThrow('Enter an email address');
    // A shared inbox takes its own yes at Microsoft.
    const from = await chooseInbox(member, shared);
    expect(from).toContain('/dev/connect/outlook');
    expect(await signIn(member, { from, work: true })).toBe('/my-homes');
    expect(await mine()).toMatchObject([{ status: 'connected', address: shared, account: inbox }]);

    await put();
    await put({ inbox: shared });
    expect(await look()).toEqual({ opened: 1, kept: 1 });
  });

  it('asks nobody when Daft already writes to them', async () => {
    await put({ createdAt: new Date(Date.now() - 86_400_000) });
    expect(await signIn(member, { work: true })).toBe('/my-homes');
    // And starts now: what came before is theirs.
    expect(await look()).toEqual({ opened: 0, kept: 0 });
  });

  it('says so when the inbox they name isn’t shared with them', async () => {
    await signIn(member, { work: true });
    const from = await chooseInbox(member, 'not-shared@larkfield.example.ie');
    expect(await signIn(member, { from, work: true })).toBe('/connect?problem=not_shared');
    expect((await mine()).filter((row) => row.status === 'connected')).toEqual([]);
  });

  it('goes by way of their IT person where it must, and carries on once they approve', async () => {
    expect(await signIn(member, { error: 'needs_it' })).toBe('/connect');
    const { started } = await connectionFor(member);
    if (started?.step !== 'waiting_for_it') throw new Error('not waiting');
    const state = new URL(started.approvalUrl).searchParams.get('state')!;
    expect(await approvalCameBack(new URLSearchParams({ state, error: 'access_denied' }))).toBe(
      false,
    );
    expect(await approvalCameBack(new URLSearchParams({ admin_consent: 'True' }))).toBe(false);
    const yes = new URLSearchParams({ state, admin_consent: 'True' });
    expect(await approvalCameBack(yes)).toBe(true);
    expect((await connectionFor(member)).started).toMatchObject({ step: 'approved' });
    const [row] = await mine();
    await sendAccountEmail({
      kind: 'mailbox_approved',
      organisationId: member.organisationId,
      mailboxId: row!.id,
    });
    const [sent] = await db().select().from(devOutbox).where(eq(devOutbox.toAddress, member.email));
    expect(sent!.subject).toBe('You can connect your inbox now');
    expect(await signIn(member)).toBe('/my-homes');
    expect(await mine()).toMatchObject([{ status: 'connected' }]);
  });

  it('is one inbox, however many colleagues connect it', async () => {
    const person = await createTestPerson();
    await withOrg(member.organisationId, (tx) =>
      tx
        .insert(memberships)
        .values({ organisationId: member.organisationId, userId: person.id, role: 'negotiator' }),
    );
    const [colleague] = await membersOf(person.id);
    await signIn(member);
    await signIn(colleague!);
    expect(await mine()).toMatchObject([{ connectedBy: person.id, status: 'connected' }]);
    // An agent may see what's connected, and not change what's so for everyone.
    expect(await connectionFor(colleague!)).toMatchObject({ mayChange: false });
    await expect(setWebsiteSender(colleague!, 'web@x.ie')).rejects.toThrow();
  });
});

describe('Looking for enquiries', () => {
  beforeEach(async () => {
    await signIn(member);
  });

  it('opens what the portals sent and nothing else, once, and keeps a record of each', async () => {
    await put();
    await put({ fromAddress: 'Mam <mam@example.ie>', subject: 'Dinner?', text: 'Sunday?' });
    await put({ fromAddress: '"noreply@daft.ie" <someone@example.com>' });
    expect(await look()).toEqual({ opened: 1, kept: 1 });
    expect(await look()).toEqual({ opened: 0, kept: 0 });
    const [email, ...more] = await kept();
    expect(more).toEqual([]);
    expect(await happened('mailbox.email_opened')).toEqual([
      { data: { mailboxId: email!.mailboxId, inboundEmailId: email!.id } },
    ]);
    expect(await readAll()).toMatchObject([{ kind: 'enquiry' }]);
    expect((await myHomes(member)).cards).toMatchObject([
      { title: 'Priya just asked about this home' },
    ]);
  });

  it('keeps one enquiry once when it came by the forwarding rule too', async () => {
    const messageId = `<${crypto.randomUUID()}@daft>`;
    const [organisation] = await db()
      .select()
      .from(organisations)
      .where(eq(organisations.id, member.organisationId));
    await receiveInboundEmail({
      provider: 'dev',
      providerMessageId: messageId,
      recipient: `${organisation!.inboundSlug}@in.gaff.test`,
      senderProven: true,
      receivedAt: new Date(),
      from: daftEnquiryAsSent.from,
      subject: daftEnquiryAsSent.subject,
      text: daftEnquiryAsSent.text,
    });
    await put({ messageId });
    expect(await look()).toEqual({ opened: 0, kept: 0 });
    expect(await kept()).toHaveLength(1);
  });

  it('lets a portal’s own news be, and leaves an enquiry it can’t read for a person', async () => {
    await put({ subject: 'Your ad is live', text: 'Your ad for Apartment 9 is live.' });
    await put({ subject: 'New enquiry', text: 'Someone asked about your ad.' });
    expect(await look()).toEqual({ opened: 2, kept: 2 });
    expect((await readAll()).map((each) => each.kind).sort()).toEqual([
      'needs_attention',
      'not_an_enquiry',
    ]);
    expect((await kept()).find((email) => email.status === 'ignored')).toMatchObject({ text: '' });
    expect((await myHomes(member)).unplaced).toBe(1);
  });

  it('reads the agency’s own website’s enquiries once they say where those come from', async () => {
    const website = {
      fromAddress: 'web@larkfield.example.ie',
      subject: 'New enquiry: 12 Elm Park, Ranelagh, Dublin 6',
      text: 'Name: Tom Kelly\nEmail: tom.kelly@example.ie\nMessage: Is there parking?',
    };
    await put(website);
    expect(await look()).toEqual({ opened: 0, kept: 0 });
    await expect(setWebsiteSender(member, 'our website')).rejects.toThrow('Enter an email address');
    await setWebsiteSender(member, ' Web@Larkfield.example.ie ');
    await put(website);
    await look();
    expect(await readAll()).toContainEqual(expect.objectContaining({ kind: 'enquiry' }));
    const [home] = await withOrg(member.organisationId, (tx) => tx.select().from(lettings));
    expect(home).toMatchObject({ addressLine1: '12 Elm Park', daftUrl: null, myhomeUrl: null });
  });

  it('gives a home to whoever’s inbox its first enquiry arrived in', async () => {
    await put();
    await look();
    await readAll();
    const [home] = await withOrg(member.organisationId, (tx) => tx.select().from(lettings));
    expect(home!.leadUserId).toBe(member.userId);
  });

  it('is asked to look in every connected inbox, and only those', async () => {
    const [mailbox] = await mine();
    expect(await queueMailboxChecks()).toBeGreaterThan(0);
    const waiting = () =>
      withSystem((tx) =>
        tx.execute(`select 1 from graphile_worker.jobs where key = 'mailbox:${mailbox!.id}'`),
      );
    expect((await waiting()).rows).toHaveLength(1);
  });
});

describe('When an inbox stops letting Gaff in', () => {
  it('says so, once, and picks up what came in between when it’s back', async () => {
    await signIn(member);
    const [before] = await mine();
    await withOrg(member.organisationId, (tx) =>
      tx
        .update(mailboxes)
        .set({ key: sealJson({ access: '', until: 0, refresh: 'closed' }) })
        .where(eq(mailboxes.id, before!.id)),
    );
    expect(await look()).toBe('closed');
    expect(await look()).toBeNull();
    expect(await happened('mailbox.closed')).toHaveLength(1);
    expect((await connectionFor(member)).inboxes).toMatchObject([{ isClosed: true }]);
    expect((await mine())[0]!.key).toBeNull();
    await sendAccountEmail({
      kind: 'mailbox_closed',
      organisationId: member.organisationId,
      mailboxId: before!.id,
    });
    const [sent] = await db().select().from(devOutbox).where(eq(devOutbox.toAddress, member.email));
    expect(sent!.subject).toBe(`Connect ${inbox} again`);

    await put();
    expect(await signIn(member)).toBe('/my-homes');
    expect(await mine()).toHaveLength(1);
    expect(await look()).toEqual({ opened: 1, kept: 1 });
  });

  it('closes what someone connected when they leave the team', async () => {
    await signIn(member);
    await withOrg(member.organisationId, (tx) =>
      closeMailboxesOf(tx, member.organisationId, member.userId),
    );
    expect(await mine()).toMatchObject([{ status: 'closed', key: null, address: inbox }]);
  });
});

describe('Disconnecting', () => {
  /** Two people who enquired, one of whom has been on their page since. */
  async function twoRenters(provider: MailboxProviderKey) {
    await signIn(member, { provider });
    await setAnswersNewHomes(member, true);
    await put();
    await put({
      text: daftEnquiryAsSent.text
        .replace('First name: Priya', 'First name: Tom')
        .replaceAll('priya.nair@example.ie', 'tom.kelly@example.ie')
        .replaceAll('0871234567', '0861112222'),
    });
    await put({ subject: 'New enquiry', text: 'Someone asked.' });
    await look();
    await readAll();
    const people = await withOrg(member.organisationId, (tx) => tx.select().from(applications));
    const priya = people.find((each) => each.email === 'priya.nair@example.ie')!;
    const token = await tokenInMessage(member, priya.id, 'first_letter');
    await askToView(token);
    expect(await homePageFor(token)).not.toBeNull();
    const [mailbox] = await mine();
    await disconnectInbox(member, mailbox!.id);
    return withOrg(member.organisationId, (tx) =>
      tx
        .select({ name: applications.fullName, gone: applications.personalDataDeletedAt })
        .from(applications),
    );
  }

  it('from Gmail, deletes whoever hasn’t told Gaff anything themselves', async () => {
    const people = await twoRenters('gmail');
    expect(people.filter((each) => each.gone === null).map((each) => each.name)).toEqual([
      'Priya Nair',
    ]);
    expect(JSON.stringify(people)).not.toContain('Tom');
  });

  it('from Outlook, keeps the renters, and destroys the key either way', async () => {
    const people = await twoRenters('outlook');
    expect(people.every((each) => each.gone === null)).toBe(true);
    const [mailbox] = await mine();
    expect(mailbox).toMatchObject({ key: null, account: null, address: null });
    expect(mailbox!.disconnectedAt).not.toBeNull();
    expect((await kept()).every((email) => email.text === '')).toBe(true);
    // Nor does it look as if a forwarding rule had brought them.
    expect(await connectionFor(member)).toMatchObject({ inboxes: [], isForwarding: false });
    await put();
    expect(
      await checkMailbox({ organisationId: member.organisationId, mailboxId: mailbox!.id }),
    ).toBeNull();
  });

  it('is for whoever connected it, or an admin', async () => {
    await signIn(member);
    const [mailbox] = await mine();
    const stranger = await createTestMember();
    await disconnectInbox(stranger, mailbox!.id);
    expect((await mine())[0]!.disconnectedAt).toBeNull();
  });
});

it('asks for approval only where there’s someone to ask', async () => {
  await askForApproval(member, 'gmail');
  expect(await mine()).toEqual([]);
});

it('sends them to the forwarding rule where Gaff can’t sign in there', async () => {
  process.env.DEV_TOOLS = '0';
  resetEnvForTests();
  expect(signInTo(member, 'gmail')).toBe('/forwarding/gmail');
  // To an address of its own, the same each time, that takes mail as the other does.
  const { gaffAddress } = await forwardingFor(member);
  expect(gaffAddress).toMatch(/^halcyon-[0-9a-f]{6}-[0-9a-f]{8}@/);
  expect((await forwardingFor(member)).gaffAddress).toBe(gaffAddress);
  expect(
    await receiveInboundEmail({
      provider: 'dev',
      providerMessageId: crypto.randomUUID(),
      recipient: gaffAddress,
      senderProven: true,
      receivedAt: new Date(),
      from: daftEnquiryAsSent.from,
      subject: daftEnquiryAsSent.subject,
      text: daftEnquiryAsSent.text,
    }),
  ).toBe('stored');
  process.env.DEV_TOOLS = '1';
  resetEnvForTests();
});
