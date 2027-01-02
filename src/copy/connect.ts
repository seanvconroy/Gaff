import { type MailboxProviderKey, mailboxNames } from '@/domain/mailboxes/mailboxes';

/** Connecting the inbox enquiries arrive in. */
export const connectCopy = {
  title: 'Every enquiry, answered in minutes',
  lead: 'Connect the inbox they arrive in.',
  example: {
    asked: 'Hi, is this still available?',
    answered: 'Yes. Would you like to see it?',
    when: 'A minute later',
  },
  button: (provider: MailboxProviderKey) => `Connect ${mailboxNames[provider]}`,
  small: 'We only open enquiries. Disconnect any time.',
  problems: {
    cancelled: 'It isn’t connected yet. Nothing has changed in your inbox.',
    failed: 'That didn’t connect. Try again.',
    not_shared:
      'You can’t open that inbox from your account. Check the address, or ask whoever runs your email to share it with you.',
  },
  asksForIt: 'It asked for my IT person’s approval',

  choosing: {
    title: 'Which inbox do enquiries arrive in?',
    field: 'Email address',
    button: 'Connect',
  },

  waiting: {
    title: 'Your IT person approves it once',
    lead: 'We’ve written to them for you. Send it, and we’ll email you once they’ve approved.',
    send: 'Open it in an email',
    copy: 'Copy',
    again: 'Start again',
    subject: 'Could you approve Gaff for our email?',
    message: (input: { provider: MailboxProviderKey; url: string; from: string }) =>
      [
        'Hi,',
        '',
        `I’d like Gaff to answer enquiries about the homes we’re letting. ${mailboxNames[input.provider]} needs you to approve it once:`,
        '',
        input.url,
        '',
        'It can only read email, never send or change any, and it opens only enquiries from Daft, MyHome and our own website.',
        '',
        'Thanks,',
        input.from,
      ].join('\n'),
  },

  approved: {
    title: 'You’re approved',
    lead: 'Connect it now, and the next enquiry is answered.',
  },

  /** What the IT person sees when they come back. */
  forIt: {
    yes: {
      title: 'Gaff is approved',
      text: 'We’ve told whoever asked. You can close this page.',
    },
    no: {
      title: 'Gaff isn’t approved',
      text: 'Nothing has changed. To approve it, open the link you were sent again.',
    },
  },

  closed: {
    pill: 'Not connected',
    title: (provider: MailboxProviderKey) => `Connect ${mailboxNames[provider]} again`,
    line: 'It stopped letting us in, often after a new password. We’ll pick up what came in since.',
    button: 'Connect again',
  },

  settings: {
    title: (several: boolean) => (several ? 'Your inboxes' : 'Your inbox'),
    forwarding: 'Your enquiries reach Gaff by a forwarding rule.',
    disconnect: 'Disconnect',
    disconnectTitle: (address: string) => `Disconnect ${address}?`,
    disconnectText: {
      outlook: 'Gaff stops reading it now. Renters you already have stay.',
      gmail:
        'Gaff stops reading it now. Renters who haven’t been on their page yet are deleted, and the rest stay.',
    } satisfies Record<MailboxProviderKey, string>,
    another: 'Connect another inbox',
    newHomes: 'New homes',
    newHomesOn: 'Gaff answers from the first enquiry',
    newHomesOff: 'Gaff asks you about each one',
    askMe: 'Ask me first',
    answerAll: 'Answer them all',
    website: 'Your website’s enquiries come from',
    websiteHint: 'The address they’re sent from, like website@example.ie',
    save: 'Save',
    saved: 'Saved',
  },
} as const;
