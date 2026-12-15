import { possessive } from '@/copy/templates/first-reply';
import { type LegalSection, link, list, p, table } from './types';

/**
 * UX-LG-8: the notice an agent or landlord gives the renters who enquire about their home (GDPR
 * Articles 13 and 14), at `/privacy/<their Gaff address>`. It is linked from every first reply
 * and from the foot of every page a renter's link opens. A FIRST DRAFT for the solicitor.
 *
 * It is the lister's notice, in the lister's voice ("we"), because the lister decides what the
 * details are for. Gaff writes it for them from what Gaff actually collects at each stage (rule
 * 2), so no lister can ask for more than it says. The periods are the retention job's own
 * (rule 9): `RETENTION_PERSONAL_DAYS`, `RETENTION_RECORD_MONTHS`, `BACKSTOP_DAYS`.
 *
 * The earlier notice covered the first stage only, and said details "came with your enquiry
 * from Daft or MyHome". A renter can now enquire on Gaff itself, and the later stages collect
 * more, so this covers the whole letting.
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
        p('You’re asked only what each stage needs, and only if you get that far.'),
        table(
          'What is collected at each stage',
          ['When', 'What', 'Why'],
          [
            [
              'When you enquire',
              'Your name, your email address, your phone number if you gave one, and your message',
              'To answer you',
            ],
            [
              'Before a viewing',
              'Your answers to the questions we ask everyone: when you could move in, how long you’d like to stay, how many people would live there and whether you have pets. A mobile number, if you ask for reminders by text',
              'To arrange viewings fairly',
            ],
            [
              'If you apply',
              'How you earn and your monthly income. Housing support counts as income, and you’re never asked whether you get it',
              'To see that the rent is affordable, by the same rule for everyone',
            ],
            [
              'If you’re chosen, or you’re the backup',
              'The result of a photo ID check and the name on your ID. Your work and income documents, and what they show. Your referees’ names, email addresses and answers',
              'To confirm what you’ve told us before a tenancy is offered',
            ],
            [
              'If you become the tenant',
              'Your signed tenancy agreement and the inventory. Your PPS number, only if you choose to give it',
              'To set up the tenancy, and to register it with the Residential Tenancies Board',
            ],
          ],
        ),
        p(
          'We don’t ask for documents, bank statements, ID or your PPS number before you’re chosen. We never ask about your gender, your family, your nationality, your age, your religion, a disability, or whether you get housing assistance or any social welfare payment.',
        ),
      ],
    },
    {
      id: 'where-from',
      title: 'Where your details come from',
      blocks: [
        p(
          'From you. If you enquired on Daft or MyHome, they passed us your name, your email address, your phone number and your message. If you keep a profile on Gaff, you choose each time what goes from it to us. Your referees give their own answers.',
        ),
      ],
    },
    {
      id: 'why',
      title: 'Why we’re allowed to use them',
      blocks: [
        list(
          'To take the steps you’ve asked for before a tenancy agreement, and then to carry it out.',
          'Because we have a legitimate interest in letting the home fairly and being able to show how we chose.',
          'Because the law requires it: a landlord must register a tenancy with the Residential Tenancies Board.',
          'With your consent, for a photo ID check. You can say no, though we may not then be able to offer you the home.',
        ),
      ],
    },
    {
      id: 'ai',
      title: 'An AI assistant helps, and a person decides',
      blocks: [
        p(
          `An AI assistant writes some replies, using only facts about the home. Your name and contact details are taken out before the text of a message goes to the AI model. If you’re chosen, it reads your work and income documents so you don’t have to type the figures, and you confirm what it read.`,
        ),
        p(
          `Everyone is sorted the same way: by the answers above and by when they enquired. Gaff shows who meets what was asked. It never recommends or turns down anyone. A person at ${name} makes every decision about who views, who is offered the home and what is signed.`,
        ),
      ],
    },
    {
      id: 'who-sees',
      title: 'Who sees your details',
      blocks: [
        list(
          `${name}, and the people on their team.`,
          `The home’s owner, where that isn’t ${name}: until an applicant is chosen they see “Applicant 1”, never a name. They see the chosen applicant’s name, and the backup’s, to approve the tenancy.`,
          'Your referees, who are told your name and the home you’ve applied for.',
          [
            'Gaff, and the companies that work for it, such as its email and hosting providers. They’re listed in ',
            link('Gaff’s privacy notice', '/privacy#who-sees'),
            ', with where each is based.',
          ],
        ),
        p('Your details are never sold, and never used for advertising.'),
      ],
    },
    {
      id: 'how-long',
      title: 'How long we keep them',
      blocks: [
        list(
          `If you don’t get the home, your details are deleted automatically ${days} days after it’s let or the letting closes. Your own page says the date.`,
          'If the letting is never closed, they’re deleted 180 days after you were last in touch.',
          'Your referees’ answers are deleted when the tenancy starts or the letting closes.',
          'Our copy of your documents is deleted when the tenancy starts or your application closes, and 30 days after you shared them at the latest.',
          'A PPS number is deleted once the tenancy is registered.',
        ),
        p(
          `A record of the letting with no personal details in it, only codes, numbers and dates, is kept for ${recordMonths} months, so we can show how a decision was reached.`,
        ),
      ],
    },
    {
      id: 'your-rights',
      title: 'Your rights',
      blocks: [
        p(
          'You can ask to see your details, have them corrected or deleted, object to how they’re used, or have them sent to you in a form a computer can read. Reply to any of our emails, or use “Talk to a person” at the top of your page. It’s free, and we answer within one month.',
        ),
        p(
          'You can also complain to the Data Protection Commission: ',
          link('dataprotection.ie', 'https://www.dataprotection.ie'),
          '.',
        ),
        p(
          'If you keep a profile on Gaff, what’s on it is Gaff’s to answer for. ',
          link('Gaff’s privacy notice', '/privacy'),
          ' covers it.',
        ),
      ],
    },
  ];
}
