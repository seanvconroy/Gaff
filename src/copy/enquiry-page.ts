/** The words on a renter's own page on the new letting side. */
export const enquiryPageCopy = {
  askToView: 'Ask to view',
  askedToView: 'You’ve asked to view',
  willSendTimes: (person: string) => `${person} will send you times.`,
  ask: 'Ask a question',
  progress: (step: number, of: number) => `Step ${step} of ${of}`,
  replyToReach: 'Reply to our email to reach a person.',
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
