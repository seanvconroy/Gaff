import { describe, expect, it } from 'vitest';
import {
  cardFor,
  type LeaseOnCard,
  quickly,
  type ApplyingFacts,
  type ViewingFacts,
  type WaitingQuestion,
} from './card';

const asked = (over: Partial<WaitingQuestion> = {}): WaitingQuestion => ({
  id: 'q1',
  who: 'Priya',
  phone: '0871234567',
  question: 'Is there parking?',
  waits: 'no_facts',
  ...over,
});
const on = { answering: 'on' as const, asked: ['Priya'] };

describe('A home’s card shows the one thing that needs someone', () => {
  it('a new home asks one question, and says who asked', () => {
    expect(cardFor({ answering: 'waiting', asked: ['Priya'] })).toEqual({
      hasApplications: false,
      needsYou: true,
      pill: 'New enquiry',
      title: 'Priya just asked about this home',
      line: 'Let Gaff answer?',
      primary: 'switch_on',
      quiet: 'not_now',
      reply: null,
      days: [],
      whoCame: null,
      leaseId: null,
      signers: [],
      jobs: [],
    });
    const title = (names: string[]) => cardFor({ answering: 'waiting', asked: names }).title;
    expect(title(['Priya', 'Tom'])).toBe('Priya and 1 other asked about this home');
    expect(title(['Priya', 'Tom', 'Ana'])).toBe('Priya and 2 others asked about this home');
    expect(title([])).toBe('Someone asked about this home');
  });

  it('once answered, nothing needs them, and they can change their mind', () => {
    expect(cardFor({ ...on, answered: { who: 'Priya', seconds: 40 } })).toMatchObject({
      needsYou: false,
      title: 'Priya was answered in 40 seconds',
      line: 'You don’t need to do anything.',
      primary: null,
      quiet: 'switch_off',
    });
    expect(cardFor({ ...on, answered: { who: 'Priya', seconds: 90_000 } }).title).toBe(
      'Priya has been answered',
    );
    expect(cardFor({ answering: 'off', asked: ['Priya', 'Tom'] })).toMatchObject({
      needsYou: false,
      line: '2 people have asked about it.',
      primary: 'switch_on',
    });
  });

  it('says the time it really took, while it’s worth saying', () => {
    expect([1, 40, 130, 5000].map(quickly)).toEqual(['a second', '40 seconds', '2 minutes', null]);
  });

  it('a question about the home is answered once for everyone, with a tap where that’s enough', () => {
    expect(cardFor({ ...on, question: asked() })).toMatchObject({
      needsYou: true,
      title: 'Is there parking?',
      line: 'Priya asked. Answer once, and Gaff tells anyone else who asks.',
      reply: { questionId: 'q1', how: 'yes_or_no', ring: null },
      quiet: null,
    });
    expect(cardFor({ ...on, question: asked({ question: 'What’s the heating?' }) }).reply).toEqual({
      questionId: 'q1',
      how: 'write',
      ring: null,
    });
    // What someone asks about themselves is theirs alone.
    expect(cardFor({ ...on, question: asked({ question: 'Could I move in sooner?' }) }).line).toBe(
      'Priya asked.',
    );
  });

  it('shows what someone wrote in full, with their number if they want to talk', () => {
    const text = 'Could I speak to someone?';
    expect(
      cardFor({ ...on, question: asked({ question: text, waits: 'asked_for_person' }) }),
    ).toMatchObject({
      title: 'Priya would like to talk to you',
      line: '“Could I speak to someone?”',
      reply: { how: 'write_or_leave', ring: '087 123 4567' },
    });
    expect(
      cardFor({ ...on, question: asked({ question: 'I use a wheelchair.', waits: 'adjustment' }) })
        .line,
    ).toBe('“I use a wheelchair.”');
  });

  it('an email that didn’t arrive becomes a phone number', () => {
    expect(
      cardFor({ ...on, question: asked({ question: '', waits: 'undelivered' }) }),
    ).toMatchObject({
      title: 'Our email didn’t reach Priya',
      line: null,
      reply: { how: 'ring', ring: '087 123 4567' },
    });
  });

  it('still brings questions when Gaff is switched off, and says why nothing has gone yet', () => {
    expect(cardFor({ answering: 'off', asked: ['Priya'], question: asked() }).needsYou).toBe(true);
    expect(cardFor({ ...on, confirming: true })).toMatchObject({
      needsYou: false,
      title: 'We’re confirming your agency',
      line: 'Priya is answered as soon as that’s done.',
    });
  });

  const now = new Date('2027-02-10T10:00:00Z');
  const none: ViewingFacts = {
    toDecide: 0,
    picking: 0,
    withoutTime: 0,
    coming: [],
    toMark: null,
    came: 0,
  };
  const day = (date: string, who: string[][]) => ({
    startsAt: new Date(`${date}T10:00:00Z`),
    endsAt: new Date(`${date}T12:00:00Z`),
    times: who.map((each, i) => ({
      startsAt: new Date(Date.parse(`${date}T10:00:00Z`) + i * 1_200_000),
      capacity: 2,
      who: each,
    })),
  });
  const card = (over: Partial<ViewingFacts>) =>
    cardFor({ ...on, viewings: { ...none, ...over } }, now);

  it('counts who would like to see it, with one button', () => {
    expect(card({ toDecide: 1 })).toMatchObject({
      needsYou: true,
      title: '1 person would like to see it',
      primary: 'set_viewing',
      quiet: 'switch_off',
    });
    expect(card({ toDecide: 19 }).title).toBe('19 people would like to see it');
    expect(card({}).title).toBe('Gaff is answering for this home');
  });

  it('then shows the day, and who has each time', () => {
    const coming = [day('2027-02-13', [['Priya', 'Tom'], ['Ana'], []])];
    expect(card({ coming, picking: 9, withoutTime: 7 })).toMatchObject({
      needsYou: false,
      title: 'Saturday 13 February',
      line: '3 booked, 9 picking a time, 7 waiting for another.',
      primary: 'add_time',
      quiet: 'more',
      days: [
        {
          heading: null,
          times: [
            { time: '10am', who: 'Priya, Tom' },
            { time: '10:20am', who: 'Ana' },
            { time: '10:40am', who: null },
          ],
        },
      ],
    });
    expect(card({ coming })).toMatchObject({ line: '3 booked.', primary: null });
    const two = card({ coming: [...coming, day('2027-02-14', [[]])] });
    expect(two.title).toBe('2 viewings');
    expect(two.days[1]!.heading).toBe('Sunday 14 February, 10am to 12pm');
  });

  it('asks about anyone who came along since, and who came once it’s over', () => {
    const coming = [day('2027-02-13', [[]])];
    expect(card({ coming, toDecide: 3 })).toMatchObject({
      needsYou: true,
      title: '3 people would like to see it',
      primary: 'see_who',
      quiet: 'more',
    });
    expect(card({ coming, toDecide: 1, withoutTime: 1 }).title).toBe(
      '1 more person would like to see it',
    );
    const toMark = {
      id: 's1',
      startsAt: new Date('2027-02-06T10:00:00Z'),
      people: [{ id: 'a1', who: 'Priya' }],
    };
    expect(card({ toMark, toDecide: 3 })).toMatchObject({
      needsYou: true,
      title: 'Who came on Saturday 6 February?',
      whoCame: { sessionId: 's1', people: [{ id: 'a1', who: 'Priya' }] },
    });
    expect(card({ withoutTime: 2 })).toMatchObject({
      needsYou: true,
      title: '2 people are waiting for a time',
      primary: 'set_viewing',
    });
    expect(card({ came: 4 })).toMatchObject({
      title: '4 people came',
      line: 'They’ve all been asked if they’d like to apply.',
    });
  });

  describe('choosing', () => {
    const quiet: ApplyingFacts = {
      owner: false,
      applied: 0,
      fresh: 0,
      offered: null,
      saidNo: false,
      noneChosen: false,
      landlord: null,
      asked: false,
      unreached: false,
    };
    const choosing = (over: Partial<ApplyingFacts>, viewings: Partial<ViewingFacts> = {}) =>
      cardFor(
        { ...on, viewings: { ...none, came: 4, ...viewings }, applying: { ...quiet, ...over } },
        now,
      );

    it('an owner chooses, and an agent sends them to the landlord', () => {
      expect(choosing({ owner: true, applied: 2, fresh: 2 })).toMatchObject({
        needsYou: true,
        title: '2 applications',
        primary: 'choose',
        hasApplications: true,
      });
      expect(choosing({ applied: 1, fresh: 1 }, { toDecide: 2 })).toMatchObject({
        title: '1 application',
        line: '2 people are waiting to see it.',
        primary: 'see_applications',
      });
    });

    it('waits for the landlord, and says when there’s a new one or they weren’t reached', () => {
      const sent = { applied: 3, landlord: 'Declan', asked: true };
      expect(choosing(sent)).toMatchObject({
        needsYou: false,
        title: 'Declan is choosing',
        line: '3 applications.',
        primary: null,
      });
      expect(choosing(sent, { toDecide: 1 }).title).toBe('1 person would like to see it');
      expect(choosing({ ...sent, fresh: 1 }).title).toBe('1 new application');
      expect(choosing({ ...sent, unreached: true })).toMatchObject({
        needsYou: true,
        title: 'Our email didn’t reach Declan',
        primary: 'check_landlord',
      });
    });

    it('says who it’s offered to, and when that came to nothing', () => {
      const offered = {
        who: 'Ana and Luís',
        phone: '0871234567',
        waitingFor: ['Ana', 'Luís'],
        showsId: null,
        isReady: false,
        worthChecking: false,
        needsOwnId: false,
      };
      expect(choosing({ applied: 0, offered })).toMatchObject({
        needsYou: false,
        title: 'It’s offered to Ana and Luís',
        line: 'Waiting for Ana and Luís. You can ring Ana on 087 123 4567.',
        primary: null,
        quiet: 'see_checks',
      });
      expect(choosing({ offered: { ...offered, showsId: 'Luís' } })).toMatchObject({
        needsYou: true,
        title: 'Check Luís’s ID',
        primary: 'check_id',
      });
      const ready = { ...offered, waitingFor: [], isReady: true };
      expect(choosing({ offered: ready })).toMatchObject({
        needsYou: true,
        title: 'Ana and Luís are ready',
        line: 'Every check is back.',
        primary: 'send_lease',
      });
      expect(choosing({ offered: { ...ready, who: 'Ana', worthChecking: true } })).toMatchObject({
        title: 'Ana is ready',
        line: 'Something is worth checking.',
        primary: 'see_checks',
      });
      expect(choosing({ offered: { ...offered, needsOwnId: true } })).toMatchObject({
        needsYou: true,
        title: 'Show who you are',
        primary: 'own_id',
      });
      expect(choosing({ saidNo: true, applied: 1, landlord: 'Declan', asked: true }).line).toBe(
        'The last offer was turned down. 1 application.',
      );
      expect(choosing({ saidNo: true })).toMatchObject({
        title: 'The offer was turned down',
        primary: 'set_viewing',
      });
      expect(choosing({ noneChosen: true }).title).toBe('Nobody was chosen');
    });
  });
});

describe('A home’s card, from the lease to the keys', () => {
  const lease: LeaseOnCard = {
    id: 'l',
    who: 'Ana and Luís',
    onPaper: false,
    isMyTurn: false,
    isSigned: false,
    saidPaid: false,
    askedToday: false,
    hasPart: false,
    left: '€4,300',
    isPaid: false,
    hasKeys: false,
    startDate: '2027-02-01',
    signers: [
      { name: 'Ana Silva', hasSigned: true },
      { name: 'Declan Roche', hasSigned: false },
    ],
    jobs: [],
  };
  const card = (over: Partial<LeaseOnCard>) => cardFor({ ...on, lease: { ...lease, ...over } });

  it('waits quietly while it’s out, and asks for a signature only at their turn', () => {
    expect(card({})).toMatchObject({
      needsYou: false,
      title: 'Out for signing',
      primary: null,
      signers: lease.signers,
    });
    expect(card({ isMyTurn: true })).toMatchObject({
      needsYou: true,
      title: 'Your turn to sign',
      line: 'Ana and Luís have signed.',
      primary: 'sign_lease',
    });
    expect(card({ onPaper: true })).toMatchObject({ needsYou: true, primary: 'add_signed' });
  });

  it('asks about the money once they say it’s sent, and again tomorrow if it isn’t in', () => {
    const signed = { isSigned: true };
    expect(card(signed)).toMatchObject({ needsYou: false, quiet: 'money_in', primary: null });
    expect(card({ ...signed, saidPaid: true })).toMatchObject({
      needsYou: true,
      title: 'Has €4,300 arrived?',
      line: 'Ana says it’s on the way. The keys wait until it’s in.',
      primary: 'money',
    });
    expect(card({ ...signed, saidPaid: true, askedToday: true }).needsYou).toBe(false);
    expect(card({ ...signed, saidPaid: true, hasPart: true, left: '€2,150' }).title).toBe(
      'Has the other €2,150 arrived?',
    );
  });

  it('is let once the money is in, and the jobs left are on it', () => {
    const paid = { isSigned: true, saidPaid: true, isPaid: true };
    expect(card(paid)).toMatchObject({
      needsYou: false,
      pill: 'Let',
      title: 'It’s let',
      line: 'Ana and Luís get the keys on Monday 1 February.',
    });
    const jobs = [{ job: 'register' as const, due: '2020-01-01' }];
    expect(card({ ...paid, hasKeys: true, jobs })).toMatchObject({
      needsYou: true,
      line: 'Ana and Luís have the keys.',
      jobs,
    });
  });

  it('goes on whether or not Gaff is answering, and money owed back comes first', () => {
    const off = cardFor({ answering: 'off', asked: [], lease: { ...lease, isMyTurn: true } });
    expect(off.primary).toBe('sign_lease');
    const back = cardFor({
      answering: 'off',
      asked: [],
      toSendBack: { who: 'Ana', amount: '€500' },
    });
    expect(back).toMatchObject({ needsYou: true, primary: 'sent_back' });
  });

  it('a home on Gaff is asked about only when nothing else needs them, unless it’s come off', () => {
    const listing = { takenOff: null, stillAvailable: null };
    const now = new Date('2027-02-01T12:00:00Z');
    const comesOffOn = new Date('2027-02-04T12:00:00Z');
    const soon = { ...listing, stillAvailable: { comesOffOn } };
    const gone = { ...listing, stillAvailable: { comesOffOn: null } };
    expect(cardFor({ ...on, asked: [], listing }, now)).toMatchObject({
      pill: 'Answering',
      title: 'Gaff is answering for this home',
      needsYou: false,
    });
    expect(cardFor({ ...on, listing: soon }, now)).toMatchObject({
      pill: 'Answering',
      title: 'Is it still available?',
      line: 'It comes off Gaff on Thursday 4 February unless you say so.',
      primary: 'still_available',
      quiet: 'its_let',
    });
    expect(cardFor({ ...on, listing: soon, question: asked() }, now).title).toBe(
      'Is there parking?',
    );
    expect(cardFor({ ...on, listing: gone }, now)).toMatchObject({
      pill: 'Off Gaff',
      needsYou: true,
      primary: 'still_available',
    });
    expect(cardFor({ ...on, listing: { ...listing, takenOff: 'decided' } }, now)).toMatchObject({
      needsYou: true,
      primary: 'see_why',
    });
    expect(cardFor({ ...on, listing: { ...listing, takenOff: 'checking' } }, now)).toMatchObject({
      needsYou: false,
      primary: null,
    });
    expect(cardFor({ answering: 'off', asked: [], listing }, now)).toMatchObject({
      line: null,
      primary: 'switch_on',
      quiet: 'edit',
    });
  });
});
