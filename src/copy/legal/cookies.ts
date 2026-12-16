import { CODE_LASTS_MINUTES } from '@/domain/auth/codes';
import { CONFIRMATION_LASTS_MINUTES, LINK_CODE_LASTS_MINUTES } from '@/domain/auth/confirm';
import { LAST_METHOD_DAYS } from '@/domain/auth/methods';
import { HAS_PASSKEY_DAYS, NOT_NOW_DAYS, OFFER_COOKIE } from '@/domain/auth/passkey-offer';
import { OFFER_AFTER_SIGN_IN_MINUTES } from '@/domain/auth/passkeys';
import { SESSION_LASTS_DAYS } from '@/domain/auth/session';
import { type LegalDocument, link, list, p } from './types';

/**
 * UX-LG-6: what Gaff keeps on a person's device. A FIRST DRAFT for the solicitor.
 *
 * Every cookie Gaff sets is needed for something the person asked for (signing in, opening a
 * private link), so the ePrivacy Regulations 2011 (S.I. 336 of 2011, regulation 5(5)) ask for no
 * consent, and Gaff has no cookie banner. They still ask that people are told, clearly, what is
 * kept and why. The page says that in general terms (Q73, 16 December 2026), without a table.
 *
 * `gaffCookies` is Gaff's own record of every cookie the code sets, by the names in
 * `src/server/auth/cookies.ts` and the files beside the private links. tests/compliance/
 * legal-pages.test.ts fails if one is added to the code and not here, and each must be one of the
 * needs the page names. A cookie that isn't strictly needed can't be added to this record alone:
 * it needs consent first, and a way to give it, and then a page that lists it.
 */
export type CookieNeed = 'sign-in' | 'security' | 'private-link';

export interface CookieRow {
  /** The cookie's name, or the start of it where the rest is different for each link. */
  name: string;
  need: CookieNeed;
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
    need: 'sign-in',
    does: 'Keeps you signed in',
    lasts: `${days(SESSION_LASTS_DAYS)} after you last used Gaff on this device`,
  },
  {
    name: 'better-auth.state',
    need: 'security',
    does: 'Ties a sign-in with Google or Apple to the browser that started it',
    lasts: minutes(5),
  },
  {
    name: 'better-auth-passkey',
    need: 'sign-in',
    does: 'Holds a one-time key while you sign in with a passkey or add one',
    lasts: minutes(5),
  },
  {
    name: 'gaff_code_sign_in',
    need: 'security',
    does: 'Ties a sign-in code to the browser that asked for it',
    lasts: minutes(codeCookieMinutes),
  },
  {
    name: 'gaff_code_confirm',
    need: 'security',
    does: 'The same, for a code that confirms it’s you before a sensitive change',
    lasts: minutes(codeCookieMinutes),
  },
  {
    name: 'gaff_confirmed',
    need: 'security',
    does: 'Says this browser has just confirmed it’s you, for one change',
    lasts: minutes(CONFIRMATION_LASTS_MINUTES),
  },
  {
    name: 'gaff_last_method',
    need: 'sign-in',
    does: 'Remembers which way you signed in last, to mark it on the sign-in screen',
    lasts: days(LAST_METHOD_DAYS),
  },
  {
    name: 'gaff_passkey',
    need: 'sign-in',
    does: 'Remembers your answer to the offer of a passkey, so you aren’t asked again',
    lasts: `${days(NOT_NOW_DAYS)} after “Not now”, ${days(HAS_PASSKEY_DAYS)} for a device with a passkey`,
  },
  {
    name: 'gaff_passkey_device',
    need: 'sign-in',
    does: 'Says whether this device can keep a passkey',
    lasts: '1 day',
  },
  {
    name: OFFER_COOKIE,
    need: 'sign-in',
    does: 'Says the offer of a passkey is waiting to be shown after you sign in',
    lasts: `${minutes(OFFER_AFTER_SIGN_IN_MINUTES)}, or until you answer`,
  },
  {
    name: 'gaff_code_link_…',
    need: 'private-link',
    does: 'Ties the code for a private link to the browser that asked for it',
    lasts: minutes(codeCookieMinutes),
  },
  {
    name: 'gaff_link_pass_…',
    need: 'private-link',
    does: 'Says the code was entered in this browser, so the pages that show checks or bank details open',
    lasts: minutes(LINK_CODE_LASTS_MINUTES),
  },
  {
    name: 'gaff_keep_…',
    need: 'sign-in',
    does: 'Remembers that you pressed “Keep” on your details or your ID check, while you sign in',
    lasts: minutes(30),
  },
  {
    name: 'gaff_check_return',
    need: 'private-link',
    does: 'Brings you back to your own page after a photo ID check',
    lasts: minutes(60),
  },
  {
    name: 'gaff_mobile_code_…',
    need: 'security',
    does: 'On Gaff’s test copy only, where no texts are sent: shows the code a text would have carried',
    lasts: minutes(10),
  },
];

/** What Gaff keeps in the browser's own storage, for the same record. */
export const browserStorage = [
  { key: 'gaff-recent-places', does: 'The places searched in this tab, offered again' },
  {
    key: 'gaff-opened-search',
    does: 'The saved search opened in this tab, so a change to it can update it',
  },
  {
    key: 'gaff-save-after-sign-in',
    does: 'The search being saved when sign-in was asked for, so the sheet opens after it',
  },
] as const;

/** How the page names each need. */
export const cookieNeeds: Record<CookieNeed, string> = {
  'sign-in': 'to sign you in and keep you signed in',
  security: 'to keep your account secure',
  'private-link': 'to keep a private link private',
};

export const cookiesDocument: LegalDocument = {
  path: '/cookies',
  title: 'Cookies',
  linkLabel: 'Cookies',
  description: 'The cookies Gaff uses: only the ones it needs to work.',
  updated: '2026-12-16',
  intro: ['A cookie is a small file a website keeps in your browser.'],
  summary: {
    title: 'The short version',
    points: [
      'Gaff uses only the cookies it needs to work.',
      'There are no advertising cookies and no analytics cookies, so there’s no cookie banner to answer.',
      'Searching and looking at homes keeps no cookie on your device.',
    ],
  },
  sections: [
    {
      id: 'gaffs-cookies',
      title: 'The cookies we use',
      blocks: [
        p('Gaff uses cookies only:'),
        list(...Object.values(cookieNeeds).map((need) => `${need};`)),
        p(
          'Because each is needed for something you asked Gaff to do, the law doesn’t ask for your consent to them. None is used to follow you or to show you adverts. Gaff also keeps a few things in your browser’s own storage for the same reasons, such as the places you searched recently, which go when you close the tab.',
        ),
      ],
    },
    {
      id: 'other-companies',
      title: 'Other companies',
      blocks: [
        p(
          'If you sign in with Google or Apple, use the map, or do a photo ID check, that company may use its own cookies under its own policy.',
        ),
      ],
    },
    {
      id: 'control',
      title: 'Turning cookies off',
      blocks: [
        p(
          'Your browser’s settings let you delete or block cookies. If you block Gaff’s, you can still search and look at homes, but you can’t sign in or open a private link fully.',
        ),
      ],
    },
    {
      id: 'changes',
      title: 'Changes to this page',
      blocks: [
        p(
          'If Gaff ever wants to use a cookie it doesn’t strictly need, such as one that counts visits, we’ll ask you first, and you’ll be able to say no.',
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
