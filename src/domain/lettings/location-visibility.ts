/** Public address for all communications before a viewing is booked. */
type Address = {
  addressLine1: string;
  addressLine2?: string | null;
  area: string;
  eircode?: string | null;
  county?: string;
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

/** Join public address parts once, including when the street was redacted upstream. */
export function withArea(line: string, area: string) {
  return !line || line === area
    ? area
    : !area || line.endsWith(', ' + area)
      ? line
      : line + ', ' + area;
}

export function listingAddress(
  home: Pick<Address, 'area' | 'county' | 'addressLine1' | 'addressLine2'>,
  street: boolean,
) {
  const { area, county } = home;
  const line = street ? [home.addressLine1, home.addressLine2].filter(Boolean).join(', ') : '';
  const address = withArea(line, area);
  return county && !area.toLowerCase().includes(county.toLowerCase())
    ? address + ', ' + county
    : address;
}

export function renterLine(home: Address, confirmed = false) {
  if (!hasListing(home.moreFacts)) return home.addressLine1;
  if (!confirmed) return listingAddress(home, home.moreFacts.listing.street === true);
  return [home.addressLine1, home.addressLine2].filter(Boolean).join(', ');
}

/** Private listings already have the public area in their title. */
export function messageArea(home: Pick<Address, 'area' | 'moreFacts'>) {
  return hasListing(home.moreFacts) ? '' : home.area;
}

export function viewingArea(home: Pick<Address, 'area' | 'eircode' | 'moreFacts'>) {
  return hasListing(home.moreFacts) && home.eircode ? home.area + ', ' + home.eircode : home.area;
}
