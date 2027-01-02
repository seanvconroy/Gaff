import { and, asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, withOrg } from '@/db/client';
import {
  applications,
  bookings,
  decisions,
  events,
  messages,
  organisations,
  viewingSessions,
} from '@/db/schema';
import { irishInstant, irishToday } from '@/lib/format';
import { askToView, homePageFor } from '@/server/answering/page';
import { tellFromPage } from '@/server/answering/told';
import { myHomes, setAnswering } from '@/server/home-cards/cards';
import {
  changeViewing,
  inviteToView,
  markWhoCame,
  viewingToSet,
} from '@/server/home-viewings/arrange';
import { movePlacesAt } from '@/server/home-viewings/places';
import {
  askForAnotherTime,
  bookTime,
  canMakeItAfterAll,
  cantMakeIt,
  sayIfTheyCame,
} from '@/server/home-viewings/renter';
import { viewingsIn } from '@/server/home-viewings/state';
import { daftEnquiryAsSent } from '../fixtures/emails';
import { createTestMember, deliverEmail, type Member, queuedJobs, tokenInMessage } from './helpers';

const DAY = 86_400_000;
const HOUR = 3_600_000;

interface Renter {
  id: string;
  token: string;
}

/** Times of day on a day some days from now, as the agent's screen sends them. */
const viewing = (daysAhead: number, atATime = 2, start = '10:00', end = '12:00') => {
  const date = irishToday(new Date(Date.now() + daysAhead * DAY));
  return {
    startsAt: irishInstant(date, start),
    endsAt: irishInstant(date, end),
    slotMinutes: 20,
    atATime,
  };
};

describe('Viewings for a home from an enquiry', () => {
  let member: Member;
  let lettingId: string;

  beforeEach(async () => {
    member = await createTestMember();
    await db()
      .update(organisations)
      .set({ newLettingSince: new Date() })
      .where(eq(organisations.id, member.organisationId));
  });

  /** Made-up people who each enquire, and ask to view in turn. */
  async function peopleAsk(count: number, from = 0): Promise<Renter[]> {
    const renters: Renter[] = [];
    for (let i = from; i < from + count; i++) {
      const outcome = await deliverEmail(member, {
        ...daftEnquiryAsSent,
        text: daftEnquiryAsSent.text
          .replace('First name: Priya', `First name: Renter${i}`)
          .replaceAll('priya.nair@example.ie', `renter${i}@example.ie`)
          .replaceAll('0871234567', `08712${String(10_000 + i)}`),
      });
      if (!('applicationId' in outcome)) throw new Error(`not placed: ${outcome.kind}`);
      if (renters.length === 0 && from === 0) {
        lettingId = outcome.lettingId;
        await setAnswering(member, lettingId, 'on');
      }
      const token = await tokenInMessage(member, outcome.applicationId, 'first_letter');
      expect(await askToView(token)).toBe(true);
      renters.push({ id: outcome.applicationId, token });
    }
    return renters;
  }

  const ids = (renters: readonly Renter[]) => renters.map((renter) => renter.id);
  const everyone = (renters: readonly Renter[], times: ReturnType<typeof viewing> | null) => ({
    shown: ids(renters),
    mayView: ids(renters),
    times,
  });
  const at = async (renter: Renter, now?: Date) =>
    (await homePageFor(renter.token, now))!.viewing!.standing;
  const timesFor = async (renter: Renter, now?: Date) => {
    const standing = await at(renter, now);
    return 'times' in standing ? standing.times : [];
  };
  const state = () => withOrg(member.organisationId, (tx) => viewingsIn(tx, lettingId));
  const sent = async (renter: Renter) =>
    (
      await withOrg(member.organisationId, (tx) =>
        tx
          .select({ kind: messages.kind, status: messages.status, body: messages.body })
          .from(messages)
          .where(and(eq(messages.applicationId, renter.id), eq(messages.direction, 'outbound')))
          .orderBy(asc(messages.createdAt)),
      )
    ).filter((message) => !['first_letter', 'viewing_asked'].includes(message.kind!));
  const kinds = async (renter: Renter) =>
    (await sent(renter))
      .filter((message) => message.status !== 'cancelled')
      .map((message) => message.kind);

  it('asks only what the enquiry left out, and keeps what it said', async () => {
    const [renter] = await peopleAsk(1);
    const answers = async () => (await homePageFor(renter!.token))!.application.answers;
    expect(await answers()).toEqual({ occupants: 2, hasPets: false });
    await tellFromPage(renter!.token, { stayMonths: 24, occupants: 3 });
    // The same person, from Daft again: what they've said on their own page stands.
    await deliverEmail(member, {
      ...daftEnquiryAsSent,
      text: daftEnquiryAsSent.text
        .replaceAll('priya.nair@example.ie', 'renter0@example.ie')
        .replace('Has pets: no', 'Has pets: no\n\nMove-in date: 1 March 2027'),
    });
    expect(await answers()).toMatchObject({ occupants: 3, hasPets: false, stayMonths: 24 });
    const shown = await viewingToSet(member, lettingId);
    expect(shown!.people[0]!.told).toContain('3 people');
    expect(shown!.people[0]!.told).toContain('two years');
  });

  it('40 people and two viewing days: everyone’s page is right at every point', async () => {
    const renters = await peopleAsk(40);
    const start = Date.now();
    const first = viewing(5);
    const second = viewing(6);
    const clock = (hours: number) => new Date(start + hours * HOUR);

    /** What must be true of every page, whatever has just happened. */
    const check = async (now: Date) => {
      const { people, times, booked } = await state();
      for (const time of times) expect(time.booked).toBeLessThanOrEqual(time.capacity);
      const open = times.filter(
        (time) => time.booked < time.capacity && time.startsAt.getTime() > now.getTime() + HOUR,
      );
      const keeping = people.filter(
        (person) => person.status === 'invited' && person.heldUntil && person.heldUntil > now,
      );
      const free = open.reduce((n, time) => n + time.capacity - time.booked, 0) - keeping.length;
      expect(free).toBeGreaterThanOrEqual(0);
      for (const renter of renters) {
        const page = (await homePageFor(renter.token, now))!.viewing!;
        const person = people.find((each) => each.id === renter.id)!;
        const place = booked.find(
          (each) => each.applicationId === renter.id && each.status === 'booked',
        );
        // Nobody is left waiting while a place stands empty.
        if (page.standing.at === 'waiting') expect(free).toBe(0);
        if (page.standing.at === 'pick') {
          expect(page.standing.times.length).toBeGreaterThan(0);
          expect(person.status).toBe('invited');
        }
        if (page.standing.at === 'full') expect(free).toBe(0);
        if (page.standing.at === 'booked') expect(place!.endsAt > now).toBe(true);
        if (page.standing.at === 'did_you_come') expect(place!.endsAt <= now).toBe(true);
        expect(Boolean(place)).toBe(person.status === 'booked');
      }
      return people;
    };
    /** Hours pass, with the job run at each step as the queue would. */
    const pass = async (from: number, to: number) => {
      for (let hour = from; hour <= to; hour += 6) {
        await movePlacesAt({ organisationId: member.organisationId, lettingId }, clock(hour));
      }
      return check(clock(to));
    };
    const standing = async (people: readonly Renter[], now: Date) =>
      Promise.all(people.map(async (renter) => (await at(renter, now)).at));

    await inviteToView(member, lettingId, everyone(renters, first), clock(0));
    await check(clock(0));
    expect(await standing(renters.slice(0, 12), clock(0))).toEqual(Array(12).fill('pick'));
    expect(await standing(renters.slice(12), clock(0))).toEqual(Array(28).fill('waiting'));
    expect(await kinds(renters[0]!)).toEqual(['invitation']);
    expect(await kinds(renters[12]!)).toEqual(['waitlisted']);
    expect(await queuedJobs('move_places')).toContainEqual({
      organisationId: member.organisationId,
      lettingId,
    });

    // Six pick a time, two can't come, and four say nothing.
    for (const renter of renters.slice(0, 6)) {
      const [time] = await timesFor(renter, clock(1));
      expect(await bookTime(renter.token, time!.id, clock(1))).toBe(true);
    }
    for (const renter of renters.slice(6, 8)) await cantMakeIt(renter.token, clock(1));
    await check(clock(1));
    expect(await standing(renters.slice(6, 8), clock(1))).toEqual(['cant', 'cant']);
    // Their two places went straight to the next two.
    expect(await standing(renters.slice(12, 15), clock(1))).toEqual(['pick', 'pick', 'waiting']);

    // A day on, the silent are reminded once. Another day, and their places move on.
    await pass(6, 30);
    expect(await kinds(renters[8]!)).toEqual(['invitation', 'pick_reminder']);
    expect((await sent(renters[8]!)).at(-1)!.body).toContain('Others are waiting');
    await pass(30, 54);
    expect(await kinds(renters[14]!)).toContain('invitation');
    expect(await kinds(renters[8]!)).toEqual(['invitation', 'pick_reminder']);

    // A second day. It's new to those who couldn't make the first, and they're in line again.
    await inviteToView(member, lettingId, { shown: [], mayView: [], times: second }, clock(54));
    await check(clock(54));
    expect(await standing(renters.slice(6, 8), clock(54))).toEqual(['pick', 'pick']);
    expect(
      (await timesFor(renters[6]!, clock(54))).every((t) => t.startsAt >= second.startsAt),
    ).toBe(true);

    // Someone with a time changes it, and another lets theirs go.
    const other = (await timesFor(renters[0]!, clock(55))).at(-1)!;
    expect(await bookTime(renters[0]!.token, other.id, clock(55))).toBe(true);
    await cantMakeIt(renters[1]!.token, clock(55));
    await check(clock(55));
    const booked = (await sent(renters[0]!)).filter((m) => m.kind === 'booking_confirmation');
    expect(booked).toHaveLength(2);

    // Everybody invited from here books whatever they're offered, as it comes to them.
    for (let hour = 56; hour < 100; hour += 11) {
      await movePlacesAt({ organisationId: member.organisationId, lettingId }, clock(hour));
      for (const renter of renters.slice(6)) {
        const now = await at(renter, clock(hour));
        if (now.at === 'pick') await bookTime(renter.token, now.times[0]!.id, clock(hour));
      }
      await check(clock(hour));
    }
    const full = await state();
    expect(full.times.every((time) => time.booked === time.capacity)).toBe(true);

    // The first day is over, and the agent says who came. Nobody says who came to the second.
    const afterFirst = new Date(first.endsAt.getTime() + HOUR);
    const firstDay = full.booked.filter(
      (place) => place.status === 'booked' && place.startsAt <= first.endsAt,
    );
    const [missed, ...came] = firstDay.map((place) => place.applicationId);
    const card = (await myHomes(member, afterFirst)).cards[0]!;
    expect(card.title).toMatch(/^Who came on /);
    expect(card.whoCame!.people).toHaveLength(12);
    await markWhoCame(member, lettingId, card.whoCame!.sessionId, came, afterFirst);
    await check(afterFirst);
    const who = (id: string) => renters.find((renter) => renter.id === id)!;
    expect((await at(who(missed!), afterFirst)).at).toBe('missed');
    expect((await at(who(came[0]!), afterFirst)).at).toBe('came');

    const nextMorning = irishInstant(irishToday(new Date(second.endsAt.getTime() + DAY)), '10:00');
    await movePlacesAt({ organisationId: member.organisationId, lettingId }, nextMorning);
    await check(nextMorning);
    const secondDay = (await state()).booked.filter((place) => place.status === 'booked');
    expect(secondDay).toHaveLength(12);
    for (const { applicationId } of secondDay) {
      expect((await kinds(who(applicationId))).at(-1)).toBe('did_you_come');
    }
    const [yes, no] = secondDay.map((place) => who(place.applicationId));
    await sayIfTheyCame(yes!.token, true, nextMorning);
    await sayIfTheyCame(no!.token, false, nextMorning);
    expect((await at(yes!, nextMorning)).at).toBe('came');
    expect((await at(no!, nextMorning)).at).toBe('missed');
    // The agent can still put that right.
    const late = (await myHomes(member, nextMorning)).cards[0]!;
    await markWhoCame(member, lettingId, late.whoCame!.sessionId, [no!.id], nextMorning);
    expect((await at(no!, nextMorning)).at).toBe('came');
    expect((await at(yes!, nextMorning)).at).toBe('missed');

    // Every one of the 40 has heard back about a viewing.
    for (const renter of renters) expect((await kinds(renter)).length).toBeGreaterThan(0);
  }, 90_000);

  it('two people can’t take the last place', async () => {
    const renters = await peopleAsk(3);
    await inviteToView(member, lettingId, everyone(renters, viewing(5, 1, '10:00', '11:00')));
    const [time] = await timesFor(renters[0]!);
    const booked = await Promise.all(renters.map((renter) => bookTime(renter.token, time!.id)));
    expect(booked.filter(Boolean)).toHaveLength(1);
    const rows = await withOrg(member.organisationId, (tx) =>
      tx.select().from(bookings).where(eq(bookings.status, 'booked')),
    );
    expect(rows).toHaveLength(1);
  });

  it('only who is shown and unticked is turned down, by a person, and they’re told', async () => {
    const renters = await peopleAsk(3);
    const [late] = await peopleAsk(1, 3);
    const [one, two, three] = renters;
    await inviteToView(member, lettingId, {
      shown: ids(renters),
      mayView: [one!.id, two!.id],
      times: viewing(5),
    });
    expect((await at(three!)).at).toBe('not_invited');
    expect(await kinds(three!)).toEqual(['not_invited']);
    // They asked while the screen was open: nobody has decided about them.
    expect((await at(late!)).at).toBe('asked');
    expect(await kinds(late!)).toEqual([]);
    const [decision] = await withOrg(member.organisationId, (tx) => tx.select().from(decisions));
    expect(decision).toMatchObject({ kind: 'invite_to_view', decidedBy: member.userId });
    const card = (await myHomes(member)).cards[0]!;
    expect(card.title).toBe('1 more person would like to see it');
    const more = await viewingToSet(member, lettingId);
    expect(more!.newcomers.map((person) => person.id)).toEqual([late!.id]);

    // Asked again, and yes this time: invited like anyone else.
    await inviteToView(member, lettingId, everyone([three!, late!], null));
    expect((await at(three!)).at).toBe('pick');
    expect((await at(late!)).at).toBe('pick');
    await expect(
      inviteToView(member, lettingId, { shown: [late!.id], mayView: [], times: null }),
    ).rejects.toThrow();
  });

  it('a viewing moved tells everyone once, with the new times to pick from', async () => {
    const renters = await peopleAsk(3);
    const was = viewing(5);
    await inviteToView(member, lettingId, everyone(renters, was));
    const [booker, picker] = renters;
    await bookTime(booker!.token, (await timesFor(booker!))[0]!.id);
    const [session] = (await viewingToSet(member, lettingId))!.coming;
    expect(session!.booked).toBe(1);
    await changeViewing(member, lettingId, session!.id, viewing(6));
    for (const renter of renters) expect((await at(renter)).at).toBe('pick');
    expect((await sent(booker!)).filter((m) => m.kind === 'reminder')).toSatisfy(
      (reminders: Array<{ status: string }>) => reminders.every((m) => m.status === 'cancelled'),
    );
    expect(await kinds(booker!)).toEqual(['invitation', 'invitation']);
    expect(await kinds(picker!)).toEqual(['invitation', 'invitation']);

    // Called off altogether: they're told that, and wait for the next one.
    const [again] = (await viewingToSet(member, lettingId))!.coming;
    await changeViewing(member, lettingId, again!.id, null);
    for (const renter of renters) {
      expect((await at(renter)).at).toBe('waiting');
      expect((await kinds(renter)).at(-1)).toBe('viewing_off');
    }
    expect((await myHomes(member)).cards[0]).toMatchObject({
      needsYou: true,
      title: '3 people are waiting for a time',
      primary: 'set_viewing',
    });
    expect(
      await withOrg(member.organisationId, (tx) => tx.select().from(viewingSessions)),
    ).toHaveLength(2);
  });

  it('waits while Gaff is switched off, and carries on when it’s back', async () => {
    const renters = await peopleAsk(2);
    await inviteToView(member, lettingId, everyone(renters, viewing(5, 1, '10:00', '10:20')));
    const [one, two] = renters;
    expect([(await at(one!)).at, (await at(two!)).at]).toEqual(['pick', 'waiting']);
    await setAnswering(member, lettingId, 'off');
    await cantMakeIt(one!.token);
    expect(await kinds(two!)).toEqual(['waitlisted']);
    await setAnswering(member, lettingId, 'on');
    expect(await kinds(two!)).toEqual(['waitlisted', 'invitation']);
    // The first can come after all, and the place has gone to the second.
    await canMakeItAfterAll(one!.token);
    expect((await at(one!)).at).toBe('waiting');
  });

  it('someone who missed it waits behind those who haven’t had a turn', async () => {
    const renters = await peopleAsk(2);
    const day = viewing(5, 1, '10:00', '10:20');
    await inviteToView(member, lettingId, everyone(renters, day));
    const [one, two] = renters;
    await bookTime(one!.token, (await timesFor(one!))[0]!.id);
    const after = new Date(day.endsAt.getTime() + HOUR);
    expect((await at(one!, after)).at).toBe('did_you_come');
    await sayIfTheyCame(one!.token, false, after);
    await askForAnotherTime(one!.token, after);
    expect((await at(one!, after)).at).toBe('waiting');
    const next = viewing(8, 1, '10:00', '10:20');
    await inviteToView(member, lettingId, { shown: [], mayView: [], times: next }, after);
    expect([(await at(one!, after)).at, (await at(two!, after)).at]).toEqual(['waiting', 'pick']);
  });

  it('keeps to its own organisation, and writes down no personal details', async () => {
    const renters = await peopleAsk(1);
    const stranger = await createTestMember();
    expect(await viewingToSet(stranger, lettingId)).toBeNull();
    await expect(inviteToView(stranger, lettingId, everyone(renters, viewing(5)))).rejects.toThrow(
      'couldn’t find',
    );
    await inviteToView(member, lettingId, everyone(renters, viewing(5)));
    await cantMakeIt(renters[0]!.token);
    const logged = await withOrg(member.organisationId, (tx) => tx.select().from(events));
    expect(JSON.stringify(logged)).not.toMatch(/Renter0|renter0@/);
    expect(logged.map((event) => event.type)).toEqual(
      expect.arrayContaining(['viewings.decided', 'viewings.places_offered', 'viewing.cant_make']),
    );
    const [row] = await withOrg(member.organisationId, (tx) => tx.select().from(applications));
    expect(row!.status).toBe('waitlisted');
  });
});
