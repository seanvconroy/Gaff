import { reachGaff, whoWeAre } from './company';
import { type LegalDocument, link, list, p } from './types';

/**
 * UX-LG-3: Gaff's terms of use, for both sides: people looking for a home, and the agents and
 * landlords who let one. A FIRST DRAFT for the solicitor (launch checklist, "Terms of use for
 * both sides"). It follows the shape the property sites and marketplaces use (who we are, the
 * platform's role, each side's duties, content rules and how they're enforced, how results are
 * ordered, liability, changes, law), and says only what is true of Gaff as built.
 *
 * It carries what the screens no longer say (Q46): only add photos you may use; a landlord lets
 * their own home; ring to check bank details before paying.
 *
 * The numbers in it are the product's own, by name in the code:
 * - 30 enquiries a day (M82) and 10 reports a day (`REPORTS_PER_ADDRESS`);
 * - "Still available?" after 14 days and three days to answer (ADR-0026);
 * - a report looked at within one working day, a suspected scam within four working hours, and
 *   one appeal, decided by someone else (`caseDueBy`, `canDecideAppeal`);
 * - a decision can be looked at again for six months (`REPORT_KEPT_DAYS`).
 * tests/compliance/legal-pages.test.ts holds the page to them.
 */
export const termsDocument: LegalDocument = {
  path: '/terms',
  title: 'Terms of use',
  linkLabel: 'Terms',
  description:
    'The terms for using Gaff, for people looking for a home to rent in Ireland and for the agents and landlords who let one.',
  updated: '2026-12-15',
  intro: [
    'These are the terms for using Gaff, whether you’re looking for a home or letting one. Using Gaff means you agree to them.',
  ],
  summary: {
    title: 'The short version',
    points: [
      'Gaff is software, and a place to find a home. We aren’t a letting agent or a landlord, and we’re never part of a tenancy.',
      'Renters never pay Gaff. The only money a renter pays is a deposit and the first month’s rent, each no more than one month’s rent, straight to the landlord or agent.',
      'Every home is listed by a licensed agent or by its own landlord. They’re responsible for the listing and for the letting.',
      'An AI assistant does much of the work, and says so. A person decides who views a home, who is offered it and what is signed.',
      'Listings must be real, accurate and fair to everyone. Anyone can report one, and a person on our team looks at every report.',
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
          'Gaff does two things. It is where people find homes to rent in Ireland and ask to view them. And it is the software that agents and landlords use to run a letting, from the first enquiry to a signed tenancy.',
        ),
        p('In these terms:'),
        list(
          '“we”, “us” and “Gaff” mean the company that runs Gaff;',
          'a “lister” is an agent or a landlord who puts a home on Gaff or uses Gaff to let one;',
          'a “renter” is anyone looking for a home, asking to view one or applying for one.',
        ),
        p(
          'These terms are an agreement between you and us. If you use Gaff for a business, such as a letting agency, you agree to them for that business, and you confirm you’re allowed to.',
        ),
        p('Three other pages go with these terms:'),
        list(
          [
            'the ',
            link('privacy notice', '/privacy'),
            ', which says what we do with your details;',
          ],
          [
            'the ',
            link('cookies page', '/cookies'),
            ', which lists what Gaff keeps on your device;',
          ],
          [
            'the ',
            link('data processing terms', '/terms/data-processing'),
            ', which apply to listers.',
          ],
        ),
      ],
    },
    {
      id: 'what-gaff-is',
      title: 'What Gaff is, and what it isn’t',
      blocks: [
        p(
          'Every home on Gaff is listed by a licensed property services provider (an agent) or by the home’s own landlord. The lister decides what the listing says, who views the home, who is offered it and what is signed.',
        ),
        p('We are not:'),
        list(
          'a letting agent or any other kind of property services provider;',
          'a landlord, or anyone’s agent in a letting;',
          'part of any tenancy agreement. A tenancy is between the tenant and the landlord;',
          'a place that holds money. Gaff never takes, holds or passes on a deposit or rent.',
        ),
        p(
          'We don’t visit or inspect homes, and we don’t check that everything in a listing is right. We do run some checks, set out under “How we check listings” below. A check lowers the risk of a false listing. It isn’t a promise about a home or a person.',
        ),
      ],
    },
    {
      id: 'your-account',
      title: 'Your account',
      blocks: [
        p(
          'You can search for homes and ask to view one without an account. You need one to save homes, keep a profile, or list a home.',
        ),
        list(
          'You must be 18 or over.',
          'An account is for one person. Colleagues at an agency each have their own.',
          'Give your real name and an email address you can read. We send sign-in codes and messages about your enquiries or lettings there.',
          'Keep your email account and your devices secure. Anyone who can read your email or unlock your passkey can sign in as you.',
          'Tell us as soon as you can if you think someone else has used your account.',
        ),
        p(
          'You can delete your profile at any time, in Profile. If you let homes on Gaff, close your lettings first, or ask a colleague to take them over.',
        ),
      ],
    },
    {
      id: 'ai',
      title: 'The AI assistant',
      blocks: [
        p(
          'Much of the work on Gaff is done by an AI assistant. It says it’s an AI assistant in its first message, and you can always ask for a person.',
        ),
        list(
          'It answers renters’ questions only from the facts the lister gave about the home. Anything else goes to the lister.',
          'It can draft a home’s description and read an advert or a document. Anything it drafts for a lister is marked “Drafted by AI”, and the lister checks it before it’s used.',
          'It never decides who views a home, who is offered it or what is signed. A person at the lister does.',
        ),
        p(
          'The assistant can be wrong. If something matters to your decision, such as a rent, a date or what’s included, check it with the lister before you rely on it.',
        ),
      ],
    },
    {
      id: 'renters',
      title: 'If you’re looking for a home',
      blocks: [
        p(
          'Gaff is free for renters. We never charge you for searching, enquiring, viewing, applying or any check, and a lister may not charge you for them either.',
        ),
        p(
          'The only money you should be asked for is a deposit and the first month’s rent. The law caps each at one month’s rent. You pay them to the landlord or agent directly, never to Gaff, and only once you’ve been offered the home.',
        ),
        p('To keep yourself safe:'),
        list(
          'view a home before you pay anything;',
          'never pay to view a home, or to hold one before you’ve seen it;',
          'before you pay, ring the lister and check the bank details with them. Your payment page says how;',
          'if a listing or a message looks wrong, use “Report this listing” on the home’s page.',
        ),
        p('When you ask to view a home or apply for one:'),
        list(
          'what you send goes to that home’s lister, who is responsible for how it’s used. Their privacy notice is linked from their emails and from every page a link from them opens;',
          'answer truthfully. Listers rely on what you tell them;',
          'you’re asked only what that stage needs. Nobody should ask you for documents or references before you’ve been chosen for a home;',
          'you can send up to 30 enquiries a day, so everyone gets a fair turn.',
        ),
        p(
          'We can’t promise you a viewing or a home. The lister chooses, by the same questions for everyone.',
        ),
        p(
          'Your rights as a tenant come from the Residential Tenancies Acts, and nothing in these terms changes them. A dispute with your landlord about a tenancy or a deposit goes to the Residential Tenancies Board.',
        ),
      ],
    },
    {
      id: 'listers',
      title: 'If you’re letting a home',
      blocks: [
        p('You may list a home on Gaff only if you are:'),
        list(
          'a property services provider with a current licence from the Property Services Regulatory Authority, acting for the home’s landlord; or',
          'the home’s landlord, letting your own home.',
        ),
        p(
          'We confirm an agency against the public register of licences before its homes can go live, and check it again each week. A private landlord confirms who they are once, with a photo ID check, before their first home goes live.',
        ),
        p('You’re responsible for the letting. In particular, you agree that:'),
        list(
          'every listing is for a real home that is available to rent, and everything in it is accurate and kept up to date: the address, the rent, the date it’s free, its BER and its photos;',
          'the rent is one the law allows. Gaff’s rent check is a guide to the Rent Pressure Zone rules, not legal advice, and the rent you set is your decision;',
          'you only add photos, floor plans and words that you own or have permission to use;',
          'you treat everyone equally. You won’t turn anyone away, or word a listing to put anyone off, because of their gender, civil status, family status, sexual orientation, religion, age, disability, race or nationality, membership of the Traveller community, or because they get the Housing Assistance Payment, rent supplement or any social welfare payment;',
          'you ask renters only for what each stage needs, and never for documents or references before you’ve chosen them;',
          'you never ask a renter for a fee, or for more than a deposit and one month’s rent in advance, each no more than one month’s rent;',
          'the bank details you give for a deposit and rent are your own or your client account’s, and you answer the phone number you give renters;',
          'you make the decisions Gaff asks you for yourself: who views, who is offered the home, and what is signed. The assistant sends messages in your name, in fixed wording, on your instructions;',
          'you keep to the law that applies to you as a landlord or an agent, including registering the tenancy with the Residential Tenancies Board.',
        ),
        p(
          'Gaff’s tenancy agreement is a standard form. It isn’t legal advice, and it’s for you to decide whether it suits your letting.',
        ),
        p(
          'A home that hasn’t changed in 14 days is asked “Still available?”. If nobody answers within three days, it comes off Gaff’s public pages until someone does. A home that has been let says so for 30 days, and is then removed.',
        ),
        p(
          'When a renter enquires about your home, you decide why and how their details are used, and Gaff handles them for you. The ',
          link('data processing terms', '/terms/data-processing'),
          ' set out what that means for each of us. You agree to them, and to these terms, when you put your first home live.',
        ),
        p(
          'Everyone on your team can see every letting. You’re responsible for who you invite, and for removing people who leave.',
        ),
      ],
    },
    {
      id: 'price',
      title: 'What Gaff costs',
      blocks: [
        p('Gaff is free for renters, and always will be.'),
        p(
          'Gaff is free for listers for now. We’ll tell you by email at least 30 days before any charge begins, with the price, and you’ll owe nothing unless you agree to it then.',
        ),
      ],
    },
    {
      id: 'content-rules',
      title: 'Rules for listings and everything else you add',
      blocks: [
        p('Nothing you put on Gaff, or send through it, may:'),
        list(
          'be false or misleading, or be for a home that doesn’t exist, isn’t yours to let or isn’t available;',
          'say or suggest who should or shouldn’t apply, on any of the grounds listed above;',
          'ask for money before a viewing, or ask anyone to pay by a route that can’t be traced;',
          'put a phone number, an email address, a web address or a messaging app in a home’s description. Enquiries come through Gaff, so that everyone hears back;',
          'show a photo of a different home, or of people;',
          'break someone else’s copyright, privacy or other rights;',
          'be abusive, threatening or unlawful;',
          'carry a virus, or try to get at anyone’s account or details.',
        ),
        p('List each home once.'),
      ],
    },
    {
      id: 'checks',
      title: 'How we check listings, and what we do when something’s wrong',
      blocks: [
        p('We don’t watch everything on Gaff, and the law doesn’t ask us to. This is what we do.'),
        list(
          'As you write a listing, automated checks stop a description that contains contact details, or wording about who should apply, and tell you at the field what to change.',
          'As a home goes public, and whenever its words, photos or rent change, automated checks look for signs that a listing may not be genuine: a photo or description that matches another lister’s home, a rent far below similar homes nearby, wording typical of rental scams, or a new account listing many homes at once. An AI check also reads the description for wording that may be unfair.',
          'A listing with one of those signs is held off the public pages until a person on our team has looked at it. The check never decides anything itself.',
          'Anyone can report a listing. A person on our team looks at each report within one working day, and at a suspected scam within four working hours. Where there are strong signs of a scam, the listing comes off the public pages at once, until that person has looked.',
        ),
        p(
          'When a person on our team decides a listing should stay off Gaff, we email the lister with:',
        ),
        list(
          'what we decided, and what it covers;',
          'the facts and the rule we relied on, and whether a report or our own checks started it;',
          'how to ask us to look again.',
        ),
        p(
          'You can ask us to look again once, within six months of the decision. Someone who didn’t make the first decision decides it, within one working day, and emails you the answer.',
        ),
        p(
          'After a decision that a listing broke these terms, we may also pause all of a lister’s homes on Gaff. We give reasons, and you can ask us to look again, in the same way. Enquiries already made wait until the homes are back.',
        ),
        p(
          'Our team confirm agencies and decide these cases. They never open a letting, read a renter’s details, send a message for a lister or make a decision about a renter.',
        ),
      ],
    },
    {
      id: 'reporting',
      title: 'Reporting a listing',
      blocks: [
        p(
          'Every home’s page has “Report this listing”. You don’t need an account. Say what’s wrong: it looks like a scam, the details are wrong, it’s unfair about who can apply, or something else. Leave an email address if you’d like to hear what we decide. We use it for that one email, then delete it.',
        ),
        p(
          'You can send up to 10 reports a day. Please report only what you believe is wrong. We may stop taking reports from someone who keeps sending ones that plainly aren’t.',
        ),
        p('If you’ve lost money, or think a crime has happened, contact the Gardaí as well.'),
      ],
    },
    {
      id: 'search-order',
      title: 'How search results are ordered',
      blocks: [
        p('Search shows every live home in the place you asked for.'),
        list(
          'Homes that fit everything you asked for come first. Homes that are close, such as one that doesn’t say whether it has something you asked for, come after them and are marked.',
          'Inside each group, the newest listing comes first, unless you choose another order: lowest rent, highest rent, free soonest, or nearest to a road or landmark you searched for.',
          'If you don’t say where, Search opens on homes near the rough area your internet connection is in.',
          'Alike homes in one development are shown as one card.',
        ),
        p(
          'Nobody can pay to be higher in the results, and there are no adverts in them. Nothing about you changes the order: two people who ask for the same thing see the same homes.',
        ),
        p(
          'Each home’s page says who lets it: an agency, with its licence number, or a private landlord, by first name.',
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
          'copy, scrape or collect listings or any other content from Gaff with a robot, a crawler or any other automated tool, or use it to train or run an AI system. We reserve our rights over text and data mining under Article 4 of Directive (EU) 2019/790;',
          'send enquiries you don’t mean, send the same message in bulk, or use an enquiry or a report to advertise;',
          'use what you learn about a renter or a lister through Gaff for anything other than that letting;',
          'take a letting off Gaff to get round a rule here, such as asking a renter for a fee;',
          'get round our limits or security, test them, or do anything that could damage Gaff or slow it down;',
          'copy or reverse engineer our software, except where the law says you may.',
        ),
        p(
          'Search engines may index the pages our robots file allows. Anyone else who wants automated access should ask us first.',
        ),
      ],
    },
    {
      id: 'your-content',
      title: 'What you add stays yours',
      blocks: [
        p(
          'You keep every right you have in what you add to Gaff: photos, floor plans, descriptions and messages.',
        ),
        p(
          'You give us permission to store it, show it, resize it and send it, anywhere in the world, without payment, so that Gaff can do what you’ve asked: show your home to renters, in search results, in alerts and where a search engine or a shared link previews it. The permission ends when you take the content off Gaff, apart from copies in backups, which are deleted on their own schedule, and anything the law requires us to keep.',
        ),
        p(
          'We turn photos upright, remove the hidden details a camera adds, such as where a photo was taken, and keep them at fixed sizes.',
        ),
        p('If you send us an idea for improving Gaff, we may use it without owing you anything.'),
      ],
    },
    {
      id: 'our-content',
      title: 'What’s ours',
      blocks: [
        p(
          'The Gaff name, the wordmark, the design of the site and the software belong to us or to those who license them to us. You may use Gaff as these terms allow, and not otherwise.',
        ),
        p(
          'The place names in Search are built from OpenStreetMap, which is open data. ',
          link('Map and place data', '/map-and-place-data'),
          ' says how you may use it.',
        ),
      ],
    },
    {
      id: 'other-services',
      title: 'Other companies’ services',
      blocks: [
        list(
          [
            'The map is Google Maps. When you use it, you’re also bound by the ',
            link(
              'Google Maps and Google Earth Additional Terms of Service',
              'https://maps.google.com/help/terms_maps.html',
            ),
            ' and ',
            link('Google’s Privacy Policy', 'https://policies.google.com/privacy'),
            '.',
          ],
          'If you sign in with Google or Apple, their terms apply to your account with them.',
          'Photo ID checks are run by Stripe. Its own screens say what it asks of you.',
          'Gaff may link to other sites, such as Daft or MyHome. We don’t run them and aren’t responsible for them.',
        ),
      ],
    },
    {
      id: 'availability',
      title: 'Changes to Gaff, and when it isn’t working',
      blocks: [
        p(
          'We work to keep Gaff running and correct, but we can’t promise it will always be available or free of mistakes. We may change, add or remove features. If we plan to remove something a letting in progress depends on, we’ll give listers reasonable notice.',
        ),
      ],
    },
    {
      id: 'liability',
      title: 'What we’re responsible for',
      blocks: [
        p(
          'Nothing in these terms limits what the law says can’t be limited. That includes our liability for death or personal injury caused by our negligence, for fraud, and your rights as a consumer.',
        ),
        p(
          'If we break these terms or fail to take reasonable care, we’re responsible for the loss you suffer that was a foreseeable result of it.',
        ),
        p('We aren’t responsible for:'),
        list(
          'what a lister, a renter or anyone else using Gaff does or fails to do;',
          'whether a listing is accurate, or the condition, safety or lawfulness of any home;',
          'any tenancy, or any money paid between a renter and a lister;',
          'a decision a lister makes, including who views a home or is offered it;',
          'loss you could have avoided by taking reasonable care, such as checking bank details by phone before paying;',
          'something outside our reasonable control, such as a failure of the internet or of a service we depend on.',
        ),
        p(
          'If you use Gaff for a business, including as an agent or a landlord, then as far as the law allows:',
        ),
        list(
          'we aren’t liable for lost profit, lost rent, lost business or goodwill, or any indirect loss;',
          'our total liability to you in any 12 months is limited to what you paid us in those 12 months, or €500 if that is more.',
        ),
      ],
    },
    {
      id: 'claims',
      title: 'If someone claims against us because of you',
      blocks: [
        p(
          'This applies to listers. If someone brings a claim against us because of a home you listed, something you told a renter, a decision you made or a law you didn’t keep to, you’ll cover the reasonable costs and losses we suffer as a result. This doesn’t apply as far as we caused the problem.',
        ),
      ],
    },
    {
      id: 'ending',
      title: 'Ending or pausing your use of Gaff',
      blocks: [
        p(
          'You can stop using Gaff at any time. A renter can delete their profile in Profile. A lister can close their lettings and take their homes off Gaff.',
        ),
        p('We may restrict or close an account, or remove a listing:'),
        list(
          'at once, where the law requires it, where there’s a risk of harm to someone, or where these terms have been broken seriously or more than once;',
          'otherwise on at least 30 days’ notice by email.',
        ),
        p(
          'Either way we’ll tell you why, and how to ask us to look again, unless the law stops us. A lister can still reach the details of their lettings for the time the privacy notice says they’re kept.',
        ),
        p(
          'The parts of these terms that are meant to last after you leave still apply: what you add, what we’re responsible for, claims, and the law that applies.',
        ),
      ],
    },
    {
      id: 'changes',
      title: 'Changes to these terms',
      blocks: [
        p(
          'We may change these terms. If you have an account, we’ll email you at least 30 days before a change that affects you takes effect, and say what’s changing. If you don’t agree, you can stop using Gaff before then, and a lister may end their agreement with us without penalty.',
        ),
        p(
          'A change the law requires, or one that only helps you or corrects a mistake, may take effect sooner. The date at the top of this page says when the terms last changed, and you can ask us for an earlier version.',
        ),
      ],
    },
    {
      id: 'complaints',
      title: 'Complaints',
      blocks: [
        p(
          'If something has gone wrong, tell us first, at the address under “Contact us”. A person on our team will answer. Listers can complain to us about any decision we make about their account or their listings, free of charge.',
        ),
        p('Some things are for someone else to decide:'),
        list(
          'a dispute about a tenancy, rent or a deposit: the Residential Tenancies Board;',
          'being treated unequally when looking for a home: the Workplace Relations Commission;',
          'a licensed agent’s conduct: the Property Services Regulatory Authority;',
          [
            'how your personal details were used: the Data Protection Commission, at ',
            link('dataprotection.ie', 'https://www.dataprotection.ie'),
            ';',
          ],
          'your rights as a consumer: the Competition and Consumer Protection Commission;',
          'how we handle reports and listings under the EU Digital Services Act: Coimisiún na Meán.',
        ),
      ],
    },
    {
      id: 'law',
      title: 'The law that applies',
      blocks: [
        p(
          'Irish law applies to these terms. If you’re a consumer living in another EU country, you keep the protection of that country’s mandatory consumer law, and you may bring a claim in its courts or in Ireland’s. If you use Gaff for a business, the Irish courts alone decide any dispute.',
        ),
      ],
    },
    {
      id: 'general',
      title: 'Other things to know',
      blocks: [
        list(
          'These terms, with the pages they link to, are the whole agreement between us about Gaff.',
          'If a court finds part of these terms can’t be enforced, the rest still applies.',
          'If we don’t act on a breach straight away, we can still act on it later.',
          'We may transfer our rights and duties under these terms to another company that takes over Gaff. We’ll tell you first, and your rights won’t be reduced. You may not transfer yours.',
          'Nobody other than you and us has rights under these terms.',
          'We’ll write to you at the email address on your account. These terms are in English.',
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
