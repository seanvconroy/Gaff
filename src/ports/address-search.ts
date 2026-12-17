/** Suggestions come from Gaff's own data. A street match does not verify a house number. */
export interface AddressSuggestion {
  id: string;
  label: string;
  address: PostalAddress;
}

/** A full postal address, in the fields a letting keeps. An address may have no Eircode. */
export interface PostalAddress {
  addressLine1: string;
  addressLine2?: string;
  area: string;
  county: string;
  eircode?: string;
}

export interface AddressSearch {
  /** Which adapter this is. `off`: no lookup, the manual fields are the way in. */
  name: 'off' | 'sample' | 'streets';
  /** Up to eight addresses that match. An empty list when nothing does. */
  suggest(query: string): Promise<AddressSuggestion[]>;
}

/** The fewest characters worth looking up. */
export const SHORTEST_ADDRESS_QUERY = 3;
