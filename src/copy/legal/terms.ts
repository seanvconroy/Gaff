import { reachGaff, whoWeAre } from './company';
import { type LegalDocument, link, list, p } from './types';

/**
 * UX-LG-3: Gaff's terms of use, for both sides: people looking for a home, and the agents and
 * landlords who let one. A FIRST DRAFT for the solicitor (launch checklist, "Terms of use for
 * both sides").
 *
 * Kept general on purpose (Sean, 16 December 2026, Q73): the usual shape of a marketplace's
 * terms (who we are, the platform's role, each side's duties, content rules and how they're
 * enforced, how results are ordered, liability, changes, law), without the product's workings
 * or its numbers, so a change to a screen isn't a change to the terms. What stays specific is
 * what the product rules promise (renters never pay, Gaff never holds money, an AI says so and a
 * person decides, no discrimination) and what the law asks terms to say: how listings are
 * moderated and appealed (Digital Services Act, articles 14 and 20, which ask for at least six
 * months to appeal) and the main things that order search results (article 27).
 *
 * It also carries what the screens no longer say (Q46): only add photos you may use, and ring to
 * check bank details before paying.
 */
export const termsDocument: LegalDocument = {
  path: '/terms',
  title: 'Terms of use',
  linkLabel: 'Terms',
  description:
    'The terms for using Gaff, for people looking for a home to rent in Ireland and for the agents and landlords who let one.',
  updated: '2026-12-16',
  intro: [
    'These are the terms for using Gaff, whether you’re looking for a home or letting one. Using Gaff means you agree to them.',
  ],
  summary: {
    title: 'The short version',
    points: [
      'Gaff is software, and a place to find a home. We aren’t a letting agent or a landlord, and we’re never part of a tenancy.',
      'Renters never pay Gaff. The only money a renter pays is a deposit and the first month’s rent, each no more than one month’s rent, straight to the landlord or agent.',
      'Every home is listed by a licensed agent or by its own landlord, who is responsible for the listing and the letting.',
      'An AI assistant helps, and says so. A person makes every decision.',
      'Listings must be real, accurate and fair to everyone. Anyone can report one.',
      'Irish law applies.',
    ],
  },
  sections: [
    {
      id: 'about',
      title: 'About Gaff and these terms',
      blocks: [
        ...whoWeAre(),
        p(
          'Gaff is where people find homes to rent in Ireland, and the software agents and landlords use to let them. In these terms, “we” and “Gaff” mean the company that runs Gaff, a “lister” is an agent or landlord who lists or lets a home on Gaff, and a “renter” is anyone looking for a home.',
        ),
        p(
          'If you use Gaff for a business, you agree to these terms for that business, and confirm you’re allowed to.',
        ),
        list(
          ['Our ', link('privacy notice', '/privacy'), ' says what we do with your details.'],
          ['Our ', link('cookies page', '/cookies'), ' says which cookies we use.'],
          [
            'Our ',
            link('data processing terms', '/terms/data-processing'),
            ' apply to listers as well.',
          ],
        ),
      ],
    },
    {
      id: 'what-gaff-is',
      title: 'What Gaff is, and what it isn’t',
      blocks: [
        p(
          'Every home on Gaff is listed by a licensed property services provider or by the home’s own landlord. The lister decides what the listing says and who is offered the home. We aren’t a letting agent or a landlord, and we’re never part of a tenancy. Gaff never takes, holds or passes on a deposit or rent.',
        ),
        p(
          'We don’t inspect homes or check everything in a listing. Our checks lower the risk of a false listing, but they aren’t a promise about any home or person.',
        ),
      ],
    },
    {
      id: 'your-account',
      title: 'Your account',
      blocks: [
        list(
          'You must be 18 or over to have an account.',
          'An account is for one person. Give your real name and an email address you can read.',
          'Keep your email and your devices secure, and tell us if you think someone else has used your account.',
          'You can delete your profile at any time.',
        ),
      ],
    },
    {
      id: 'ai',
      title: 'The AI assistant',
      blocks: [
        p(
          'An AI assistant does some of the work on Gaff. It says it’s an AI assistant in its first message, and you can always ask for a person. It never decides who views a home, who is offered it or what is signed. A person at the lister does.',
        ),
        p(
          'The assistant can be wrong. If something matters to your decision, check it with the lister.',
        ),
      ],
    },
    {
      id: 'renters',
      title: 'If you’re looking for a home',
      blocks: [
        p(
          'Renters never pay Gaff, for anything, and a lister may not charge you a fee either. The only money you should be asked for, once you’ve been offered a home, is a deposit and the first month’s rent, each no more than one month’s rent, paid to the landlord or agent directly.',
        ),
        list(
          'View a home before you pay anything.',
          'Before you pay, ring the lister and check the bank details with them.',
          'Answer truthfully. Listers rely on what you tell them.',
          'If something looks wrong, report the listing.',
        ),
        p(
          'We can’t promise you a viewing or a home. Your rights as a tenant come from the law, and nothing in these terms changes them.',
        ),
      ],
    },
    {
      id: 'listers',
      title: 'If you’re letting a home',
      blocks: [
        p(
          'You may list a home only if you hold a current licence from the Property Services Regulatory Authority and act for its landlord, or if you are its landlord. We confirm who you are before your homes go live.',
        ),
        p('You’re responsible for your lettings, and you agree that:'),
        list(
          'every listing is for a real, available home, and is accurate and kept up to date;',
          'the rent and everything else about the letting keep to the law;',
          'you only add photos, floor plans and words that you own or have permission to use;',
          'you treat everyone equally, as the Equal Status Acts require, and never turn anyone away because of their gender, civil status, family status, sexual orientation, religion, age, disability, race or nationality, membership of the Traveller community, or because they get the Housing Assistance Payment, rent supplement or any social welfare payment;',
          'you ask renters only for what each stage of a letting needs, and never charge them a fee;',
          'the bank details you give renters are your own or your client account’s;',
          'you make the decisions about your lettings yourself.',
        ),
        p(
          'Any template Gaff provides, such as a tenancy agreement, isn’t legal advice. You agree to the ',
          link('data processing terms', '/terms/data-processing'),
          ', and to these terms, when you put your first home live.',
        ),
      ],
    },
    {
      id: 'price',
      title: 'What Gaff costs',
      blocks: [
        p(
          'Gaff is free for renters, and always will be. It’s free for listers for now. We’ll tell you at least 30 days before any charge begins, and you’ll owe nothing unless you agree to it.',
        ),
      ],
    },
    {
      id: 'content-rules',
      title: 'Rules for listings and everything else you add',
      blocks: [
        p('Nothing you put on Gaff, or send through it, may:'),
        list(
          'be false or misleading;',
          'say or suggest who should or shouldn’t apply on any of the grounds above;',
          'ask for money before a viewing;',
          'break someone else’s rights, or be abusive, threatening or unlawful.',
        ),
      ],
    },
    {
      id: 'checks',
      title: 'How we check and decide on listings',
      blocks: [
        p(
          'We use automated checks and our own team to keep false and unfair listings off Gaff. A check can hold a listing back until a person on our team has looked at it, but only a person decides. Anyone can report a listing from its page.',
        ),
        p(
          'If we remove or restrict a listing or an account, we tell the lister why and how to ask us to look again. You can ask within six months of the decision. Someone who didn’t make the first decision decides it.',
        ),
      ],
    },
    {
      id: 'search-order',
      title: 'How search results are ordered',
      blocks: [
        p(
          'Homes that fit what you asked for come before homes that are close to it. Within those, the newest listing comes first unless you choose another order. Nobody can pay to be higher in the results. Nothing about you changes the order.',
        ),
      ],
    },
    {
      id: 'acceptable-use',
      title: 'Using Gaff fairly',
      blocks: [
        p('You agree not to:'),
        list(
          'use Gaff for anything unlawful, or to mislead or harass anyone;',
          'copy or collect content from Gaff with automated tools, or use it to train an AI system. We reserve our rights over text and data mining under Article 4 of Directive (EU) 2019/790;',
          'use what you learn about someone through Gaff for anything other than the letting;',
          'get round our rules, limits or security, or do anything that could harm Gaff.',
        ),
      ],
    },
    {
      id: 'your-content',
      title: 'What you add stays yours',
      blocks: [
        p(
          'You keep your rights in what you add to Gaff. You give us permission to store, adapt and show it, free of charge, so that Gaff can do what you’ve asked. The permission ends when you remove it, apart from backups and anything the law requires us to keep.',
        ),
      ],
    },
    {
      id: 'our-content',
      title: 'What’s ours',
      blocks: [
        p(
          'The Gaff name, design and software belong to us or our licensors. Place names in Search come from OpenStreetMap: ',
          link('Map and place data', '/map-and-place-data'),
          ' says how you may use them.',
        ),
      ],
    },
    {
      id: 'other-services',
      title: 'Other companies’ services',
      blocks: [
        p(
          'Some parts of Gaff come from other companies, and their terms apply too. The map is Google Maps, under the ',
          link(
            'Google Maps and Google Earth Additional Terms of Service',
            'https://maps.google.com/help/terms_maps.html',
          ),
          ' and ',
          link('Google’s Privacy Policy', 'https://policies.google.com/privacy'),
          '. We aren’t responsible for other sites Gaff links to.',
        ),
      ],
    },
    {
      id: 'availability',
      title: 'Changes to Gaff, and when it isn’t working',
      blocks: [
        p(
          'We work to keep Gaff running and correct, but can’t promise it always will be. We may change, add or remove features.',
        ),
      ],
    },
    {
      id: 'liability',
      title: 'What we’re responsible for',
      blocks: [
        p(
          'Nothing in these terms limits what the law says can’t be limited, including your rights as a consumer. If we break these terms or fail to take reasonable care, we’re responsible for the foreseeable loss that causes.',
        ),
        p(
          'We aren’t responsible for what listers, renters or others do, for whether a listing is accurate, for any home, tenancy or payment between a renter and a lister, or for things outside our reasonable control.',
        ),
        p(
          'If you use Gaff for a business, then as far as the law allows, we aren’t liable for lost profit, lost rent or indirect loss, and our total liability to you in any 12 months is limited to what you paid us in that time, or €500 if that is more.',
        ),
      ],
    },
    {
      id: 'claims',
      title: 'If someone claims against us because of you',
      blocks: [
        p(
          'If you’re a lister and someone claims against us because of your listing, your letting or a law you didn’t keep to, you’ll cover our reasonable costs and losses, except as far as we caused the problem.',
        ),
      ],
    },
    {
      id: 'ending',
      title: 'Ending or pausing your use of Gaff',
      blocks: [
        p(
          'You can stop using Gaff at any time. We may restrict or close an account, or remove a listing, at once where the law requires it, where someone is at risk or where these terms are broken seriously, and otherwise on 30 days’ notice. We’ll tell you why, unless the law stops us.',
        ),
      ],
    },
    {
      id: 'changes',
      title: 'Changes to these terms',
      blocks: [
        p(
          'If we change these terms in a way that affects you, we’ll tell you at least 30 days before. If you don’t agree, you can stop using Gaff before then. A change the law requires, or one that only helps you, may take effect sooner.',
        ),
      ],
    },
    {
      id: 'complaints',
      title: 'Complaints',
      blocks: [
        p(
          'If something has gone wrong, tell us first, and a person on our team will answer. You can also go to the Residential Tenancies Board about a tenancy, the Workplace Relations Commission about unequal treatment, the Property Services Regulatory Authority about an agent, the ',
          link('Data Protection Commission', 'https://www.dataprotection.ie'),
          ' about your details, or Coimisiún na Meán about how we handle listings.',
        ),
      ],
    },
    {
      id: 'law',
      title: 'The law that applies',
      blocks: [
        p(
          'Irish law applies. If you’re a consumer in another EU country, you keep the protection of its mandatory consumer law. If you use Gaff for a business, the Irish courts alone decide any dispute.',
        ),
      ],
    },
    {
      id: 'general',
      title: 'Other things to know',
      blocks: [
        p(
          'These terms, with the pages they link to, are the whole agreement between us. If part of them can’t be enforced, the rest still applies. We may transfer them to a company that takes over Gaff, and we’ll tell you first.',
        ),
      ],
    },
    {
      id: 'contact',
      title: 'Contact us',
      blocks: [
        ...reachGaff('legal'),
        p(
          'This is also the address for authorities and for anyone writing to us under the EU Digital Services Act.',
        ),
      ],
    },
  ],
};
