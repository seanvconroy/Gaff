/**
 * A home from either side of Gaff. One someone added has everything a listing says. One its
 * first enquiry made has what the portal's email said, and is asked for the rest when a step
 * needs it: the agreed design's "a home that starts from an enquiry".
 */
export const homeOrigins = ['added', 'enquiry'] as const;
export type HomeOrigin = (typeof homeOrigins)[number];

/** "Gaff answers", for a home an enquiry made: not yet asked, on, or off. */
export const answeringStates = ['waiting', 'on', 'off'] as const;
export type Answering = (typeof answeringStates)[number];

/** What a listing says, and a home from an enquiry may not know yet. */
export const listingFacts = [
  'area',
  'county',
  'monthlyRentCents',
  'availableFrom',
  'propertyType',
  'bedrooms',
] as const;
export type ListingFact = (typeof listingFacts)[number];
