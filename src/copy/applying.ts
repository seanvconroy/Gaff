import type { ApplyingStanding } from '@/domain/applying/applying';

/** What a renter sees about applying, on their own page on the new letting side. */
export const applyingCopy = {
  apply: {
    title: 'Would you like to live here?',
    you: 'You',
    who: 'Who’s moving in',
    add: 'Add who’s moving in with you',
    addAnother: 'Add someone else',
    justMe: 'It’s just me',
    sheet: 'Who’s moving in with you?',
    sheetLine: 'Each adult gets an email of their own.',
    name: 'Their name',
    email: 'Their email',
    addButton: 'Add',
    remove: (name: string) => `Remove ${name}`,
    nameMissing: 'Enter their name.',
    emailMissing: 'Enter their email address.',
    emailYours: 'That’s your own email. Each adult needs one of their own.',
    emailTwice: 'You’ve added that email already.',
    words: 'A few words, if you like',
    wordsExample: 'Why this home suits you',
    button: 'Apply',
    foot: 'No documents now. Only if you’re chosen.',
    failed: 'That didn’t send. Check your connection and try again.',
  },
  /** Somebody who asked about the home themselves has been added to another's application. */
  together: {
    title: (by: string) => `Are you moving in with ${by}?`,
    line: (by: string) => `${by} has applied with you. Your own enquiry stands until you say yes.`,
    yes: 'Yes, I am',
    no: 'No, I’m not',
  },
  household: 'Applying with',
  applied: {
    title: 'You’ve applied',
    line: (person: string, owner: boolean) =>
      owner
        ? `${person} reads every one. You’ll hear either way.`
        : `${person} brings it to the landlord. You’ll hear either way.`,
  },
  offered: {
    title: 'It’s yours, if you’d like it',
    line: 'Three quick checks, then the lease.',
  },
  someoneElse: {
    title: 'This one went to someone else',
    line: 'That can still change. Stay on the list and you’ll hear if it does.',
    button: 'Stay on the list',
  },
  stays: { title: 'You’re on the list', line: 'If the home comes free, we’ll email you.' },
  let: { title: 'This one has been let', line: 'We’ve nothing else to ask you about it.' },
  withdrawnHome: {
    title: 'This one isn’t being let now',
    line: 'We’ve nothing else to ask you about it.',
  },
  noneChosen: {
    title: 'We can’t offer you this one',
    line: 'The home is being shown to more people.',
  },
  withdrawn: { title: 'Thanks for telling us', line: 'You’re off the list for this home.' },
  leave: {
    applied: 'I’m no longer interested',
    offered: 'No, it’s not for me',
    member: 'I’m not moving in',
    sheet: {
      applied: 'Take your application back?',
      offered: 'Turn it down?',
      member: 'Not moving in?',
    },
    line: {
      applied: (others: string | null) =>
        others ? `That’s for you and ${others}.` : 'You won’t hear any more about this home.',
      offered: () => 'The home is offered to somebody else.',
      member: (others: string | null) => `We’ll tell ${others}. Their application stands.`,
    },
    button: { applied: 'Take it back', offered: 'Turn it down', member: 'I’m not moving in' },
  },
} as const;

/** A home's line in a renter's Enquiries, once applying has something to say. */
export function applyingLine(standing: ApplyingStanding): { line: string; needsYou: boolean } {
  switch (standing.at) {
    case 'applied':
      return { line: applyingCopy.applied.title, needsYou: false };
    case 'offered':
      return { line: applyingCopy.offered.title, needsYou: true };
    case 'someone_else':
      return standing.stays
        ? { line: 'On the list, if it comes free', needsYou: false }
        : { line: 'Went to someone else', needsYou: false };
    case 'none_chosen':
      return { line: 'Not chosen', needsYou: false };
    case 'withdrawn':
      return { line: 'No longer applying', needsYou: false };
  }
}
