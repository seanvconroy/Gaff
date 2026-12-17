/** Public address for all communications before a viewing is booked. */
type Address = {
  addressLine1: string;
  addressLine2?: string | null;
  area: string;
  eircode?: string | null;
  bedrooms: number;
  propertyType: string;
  moreFacts: unknown;
};

function hasListing(value: unknown): value is { listing: { street?: boolean } } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'listing' in value &&
    typeof value.listing === 'object' &&
    value.listing !== null
  );
}

export function renterLine(home: Address, confirmed = false) {
  if (!hasListing(home.moreFacts)) return home.addressLine1;
  if (!confirmed && home.moreFacts.listing.street !== true)
    return home.propertyType === 'studio' ? 'Studio' : home.bedrooms + '-bed ' + home.propertyType;
  return [home.addressLine1, home.addressLine2].filter(Boolean).join(', ');
}
export function viewingArea(home: Pick<Address, 'area' | 'eircode' | 'moreFacts'>) {
  return hasListing(home.moreFacts) && home.eircode ? home.area + ', ' + home.eircode : home.area;
}
