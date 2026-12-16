import { CODE_LASTS_MINUTES } from '@/domain/auth/codes';
import { CONFIRMATION_LASTS_MINUTES, LINK_CODE_LASTS_MINUTES } from '@/domain/auth/confirm';
import { LAST_METHOD_DAYS } from '@/domain/auth/methods';
import { HAS_PASSKEY_DAYS, NOT_NOW_DAYS, OFFER_COOKIE } from '@/domain/auth/passkey-offer';
import { OFFER_AFTER_SIGN_IN_MINUTES } from '@/domain/auth/passkeys';
import { SESSION_LASTS_DAYS } from '@/domain/auth/session';
import { heading, type LegalDocument, link, list, p, table } from './types';

/**
 * UX-LG-6: what Gaff keeps on a person's device. A FIRST DRAFT for the solicitor.
 *
 * Every cookie Gaff sets is needed for something the person asked for (signing in, opening a
 * private link), so the ePrivacy Regulations 2011 (S.I. 336 of 2011, regulation 5(5)) ask for no
 * consent, and Gaff has no cookie banner. They still ask that people are told, clearly, what is
 * kept: this page is that, and it is linked from the privacy notice, Help and the foot of every
 * home's page.
 *
 * The list is every cookie the code sets, by the names in `src/server/auth/cookies.ts` and the
 * files beside the private links (`src/server/access/link-codes.ts`, `src/server/renter`), and
 * tests/compliance/legal-pages.test.ts fails if one is added there and not here. A cookie that
 * isn't strictly needed can't be added to this page alone: it needs consent first, and a way to
 * give it.
 */
export interface CookieRow {
  /** The cookie's name, or the start of it where the rest is different for each link. */
  name: string;
  does: string;
  lasts: string;
}

/** The session cookie is the sign-in library's own (Better Auth), as are the two after it. */
export const SESSION_COOKIE = 'better-auth.session_token';

const minutes = (n: number) => `${n} minutes`;
const days = (n: number) => `${n} days`;
/** A code's cookie outlasts the code a little, so an expired code is met with a plain answer. */
const codeCookieMinutes = CODE_LASTS_MINUTES + 5;

export const gaffCookies: readonly CookieRow[] = [
  {
    name: SESSION_COOKIE,
    does: 'Keeps you signed in',
    lasts: `${days(SESSION_LASTS_DAYS)} after you last used Gaff on this device`,
  },
  {
    name: 'better-auth.state',
    does: 'Ties a sign-in with Google or Apple to the browser that started it',
    lasts: minutes(5),
  },
  {
    name: 'better-auth-passkey',
    does: 'Holds a one-time key while you sign in with a passkey or add one',
    lasts: minutes(5),
  },
  {
    name: 'gaff_code_sign_in',
    does: 'Ties a sign-in code to the browser that asked for it, so nobody else can use it',
    lasts: minutes(codeCookieMinutes),
  },
  {
    name: 'gaff_code_confirm',
    does: 'The same, for a code that confirms it’s you before a sensitive change',
    lasts: minutes(codeCookieMinutes),
  },
  {
    name: 'gaff_confirmed',
    does: 'Says this browser has just confirmed it’s you, for one change',
    lasts: minutes(CONFIRMATION_LASTS_MINUTES),
  },
  {
    name: 'gaff_last_method',
    does: 'Remembers which way you signed in last, to mark it on the sign-in screen',
    lasts: days(LAST_METHOD_DAYS),
  },
  {
    name: 'gaff_passkey',
    does: 'Remembers that you said “Not now” to a passkey, or that this device has one, so you aren’t asked again',
    lasts: `${days(NOT_NOW_DAYS)} after “Not now”, ${days(HAS_PASSKEY_DAYS)} for a device with a passkey`,
  },
  {
    name: 'gaff_passkey_device',
    does: 'Says whether this device can keep a passkey',
    lasts: '1 day',
  },
  {
    name: OFFER_COOKIE,
    does: 'Says the offer of a passkey is waiting to be shown after you sign in',
    lasts: `${minutes(OFFER_AFTER_SIGN_IN_MINUTES)}, or until you answer`,
  },
  {
    name: 'gaff_code_link_…',
    does: 'Ties the code for a private link to the browser that asked for it',
    lasts: minutes(codeCookieMinutes),
  },
  {
    name: 'gaff_link_pass_…',
    does: 'Says the code was entered in this browser, so the pages that show your checks or bank details open',
    lasts: minutes(LINK_CODE_LASTS_MINUTES),
  },
  {
    name: 'gaff_keep_…',
    does: 'Remembers that you pressed “Keep” on your details or your ID check, while you sign in',
    lasts: minutes(30),
  },
  {
    name: 'gaff_check_return',
    does: 'Brings you back to your own page after a photo ID check',
    lasts: minutes(60),
  },
  {
    name: 'gaff_mobile_code_…',
    does: 'On Gaff’s test copy only, where no texts are sent: shows the code a text would have carried',
    lasts: minutes(10),
  },
];

export const cookiesDocument: LegalDocument = {
  path: '/cookies',
  title: 'Cookies',
  linkLabel: 'Cookies',
  description:
    'The cookies Gaff keeps on your device. Only the ones it needs to sign you in and keep private links private.',
  updated: '2026-12-16',
  intro: [
    'A cookie is a small file a website keeps in your browser. This page lists every one Gaff uses.',
  ],
  summary: {
    title: 'The short version',
    points: [
      'Gaff uses only the cookies it needs to sign you in and to keep private links private.',
      'There are no advertising cookies and no analytics cookies, so there’s no cookie banner to answer.',
      'Searching and looking at homes keeps no cookie on your device.',
    ],
  },
  sections: [
    {
      id: 'gaffs-cookies',
      title: 'Gaff’s own cookies',
      blocks: [
        p(
          'Each of these is needed for something you asked Gaff to do, so the law doesn’t ask for your consent to them. None holds your name or anything about you: each holds a random key, the name of a sign-in method, or a yes or no. None is used to follow you or to show you adverts.',
        ),
        table(
          'Gaff’s own cookies',
          ['Cookie', 'What it’s for', 'How long it lasts'],
          gaffCookies.map((cookie) => [cookie.name, cookie.does, cookie.lasts]),
        ),
        p(
          'On gaff.ie the names that start “better-auth” have “__Secure-” in front. A name ending in “…” is finished with a short code that is different for each private link.',
        ),
      ],
    },
    {
      id: 'other-storage',
      title: 'Other things kept in your browser',
      blocks: [
        p(
          'The places you searched for are remembered in your browser tab (“gaff-recent-places”, in session storage), so Search can offer them again. They aren’t sent to Gaff, and your browser clears them when you close the tab.',
        ),
        p(
          'When you open one of your saved searches, your browser tab remembers which one (“gaff-opened-search”, in session storage), so that if you change it, “Save search” can offer to update it. Your browser clears it when you close the tab.',
        ),
        p(
          'If you press “Save search” before signing in, your browser tab remembers which search it was (“gaff-save-after-sign-in”, in session storage), so the sheet opens when you’re back. Your browser clears it when you close the tab.',
        ),
      ],
    },
    {
      id: 'other-companies',
      title: 'Other companies',
      blocks: [
        heading('Google, on the sign-in screen'),
        p(
          'Where signing in with Google is on, the sign-in screen runs Google’s own sign-in code, so your browser can offer “Continue as …”. If you close that prompt, Google’s code may keep one cookie on this site, “g_state”, so it doesn’t keep asking. It holds only that you closed the prompt, and when.',
        ),
        heading('Google, on the map'),
        p(
          'Pages that show a map load Google Maps. Google receives your network address and your browser’s details, as any site you visit does. Gaff sets no cookie for the map.',
        ),
        heading('Google, Apple and Stripe, on their own sites'),
        p(
          'If you sign in with Google or Apple, or do a photo ID check with Stripe, you visit their pages for a moment. They use their own cookies there, under their own policies.',
        ),
      ],
    },
    {
      id: 'control',
      title: 'Turning cookies off',
      blocks: [
        p(
          'Your browser’s settings let you delete cookies or block them. If you block Gaff’s, you can still search and look at homes, but you can’t sign in, and a private link can’t show your checks or payment details.',
        ),
        p('Signing out deletes the cookie that keeps you signed in.'),
      ],
    },
    {
      id: 'changes',
      title: 'Changes to this page',
      blocks: [
        p(
          'If Gaff ever wants to use a cookie it doesn’t strictly need, such as one that counts visits, we’ll ask you first, and you’ll be able to say no. The date at the top of this page says when it last changed.',
        ),
        list([
          'What we do with your details more widely is in the ',
          link('privacy notice', '/privacy'),
          '.',
        ]),
      ],
    },
  ],
};
