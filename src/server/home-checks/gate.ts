import { normaliseEmail } from '@/domain/enquiries/parse';
import { signedIn } from '@/server/auth/member';
import { linkIsOpen } from '@/server/renter/gate';
import { emailBehind } from './renter';

/**
 * A link is enough to see where you stand. A code from the inbox behind it comes before anything
 * private is shown or sent, unless they're signed in with that address.
 */
export async function checksOpen(token: string): Promise<boolean> {
  const email = await emailBehind(token);
  return email !== null && (await linkIsOpen(token, email));
}

/** The signed-in person whose page this is: their own email is the one behind the link. */
export async function checksPerson(token: string): Promise<string | null> {
  const person = await signedIn();
  const email = person ? await emailBehind(token) : null;
  return person && email && normaliseEmail(person.user.email) === normaliseEmail(email)
    ? person.user.id
    : null;
}
