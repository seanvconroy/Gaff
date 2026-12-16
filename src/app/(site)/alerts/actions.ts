'use server';

import { redirect } from 'next/navigation';
import { filtersToParams } from '@/domain/search/filters';
import { confirmSearch, setFrequencyByToken, stopAlerts } from '@/server/saved/searches';

/**
 * UX-SR-29: what the buttons on a saved search's link pages do. Opening a link reads and changes
 * nothing; pressing its page's one button does the thing, with no sign-in: the token in the link
 * is what shows the email reached them.
 */

/** "Confirm my search": the address is theirs, and the search is kept from now. */
export async function confirmSearchAction(token: string): Promise<void> {
  const result = await confirmSearch(token);
  if (result.state !== 'confirmed') redirect('/alerts/expired');
  // UX-SR-12: the page's address holds the filters' values and nothing personal.
  const query = new URLSearchParams(filtersToParams(result.filters)).toString();
  redirect(`/alerts/confirmed${query ? `?${query}` : ''}`);
}

/** "Stop these emails". A link already used says the same: the emails have stopped. */
export async function stopAlertsAction(token: string): Promise<void> {
  const result = await stopAlerts(token);
  redirect(`/alerts/stopped?held=${result.state === 'stopped' ? result.held : 'email'}`);
}

/** "Save", on how often. */
export async function setOftenAction(token: string, formData: FormData): Promise<void> {
  const result = await setFrequencyByToken(token, formData.get('frequency'));
  if (result.state !== 'changed') redirect('/alerts/expired');
  redirect(`/alerts/frequency?to=${result.to}`);
}
