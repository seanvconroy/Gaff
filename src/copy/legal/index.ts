import { cookiesDocument } from './cookies';
import { privacyDocument } from './privacy';
import { termsDocument } from './terms';

export { browserStorage, cookiesDocument, gaffCookies } from './cookies';
export { gaffCompany, missingCompanyDetails } from './company';
export { dataProcessingDocument } from './data-processing';
export { listerNoticeIntro, listerNoticeSections } from './lister-notice';
export { privacyDocument } from './privacy';
export { providers } from './providers';
export { termsDocument } from './terms';
export type { LegalBlock, LegalDocument, LegalSection, Rich } from './types';

/**
 * UX-LG-9: the links to Gaff's legal pages, wherever they're shown: at the foot of each legal
 * page, on Help, and at the foot of a home's public page. One list, in one order.
 */
export const legalLinks = [
  { href: termsDocument.path, label: termsDocument.linkLabel },
  { href: privacyDocument.path, label: privacyDocument.linkLabel },
  { href: cookiesDocument.path, label: cookiesDocument.linkLabel },
] as const;

/** For listers as well: the terms about their renters' details. */
export const dataProcessingLink = {
  href: '/terms/data-processing',
  label: 'Data processing terms',
} as const;

export const legalCopy = {
  /** The name of the list of section links. */
  contents: 'On this page',
  updated: (date: string) => `Last updated ${date}`,
  /** The name of the links at the foot of a legal page, for a screen reader. */
  footer: 'Terms and privacy',
  /** Help's section. */
  helpHeading: 'Terms and privacy',
  /** UX-LG-10: on the screen that takes a renter's name and email. */
  howDetailsAreUsed: 'How your details are used',
  /** UX-LG-11 (Q64): where a lister agrees, at their first go-live. */
  goLive: {
    before: 'Going live means you agree to Gaff’s ',
    terms: 'terms',
    between: ' and ',
    dataProcessing: 'data processing terms',
    after: '.',
  },
} as const;
