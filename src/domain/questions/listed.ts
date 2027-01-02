import type { MoreFacts } from '@/domain/lettings/more-facts';
import { topics, type TopicKey } from './topics';

/** What a listing says that a renter asks about in so many words. */
export interface ListedFacts {
  parking: string | null;
  more: MoreFacts;
}

/**
 * "Yes, there is." from what the lister said about the home. Null where they didn't say: a box
 * nobody ticked isn't a no, so a person answers it, once.
 */
export function answerFromListing(topic: TopicKey, { parking, more }: ListedFacts): string | null {
  const { listing, outdoorSpace, lift } = more;
  const { yes, no } = topics[topic];
  const isYes = (said: boolean | undefined) => (said ? yes : null);
  switch (topic) {
    case 'parking':
      if (parking === 'street') return 'There’s on-street parking.';
      return parking === 'space' ? yes : parking === 'none' ? no : null;
    case 'lift':
      return lift === false && !listing ? no : isYes(lift);
    case 'balcony':
      return outdoorSpace === 'none' ? no : isYes(listing?.balcony || outdoorSpace === 'balcony');
    case 'garden':
      if (outdoorSpace === 'shared_garden') return 'There’s a shared garden.';
      return outdoorSpace === 'none' ? no : isYes(outdoorSpace === 'garden');
    case 'washing_machine':
    case 'dishwasher':
      return isYes(more.appliances?.includes(topic));
    case 'bikes':
      return isYes(listing?.bikeStorage);
    case 'broadband':
      return isYes(more.broadband !== undefined);
    case 'storage':
      return null;
  }
}
