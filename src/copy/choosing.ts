/** Choosing who is offered a home: an owner letting their own, an agent, and their landlord. */
const count = (n: number) => (n === 1 ? '1 application' : `${n} applications`);

export const choosingCopy = {
  card: {
    choose: 'Choose',
    see: 'See them',
    checkEmail: 'Check their email',
    checks: 'See their checks',
    checkId: 'Check it',
    ownId: 'Show who you are',
    applications: 'Applications',
  },
  /** An agent, with applications to bring to the landlord. */
  list: {
    title: count,
    line: 'Your landlord chooses from a page like this one.',
    lineKnown: (landlord: string) => `${landlord} chooses from a page like this one.`,
    lineSent: (landlord: string) => `${landlord} has these, on a page of their own.`,
    send: (landlord: string | null) => (landlord ? `Send to ${landlord}` : 'Send to the landlord'),
    sendFresh: (n: number) => (n === 1 ? 'Send the new one' : `Send the ${n} new ones`),
    sending: 'Sending',
    who: 'Who owns the home?',
    name: 'Their name',
    email: 'Their email',
    addSecond: 'Two people own it',
    second: { name: 'The second owner’s name', email: 'The second owner’s email' },
    change: 'Change their details',
    told: 'They’ve told me who',
    empty: 'Nobody is applying just now',
  },
  choose: {
    title: (name: string | null) => (name ? `Who would you like, ${name}?` : 'Who would you like?'),
    agentTitle: 'Who did they choose?',
    offerTo: (who: string) => `Offer it to ${who}?`,
    next: 'We’ll check their ID, that they can pay and their last landlord. Everyone else hears today.',
    offer: 'Offer it',
    none: 'None of these',
    noneTitle: 'None of these?',
    noneLine: 'Everyone here is told, and the home can be shown to more people.',
    noneButton: 'Tell them',
    failed: 'That didn’t send. Check your connection and try again.',
  },
  offered: {
    title: (who: string) => `It’s offered to ${who}`,
    line: 'They’ve been told, and so has everyone else.',
    takeBack: 'Choose someone else',
    takeBackTitle: (who: string) => `Take it back from ${who}?`,
    takeBackLine: 'They’re told, and the home is open again to everyone who stayed on the list.',
    takeBackButton: 'Take it back',
  },
  landlord: {
    thanks: (name: string) => `Thanks, ${name}`,
    next: (person: string, who: string) =>
      `${person} takes it from here. You sign the lease once ${who} ${/ and /.test(who) ? 'have' : 'has'}.`,
    nobody: (person: string) => `When somebody applies, ${person} will send them to you.`,
    nobodyTitle: 'Nobody is waiting for an answer',
  },
} as const;
