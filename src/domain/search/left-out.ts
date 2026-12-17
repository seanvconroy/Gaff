import type { MoreFacts } from '@/domain/lettings/more-facts';

/**
 * UX-SR-24: the facts a search can ask for that a home doesn't state. A renter who asks for one
 * sees the home after the ones that say so (UX-SR-23), so its lister is told, on the letting's
 * page, what to add. A fact stated either way ("No parking", "No outdoor space") isn't left out.
 *
 * Not here: an en-suite and a tour link, which a home simply has or hasn't.
 */
export const leftOutFacts = [
  'outdoor',
  'appliances',
  'parking',
  'bathrooms',
  'furnishing',
  'floor',
  'broadband',
] as const;
export type LeftOut = (typeof leftOutFacts)[number];

export function factsLeftOut(home: {
  bathrooms: number | null;
  furnished: string | null;
  parking: string | null;
  more: MoreFacts;
}): LeftOut[] {
  const { outdoorSpace, appliances, floor, lift, broadband } = home.more;
  const stated: Record<LeftOut, boolean> = {
    outdoor:
      outdoorSpace !== undefined ||
      !!home.more.listing?.balcony ||
      !!home.more.listing?.gardenPatio,
    appliances: appliances !== undefined,
    parking: home.parking !== null,
    bathrooms: home.bathrooms !== null,
    furnishing: home.furnished !== null,
    // The floor, or that there is a lift: either answers "Ground floor or a lift".
    floor: floor !== undefined || lift === true,
    broadband: broadband !== undefined,
  };
  return leftOutFacts.filter((fact) => !stated[fact]);
}
