import { possessive } from '@/copy/templates/first-reply';
import { type LegalSection, link, list, p } from './types';

/**
 * UX-LG-8: the notice an agent or landlord gives the renters who enquire about their home (GDPR
 * Articles 13 and 14), at `/privacy/<their Gaff address>`. It is linked from every first reply
 * and from the foot of every page a renter's link opens. A FIRST DRAFT for the solicitor.
 *
 * It is the lister's notice, in the lister's voice ("we"), because the lister decides what the
 * details are for. Kept general (Q73, 16 December 2026), but it still says what each stage asks
 * for (rule 2), because a renter needs to know that documents wait until they're chosen, and
 * when their details go: the retention job's own period (rule 9, `RETENTION_PERSONAL_DAYS`,
 * `RETENTION_RECORD_MONTHS`).
 */
export function listerNoticeIntro(name: string): string {
  return `${name} is responsible for your details. Gaff is the software ${name} uses to answer enquiries, arrange viewings and let this home. Gaff uses your details only for this home, on ${possessive(name)} behalf.`;
}

export function listerNoticeSections(input: {
  /** Who lets the home, as renters see them. */
  name: string;
  /** How long after the letting closes personal details are deleted. */
  days: number;
  /** How long the record without personal details is kept. */
  recordMonths: number;
}): LegalSection[] {
  const { name, days, recordMonths } = input;
  return [
    {
      id: 'what',
      title: 'What we ask for, and when',
      blocks: [
        p('You’re asked only for what each stage needs, and only if you get that far:'),
        list(
          'When you enquire: your name, your contact details and your message.',
          'Before a viewing: your answers to the questions we ask everyone, such as when you could move in.',
          'If you apply: how you earn and your income. Housing support counts as income.',
          'If you’re chosen, or you’re the backup: an identity check, your work and income documents, and references.',
          'If you become the tenant: what’s needed to set up and register the tenancy.',
        ),
        p(
          'Most of it comes from you. If you enquired on Daft or MyHome, they passed us your enquiry, and your referees give their own answers.',
        ),
        p(
          'We don’t ask for documents, bank statements, ID or your PPS number before you’re chosen. We never ask about your gender, your family, your nationality, your age, your religion, a disability, or whether you get housing assistance or any social welfare payment.',
        ),
      ],
    },
    {
      id: 'why',
      title: 'Why we’re allowed to use them',
      blocks: [
        p(
          'To take the steps you’ve asked for before a tenancy, and then to carry it out; because we have a legitimate interest in letting the home fairly; because the law requires some of it, such as registering a tenancy; and, for an identity check, with your consent.',
        ),
      ],
    },
    {
      id: 'ai',
      title: 'An AI assistant helps, and a person decides',
      blocks: [
        p(
          `An AI assistant helps with replies and paperwork. Your name and contact details are taken out of what is sent to the AI model wherever possible. Gaff never recommends or turns down anyone: a person at ${name} makes every decision about who views, who is offered the home and what is signed.`,
        ),
      ],
    },
    {
      id: 'who-sees',
      title: 'Who sees your details',
      blocks: [
        list(
          `${name}, and their team.`,
          'The home’s owner, where that isn’t us, for the applicants chosen.',
          'Your referees, who are told the home you’ve applied for.',
          [
            'Gaff, and the companies it uses to run its service, described in ',
            link('Gaff’s privacy notice', '/privacy#who-sees'),
            '.',
          ],
        ),
        p('Your details are never sold, and never used for advertising.'),
      ],
    },
    {
      id: 'how-long',
      title: 'How long we keep them',
      blocks: [
        p(
          `If you don’t get the home, your details are deleted automatically ${days} days after it’s let or the letting closes. Documents and references are deleted sooner, once they’ve served their purpose. A record of the letting with no personal details in it is kept for ${recordMonths} months, so we can show how decisions were made.`,
        ),
      ],
    },
    {
      id: 'your-rights',
      title: 'Your rights',
      blocks: [
        p(
          'You can ask to see your details, have them corrected or deleted, object to how they’re used, or have a copy in a form a computer can read. Reply to any of our emails, or use “Talk to a person” on your page. It’s free, and we answer within one month.',
        ),
        p(
          'You can also complain to the Data Protection Commission, at ',
          link('dataprotection.ie', 'https://www.dataprotection.ie'),
          '. If you keep a profile on Gaff, ',
          link('Gaff’s privacy notice', '/privacy'),
          ' covers it.',
        ),
      ],
    },
  ];
}
