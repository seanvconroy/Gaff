/**
 * UX-LG-1: the shape of a legal page (the terms, the privacy notice, the cookies page, the data
 * processing terms). Each is data, so one component draws them all the same way
 * (`src/ui/LegalDocument`), a test can read what they say (tests/compliance/legal-pages.test.ts),
 * and a change of wording is a change to one file with a new `updated` date.
 */

/** A run of words, or a link. */
export type Inline = string | { text: string; href: string };
/** A sentence or more, with links in it. */
export type Rich = Inline | readonly Inline[];

export type LegalBlock =
  | { kind: 'p'; text: Rich }
  | { kind: 'list'; items: readonly Rich[] }
  /** A heading inside a section. */
  | { kind: 'heading'; text: string }
  /** A table: stacked as cards on a phone, with each cell under its column's name. */
  | { kind: 'table'; caption: string; head: readonly string[]; rows: readonly (readonly Rich[])[] };

export interface LegalSection {
  /** The section's anchor: "your-rights". Never changed once published, so links keep working. */
  id: string;
  title: string;
  blocks: readonly LegalBlock[];
}

export interface LegalDocument {
  /** Where it lives: "/terms". */
  path: string;
  title: string;
  /** What a link to it says: "Terms". */
  linkLabel: string;
  /** One line for search engines and link previews. */
  description: string;
  /** The Irish date this wording took effect: "2026-12-15". */
  updated: string;
  /** What it is and who it's for, under the title. */
  intro: readonly Rich[];
  /** The few things most people want to know, before the detail. */
  summary?: { title: string; points: readonly Rich[] };
  sections: readonly LegalSection[];
}

export const link = (text: string, href: string): Inline => ({ text, href });
export const p = (...text: Inline[]): LegalBlock => ({ kind: 'p', text });
export const list = (...items: Rich[]): LegalBlock => ({ kind: 'list', items });
export const heading = (text: string): LegalBlock => ({ kind: 'heading', text });
export const table = (
  caption: string,
  head: readonly string[],
  rows: readonly (readonly Rich[])[],
): LegalBlock => ({ kind: 'table', caption, head, rows });

/** Every word of a block, with its links' words, for a test to read. */
export function wordsOf(rich: Rich): string {
  const parts = typeof rich === 'string' || !Array.isArray(rich) ? [rich as Inline] : rich;
  return parts.map((part: Inline) => (typeof part === 'string' ? part : part.text)).join('');
}

/** Everything a document says, as one string. */
export function allWords(document: LegalDocument): string {
  const blocks = (block: LegalBlock): string[] => {
    switch (block.kind) {
      case 'p':
        return [wordsOf(block.text)];
      case 'list':
        return block.items.map(wordsOf);
      case 'heading':
        return [block.text];
      case 'table':
        return [...block.head, ...block.rows.flatMap((row) => row.map(wordsOf))];
    }
  };
  return [
    document.title,
    ...document.intro.map(wordsOf),
    ...(document.summary ? [document.summary.title, ...document.summary.points.map(wordsOf)] : []),
    ...document.sections.flatMap((section) => [section.title, ...section.blocks.flatMap(blocks)]),
  ].join('\n');
}

/** Every link in a document. */
export function linksIn(document: LegalDocument): Array<{ text: string; href: string }> {
  const found: Array<{ text: string; href: string }> = [];
  const read = (rich: Rich) => {
    const parts = typeof rich === 'string' || !Array.isArray(rich) ? [rich as Inline] : rich;
    for (const part of parts as Inline[]) if (typeof part !== 'string') found.push(part);
  };
  document.intro.forEach(read);
  document.summary?.points.forEach(read);
  for (const section of document.sections) {
    for (const block of section.blocks) {
      if (block.kind === 'p') read(block.text);
      else if (block.kind === 'list') block.items.forEach(read);
      else if (block.kind === 'table') block.rows.forEach((row) => row.forEach(read));
    }
  }
  return found;
}
