import { and, asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, withOrg } from '@/db/client';
import {
  applications,
  developments,
  lettings,
  messages,
  operatorQuestions,
  organisations,
  waitingEnquiries,
} from '@/db/schema';
import { draftAnswersFor } from '@/server/answers/draft';
import { answeringHomeIn, shownToIn } from '@/server/answering/home';
import { homePageFor, homePageOf } from '@/server/answering/page';
import { factsOfHomeIn } from '@/server/answering/questions';
import { dashboardFor } from '@/server/dashboard/dashboard';
import { askToView, type AskingPerson, sendWaitingReply } from '@/server/enquiries/ask-to-view';
import { myHomes, setAnswering } from '@/server/home-cards/cards';
import { moveQuietHomesIn } from '@/server/home-cards/listed';
import { publicHomePage } from '@/server/homes/public-homes';
import { closeLetting } from '@/server/lettings/close';
import { confirmStillAvailable } from '@/server/lettings/freshness';
import { addPhoto } from '@/server/lettings/photos';
import { assertMayActOn } from '@/server/team/permissions';
import { daftEnquiryAsSent } from '../fixtures/emails';
import { aPng } from '../fixtures/photos';
import {
  aLiveLetting,
  createTestMember,
  createTestPerson,
  deliverEmail,
  type Member,
  queuedJobs,
} from './helpers';

const DAY = 86_400_000;
const advert = (id: string) => `https://www.daft.ie/for-rent/apartment-9-linden-court/${id}`;
const uniqueEmail = (name: string) => `${name}.${crypto.randomUUID().slice(0, 8)}@example.ie`;

describe('A home listed on Gaff, on the new letting side', () => {
  let member: Member;
  let lettingId: string;
  let ref: string;

  const inOrg = <T>(work: Parameters<typeof withOrg<T>>[1]) => withOrg(member.organisationId, work);
  const theHome = async () =>
    (await inOrg((tx) => tx.select().from(lettings).where(eq(lettings.id, lettingId))))[0]!;
  const applicationsHere = () =>
    inOrg((tx) =>
      tx
        .select()
        .from(applications)
        .where(eq(applications.lettingId, lettingId))
        .orderBy(asc(applications.firstEnquiredAt)),
    );
  const lettersTo = (applicationId: string) =>
    inOrg((tx) =>
      tx
        .select()
        .from(messages)
        .where(and(eq(messages.applicationId, applicationId), eq(messages.direction, 'outbound')))
        .orderBy(asc(messages.createdAt)),
    );
  /** An enquiry from Daft about its advert there. */
  async function fromDaft(id: string, ad = '7654321') {
    const text = daftEnquiryAsSent.text.replaceAll('7654321', ad);
    const held = await deliverEmail(member, { ...daftEnquiryAsSent, text });
    if (!('applicationId' in held)) throw new Error('not placed');
    return held.lettingId === id ? held : Promise.reject(new Error('another home'));
  }
  const card = async () => (await myHomes(member)).cards.find((each) => each.id === lettingId);

  async function aSignedInRenter(): Promise<AskingPerson> {
    const person = await createTestPerson();
    return { userId: person.id, name: 'Aoife Byrne', email: person.email, emailVerified: true };
  }

  const says = (extra: Record<string, string> = {}) => ({
    fullName: 'Aoife Byrne',
    occupants: '2',
    hasPets: 'no',
    ...extra,
  });

  beforeEach(async () => {
    member = await createTestMember();
    await db()
      .update(organisations)
      .set({ newLettingSince: new Date() })
      .where(eq(organisations.id, member.organisationId));
    ({ lettingId } = await aLiveLetting(member, { daftUrl: advert('7654321'), parking: 'space' }));
    await addPhoto(member, lettingId, aPng([36, 99, 168]));
    ref = (await theHome()).publicRef;
  });

  it('publishing it switches Gaff on, and gives it a card in place of the old screens', async () => {
    expect((await theHome()).answering).toBe('on');
    expect(await card()).toMatchObject({
      pill: 'Answering',
      title: 'Gaff is answering for this home',
      isListed: true,
      needsYou: false,
    });
    const dashboard = await dashboardFor(member);
    expect(dashboard.lettings.map((home) => home.id)).not.toContain(lettingId);
    expect(dashboard.everyone.filter((item) => 'lettingId' in item)).toEqual([]);
    await expect(inOrg((tx) => assertMayActOn(tx, member, lettingId))).rejects.toThrow();
    await expect(
      inOrg((tx) => assertMayActOn(tx, member, lettingId, 'listing')),
    ).resolves.not.toThrow();
  });

  it('a renter signed in asks once: one email back, with what Gaff knows answered in it', async () => {
    const at = new Date(Date.now() - 5000);
    const sent = await askToView(
      ref,
      says({ question: 'Is there parking?' }),
      await aSignedInRenter(),
      at,
    );
    expect(sent).toMatchObject({ ok: true, waiting: false });
    const [renter] = await applicationsHere();
    expect(renter!.askedToViewAt).toEqual(at);
    expect(renter!.answers).toMatchObject({ occupants: 2, hasPets: false });
    const letters = await lettersTo(renter!.id);
    expect(letters).toHaveLength(1);
    expect(letters[0]!.kind).toBe('first_letter');
    expect(letters[0]!.body).toContain('I’m Gaff, an AI assistant answering for');
    expect(letters[0]!.letter).toMatchObject({
      heading: 'You’ve asked to view',
      answers: [{ question: 'Is there parking?', answer: 'Yes, there is.' }],
      button: { label: 'Answer it' },
    });
    expect(await card()).toMatchObject({
      needsYou: true,
      title: '1 person would like to see it',
      // It was given viewing times as it was listed.
      primary: 'see_who',
    });
  });

  it('what Gaff doesn’t know goes to the person letting it, and is asked of them once', async () => {
    await askToView(ref, says({ question: 'Who cuts the hedge?' }), await aSignedInRenter());
    const [renter] = await applicationsHere();
    const [asked] = await inOrg((tx) =>
      tx
        .select()
        .from(messages)
        .where(and(eq(messages.applicationId, renter!.id), eq(messages.direction, 'inbound'))),
    );
    expect(asked).toMatchObject({ channel: 'page', kind: 'question' });
    await draftAnswersFor({ organisationId: member.organisationId, messageId: asked!.id });
    await draftAnswersFor({ organisationId: member.organisationId, messageId: asked!.id });
    expect(await card()).toMatchObject({ title: 'Who cuts the hedge?', needsYou: true });
    expect((await lettersTo(renter!.id)).map((letter) => letter.kind)).toEqual([
      'first_letter',
      'question_answered',
    ]);
  });

  it('a typed email is confirmed first, and its link opens their own page', async () => {
    const email = uniqueEmail('aoife');
    const sent = await askToView(ref, { ...says({ question: 'Is there parking?' }), email }, null);
    expect(sent).toEqual({ ok: true, waiting: true });
    expect(await applicationsHere()).toEqual([]);
    const [waiting] = await inOrg((tx) =>
      tx.select().from(waitingEnquiries).where(eq(waitingEnquiries.email, email)),
    );
    expect(waiting!.replyLetter).toMatchObject({
      heading: 'Confirm your enquiry',
      button: { label: 'Confirm' },
    });
    // Somebody else may have typed it: nothing they wrote is sent to this address.
    expect(waiting!.replyBody).not.toContain('parking');
    await sendWaitingReply({
      organisationId: member.organisationId,
      waitingEnquiryId: waiting!.id,
    });
    const token = /\/r\/([A-Za-z0-9_-]{43})/.exec(waiting!.replyBody)![1]!;
    const page = await homePageFor(token);
    expect(page?.viewing?.standing.at).toBe('asked');
    const [renter] = await applicationsHere();
    expect(renter!.askedToViewAt).toEqual(waiting!.sentAt);
    expect((await lettersTo(renter!.id)).map((letter) => letter.kind)).toEqual(['first_letter']);
    // Opened again, it's the same page.
    expect((await homePageFor(token))?.application.id).toBe(renter!.id);
  });

  it('switched off it stays on Gaff, and who asks reaches whoever lets it by email', async () => {
    await setAnswering(member, lettingId, 'off');
    expect(await card()).toMatchObject({
      pill: 'Switched off',
      line: null,
      primary: 'switch_on',
      quiet: 'edit',
    });
    expect((await publicHomePage(ref))?.state).toBe('live');
    await askToView(ref, says({ question: 'Is there parking?' }), await aSignedInRenter());
    const [renter] = await applicationsHere();
    expect(await lettersTo(renter!.id)).toEqual([]);
    const jobs = (await queuedJobs('send_account_email')).filter(
      (job) => job.organisationId === member.organisationId && job.kind === 'enquiry_on_gaff',
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ applicationId: renter!.id });
    const asked = await inOrg((tx) =>
      tx.select().from(operatorQuestions).where(eq(operatorQuestions.lettingId, lettingId)),
    );
    expect(asked).toEqual([]);
  });

  it('an enquiry from Daft about it gets the same first letter as any other home', async () => {
    const home = await theHome();
    const outcome = await fromDaft(lettingId);
    if (!('applicationId' in outcome)) throw new Error('not placed');
    const [first] = await lettersTo(outcome.applicationId);
    expect(first).toMatchObject({ kind: 'first_letter' });
    expect(first!.letter!.home!.address).toContain(home.addressLine1);
  });

  it('a street kept back is told to a renter only once they have a viewing', async () => {
    await inOrg((tx) =>
      tx
        .update(lettings)
        .set({
          addressLine1: '12 Hidden Lane',
          area: 'Rathmines',
          moreFacts: {
            listing: {
              street: false,
              showPhone: false,
              depositCents: 0,
              pets: false,
              single: 0,
              double: 1,
              twin: 0,
              balcony: false,
            },
          },
        })
        .where(eq(lettings.id, lettingId)),
    );
    await askToView(ref, says(), await aSignedInRenter());
    const [renter] = await applicationsHere();
    const [letter] = await lettersTo(renter!.id);
    expect(`${letter!.subject} ${letter!.body}`).not.toContain('Hidden Lane');
    const shown = await inOrg(async (tx) => {
      const home = (await answeringHomeIn(tx, lettingId))!;
      const facts = await factsOfHomeIn(tx, home);
      return { home, toThem: await shownToIn(tx, home, renter!.id), facts };
    });
    expect(shown.home.fullAddress).toContain('12 Hidden Lane');
    expect(shown.toThem.address).not.toContain('Hidden Lane');
    expect(JSON.stringify(shown.facts)).not.toContain('Hidden Lane');
  });

  it('asks if it’s still available on its card, and answers whoever waited', async () => {
    await inOrg((tx) =>
      tx
        .update(lettings)
        .set({ freshnessAskedAt: new Date(Date.now() - 4 * DAY), staleAt: new Date() })
        .where(eq(lettings.id, lettingId)),
    );
    const outcome = await fromDaft(lettingId);
    if (!('applicationId' in outcome)) throw new Error('not placed');
    expect(await lettersTo(outcome.applicationId)).toEqual([]);
    expect(await card()).toMatchObject({
      pill: 'Off Gaff',
      title: 'Is it still available?',
      primary: 'still_available',
      quiet: 'its_let',
    });
    await confirmStillAvailable(member, lettingId);
    expect(await lettersTo(outcome.applicationId)).toHaveLength(1);
    expect((await card())?.title).not.toBe('Is it still available?');
  });

  it('hidden by Gaff’s team, nothing is sent and its card says so', async () => {
    await inOrg((tx) =>
      tx
        .update(lettings)
        .set({ hiddenAt: new Date(), hiddenStage: 'decided', hiddenReason: 'something_else' })
        .where(eq(lettings.id, lettingId)),
    );
    const outcome = await fromDaft(lettingId);
    if (!('applicationId' in outcome)) throw new Error('not placed');
    expect(await lettersTo(outcome.applicationId)).toEqual([]);
    expect(await card()).toMatchObject({ needsYou: true, primary: 'see_why', pill: 'Off Gaff' });
  });

  it('once the money is in it reads as let on Gaff, and nobody can ask', async () => {
    await inOrg((tx) =>
      tx.update(lettings).set({ letAt: new Date() }).where(eq(lettings.id, lettingId)),
    );
    expect((await publicHomePage(ref))?.state).toBe('let');
    expect(await askToView(ref, says(), await aSignedInRenter())).toEqual({
      ok: false,
      gone: true,
    });
  });

  it('can’t be closed under somebody who has been chosen, and can otherwise', async () => {
    await askToView(ref, says(), await aSignedInRenter());
    const [renter] = await applicationsHere();
    const offered = (status: 'offered' | 'enquired') =>
      inOrg((tx) => tx.update(applications).set({ status }).where(eq(applications.id, renter!.id)));
    await offered('offered');
    await expect(closeLetting(member, lettingId, 'withdrawn')).rejects.toThrow('has been chosen');
    await offered('enquired');
    const closed = await closeLetting(member, lettingId, 'withdrawn');
    expect(closed.told).toBe(1);
    expect((await theHome()).answering).toBe('off');
    const page = await homePageOf(member.organisationId, renter!.id);
    expect(page?.home).toMatchObject({ isClosed: true, isWithdrawn: true });
    expect(await card()).toBeUndefined();
    // Over, it's among the homes they've added, to let again.
    expect((await myHomes(member)).addedHomes).toBe(1);
    expect((await dashboardFor(member)).lettings.map((home) => home.id)).toContain(lettingId);
  });

  it('a development has one card, for whichever of its homes needs them next', async () => {
    const [second, third] = [await aLiveLetting(member), await aLiveLetting(member)];
    const [mill] = await inOrg((tx) =>
      tx
        .insert(developments)
        .values({
          organisationId: member.organisationId,
          name: 'The Mill',
          addressLine1: 'Mill Lane',
          area: 'Rathmines',
          county: 'Dublin',
          createdBy: member.userId,
        })
        .returning({ id: developments.id }),
    );
    for (const id of [lettingId, second!.lettingId, third!.lettingId]) {
      await inOrg((tx) =>
        tx.update(lettings).set({ developmentId: mill!.id }).where(eq(lettings.id, id)),
      );
    }
    await askToView(ref, says(), await aSignedInRenter());
    const { cards } = await myHomes(member);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      id: lettingId,
      needsYou: true,
      development: { id: mill!.id, homes: 3, othersNeedYou: 0 },
    });
    const all = await myHomes(member, new Date(), mill!.id);
    expect(all.development).toBe('The Mill');
    expect(all.cards).toHaveLength(3);
  });

  it('turned on for an organisation, its live homes nobody has asked about come over', async () => {
    const withRenters = (await aLiveLetting(member, { daftUrl: advert('7654399') })).lettingId;
    await inOrg((tx) => tx.update(lettings).set({ answering: null }));
    await fromDaft(withRenters, '7654399');
    await inOrg((tx) => moveQuietHomesIn(tx, { type: 'system' }));
    const homes = await inOrg((tx) =>
      tx.select({ id: lettings.id, answering: lettings.answering }).from(lettings),
    );
    expect(homes.find((home) => home.id === lettingId)?.answering).toBe('on');
    expect(homes.find((home) => home.id === withRenters)?.answering).toBeNull();
  });
});
