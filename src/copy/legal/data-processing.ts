import { reachGaff } from './company';
import { providers } from './providers';
import { heading, type LegalDocument, link, list, p, table } from './types';

/**
 * UX-LG-7: the data processing terms between Gaff and a lister (GDPR Article 28(3)). A FIRST
 * DRAFT for the solicitor (launch checklist, "Data protection roles").
 *
 * An agent or landlord decides why a renter's details are used: to let their home. Gaff holds
 * and uses them on the lister's behalf, which makes the lister the controller and Gaff the
 * processor, and the law then requires a written contract with the points below. They are
 * Article 28(3)'s list, in its order, each said as what Gaff does in practice.
 *
 * A lister agrees to these when they put their first home live (Q64), where the go-live screen
 * links to them. They cover the lister's renters only: a person's own account and profile are
 * Gaff's to answer for, under the privacy notice.
 *
 * Its sub-processors are the companies in `providers` marked `forListers`.
 */
export function dataProcessingDocument(days: {
  /** How long after a letting closes an applicant's details are deleted. */
  personal: number;
  /** How long the record without personal details is kept. */
  recordMonths: number;
}): LegalDocument {
  return {
    path: '/terms/data-processing',
    title: 'Data processing terms',
    linkLabel: 'Data processing terms',
    description:
      'How Gaff handles renters’ personal details on behalf of the agents and landlords who use it to let a home.',
    updated: '2026-12-15',
    intro: [
      'These terms are for agents and landlords who let a home with Gaff. They set out how Gaff handles your renters’ personal details on your behalf, as data protection law requires.',
      [
        'They are part of the ',
        link('terms of use', '/terms'),
        '. You agree to them when you put your first home live.',
      ],
    ],
    summary: {
      title: 'The short version',
      points: [
        'You decide why your renters’ details are used: to let your home. Gaff uses them only for that, on your instructions.',
        'Gaff asks renters only for what each stage of a letting needs, and deletes it on fixed dates.',
        'Gaff tells you without delay if anything goes wrong, and helps you answer renters who ask about their details.',
        'Gaff’s own team can’t open your lettings or read your renters’ details.',
      ],
    },
    sections: [
      {
        id: 'roles',
        title: 'Who does what',
        blocks: [
          p(
            'When someone enquires about a home you’re letting, you are the “controller” of their personal details: you decide why and how they’re used. Gaff is your “processor”: it holds and uses them for you. These terms use those words as the General Data Protection Regulation (the GDPR) does.',
          ),
          p(
            'These terms cover the details of people in your lettings: renters who enquire or apply, tenants, the referees they name, and the owner of a home you let for someone else.',
          ),
          p(
            'They don’t cover a person’s own Gaff account or profile, including a renter’s. Gaff is the controller of those, under its ',
            link('privacy notice', '/privacy'),
            '. A renter who keeps a profile chooses each time what goes from it into an enquiry to you.',
          ),
        ],
      },
      {
        id: 'details',
        title: 'What is processed',
        blocks: [
          table(
            'The processing these terms cover',
            ['Part', 'Detail'],
            [
              [
                'What for',
                'Running your lettings: answering enquiries, arranging viewings, taking applications, checking the applicants you choose, sending offers and outcomes, preparing the tenancy agreement, the payment request and the tenancy’s registration',
              ],
              [
                'For how long',
                'From a letting’s first enquiry until its details are deleted, as set out under “Deleting details” below',
              ],
              [
                'Whose details',
                'Renters and applicants; tenants; referees; the owners of homes you let for someone else',
              ],
              [
                'Before a viewing',
                'Name, email address, phone number, and answers to the questions you ask everyone: the move-in date, the length of stay, how many people, and pets',
              ],
              ['At application', 'How the applicant earns, and their monthly income'],
              [
                'For the applicant you choose, and one backup',
                'The result of an identity check and the name on the ID; work and income documents and what they show; referees’ names, email addresses and answers',
              ],
              [
                'For a tenant',
                'The signed tenancy agreement, the inventory, and a PPS number if the tenant chooses to give one for the tenancy’s registration',
              ],
              ['Throughout', 'The messages between you and each renter'],
              [
                'Never',
                'Anything about a person’s gender, civil or family status, sexual orientation, religion, age, disability, race, nationality or membership of the Traveller community, or whether they receive housing assistance or a social welfare payment',
              ],
            ],
          ),
        ],
      },
      {
        id: 'instructions',
        title: 'Your instructions',
        blocks: [
          p(
            'Gaff processes your renters’ details only on your written instructions. Your instructions are these terms, the settings you choose in Gaff, and what you and your team do there: the questions you switch on, the people you invite to view, the offer you send.',
          ),
          p(
            'If we think an instruction breaks data protection law, we’ll tell you, and we needn’t follow it until that’s settled. If a law requires us to process the details in some other way, we’ll tell you first unless that law forbids it.',
          ),
          p(
            'Some things Gaff won’t do whatever the instruction, because the law or our terms of use don’t allow them: ask for documents before an applicant is chosen, ask about a protected ground, or make a decision about a person without you.',
          ),
        ],
      },
      {
        id: 'your-part',
        title: 'Your part',
        blocks: [
          list(
            'You have a lawful reason for using each renter’s details, and you use them only to let the home they enquired about.',
            'You tell renters how their details are used. Gaff gives every lister a notice page for this, linked from every email Gaff sends for you and from every page those emails open. It’s yours: read it, and tell us if anything in it isn’t true of you.',
            'You keep your team’s access up to date, and remove people who leave.',
            'If you copy renters’ details out of Gaff, they’re yours to protect and to delete on time.',
          ),
        ],
      },
      {
        id: 'confidentiality',
        title: 'Who at Gaff can see the details',
        blocks: [
          p(
            'Gaff’s own team have no way to open a letting or read a renter’s details in the product. The few engineers who can reach the database, to keep Gaff running, are bound to keep what they see confidential, and reach it only when a fault needs it.',
          ),
        ],
      },
      {
        id: 'security',
        title: 'Keeping the details safe',
        blocks: [
          p('Gaff keeps the details secure, with at least these measures:'),
          list(
            'everything is encrypted as it travels, and where it’s stored;',
            'each lister’s data is separated from every other’s in the database itself;',
            'check results and PPS numbers are sealed with a separate key;',
            'sign-in is by email code, passkey, Google or Apple, with no passwords, and every sign-in step is limited against guessing;',
            'private links are stored only as scrambled copies, and pages that show checks or bank details need a code as well;',
            'names and contact details are removed before any text is sent to an AI model;',
            'Gaff’s own record of each step holds no personal details;',
            'details are deleted on fixed dates by the system, not by hand.',
          ),
          p('We review these as Gaff changes, and won’t make them weaker.'),
        ],
      },
      {
        id: 'sub-processors',
        title: 'Other companies Gaff uses',
        blocks: [
          p(
            'You agree that Gaff may use the companies below to handle your renters’ details. Each is bound by a contract that protects the details at least as well as these terms do, and Gaff is responsible to you for what they do with them.',
          ),
          table(
            'Companies that handle renters’ details for Gaff',
            ['Company', 'What for', 'What it handles', 'Where'],
            providers
              .filter((provider) => provider.forListers)
              .map((provider) => [provider.name, provider.does, provider.handles, provider.where]),
          ),
          p(
            'We’ll email you at least 30 days before we add or replace one. If you object for a good reason to do with data protection, tell us in that time. If we can’t meet your objection, you may stop using Gaff without penalty.',
          ),
        ],
      },
      {
        id: 'transfers',
        title: 'Details that leave the EEA',
        blocks: [
          p(
            'Gaff’s servers and database are in Ireland. Where one of the companies above handles details outside the European Economic Area, Gaff makes sure the transfer is lawful: under the EU–US Data Privacy Framework, or the European Commission’s standard contractual clauses.',
          ),
        ],
      },
      {
        id: 'rights',
        title: 'When a renter asks about their details',
        blocks: [
          p(
            'If a renter asks Gaff to see, correct or delete what you hold about them, we’ll pass the request to you without delay and won’t answer it for you. Gaff gives you what you need to answer: each person’s page in a letting shows what it holds about them. We’ll help with anything you can’t do yourself in Gaff.',
          ),
        ],
      },
      {
        id: 'help',
        title: 'Helping you meet your own duties',
        blocks: [
          p(
            'We’ll give you the information you reasonably need to show you’re keeping to data protection law, to assess the risks of using Gaff (a data protection impact assessment), and to answer the Data Protection Commission.',
          ),
        ],
      },
      {
        id: 'breach',
        title: 'If something goes wrong',
        blocks: [
          p(
            'If we learn that your renters’ details have been lost, changed, or seen by someone who shouldn’t have, we’ll tell you without undue delay, and within 48 hours. We’ll say what happened, whose details and roughly how many, what we’ve done about it, and who to talk to. We’ll keep telling you as we learn more, and help you tell the Data Protection Commission and the people affected where the law requires it.',
          ),
        ],
      },
      {
        id: 'deletion',
        title: 'Deleting details',
        blocks: [
          p('Gaff deletes your renters’ details on fixed dates:'),
          list(
            `an applicant’s personal details, ${days.personal} days after the letting closes;`,
            'if a letting is never closed, 180 days after that person last got in touch;',
            'referees’ answers, when the tenancy starts or the letting closes;',
            'your copy of a chosen applicant’s documents, when the tenancy starts or their application closes, and 30 days after they shared them at the latest;',
            'a PPS number, once the tenancy is registered.',
          ),
          p(
            `A record of each letting with no personal details in it, only codes, numbers and dates, is kept for ${days.recordMonths} months, so you can show how a decision was reached.`,
          ),
          p(
            'When you stop using Gaff, we delete what’s left of your renters’ details on the same dates, or sooner if you ask, unless a law requires us to keep something. Before then you can ask us for a copy.',
          ),
        ],
      },
      {
        id: 'audit',
        title: 'Checking that we keep to this',
        blocks: [
          p(
            'On request, we’ll give you what you reasonably need to check that Gaff keeps to these terms, and answer your questions. If that isn’t enough, you or an independent auditor you appoint may audit us, once in any 12 months, on 30 days’ notice, in working hours, at your cost, and under a duty of confidence. An audit can’t reach other listers’ data.',
          ),
        ],
      },
      {
        id: 'liability',
        title: 'How these terms fit with the rest',
        blocks: [
          p(
            'The limits on what each of us is responsible for in the terms of use apply here too. Nothing in them limits what either of us owes to a person whose details are affected, or to a regulator. If these terms and the terms of use disagree about personal details, these terms decide.',
          ),
          heading('Contact'),
          ...reachGaff('privacy'),
        ],
      },
    ],
  };
}
