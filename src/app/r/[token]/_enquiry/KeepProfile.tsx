'use client';

import { enquiryPageCopy } from '@/copy/enquiry-page';
import { ProviderLogo } from '@/app/(auth)/sign-in/ProviderLogo';
import { ButtonLink } from '@/ui/Button';
import { FieldError } from '@/ui/Field';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import { keepWithAction } from '../enquiry-actions';
import styles from './enquiry.module.css';

const copy = enquiryPageCopy.profile;

/** "Skip the questions next time?": a profile in one tap, offered once. */
export function KeepProfile({
  token,
  google,
  apple,
}: {
  token: string;
  google: boolean;
  apple: boolean;
}) {
  const [state, action] = useSend(keepWithAction.bind(null, token), enquiryPageCopy.changeFailed);
  const providers = [google ? ('google' as const) : null, apple ? ('apple' as const) : null];
  return (
    <form action={action} className={styles.keep} aria-labelledby="keep-title">
      <h2 id="keep-title" className="type-title">
        {copy.title}
      </h2>
      {providers.map((provider) =>
        provider ? (
          <SubmitButton
            key={provider}
            variant="secondary"
            fullWidth
            name="provider"
            value={provider}
          >
            <ProviderLogo provider={provider} />
            {copy.continueWith[provider]}
          </SubmitButton>
        ) : null,
      )}
      <SubmitButton variant="secondary" fullWidth name="provider" value="email">
        {copy.email}
      </SubmitButton>
      {state.errors?.form ? <FieldError id="keep-error">{state.errors.form}</FieldError> : null}
      <ButtonLink href={`/r/${token}`} variant="quiet" fullWidth>
        {copy.notNow}
      </ButtonLink>
    </form>
  );
}
