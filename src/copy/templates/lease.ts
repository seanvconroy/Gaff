import { formatDateWithYear, formatEuro } from '@/lib/format';
import type { LeaseTerms } from '@/domain/leases/lease';

/**
 * Gaff's standard lease on the new letting side: one or more tenants, and one or more landlords.
 *
 * DRAFT WORDING FOR SOLICITOR REVIEW BEFORE FIRST USE (docs/launch-checklist.md). It states what
 * was agreed and points to the Residential Tenancies Acts for rights and obligations, rather
 * than restating the law. It asks for nothing beyond the deposit and the rent (rule 4) and
 * touches no protected ground (rule 3). It isn't the RTB's own lease, and never says it is.
 */
export const LEASE_TEMPLATE = 'gaff_lease@1';

export interface LeaseFacts {
  address: string;
  landlords: ReadonlyArray<{ name: string; address: string }>;
  agent: { name: string; licence: string | null; phone: string | null } | null;
  tenants: readonly string[];
  terms: LeaseTerms;
}

export interface LeaseDocument {
  template: string;
  title: string;
  sections: Array<{ heading: string; paragraphs: string[] }>;
}

const listed = (names: readonly string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '');

const ordinal = (day: number) => {
  const last = day % 100 > 10 && day % 100 < 14 ? 0 : day % 10;
  return `${day}${['th', 'st', 'nd', 'rd'][last] ?? 'th'}`;
};

/** The day rent is due: the day it starts, or the 28th so that every month has it. */
export const rentDay = (startDate: string) => Math.min(28, Number(startDate.slice(8)));

/** "One year", in the middle of a sentence. */
export const monthsSaid = (months: number) =>
  months % 12 === 0 ? (months === 12 ? 'one year' : `${months / 12} years`) : `${months} months`;

export function leaseDocument(facts: LeaseFacts): LeaseDocument {
  const { terms, tenants, landlords, agent } = facts;
  const together = tenants.length > 1;
  const lessors = landlords.length > 1 ? 'the landlords' : 'the landlord';
  const sections: Array<{ heading: string; paragraphs: string[] }> = [
    {
      heading: 'Who this lease is between',
      paragraphs: [
        ...landlords.map(({ name, address }) => `Landlord: ${name}, ${address}.`),
        ...(agent
          ? [
              `Letting agent, acting for ${lessors}: ${[
                agent.name,
                agent.licence ? `PSRA licence ${agent.licence}` : null,
                agent.phone,
              ]
                .filter(Boolean)
                .join(', ')}.`,
            ]
          : []),
        ...tenants.map((name) => `Tenant: ${name}.`),
        ...(together
          ? ['The tenants rent the home together, and each is responsible for the whole rent.']
          : []),
      ],
    },
    {
      heading: 'The home',
      paragraphs: [
        `${facts.address}, with the furniture and appliances on the list the tenant is given at the start.`,
      ],
    },
    {
      heading: 'How long it’s for',
      paragraphs: [
        `The tenancy starts on ${formatDateWithYear(terms.startDate)}, for a fixed term of ${monthsSaid(terms.months)}.`,
        'When the fixed term is over the tenancy carries on, as the Residential Tenancies Acts provide.',
      ],
    },
    {
      heading: 'Rent',
      paragraphs: [
        `${formatEuro(terms.rentCents)} a month, paid in advance on the ${ordinal(rentDay(terms.startDate))} of each month, by transfer to the account the tenant is given.`,
        'The rent changes only as the Residential Tenancies Acts allow, and with the notice they require.',
        'Electricity, gas, broadband and other bills are the tenant’s unless agreed otherwise in writing.',
      ],
    },
    {
      heading: 'Deposit',
      paragraphs: [
        `${formatEuro(terms.depositCents)}, paid before the keys are handed over${terms.bookingCents > 0 ? `. ${formatEuro(terms.bookingCents)} paid already to hold the home comes off what is owed at the start` : ''}.`,
        'It is paid back promptly when the tenancy ends, less only rent or bills that are owed and the cost of damage beyond normal wear and tear.',
        'Nothing else is paid to get or to keep this tenancy.',
      ],
    },
    {
      heading: `What ${lessors} ${landlords.length > 1 ? 'do' : 'does'}`,
      paragraphs: [
        'Keeps the structure, the inside of the home and everything supplied with it in good repair, as section 12 of the Residential Tenancies Act 2004 and the standards for rented houses require.',
        'Lets the tenant live in the home in peace, and agrees a time before visiting, except in an emergency.',
        'Insures the building, and registers the tenancy with the Residential Tenancies Board.',
      ],
    },
    {
      heading: `What the ${together ? 'tenants do' : 'tenant does'}`,
      paragraphs: [
        'Pays the rent on time, and looks after the home as section 16 of the Residential Tenancies Act 2004 requires.',
        `Tells ${agent ? 'the agent' : lessors} about anything that needs repair, and lets people in at an agreed time to do it.`,
        'Asks in writing before passing the tenancy on to somebody else, letting part of the home or making changes to it.',
      ],
    },
    {
      heading: 'Ending the tenancy',
      paragraphs: [
        'Either side can end it only as the Residential Tenancies Acts allow, in writing and with the notice they require.',
      ],
    },
    {
      heading: 'If something can’t be agreed',
      paragraphs: [
        'Either side can bring it to the Residential Tenancies Board, at rtb.ie, which settles disputes between landlords and tenants.',
      ],
    },
  ];
  return {
    template: LEASE_TEMPLATE,
    title: `Lease for ${facts.address}`,
    sections: sections.map((section, i) => ({
      ...section,
      heading: `${i + 1}. ${section.heading}`,
    })),
  };
}

export const leaseBlankNames = [
  'Address',
  'Landlord',
  'Landlord’s address',
  'Tenant',
  'Start date',
  'Length',
  'Rent',
  'Deposit',
] as const;

/** What goes in the blanks of an agency's own lease, by the name each is placed with. */
export const leaseBlanks = (
  facts: LeaseFacts,
): Record<(typeof leaseBlankNames)[number], string> => ({
  Address: facts.address,
  Landlord: listed(facts.landlords.map((each) => each.name)),
  'Landlord’s address': facts.landlords.map((each) => each.address).join('; '),
  Tenant: listed(facts.tenants),
  'Start date': formatDateWithYear(facts.terms.startDate),
  Length: monthsSaid(facts.terms.months),
  Rent: formatEuro(facts.terms.rentCents),
  Deposit: formatEuro(facts.terms.depositCents),
});

const escapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const plain = (text: string) => text.replace(/[&<>"']/g, (char) => escapes[char]!);

/** The lease laid out for the signing service, with a place for each person's signature. */
export function leaseHtml(
  document: LeaseDocument,
  signers: ReadonlyArray<{ role: string; name: string }>,
): string {
  const sections = document.sections
    .map(
      ({ heading, paragraphs }) =>
        `<h2>${plain(heading)}</h2>${paragraphs.map((each) => `<p>${plain(each)}</p>`).join('')}`,
    )
    .join('\n');
  const places = signers
    .map(({ role, name }) => {
      const as = plain(role);
      return `<div style="page-break-inside: avoid; margin-top: 24px"><p>${plain(name)}</p><signature-field name="${as} signature" role="${as}" format="drawn_or_typed" required="true" style="width: 220px; height: 64px; display: inline-block"></signature-field> <date-field name="${as} date" role="${as}" format="DD/MM/YYYY" readonly="true" style="width: 110px; height: 24px; display: inline-block"></date-field></div>`;
    })
    .join('\n');
  return `<!doctype html><html lang="en-IE"><head><meta charset="utf-8"><style>body{font:12pt/1.5 Helvetica,Arial,sans-serif;color:#131a2a}h1{font-size:18pt}h2{font-size:13pt;margin-top:20px}</style></head><body><h1>${plain(document.title)}</h1>${sections}<h2>Signed</h2>${places}</body></html>`;
}
