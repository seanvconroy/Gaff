import { reachGaff } from './company';
import { kindsOf, leavesTheEea, providers } from './providers';
import { heading, type LegalDocument, link, list, p } from './types';

/**
 * UX-LG-7: the data processing terms between Gaff and a lister (GDPR Article 28(3)). A FIRST
 * DRAFT for the solicitor (launch checklist, "Data protection roles").
 *
 * An agent or landlord decides why a renter's details are used: to let their home. Gaff holds
 * and uses them on the lister's behalf, which makes the lister the controller and Gaff the
 * processor, and the law then requires a written contract with the points below: Article
 * 28(3)'s list, in its order. Kept general (Q73, 16 December 2026): the points are the law's,
 * said briefly, with the kinds of sub-processor rather than a table of them. The list itself is
 * given on request, and a change to it is notified in advance (Article 28(2)).
 *
 * A lister agrees to these when they put their first home live (Q64). They cover the lister's
 * renters only: a person's own account and profile are Gaff's, under the privacy notice.
 */
export function dataProcessingDocument(days: {
  /** How long after a letting closes an applicant's details are deleted. */
  personal: number;
  /** How long the record without personal details is kept. */
  recordMonths: number;
}): LegalDocument {
  const subProcessors = providers.filter((provider) => provider.forListers);
  return {
    path: '/terms/data-processing',
    title: 'Data processing terms',
    linkLabel: 'Data processing terms',
    description:
      'How Gaff handles renters’ personal details on behalf of the agents and landlords who use it to let a home.',
    updated: '2026-12-16',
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
        'You decide why your renters’ details are used. Gaff uses them only for your lettings, on your instructions.',
        'Gaff keeps them secure and deletes them automatically.',
        'Gaff tells you without delay if anything goes wrong, and helps you answer renters who ask about their details.',
      ],
    },
    sections: [
      {
        id: 'roles',
        title: 'Who does what',
        blocks: [
          p(
            'For the people in your lettings, you are the “controller” of their personal details and Gaff is your “processor”, as the General Data Protection Regulation (the GDPR) uses those words. A person’s own Gaff account and profile are Gaff’s responsibility, under its ',
            link('privacy notice', '/privacy'),
            '.',
          ),
        ],
      },
      {
        id: 'details',
        title: 'What is processed',
        blocks: [
          list(
            'What for: running your lettings, from the first enquiry to a signed tenancy.',
            'Whose details: renters and applicants, tenants, referees, and the owners of homes you let for others.',
            'What details: contact details, answers to your questions, income and, for the applicants you choose, identity checks, documents and references, collected only as each stage needs them.',
            'Never: anything about a protected ground under the Equal Status Acts, or whether someone receives housing assistance or a social welfare payment.',
            'For how long: until the details are deleted, as set out below.',
          ),
        ],
      },
      {
        id: 'instructions',
        title: 'Your instructions',
        blocks: [
          p(
            'Gaff processes your renters’ details only on your documented instructions: these terms, your settings, and what you and your team do in Gaff. We’ll tell you if we think an instruction breaks the law, or if a law requires us to process details another way, unless that law forbids it.',
          ),
        ],
      },
      {
        id: 'your-part',
        title: 'Your part',
        blocks: [
          p(
            'You have a lawful reason for using each renter’s details, and tell renters how they’re used: Gaff gives you a notice page for that. You keep your team’s access up to date, and anything you copy out of Gaff is yours to protect.',
          ),
        ],
      },
      {
        id: 'confidentiality',
        title: 'Confidentiality',
        blocks: [
          p(
            'Everyone at Gaff who could reach your renters’ details is bound to keep them confidential, and reaches them only when they need to.',
          ),
        ],
      },
      {
        id: 'security',
        title: 'Keeping the details safe',
        blocks: [
          p(
            'Gaff uses appropriate technical and organisational measures to protect the details, including encryption, strict access controls, keeping each lister’s data apart from every other’s, and deleting details automatically. We review them as Gaff changes, and won’t make them weaker.',
          ),
        ],
      },
      {
        id: 'sub-processors',
        title: 'Other companies Gaff uses',
        blocks: [
          p(
            'You agree that Gaff may use other companies to handle your renters’ details: ',
            kindsOf(subProcessors).join('; '),
            '. Each is bound by a contract that protects the details at least as well as these terms, and Gaff is responsible to you for them. We’ll give you the current list on request.',
          ),
          p(
            'We’ll tell you at least 30 days before we add or replace one. If you object for a good reason to do with data protection and we can’t meet it, you may stop using Gaff without penalty.',
          ),
        ],
      },
      {
        id: 'transfers',
        title: 'Details that leave the EEA',
        blocks: [
          p(
            leavesTheEea(subProcessors)
              ? 'Gaff’s servers and database are in Ireland. Where a company we use handles details outside the European Economic Area, the transfer rests on the EU–US Data Privacy Framework or the European Commission’s standard contractual clauses.'
              : 'Gaff’s servers and database are in Ireland, and your renters’ details stay in the European Economic Area.',
          ),
        ],
      },
      {
        id: 'rights',
        title: 'When a renter asks about their details',
        blocks: [
          p(
            'If a renter asks Gaff to see, correct or delete what you hold about them, we’ll pass the request to you without delay and help you answer it.',
          ),
        ],
      },
      {
        id: 'help',
        title: 'Helping you meet your own duties',
        blocks: [
          p(
            'We’ll give you the information you reasonably need to keep to data protection law, including for security, impact assessments and the Data Protection Commission.',
          ),
        ],
      },
      {
        id: 'breach',
        title: 'If something goes wrong',
        blocks: [
          p(
            'If your renters’ details are lost, changed or seen by someone who shouldn’t have, we’ll tell you without undue delay, and within 48 hours, with what we know. We’ll keep you updated and help you tell the Data Protection Commission and the people affected where the law requires it.',
          ),
        ],
      },
      {
        id: 'deletion',
        title: 'Deleting details',
        blocks: [
          p(
            `Gaff deletes an applicant’s personal details automatically ${days.personal} days after the letting closes, and documents and references sooner. A record of each letting with no personal details in it is kept for ${days.recordMonths} months, so you can show how decisions were made. When you stop using Gaff, we delete what’s left on the same basis, or sooner if you ask, and can give you a copy first.`,
          ),
        ],
      },
      {
        id: 'audit',
        title: 'Checking that we keep to this',
        blocks: [
          p(
            'On request, we’ll give you what you reasonably need to check that Gaff keeps to these terms. If that isn’t enough, you or an independent auditor may audit us once a year, on 30 days’ notice, at your cost and in confidence.',
          ),
        ],
      },
      {
        id: 'liability',
        title: 'How these terms fit with the rest',
        blocks: [
          p(
            'The limits on liability in the terms of use apply here too. If these terms and the terms of use disagree about personal details, these terms decide.',
          ),
          heading('Contact'),
          ...reachGaff('privacy'),
        ],
      },
    ],
  };
}
