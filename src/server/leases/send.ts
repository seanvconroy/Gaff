import { createHash, randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { signingProvider } from '@/adapters/signing';
import { LEASE_LETTERS_VERSION, leaseReadyLetter } from '@/copy/templates/lease-letters';
import { leaseBlanks, leaseDocument, type LeaseFacts, leaseHtml } from '@/copy/templates/lease';
import { type Tx, withOrg } from '@/db/client';
import {
  applications,
  homeLandlords,
  landlords,
  leaseFiles,
  leases,
  leaseSigners,
  lettings,
  organisations,
  ownLeases,
} from '@/db/schema';
import { householdName } from '@/domain/applying/applying';
import { nameToSign } from '@/domain/identity/identity';
import { type LeaseForm, readLeaseForm } from '@/domain/leases/form';
import { lengthFor, type LeaseTerms, type Party } from '@/domain/leases/lease';
import { RENT_RULES, rentAsked } from '@/domain/leases/rent';
import { tidyPhone } from '@/domain/organisations/phone';
import { irishToday } from '@/lib/format';
import type { SentLease } from '@/ports/signing';
import { type AnsweringHome, answeringHomeIn } from '@/server/answering/home';
import { applicationIn } from '@/server/answering/letters';
import { sendApplyingLetterIn } from '@/server/applying/letters';
import { type LandlordDetails, readLandlords, setOwnersIn } from '@/server/applying/landlord';
import { offeredIn } from '@/server/applying/state';
import { type Confirmation, spendConfirmation } from '@/server/auth/confirm';
import type { Member } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { adultsIn, checksIn, checksOf, seenIdOf } from '@/server/home-checks/adults';
import { homeChecksIn } from '@/server/home-checks/team';
import { lockHomeIn } from '@/server/home-viewings/state';
import { keptIdentityOf } from '@/server/identity/kept';
import { enqueue } from '@/server/jobs/enqueue';
import { setListerPhoneIn } from '@/server/organisations/phone';
import { recordEvent } from '@/server/record/events';
import { laterMonthsIn, priceIndexIn } from '@/server/rent/price-index';
import { assertMayActOn } from '@/server/team/permissions';
import { openLeaseIn, type OpenLease } from './state';

const REMIND_AFTER_MS = 2 * 86_400_000;
export const isId = (id: string) => z.uuid().safeParse(id).success;
export const noHome = () => new UserFacingError('We couldn’t find that home.');

interface Owner {
  id: string;
  name: string;
  email: string;
  address: string | null;
  /** They've given the agent a signed letter to sign for them. */
  letsAgentSign: boolean;
}

/** Everything "Send the lease" is filled in from: nothing anyone has said already is asked. */
export interface LeaseStart {
  home: AnsweringHome;
  /** "Ana and Luís". */
  who: string;
  /** Everyone moving in, as they gave their names. */
  tenants: string[];
  /** Whoever is letting it, as the lease names them. */
  ownName: string;
  terms: LeaseTerms;
  advertCents: number | null;
  /** What was said about the last rent, where a lease is being put right. */
  last: { rentCents: number; setOn: string } | null;
  notLet: boolean;
  /** Whoever owns the home, where an agent is letting it. */
  owners: Owner[];
  /** An owner letting their own home, who hasn't given their address yet. */
  needsOwnAddress: boolean;
  needsAccount: boolean;
  mayAddAccount: boolean;
  needsPhone: boolean;
  /** The agency's own lease is the one that's sent. */
  ownLease: boolean;
  laterMonths: Array<[string, number]>;
  /** One is out already, and this takes its place. */
  replaces: boolean;
}

export type LeaseStartResult =
  | { ok: true; start: LeaseStart }
  /** Nobody has been chosen, their checks aren't back, or it's signed and paid for. */
  | { ok: false; why: 'not_offered' | 'checks' | 'paid' };

async function ownersToSignIn(tx: Tx, lettingId: string): Promise<Owner[]> {
  const rows = await tx
    .select({
      id: landlords.id,
      name: landlords.name,
      email: landlords.email,
      address: landlords.address,
      authorityAt: landlords.authorityAt,
    })
    .from(homeLandlords)
    .innerJoin(landlords, eq(landlords.id, homeLandlords.landlordId))
    .where(eq(homeLandlords.lettingId, lettingId))
    .orderBy(asc(homeLandlords.createdAt), asc(homeLandlords.id));
  return rows.map(({ authorityAt, ...each }) => ({ ...each, letsAgentSign: authorityAt !== null }));
}

async function startIn(
  tx: Tx,
  member: Member,
  lettingId: string,
): Promise<LeaseStartResult | null> {
  const home = await answeringHomeIn(tx, lettingId);
  if (!home) return null;
  const offered = await offeredIn(tx, lettingId);
  const application = offered ? await applicationIn(tx, offered) : null;
  if (!application) return { ok: false, why: 'not_offered' };
  const open = await openLeaseIn(tx, lettingId);
  if (open?.lease.receivedAt) return { ok: false, why: 'paid' };
  // References are in before anyone is asked to sign (S.I. 564/2020, regulation 12).
  if (!open && !(await homeChecksIn(tx, lettingId))?.isReady) return { ok: false, why: 'checks' };
  const [organisation] = await tx
    .select()
    .from(organisations)
    .where(eq(organisations.id, home.organisationId));
  const [own] = await tx.select({ readyAt: ownLeases.readyAt }).from(ownLeases);
  const adults = await adultsIn(tx, application);
  const rentCents = home.home.monthlyRentCents ?? 0;
  const today = irishToday();
  const asked = application.answers?.moveInDate;
  const before = open?.lease;
  return {
    ok: true,
    start: {
      home,
      who: householdName(adults.map((each) => each.fullName)),
      tenants: adults.map((each) => each.fullName),
      ownName: member.name,
      terms: before?.terms ?? {
        rentCents,
        depositCents: rentCents,
        startDate: asked && asked > today ? asked : today,
        months: lengthFor(application.answers?.stayMonths),
        bookingCents: 0,
      },
      advertCents: home.home.monthlyRentCents,
      last:
        before?.lastRentCents && before.lastRentSetOn
          ? { rentCents: before.lastRentCents, setOn: before.lastRentSetOn }
          : null,
      notLet: before !== undefined && before.lastRentCents === null,
      owners: home.from.owner ? [] : await ownersToSignIn(tx, lettingId),
      needsOwnAddress: home.from.owner && !organisation?.postalAddress,
      needsAccount: !organisation?.paymentIban || !organisation.paymentAccountName,
      mayAddAccount: member.role === 'admin',
      needsPhone: !organisation?.phone,
      ownLease: Boolean(own?.readyAt),
      laterMonths: await laterMonthsIn(tx),
      replaces: open !== null,
    },
  };
}

export async function leaseStartFor(
  member: Member,
  lettingId: string,
): Promise<LeaseStartResult | null> {
  if (!isId(lettingId)) return null;
  const ownName = (await keptIdentityOf(member.userId))?.verifiedName;
  const found = await withOrg(member.organisationId, (tx) => startIn(tx, member, lettingId));
  if (found?.ok && ownName) found.start.ownName = nameToSign(member.name, ownName);
  return found;
}

/** Somebody who'll sign, before the service has been told of them. */
interface Signing {
  id: string;
  party: Party;
  role: string;
  turn: number;
  name: string;
  email: string;
  memberId: string | null;
  landlordId: string | null;
  userId: string | null;
}

/** Everything a lease is made from, worked out before the signing service is asked for anything. */
interface Made {
  leaseId: string;
  applicationId: string;
  form: LeaseForm;
  basis: 'not_let' | 'within' | 'free';
  facts: LeaseFacts;
  signing: Signing[];
  template: string | null;
  replaces: OpenLease | null;
}

/**
 * "Send the lease", and the same again with something put right. The renters are asked to sign
 * first, and whoever signs for the home after all of them. Returns what to put right, by field.
 * The first account tenants pay into is kept only once the admin has confirmed it's them, as a
 * change to it is (UX-SI-10): without that, `ConfirmationNeeded` is thrown and nothing is kept.
 */
export async function sendLease(
  member: Member,
  lettingId: string,
  typed: Record<string, string>,
  confirmation: Confirmation | null = null,
  now = new Date(),
): Promise<Record<string, string> | null> {
  if (!isId(lettingId)) throw noHome();
  const kept = await keptIdentityOf(member.userId);
  const ownName = nameToSign(member.name, kept?.verifiedName ?? null);
  const made = await withOrg(member.organisationId, (tx) =>
    makeIn(tx, member, lettingId, typed, { now, ownName, confirmation }),
  );
  if ('errors' in made) return made.errors;
  const onPaper = typed.how === 'paper';
  const provider = signingProvider();
  const document = made.template ? null : leaseDocument(made.facts);
  const sent: SentLease | null = onPaper
    ? null
    : await provider.send({
        id: made.leaseId,
        title: `Lease for ${made.facts.address}`,
        words: document
          ? { html: leaseHtml(document, made.signing) }
          : { template: made.template!, blanks: leaseBlanks(made.facts) },
        signers: made.signing,
      });
  try {
    await withOrg(member.organisationId, (tx) =>
      keepIn(tx, member, lettingId, made, {
        // On paper there's always something to print, whichever lease the agency uses.
        document: document ?? (onPaper ? leaseDocument(made.facts) : null),
        provider: onPaper ? 'paper' : provider.name,
        sent,
        now,
      }),
    );
  } catch (error) {
    if (sent) await provider.close(sent.ref).catch(() => undefined);
    throw error;
  }
  return null;
}

/** What was typed, read and kept where it's only ever asked once, and who signs. */
async function makeIn(
  tx: Tx,
  member: Member,
  lettingId: string,
  typed: Record<string, string>,
  { now, ownName, confirmation }: { now: Date; ownName: string; confirmation: Confirmation | null },
): Promise<Made | { errors: Record<string, string> }> {
  await lockHomeIn(tx, lettingId);
  await assertMayActOn(tx, member, lettingId, 'any');
  const found = await startIn(tx, member, lettingId);
  if (!found) throw noHome();
  if (!found.ok) {
    throw new UserFacingError(
      {
        not_offered: 'Nobody has been chosen for this home just now.',
        checks: 'Their checks have to be back first.',
        paid: 'This one is signed and paid for.',
      }[found.why],
    );
  }
  const { start } = found;
  const { home } = start;
  if (home.answering !== 'on' || !home.mayWrite) {
    throw new UserFacingError('Switch Gaff on for this home first.');
  }
  const today = irishToday(now);
  const read = readLeaseForm(typed, {
    today,
    advertCents: start.advertCents,
    needsAccount: start.needsAccount && start.mayAddAccount,
  });
  const errors = read.ok ? {} : { ...read.errors };
  if (start.needsAccount && !start.mayAddAccount) {
    throw new UserFacingError('An admin has to add the account tenants pay into first.');
  }
  const addressOf = (i: number) => (typed[`address${i}`] ?? '').trim().slice(0, 200);
  let owners = start.owners;
  let givenOwners: LandlordDetails[] = [];
  if (home.from.owner) {
    if (start.needsOwnAddress && !addressOf(0)) errors.address0 = 'Enter your address.';
  } else if (owners.length === 0) {
    try {
      const typedOwners = [0, 1]
        .map((i) => ({ name: typed[`name${i}`] ?? '', email: typed[`email${i}`] ?? '' }))
        .filter((each, i) => i === 0 || each.name || each.email);
      givenOwners = readLandlords(typedOwners);
    } catch (error) {
      if (!(error instanceof UserFacingError) || !error.field) throw error;
      // `name`, `email`, `name2`, `email2`, as the landlord's own sheet has them.
      const [, field, second] = /^(name|email)(2?)$/.exec(error.field) ?? [];
      errors[`${field ?? 'name'}${second ? 1 : 0}`] = error.message;
    }
  }
  (givenOwners.length > 0 ? givenOwners : owners).forEach((owner, i) => {
    if ('address' in owner && owner.address) return;
    if (!addressOf(i)) errors[`address${i}`] = `Enter ${owner.name}’s address.`;
  });
  const phone = start.needsPhone && member.role === 'admin' ? (typed.phone ?? '') : null;
  if (phone !== null && !tidyPhone(phone)) {
    errors.phone = 'Enter a number they can ring, like 01 234 5678.';
  }
  if (typed.signs === 'me' && !owners.every((owner) => owner.letsAgentSign)) {
    errors.signs = 'Add their letter first, or choose them.';
  }
  if (!read.ok || Object.keys(errors).length > 0) return { errors };
  const { form } = read;
  const asked = rentAsked(
    form.terms.rentCents,
    form.last,
    form.ending,
    today,
    await priceIndexIn(tx),
  );
  if (!asked.ok) return { errors: { rent: 'That’s over the most this rent can be.' } };

  if (phone !== null) await setListerPhoneIn(tx, member, phone);
  if (givenOwners.length > 0) {
    await setOwnersIn(tx, member, lettingId, givenOwners);
    owners = await ownersToSignIn(tx, lettingId);
  }
  if (home.from.owner && addressOf(0)) {
    await tx
      .update(organisations)
      .set({ postalAddress: addressOf(0) })
      .where(eq(organisations.id, home.organisationId));
  }
  for (const [i, owner] of owners.entries()) {
    if (owner.address) continue;
    owner.address = addressOf(i);
    await tx.update(landlords).set({ address: owner.address }).where(eq(landlords.id, owner.id));
  }
  if (form.account) {
    const confirmedBy = await spendConfirmation(
      tx,
      confirmation,
      'change_payment_account',
      member.userId,
      now,
    );
    await tx
      .update(organisations)
      .set({ paymentAccountName: form.account.name, paymentIban: form.account.iban })
      .where(eq(organisations.id, home.organisationId));
    await recordEvent(tx, {
      organisationId: home.organisationId,
      actor: { type: 'person', userId: member.userId },
      type: 'settings.payment_account',
      data: { changed: false, confirmedBy },
    });
  }
  const [organisation] = await tx
    .select()
    .from(organisations)
    .where(eq(organisations.id, home.organisationId));
  const application = (await applicationIn(tx, (await offeredIn(tx, lettingId))!))!;
  const checks = await checksIn(tx, application.id);
  const renters: Signing[] = (await adultsIn(tx, application)).map((adult, i) => {
    const own = checksOf(checks, adult.memberId);
    const id = own ? seenIdOf(own.identity) : null;
    return {
      id: randomUUID(),
      party: 'renter',
      role: `Renter ${i + 1}`,
      turn: 1,
      // The name on their ID, which is the one a lease should have.
      name: nameToSign(adult.fullName, id?.verifiedName ?? null),
      email: adult.email,
      memberId: adult.memberId,
      landlordId: null,
      userId: null,
    };
  });
  const byMember = { email: member.email, memberId: null, landlordId: null, userId: member.userId };
  const forHome: Signing[] = home.from.owner
    ? [
        {
          ...byMember,
          id: randomUUID(),
          party: 'landlord',
          role: 'Landlord 1',
          turn: 2,
          name: ownName,
        },
      ]
    : typed.signs === 'me' && owners.every((owner) => owner.letsAgentSign)
      ? [
          {
            ...byMember,
            id: randomUUID(),
            party: 'agent',
            role: 'Landlord 1',
            turn: 2,
            name: member.name,
          },
        ]
      : owners.map((owner, i) => ({
          id: randomUUID(),
          party: 'landlord',
          role: `Landlord ${i + 1}`,
          turn: 2,
          name: owner.name,
          email: owner.email,
          memberId: null,
          landlordId: owner.id,
          userId: null,
        }));
  const [own] = await tx.select().from(ownLeases);
  return {
    leaseId: randomUUID(),
    applicationId: application.id,
    form,
    basis: asked.basis,
    facts: {
      address: home.home.address,
      landlords: home.from.owner
        ? [{ name: ownName, address: organisation!.postalAddress! }]
        : owners.map((owner) => ({ name: owner.name, address: owner.address! })),
      agent: home.from.owner
        ? null
        : { name: home.from.name, licence: home.from.licence, phone: organisation!.phone },
      tenants: renters.map((each) => each.name),
      terms: form.terms,
    },
    signing: [...renters, ...forHome],
    template: own?.readyAt && own.provider === signingProvider().name ? own.providerRef : null,
    replaces: await openLeaseIn(tx, lettingId),
  };
}

async function keepIn(
  tx: Tx,
  member: Member,
  lettingId: string,
  made: Made,
  sending: {
    document: ReturnType<typeof leaseDocument> | null;
    provider: string;
    sent: SentLease | null;
    now: Date;
  },
): Promise<void> {
  await lockHomeIn(tx, lettingId);
  const { sent, now, document } = sending;
  const open = await openLeaseIn(tx, lettingId);
  const stillTheirs = (await offeredIn(tx, lettingId)) === made.applicationId;
  // Somebody else pressed it while the signing service was being asked.
  if (!stillTheirs || open?.lease.id !== made.replaces?.lease.id || open?.lease.receivedAt) {
    throw new UserFacingError('That’s changed since. Go back and look again.');
  }
  if (open) {
    await tx
      .update(leases)
      .set({ status: 'replaced', endedAt: now })
      .where(eq(leases.id, open.lease.id));
    await closeSoonIn(tx, open.lease);
  }
  const before = open?.lease;
  const { terms, last, ending } = made.form;
  const onPaper = sent === null;
  const lastEnding = made.basis === 'free' ? ending : null;
  // The two print-outs are about this rent and the last one. Another rent needs new ones.
  const isSameRent =
    before?.terms.rentCents === terms.rentCents &&
    before.lastRentCents === (last?.rentCents ?? null) &&
    before.lastRentSetOn === (last?.setOn ?? null) &&
    before.lastEnding === lastEnding;
  const [application] = await tx
    .select({ ref: applications.ref })
    .from(applications)
    .where(eq(applications.id, made.applicationId));
  await tx.insert(leases).values({
    id: made.leaseId,
    organisationId: member.organisationId,
    lettingId,
    applicationId: made.applicationId,
    terms,
    lastRentCents: last?.rentCents ?? null,
    lastRentSetOn: last?.setOn ?? null,
    lastEnding,
    document,
    documentHash: document
      ? createHash('sha256').update(JSON.stringify(document)).digest('hex')
      : null,
    provider: sending.provider,
    providerRef: sent?.ref ?? null,
    onPaper,
    sentBy: member.userId,
    paymentReference: `GAFF-${application!.ref.toUpperCase()}`,
    // What was done meanwhile isn't done twice.
    contents: before?.contents ?? null,
    runs: before?.runs ?? null,
    lastRegistration: before?.lastRegistration ?? null,
    noticeAt: isSameRent ? (before?.noticeAt ?? null) : null,
    // What they've paid stays paid, and an account that changed is still one to ring about.
    arrivedCents: before?.arrivedCents ?? 0,
    saidPaidAt: before?.saidPaidAt ?? null,
    accountShownAt: before ? (before.accountShownAt ?? before.signedAt) : null,
    accountCheckedAt: before?.accountCheckedAt ?? null,
  });
  if (before && isSameRent) {
    await tx
      .update(leaseFiles)
      .set({ leaseId: made.leaseId })
      .where(
        and(
          eq(leaseFiles.leaseId, before.id),
          inArray(leaseFiles.kind, ['calculator', 'comparables', 'form']),
        ),
      );
  }
  await tx.insert(leaseSigners).values(
    made.signing.map(({ id, party, memberId, landlordId, userId, name, email }, i) => {
      const theirs = sent?.signers.find((each) => each.id === id);
      return {
        id,
        organisationId: member.organisationId,
        leaseId: made.leaseId,
        party,
        memberId,
        landlordId,
        userId,
        name,
        email,
        position: i + 1,
        providerRef: theirs?.ref ?? null,
        form: theirs?.form ?? null,
      };
    }),
  );
  // Its advert gave none.
  await tx
    .update(lettings)
    .set({ monthlyRentCents: terms.rentCents })
    .where(and(eq(lettings.id, lettingId), isNull(lettings.monthlyRentCents)));
  await recordEvent(tx, {
    organisationId: member.organisationId,
    lettingId,
    actor: { type: 'person', userId: member.userId },
    type: 'lease.sent',
    subject: { type: 'lease', id: made.leaseId },
    data: {
      leaseId: made.leaseId,
      renters: made.signing.filter((each) => each.party === 'renter').length,
      landlords: made.signing.filter((each) => each.party !== 'renter').length,
      replaces: open !== null,
      onPaper,
      rentCents: terms.rentCents,
      depositCents: terms.depositCents,
      rentBasis: made.basis,
      rentRules: RENT_RULES,
    },
  });
  const home = (await answeringHomeIn(tx, lettingId))!;
  await sendApplyingLetterIn(tx, {
    home,
    applicationId: made.applicationId,
    kind: 'lease_ready',
    version: LEASE_LETTERS_VERSION,
    write: (to) => leaseReadyLetter(to, { isNew: open !== null, onPaper }),
  });
  if (!onPaper)
    await remindLaterIn(
      tx,
      { organisationId: member.organisationId, leaseId: made.leaseId },
      1,
      now,
    );
}

export const remindLaterIn = (
  tx: Tx,
  lease: { organisationId: string; leaseId: string },
  round: number,
  now: Date,
) =>
  enqueue(
    tx,
    'remind_lease',
    { ...lease, round },
    {
      runAt: new Date(now.getTime() + REMIND_AFTER_MS),
      jobKey: `remind_lease:${lease.leaseId}`,
    },
  );

/** Nobody can sign it any more, and the signing service lets its copy go. */
export const closeSoonIn = async (
  tx: Tx,
  lease: { id: string; provider: string; providerRef: string | null },
) =>
  lease.providerRef
    ? enqueue(
        tx,
        'close_lease',
        { provider: lease.provider, ref: lease.providerRef },
        { jobKey: `close_lease:${lease.id}` },
      )
    : undefined;
