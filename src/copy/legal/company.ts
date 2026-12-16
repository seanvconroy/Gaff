import { type LegalBlock, link, p } from './types';

/**
 * UX-LG-2: who runs Gaff, and how to reach them, in one place. The terms, the privacy notice and
 * the data processing terms all read it, so the company's details are typed once.
 *
 * A null is a detail the founders haven't given yet. Nothing is invented for it: the pages say
 * the details will be there before Gaff opens to everyone, as the stub did. Filling these in is
 * on the launch checklist, and a company that sells online must show them (the European
 * Communities (Directive 2000/31/EC) Regulations 2003, regulation 7; GDPR Article 13).
 */
export interface GaffCompany {
  /** The registered name: "Gaff Technologies Limited". */
  legalName: string | null;
  /** The Companies Registration Office number. */
  companyNumber: string | null;
  registeredOffice: string | null;
  /** Only once Gaff is registered for VAT. */
  vatNumber: string | null;
  /** Where anyone can write to Gaff's team. */
  helpEmail: string | null;
  /** Where privacy requests go. */
  privacyEmail: string | null;
  /** Where notices about these terms, and from authorities, go (Digital Services Act, article 11). */
  legalEmail: string | null;
}

export const gaffCompany: GaffCompany = {
  legalName: null,
  companyNumber: null,
  registeredOffice: null,
  vatNumber: null,
  helpEmail: null,
  privacyEmail: null,
  legalEmail: null,
};

/** The details still to be given, by name, for the launch checklist's test to list. */
export function missingCompanyDetails(company: GaffCompany = gaffCompany): string[] {
  return (Object.keys(company) as Array<keyof GaffCompany>)
    .filter((key) => key !== 'vatNumber' && company[key] === null)
    .map(String);
}

const mailto = (address: string) => link(address, `mailto:${address}`);

/** "Who we are", as the terms and the notices open. */
export function whoWeAre(company: GaffCompany = gaffCompany): LegalBlock[] {
  if (!company.legalName || !company.registeredOffice || !company.companyNumber) {
    return [
      p(
        'Gaff is run by a company in Ireland. Its registered name, number and address will be on this page before Gaff opens to everyone.',
      ),
    ];
  }
  return [
    p(
      `Gaff is run by ${company.legalName}, a company registered in Ireland with number ${company.companyNumber}. Its registered office is ${company.registeredOffice}.${company.vatNumber ? ` Its VAT number is ${company.vatNumber}.` : ''}`,
    ),
  ];
}

/** How to reach Gaff's team, at the address for this kind of message, or what stands in until there is one. */
export function reachGaff(
  kind: 'help' | 'privacy' | 'legal',
  company: GaffCompany = gaffCompany,
): LegalBlock[] {
  const address =
    kind === 'privacy'
      ? (company.privacyEmail ?? company.helpEmail)
      : kind === 'legal'
        ? (company.legalEmail ?? company.helpEmail)
        : company.helpEmail;
  if (!address) {
    return [
      p('An email address for Gaff’s team will be on this page before Gaff opens to everyone.'),
    ];
  }
  const lines: LegalBlock[] = [
    p('Email ', mailto(address), '. A person on Gaff’s team reads every message.'),
  ];
  if (company.registeredOffice && company.legalName) {
    lines.push(p(`Or write to ${company.legalName}, ${company.registeredOffice}.`));
  }
  if (kind === 'legal') lines.push(p('We answer in English.'));
  return lines;
}
