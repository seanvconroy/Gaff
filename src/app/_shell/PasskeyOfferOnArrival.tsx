'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { OFFER_COOKIE, OFFER_WAITING, offerMayOpenOn } from '@/domain/auth/passkey-offer';
import { reloading } from '@/ui/MapBoundary';

/** The sheet, and the passkey code it needs, are fetched only when the offer is waiting. */
const PasskeyOffer = dynamic(() => import('./PasskeyOffer').then((m) => m.PasskeyOffer), {
  ssr: false,
});

/** Whether sign-in left word on this device that the offer is due. Read afresh at each draw. */
function offerIsWaiting(): boolean {
  return document.cookie.split('; ').includes(`${OFFER_COOKIE}=${OFFER_WAITING}`);
}
const never = () => () => {};
const notOnTheServer = () => false;

/**
 * UX-SI-4 (Q66): the passkey offer has no screen of its own. After a sign-in that's due one,
 * the person goes straight on to where they were headed, and this opens the sheet over that
 * page. In the root layout, so it is there whichever page that is.
 *
 * It waits while a sign-in screen is still up, and while the page is about to be loaded again
 * (src/ui/MapBoundary). The device stops saying the offer is waiting once it's answered, so a
 * page loaded again before then still shows it.
 */
export function PasskeyOfferOnArrival() {
  const pathname = usePathname();
  // A cookie has nothing to listen to: it is read whenever the page is drawn, as it is when
  // the person arrives and when their answer comes back.
  const waiting = useSyncExternalStore(never, offerIsWaiting, notOnTheServer);
  // Answered here, while the device is still being told so.
  const [answered, setAnswered] = useState(false);
  // Once it has been wanted, the sheet stays loaded, so it can close as a sheet closes.
  const [wanted, setWanted] = useState(false);

  const open = waiting && !answered && offerMayOpenOn(pathname) && !reloading();
  if (open && !wanted) setWanted(true);
  // The device has been told: a later sign-in on this page may offer again.
  if (answered && !waiting) setAnswered(false);

  return wanted ? <PasskeyOffer open={open} onClose={() => setAnswered(true)} /> : null;
}
