import { env } from '@/lib/env';
import type { AddressSearch } from '@/ports/address-search';
import { sampleAddressSearch } from './sample';
import { streetSuggestions } from './streets';

export const noAddressSearch: AddressSearch = {
  name: 'off',
  suggest: async () => [],
};

export function addressSearch(): AddressSearch {
  const name = env().ADDRESS_SEARCH;
  if (name === 'off') return noAddressSearch;
  return {
    name,
    async suggest(query) {
      // Only local/test environments can use the fictional postal records.
      if (name === 'sample') {
        const sample = await sampleAddressSearch.suggest(query);
        if (sample.length) return sample;
      }
      return streetSuggestions(query);
    },
  };
}
