import { questionsIn } from '@/domain/answers/guardrails';
import { formatRent } from '@/lib/format';

/**
 * What renters ask about most, each with one plain wording. A question in its simplest form
 * ("Hi, is there any parking?") is read by this code alone: two people asking about the same
 * thing are one question, answered once, and nothing they wrote goes any further. Anything with
 * more to it ("How much is the parking?", "Is there private parking?") has no topic, and keeps
 * its own words: an answer to one question is never given to a different one.
 */
interface Topic {
  /** The question as Gaff asks it. */
  ask: string;
  /** "I've asked Aoife about parking". */
  about: string;
  /** What "Yes" and "No" are sent as. */
  yes: string;
  no: string;
  /** The thing itself, in the words people use. */
  noun: string;
}

const thereIs = { yes: 'Yes, there is.', no: 'No, sorry, there isn’t any.' };
const thereIsOne = { yes: 'Yes, there is.', no: 'No, sorry, there isn’t one.' };

export const topics = {
  parking: {
    ask: 'Is there parking?',
    about: 'parking',
    ...thereIs,
    noun: '(?:car ?)?parking|car ?park',
  },
  lift: { ask: 'Is there a lift?', about: 'a lift', ...thereIsOne, noun: 'lift|elevator' },
  balcony: {
    ask: 'Is there a balcony?',
    about: 'a balcony',
    ...thereIsOne,
    noun: 'balcony',
  },
  garden: { ask: 'Is there a garden?', about: 'a garden', ...thereIsOne, noun: 'garden' },
  washing_machine: {
    ask: 'Is there a washing machine?',
    about: 'a washing machine',
    ...thereIsOne,
    noun: 'washing machine|washer',
  },
  dishwasher: {
    ask: 'Is there a dishwasher?',
    about: 'a dishwasher',
    ...thereIsOne,
    noun: 'dish ?washer',
  },
  storage: {
    ask: 'Is there any storage?',
    about: 'storage',
    ...thereIs,
    noun: 'storage',
  },
  bikes: {
    ask: 'Is there somewhere to keep a bike?',
    about: 'bike storage',
    ...thereIs,
    noun: '(?:bike|bicycle) (?:storage|parking|shed|rack)|somewhere (?:safe )?to (?:keep|store|leave) (?:a|my) (?:bike|bicycle)',
  },
  broadband: {
    ask: 'Is there broadband?',
    about: 'broadband',
    ...thereIs,
    noun: 'broadband|internet|wi-?fi',
  },
} as const satisfies Record<string, Topic>;
export type TopicKey = keyof typeof topics;
export const topicKeys = Object.keys(topics) as TopicKey[];

export const isTopic = (key: string | null): key is TopicKey => key !== null && key in topics;

/** "Hi, just wondering if there is any … at the apartment?" round the thing itself. */
const OPENS = String.raw`(?:(?:hi|hello|hey|and|also|just|please|so|is it possible to know if|(?:i am |i['’]m |was )?(?:just )?wondering (?:if|whether)|(?:can|could) you (?:tell me|let me know) (?:if|whether))[ ,]+)*(?:is there|are there|there is|there['’]s|does (?:it|this|that|(?:the|this) (?:apartment|flat|house|home|property|place|studio))(?: also)? (?:have|come with)|(?:it|the (?:apartment|flat|house|home|property|place|studio)) (?:has|comes with)|do you have)`;
const ANY = String.raw`(?: (?:a|an|any|some|car))*`;
const TAIL = String.raw`(?: (?:space|spaces|available|there|in it|with it|(?:at|with|in|for) (?:the|this) (?:apartment|flat|house|home|property|place|building|studio)))*`;

const patterns = topicKeys.map((key) => ({
  key,
  simplest: new RegExp(`^${OPENS}${ANY} (?:${topics[key].noun})${TAIL}$`, 'i'),
}));

/** The topic of a question in its simplest form, or null. */
export function topicOf(question: string): TopicKey | null {
  const plain = question
    .replace(/[?!.\s]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length > 120) return null;
  return patterns.find(({ simplest }) => simplest.test(plain))?.key ?? null;
}

/** Can "Yes" or "No" answer it? "Is the heating gas or electric?" can't be. */
export function isYesOrNo(question: string): boolean {
  return (
    /^(?:(?:and|also|so|hi|hello|just)[ ,]+)*(?:is|are|does|do|did|can|could|would|will|has|have)\b/i.test(
      question.trim(),
    ) && !/\bor\b/i.test(question)
  );
}

/** What is sent for a tap on "Yes" or "No". */
export function saidAs(tap: 'yes' | 'no', question: string): string {
  const topic = topicOf(question);
  if (topic) return topics[topic][tap];
  return tap === 'yes' ? 'Yes.' : 'No, sorry.';
}

/** "Is it still available?", and nothing else: "Is the parking available?" is about parking. */
const IS_IT_AVAILABLE =
  /^(?:(?:hi|hello|hey|and|also|so)[ ,]+)*is (?:it|this|that|(?:this |the )?(?:apartment|flat|house|home|property|place|studio|room)) (?:still )?(?:available|free|for rent|to let|to rent|going|on the market|vacant)\s*\??$/i;

/** What the first email says itself: that it's available, and how to see it. */
const THE_LETTER_ANSWERS = [
  /\bstill\s+(?:available|for rent|to let|to rent|going|free|on the market|open|vacant)\b/i,
  IS_IT_AVAILABLE,
  /\bviewings?\b/i,
  /\b(?:view|see|visit|look at|come (?:and|to) see|have a look at|get a look at)\s+(?:it|this|that|the)\b/i,
];

/** What a first message asks that its answer, the first email, doesn't already say. */
export function askedInFirstMessage(message: string): string[] {
  const asked = questionsIn(message).filter(
    (question) => !THE_LETTER_ANSWERS.some((said) => said.test(question)),
  );
  // Asked twice in two ways, it's one question.
  const seen = new Set<string>();
  return asked.filter((question) => {
    const key = topicOf(question) ?? sameWords(question);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Two questions in the same words, whatever their capitals and punctuation. */
export function sameWords(question: string): string {
  return question
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * About the home, so its answer is the same for everyone. "Could we move in sooner?" is about
 * the person asking, and only they are told.
 */
export function isAboutTheHome(question: string): boolean {
  return (
    topicOf(question) !== null || !/\b(?:i|me|my|mine|we|us|our|ours)\b|\bi['’]/i.test(question)
  );
}

/**
 * Someone saying they need something because of a disability or an illness. It goes straight to
 * a person, in full: never to the AI, never told to anyone else who asks, never counted.
 */
export function asksForAnAdjustment(text: string): boolean {
  return /\b(?:wheel ?chair|disab(?:led|ility|ilities)|mobility (?:aid|scooter|issue|issues|problem|problems|difficult\w*)|(?:step-?free|level|disabled) access|accessible|accessibility|grab ?rails?|stair ?lift|hearing (?:aid|loop)|(?:deaf|blind|visually impaired|partially sighted)|autis\w+|epilep\w+|medical (?:condition|needs?|reasons?)|(?:my|his|her|their|our) (?:illness|condition|carer))\b/i.test(
    text,
  );
}

/** What Gaff can say from the home's own record, with no AI: that it's open, its rent, its BER. */
export function answerFromHome(
  question: string,
  home: { monthlyRentCents: number | null; berRating: string | null },
  offered = false,
): string | null {
  const plain = question.replace(/[?!.\s]+$/, '').trim();
  if (IS_IT_AVAILABLE.test(plain)) {
    return offered ? 'It has just been offered to someone.' : 'Yes, it’s still available.';
  }
  if (
    home.monthlyRentCents !== null &&
    /^(?:how much(?: is| does| would)?(?: the| it)?(?: monthly)?(?: rent| cost| a month| per month)*|what(?:['’]?s| is| would)? the(?: monthly)? (?:rent|price)(?: a month| per month| be)?)$/i.test(
      plain,
    )
  ) {
    return `It’s ${formatRent(home.monthlyRentCents)}.`;
  }
  if (
    home.berRating &&
    /^what(?:['’]?s| is)? (?:the|its) (?:ber|energy)(?: rating)?$/i.test(plain)
  ) {
    return `The BER is ${home.berRating}.`;
  }
  return null;
}

/**
 * "Thanks!", "Ok, great. Priya": nothing in it for anyone to answer. Every word has to be one of
 * these or their own name, so "No longer interested" still reaches a person.
 */
export function saysNothingMore(text: string, name = ''): boolean {
  const own = new Set(name.toLowerCase().split(/[^\p{L}]+/u));
  const left = text
    .toLowerCase()
    .replace(
      /\b(?:hi|hello|hey|thank you|thanks?|many|so|very|much|a lot|a million|a mill|ok|okay|great|perfect|lovely|brilliant|cheers|grand|cool|sound|no problem|that['’]s|good to know|got it|kind|best|warm|regards|all the best|for|your|the|reply|help|getting back to me|gaff|sent from my \w+)\b/g,
      ' ',
    )
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return left.every((word) => own.has(word));
}

/** "Yes please, I'd love to see it": a reply by email that asks to view. */
export function asksToView(text: string): boolean {
  if (/\b(?:don['’]?t|do not|no longer|not|can['’]?t|cannot|won['’]?t)\b/i.test(text)) return false;
  return (
    /^\s*(?:hi[^\n,]*,\s*)?yes\b(?:[ ,.!]|please|$)/i.test(text) ||
    /\b(?:i['’]?d|i would|we['’]?d|we would|i|we)\s+(?:really\s+)?(?:like|love|want)\s+to\s+(?:view|see|visit|come|have a look)\b/i.test(
      text,
    ) ||
    /\b(?:arrange|book|schedule|organise|set up)\s+(?:a|the)\s+viewing\b/i.test(text)
  );
}
