import {
  frameFooter,
  frameHeader,
  reachAPerson,
  type FrameAudience,
  type Lister,
} from '@/domain/frame/frame';
import {
  buttonLink,
  emailAudience,
  emailBlocks,
  siteName,
  type Inline,
} from '@/domain/messages/email';
import { type Letter, PRIVACY_LINK } from '@/domain/messages/letter';
import { frameCopy, fromAssistant } from './frame';
import type { CodeEmail } from './sign-in';

/**
 * The one layout of every email Gaff sends to a renter, an owner or a referee (UX-PP-10,
 * UX-AI-10). It is the page frame, in an email: Gaff's wordmark for a renter and the agency's
 * name for an owner or a referee; the message; one button with a readable label where the text
 * had a web address on a line of its own; then the lister's name, its PSRA licence where it has
 * one, and how to reach a person.
 *
 * The words of a message are never changed here (rule 7). A fixed template's text is laid out as
 * it was written, and the same text, untouched, is the plain-text alternative.
 */

/**
 * The words the layout adds round a message. None is a line of caution (UX-PP-6, Q46): a button
 * says what it opens, and the footer says who sent the message and how to reach a person.
 */
export const emailCopy = {
  /** What the button opens, by the kind of message. Each says what the page is for. */
  button: {
    first_reply: 'Answer a few questions',
    invitation: 'Choose a time',
    booking_confirmation: 'Change or cancel my viewing',
    reminder: 'Change or cancel my viewing',
    place_offered: 'Book this place',
    apply_invitation: 'Apply',
    checks_invitation: 'Start the checks',
    reference_request: 'Answer a few questions',
    reference_reminder: 'Answer a few questions',
    landlord_approval: 'See the summary',
    offer: 'See the offer',
    agreement_ready: 'Read and sign the agreement',
    agreement_signed: 'Read your copy',
    payment_request: 'See how to pay',
    inventory_shared: 'Look over the inventory',
  } as Record<string, string>,
  /** For a link to a renter's own page in a message that has no button of its own. */
  openPage: 'Open your page',
  /** UX-AI-2: every message has a route to a person. Replies reach the lister. */
  talkToAPerson: 'Want to talk to a person? Reply to this email and say so.',
  reachLister: (listerName: string, phone: string | null) =>
    phone
      ? `To reach ${listerName}, reply to this email or ring ${phone}.`
      : `To reach ${listerName}, reply to this email.`,
} as const;

/** The wordmark as a picture (scripts/wordmark/email-png.ts), and the size it is shown at. */
export const emailWordmark = { path: '/email/wordmark.png', width: 46, height: 27 } as const;

/**
 * The light theme's colours and the type an email is set in. An email can't read the design
 * tokens' custom properties, so the values are written out; a test holds each to its token.
 */
export const emailStyle = {
  surface: '#ffffff',
  quiet: '#f4f5f7',
  ink: '#131a2a',
  inkMuted: '#566074',
  inkInverse: '#ffffff',
  border: '#e2e5ea',
  link: '#3a5fa8',
  ai: '#3a5fa8',
  aiBg: '#ebf0f8',
  radius: '12px',
  font: "'DM Sans', system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif",
  /** Body size, the least anything a person must read is set in (UX-PP-4). */
  size: '16px',
  line: '24px',
  /** A button is 48px high, as everywhere: 12px above and below a 24px line. */
  buttonPadding: '12px 24px',
  /** What an email with a code is for, said once above it: the `title` type. */
  title: { size: '22px', line: '28px' },
  /** The code itself, as the page that shows one sets it: the `display` type. */
  code: { size: '32px', line: '40px' },
  width: 560,
} as const;

export interface EmailToLayOut {
  /** The kind of message, as the outbox records it: "invitation", "offer". */
  kind: string;
  /** Who wrote the words: a fixed template, the assistant, or a person at the lister. */
  author: 'template' | 'ai' | 'person';
  subject: string;
  /** The message as it was written. It is sent, unchanged, as the plain-text alternative. */
  body: string;
  /** Whoever lets the home. */
  lister: Lister;
  /** Where Gaff's own pages live. Only links here become the button. */
  appUrl: string;
}

const escapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (character) => escapes[character]!);
}

const s = emailStyle;
const text = `font-family:${s.font};font-size:${s.size};line-height:${s.line};color:${s.ink};`;
const paragraph = `margin:0 0 16px;${text}`;
const linkStyle = `color:${s.link};text-decoration:underline;`;

function link(url: string, label: string): string {
  return `<a href="${escape(url)}" style="${linkStyle}">${escape(label)}</a>`;
}

function inline(parts: Inline[]): string {
  return parts
    .map((part) => (part.type === 'text' ? escape(part.text) : link(part.url, siteName(part.url))))
    .join('');
}

/** The one button: ink, 48px high, the width of the message on a phone. */
function button(url: string, label: string): string {
  return [
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 24px;">`,
    `<tr><td align="center" bgcolor="${s.ink}" style="background-color:${s.ink};border-radius:${s.radius};">`,
    `<a href="${escape(url)}" data-email="button" style="display:block;padding:${s.buttonPadding};font-family:${s.font};font-size:${s.size};line-height:${s.line};font-weight:600;color:${s.inkInverse};text-decoration:none;border-radius:${s.radius};">${escape(label)}</a>`,
    `</td></tr></table>`,
  ].join('');
}

function words(input: { body: string; appUrl: string; kind: string; button?: string }): string {
  const blocks = emailBlocks(input.body);
  const main = buttonLink(blocks, input.appUrl);
  let buttonShown = false;
  return blocks
    .map((block) => {
      switch (block.type) {
        case 'words':
          return `<p style="${paragraph}">${block.lines.map(inline).join('<br>')}</p>`;
        case 'list':
          return `<ul style="margin:0 0 16px;padding:0 0 0 24px;${text}">${block.items
            .map((item) => `<li style="margin:0 0 4px;">${inline(item)}</li>`)
            .join('')}</ul>`;
        case 'named-link':
          return `<p style="${paragraph}">${link(block.url, block.label)}</p>`;
        case 'link':
          if (block.url === main && !buttonShown) {
            buttonShown = true;
            return button(
              block.url,
              input.button ?? emailCopy.button[input.kind] ?? emailCopy.openPage,
            );
          }
          return `<p style="${paragraph}">${link(block.url, siteName(block.url))}</p>`;
      }
    })
    .join('\n');
}

function wordmark(appUrl: string): string {
  return `<img src="${escape(appUrl.replace(/\/$/, ''))}${emailWordmark.path}" width="${emailWordmark.width}" height="${emailWordmark.height}" alt="Gaff" style="display:block;border:0;">`;
}

function headerRow(mark: string): string {
  return `<tr><td data-email="header" style="padding:0 0 16px;border-bottom:1px solid ${s.border};">${mark}</td></tr>`;
}

function header(audience: FrameAudience, lister: Lister, appUrl: string): string {
  const brand = frameHeader(audience, lister);
  return headerRow(
    brand.brand === 'wordmark'
      ? wordmark(appUrl)
      : `<p style="margin:0;font-family:${s.font};font-size:18px;line-height:24px;font-weight:600;color:${s.ink};">${escape(brand.name)}</p>`,
  );
}

/** An email from Gaff itself opens with Gaff's wordmark. */
function gaffHeader(appUrl: string): string {
  return headerRow(wordmark(appUrl));
}

function footer(audience: FrameAudience, input: EmailToLayOut): string {
  const { lister, appUrl } = input;
  const frame = frameFooter(audience, lister);
  const muted = `margin:0 0 4px;font-family:${s.font};font-size:${s.size};line-height:${s.line};color:${s.inkMuted};`;
  const privacyUrl = frame.privacyHref ? `${appUrl.replace(/\/$/, '')}${frame.privacyHref}` : null;
  const lines = [
    `<p style="${muted}">${escape(
      audience === 'renter'
        ? emailCopy.talkToAPerson
        : emailCopy.reachLister(lister.name, reachAPerson(lister).phone?.shown ?? null),
    )}</p>`,
    `<p style="${muted}"><span style="color:${s.ink};font-weight:600;">${escape(lister.name)}</span>${
      frame.licence ? escape(` · ${frameCopy.licence(frame.licence)}`) : ''
    }</p>`,
    // The first reply carries the privacy notice in its own words; it isn't said twice.
    privacyUrl && !input.body.includes(privacyUrl)
      ? `<p style="${muted}">${link(privacyUrl, frameCopy.privacy)}</p>`
      : '',
    frame.runWithGaff ? `<p style="${muted}">${escape(frameCopy.runWithGaff)}</p>` : '',
  ];
  return `<tr><td data-email="footer" style="padding:16px 0 0;border-top:1px solid ${s.border};">${lines.filter(Boolean).join('')}</td></tr>`;
}

/** UX-AI-1: what the assistant wrote is marked as the assistant's, in words. */
function assistantMark(listerName: string): string {
  return `<p data-email="assistant" style="margin:0 0 16px;"><span style="display:inline-block;padding:4px 12px;border-radius:999px;background-color:${s.aiBg};font-family:${s.font};font-size:${s.size};line-height:${s.line};font-weight:600;color:${s.ai};">${escape(fromAssistant(listerName))}</span></p>`;
}

function page(subject: string, rows: string[]): string {
  return [
    '<!doctype html>',
    '<html lang="en-IE">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light">',
    `<title>${escape(subject)}</title>`,
    '</head>',
    `<body style="margin:0;padding:0;background-color:${s.surface};">`,
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${s.surface};">`,
    '<tr><td align="center" style="padding:24px 16px;">',
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:${s.width}px;text-align:left;">`,
    ...rows,
    '</table>',
    '</td></tr>',
    '</table>',
    '</body>',
    '</html>',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Lays a message out. `text` is the message exactly as it was written: the plain-text
 * alternative, which still works on its own, with each web address on its own line.
 */
export function layOutEmail(input: EmailToLayOut): { html: string; text: string } {
  const audience = emailAudience(input.kind);
  const html = page(input.subject, [
    header(audience, input.lister, input.appUrl),
    `<tr><td data-email="words" style="padding:24px 0 8px;">`,
    input.author === 'ai' ? assistantMark(input.lister.name) : '',
    '<!--words-->',
    words(input),
    '<!--/words-->',
    '</td></tr>',
    footer(audience, input),
  ]);
  return { html, text: input.body };
}

/**
 * The new letting side's email to a renter: whoever lets the home at the top, what the email
 * says first as its heading, the home as a small card, one button and a quiet link, and who
 * it's from in small print. It says nothing the plain text doesn't.
 */
export function layOutLetter(input: {
  subject: string;
  text: string;
  letter: Letter;
  appUrl: string;
}): { html: string; text: string } {
  const { letter } = input;
  const at = (path: string) => `${input.appUrl.replace(/\/$/, '')}${path}`;
  const strong = `font-family:${s.font};font-size:${s.size};line-height:${s.line};font-weight:600;color:${s.ink};`;
  const muted = `font-family:${s.font};font-size:${s.size};line-height:${s.line};color:${s.inkMuted};`;
  const picture = (path: string, width: number, height: number, radius: string) =>
    `<img src="${escape(at(path))}" width="${width}" height="${height}" alt="" style="display:block;width:${width}px;height:${height}px;object-fit:cover;border:0;border-radius:${radius};">`;
  const beside = (image: string, words: string) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${image ? `<td valign="middle" style="padding:0 12px 0 0;">${image}</td>` : ''}<td valign="middle">${words}</td></tr></table>`;
  const html = page(input.subject, [
    headerRow(
      beside(
        letter.from.logo ? picture(letter.from.logo, 32, 32, '0') : '',
        `<p style="margin:0;font-family:${s.font};font-size:18px;line-height:24px;font-weight:600;color:${s.ink};">${escape(letter.from.name)}</p>`,
      ),
    ),
    `<tr><td data-email="words" style="padding:24px 0 8px;">`,
    `<h1 data-email="title" style="margin:0 0 16px;font-family:${s.font};font-size:${s.title.size};line-height:${s.title.line};font-weight:600;color:${s.ink};">${escape(letter.heading)}</h1>`,
    ...[letter.greeting, ...letter.lines].map(
      (line) => `<p style="${paragraph}">${escape(line)}</p>`,
    ),
    ...letter.answers.map(
      ({ question, answer }) =>
        `<p style="margin:0 0 16px;${text}"><span style="${muted}">${escape(question)}</span><br><span style="${strong}">${escape(answer).replace(/\n/g, '<br>')}</span></p>`,
    ),
    letter.ask ? `<p style="${paragraph}">${escape(letter.ask)}</p>` : '',
    letter.home
      ? `<table role="presentation" data-email="home" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 16px;border:1px solid ${s.border};border-radius:${s.radius};"><tr><td style="padding:12px;">${beside(
          letter.home.photo ? picture(letter.home.photo, 72, 72, '8px') : '',
          `<p style="margin:0;${strong}">${escape(letter.home.address)}</p>${letter.home.line ? `<p style="margin:0;${muted}">${escape(letter.home.line)}</p>` : ''}`,
        )}</td></tr></table>`
      : '',
    ...(letter.papers ?? []).map(
      (paper) => `<p style="margin:0 0 16px;${text}">${link(paper.url, paper.label)}</p>`,
    ),
    button(letter.button.url, letter.button.label),
    letter.link
      ? `<p style="margin:0 0 16px;text-align:center;${text}">${link(letter.link.url, letter.link.label)}</p>`
      : '',
    '</td></tr>',
    `<tr><td data-email="footer" style="padding:16px 0 0;border-top:1px solid ${s.border};">`,
    `<p style="margin:0 0 4px;${strong}">${escape(letter.from.name)}</p>`,
    `<p style="margin:0 0 4px;${muted}">${escape(letter.small)}</p>`,
    `<p style="margin:0 0 4px;${muted}">${link(letter.privacyUrl, PRIVACY_LINK)}</p>`,
    '</td></tr>',
  ]);
  return { html, text: input.text };
}

/**
 * The same layout for an email from Gaff itself to someone who runs lettings: that their agency
 * is confirmed, an invitation to join it, word about its licence (section 2, "Confirming an
 * agency"). Gaff's wordmark, the words, one button, and Gaff's name. There is no lister here:
 * the email is about the reader's own agency, and it comes from Gaff.
 */
export function layOutGaffEmail(input: {
  subject: string;
  /** The message as written. A web address on a line of its own becomes the button. */
  body: string;
  /** What the button says. */
  button: string;
  appUrl: string;
}): { html: string; text: string } {
  const html = page(input.subject, [
    gaffHeader(input.appUrl),
    `<tr><td data-email="words" style="padding:24px 0 8px;">`,
    '<!--words-->',
    words({ body: input.body, appUrl: input.appUrl, kind: 'gaff', button: input.button }),
    '<!--/words-->',
    '</td></tr>',
  ]);
  return { html, text: input.body };
}

/**
 * UX-SR-47: a saved search's alert, in the same frame as every other email from Gaff: the
 * wordmark, what it's about, then each home as its card in search (Q86: its photo, its rent, what
 * it is, where, when it's available), one button to the search, what happens next, and two quiet links under a
 * hairline: manage, and unsubscribe. It says nothing the plain text doesn't. A photo is a link to
 * the home and is named by the home, so it is never a picture alone.
 */
export function layOutAlertEmail(input: {
  subject: string;
  /** The alert as it was written: the plain-text alternative. */
  text: string;
  lead: string;
  homes: ReadonlyArray<{
    url: string;
    photo: string | null;
    /** "€1,900 a month" */
    rent: string;
    /** "2 bed · 1 bath · Apartment" */
    facts: string;
    /** "Greystones, Co. Wicklow" */
    where: string;
    free: string;
  }>;
  button: string;
  buttonUrl: string;
  next: string;
  links: ReadonlyArray<{ label: string; url: string }>;
  appUrl: string;
}): { html: string; text: string } {
  const muted = `margin:0 0 4px;font-family:${s.font};font-size:${s.size};line-height:${s.line};color:${s.inkMuted};`;
  // The figure carries the weight and "a month" reads at the body's, as on a card.
  const rent = (words: string) => {
    const [figure, ...per] = words.split(' ');
    return `${escape(figure ?? '')}<span style="font-size:${s.size};font-weight:400;"> ${escape(per.join(' '))}</span>`;
  };
  const card = (home: (typeof input.homes)[number]) =>
    [
      `<table role="presentation" data-email="home" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 24px;">`,
      home.photo
        ? `<tr><td style="padding:0 0 12px;"><a href="${escape(home.url)}"><img src="${escape(home.photo)}" width="${s.width}" alt="${escape(`${home.facts}, ${home.where}`)}" style="display:block;width:100%;max-width:${s.width}px;height:auto;border:0;border-radius:${s.radius};"></a></td></tr>`
        : '',
      '<tr><td>',
      `<p style="margin:0 0 4px;font-family:${s.font};font-size:18px;line-height:24px;font-weight:600;color:${s.ink};"><a href="${escape(home.url)}" style="color:${s.ink};text-decoration:none;">${rent(home.rent)}</a></p>`,
      `<p style="margin:0 0 4px;${text}">${escape(home.facts)}</p>`,
      `<p style="${muted}">${escape(home.where)}</p>`,
      `<p style="${muted}">${escape(home.free)}</p>`,
      '</td></tr>',
      '</table>',
    ]
      .filter(Boolean)
      .join('');
  const html = page(input.subject, [
    gaffHeader(input.appUrl),
    `<tr><td data-email="words" style="padding:24px 0 8px;">`,
    `<p style="margin:0 0 24px;${text}">${escape(input.lead)}</p>`,
    ...input.homes.map(card),
    button(input.buttonUrl, input.button),
    `<p style="${paragraph}">${escape(input.next)}</p>`,
    '</td></tr>',
    `<tr><td data-email="footer" style="padding:16px 0 0;border-top:1px solid ${s.border};">`,
    ...input.links.map((each) => `<p style="${muted}">${link(each.url, each.label)}</p>`),
    '</td></tr>',
  ]);
  return { html, text: input.text };
}

/**
 * An email that carries a code (UX-SI-2, UX-SI-10, UX-SI-12), in the same frame as every other:
 * Gaff's wordmark, what the code is for, one line on using it, the code in large type, and the
 * one button where the email has one (UX-SI-3). Under a hairline, what to do if it wasn't asked
 * for, and who it's from. It says nothing the plain text doesn't.
 */
export function layOutCodeEmail(input: CodeEmail & { appUrl: string }): {
  html: string;
  text: string;
} {
  const type = (of: { size: string; line: string }) =>
    `font-family:${s.font};font-size:${of.size};line-height:${of.line};font-weight:600;color:${s.ink};`;
  const muted = `margin:0 0 4px;font-family:${s.font};font-size:${s.size};line-height:${s.line};color:${s.inkMuted};`;
  const html = page(input.subject, [
    gaffHeader(input.appUrl),
    `<tr><td data-email="words" style="padding:24px 0 8px;">`,
    `<h1 data-email="title" style="margin:0 0 8px;${type(s.title)}">${escape(input.title)}</h1>`,
    ...input.lead.map((line) => `<p style="${paragraph}">${escape(line)}</p>`),
    `<p data-email="code" style="margin:8px 0 24px;${type(s.code)}letter-spacing:2px;font-variant-numeric:tabular-nums;">${escape(input.code)}</p>`,
    ...(input.button
      ? [
          `<p style="${paragraph}">${escape(input.button.intro)}</p>`,
          button(input.button.url, input.button.label),
        ]
      : []),
    '</td></tr>',
    `<tr><td data-email="footer" style="padding:16px 0 0;border-top:1px solid ${s.border};">`,
    `<p style="${muted}">${escape(input.note)}</p>`,
    `<p style="${muted}"><span style="color:${s.ink};font-weight:600;">${escape(input.from)}</span></p>`,
    '</td></tr>',
  ]);
  return { html, text: input.text };
}
