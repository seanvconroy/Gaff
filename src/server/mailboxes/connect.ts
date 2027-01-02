import { and, desc, eq, inArray, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import { mailboxAt } from '@/adapters/mailbox';
import { type Tx, withOrg } from '@/db/client';
import { applications, inboundEmails, mailboxes, organisations } from '@/db/schema';
import {
  bareAddress,
  type MailboxProviderKey,
  mailboxProviders,
  mayOpen,
  portalDomains,
} from '@/domain/mailboxes/mailboxes';
import { openJson, sealJson } from '@/lib/crypto';
import { env } from '@/lib/env';
import { irishToday } from '@/lib/format';
import { type Mailbox, MailboxClosed, type MailboxKey, NotAllowed } from '@/ports/mailbox';
import { type Member, membersOf } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { enqueue } from '@/server/jobs/enqueue';
import { recordEvent } from '@/server/record/events';
import { sweepPersonalData } from '@/server/retention/sweep';
import { requirePermission, roleNow } from '@/server/team/permissions';
import { queueCheckIn } from './check';

/** Why they came back without connecting: a word in the page's address, never their details. */
export const connectProblems = ['cancelled', 'failed', 'not_shared'] as const;
export type ConnectProblem = (typeof connectProblems)[number];

const back = (problem?: ConnectProblem) => (problem ? `/connect?problem=${problem}` : '/connect');

/**
 * What goes to Outlook or Gmail and comes back: who set off, sealed, so nobody else's sign-in can
 * be finished in their name, or theirs in anyone else's.
 */
const stateSchema = z.object({
  for: z.literal('connect'),
  userId: z.string(),
  organisationId: z.uuid(),
  provider: z.enum(mailboxProviders),
  /** An inbox they share, that they've named. */
  shared: z.string().nullable(),
  until: z.number(),
});

const approvalSchema = z.object({
  for: z.literal('approval'),
  organisationId: z.uuid(),
  mailboxId: z.uuid(),
});

const callbackOf = (provider: MailboxProviderKey) => `${env().APP_URL}/api/connect/${provider}`;

/** Where "Connect Outlook" goes: to sign in there, or to the forwarding rule where it can't. */
export function signInTo(
  member: Member,
  provider: MailboxProviderKey,
  shared: string | null = null,
): string {
  const at = mailboxAt(provider);
  if (!at) return `/forwarding/${provider}`;
  const state: z.infer<typeof stateSchema> = {
    for: 'connect',
    userId: member.userId,
    organisationId: member.organisationId,
    provider,
    shared,
    until: Date.now() + 30 * 60_000,
  };
  return at.signInUrl({
    state: sealJson(state),
    redirectUri: callbackOf(provider),
    shared: shared !== null,
  });
}

function opened<T>(schema: z.ZodType<T>, sealed: string | null): T | null {
  try {
    return schema.parse(openJson(sealed ?? ''));
  } catch {
    return null;
  }
}

/** They came back from Outlook or Gmail. Says which page to open. */
export async function cameBack(
  userId: string,
  provider: MailboxProviderKey,
  query: URLSearchParams,
): Promise<string> {
  const state = opened(stateSchema, query.get('state'));
  const at = mailboxAt(provider);
  if (!at || state?.provider !== provider || state.userId !== userId || state.until < Date.now()) {
    return back('failed');
  }
  const member = (await membersOf(userId)).find(
    (each) => each.organisationId === state.organisationId,
  );
  if (!member?.newLettingSince) return back('failed');

  const code = query.get('code');
  if (!code) {
    const problem = at.problemOf(query);
    if (problem === 'needs_it' && at.approvalUrl) {
      await askForApproval(member, provider);
      return back();
    }
    return back(problem === 'needs_it' ? 'failed' : problem);
  }

  let signedIn: Awaited<ReturnType<Mailbox['finishSignIn']>>;
  let found: boolean;
  try {
    signedIn = await at.finishSignIn({ code, redirectUri: callbackOf(provider) });
    found = state.shared !== null || !signedIn.mayShare || (await hasPortalEmail(at, signedIn.key));
    // Microsoft lets anyone name an inbox: only looking says whether it's shared with them.
    if (state.shared) {
      await at.arrivedSince(signedIn.key, {
        shared: state.shared,
        since: new Date(),
        senders: portalDomains,
      });
    }
  } catch (error) {
    if (error instanceof NotAllowed) return back('cancelled');
    if (error instanceof MailboxClosed && state.shared) return back('not_shared');
    // The code of what went wrong and nothing else: never an address.
    console.error('Connecting an inbox failed', error instanceof Error ? error.name : 'unknown');
    return back('failed');
  }

  const { key, account } = signedIn;
  await withOrg(member.organisationId, async (tx) => {
    await forgetStartedIn(tx, member, provider);
    if (found)
      return connectIn(tx, member, { provider, account, address: state.shared ?? account, key });
    await tx.insert(mailboxes).values({
      organisationId: member.organisationId,
      connectedBy: member.userId,
      provider,
      status: 'choosing',
      account,
      key: sealJson(key),
    });
  });
  return found ? '/my-homes' : back();
}

/** Whether the portals have written to this inbox lately: then it's the one, and nobody's asked. */
async function hasPortalEmail(at: Mailbox, key: MailboxKey): Promise<boolean> {
  const month = new Date(Date.now() - 30 * 86_400_000);
  const arrived = await at.arrivedSince(key, {
    shared: null,
    since: month,
    senders: portalDomains,
  });
  return arrived.emails.some((email) => email.from === null || mayOpen(email.from, null));
}

/** Removes what this person had begun and not finished with this provider. */
async function forgetStartedIn(
  tx: Tx,
  member: Member,
  provider: MailboxProviderKey,
): Promise<void> {
  await tx
    .delete(mailboxes)
    .where(
      and(
        eq(mailboxes.connectedBy, member.userId),
        eq(mailboxes.provider, provider),
        inArray(mailboxes.status, ['waiting_for_it', 'approved', 'choosing']),
      ),
    );
}

/**
 * The inbox is connected. One that had closed carries on from where it got to, whoever signs in;
 * a new one starts now: what arrived before is theirs to deal with.
 */
async function connectIn(
  tx: Tx,
  member: Member,
  input: { provider: MailboxProviderKey; account: string; address: string; key: MailboxKey },
): Promise<void> {
  const signedIn = {
    status: 'connected' as const,
    connectedBy: member.userId,
    account: input.account,
    key: sealJson(input.key),
    closedAt: null,
  };
  const now = new Date();
  const [before] = await tx
    .update(mailboxes)
    .set(signedIn)
    .where(
      and(
        eq(mailboxes.provider, input.provider),
        eq(mailboxes.address, input.address),
        isNull(mailboxes.disconnectedAt),
      ),
    )
    .returning({ id: mailboxes.id });
  const [mailbox] = before
    ? [before]
    : await tx
        .insert(mailboxes)
        .values({
          ...signedIn,
          organisationId: member.organisationId,
          provider: input.provider,
          address: input.address,
          connectedAt: now,
          readTo: now,
        })
        // A colleague connected the same inbox this second: theirs will do.
        .onConflictDoNothing()
        .returning({ id: mailboxes.id });
  if (!mailbox) return;
  await recordEvent(tx, {
    organisationId: member.organisationId,
    actor: { type: 'person', userId: member.userId },
    type: 'mailbox.connected',
    subject: { type: 'mailbox', id: mailbox.id },
    data: { mailboxId: mailbox.id, provider: input.provider },
  });
  await queueCheckIn(tx, { organisationId: member.organisationId, mailboxId: mailbox.id });
}

/** They've said which inbox the enquiries arrive in. Says where to go: home, or to sign in. */
export async function chooseInbox(member: Member, typed: string): Promise<string> {
  const address = bareAddress(typed);
  if (!address) throw new UserFacingError('Enter an email address, like lettings@example.ie');
  return withOrg(member.organisationId, async (tx) => {
    const [started] = await tx
      .select()
      .from(mailboxes)
      .where(and(eq(mailboxes.connectedBy, member.userId), eq(mailboxes.status, 'choosing')))
      .orderBy(desc(mailboxes.createdAt))
      .limit(1);
    if (!started?.key || !started.account) return '/connect';
    if (address !== started.account) return signInTo(member, started.provider, address);
    const key = openJson<MailboxKey>(started.key);
    await forgetStartedIn(tx, member, started.provider);
    await connectIn(tx, member, {
      provider: started.provider,
      account: started.account,
      address,
      key,
    });
    return '/my-homes';
  });
}

/** Their IT person has to approve it: Gaff writes the request, for them to send. */
export async function askForApproval(member: Member, provider: MailboxProviderKey): Promise<void> {
  if (!mailboxAt(provider)?.approvalUrl) return;
  await withOrg(member.organisationId, async (tx) => {
    await forgetStartedIn(tx, member, provider);
    const [waiting] = await tx
      .insert(mailboxes)
      .values({
        organisationId: member.organisationId,
        connectedBy: member.userId,
        provider,
        status: 'waiting_for_it',
      })
      .returning({ id: mailboxes.id });
    await recordEvent(tx, {
      organisationId: member.organisationId,
      actor: { type: 'person', userId: member.userId },
      type: 'mailbox.approval_needed',
      subject: { type: 'mailbox', id: waiting!.id },
      data: { mailboxId: waiting!.id },
    });
  });
}

/** Their IT person came back from Microsoft. Whoever asked is told, and carries on. */
export async function approvalCameBack(query: URLSearchParams): Promise<boolean> {
  const state = opened(approvalSchema, query.get('state'));
  if (!state || query.get('error') || query.get('admin_consent')?.toLowerCase() !== 'true') {
    return false;
  }
  const { organisationId, mailboxId } = state;
  await withOrg(organisationId, async (tx) => {
    const [approved] = await tx
      .update(mailboxes)
      .set({ status: 'approved' })
      .where(and(eq(mailboxes.id, mailboxId), eq(mailboxes.status, 'waiting_for_it')))
      .returning({ id: mailboxes.id });
    if (!approved) return;
    await recordEvent(tx, {
      organisationId,
      actor: { type: 'system' },
      type: 'mailbox.approved',
      subject: { type: 'mailbox', id: mailboxId },
      data: { mailboxId },
    });
    await enqueue(tx, 'send_account_email', {
      kind: 'mailbox_approved',
      organisationId,
      mailboxId,
    });
  });
  return true;
}

export interface ConnectedInbox {
  id: string;
  provider: MailboxProviderKey;
  address: string;
  isClosed: boolean;
  /** One they share, rather than the account they signed in with. */
  isShared: boolean;
  /** They connected it, or they're an admin. */
  mayDisconnect: boolean;
}

export interface Connection {
  inboxes: ConnectedInbox[];
  /** What this person has begun: asking their IT person, or saying which inbox. */
  started:
    | { step: 'waiting_for_it' | 'approved'; provider: MailboxProviderKey; approvalUrl: string }
    | { step: 'choosing'; provider: MailboxProviderKey; account: string }
    | null;
  websiteSender: string | null;
  answersNewHomes: boolean;
  /** They may change what's so for everyone: an admin. */
  mayChange: boolean;
  /** Enquiries reach Gaff by a forwarding rule. */
  isForwarding: boolean;
}

export async function connectionFor(member: Member): Promise<Connection> {
  return withOrg(member.organisationId, async (tx) => {
    const isAdmin = (await roleNow(tx, member)) === 'admin';
    const rows = await tx
      .select()
      .from(mailboxes)
      .where(isNull(mailboxes.disconnectedAt))
      .orderBy(desc(mailboxes.createdAt));
    const [organisation] = await tx
      .select({
        websiteSender: organisations.websiteSender,
        answersNewHomesSince: organisations.answersNewHomesSince,
        forwardingWorksAt: organisations.forwardingWorksAt,
      })
      .from(organisations)
      .where(eq(organisations.id, member.organisationId));
    const inboxes = rows.flatMap((row) =>
      row.address && (row.status === 'connected' || row.status === 'closed')
        ? [
            {
              id: row.id,
              provider: row.provider,
              address: row.address,
              isClosed: row.status === 'closed',
              isShared: row.address !== row.account,
              mayDisconnect: isAdmin || row.connectedBy === member.userId,
            },
          ]
        : [],
    );
    const begun = rows.find(
      (row) =>
        row.connectedBy === member.userId && row.status !== 'connected' && row.status !== 'closed',
    );
    return {
      inboxes,
      started: startedOf(member, begun),
      websiteSender: organisation?.websiteSender ?? null,
      answersNewHomes: Boolean(organisation?.answersNewHomesSince),
      mayChange: isAdmin,
      isForwarding: inboxes.length === 0 && Boolean(organisation?.forwardingWorksAt),
    };
  });
}

function startedOf(
  member: Member,
  row: typeof mailboxes.$inferSelect | undefined,
): Connection['started'] {
  if (!row) return null;
  const { provider } = row;
  if (row.status === 'choosing') {
    return row.account ? { step: 'choosing', provider, account: row.account } : null;
  }
  if (row.status !== 'waiting_for_it' && row.status !== 'approved') return null;
  const approvalUrl = mailboxAt(provider)?.approvalUrl?.({
    state: sealJson({
      for: 'approval',
      organisationId: member.organisationId,
      mailboxId: row.id,
    } satisfies z.infer<typeof approvalSchema>),
    redirectUri: `${callbackOf(provider)}/approved`,
  });
  return approvalUrl ? { step: row.status, provider, approvalUrl } : null;
}

/** Starts again: what this person had begun is forgotten. */
export async function startAgain(member: Member): Promise<void> {
  await withOrg(member.organisationId, async (tx) => {
    for (const provider of mailboxProviders) await forgetStartedIn(tx, member, provider);
  });
}

/**
 * Gaff can't open the inbox from now: the key is destroyed, here and, where it can be, there. An
 * email from it that nobody had placed is cleared. Google asks for more: what came from a Gmail
 * inbox goes too, except for renters who have since told Gaff something themselves.
 */
export async function disconnectInbox(member: Member, mailboxId: string): Promise<void> {
  const ended = await withOrg(member.organisationId, async (tx) => {
    const [mailbox] = await tx
      .select()
      .from(mailboxes)
      .where(and(eq(mailboxes.id, mailboxId), isNull(mailboxes.disconnectedAt)))
      .for('update');
    if (!mailbox) return null;
    if (mailbox.connectedBy !== member.userId && (await roleNow(tx, member)) !== 'admin') {
      throw new UserFacingError('Only whoever connected it, or an admin, can disconnect it.');
    }
    await tx
      .update(inboundEmails)
      .set({ status: 'ignored', text: '', subject: '', fromAddress: '', replyTo: null })
      .where(and(eq(inboundEmails.mailboxId, mailboxId), ne(inboundEmails.status, 'processed')));
    const going = mailbox.provider === 'gmail' ? await onlyFromIn(tx, mailboxId) : [];
    if (going.length > 0) {
      // The retention job's own work, due today: everything Gaff holds on them goes together.
      await tx
        .update(applications)
        .set({ deleteAfter: irishToday() })
        .where(inArray(applications.id, going));
    }
    await tx
      .update(mailboxes)
      .set({ disconnectedAt: new Date(), key: null, account: null, address: null })
      .where(eq(mailboxes.id, mailboxId));
    await recordEvent(tx, {
      organisationId: member.organisationId,
      actor: { type: 'person', userId: member.userId },
      type: 'mailbox.disconnected',
      subject: { type: 'mailbox', id: mailboxId },
      data: { mailboxId, renters: going.length },
    });
    return { provider: mailbox.provider, key: mailbox.key, renters: going.length };
  });
  if (!ended) return;
  if (ended.renters > 0) await sweepPersonalData(new Date(), member.organisationId);
  if (!ended.key) return;
  try {
    await mailboxAt(ended.provider)?.end(openJson<MailboxKey>(ended.key));
  } catch {
    // Gaff's own copy is gone, which is what matters: the provider's lapses by itself.
    console.error('Connected inbox: the provider did not take its key back');
  }
}

/** Renters known only from this inbox, who have told Gaff nothing themselves since. */
async function onlyFromIn(tx: Tx, mailboxId: string): Promise<string[]> {
  const unconfirmed = await tx
    .select({ id: applications.id, mailboxId: inboundEmails.mailboxId })
    .from(applications)
    .innerJoin(inboundEmails, eq(inboundEmails.applicationId, applications.id))
    .where(
      and(
        isNull(applications.confirmedAt),
        isNull(applications.personalDataDeletedAt),
        eq(applications.status, 'enquired'),
      ),
    );
  const elsewhere = new Set(
    unconfirmed.filter((row) => row.mailboxId !== mailboxId).map((row) => row.id),
  );
  return [
    ...new Set(
      unconfirmed
        .filter((row) => row.mailboxId === mailboxId && !elsewhere.has(row.id))
        .map((row) => row.id),
    ),
  ];
}

/** The address their own website sends its enquiries from, or nothing. */
export async function setWebsiteSender(member: Member, typed: string): Promise<void> {
  const address = typed.trim() === '' ? null : bareAddress(typed);
  if (typed.trim() !== '' && !address) {
    throw new UserFacingError('Enter an email address, like website@example.ie');
  }
  await withOrg(member.organisationId, async (tx) => {
    await requirePermission(member, 'change_settings', tx);
    await tx
      .update(organisations)
      .set({ websiteSender: address })
      .where(eq(organisations.id, member.organisationId));
    await recordEvent(tx, {
      organisationId: member.organisationId,
      actor: { type: 'person', userId: member.userId },
      type: 'organisation.website_sender_set',
      data: { on: address !== null },
    });
  });
}
