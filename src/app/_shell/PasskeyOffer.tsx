'use client';

import { useState } from 'react';
import { passkeyCopy } from '@/copy/sign-in';
import { deviceKind } from '@/domain/auth/passkey-offer';
import { Button } from '@/ui/Button';
import { FieldError } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { authClient } from '../(auth)/auth-client';
import { rememberPasskeyAnswer } from './passkey-offer-actions';

/**
 * UX-SI-4: one sheet, "Sign in faster next time", in the device's own words, over the page the
 * person was going to (Q65). "Turn it on" hands over to the device's own prompt. "Not now", or
 * closing the sheet, is remembered for 30 days. Either way the sheet closes and the person is
 * where they were headed: there is nowhere to go on to.
 *
 * Loaded only when the offer is waiting (./PasskeyOfferOnArrival), so no other page carries it.
 */
export function PasskeyOffer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [working, setWorking] = useState<'on' | 'later' | null>(null);
  const [failed, setFailed] = useState(false);

  const answered = async (answer: 'later' | 'added') => {
    onClose();
    await rememberPasskeyAnswer(answer);
    setWorking(null);
  };

  const notNow = () => {
    if (working) return;
    setWorking('later');
    void answered('later');
  };

  const turnOn = async () => {
    setWorking('on');
    setFailed(false);
    const result = await authClient.passkey.addPasskey();
    // The device already holds a passkey for this account: nothing to add, and nothing wrong.
    const problem = result?.error as { code?: string } | null | undefined;
    const already = problem?.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED';
    if (result?.error && !already) {
      setWorking(null);
      setFailed(true);
      return;
    }
    await answered('added');
  };

  return (
    <Sheet
      open={open}
      onClose={notNow}
      title={passkeyCopy.title}
      description={passkeyCopy.description(deviceKind(navigator.userAgent))}
      footer={
        <>
          <Button variant="primary" disabled={working !== null} onClick={() => void turnOn()}>
            {working === 'on' ? passkeyCopy.turningOn : passkeyCopy.turnOn}
          </Button>
          <Button variant="quiet" disabled={working !== null} onClick={notNow}>
            {passkeyCopy.notNow}
          </Button>
        </>
      }
    >
      {failed ? <FieldError id="passkey-error">{passkeyCopy.failed}</FieldError> : null}
    </Sheet>
  );
}
