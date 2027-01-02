import { describe, expect, it } from 'vitest';
import {
  askIfTheyCameAt,
  keptFor,
  movePlaces,
  viewingStanding,
  type Viewer,
  type ViewingTime,
} from './places';

const now = new Date('2027-02-08T10:00:00Z');
const at = (hours: number) => new Date(now.getTime() + hours * 3_600_000);

const person = (id: number, over: Partial<Viewer> = {}): Viewer => ({
  id: String(id),
  status: 'waitlisted',
  askedAt: at(-100 + id),
  heldUntil: null,
  remindAt: null,
  cantMakeAt: null,
  ...over,
});
const time = (id: string, over: Partial<ViewingTime> = {}): ViewingTime => ({
  id,
  startsAt: at(120),
  capacity: 2,
  booked: 0,
  setAt: at(-1),
  ...over,
});
const keeping = { status: 'invited', heldUntil: at(48), remindAt: at(24) };

describe('Places go to the first who asked, and move on by themselves', () => {
  it('invites as many as there are places, in the order they asked', () => {
    const people = [person(5), person(1), person(3), person(2), person(4)];
    const moves = movePlaces(people, [time('a'), time('b', { booked: 1 })], now);
    expect(moves.invite.map((each) => each.id)).toEqual(['1', '2', '3']);
    expect(moves.invite[0]!.kept).toEqual({ remindAt: at(24), heldUntil: at(48) });
    expect(moves.lookAgainAt).toEqual(at(24));
  });

  it('someone thinking about it keeps their place, and then it moves on', () => {
    const people = [person(1, keeping), person(2, keeping), person(3)];
    expect(movePlaces(people, [time('a')], now).invite).toEqual([]);
    const later = people.map((each) =>
      each.id === '1' ? { ...each, heldUntil: at(-1), remindAt: null } : each,
    );
    expect(movePlaces(later, [time('a')], now).invite.map((each) => each.id)).toEqual(['3']);
  });

  it('reminds each person once, and only while there’s a time to pick', () => {
    const due = person(1, { ...keeping, remindAt: at(0) });
    expect(movePlaces([due], [time('a')], now)).toMatchObject({
      remind: ['1'],
      lookAgainAt: at(48),
    });
    expect(movePlaces([due], [time('a', { booked: 2 })], now).remind).toEqual([]);
    expect(movePlaces([{ ...due, remindAt: null }], [time('a')], now).remind).toEqual([]);
    expect(movePlaces([{ ...due, status: 'booked' }], [time('a')], now).remind).toEqual([]);
  });

  it('gives less time to answer as the viewing gets close, and none in the last hours', () => {
    expect(keptFor([time('a', { startsAt: at(30) })], now)).toEqual({
      remindAt: at(10),
      heldUntil: at(20),
    });
    expect(keptFor([time('a', { startsAt: at(3) })], now)).toBeNull();
    const soon = movePlaces(
      [person(1), person(2), person(3)],
      [time('a', { startsAt: at(3), booked: 1 })],
      now,
    );
    expect(soon.invite).toEqual([
      { id: '1', kept: null },
      { id: '2', kept: null },
      { id: '3', kept: null },
    ]);
    expect(soon.lookAgainAt).toBeNull();
  });

  it('never offers a full time, one that’s about to start, or one they can’t make', () => {
    expect(movePlaces([person(1)], [time('a', { booked: 2 })], now).invite).toEqual([]);
    expect(movePlaces([person(1)], [time('a', { startsAt: at(0.2) })], now).invite).toEqual([]);
    const cant = person(1, { cantMakeAt: at(0) });
    expect(movePlaces([cant, person(2)], [time('a')], now).invite.map((e) => e.id)).toEqual(['2']);
    // Times set since are new to them.
    const more = [time('a'), time('b', { setAt: at(0.5) })];
    expect(movePlaces([cant], more, at(1)).invite.map((e) => e.id)).toEqual(['1']);
  });

  it('nobody who let a place go is written to again about the same times', () => {
    const lapsed = person(1, { status: 'invited', heldUntil: at(-1) });
    const moves = movePlaces([lapsed, person(2)], [time('a')], now);
    expect(moves.invite.map((each) => each.id)).toEqual(['2']);
    expect(moves.remind).toEqual([]);
  });

  it('someone who missed theirs waits behind those who haven’t had a turn', () => {
    const missed = person(1, { heldUntil: at(-1) });
    const moves = movePlaces([missed, person(2), person(3)], [time('a')], now);
    expect(moves.invite.map((each) => each.id)).toEqual(['2', '3']);
  });

  it('the morning after, whoever booked is asked if they came', () => {
    const endsAt = new Date('2027-04-03T11:00:00Z');
    expect(askIfTheyCameAt(endsAt)).toEqual(new Date('2027-04-04T09:00:00Z'));
    const booked = person(1, { status: 'booked', remindAt: at(5) });
    expect(movePlaces([booked], [], now)).toMatchObject({ ask: [], lookAgainAt: at(5) });
    expect(movePlaces([{ ...booked, remindAt: at(-1) }], [], now)).toMatchObject({
      ask: ['1'],
      lookAgainAt: null,
    });
  });

  it('no more people hold a place than there are places, however it unfolds', () => {
    for (let free = 0; free <= 6; free++) {
      for (let held = 0; held <= 6; held++) {
        const people = Array.from({ length: 12 }, (_, i) => person(i, i < held ? keeping : {}));
        const times = [time('a', { capacity: 6, booked: 6 - free })];
        const { invite } = movePlaces(people, times, now);
        expect(invite.length).toBe(Math.min(12 - held, Math.max(0, free - held)));
      }
    }
  });
});

describe('A renter’s page says where they stand', () => {
  const stand = (
    over: Partial<Viewer>,
    times = [time('a')],
    booking: { slotId: string; endsAt: Date } | null = null,
    others: Viewer[] = [],
  ) => {
    const me = person(1, over);
    return viewingStanding(me, [me, ...others], times, booking, now).at;
  };

  it('at every point of a viewing', () => {
    expect(stand({ status: 'enquired' })).toBe('asked');
    expect(stand({})).toBe('waiting');
    expect(stand(keeping)).toBe('pick');
    // Their time to answer has passed, and there's still one free: it's theirs to take.
    expect(stand({ ...keeping, heldUntil: at(-1) })).toBe('pick');
    // Unless whoever was offered it next is still thinking about it.
    const next = [person(2, keeping), person(3, keeping)];
    expect(stand({ ...keeping, heldUntil: at(-1) }, undefined, null, next)).toBe('full');
    expect(stand(keeping, undefined, null, next)).toBe('pick');
    expect(stand(keeping, [time('a', { booked: 2 })])).toBe('full');
    expect(stand({ status: 'not_invited' })).toBe('not_invited');
    expect(stand({ status: 'booked' }, [], { slotId: 'a', endsAt: at(5) })).toBe('booked');
    expect(stand({ status: 'booked' }, [], { slotId: 'a', endsAt: at(-1) })).toBe('did_you_come');
    expect(stand({ status: 'attended' })).toBe('came');
    expect(stand({ status: 'no_show' })).toBe('missed');
  });

  it('says whether they could still come after all', () => {
    const cant = person(1, { cantMakeAt: at(0) });
    expect(viewingStanding(cant, [cant], [time('a')], null, now)).toEqual({
      at: 'cant',
      again: true,
    });
    expect(viewingStanding(cant, [cant], [time('a', { booked: 2 })], null, now)).toEqual({
      at: 'cant',
      again: false,
    });
    expect(viewingStanding(cant, [cant], [time('b', { setAt: at(0.1) })], null, now).at).toBe(
      'waiting',
    );
  });
});
