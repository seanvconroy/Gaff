import { type ToldQuestion, stillToAsk } from '@/domain/enquiries/told';
import type { RenterAnswers } from '@/domain/criteria/answers';
import { applyingCopy, applyingLine } from './applying';
import { formatDate, formatDateTime } from '@/lib/format';
import type { RenterApplying } from '@/server/applying/apply';
import type { RenterViewing } from '@/server/home-viewings/renter';

/** The words on a renter's own page on the new letting side. */
export const enquiryPageCopy = {
  askToView: 'Ask to view',
  ask: 'Ask a question',
  progress: (step: number, of: number) => `Step ${step} of ${of}`,
  replyToReach: 'Reply to our email to reach a person.',
  /** What's sent with "Ask to view", from their own profile. */
  fromProfile: 'From your profile',
  fromEnquiry: 'You’ve told us',
  change: 'Change',
  save: 'Save',
  changeTitle: 'Your move',
  changeFailed: 'That didn’t save. Check your connection and try again.',
  questions: {
    stayMonths: 'How long would you like to stay?',
    moveInDate: 'When would you like to move in?',
    occupants: 'How many people are moving in?',
    hasPets: 'Do you have any pets?',
  } satisfies Record<ToldQuestion, string>,
  /** Assistance dogs never count as pets. */
  petsHint: 'An assistance dog isn’t a pet.',
  anotherDay: 'Another day',
  asked: {
    title: 'You’ve asked to view',
    line: (person: string) => `${person} will send you times. First to ask, first invited.`,
  },
  profile: {
    title: 'Skip the questions next time?',
    continueWith: { google: 'Continue with Google', apple: 'Continue with Apple' },
    email: 'Use my email',
    notNow: 'Not now',
    kept: 'Kept for next time. Your next home skips the questions.',
    otherEmail: 'You enquired with a different email, so nothing was kept.',
  },
  waiting: {
    title: 'You’re on the list',
    line: 'We’ll email you as soon as there’s a time for you.',
  },
  pick: {
    title: 'Come and see it',
    line: (person: string, days: string) => `${days}, with ${person}`,
    button: 'Pick a time',
    book: (time: string) => `Book ${time}`,
    cant: (day: string) => `I can’t make ${day}`,
    cantAny: 'I can’t make any of these',
    gone: 'That time has just gone. Pick another.',
  },
  full: {
    title: 'The times have all gone',
    line: 'If one comes free, you’ll see it here. If there are more, we’ll email you.',
  },
  cant: {
    title: 'No problem',
    line: (person: string) => `If ${person} has other times, we’ll email you.`,
    after: 'I can make it after all',
  },
  notInvited: {
    title: 'We can’t offer you a viewing',
    line: (person: string) =>
      `${person} is showing the home to others. If that changes, we’ll email you.`,
  },
  booked: {
    line: (person: string) => `${person} will meet you at the home. We’ll remind you before then.`,
    calendar: 'Add to my calendar',
    change: 'Change or cancel',
    changeTitle: 'Pick another time',
    noOthers: 'There are no other times just now.',
    move: (time: string) => `Move to ${time}`,
    keep: (time: string) => `Keep ${time}`,
    cant: 'I can’t come',
  },
  didYouCome: {
    title: 'Did you make it?',
    line: (day: string) => `You were booked in on ${day}.`,
    yes: 'Yes',
    no: 'No',
  },
  missed: {
    title: 'Sorry we missed you',
    line: 'Would you still like to see it?',
    button: 'Ask for another time',
  },
  sheet: {
    title: 'Ask about the home',
    who: 'You’re asking Gaff, an AI assistant.',
    examples: ['Is there parking?', 'Is there a lift?', 'What’s the heating?'],
    field: 'Your question',
    send: 'Send',
    sending: 'Gaff is answering',
    failed: 'That didn’t send. Check your connection and try again.',
  },
} as const;

/** What a question Gaff can't answer gets back, there and then. */
export const askedFor = (person: string, isMessage: boolean) =>
  isMessage
    ? `I’ve passed that on to ${person}, who’ll email you.`
    : `I’ll ask ${person}, and email you the answer.`;

/** A home's line in a renter's Enquiries: what its own page says, in a few words. */
export function enquiryStanding(page: {
  application: { answers: RenterAnswers };
  viewing: RenterViewing | null;
  applying: RenterApplying;
}): { line: string; needsYou: boolean } {
  const { viewing, applying } = page;
  if (applying.askedBy) {
    return { line: applyingCopy.together.title(applying.askedBy), needsYou: true };
  }
  if (applying.standing) return applyingLine(applying.standing);
  if (!viewing) return { line: 'Ask to view', needsYou: true };
  const { standing, booking } = viewing;
  switch (standing.at) {
    case 'asked':
      return stillToAsk(page.application.answers).length > 0
        ? { line: 'A quick question', needsYou: true }
        : { line: enquiryPageCopy.asked.title, needsYou: false };
    case 'pick':
      return { line: enquiryPageCopy.pick.button, needsYou: true };
    case 'booked':
      return { line: `Viewing booked: ${formatDateTime(booking!.startsAt)}`, needsYou: false };
    case 'did_you_come':
      return { line: `${formatDate(booking!.startsAt)}: did you make it?`, needsYou: true };
    case 'waiting':
    case 'full':
    case 'cant':
      return { line: 'On the list for a viewing', needsYou: false };
    case 'not_invited':
      return { line: 'Not invited to view', needsYou: false };
    case 'came':
    case 'past':
      return { line: 'Would you like to live here?', needsYou: true };
    case 'missed':
      return { line: 'You missed the viewing', needsYou: false };
  }
}
