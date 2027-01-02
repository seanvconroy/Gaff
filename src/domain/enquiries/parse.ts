/**
 * R6: reads an enquiry email from Daft, MyHome or an agency's own website: who it's from, how to reach them, what they
 * asked, what they already told the portal, and which advert it's about. Daft's layout here is
 * that of a real enquiry an agency received in October 2026; MyHome's is still modelled.
 *
 * The text is untrusted: it is only read for labelled fields, never followed.
 */

import { bareAddress } from '@/domain/mailboxes/mailboxes';

export type Portal = 'daft' | 'myhome' | 'website';

export interface ParsedEnquiry {
  portal: Portal;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  advertId: string | null;
  /** The advert's own address on the portal, without the tracking added to it. */
  advertUrl: string | null;
  addressHint: string | null;
  /** The rent the portal prints beside the address, in cents a month. */
  rentCents: number | null;
  /** What the renter told the portal, so nobody asks them again. */
  adults: number | null;
  hasPets: boolean | null;
  /** "2027-03-01". Daft gives it only where the renter did. */
  moveInDate: string | null;
}

export type ParseResult =
  | {
      ok: true;
      enquiry: ParsedEnquiry;
      /** The email isn't the portal's own: someone passed it on, quoting it. Anyone could. */
      quoted?: true;
    }
  | { ok: false; reason: 'not_from_a_portal' | 'no_contact_email' };

/**
 * Anyone can send these emails, so every pattern here takes time in step with the email's length
 * and no more: none may run on over line ends, or try again from each letter of a long run.
 */
const EMAIL = /[A-Z0-9._%+-]{1,64}@[A-Z0-9.-]{1,190}\.[A-Z]{2,24}/i;

function addressOf(header: string): string | null {
  return EMAIL.exec(header)?.[0]?.toLowerCase() ?? null;
}

function detectPortal(from: string, text: string, websiteSender: string | null): Portal | null {
  const sender = bareAddress(from) ?? '';
  // The address an agency said its own website sends from.
  if (websiteSender && sender === websiteSender) return 'website';
  if (/(^|\.|@)daft\.ie$/.test(sender)) return 'daft';
  if (/(^|\.|@)myhome\.ie$/.test(sender)) return 'myhome';
  // A manually forwarded email keeps the portal's address in the quoted header.
  if (/^from:.*@(\w+\.)?daft\.ie/im.test(text)) return 'daft';
  if (/^from:.*@(\w+\.)?myhome\.ie/im.test(text)) return 'myhome';
  return null;
}

/**
 * An email made into plain text writes a link as "words<address>" and a picture as "[words]".
 * The words are what was shown, so they are what is read.
 */
function shownText(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/<(?:https?|mailto|tel):[^<>\s]*>/gi, '');
}

const MESSAGE_LABELS = ['message', 'enquiry', 'your message', 'comments', 'question'];
const MESSAGE_HEADING = new RegExp(`^\\s*(?:${MESSAGE_LABELS.join('|')})\\s*(?::|$)`, 'i');
const LONGEST_FIELD = 300;
/** Lines that end the renter's message: portal footers and other labelled fields. */
const MESSAGE_END =
  /^\s*(?:(?:view (?:listing|ad|property)|ad|advert|listing|property|name|full name|e-?mail(?: address)?|phone|telephone|mobile|reply to|this (?:email|message) was sent|you(?:'re| are) receiving|view all enquiries)\b|--+\s*$|_{3,})/i;

/** Where the renter's own words are, from the heading to whatever ends them. */
function messageLines(lines: readonly string[]): { start: number; end: number } | null {
  // "Message: Hi" on one line, or "Message" as a heading with the words under it (Daft).
  const start = lines.findIndex((line) => MESSAGE_HEADING.test(line));
  if (start === -1) return null;
  const isSigned = signedByPortal(lines);
  const length = lines
    .slice(start + 1)
    .findIndex(
      (line) => MESSAGE_END.test(line) || (isSigned && /^\s*kind regards,?\s*$/i.test(line)),
    );
  return { start, end: length === -1 ? lines.length : start + 1 + length };
}

const isField = (line: string) => /^[ \t]*[a-z][a-z -]{1,30}:/i.test(line);

/**
 * What the portal wrote beside one of these labels, on its line or the next. Never from inside
 * the renter's message: they could write "Address:" themselves. What comes before the message is
 * read first, as a line of theirs can look like the end of it.
 */
function labelled(text: string, labels: string[]): string | null {
  const lines = text.split('\n');
  const message = messageLines(lines);
  const parts = message ? [lines.slice(0, message.start), lines.slice(message.end)] : [lines];
  for (const part of parts) {
    for (const label of labels) {
      const field = new RegExp(`^[ \\t]*${label}[ \\t]*:[ \\t]*(.*)$`, 'i');
      for (const [i, line] of part.entries()) {
        const found = field.exec(line);
        if (!found) continue;
        const next = part.slice(i + 1, i + 4).find((each) => each.trim());
        const value = found[1]!.trim() || (next && !isField(next) ? next.trim() : '');
        if (value) return value.slice(0, LONGEST_FIELD);
      }
    }
  }
  return null;
}

function messageBody(text: string): string {
  const lines = text.split('\n');
  const message = messageLines(lines);
  if (!message) return '';
  const first = lines[message.start]!.replace(MESSAGE_HEADING, '').trim();
  return [first, ...lines.slice(message.start + 1, message.end)].join('\n').trim();
}

/** Daft signs its own emails "Kind regards, Daft.ie": that isn't the renter's. */
function signedByPortal(lines: readonly string[]): boolean {
  return lines.some((line) => /^\s*(daft|myhome)\.ie\s*$/i.test(line));
}

/** The advert's link, without what a mailing tool adds to it: "https://www.daft.ie/…/123456". */
function advertUrlFrom(text: string, portal: Portal): string | null {
  if (portal === 'website') return null;
  const domain = portal === 'daft' ? 'daft\\.ie' : 'myhome\\.ie';
  const links = text.match(new RegExp(`https?://(?:www\\.)?${domain}/[^\\s<>"')\\]]+`, 'gi')) ?? [];
  const advert = links.find((link) => advertIdFromUrl(link));
  return advert ? advert.replace(/[?#].*$/, '') : null;
}

/** "From €3,400 per month" → 340000. Weekly rents are left for a person. */
function rentFrom(text: string): { cents: number; line: number } | null {
  const lines = text.split('\n');
  for (const [line, words] of lines.entries()) {
    if (MESSAGE_HEADING.test(words)) break;
    const rent =
      /^\s*(?:(?:from|rent|price)\s*:?\s*)?€\s?(\d{1,3}(?:,\d{3})+|\d{3,5})(?:\.(\d{2}))?\s*(?:\/\s*month|(?:per|a) month|p\.?c?\.?m\.?|monthly)\b/i.exec(
        words,
      );
    if (!rent) continue;
    const cents = Number(rent[1]!.replace(/,/g, '')) * 100 + Number(rent[2] ?? 0);
    if (cents > 0) return { cents, line };
  }
  return null;
}

/** Daft prints the address on a line of its own, just above the rent. */
function addressAboveRent(text: string, rentLine: number): string | null {
  const above = text
    .split('\n')
    .slice(0, rentLine)
    .map((line) => line.trim())
    .filter((line) => line && !/^\[.*\]$/.test(line));
  const address = above.at(-1);
  return address && address.includes(',') && address.length <= 200 && !/[:?!]/.test(address)
    ? address
    : null;
}

/** "Hadleigh Court, Hadleigh Court, Dublin 4, Dublin 4": a portal says some parts twice. */
export function tidyAddress(address: string): string {
  const parts = address
    .split(',')
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return parts
    .filter(
      (part, i) => parts.findIndex((other) => other.toLowerCase() === part.toLowerCase()) === i,
    )
    .join(', ');
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "1 March 2027", "01/03/2027" or "2027-03-01", the day first as it's written in Ireland. */
export function dateFrom(words: string | null): string | null {
  if (!words) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(words);
  const slashes = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(words);
  const named =
    /^(?:[a-z]+,?\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/i.exec(
      words,
    );
  const [year, month, day] = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : slashes
      ? [Number(slashes[3]), Number(slashes[2]), Number(slashes[1])]
      : named
        ? [Number(named[3]), MONTHS.indexOf(named[2]!.toLowerCase()) + 1, Number(named[1])]
        : [0, 0, 0];
  const date = new Date(Date.UTC(year, month - 1, day));
  return year > 0 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date.toISOString().slice(0, 10)
    : null;
}

/** The numeric advert ID at the end of a Daft or MyHome link. */
export function advertIdFromUrl(url: string): string | null {
  return /\/(\d{4,})(?:[/?#]|$)/.exec(url)?.[1] ?? null;
}

export function parseEnquiry(input: {
  from: string;
  replyTo?: string | null;
  subject: string;
  text: string;
  /** The address the agency's own website sends its enquiries from, if they've said. */
  websiteSender?: string | null;
}): ParseResult {
  const text = shownText(input.text);
  const portal = detectPortal(input.from, text, input.websiteSender ?? null);
  if (!portal) return { ok: false, reason: 'not_from_a_portal' };

  const email =
    labelled(text, ['e-?mail address', 'e-?mail'])?.match(EMAIL)?.[0]?.toLowerCase() ??
    (input.replyTo ? addressOf(input.replyTo) : null);
  if (!email || email === input.websiteSender || /@(\w+\.)?(daft|myhome)\.ie$/.test(email)) {
    return { ok: false, reason: 'no_contact_email' };
  }

  const replyToName = input.replyTo
    ?.replace(/<[^>]*>/, '')
    .replace(/["']/g, '')
    .trim();
  const name =
    labelled(text, ['full name', 'contact name', 'name']) ??
    ([labelled(text, ['first name']), labelled(text, ['last name', 'surname'])]
      .filter(Boolean)
      .join(' ') ||
      null) ??
    (replyToName && !EMAIL.test(replyToName) ? replyToName : null) ??
    email.split('@')[0]!;

  const subjectAddress =
    /\|\s*for (?:rent|share)\s*\|\s*(.+)$/i.exec(input.subject)?.[1] ??
    /(?:enquiry|inquiry)\s*(?:about|for|[:–-])\s*(.+)$/i.exec(input.subject)?.[1];
  const rent = rentFrom(text);
  const address =
    labelled(text, ['property', 'address']) ??
    (rent ? addressAboveRent(text, rent.line) : null) ??
    subjectAddress?.trim();
  const advertUrl = advertUrlFrom(input.text, portal);
  const adults = /^\d{1,2}$/.exec(labelled(text, ['number of adults', 'adults']) ?? '')?.[0];
  const pets = /^(yes|no)\b/i.exec(labelled(text, ['has pets', 'pets']) ?? '')?.[1];
  return {
    ok: true,
    ...(detectPortal(input.from, '', input.websiteSender ?? null) ? {} : { quoted: true as const }),
    enquiry: {
      portal,
      name: name.replace(/\s+/g, ' ').slice(0, 120),
      email,
      phone: labelled(text, ['phone number', 'phone', 'telephone', 'mobile', 'tel']),
      message: messageBody(text).slice(0, 5000),
      advertId: advertUrl ? advertIdFromUrl(advertUrl) : null,
      advertUrl,
      addressHint: address ? tidyAddress(address) : null,
      rentCents: rent?.cents ?? null,
      adults: adults && Number(adults) > 0 ? Number(adults) : null,
      hasPets: pets ? pets.toLowerCase() === 'yes' : null,
      moveInDate: dateFrom(
        labelled(text, [
          '(?:preferred |desired )?mov(?:e|ing)[ -]?in(?: date)?',
          '(?:preferred )?moving date',
        ]),
      ),
    },
  };
}

/**
 * Whether an email Gaff couldn't read was still someone enquiring. A portal also sends receipts,
 * tips and "Your ad is live", which nobody needs to be told about.
 */
export function looksLikeEnquiry(email: { subject: string; text: string }): boolean {
  const text = shownText(email.text);
  return (
    /\b(?:enquir|inquir)/i.test(email.subject) ||
    labelled(text, ['e-?mail address', 'e-?mail', 'phone number', 'phone']) !== null ||
    messageBody(text) !== ''
  );
}

/** Irish and international numbers in one form (E.164), for matching and SMS. */
export function normalisePhone(raw: string | null): string | null {
  if (!raw) return null;
  let digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('00')) digits = `+${digits.slice(2)}`;
  if (digits.startsWith('+')) return /^\+\d{8,15}$/.test(digits) ? digits : null;
  if (/^0\d{8,9}$/.test(digits)) return `+353${digits.slice(1)}`;
  return null;
}

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}
