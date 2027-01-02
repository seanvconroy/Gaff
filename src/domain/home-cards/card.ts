import { formatDate, formatTime, formatTimeRange, irishToday } from '@/lib/format';
import type { Answering } from '@/domain/lettings/home';
import type { LeaseJob } from '@/domain/leases/lease';
import { isAboutTheHome, isYesOrNo } from '@/domain/questions/topics';

/** Something a renter asked, or a renter our email didn't reach: it waits for a person. */
export interface WaitingQuestion {
  id: string;
  /** The renter's first name, and how to ring them. */
  who: string;
  phone: string | null;
  question: string;
  waits: 'no_facts' | 'asked_for_person' | 'adjustment' | 'message' | 'undelivered';
}

/** An Irish mobile as it's said aloud: "087 123 4567". Anything else as it was given. */
const spaced = (phone: string) => phone.replace(/^(?:\+353|0)(8\d)(\d{3})(\d{4})$/, '0$1 $2 $3');

/** What a home's card is worked out from. */
export interface HomeFacts {
  answering: Answering;
  /** The agency is still being confirmed by Gaff's team, so nothing goes out yet. */
  confirming?: boolean;
  /** The first names of everyone who has asked about it, the newest first. */
  asked: readonly string[];
  /** The one that has waited longest. */
  question?: WaitingQuestion | null;
  /** The last to be answered, and how many seconds after they asked. */
  answered?: { who: string; seconds: number } | null;
  viewings?: ViewingFacts | null;
  applying?: ApplyingFacts | null;
  lease?: LeaseOnCard | null;
  /** An offer came to nothing after money had moved: how much, as far as anyone knows. */
  toSendBack?: { who: string; amount: string | null } | null;
  /** It's on Gaff too. */
  listing?: ListingFacts | null;
}

/** How a home stands on Gaff's own search. */
export interface ListingFacts {
  /** Gaff's team took it off: to look at it, or for good. */
  takenOff: 'checking' | 'decided' | null;
  /** Nobody has said for a while whether it's still to let, and the day it comes off Gaff. */
  stillAvailable: { comesOffOn: Date | null } | null;
}

/** The household a home is offered to, and where their checks have got to. */
export interface OfferedTo {
  who: string;
  phone: string | null;
  /** First names of whoever isn't finished, whoever's fault that is. */
  waitingFor: string[];
  /** "Luís", who would rather show their ID than scan it. */
  showsId: string | null;
  /** Every check is back. */
  isReady: boolean;
  /** Something in them is worth a second look. */
  worthChecking: boolean;
  /** Whoever owns the home hasn't shown who they are, as their renters do. */
  needsOwnId: boolean;
}

/** Who is applying for a home, and where choosing has got to. */
export interface ApplyingFacts {
  /** They let their own home, so they choose themselves. */
  owner: boolean;
  applied: number;
  /** Applied since the landlord was sent them: all of them, before that. */
  fresh: number;
  /** The household it's offered to: "Ana and Luís", and the number of whoever applied. */
  offered: OfferedTo | null;
  /** Somebody who was chosen turned it down. */
  saidNo: boolean;
  /** Everyone who had applied was passed over. */
  noneChosen: boolean;
  /** "Declan": whoever owns the home, once an agent has said. */
  landlord: string | null;
  /** They've been sent the applications. */
  asked: boolean;
  /** Our email to them failed. */
  unreached: boolean;
}

/** A lease, from "Send the lease" until everything about it is done. */
export interface LeaseOnCard {
  id: string;
  /** "Ana and Luís". */
  who: string;
  onPaper: boolean;
  signers: Array<{ name: string; hasSigned: boolean }>;
  /** Whoever is looking signs for the home, and every renter has. */
  isMyTurn: boolean;
  isSigned: boolean;
  /** "Ana" says it's on its way. */
  saidPaid: boolean;
  /** "Not yet" was pressed today, so nobody is asked again until tomorrow. */
  askedToday: boolean;
  /** What still has to arrive, and whether some of it has. */
  left: string;
  hasPart: boolean;
  isPaid: boolean;
  startDate: string;
  hasKeys: boolean;
  /** Still to do, with the day each is due. */
  jobs: Array<{ job: LeaseJob; due: string }>;
}

/** One day's viewings: each time, and who has it. */
export interface ViewingFacts {
  /** Asked to view, and nobody has said yet whether they may. */
  toDecide: number;
  /** Invited, and still picking a time. */
  picking: number;
  /** Said yes to, with no time they can pick: none are left, or none suit. */
  withoutTime: number;
  /** The viewings still to come or going on now, the soonest first. */
  coming: Array<{
    startsAt: Date;
    endsAt: Date;
    times: Array<{ startsAt: Date; capacity: number; who: string[] }>;
  }>;
  /** One that's over, with nobody saying who came. */
  toMark: { id: string; startsAt: Date; people: Array<{ id: string; who: string }> } | null;
  /** How many have seen it. */
  came: number;
}

/** A day on a card: "10:20am", and who has it. */
export interface CardDay {
  /** Where there's more than one: "Sunday 14 February, 10am to 12pm". */
  heading: string | null;
  times: Array<{ time: string; who: string | null }>;
}

/**
 * One card for each home, showing the one thing that needs a person, in the agreed design's
 * words. Each step of a letting adds its own state here; the screen draws whatever comes back.
 */
export interface HomeCard {
  /** Something is waiting for a person: these come first. */
  needsYou: boolean;
  pill: string;
  title: string;
  line: string | null;
  /** The one button, and the quiet link under it. */
  primary:
    | 'switch_on'
    | 'set_viewing'
    | 'see_who'
    | 'add_time'
    | 'choose'
    | 'see_applications'
    | 'check_landlord'
    | 'own_id'
    | 'check_id'
    | 'see_checks'
    | 'send_lease'
    | 'sign_lease'
    | 'add_signed'
    | 'money'
    | 'sent_back'
    | 'still_available'
    | 'see_why'
    | null;
  /** `more`: the rest of what can be done is behind the card's menu. */
  quiet:
    | 'switch_off'
    | 'not_now'
    | 'more'
    | 'see_checks'
    | 'see_lease'
    | 'money_in'
    | 'edit'
    | 'its_let'
    | null;
  /** The lease its buttons are about. */
  leaseId: string | null;
  /** Who has signed the lease, and who hasn't yet. */
  signers: Array<{ name: string; hasSigned: boolean }>;
  /** What's left to do about it, each a page of its own. */
  jobs: Array<{ job: LeaseJob; due: string }>;
  /** There are applications to look at, whatever else the card says. */
  hasApplications: boolean;
  /** The viewings coming up. */
  days: CardDay[];
  /** "Who came?": everyone who was booked, ticked to start with. */
  whoCame: { sessionId: string; people: Array<{ id: string; who: string }> } | null;
  /** What to answer, and how: with a tap, in their own words, or by ringing. */
  reply: {
    questionId: string;
    how: 'yes_or_no' | 'write' | 'write_or_leave' | 'ring';
    /** Their number, where they'd rather talk or our email didn't reach them. */
    ring: string | null;
  } | null;
}

/** "Priya just asked about this home", "Priya and 3 others asked about this home". */
function whoAsked(asked: readonly string[]): string {
  const [newest] = asked;
  const others = asked.length - 1;
  if (!newest) return 'Someone asked about this home';
  if (others === 0) return `${newest} just asked about this home`;
  return `${newest} and ${others === 1 ? '1 other' : `${others} others`} asked about this home`;
}

const soFar = (asked: readonly string[]) =>
  asked.length === 0
    ? null
    : asked.length === 1
      ? '1 person has asked about it.'
      : `${asked.length} people have asked about it.`;

const ANSWERING = 'Answering';
/** The longest question that is read at a glance as a heading. */
const SHORT = 90;

/** "40 seconds", "3 minutes". Null once it's no longer worth saying. */
export function quickly(seconds: number): string | null {
  if (seconds < 0 || seconds > 30 * 60) return null;
  if (seconds < 100) return seconds <= 1 ? 'a second' : `${Math.round(seconds)} seconds`;
  return `${Math.round(seconds / 60)} minutes`;
}

function questionCard({ id, who, phone, question, waits }: WaitingQuestion) {
  switch (waits) {
    case 'no_facts': {
      const short = question.length <= SHORT;
      return {
        title: short ? question : `${who} has a question`,
        line: [
          short ? `${who} asked.` : `“${question}”`,
          isAboutTheHome(question) ? 'Answer once, and Gaff tells anyone else who asks.' : null,
        ]
          .filter(Boolean)
          .join(' '),
        reply: {
          questionId: id,
          how: isYesOrNo(question) ? ('yes_or_no' as const) : ('write' as const),
          ring: null,
        },
      };
    }
    case 'asked_for_person':
    case 'adjustment':
    case 'message': {
      const talk = waits === 'asked_for_person';
      return {
        title: talk ? `${who} would like to talk to you` : `${who} wrote to you`,
        line: `“${question}”`,
        reply: {
          questionId: id,
          how: 'write_or_leave' as const,
          ring: talk && phone ? spaced(phone) : null,
        },
      };
    }
    case 'undelivered':
      return {
        title: `Our email didn’t reach ${who}`,
        line: phone ? null : 'They didn’t leave a phone number.',
        reply: { questionId: id, how: 'ring' as const, ring: phone ? spaced(phone) : null },
      };
  }
}

type Card = Partial<HomeCard> & { title: string };

const people = (n: number) => (n === 1 ? '1 person' : `${n} people`);

/** What a home's viewings need, or show. Null while nobody has asked for one. */
function viewingCard(facts: ViewingFacts, now: Date): Card | null {
  const { toDecide, picking, withoutTime, coming, toMark, came } = facts;
  if (toMark) {
    return {
      needsYou: true,
      title: `Who came on ${formatDate(toMark.startsAt, now)}?`,
      whoCame: { sessionId: toMark.id, people: toMark.people },
    };
  }
  const days = coming.map((day) => ({
    heading:
      coming.length > 1
        ? `${formatDate(day.startsAt, now)}, ${formatTimeRange(day.startsAt, day.endsAt)}`
        : null,
    times: day.times.map(({ startsAt, who }) => ({
      time: formatTime(startsAt),
      who: who.length > 0 ? who.join(', ') : null,
    })),
  }));
  const booked = coming.flatMap((day) => day.times).reduce((n, time) => n + time.who.length, 0);
  if (toDecide > 0) {
    const hasOthers = booked + picking + withoutTime > 0;
    return {
      needsYou: true,
      title:
        days.length > 0 && hasOthers
          ? `${toDecide === 1 ? '1 more person' : `${toDecide} more people`} would like to see it`
          : `${people(toDecide)} would like to see it`,
      primary: days.length > 0 ? 'see_who' : 'set_viewing',
      quiet: days.length > 0 ? 'more' : 'switch_off',
      days,
    };
  }
  const [first] = coming;
  if (first) {
    const line = [
      booked > 0 ? `${booked} booked` : null,
      picking > 0 ? `${picking} picking a time` : null,
      withoutTime > 0 ? `${withoutTime} waiting for another` : null,
    ].filter((part) => part !== null);
    return {
      title: coming.length > 1 ? `${coming.length} viewings` : formatDate(first.startsAt, now),
      line: line.length > 0 ? `${line.join(', ')}.` : null,
      primary: withoutTime > 0 ? 'add_time' : null,
      quiet: 'more',
      days,
    };
  }
  if (withoutTime > 0) {
    return {
      needsYou: true,
      title: `${people(withoutTime)} ${withoutTime === 1 ? 'is' : 'are'} waiting for a time`,
      primary: 'set_viewing',
      quiet: 'switch_off',
    };
  }
  return came > 0
    ? {
        title: `${people(came)} came`,
        line: `${came === 1 ? 'They’ve' : 'They’ve all'} been asked if they’d like to apply.`,
        quiet: 'switch_off',
      }
    : null;
}

/** Once it's offered: an ID to look at, everything back, or whose checks are still to come. */
function offeredCard(offered: OfferedTo): Card {
  const { who, phone, waitingFor, showsId, isReady, worthChecking, needsOwnId } = offered;
  // The one number there is came with the enquiry, whoever else is moving in.
  const ring = phone ? `You can ring ${who.split(/, | and /)[0]} on ${spaced(phone)}.` : null;
  if (needsOwnId) {
    return {
      needsYou: true,
      title: 'Show who you are',
      line: `The same check ${who} ${/ and /.test(who) ? 'do' : 'does'}, once for all your homes.`,
      primary: 'own_id',
      quiet: 'see_checks',
    };
  }
  if (showsId) {
    return {
      needsYou: true,
      title: `Check ${showsId}’s ID`,
      line: ['In person or on a video call.', ring].filter(Boolean).join(' '),
      primary: 'check_id',
    };
  }
  if (isReady) {
    return {
      needsYou: true,
      title: `${who} ${/ and /.test(who) ? 'are' : 'is'} ready`,
      line: worthChecking ? 'Something is worth checking.' : 'Every check is back.',
      primary: worthChecking ? 'see_checks' : 'send_lease',
      quiet: worthChecking ? null : 'see_checks',
    };
  }
  return {
    title: `It’s offered to ${who}`,
    line: [
      waitingFor.length > 0 ? `Waiting for ${listed(waitingFor)}.` : 'Everyone has been told.',
      ring,
    ]
      .filter(Boolean)
      .join(' '),
    quiet: 'see_checks',
  };
}

const are = (who: string, many: string, one: string) => (/ and /.test(who) ? many : one);

/** From "Out for signing" to "It's let". One thing at a time, and the jobs under it. */
function leaseCard(lease: LeaseOnCard, today: string): Card {
  const { who, left, jobs, signers } = lease;
  const [asked] = who.split(/, | and /);
  if (lease.isPaid) {
    const soon = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000);
    return {
      needsYou: lease.hasKeys && jobs.some((each) => each.due <= soon.toISOString().slice(0, 10)),
      pill: 'Let',
      title: 'It’s let',
      line: lease.hasKeys
        ? `${who} ${are(who, 'have', 'has')} the keys.`
        : `${who} ${are(who, 'get', 'gets')} the keys on ${formatDate(lease.startDate)}.`,
      jobs,
      quiet: 'see_lease',
    };
  }
  if (lease.isSigned) {
    const shared = { pill: 'Signed', jobs };
    if (!lease.saidPaid) {
      return {
        ...shared,
        title: 'Everyone has signed',
        line: `${who} ${are(who, 'have', 'has')} been told how to pay.`,
        quiet: 'money_in',
      };
    }
    if (lease.askedToday) {
      return {
        ...shared,
        title: `Waiting for ${left}`,
        line: 'We’ll ask you again tomorrow.',
        quiet: 'money_in',
      };
    }
    return {
      ...shared,
      needsYou: true,
      title: lease.hasPart ? `Has the other ${left} arrived?` : `Has ${left} arrived?`,
      line: `${asked} says it’s on the way. The keys wait until it’s in.`,
      primary: 'money',
    };
  }
  const out = { pill: 'Lease sent', jobs };
  if (lease.onPaper) {
    return {
      ...out,
      needsYou: true,
      title: 'Sign it together',
      line: 'Print it, and add the signed copy once everyone has.',
      primary: 'add_signed',
    };
  }
  if (lease.isMyTurn) {
    return {
      ...out,
      needsYou: true,
      title: 'Your turn to sign',
      line: `${who} ${are(who, 'have', 'has')} signed.`,
      primary: 'sign_lease',
    };
  }
  return { ...out, title: 'Out for signing', signers, quiet: 'see_lease' };
}

const listed = (names: readonly string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '');

const applications = (n: number) => (n === 1 ? '1 application' : `${n} applications`);

/**
 * What choosing needs, or shows. `waiting` is for when nothing else on the card needs anybody:
 * the landlord has the applications, or nobody was chosen.
 */
function applyingCard(
  facts: ApplyingFacts,
  toDecide: number,
): { now: Card | null; waiting: Card | null } {
  const { owner, applied, fresh, offered, saidNo, noneChosen, landlord, asked, unreached } = facts;
  if (offered) {
    return { now: offeredCard(offered), waiting: null };
  }
  const fell = saidNo ? 'The last offer was turned down.' : null;
  if (applied > 0) {
    if (asked && unreached) {
      return {
        now: {
          needsYou: true,
          title: `Our email didn’t reach ${landlord ?? 'the landlord'}`,
          primary: 'check_landlord',
          quiet: 'more',
        },
        waiting: null,
      };
    }
    if (owner || fresh > 0) {
      const others =
        toDecide > 0
          ? `${people(toDecide)} ${toDecide === 1 ? 'is' : 'are'} waiting to see it.`
          : null;
      return {
        now: {
          needsYou: true,
          title:
            asked && !owner
              ? `${fresh === 1 ? '1 new application' : `${fresh} new applications`}`
              : applications(applied),
          line: [fell, others].filter(Boolean).join(' ') || null,
          primary: owner ? 'choose' : 'see_applications',
          quiet: 'more',
        },
        waiting: null,
      };
    }
    return {
      now: null,
      waiting: {
        title: `${landlord ?? 'The landlord'} is choosing`,
        line: [fell, `${applications(applied)}.`].filter(Boolean).join(' '),
        quiet: 'more',
      },
    };
  }
  if (saidNo || noneChosen) {
    return {
      now: null,
      waiting: {
        needsYou: true,
        title: saidNo ? 'The offer was turned down' : 'Nobody was chosen',
        line: saidNo ? 'Nobody else is applying.' : 'Everyone who applied has been told.',
        primary: 'set_viewing',
        quiet: 'switch_off',
      },
    };
  }
  return { now: null, waiting: null };
}

/** What its place on Gaff needs, or says. Null for a home that isn't on it, or is in order. */
function listingCard({ takenOff, stillAvailable }: ListingFacts, now: Date): Card | null {
  if (takenOff) {
    return {
      pill: 'Off Gaff',
      needsYou: takenOff === 'decided',
      title: takenOff === 'checking' ? 'We’re checking this one' : 'We’ve taken this one off Gaff',
      line:
        takenOff === 'checking' ? 'Someone on our team is looking at it. We’ll email you.' : null,
      primary: takenOff === 'checking' ? null : 'see_why',
    };
  }
  if (!stillAvailable) return null;
  const { comesOffOn } = stillAvailable;
  return {
    ...(comesOffOn ? {} : { pill: 'Off Gaff' }),
    needsYou: true,
    title: 'Is it still available?',
    line: comesOffOn
      ? `It comes off Gaff on ${formatDate(comesOffOn, now)} unless you say so.`
      : 'It’s off Gaff until you say so, and nobody new is answered.',
    primary: 'still_available',
    quiet: 'its_let',
  };
}

export function cardFor(home: HomeFacts, now = new Date()): HomeCard {
  const nothing = {
    needsYou: false,
    line: null,
    primary: null,
    quiet: null,
    reply: null,
    days: [],
    whoCame: null,
    leaseId: home.lease?.id ?? null,
    signers: [],
    jobs: [],
    hasApplications: (home.applying?.applied ?? 0) > 0,
  };
  if (home.answering === 'waiting') {
    return {
      ...nothing,
      needsYou: true,
      pill: 'New enquiry',
      title: whoAsked(home.asked),
      line: 'Let Gaff answer?',
      primary: 'switch_on',
      quiet: 'not_now',
    };
  }
  if (home.question) {
    return {
      ...nothing,
      pill: home.answering === 'on' ? ANSWERING : 'Switched off',
      ...questionCard(home.question),
      needsYou: true,
    };
  }
  if (home.toSendBack) {
    const { who, amount } = home.toSendBack;
    return {
      ...nothing,
      pill: ANSWERING,
      needsYou: true,
      title: amount ? `Send ${who} back ${amount}` : `Did anything arrive from ${who}?`,
      line: amount ? 'It didn’t go ahead, so it all goes back.' : 'If it did, it all goes back.',
      primary: 'sent_back',
    };
  }
  if (home.lease) return { ...nothing, pill: '', ...leaseCard(home.lease, irishToday(now)) };
  const listing = home.listing ? listingCard(home.listing, now) : null;
  const isOff = home.listing?.takenOff || home.listing?.stillAvailable?.comesOffOn === null;
  if (listing && isOff) return { ...nothing, pill: ANSWERING, ...listing };
  if (home.answering === 'off') {
    if (listing) return { ...nothing, pill: 'Switched off', ...listing };
    return {
      ...nothing,
      pill: 'Switched off',
      title: 'You’re answering this one',
      line: soFar(home.asked),
      primary: 'switch_on',
      quiet: home.listing ? 'edit' : null,
    };
  }
  if (home.confirming) {
    return {
      ...nothing,
      pill: 'Switched on',
      title: 'We’re confirming your agency',
      line:
        home.asked.length === 1
          ? `${home.asked[0]} is answered as soon as that’s done.`
          : 'Everyone who asked is answered as soon as that’s done.',
      quiet: 'switch_off',
    };
  }
  const on = { ...nothing, pill: ANSWERING, quiet: 'switch_off' as const };
  const viewing = home.viewings ? viewingCard(home.viewings, now) : null;
  const choosing = home.applying
    ? applyingCard(home.applying, home.viewings?.toDecide ?? 0)
    : { now: null, waiting: null };
  // Who came is said while it's fresh. Then choosing, then whoever still wants to see it.
  const toMark = viewing?.whoCame ? viewing : null;
  const isBusy = viewing && (viewing.needsYou || (viewing.days?.length ?? 0) > 0);
  const card = toMark ?? choosing.now ?? (isBusy ? viewing : null) ?? choosing.waiting ?? viewing;
  // It can wait for anything that has somebody waiting on it.
  if (listing && !card?.needsYou) return { ...on, ...listing };
  if (card) return { ...on, quiet: null, ...card };
  const time = home.answered ? quickly(home.answered.seconds) : null;
  return {
    ...on,
    title: home.answered
      ? time
        ? `${home.answered.who} was answered in ${time}`
        : `${home.answered.who} has been answered`
      : 'Gaff is answering for this home',
    line: 'You don’t need to do anything.',
  };
}
