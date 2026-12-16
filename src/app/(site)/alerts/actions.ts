'use server';

import { redirect } from 'next/navigation';
import { stopAlerts } from '@/server/saved/searches';

/**
 * UX-SR-43: "Unsubscribe", the button on the page an alert's link opens. Opening the link reads
 * and changes nothing; this does the thing, with no sign-in: the token in the link is what shows
 * the email reached them. A link already used says the same.
 */
export async function stopAlertsAction(token: string): Promise<void> {
  await stopAlerts(token);
  redirect('/alerts/stopped');
}
