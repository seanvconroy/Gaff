import { reachGaff, whoWeAre } from './company';
import { kindsOf, leavesTheEea, providers } from './providers';
import { heading, type LegalDocument, link, list, p, table } from './types';

/**
 * UX-LG-5: Gaff's own privacy notice (GDPR Articles 13 and 14). A FIRST DRAFT for the solicitor
 * (launch checklist, "Privacy notice").
 *
 * Kept general on purpose (Sean, 16 December 2026, Q73): it says the kinds of details Gaff
 * keeps, why and on what legal basis, the kinds of company that handle them, and the rules
 * that decide how long they're kept, as the law allows ("the period, or the criteria used to
 * determine it", Article 13(2)(a)). It doesn't describe each screen or each period, so the
 * product can change under it. What it does promise is what the product rules guarantee: no
 * tracking or advertising, staged data, no protected grounds, a person decides, deletion by
 * the system itself.
 *
 * Gaff has two roles, and the notice opens by telling them apart:
 * - for a person's own account, profile, saved homes and searches and verified identity, Gaff
 *   is the controller (Q25, Q35, ADR-0016). This notice is about those;
 * - for an enquiry about a home, the agent or landlord is, and Gaff works for them. Their
 *   notice is `/privacy/<their address>` (`listerNotice`), linked from their emails and pages.
 */
export const privacyDocument: LegalDocument = {
  path: '/privacy',
  title: 'Privacy notice',
  linkLabel: 'Privacy',
  description:
    'What Gaff does with your personal details: what it keeps, why, for how long, who sees it and your rights.',
  updated: '2026-12-16',
  intro: [
    'This says what Gaff does with your personal details: what we keep, why, who sees it, how long we keep it, and your rights.',
  ],
  summary: {
    title: 'The short version',
    points: [
      'We keep what Gaff needs to work. There’s no advertising and no tracking, and we never sell anyone’s details.',
      'When you ask about a home, your details go to the agent or landlord letting it. They’re responsible for them, and Gaff handles them on their behalf.',
      'You’re asked only for what each stage of a letting needs.',
      'An AI assistant helps. A person makes every decision about you.',
      'Details are deleted automatically once they’re no longer needed, and you can delete your profile at any time.',
    ],
  },
  sections: [
    {
      id: 'who',
      title: 'Who is responsible for your details',
      blocks: [
        ...whoWeAre(),
        heading('Your own account: Gaff'),
        p(
          'For your account and profile, and the homes and searches you save, we decide what is kept and why. That makes us the “controller” of those details, and this notice is about them.',
        ),
        heading('An enquiry about a home: the agent or landlord'),
        p(
          'When you ask to view a home or apply for one, the agent or landlord letting it is responsible for what you send them. Gaff handles those details only on their instructions. Their own notice says what they do, and it’s linked from every email they send you through Gaff.',
        ),
      ],
    },
    {
      id: 'what-we-keep',
      title: 'What we keep',
      blocks: [
        list(
          'Account details: your name, your email address, and how you sign in.',
          'Profile details you choose to keep, such as a mobile number, your answers about a move, your income, documents you add, or the result of an identity check. You decide what is kept.',
          'What you save on Gaff, such as homes, searches and alerts.',
          'For agents and landlords: your business details, your team, your listings, and the contact and payment details you give renters.',
          'Messages you send us, and reports about listings.',
          'Technical details, such as your device, browser and network address, which keep Gaff working and secure.',
        ),
        p(
          'We never ask about, or try to work out, your gender, civil or family status, sexual orientation, religion, age, disability, race, nationality or membership of the Traveller community, or whether you get the Housing Assistance Payment, rent supplement or any other social welfare payment.',
        ),
        p(
          'We don’t record what you search for unless you save it, and we don’t track what you do on other sites. If you open Search without saying where, it shows homes near the rough area your internet connection is in, never an exact location, and doesn’t keep it.',
        ),
      ],
    },
    {
      id: 'why',
      title: 'Why we use your details, and the legal basis',
      blocks: [
        table(
          'Why Gaff uses your details',
          ['Why', 'Legal basis'],
          [
            [
              'To give you an account, sign you in and do what you ask of Gaff',
              'Our agreement with you',
            ],
            [
              'To keep details on your profile so you don’t enter them again',
              'Your consent, which you can take back in Profile at any time',
            ],
            [
              'To keep Gaff secure, prevent fraud and false listings, and improve the service',
              'Our legitimate interests, which don’t override your rights',
            ],
            [
              'To deal with reports about listings, and to meet our other legal duties',
              'A legal duty',
            ],
          ],
        ),
      ],
    },
    {
      id: 'where-from',
      title: 'Where your details come from',
      blocks: [
        p(
          'Mostly from you. Some come from others: from Google or Apple if you sign in with them (your name and email address), from a colleague who invites you to their team, from the company that runs an identity check you choose to do, and from public registers, such as the register of licensed property services providers.',
        ),
      ],
    },
    {
      id: 'ai',
      title: 'The AI assistant, and decisions about you',
      blocks: [
        p(
          'An AI assistant helps with parts of Gaff, such as answering questions about a home. We take names and contact details out of what is sent to the AI model wherever we can, and the companies that run the models don’t use it to train them.',
        ),
        p(
          'When you create a private rental listing and continue from photos with an empty description, we send smaller copies of up to the first five photos to our AI provider to help draft it. We remove embedded metadata. Keep people, documents and personal details out of the pictures. Choose “Use details only” before continuing to exclude photos from the draft.',
        ),
        p(
          'No decision about you is made by a computer alone. Gaff never recommends, chooses or turns down anyone. A person decides who views a home, who is offered it and what is signed.',
        ),
      ],
    },
    {
      id: 'who-sees',
      title: 'Who sees your details',
      blocks: [
        list(
          'The agent or landlord you enquire to, who sees what you send them, and more only if you get further in their letting.',
          [
            'Companies that work for us, under contracts that let them use your details only for that: ',
            kindsOf(providers).join('; '),
            '.',
          ],
          'The Gardaí, a court or a regulator, where the law requires it or to prevent fraud.',
          'Our professional advisers, and a company that takes over Gaff, which would have to keep to this notice.',
        ),
        p(
          'We never sell personal details, and never share them for advertising. You can ask us for the current list of the companies we use.',
        ),
      ],
    },
    {
      id: 'transfers',
      title: 'Details that leave the EEA',
      blocks: [
        p(
          leavesTheEea(providers)
            ? 'Gaff’s servers and database are in Ireland. Some of the companies we use are based in the United States, or may handle details there. Where that happens, it rests on the EU–US Data Privacy Framework or the European Commission’s standard contractual clauses. You can ask us for a copy of the safeguards.'
            : 'Gaff’s servers and database are in Ireland, and your details stay in the European Economic Area.',
        ),
      ],
    },
    {
      id: 'retention',
      title: 'How long we keep your details',
      blocks: [
        p(
          'Only as long as we need them for the reason we have them, or as long as the law requires. Then they’re deleted automatically, by the system itself.',
        ),
        list(
          'Your account and profile stay until you delete them. A profile nobody has used for a long time is deleted, and we email you first.',
          'Security records and logs are kept for a short time, then deleted.',
          'What an agent or landlord holds about your enquiry is deleted on the dates in their own notice.',
        ),
      ],
    },
    {
      id: 'security',
      title: 'Keeping your details safe',
      blocks: [
        p(
          'We protect your details with encryption, strict access controls and regular review. Each agent’s and landlord’s data is kept apart from everyone else’s, and there are no passwords to steal. If something goes wrong that puts your details at risk, we’ll tell you and the Data Protection Commission as the law requires.',
        ),
      ],
    },
    {
      id: 'your-rights',
      title: 'Your rights',
      blocks: [
        p('You have the right to:'),
        list(
          'see the details we hold about you, and have a copy;',
          'have anything wrong put right;',
          'have your details deleted;',
          'take back a consent you gave;',
          'object to, or ask us to limit, how we use your details;',
          'have your details sent to you or another service in a form a computer can read;',
          'not have a decision that matters made about you by a computer alone.',
        ),
        p(
          'You can do most of this yourself in Profile. For anything else, write to us at the address below. It’s free, and we answer within one month. For an enquiry or application, ask the agent or landlord you sent it to, and we’ll help them answer.',
        ),
        p(
          'You can complain to the Data Protection Commission at any time, at ',
          link('dataprotection.ie', 'https://www.dataprotection.ie'),
          '.',
        ),
      ],
    },
    {
      id: 'must-give',
      title: 'What you have to give',
      blocks: [
        p(
          'You need an email address for an account, and a name and an email address to ask about a home, so the lister can reply. Everything else is your choice, though a lister may not be able to consider you without the answers they ask everyone for.',
        ),
        p('Gaff is for adults. We don’t knowingly keep details about anyone under 18.'),
      ],
    },
    {
      id: 'cookies',
      title: 'Cookies',
      blocks: [
        p(
          'Gaff uses only the cookies it needs to work. There are no advertising or analytics cookies on Gaff. The ',
          link('cookies page', '/cookies'),
          ' says more.',
        ),
      ],
    },
    {
      id: 'changes',
      title: 'Changes to this notice',
      blocks: [
        p(
          'When we change this notice, we change the date at the top. If a change matters to you, we’ll tell you before it takes effect.',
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
