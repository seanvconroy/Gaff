import { and, asc, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db, withOrg } from '@/db/client';
import {
  accessLinks,
  applications,
  decisions,
  events,
  inboundEmails,
  homeLandlords,
  landlords,
  lettings,
  messages,
  organisations,
  tenancySignatures,
  householdMembers,
} from '@/db/schema';
import { createAccessLink } from '@/server/access/links';
import { dashboardFor } from '@/server/dashboard/dashboard';
import { landlordVisitFrom } from '@/server/decisions/landlord-visit';
import { recordDecision, recordLandlordDecision } from '@/server/decisions/record-decision';
import { myHomes, setAnswering } from '@/server/home-cards/cards';
import { onNewLetting, switchOffNewLetting, switchOnNewLetting } from '@/server/home-cards/staff';
import type { Staff } from '@/server/auth/staff';
import { processInboundEmail } from '@/server/enquiries/process';
import { receiveInboundEmail } from '@/server/enquiries/receive';
import { publicHomesForSearch } from '@/server/homes/public-homes';
import {
  addHouseholdMemberIn,
  householdOf,
  removeHouseholdMemberIn,
} from '@/server/household/household';
import { inboxFor } from '@/server/inbox/queries';
import { getLetting, listLettings } from '@/server/lettings/queries';
import { startTakingEnquiries } from '@/server/lettings/go-live';
import { sweepPersonalData } from '@/server/retention/sweep';
import { calendarFor } from '@/server/viewings/calendar';
import { daftEnquiry, daftEnquiryAsSent } from '../fixtures/emails';
import {
  aLiveLetting,
  createTestMember,
  databaseError,
  deliverEmail,
  type Member,
  queuedJobs,
} from './helpers';

/** A member whose organisation is on the new letting side. */
async function onTheNewSide(): Promise<Member> {
  const member = await createTestMember();
  await db()
    .update(organisations)
    .set({ newLettingSince: new Date() })
    .where(eq(organisations.id, member.organisationId));
  return member;
}

const homesOf = (member: Member) =>
  withOrg(member.organisationId, (tx) => tx.select().from(lettings));

/** The same enquiry from somebody else. */
const from = (name: string, email: string, sent = daftEnquiryAsSent) => ({
  ...sent,
  text: sent.text
    .replace('First name: Priya', `First name: ${name}`)
    .replaceAll('priya.nair@example.ie', email)
    .replaceAll('0871234567', '0867654321'),
});

async function aHome(member: Member) {
  const outcome = await deliverEmail(member, daftEnquiryAsSent);
  if (outcome.kind !== 'enquiry') throw new Error(`expected an enquiry, got ${outcome.kind}`);
  return outcome;
}

describe('A home starts from its first enquiry', () => {
  it('has its address, its rent and its advert, and a card that asks one thing', async () => {
    const member = await onTheNewSide();
    const { lettingId } = await aHome(member);
    const homes = await homesOf(member);
    expect(homes).toHaveLength(1);
    expect(homes[0]).toMatchObject({
      id: lettingId,
      origin: 'enquiry',
      answering: 'waiting',
      addressLine1: 'Apartment 9, Linden Court',
      area: 'Dublin 8',
      monthlyRentCents: 240_000,
      daftUrl:
        'https://www.daft.ie/for-rent/apartment-9-linden-court-linden-court-dublin-8-dublin-8/7654321',
      status: 'draft',
      onGaff: false,
      bedrooms: null,
      propertyType: null,
      availableFrom: null,
      leadUserId: member.userId,
    });
    expect((await myHomes(member)).cards).toEqual([
      expect.objectContaining({
        id: lettingId,
        address: 'Apartment 9, Linden Court',
        title: 'Priya just asked about this home',
        primary: 'switch_on',
        mayAct: true,
      }),
    ]);
  });

  it('sends nothing to anyone until someone says yes', async () => {
    const member = await onTheNewSide();
    await aHome(member);
    const said = await withOrg(member.organisationId, (tx) => tx.select().from(messages));
    expect(said.map((message) => message.direction)).toEqual(['inbound']);
    for (const task of ['send_message', 'draft_answers']) {
      const jobs = await queuedJobs(task);
      expect(jobs.filter((job) => job.organisationId === member.organisationId)).toEqual([]);
    }
  });

  it('can never be public: not in search, and the database refuses it', async () => {
    const member = await onTheNewSide();
    const { lettingId } = await aHome(member);
    const found = await publicHomesForSearch();
    expect(JSON.stringify(found)).not.toContain('Linden Court');
    for (const change of [{ status: 'live' as const }, { onGaff: true }]) {
      const refused = await databaseError(
        withOrg(member.organisationId, (tx) =>
          tx.update(lettings).set(change).where(eq(lettings.id, lettingId)),
        ),
      );
      expect(refused).toMatch(/lettings_(from_enquiry_not_listed|facts_unless_from_enquiry)/);
    }
    // And no old screen can decide anything on it, whichever way it asks.
    await expect(
      withOrg(member.organisationId, (tx) =>
        recordDecision(tx, { member, kind: 'choose_applicants', lettingId, basis: {} }),
      ),
    ).rejects.toThrow('We couldn’t find that letting.');
    await expect(startTakingEnquiries(member, lettingId)).rejects.toThrow(
      'We couldn’t find that letting.',
    );
  });

  it('is one home however many people ask, even two at the same moment', async () => {
    const member = await onTheNewSide();
    const [organisation] = await db()
      .select({ slug: organisations.inboundSlug })
      .from(organisations)
      .where(eq(organisations.id, member.organisationId));
    for (const email of [daftEnquiryAsSent, from('Tom', 'tom@example.ie')]) {
      await receiveInboundEmail({
        ...email,
        provider: 'dev',
        senderProven: true,
        providerMessageId: crypto.randomUUID(),
        recipient: `${organisation!.slug}@in.gaff.test`,
        receivedAt: new Date(),
      });
    }
    const waiting = await withOrg(member.organisationId, (tx) =>
      tx.select({ id: inboundEmails.id }).from(inboundEmails),
    );
    await Promise.all(
      waiting.map(({ id }) =>
        processInboundEmail({ organisationId: member.organisationId, inboundEmailId: id }),
      ),
    );
    expect(await homesOf(member)).toHaveLength(1);
    const { cards } = await myHomes(member);
    expect(cards[0]!.title).toMatch(/^(Priya|Tom) and 1 other asked about this home$/);
  });

  it('is its own home when another flat in the building is asked about', async () => {
    const member = await onTheNewSide();
    await aHome(member);
    const other = {
      ...daftEnquiryAsSent,
      subject: daftEnquiryAsSent.subject.replace('Apartment 9', 'Apartment 19'),
      text: daftEnquiryAsSent.text
        .replaceAll('Apartment 9', 'Apartment 19')
        .replaceAll('7654321', '7654399'),
    };
    await deliverEmail(member, other);
    expect((await homesOf(member)).map((home) => home.addressLine1).sort()).toEqual([
      'Apartment 19, Linden Court',
      'Apartment 9, Linden Court',
    ]);
  });

  it('never comes from an email that only says it’s from Daft', async () => {
    const member = await onTheNewSide();
    const outcome = await deliverEmail(member, { ...daftEnquiryAsSent, senderProven: false });
    expect(outcome.kind).toBe('needs_attention');
    expect(await homesOf(member)).toEqual([]);
    expect(await myHomes(member)).toMatchObject({ cards: [], unplaced: 1 });
  });

  it('isn’t made for an organisation that hasn’t been switched on', async () => {
    const member = await createTestMember();
    expect((await deliverEmail(member, daftEnquiryAsSent)).kind).toBe('needs_attention');
    expect(await homesOf(member)).toEqual([]);
  });

  it('shows on none of the old screens, and a home someone added still gets its enquiries', async () => {
    const member = await onTheNewSide();
    const { lettingId } = await aHome(member);
    const added = await aLiveLetting(member);
    // Live before the new letting side was switched on, so its letting is still on the old one.
    await withOrg(member.organisationId, (tx) =>
      tx.update(lettings).set({ answering: null }).where(eq(lettings.id, added.lettingId)),
    );
    expect((await deliverEmail(member, daftEnquiry)).kind).toBe('enquiry');
    expect((await listLettings(member)).map((home) => home.id)).toEqual([added.lettingId]);
    expect(await getLetting(member, lettingId)).toBeNull();
    const seen = JSON.stringify([
      await dashboardFor(member),
      [...(await inboxFor(member)).conversations],
      await calendarFor(member, {
        from: new Date(),
        to: new Date(Date.now() + 30 * 86_400_000),
      }),
    ]);
    expect(seen).not.toContain(lettingId);
    expect(seen).not.toContain('Priya');
    expect(await myHomes(member)).toMatchObject({ cards: [{ id: lettingId }], addedHomes: 1 });
  });
});

describe('Gaff’s team switch the new letting side on', () => {
  it('for everything one person lets, by their email, and off again with their homes kept', async () => {
    const member = await createTestMember();
    const staff = { userId: member.userId } as Staff;
    await expect(switchOnNewLetting(staff, 'nobody@example.ie')).rejects.toThrow(
      'Nobody lets homes with that email.',
    );
    await switchOnNewLetting(staff, ` ${member.email.toUpperCase()} `);
    const ids = async () => (await onNewLetting(staff)).map((each) => each.organisationId);
    expect(await ids()).toContain(member.organisationId);
    const { lettingId } = await aHome(member);

    await switchOffNewLetting(staff, member.organisationId);
    expect(await ids()).not.toContain(member.organisationId);
    expect((await homesOf(member)).map((home) => home.id)).toEqual([lettingId]);
    const log = await withOrg(member.organisationId, (tx) =>
      tx
        .select({ data: events.data, actorType: events.actorType })
        .from(events)
        .where(eq(events.type, 'organisation.new_letting_set'))
        .orderBy(asc(events.id)),
    );
    expect(log).toEqual([
      { data: { on: true }, actorType: 'staff' },
      { data: { on: false }, actorType: 'staff' },
    ]);
  });
});

describe('Gaff answers for a home only once someone says so', () => {
  it('is switched on and off, each on the record, and only by the home’s own people', async () => {
    const member = await onTheNewSide();
    const { lettingId } = await aHome(member);
    await setAnswering(member, lettingId, 'on');
    await setAnswering(member, lettingId, 'on');
    await setAnswering(member, lettingId, 'off');
    const log = await withOrg(member.organisationId, (tx) =>
      tx
        .select({ data: events.data, actorId: events.actorId })
        .from(events)
        .where(and(eq(events.lettingId, lettingId), eq(events.type, 'letting.answering_changed')))
        .orderBy(asc(events.id)),
    );
    expect(log).toEqual([
      { data: { answering: 'on' }, actorId: member.userId },
      { data: { answering: 'off' }, actorId: member.userId },
    ]);
    const stranger = await onTheNewSide();
    await expect(setAnswering(stranger, lettingId, 'on')).rejects.toThrow(
      'We couldn’t find that home.',
    );
  });
});

describe('A household is the people renting together', () => {
  it('adds and removes adults, and deletes their details with the application’s', async () => {
    const member = await onTheNewSide();
    const { applicationId } = await aHome(member);
    const org = <T>(work: Parameters<typeof withOrg<T>>[1]) => withOrg(member.organisationId, work);
    const tom = { fullName: 'Tom Walsh', email: 'Tom@example.ie' };
    const { memberId } = await org((tx) => addHouseholdMemberIn(tx, applicationId, tom));
    // Added twice is added once.
    expect(await org((tx) => addHouseholdMemberIn(tx, applicationId, tom))).toEqual({ memberId });
    await expect(
      org((tx) =>
        addHouseholdMemberIn(tx, applicationId, { fullName: 'P', email: 'priya.nair@example.ie' }),
      ),
    ).rejects.toThrow('That’s your own email.');
    expect(await org((tx) => householdOf(tx, applicationId))).toMatchObject([
      { id: memberId, fullName: 'Tom Walsh' },
    ]);
    await org((tx) => removeHouseholdMemberIn(tx, applicationId, memberId));
    expect(await org((tx) => householdOf(tx, applicationId))).toEqual([]);

    await sweepPersonalData(new Date(Date.now() + 400 * 86_400_000), member.organisationId);
    const [left] = await org((tx) => tx.select().from(householdMembers));
    expect(left).toMatchObject({ fullName: 'Deleted', phone: null });
    expect(JSON.stringify(left)).not.toMatch(/tom/i);
    const [application] = await org((tx) => tx.select().from(applications));
    expect(application!.fullName).toBe('Deleted');
    expect(await org((tx) => tx.select().from(tenancySignatures))).toEqual([]);
  });
});

describe('A landlord’s choice on their own link is theirs (rule 1)', () => {
  async function aChoice() {
    const member = await onTheNewSide();
    const { lettingId } = await aHome(member);
    const { token, landlordId } = await withOrg(member.organisationId, async (tx) => {
      const [landlord] = await tx
        .insert(landlords)
        .values({
          organisationId: member.organisationId,
          name: 'Test Landlord',
          email: 'landlord@example.ie',
        })
        .returning({ id: landlords.id });
      await tx.update(lettings).set({ landlordId: landlord!.id }).where(eq(lettings.id, lettingId));
      const [owns] = await tx
        .insert(homeLandlords)
        .values({ organisationId: member.organisationId, lettingId, landlordId: landlord!.id })
        .returning({ id: homeLandlords.id });
      return {
        landlordId: landlord!.id,
        token: await createAccessLink(tx, {
          organisationId: member.organisationId,
          purpose: 'landlord_choice',
          subjectId: owns!.id,
        }),
      };
    });
    return { member, lettingId, landlordId, token };
  }

  it('is recorded as the landlord’s, never the agent’s', async () => {
    const { member, lettingId, landlordId, token } = await aChoice();
    const visit = await landlordVisitFrom(token);
    const decision = await withOrg(member.organisationId, (tx) =>
      recordLandlordDecision(tx, { visit: visit!, kind: 'choose_applicants', basis: {} }),
    );
    expect(decision).toMatchObject({ lettingId, decidedBy: { type: 'landlord', landlordId } });
    const [row] = await withOrg(member.organisationId, (tx) => tx.select().from(decisions));
    expect(row).toMatchObject({ decidedBy: null, decidedByLandlordId: landlordId });
  });

  it('needs their choice link, and is refused the moment that link is stopped', async () => {
    const { member, lettingId, token } = await aChoice();
    const following = await withOrg(member.organisationId, (tx) =>
      createAccessLink(tx, {
        organisationId: member.organisationId,
        purpose: 'landlord',
        subjectId: lettingId,
      }),
    );
    expect(await landlordVisitFrom(following)).toBeNull();
    const visit = await landlordVisitFrom(token);
    await withOrg(member.organisationId, (tx) =>
      tx.update(accessLinks).set({ revokedAt: new Date() }),
    );
    await expect(
      withOrg(member.organisationId, (tx) =>
        recordLandlordDecision(tx, { visit: visit!, kind: 'choose_applicants', basis: {} }),
      ),
    ).rejects.toThrow('This link has stopped working.');
  });

  it('a decision always has exactly one person behind it', async () => {
    const { member, lettingId } = await aChoice();
    const refused = await databaseError(
      withOrg(member.organisationId, (tx) =>
        tx.insert(decisions).values({
          organisationId: member.organisationId,
          lettingId,
          kind: 'choose_applicants',
          basis: {},
        }),
      ),
    );
    expect(refused).toMatch(/decisions_one_decider/);
  });
});
