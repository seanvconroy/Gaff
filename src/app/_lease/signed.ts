import { UserFacingError } from '@/server/errors';
import type { Signing } from '@/server/leases/sign';
import type { Signed } from './SignLease';

/** A press to sign, as the button hears of it. */
export async function signedOr(press: () => Promise<Signing>): Promise<Signed> {
  try {
    const signing = await press();
    return signing.at === 'form' ? { form: signing.form } : { signed: true };
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return { problem: error.message };
  }
}
