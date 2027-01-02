import { asc, eq } from 'drizzle-orm';
import type { LeaseDocument } from '@/copy/templates/lease';
import { rentNotice } from '@/copy/templates/rent-notice';
import { type Tx, withOrg } from '@/db/client';
import { homeLandlords, landlords, lettings, organisations } from '@/db/schema';
import { firstNameOf } from '@/domain/accounts/first-run';
import { householdName } from '@/domain/applying/applying';
import type { LeaseOnCard } from '@/domain/home-cards/card';
import type { LeaseFileKind, PrintOut } from '@/db/schema/leases';
import {
  isTurn,
  jobDue,
  type LeaseJob,
  leaseJobs,
  type LeaseStanding,
  leaseStanding,
  type LeaseTerms,
  leftToPayCents,
  mustRingFirst,
} from '@/domain/leases/lease';
import { formatIban } from '@/domain/tenancy/payment';
import { formatEuro, irishToday } from '@/lib/format';
import { plainPdf } from '@/lib/pdf';
import { type AnsweringHome, answeringHomeIn } from '@/server/answering/home';
import { holderOfIn, openRenterLink, type PageHolder } from '@/server/applying/apply';
import { applicationIn } from '@/server/answering/letters';
import type { Member } from '@/server/auth/member';
import { landlordVisitFrom } from '@/server/decisions/landlord-visit';
import { readFile } from '@/server/documents/files';
import { adultsIn } from '@/server/home-checks/adults';
import { recordEvent } from '@/server/record/events';
import { isJobDone, printOutsFor } from './after';
import { isId } from './send';
import {
  filesIn,
  type Lease,
  type LeaseSigner,
  openLeaseIn,
  type OpenLease,
  owedBackIn,
  paidCents,
} from './state';

/* ------------------------------------------------------------- whoever lets the home ------ */

export interface TeamLease {
  id: string;
  home: AnsweringHome;
  terms: LeaseTerms;
  onPaper: boolean;
  signers: Array<{ id: string; name: string; isRenter: boolean; signedAt: Date | null }>;
  /** It's theirs to sign now, and hasn't been. */
  isMyTurn: boolean;
  mySignerId: string | null;
  /** Null on an agency's own lease. */
  document: LeaseDocument | null;
  /** "Ana and Luís". */
  who: string;
  advertUrl: string | null;
  signedAt: Date | null;
  saidPaidAt: Date | null;
  arrivedCents: number;
  leftCents: number;
  askAgainOn: string | null;
  receivedAt: Date | null;
  keysAt: Date | null;
  jobs: Array<{ job: LeaseJob; due: string; isDone: boolean }>;
  files: LeaseFileKind[];
  printOuts: readonly PrintOut[];
  lastRegistration: string | null;
  contents: string;
  runs: string;
}

export async function teamLeaseIn(
  tx: Tx,
  member: Pick<Member, 'userId'>,
  home: AnsweringHome,
): Promise<TeamLease | null> {
  const open = await openLeaseIn(tx, home.id);
  if (!open) return null;
  const { lease, signers } = open;
  const mine = signers.find((each) => each.userId === member.userId) ?? null;
  const [advert] = await tx
    .select({ daft: lettings.daftUrl, myhome: lettings.myhomeUrl })
    .from(lettings)
    .where(eq(lettings.id, home.id));
  return {
    id: lease.id,
    home,
    terms: lease.terms,
    onPaper: lease.onPaper,
    signers: signers.map(({ id, name, party, signedAt }) => ({
      id,
      name,
      isRenter: party === 'renter',
      signedAt,
    })),
    isMyTurn: mine !== null && !lease.onPaper && isTurn(mine, signers),
    mySignerId: mine?.id ?? null,
    document: lease.document,
    who: householdName(signers.filter((each) => each.party === 'renter').map((s) => s.name)),
    advertUrl: advert?.daft ?? advert?.myhome ?? null,
    signedAt: lease.signedAt,
    saidPaidAt: lease.saidPaidAt,
    arrivedCents: lease.arrivedCents,
    leftCents: leftToPayCents(lease.terms, lease.arrivedCents),
    askAgainOn: lease.askAgainOn,
    receivedAt: lease.receivedAt,
    keysAt: lease.keysAt,
    jobs: leaseJobs.map((job) => ({
      job,
      due: jobDue(job, lease.terms.startDate),
      isDone: isJobDone(lease, job),
    })),
    files: (await filesIn(tx, lease.id)).map((each) => each.kind),
    printOuts: printOutsFor(lease),
    lastRegistration: lease.lastRegistration,
    contents: lease.contents ?? '',
    runs: lease.runs ?? '',
  };
}

export async function teamLeaseFor(member: Member, lettingId: string): Promise<TeamLease | null> {
  if (!isId(lettingId)) return null;
  return withOrg(member.organisationId, async (tx) => {
    const home = await answeringHomeIn(tx, lettingId);
    return home ? teamLeaseIn(tx, member, home) : null;
  });
}

/** What the home's card says of its lease. */
export async function leaseOnCardIn(
  tx: Tx,
  userId: string,
  lettingId: string,
  now: Date,
): Promise<LeaseOnCard | null> {
  const open = await openLeaseIn(tx, lettingId);
  if (!open) return null;
  const { lease, signers } = open;
  const today = irishToday(now);
  return {
    id: lease.id,
    who: householdName(signers.filter((each) => each.party === 'renter').map((s) => s.name)),
    onPaper: lease.onPaper,
    signers: signers.map((each) => ({
      name: firstNameOf(each.name),
      hasSigned: each.signedAt !== null,
    })),
    isMyTurn: signers.some((each) => each.userId === userId && isTurn(each, signers)),
    isSigned: lease.signedAt !== null,
    saidPaid: lease.saidPaidAt !== null,
    askedToday: lease.askAgainOn !== null && lease.askAgainOn > today,
    left: formatEuro(leftToPayCents(lease.terms, lease.arrivedCents)),
    hasPart: lease.arrivedCents > 0,
    isPaid: lease.receivedAt !== null,
    startDate: lease.terms.startDate,
    hasKeys: lease.keysAt !== null,
    jobs: leaseJobs
      .filter((job) => !isJobDone(lease, job))
      // Registering and the advert come once the home is theirs.
      .filter((job) => lease.receivedAt !== null || job === 'notice' || job === 'pack')
      .map((job) => ({ job, due: jobDue(job, lease.terms.startDate) })),
  };
}

/** Money to go back for a lease that came to nothing: null once it has. */
export async function toSendBackIn(
  tx: Tx,
  lettingId: string,
): Promise<{ leaseId: string; who: string[]; cents: number } | null> {
  const lease = await owedBackIn(tx, lettingId);
  if (!lease) return null;
  const application = await applicationIn(tx, lease.applicationId);
  const adults = application ? await adultsIn(tx, application) : [];
  return {
    leaseId: lease.id,
    who: adults.map((each) => each.fullName),
    cents: paidCents(lease),
  };
}

/** What the RTB's registration asks, in its order. `value` is null where Gaff was never told. */
export interface RegistrationAnswers {
  home: AnsweringHome;
  due: string;
  isDone: boolean;
  groups: Array<{
    heading: 'home' | 'tenancy' | 'landlord' | 'agent' | 'tenant';
    rows: Array<{ ask: RegistrationAsk; value: string | null }>;
  }>;
}
export type RegistrationAsk =
  | 'address'
  | 'bedrooms'
  | 'floor'
  | 'ber'
  | 'lastNumber'
  | 'start'
  | 'term'
  | 'rent'
  | 'deposit'
  | 'lastRent'
  | 'lastSetOn'
  | 'name'
  | 'postal'
  | 'email'
  | 'phone'
  | 'licence'
  | 'pps';

export async function registrationFor(
  member: Member,
  lettingId: string,
  say: {
    money: (cents: number) => string;
    date: (date: string) => string;
    months: (months: number) => string;
  },
): Promise<RegistrationAnswers | null> {
  if (!isId(lettingId)) return null;
  return withOrg(member.organisationId, async (tx) => {
    const home = await answeringHomeIn(tx, lettingId);
    const open = home ? await openLeaseIn(tx, lettingId) : null;
    if (!home || !open?.lease.receivedAt) return null;
    const { lease, signers } = open;
    const [organisation] = await tx
      .select()
      .from(organisations)
      .where(eq(organisations.id, home.organisationId));
    const [letting] = await tx
      .select({ bedrooms: lettings.bedrooms })
      .from(lettings)
      .where(eq(lettings.id, lettingId));
    const application = await applicationIn(tx, lease.applicationId);
    const adults = application ? await adultsIn(tx, application) : [];
    const owners = home.from.owner
      ? [
          {
            name: signers.find((each) => each.party === 'landlord')?.name ?? home.from.name,
            address: organisation?.postalAddress ?? null,
            email: signers.find((each) => each.party === 'landlord')?.email ?? null,
          },
        ]
      : await ownersOfIn(tx, lettingId);
    return {
      home,
      due: jobDue('register', lease.terms.startDate),
      isDone: lease.registeredAt !== null,
      groups: [
        {
          heading: 'home',
          rows: [
            { ask: 'address', value: home.home.address },
            { ask: 'bedrooms', value: letting?.bedrooms ? String(letting.bedrooms) : null },
            { ask: 'floor', value: null },
            { ask: 'ber', value: home.home.berRating },
            { ask: 'lastNumber', value: lease.lastRegistration },
          ],
        },
        {
          heading: 'tenancy',
          rows: [
            { ask: 'start', value: say.date(lease.terms.startDate) },
            { ask: 'term', value: say.months(lease.terms.months) },
            { ask: 'rent', value: say.money(lease.terms.rentCents) },
            { ask: 'deposit', value: say.money(lease.terms.depositCents) },
            ...(lease.lastRentCents && lease.lastRentSetOn
              ? ([
                  { ask: 'lastRent', value: say.money(lease.lastRentCents) },
                  { ask: 'lastSetOn', value: say.date(lease.lastRentSetOn) },
                ] as const)
              : []),
          ],
        },
        ...owners.map((owner) => ({
          heading: 'landlord' as const,
          rows: [
            { ask: 'name' as const, value: owner.name },
            { ask: 'postal' as const, value: owner.address },
            { ask: 'email' as const, value: owner.email },
            { ask: 'pps' as const, value: null },
          ],
        })),
        ...(home.from.owner
          ? []
          : [
              {
                heading: 'agent' as const,
                rows: [
                  { ask: 'name' as const, value: home.from.name },
                  { ask: 'licence' as const, value: home.from.licence },
                  { ask: 'phone' as const, value: home.from.phone },
                ],
              },
            ]),
        ...signers
          .filter((each) => each.party === 'renter')
          .map((signer) => ({
            heading: 'tenant' as const,
            rows: [
              { ask: 'name' as const, value: signer.name },
              {
                ask: 'phone' as const,
                value:
                  adults.find((each) => each.memberId === signer.memberId)?.memberId === null
                    ? (application?.phone ?? null)
                    : null,
              },
              { ask: 'email' as const, value: signer.email },
              { ask: 'pps' as const, value: null },
            ],
          })),
      ],
    };
  });
}

const ownersOfIn = (tx: Tx, lettingId: string) =>
  tx
    .select({ name: landlords.name, address: landlords.address, email: landlords.email })
    .from(homeLandlords)
    .innerJoin(landlords, eq(landlords.id, homeLandlords.landlordId))
    .where(eq(homeLandlords.lettingId, lettingId))
    .orderBy(asc(homeLandlords.createdAt), asc(homeLandlords.id));

/* ------------------------------------------------------------------------- a renter ------ */

export interface RenterLease {
  id: string;
  standing: LeaseStanding;
  terms: LeaseTerms;
  onPaper: boolean;
  /** As the lease has it, for "Sign as Ana Silva". */
  signAs: string;
  allSigned: boolean;
  /** Who has signed already, for a partner signing second. */
  hasSigned: string[];
  document: LeaseDocument | null;
  reference: string;
  leftCents: number;
  hasPart: boolean;
  /** Papers they can open now. */
  papers: Array<'signed' | 'notice' | PrintOut>;
  contents: string | null;
  runs: string | null;
  hasKeys: boolean;
}

const signerFor = (signers: readonly LeaseSigner[], { member }: PageHolder) =>
  signers.find((each) => each.party === 'renter' && each.memberId === (member?.id ?? null)) ?? null;

export async function renterLeaseIn(tx: Tx, holder: PageHolder): Promise<RenterLease | null> {
  const open = await openLeaseIn(tx, holder.application.lettingId);
  if (open?.lease.applicationId !== holder.application.id) return null;
  const { lease, signers } = open;
  const mine = signerFor(signers, holder);
  if (!mine) return null;
  const files = (await filesIn(tx, lease.id)).map((each) => each.kind);
  return {
    id: lease.id,
    standing: leaseStanding({ ...lease, signers }, mine.id, irishToday()),
    terms: lease.terms,
    onPaper: lease.onPaper,
    signAs: mine.name,
    allSigned: lease.signedAt !== null,
    hasSigned: signers.filter((each) => each.signedAt && each.id !== mine.id).map((s) => s.name),
    document: lease.document,
    reference: lease.paymentReference,
    leftCents: leftToPayCents(lease.terms, lease.arrivedCents),
    hasPart: lease.arrivedCents > 0,
    papers: [
      ...(files.includes('signed') ? (['signed'] as const) : []),
      ...(lease.noticeAt ? (['notice'] as const) : []),
      ...files.filter((kind) => kind !== 'signed').filter(() => lease.noticeAt !== null),
    ],
    contents: lease.receivedAt ? lease.contents : null,
    runs: lease.receivedAt ? lease.runs : null,
    hasKeys: lease.keysAt !== null,
  };
}

/**
 * Where to send the money: shown on their page behind its six-digit code, and nowhere else. If
 * it changed since they were asked to pay, they ring first and it isn't shown.
 */
export type PayInto =
  | { ok: true; name: string; iban: string; phone: string | null }
  | { ok: false; ring: string | null };

export async function payIntoIn(tx: Tx, holder: PageHolder): Promise<PayInto | null> {
  const open = await openLeaseIn(tx, holder.application.lettingId);
  if (open?.lease.applicationId !== holder.application.id) return null;
  if (open.lease.status !== 'signed' || open.lease.receivedAt) return null;
  const [organisation] = await tx
    .select()
    .from(organisations)
    .where(eq(organisations.id, open.lease.organisationId));
  const phone = organisation?.phone ?? null;
  if (!organisation?.paymentIban || !organisation.paymentAccountName) return null;
  if (mustRingFirst(open.lease, organisation.paymentAccountChangedAt)) {
    return { ok: false, ring: phone };
  }
  return {
    ok: true,
    name: organisation.paymentAccountName,
    iban: formatIban(organisation.paymentIban),
    phone,
  };
}

/* ----------------------------------------------------------------------- a landlord ------ */

export interface LandlordLease {
  id: string;
  terms: LeaseTerms;
  onPaper: boolean;
  renters: string[];
  /** Every renter has signed. */
  isTurn: boolean;
  /** Who it's waiting for, before their turn or after. */
  next: string[];
  /** They're on it. Where the agent signs for them, they only see how it stands. */
  signAs: string | null;
  hasSigned: boolean;
  allSigned: boolean;
  document: LeaseDocument | null;
  hasCopy: boolean;
  isPaid: boolean;
}

export async function landlordLeaseIn(
  tx: Tx,
  lettingId: string,
  landlordId: string,
): Promise<LandlordLease | null> {
  const open = await openLeaseIn(tx, lettingId);
  if (!open) return null;
  const { lease, signers } = open;
  const mine = signers.find((each) => each.landlordId === landlordId) ?? null;
  return {
    id: lease.id,
    terms: lease.terms,
    onPaper: lease.onPaper,
    renters: signers.filter((each) => each.party === 'renter').map((each) => each.name),
    isTurn: mine !== null && isTurn(mine, signers),
    next: signers.filter((each) => isTurn(each, signers)).map((each) => each.name),
    signAs: mine?.name ?? null,
    hasSigned: mine?.signedAt != null,
    allSigned: lease.signedAt !== null,
    document: lease.document,
    hasCopy: (await filesIn(tx, lease.id)).some((each) => each.kind === 'signed'),
    isPaid: lease.receivedAt !== null,
  };
}

/* ------------------------------------------------------------------ opening a paper ------ */

/** `unsigned`: to print and sign by hand. `notice`: made from what's kept, as it's opened. */
export const leasePapers = [
  'signed',
  'unsigned',
  'notice',
  'calculator',
  'comparables',
  'form',
] as const;
export type LeasePaper = (typeof leasePapers)[number];
export type LeaseFile = { bytes: Buffer; contentType: string };

type Opener =
  | { type: 'person'; userId: string }
  | { type: 'renter'; applicationId: string }
  | { type: 'landlord'; landlordId: string };

async function paperOf(
  organisationId: string,
  kind: LeasePaper,
  find: (tx: Tx) => Promise<{ open: OpenLease; by: Opener } | null>,
): Promise<LeaseFile | null> {
  const found = await withOrg(organisationId, async (tx) => {
    const seen = await find(tx);
    if (!seen) return null;
    const { lease } = seen.open;
    const made = await madeIn(tx, seen.open, kind);
    const kept = (await filesIn(tx, lease.id)).find((each) => each.kind === kind);
    if (!made && !kept) return null;
    await recordEvent(tx, {
      organisationId,
      lettingId: lease.lettingId,
      actor: seen.by,
      type: 'lease.opened',
      subject: { type: 'lease', id: lease.id },
      data: { leaseId: lease.id, kind },
    });
    return { made, kept };
  });
  if (!found) return null;
  if (found.made) return { bytes: found.made, contentType: 'application/pdf' };
  const bytes = found.kept ? await readFile(found.kept.storageKey) : null;
  return bytes ? { bytes, contentType: found.kept!.contentType } : null;
}

async function madeIn(tx: Tx, open: OpenLease, kind: LeasePaper): Promise<Buffer | null> {
  const { lease, signers } = open;
  if (kind === 'unsigned') {
    if (!lease.document) return null;
    const lines = signers.map((each) => `${each.name}: ______________________   Date: __________`);
    return plainPdf(lease.document.title, [
      ...lease.document.sections,
      { heading: 'Signed', paragraphs: lines },
    ]);
  }
  if (kind !== 'notice' || !lease.noticeAt) return null;
  const home = await answeringHomeIn(tx, lease.lettingId);
  const notice = rentNotice({
    address: home!.home.address,
    landlords: home!.from.owner
      ? signers.filter((each) => each.party === 'landlord').map((each) => each.name)
      : (await ownersOfIn(tx, lease.lettingId)).map((each) => each.name),
    agent: home!.from.owner ? null : home!.from.name,
    tenants: signers.filter((each) => each.party === 'renter').map((each) => each.name),
    rentCents: lease.terms.rentCents,
    startDate: lease.terms.startDate,
    last: lastOf(lease),
    ending: lease.lastEnding,
    lastRegistration: lease.lastRegistration,
  });
  return plainPdf(notice.title, notice.sections);
}

const lastOf = (lease: Lease) =>
  lease.lastRentCents && lease.lastRentSetOn
    ? { rentCents: lease.lastRentCents, setOn: lease.lastRentSetOn }
    : null;

export async function paperForTeam(
  member: Member,
  lettingId: string,
  kind: LeasePaper,
): Promise<LeaseFile | null> {
  if (!isId(lettingId)) return null;
  return paperOf(member.organisationId, kind, async (tx) => {
    const open = await openLeaseIn(tx, lettingId);
    return open && { open, by: { type: 'person', userId: member.userId } };
  });
}

/** A renter, past their code (the route checks that). Only papers their page lists. */
export async function leasePaperForRenter(
  token: string,
  kind: LeasePaper,
): Promise<LeaseFile | null> {
  const link = await openRenterLink(token);
  if (!link) return null;
  return paperOf(link.organisationId, kind, async (tx) => {
    const holder = await holderOfIn(tx, link);
    const seen = holder ? await renterLeaseIn(tx, holder) : null;
    if (!holder || !seen) return null;
    if (kind !== 'unsigned' && !seen.papers.includes(kind)) return null;
    const open = await openLeaseIn(tx, holder.application.lettingId);
    return open && { open, by: { type: 'renter', applicationId: holder.application.id } };
  });
}

/** A landlord, past their code: the lease, and nothing about how the rent was worked out. */
export async function leasePaperForLandlord(
  token: string,
  kind: LeasePaper,
): Promise<LeaseFile | null> {
  const visit = await landlordVisitFrom(token);
  if (!visit || (kind !== 'signed' && kind !== 'unsigned')) return null;
  return paperOf(visit.organisationId, kind, async (tx) => {
    const open = await openLeaseIn(tx, visit.lettingId);
    return open && { open, by: { type: 'landlord', landlordId: visit.landlordId } };
  });
}
