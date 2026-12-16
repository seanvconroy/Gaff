import { CODE_LASTS_MINUTES } from '@/domain/auth/codes';
import { SESSION_LASTS_DAYS } from '@/domain/auth/session';
import { UNSHARED_KEEP_DAYS } from '@/domain/documents/keeping';
import { REDACT_AFTER_DAYS } from '@/domain/identity/attempts';
import { PROFILE_NOTICE_DAYS, PROFILE_UNUSED_YEARS } from '@/domain/profile/retention';
import { CONFIRM_WITHIN_HOURS } from '@/domain/saved/saved';
import { reachGaff, whoWeAre } from './company';
import { providers } from './providers';
import { heading, type LegalDocument, link, list, p, table } from './types';

/**
 * UX-LG-5: Gaff's own privacy notice (GDPR Articles 13 and 14). A FIRST DRAFT for the solicitor
 * (launch checklist, "Privacy notice"). It replaces the notice that covered signing in alone,
 * and keeps everything that one said: Google and Apple (Q30), Google's prompt (Q64, ADR-0034)
 * and search near you (Q69, ADR-0035).
 *
 * Gaff has two roles, and the notice opens by telling them apart:
 * - for a person's own account, profile, saved homes and searches and verified identity, Gaff
 *   decides what is kept (Q25, Q35, ADR-0016). This notice is about those;
 * - for an enquiry about a home, the agent or landlord decides, and Gaff works for them. Their
 *   notice is `/privacy/<their address>` (`listerNotice`), linked from their emails and pages.
 *
 * Every period in it is the code's own constant, so the notice can't promise what the retention
 * job doesn't do (rule 9). It names every company in `providers` (rule 10).
 */

const years = PROFILE_UNUSED_YEARS === 2 ? 'two years' : `${PROFILE_UNUSED_YEARS} years`;

export const privacyDocument: LegalDocument = {
  path: '/privacy',
  title: 'Privacy notice',
  linkLabel: 'Privacy',
  description:
    'What Gaff does with your personal details: what it keeps, why, for how long, who sees it and your rights.',
  updated: '2026-12-16',
  intro: [
    'This says what Gaff does with your personal details when you use Gaff: what we keep, why, for how long, who sees it, and what you can do about it.',
  ],
  summary: {
    title: 'The short version',
    points: [
      'We keep what Gaff needs to work, and nothing to follow you. There’s no advertising and no tracking, and we never sell anyone’s details.',
      'When you ask about a home, your details go to the agent or landlord letting it. They’re responsible for them, and Gaff handles them on their behalf.',
      'You’re asked only what each stage needs. Documents and ID are for a chosen applicant, never before.',
      'We never ask about, or work out, your gender, family, age, religion, nationality, disability, or whether you get housing support.',
      'An AI assistant helps. A person makes every decision about you.',
      'Details are deleted on fixed dates by the system itself. You can download or delete your profile in Profile at any time.',
    ],
  },
  sections: [
    {
      id: 'who',
      title: 'Who is responsible for your details',
      blocks: [
        ...whoWeAre(),
        p('Who is responsible depends on what you’re doing.'),
        heading('Your own account: Gaff'),
        p(
          'For your account, your profile, the homes and searches you save, and your list of enquiries, we decide what is kept and why. In data protection law that makes us the “controller”. This notice is about those.',
        ),
        heading('An enquiry about a home: the agent or landlord'),
        p(
          'When you ask to view a home or apply for it, on Gaff or from Daft or MyHome, the agent or landlord letting it is the controller of what you send. Gaff holds and uses those details only on their instructions. Their own notice says what they do with them. It’s linked from every email they send you through Gaff, and from the foot of every page those emails open.',
        ),
        p(
          'The same goes if an agent gave Gaff your details because you own a home they’re letting, or a renter named you as a referee: the agent or landlord is responsible, and their emails say how to reach them.',
        ),
      ],
    },
    {
      id: 'what-we-keep',
      title: 'What we keep, why, and for how long',
      blocks: [
        p(
          'Each row gives the reason the law accepts for keeping it (the “legal basis”). “Our agreement with you” means we need it to do what you’ve asked of Gaff. “Legitimate interests” means we need it to run Gaff safely and fairly, and it doesn’t override your rights.',
        ),
        table(
          'What Gaff keeps about you',
          ['What', 'Why', 'Legal basis', 'How long'],
          [
            [
              'Your name and email address',
              'To give you an account and write to you about it',
              'Our agreement with you',
              'Until you delete your profile',
            ],
            [
              'How you sign in: Google, Apple, an email code or a passkey. For a passkey, its public half only',
              'To sign you in. There are no passwords, and Gaff never sees your face or fingerprint',
              'Our agreement with you',
              'Until you remove that way of signing in, or delete your profile',
            ],
            [
              'Each device you’re signed in on: its browser and network address',
              'To keep you signed in, and to keep your account secure',
              'Our agreement with you; legitimate interests in security',
              `${SESSION_LASTS_DAYS} days after you last used Gaff on that device, or until you sign out`,
            ],
            [
              'A sign-in code, as a scrambled copy that can’t be read back',
              'To check the code you type',
              'Our agreement with you',
              `A code works for ${CODE_LASTS_MINUTES} minutes. The copy is deleted within a day`,
            ],
            [
              'What you choose to keep on your profile: your mobile number, your answers about a move (the date, how long, how many people, pets), how you earn and your monthly income',
              'So you don’t type them again for the next home',
              'Your consent. Switch “Keep what I enter” off in Profile at any time',
              `Until you remove them or delete your profile, or ${years} after you last used it`,
            ],
            [
              'Work and income documents you add',
              'So you can show them when you’re chosen for a home, and again for the next one if you ask us to keep them',
              'Your consent',
              `Before you share them, ${UNSHARED_KEEP_DAYS} days at most. Kept for next time only if you tick the box, and then until they go out of date: three months for a payslip or a letter, twelve for a Revenue statement`,
            ],
            [
              'A verified identity, if you choose to keep it: that the check passed, the name on your ID and the date. Never an image, a document number, your date of birth or the country',
              'So you prove who you are once, not for every home',
              'Your consent',
              'Until you remove it or delete your profile',
            ],
            [
              'For a private landlord: the same verified identity',
              'So renters know a real person is letting the home, before it goes live',
              'Legitimate interests in keeping false listings off Gaff',
              'While your homes are on Gaff, and until you delete your profile',
            ],
            [
              'Homes and searches you save, how often you asked to be emailed about each search, and when you last opened it',
              'To show them to you, to say which homes are new since you last looked, and to email you when a home matches',
              'Our agreement with you',
              `Until you remove them. A saved search held by an email address alone is dropped if it isn’t confirmed within ${CONFIRM_WITHIN_HOURS} hours, and deleted ${years} after it was confirmed`,
            ],
            [
              'Which homes you’ve asked about, if you’re signed in',
              'To show you where each enquiry stands',
              'Our agreement with you',
              'Until the lister’s copy of that enquiry is deleted, or you delete your profile',
            ],
            [
              'For listers: your agency or your own homes, your team, the number renters can ring, and the bank account renters pay into',
              'To run your lettings and show renters who they’re dealing with',
              'Our agreement with you',
              'While you use Gaff to let homes',
            ],
            [
              'A report about a listing: the reason, a short note, and an email address only if you ask to hear the outcome',
              'To decide what to do about the listing, and tell you',
              'A legal duty, under the EU Digital Services Act',
              'Six months after the decision. Your email address is deleted as soon as we’ve told you the outcome',
            ],
            [
              'Messages you send our team',
              'To answer you',
              'Legitimate interests in helping the people who use Gaff',
              'Two years after we last heard from you',
            ],
            [
              'A count of sign-in tries, against a scrambled copy of your network address',
              'To stop someone guessing codes',
              'Legitimate interests in security',
              'Two days at most',
            ],
            [
              'Our host’s logs: the network address and browser of each request',
              'To keep Gaff running and find faults',
              'Legitimate interests in security',
              '30 days at most',
            ],
          ],
        ),
        p(
          'Gaff’s own record of what happened on a letting holds no personal details: only codes, numbers and dates.',
        ),
      ],
    },
    {
      id: 'not-kept',
      title: 'What we don’t collect',
      blocks: [
        list(
          'Nothing about your gender, civil or family status, sexual orientation, religion, age, disability, race, nationality or membership of the Traveller community, and nothing about whether you get the Housing Assistance Payment, rent supplement or any social welfare payment. We don’t ask, and we don’t work it out.',
          'What you search for. A search isn’t recorded against you, signed in or not, unless you save it. The places you searched are remembered in your own browser tab, and go when you close it.',
          'Your location. If you open Search without saying where, it shows homes near the rough area your internet connection is in: a town or a city, never an address. Our host works that out as the page is asked for. We use it for that one page and don’t keep it. Your browser is never asked for your location.',
          'What you do across other sites. There are no advertising or analytics cookies on Gaff, and no tracking in our emails.',
          'A profile photo, or a description of you in your own words.',
          'Your PPS number, except where a tenant chooses to give it for the landlord’s registration of the tenancy with the Residential Tenancies Board. It is sealed, used for that alone, and deleted once the tenancy is registered.',
        ),
        p(
          'A home’s numbers, such as how often its page was opened, are counts by day. They say nothing about who.',
        ),
      ],
    },
    {
      id: 'where-from',
      title: 'Where your details come from',
      blocks: [
        p('Mostly from you. Some come from someone else:'),
        list(
          'Google or Apple, if you sign in with them: an ID for your account with them, your email address and your name. We ask for nothing else. With Apple’s “Hide My Email”, we get the address Apple gives us, not your own.',
          'A colleague, if they invite you to their team: your email address.',
          'The Property Services Regulatory Authority’s public register of licences, which we copy each week to confirm agencies. We keep the entries for businesses, which can include a sole trader’s name and licence number.',
          'The company that runs photo ID checks: whether the check passed, and the name on the ID.',
        ),
      ],
    },
    {
      id: 'ai',
      title: 'The AI assistant, and decisions about you',
      blocks: [
        p(
          'An AI assistant answers renters’ questions from the facts about a home, drafts descriptions for listers, reads adverts a lister pastes in, checks a listing’s wording, and reads a chosen renter’s work and income documents so they don’t have to type the figures.',
        ),
        list(
          'Names and contact details are taken out of a message before its text goes to the AI model. A document is sent on its own, without your name.',
          'The company that runs the model doesn’t use any of it to train models.',
          'We keep a count of how much the AI was used, never the words.',
        ),
        p(
          'No decision about you is made by a computer alone. Gaff sorts the people who enquire about a home by the answers the lister asked for and by when they enquired, the same way for everyone, and shows who meets what was asked. It never recommends, chooses or turns down anyone. A person at the agent or landlord decides who views, who is offered the home and what is signed.',
        ),
        p(
          'Automated checks can hold a listing off Gaff until a person on our team has looked at it. They are about the listing, never about a renter.',
        ),
      ],
    },
    {
      id: 'who-sees',
      title: 'Who sees your details',
      blocks: [
        heading('The agent or landlord you enquire to'),
        p(
          'When you ask about a home, the lister gets what you sent: at first your name, your email address and your answers. Later stages add more, only if you get that far. Before you send an enquiry on Gaff, the last screen shows everything that will go.',
        ),
        p(
          'A lister sees your verified identity only if they’ve chosen you for a home, and only when you say yes that time. Nobody can browse profiles, or see who is verified before choosing.',
        ),
        heading('Renters, if you’re a lister'),
        p(
          'A home’s page shows an agency’s name and licence number, or a private landlord’s first name. A tenant who has been offered a home sees the bank account to pay into, and a number to ring to check it.',
        ),
        heading('Companies that work for us'),
        p(
          'These companies handle details for Gaff, under a contract that lets them use them only for that.',
        ),
        table(
          'Companies that handle details for Gaff',
          ['Company', 'What for', 'What it handles', 'Where'],
          providers.map((provider) => [
            provider.name,
            provider.does,
            provider.handles,
            provider.where,
          ]),
        ),
        p(
          'The sign-in screen also runs Google’s own sign-in code, so your browser can offer “Continue as …” if you’re signed in to Google. Google sees that a browser opened the screen. We learn nothing about you unless you press it.',
        ),
        p(
          'The map loads only when it’s on your screen. Google is sent what drawing it needs, and never what you typed or searched for. What you type under “Where” goes only to Gaff.',
        ),
        heading('Others, rarely'),
        list(
          'The Gardaí, a court or a regulator, where the law requires it or to report a suspected crime such as a rental scam.',
          'Our solicitors, accountants and insurers, where we need their advice.',
          'A company that takes over Gaff. Your details would stay under this notice, and we’d tell you first.',
        ),
        p('We never sell personal details, and we never share them for advertising.'),
      ],
    },
    {
      id: 'transfers',
      title: 'Details that leave the EEA',
      blocks: [
        p(
          'Gaff’s servers and database are in Ireland. Some of the companies above are based in the United States, or store some details there. Where that happens it rests on the EU–US Data Privacy Framework, or on the European Commission’s standard contractual clauses. The table says which. You can ask us for a copy of the clauses.',
        ),
      ],
    },
    {
      id: 'retention',
      title: 'How deletion works',
      blocks: [
        p(
          'Every personal detail on Gaff carries a deletion date, and the system deletes it on that date. Nobody has to remember to.',
        ),
        list(
          `A profile nobody has used for ${years} is deleted. We email you ${PROFILE_NOTICE_DAYS} days before, and signing in keeps it.`,
          '“Delete my profile”, in Profile, removes everything you keep at once. If you also let homes on Gaff, your sign-in stays until those lettings are closed or handed to a colleague.',
          `After a photo ID check, the company that ran it deletes the images it holds ${REDACT_AFTER_DAYS} days after the result.`,
          'Copies in our backups go as each backup is replaced, within a few weeks.',
        ),
        p(
          'What an agent or landlord holds about your enquiry is deleted on the dates in their own notice.',
        ),
      ],
    },
    {
      id: 'security',
      title: 'How we keep details safe',
      blocks: [
        list(
          'Everything travels encrypted, and the database is encrypted where it’s stored.',
          'Each lister’s data is walled off from every other’s in the database itself, so a fault in a screen can’t show one agency another’s renters.',
          'Check results and PPS numbers are sealed with a separate key.',
          'There are no passwords to steal. The private links we email are stored only as scrambled copies, and the pages that show checks or bank details ask for a code as well.',
          'Our own team can’t open a letting or read a renter’s details.',
        ),
        p(
          'If something goes wrong that puts your details at risk, we’ll tell you and the Data Protection Commission as the law requires.',
        ),
      ],
    },
    {
      id: 'your-rights',
      title: 'Your rights',
      blocks: [
        p('You have the right to:'),
        list(
          'see what we hold about you, and have a copy. “Download my details” in Profile gives you everything on your profile as one file;',
          'have anything wrong put right. You can change most of it yourself in Profile;',
          'have your details deleted. “Delete my profile” does it at once;',
          'take back a consent you gave, such as keeping your details or your verified identity. What we did before then stays lawful;',
          'object to anything we do on the basis of legitimate interests, or ask us to pause using your details while a question is sorted out;',
          'have your details sent to you or to another service in a form a computer can read;',
          'not have a decision that matters made about you by a computer alone. On Gaff none is.',
        ),
        p(
          'To use a right you can’t use yourself in Profile, write to us at the address below. It’s free. We answer within one month, and may ask you to confirm it’s you first.',
        ),
        p(
          'For anything about an enquiry or an application, ask the agent or landlord you sent it to. If you ask us, we’ll pass it to them and help them answer.',
        ),
        p(
          'You can complain to the Data Protection Commission at any time: ',
          link('dataprotection.ie', 'https://www.dataprotection.ie'),
          '. We’d like the chance to put it right first.',
        ),
      ],
    },
    {
      id: 'must-give',
      title: 'What you have to give',
      blocks: [
        p(
          'To have an account you need to give an email address. To ask about a home you need to give a name and an email address, so the lister can answer. Everything else is your choice, though a lister may not be able to consider you for a home without the answers they ask everyone for.',
        ),
        p('Gaff is for adults. We don’t knowingly keep details about anyone under 18.'),
      ],
    },
    {
      id: 'cookies',
      title: 'Cookies',
      blocks: [
        p(
          'Gaff uses only the cookies it needs to sign you in and to keep private links private. The ',
          link('cookies page', '/cookies'),
          ' lists each one.',
        ),
      ],
    },
    {
      id: 'changes',
      title: 'Changes to this notice',
      blocks: [
        p(
          'When we change this notice we change the date at the top. If a change matters to you, for example a new reason for using your details or a new company handling them, we’ll email you before it takes effect.',
        ),
      ],
    },
    {
      id: 'contact',
      title: 'Contact us',
      blocks: reachGaff('privacy'),
    },
  ],
};
