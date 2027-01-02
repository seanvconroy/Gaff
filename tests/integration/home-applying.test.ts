import { and, asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, withOrg } from '@/db/client';
import {
  applications,
  decisions,
  events,
  householdMembers,
  landlords,
  lettings,
  messages,
  organisations,
} from '@/db/schema';
import { irishInstant, irishToday } from '@/lib/format';
import { applyForHome, sayTogether, stayOnList, withdraw } from '@/server/applying/apply';
import { applicationsFor, landlordChoiceFor, sendToLandlord } from '@/server/applying/landlord';
import { chooseHousehold, chooseNobody, takeBackOffer } from '@/server/applying/offer';
import { askToView, homePageFor } from '@/server/answering/page';
import { acceptInvites } from '@/server/accounts/invites';
import { findMember } from '@/server/auth/member';
import { inviteColleagues } from '@/server/team/team';
import { landlordVisitFrom } from '@/server/decisions/landlord-visit';
import { myHomes, setAnswering } from '@/server/home-cards/cards';
import { inviteToView, markWhoCame } from '@/server/home-viewings/arrange';
import { bookTime } from '@/server/home-viewings/renter';
import { viewingsIn } from '@/server/home-viewings/state';
import { sweepPersonalData } from '@/server/retention/sweep';
import { daftEnquiryAsSent } from '../fixtures/emails';
import {
  createTestMember,
  createTestPerson,
  deliverEmail,
  type Member,
  tokenInMessage,
} from './helpers';

const DAY = 86_400_000;
const DECLAN = { name: 'Declan Byrne', email: 'declan@example.ie' };

interface Renter {
  id: string;
  token: string;
  email: string;
}

describe('Applying for a home from an enquiry, and choosing', () => {
  let member: Member;
  let lettingId: string;

  beforeEach(async () => {
    member = await createTestMember();
    await db()
      .update(organisations)
      .set({ newLettingSince: new Date() })
      .where(eq(organisations.id, member.organisationId));
  });

  async function enquires(name: string): Promise<Renter> {
    const email = `${name.toLowerCase()}@example.ie`;
    const phone = `0871${String([...name].reduce((n, c) => n * 7 + c.charCodeAt(0), 0) % 1e6).padStart(6, '0')}`;
    const outcome = await deliverEmail(member, {
      ...daftEnquiryAsSent,
      text: daftEnquiryAsSent.text
        .replace('First name: Priya', `First name: ${name}`)
        .replaceAll('priya.nair@example.ie', email)
        .replaceAll('0871234567', phone),
    });
    if (!('applicationId' in outcome)) throw new Error(`not placed: ${outcome.kind}`);
    lettingId = outcome.lettingId;
    await setAnswering(member, lettingId, 'on');
    const token = await tokenInMessage(member, outcome.applicationId, 'first_letter');
    return { id: outcome.applicationId, token, email };
  }

  /** People who have each asked, been invited, come along and been ticked as having come. */
  async function peopleCame(...names: string[]): Promise<Renter[]> {
    const renters: Renter[] = [];
    for (const name of names) {
      const renter = await enquires(name);
      await askToView(renter.token);
      renters.push(renter);
    }
    const ids = renters.map((each) => each.id);
    const date = irishToday(new Date(Date.now() + 3 * DAY));
    await inviteToView(member, lettingId, {
      shown: ids,
      mayView: ids,
      times: {
        startsAt: irishInstant(date, '10:00'),
        endsAt: irishInstant(date, '12:00'),
        slotMinutes: 20,
        atATime: 2,
      },
    });
    const { times } = await withOrg(member.organisationId, (tx) => viewingsIn(tx, lettingId));
    for (const [i, renter] of renters.entries()) {
      expect(await bookTime(renter.token, times[Math.floor(i / 2)]!.id)).toBe(true);
    }
    const after = new Date(Date.now() + 4 * DAY);
    await markWhoCame(member, lettingId, times[0]!.sessionId, ids, after);
    return renters;
  }

  const apply = (renter: Renter, others: Array<[string, string]> = [], words = '') =>
    applyForHome(renter.token, {
      others: others.map(([fullName, email]) => ({ fullName, email })),
      words,
    });
  const standing = async (renter: { token: string }) =>
    (await homePageFor(renter.token))!.applying.standing?.at ?? null;
  const letters = (where: Partial<{ id: string; to: string; kind: string }>) =>
    withOrg(member.organisationId, (tx) =>
      tx
        .select({ kind: messages.kind, to: messages.toAddress, body: messages.body })
        .from(messages)
        .where(
          and(
            eq(messages.direction, 'outbound'),
            where.id ? eq(messages.applicationId, where.id) : undefined,
            where.to ? eq(messages.toAddress, where.to) : undefined,
            where.kind ? eq(messages.kind, where.kind) : undefined,
          ),
        )
        .orderBy(asc(messages.createdAt)),
    );
  const linkIn = (body: string, kind: 'l' | 'r') =>
    new RegExp(`/${kind}/([^\\s/?]+)`).exec(body)![1]!;
  const landlordToken = async (email = DECLAN.email) =>
    linkIn((await letters({ to: email })).at(-1)!.body, 'l');
  /** Once the viewing is over. */
  const card = async () => (await myHomes(member, new Date(Date.now() + 4 * DAY))).cards[0]!;
  const everyone = async () =>
    (await applicationsFor(member, lettingId))!.households.map((each) => each.id);
  const asDeclan = async () => ({ visit: (await landlordVisitFrom(await landlordToken()))! });

  it('whoever came is asked to apply, and says only who is moving in', async () => {
    const [ana] = await peopleCame('Ana', 'Tom');
    expect((await letters({ kind: 'apply_invitation' })).map((each) => each.to)).toEqual([
      'ana@example.ie',
      'tom@example.ie',
    ]);
    expect(await card()).toMatchObject({ title: '2 people came', needsYou: false });
    await apply(ana!, [['Luís Costa', 'luis@example.ie']], 'We love the light.');
    // Pressed twice, it's sent once.
    await apply(ana!);
    expect(await standing(ana!)).toBe('applied');
    const received = await letters({ kind: 'application_received' });
    expect(received).toHaveLength(1);
    expect(received[0]!.body).toContain('We have your application with Luís.');
    // Luís has a page of his own, which says the same and holds nothing of Ana's.
    const [added] = await letters({ to: 'luis@example.ie' });
    const luis = { token: linkIn(added!.body, 'r') };
    expect(await homePageFor(luis.token)).toMatchObject({
      renter: 'Luís',
      applying: { standing: { at: 'applied' }, isMember: true, others: 'Ana' },
      answers: [],
      application: { email: '' },
    });
    const view = await applicationsFor(member, lettingId);
    expect(view!.households).toMatchObject([{ name: 'Ana and Luís', words: 'We love the light.' }]);
  });

  it('only somebody who came can apply', async () => {
    const renter = await enquires('Ana');
    await askToView(renter.token);
    await expect(apply(renter)).rejects.toThrow('You can’t apply');
  });

  it('a landlord chooses from a link, everyone else hears, and the record says it was theirs', async () => {
    const [ana, tom, zed] = await peopleCame('Ana', 'Tom', 'Zed');
    const late = await enquires('Lena');
    await askToView(late.token);
    await apply(ana!, [['Luís Costa', 'luis@example.ie']]);
    await apply(tom!);
    expect(await card()).toMatchObject({
      needsYou: true,
      title: '2 applications',
      primary: 'see_applications',
    });
    await sendToLandlord(member, lettingId, [DECLAN]);
    const [toDeclan] = await letters({ to: DECLAN.email });
    expect(toDeclan!.body).toContain('2 households have applied');
    // Nobody is named in an email about them.
    expect(toDeclan!.body).not.toContain('Ana');
    expect((await card()).title).toBe('1 person would like to see it');
    const page = await landlordChoiceFor(await landlordToken());
    expect(page).toMatchObject({ landlord: 'Declan', offered: null });
    expect(page!.households.map((each) => each.name)).toEqual(['Ana and Luís', 'Tom']);

    const shown = await everyone();
    await chooseHousehold(await asDeclan(), lettingId, { applicationId: ana!.id, shown });
    // The same press again changes nothing, and nobody else can be chosen over them.
    await chooseHousehold(await asDeclan(), lettingId, { applicationId: ana!.id, shown });
    await expect(
      chooseHousehold(await asDeclan(), lettingId, { applicationId: tom!.id, shown }),
    ).rejects.toThrow('already been chosen');

    const recorded = (
      await withOrg(member.organisationId, (tx) => tx.select().from(decisions))
    ).filter((each) => each.kind === 'choose_applicants');
    expect(recorded).toHaveLength(1);
    expect(recorded[0]!.decidedBy).toBeNull();
    expect(recorded[0]!.decidedByLandlordId).not.toBeNull();
    expect(recorded[0]!.basis).toMatchObject({ shown, chosen: ana!.id });

    expect(await standing(ana!)).toBe('offered');
    for (const other of [tom!, zed!, late]) {
      expect(await standing(other)).toBe('someone_else');
      expect(await letters({ id: other.id, kind: 'not_chosen' })).toHaveLength(1);
    }
    expect((await letters({ kind: 'offer' })).map((each) => each.to).sort()).toEqual([
      'ana@example.ie',
      'luis@example.ie',
    ]);
    expect((await landlordChoiceFor(await landlordToken()))!.offered!.name).toBe('Ana and Luís');
    expect(await card()).toMatchObject({
      title: 'It’s offered to Ana and Luís',
      quiet: 'see_checks',
    });
  });

  it('a second choice works after the first drops out, from those who stayed on the list', async () => {
    const [ana, tom, zed] = await peopleCame('Ana', 'Tom', 'Zed');
    await apply(ana!);
    await apply(tom!);
    await apply(zed!);
    await sendToLandlord(member, lettingId, [DECLAN]);
    await chooseHousehold(await asDeclan(), lettingId, {
      applicationId: ana!.id,
      shown: await everyone(),
    });
    expect(await stayOnList(tom!.token)).toBe(true);
    expect((await homePageFor(tom!.token))!.applying.standing).toMatchObject({ stays: true });
    expect(await withdraw(ana!.token)).toBe(true);
    // Tom is back in without doing anything. Zed didn't stay, and hears no more.
    expect(await standing(tom!)).toBe('applied');
    expect(await standing(zed!)).toBe('someone_else');
    expect(await letters({ id: tom!.id, kind: 'available_again' })).toHaveLength(1);
    expect(await letters({ id: zed!.id, kind: 'available_again' })).toHaveLength(0);
    const again = (await letters({ to: DECLAN.email })).at(-1)!;
    expect(again.body).toContain('The offer didn’t go ahead. 1 household is still on the list.');
    expect(await everyone()).toEqual([tom!.id]);
    // Zed changes his mind: the home is free, so he's straight back.
    expect(await stayOnList(zed!.token)).toBe(true);
    expect(await standing(zed!)).toBe('applied');
    await chooseHousehold(await asDeclan(), lettingId, {
      applicationId: tom!.id,
      shown: await everyone(),
    });
    expect(await standing(tom!)).toBe('offered');
  });

  it('“None of these” tells everyone shown, and not somebody who applied since', async () => {
    const [ana, tom] = await peopleCame('Ana', 'Tom');
    await apply(ana!);
    await sendToLandlord(member, lettingId, [DECLAN]);
    const shown = await everyone();
    await apply(tom!);
    await chooseNobody(await asDeclan(), lettingId, { shown });
    expect(await standing(ana!)).toBe('none_chosen');
    expect(await standing(tom!)).toBe('applied');
    expect(await card()).toMatchObject({ title: '1 application', needsYou: true });
  });

  it('an agent enters what the landlord told them, and the record says so', async () => {
    const [ana, tom] = await peopleCame('Ana', 'Tom');
    await apply(ana!);
    await apply(tom!);
    const shown = await everyone();
    await chooseHousehold({ member }, lettingId, { applicationId: ana!.id, shown });
    const recorded = (
      await withOrg(member.organisationId, (tx) => tx.select().from(decisions))
    ).find((each) => each.kind === 'choose_applicants');
    expect(recorded).toMatchObject({ decidedBy: member.userId, basis: { landlordSaid: true } });
    // They've gone quiet: the agent takes it back, and each side hears.
    await takeBackOffer(member, lettingId);
    expect(await standing(ana!)).toBe('someone_else');
    expect(await letters({ id: ana!.id, kind: 'offer_ended' })).toHaveLength(1);
    expect((await card()).title).not.toContain('offered');
  });

  it('two people who enquired apart are one household once the second says yes', async () => {
    const [ana, tom] = await peopleCame('Ana', 'Tom', 'Zed');
    await apply(ana!, [['Tom Murphy', tom!.email]]);
    // His own enquiry stands, and he's asked.
    expect((await homePageFor(tom!.token))!.applying).toMatchObject({
      standing: null,
      askedBy: 'Ana',
      isMember: false,
    });
    expect((await letters({ kind: 'household_added' }))[0]!.body).toContain(
      'Are you moving in with Ana?',
    );
    expect(await sayTogether(tom!.token, true)).toBe(tom!.token);
    expect((await homePageFor(tom!.token))!.applying).toMatchObject({
      standing: { at: 'applied' },
      askedBy: null,
      isMember: true,
      others: 'Ana',
    });
    expect((await card()).title).toBe('1 application');
    await chooseHousehold({ member }, lettingId, {
      applicationId: ana!.id,
      shown: await everyone(),
    });
    expect(await letters({ id: tom!.id, kind: 'not_chosen' })).toHaveLength(0);
    // Tom isn't moving in after all: Ana's offer stands, and he's told by nobody but himself.
    expect(await withdraw(tom!.token)).toBe(true);
    expect((await homePageFor(ana!.token))!.applying).toMatchObject({
      standing: { at: 'offered' },
      others: null,
    });
    expect(await letters({ id: ana!.id, kind: 'household_changed' })).toHaveLength(1);
  });

  it('nobody is taken out of the running by being added to somebody else’s application', async () => {
    const [ana, tom] = await peopleCame('Ana', 'Tom');
    await apply(ana!, [['Tom Murphy', tom!.email]]);
    // From the email about Ana's application: no, and his own page is where it was.
    const [email] = await letters({ kind: 'household_added' });
    const added = /\/r\/([\w-]+)/.exec(email!.body)![1]!;
    expect((await homePageFor(added))!.applying.askedBy).toBe('Ana');
    const own = await sayTogether(added, false);
    expect(await homePageFor(added)).toBeNull();
    expect((await homePageFor(own))!.applying).toMatchObject({ standing: null, askedBy: null });
    expect((await homePageFor(ana!.token))!.applying.others).toBeNull();
    await apply({ ...tom!, token: own });
    expect((await card()).title).toBe('2 applications');
  });

  it('a yes takes back an application of their own, so they’re in one', async () => {
    const [ana, tom] = await peopleCame('Ana', 'Tom');
    await apply(tom!);
    await apply(ana!, [['Tom Murphy', tom!.email]]);
    expect((await card()).title).toBe('2 applications');
    await sayTogether(tom!.token, true);
    expect((await card()).title).toBe('1 application');
    expect((await homePageFor(tom!.token))!.applying).toMatchObject({ isMember: true });
  });

  it('chosen before they’ve said: they hear of the offer, and keep their own place', async () => {
    const [ana, tom] = await peopleCame('Ana', 'Tom');
    await apply(ana!, [['Tom Murphy', tom!.email]]);
    await chooseHousehold({ member }, lettingId, {
      applicationId: ana!.id,
      shown: await everyone(),
    });
    expect(await letters({ id: tom!.id, kind: 'not_chosen' })).toHaveLength(0);
    expect((await homePageFor(tom!.token))!.applying).toMatchObject({
      standing: { at: 'offered' },
      isMember: true,
    });
    await withdraw(ana!.token);
    expect((await homePageFor(tom!.token))!.applying.standing).toBeNull();
    expect((await homePageFor(tom!.token))!.viewing!.standing.at).toBe('came');
  });

  it('either of two owners can choose, and one taken off can’t', async () => {
    const [ana] = await peopleCame('Ana');
    await apply(ana!);
    const niamh = { name: 'Niamh Byrne', email: 'niamh@example.ie' };
    await sendToLandlord(member, lettingId, [DECLAN, niamh]);
    expect((await applicationsFor(member, lettingId))!.landlord).toBe('Declan and Niamh');
    const hers = await landlordToken(niamh.email);
    const his = await landlordToken();
    await sendToLandlord(member, lettingId, [niamh]);
    expect(await landlordVisitFrom(his)).toBeNull();
    const visit = (await landlordVisitFrom(hers))!;
    await chooseHousehold({ visit }, lettingId, {
      applicationId: ana!.id,
      shown: await everyone(),
    });
    expect(await standing(ana!)).toBe('offered');
    // Typed again for another home, they're the same two people.
    const kept = await withOrg(member.organisationId, (tx) => tx.select().from(landlords));
    expect(kept).toHaveLength(2);
  });

  it('asks for a name and a real email before anything is sent', async () => {
    const [ana] = await peopleCame('Ana');
    await apply(ana!);
    await expect(sendToLandlord(member, lettingId, null)).rejects.toMatchObject({ field: 'name' });
    await expect(
      sendToLandlord(member, lettingId, [DECLAN, { name: 'Niamh', email: 'niamh' }]),
    ).rejects.toMatchObject({ field: 'email2' });
    expect(await letters({ kind: 'landlord_choice' })).toHaveLength(0);
  });

  it('somebody who first asks once it’s offered is told so, and can stay on the list', async () => {
    const [ana] = await peopleCame('Ana');
    await apply(ana!);
    await chooseHousehold({ member }, lettingId, {
      applicationId: ana!.id,
      shown: await everyone(),
    });
    const late = await enquires('Lena');
    const [first] = await letters({ id: late.id });
    expect(first!.body).toContain('It’s just been offered to someone');
    expect(await standing(late)).toBe('someone_else');
    expect(await stayOnList(late.token)).toBe(true);
    await withdraw(ana!.token);
    expect(await standing(late)).toBeNull();
    expect(await card()).toMatchObject({ title: '1 person would like to see it' });
  });

  it('a viewing still to come is off once the home is offered', async () => {
    const [ana] = await peopleCame('Ana');
    const tom = await enquires('Tom');
    await askToView(tom.token);
    const date = irishToday(new Date(Date.now() + 6 * DAY));
    await inviteToView(member, lettingId, {
      shown: [tom.id],
      mayView: [tom.id],
      times: {
        startsAt: irishInstant(date, '10:00'),
        endsAt: irishInstant(date, '10:20'),
        slotMinutes: 20,
        atATime: 2,
      },
    });
    const { times } = await withOrg(member.organisationId, (tx) => viewingsIn(tx, lettingId));
    expect(await bookTime(tom.token, times.at(-1)!.id)).toBe(true);
    await apply(ana!);
    await chooseHousehold({ member }, lettingId, {
      applicationId: ana!.id,
      shown: await everyone(),
    });
    const [told] = await letters({ id: tom.id, kind: 'not_chosen' });
    expect(told!.body).toMatch(/Your viewing on .* is off\./);
    const waiting = await withOrg(member.organisationId, (tx) =>
      tx
        .select({ id: messages.id })
        .from(messages)
        .where(
          and(
            eq(messages.applicationId, tom.id),
            eq(messages.kind, 'reminder'),
            eq(messages.status, 'scheduled'),
          ),
        ),
    );
    expect(waiting).toEqual([]);
  });

  it('keeps no names or words in the record, and deletes them on time', async () => {
    const [ana] = await peopleCame('Ana');
    await apply(ana!, [['Luís Costa', 'luis@example.ie']], 'We love the light.');
    await sendToLandlord(member, lettingId, [DECLAN]);
    const [added] = await letters({ to: 'luis@example.ie' });
    const record = JSON.stringify(
      await withOrg(member.organisationId, (tx) => tx.select().from(events)),
    );
    for (const personal of ['Ana', 'Luís', 'luis@', 'light', 'Declan', 'declan@']) {
      expect(record).not.toContain(personal);
    }
    await withOrg(member.organisationId, (tx) =>
      tx
        .update(applications)
        .set({ deleteAfter: irishToday() })
        .where(eq(applications.id, ana!.id)),
    );
    await sweepPersonalData(new Date(), member.organisationId);
    const [[row], [other]] = await withOrg(member.organisationId, async (tx) => [
      await tx.select().from(applications).where(eq(applications.id, ana!.id)),
      await tx.select().from(householdMembers),
    ]);
    expect(row).toMatchObject({ fullName: 'Deleted', words: null });
    expect(other).toMatchObject({ fullName: 'Deleted' });
    expect(await homePageFor(linkIn(added!.body, 'r'))).toBeNull();
  });

  it('a colleague sees who’s applying, and helps with the home before acting on it', async () => {
    const [ana] = await peopleCame('Ana');
    await apply(ana!);
    const person = await createTestPerson({ name: 'Ciara Walsh' });
    await inviteColleagues(member, { emails: person.email, role: 'negotiator' });
    await acceptInvites(person);
    const colleague = (await findMember(person.id, member.organisationId))!;
    expect((await applicationsFor(colleague, lettingId))!.households).toHaveLength(1);
    const choice = { applicationId: ana!.id, shown: [ana!.id] };
    for (const act of [
      () => sendToLandlord(colleague, lettingId, [DECLAN]),
      () => chooseHousehold({ member: colleague }, lettingId, choice),
      () => chooseNobody({ member: colleague }, lettingId, choice),
      () => takeBackOffer(colleague, lettingId),
    ]) {
      await expect(act()).rejects.toThrow();
    }
    expect(await standing(ana!)).toBe('applied');
  });

  it('belongs to one organisation: another can’t see or choose', async () => {
    const [ana] = await peopleCame('Ana');
    await apply(ana!);
    const stranger = await createTestMember();
    expect(await applicationsFor(stranger, lettingId)).toBeNull();
    await expect(
      chooseHousehold({ member: stranger }, lettingId, { applicationId: ana!.id, shown: [] }),
    ).rejects.toThrow('couldn’t find');
    await expect(
      chooseHousehold(await sentTo(), lettingId, {
        applicationId: '00000000-0000-4000-8000-000000000000',
        shown: [],
      }),
    ).rejects.toThrow('no longer applying');
    const [letting] = await withOrg(member.organisationId, (tx) =>
      tx.select({ askedAt: lettings.landlordAskedAt }).from(lettings),
    );
    expect(letting!.askedAt).not.toBeNull();
  });

  const sentTo = async () => {
    await sendToLandlord(member, lettingId, [DECLAN]);
    return asDeclan();
  };
});
