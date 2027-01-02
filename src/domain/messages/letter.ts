/**
 * An email on the new letting side, in parts: what it says first, a few lines, the home, one
 * button, and who it's from. The same parts make its plain text, its laid-out email, and what
 * the person letting is shown before they say yes, so all three always say the same.
 */
export interface Letter {
  /** Whoever lets the home, at the top. The logo is a path on Gaff's own address. */
  from: { name: string; logo: string | null };
  heading: string;
  greeting: string;
  lines: string[];
  /** What they asked, with its answer. */
  answers: Array<{ question: string; answer: string }>;
  /** The line just above the home and its button. */
  ask: string | null;
  /** Null to somebody who has no need to know which home it is: a referee. */
  home: { address: string; line: string | null; photo: string | null } | null;
  /** The home's energy papers, for anyone to open. */
  papers?: Array<{ label: string; url: string }>;
  button: { label: string; url: string };
  link: { label: string; url: string } | null;
  /** Who it's from, how to ring them, and how they came by the renter's details. */
  small: string;
  privacyUrl: string;
}

/** The plain-text email: every word of it, in order. */
export function letterText(letter: Letter): string {
  return [
    letter.heading,
    letter.greeting,
    ...letter.lines,
    ...letter.answers.map(({ question, answer }) => `${question}\n${answer}`),
    letter.ask,
    letter.home ? [letter.home.address, letter.home.line].filter(Boolean).join('\n') : null,
    ...(letter.papers ?? []).map(({ label, url }) => `${label}: ${url}`),
    `${letter.button.label}: ${letter.button.url}`,
    letter.link ? `${letter.link.label}: ${letter.link.url}` : null,
    `${letter.from.name}\n${letter.small}`,
    `${PRIVACY_LINK}: ${letter.privacyUrl}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export const PRIVACY_LINK = 'How we use your details';
