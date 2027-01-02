/** The words for setting a home's viewings, on the new letting side. */
const people = (n: number) => (n === 1 ? '1 person' : `${n} people`);

export const setViewingCopy = {
  title: 'When suits you?',
  day: 'Day',
  anotherDay: 'Another day',
  time: 'Time',
  anotherTime: 'Another time',
  from: 'From',
  to: 'To',
  /** "10am to 12pm, 20 minutes each." */
  length: (range: string | null, minutes: number, atATime: number) =>
    `${range ? `${range}, ` : ''}${minutes} minutes each, ${people(atATime)} at a time.`,
  change: 'Change',
  minutes: 'How long each',
  atATime: 'At a time',
  fewer: 'Fewer',
  more: 'More',
  order: 'First to ask, first invited.',
  who: 'See who',
  whoTitle: 'Who’s invited',
  whoHint: 'In the order they asked. Anyone you untick is told we can’t offer them a viewing.',
  done: 'Done',
  invite: (n: number) => `Invite ${people(n)}`,
  add: 'Add this viewing',
  sending: 'Sending…',
  /** People who asked after the viewing was set. */
  moreTitle: (n: number) => (n === 1 ? '1 more person' : `${n} more people`),
  moreLead: (free: number) =>
    free > 0
      ? 'Each picks a time that’s free.'
      : 'Every time is taken, so they go on the list for the next one.',
  addTime: 'Add another time',
  move: {
    title: (day: string) => `Move ${day}?`,
    which: 'Which viewing?',
    lead: (n: number) =>
      n === 0
        ? 'Nobody has booked yet.'
        : `${n === 1 ? '1 person has' : `${n} people have`} booked. We’ll tell them, and they pick again.`,
    button: 'Move it',
    cancel: 'Call it off',
  },
  failed: 'That didn’t send. Check your connection and try again.',
} as const;

export const viewingCardCopy = {
  set: 'Set a viewing',
  seeWho: 'See who',
  free: 'Free',
  menu: (address: string) => `More for ${address}`,
  addTime: 'Add another viewing',
  change: 'Move or call off',
  details: 'Photos and details',
  switchOff: 'Switch off',
  /** Only where DEV_TOOLS is on. */
  finish: 'Testing: the viewing’s over',
  came: 'Who came?',
  done: 'Done',
} as const;
