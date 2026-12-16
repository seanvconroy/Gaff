/**
 * The words of a home's public page on Gaff (UX-LS-1 to UX-LS-11, UX-TS-3), and of the screens
 * opened from it. Plain, warm Irish English. One reassurance line, under the action (UX-LS-4);
 * no counters, no countdowns, nothing to hurry anyone (UX-LS-9); nothing called "who it suits"
 * (rule 3). The letting details are Gaff's own fixed words, from `src/domain/criteria`.
 */
export const homePageCopy = {
  /** Q87: the page's one primary action. It opens the home's questions (UX-AV). */
  enquire: 'Enquire',
  /** "Call 01 234 5678": the number is on the button, and a phone rings it. */
  call: (number: string) => `Call ${number}`,
  /** Q87: Share and Save, over the photos. */
  share: (address: string) => `Share ${address}`,
  linkCopied: 'Link copied',
  features: 'Features',
  showAllFeatures: (count: number) => `Show all ${count}`,
  lettingDetails: 'Letting details',
  /** Q87: the map of where the home is. */
  where: 'Where it is',
  map: {
    label: (address: string) => `Map showing where ${address} is`,
    /** On the map of a home shown within about 150 metres (a private landlord's, M38). */
    approximate: 'Approximate location',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    failed: 'We couldn’t load the map. Try again in a moment.',
  },
  /** BA-15, Q87: under the address of a home in a development, and over its other homes. */
  moreHomes: (development: string) => `More homes in ${development}`,
  seeDevelopment: (development: string) => `See ${development}`,
  /** UX-MT-10: a signed-in renter's kept answers, beside the letting details. */
  yourAnswers: 'From the answers on your profile:',
  about: 'About this home',
  showMore: 'Show more',
  showLess: 'Show less',
  ber: 'Energy rating',
  /** M40 (BA-14): under the rating, where the lister gave it. */
  berNumber: (number: string) => `BER number ${number}`,
  /** M44 (BA-14): a link out to a video or virtual tour. */
  tour: (host: string) => `Watch the tour on ${host}`,
  opensElsewhere: '(opens on another site)',
  /**
   * UX-LP-5, M52 (BA-14): the lister has stopped taking enquiries. The page stays, without
   * "Ask to view". Fixed words, for the solicitor's list.
   */
  closed: {
    title: 'This home is no longer taking enquiries',
    text: 'Whoever is letting it has stopped taking new enquiries.',
    otherHomes: 'See homes on Gaff',
  },
  letBy: 'Let by',
  /** In the action card: "Let by Liffey Quay". */
  letByName: (name: string) => `Let by ${name}`,
  licence: (number: string) => `PSRA licence ${number}`,
  /** Q47, UX-TS-1: beside a private landlord's first name. */
  identityVerified: 'Identity verified',
  report: 'Report this listing',
  /** M73, M74: up to three live homes like it nearby, on its page and once it's let. */
  similar: 'Similar homes nearby',
  let: {
    title: 'This home has been let',
    text: 'It’s no longer taking enquiries.',
    otherHomes: (place: string) => `See other homes in ${place}`,
  },
  notAvailable: {
    title: 'This home isn’t on Gaff',
    text: 'It may have been let, or taken off Gaff by whoever was letting it.',
    action: 'See homes on Gaff',
  },
} as const;

/**
 * UX-TS-3, BA-9: "Report this listing": one question with tap answers, then an email for the
 * outcome if they want it. No account needed.
 */
export const reportCopy = {
  pageTitle: 'Report this listing',
  title: 'What’s wrong with this listing?',
  reasons: {
    scam: 'It looks like a scam',
    wrong_details: 'The details are wrong',
    unfair: 'It’s unfair about who can apply',
    something_else: 'Something else',
  },
  note: 'What’s wrong?',
  noteHint: 'A few words is enough.',
  continue: 'Continue',
  /** BA-9 (M96): the second screen: an email for the outcome, if they want it. */
  email: {
    title: 'Would you like to hear what we decide?',
    label: 'Your email',
    hint: 'We’ll email you once, with what Gaff’s team decided, then delete it.',
  },
  send: 'Send report',
  sending: 'Sending…',
  back: 'Back to the home',
  previous: 'Back',
  sent: {
    title: 'Thanks for telling us',
    /** M96, M97: acknowledged at once, with when a person will look. */
    text: (by: string, emailed: boolean) =>
      `A person on Gaff’s team will look at it by ${by}.${emailed ? ' We’ll email you what we decide.' : ' You don’t need to do anything else.'}`,
    soon: 'A person on Gaff’s team will look at it within one working day. You don’t need to do anything else.',
    action: 'Back to the home',
  },
  /** M96: more than 10 reports in a day from one network address. */
  limited: {
    title: 'You’ve sent a lot of reports today',
    text: 'You can send more tomorrow. If something is urgent, contact the Gardaí.',
  },
  gone: 'This home isn’t on Gaff any more, so there’s nothing to report.',
} as const;
