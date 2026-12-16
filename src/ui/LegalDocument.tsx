import Link from 'next/link';
import type { ReactNode } from 'react';
import type { LegalBlock, LegalDocument, LegalSection, Rich } from '@/copy/legal/types';
import { Disclosure } from './Disclosure';
import styles from './LegalDocument.module.css';
import { Cell, Table, tableStyles } from './Table';

type Inline = string | { text: string; href: string };

/** A link inside the site stays in the app; any other is a plain link. */
function InlineText({ rich }: { rich: Rich }) {
  const parts = (typeof rich === 'string' || !Array.isArray(rich) ? [rich] : rich) as Inline[];
  return (
    <>
      {parts.map((part, index) =>
        typeof part === 'string' ? (
          part
        ) : part.href.startsWith('/') ? (
          <Link key={index} href={part.href}>
            {part.text}
          </Link>
        ) : (
          <a key={index} href={part.href}>
            {part.text}
          </a>
        ),
      )}
    </>
  );
}

function Block({ block }: { block: LegalBlock }) {
  switch (block.kind) {
    case 'p':
      return (
        <p className={styles.text}>
          <InlineText rich={block.text} />
        </p>
      );
    case 'heading':
      return <h3 className={`${styles.subheading} type-heading`}>{block.text}</h3>;
    case 'list':
      return (
        <ul className={`${styles.list} ${styles.text}`}>
          {block.items.map((item, index) => (
            <li key={index}>
              <InlineText rich={item} />
            </li>
          ))}
        </ul>
      );
    case 'table':
      return (
        <Table caption={block.caption} head={[...block.head]}>
          {block.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <Cell key={c} label={block.head[c] ?? ''} bare={c === 0}>
                  {c === 0 ? (
                    <span className={tableStyles.strong}>
                      <InlineText rich={cell} />
                    </span>
                  ) : (
                    <InlineText rich={cell} />
                  )}
                </Cell>
              ))}
            </tr>
          ))}
        </Table>
      );
  }
}

/**
 * The sections of a legal page, each under its heading and reachable by its own link
 * (`#your-rights`). Numbered when the page is one people cite by section, such as the terms.
 */
export function LegalSections({
  sections,
  numbered,
}: {
  sections: readonly LegalSection[];
  numbered?: boolean;
}) {
  return (
    <>
      {sections.map((section, index) => (
        <section key={section.id} id={section.id} className={styles.section}>
          <h2 className="type-title">
            {numbered ? `${index + 1}. ` : null}
            {section.title}
          </h2>
          {section.blocks.map((block, b) => (
            <Block key={b} block={block} />
          ))}
        </section>
      ))}
    </>
  );
}

function Contents({ sections }: { sections: readonly LegalSection[] }) {
  return (
    <ol className={styles.links}>
      {sections.map((section, index) => (
        <li key={section.id}>
          <a href={`#${section.id}`} className={styles.link}>
            <span className={styles.number}>{index + 1}.</span>
            {section.title}
          </a>
        </li>
      ))}
    </ol>
  );
}

/**
 * A legal page (UX-LG-1): the terms, the privacy notice, the cookies page. Its title and the
 * date it last changed; a short version first, for the many who want only that; then numbered
 * sections, each with a link of its own.
 *
 * Two layouts (UX-DS-27). Below 900px the links to each section are behind "On this page", so
 * nobody scrolls a list of twenty to reach the first word. At 900px and up they stay beside the
 * text as it scrolls. Printed, there are no links at all.
 */
export function LegalDocumentView({
  document,
  updated,
  contents,
  footer,
}: {
  document: LegalDocument;
  /** "Last updated 15 December 2026", already in words. */
  updated: string;
  /** The name of the list of section links: "On this page". */
  contents: string;
  /** Links to the other legal pages, after the last section. */
  footer?: ReactNode;
}) {
  return (
    <article className={styles.document} aria-labelledby="legal-title">
      <header className={styles.header}>
        <h1 id="legal-title" className={`${styles.title} type-display`}>
          {document.title}
        </h1>
        <p className={styles.updated}>{updated}</p>
        {document.intro.map((line, index) => (
          <p key={index} className={styles.text}>
            <InlineText rich={line} />
          </p>
        ))}
      </header>

      <nav aria-label={contents} className={styles.beside}>
        <p className={styles.besideTitle}>{contents}</p>
        <Contents sections={document.sections} />
      </nav>

      <div className={styles.body}>
        {document.summary ? (
          <section className={styles.summary} aria-labelledby="legal-summary">
            <h2 id="legal-summary" className="type-heading">
              {document.summary.title}
            </h2>
            <ul className={styles.list}>
              {document.summary.points.map((point, index) => (
                <li key={index}>
                  <InlineText rich={point} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <nav aria-label={contents} className={styles.above}>
          <Disclosure summary={contents}>
            <Contents sections={document.sections} />
          </Disclosure>
        </nav>

        <LegalSections sections={document.sections} numbered />
        {footer}
      </div>
    </article>
  );
}
