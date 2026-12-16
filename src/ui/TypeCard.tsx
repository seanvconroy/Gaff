import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import styles from './TypeCard.module.css';

export interface TypeHome {
  href: string;
  /** "Apartment 12 · 3rd floor". */
  name: string;
  /** "€2,300 a month". */
  rent: string;
  /** "Available now". */
  when: string;
}

/**
 * One kind of home in a development, and its homes to choose from (section 8, "Type card";
 * BA-15, Q87): a photo, the type's name, what the homes are in a home card's own words ("2 bed ·
 * 2 bath · Apartment · 72 m²"), the lowest rent and how many are available; then a row a home,
 * each opening that home's own page. It is one object, so it has a box. A photo's place is
 * above the words on a phone and beside them on a desktop.
 */
export function TypeCard({
  id,
  name,
  facts,
  from,
  photo,
  homes = [],
  href,
  headingLevel = 3,
}: {
  id: string;
  /** The lister's name for the type: "Two-bed", "Type B". */
  name: string;
  facts: string;
  /** "From €2,300 a month · 3 available". */
  from: string;
  photo?: { src: string } | null;
  homes?: readonly TypeHome[];
  /** With no homes of its own to list: the whole card opens this (a development's page). */
  href?: string;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const head = (
    <>
      {photo ? (
        // A home's own photo, already sized where it is stored.
        // eslint-disable-next-line @next/next/no-img-element
        <img className={styles.photo} src={photo.src} alt="" loading="lazy" />
      ) : null}
      <div className={styles.words}>
        <Heading id={`${id}-name`} className={styles.name}>
          {name}
        </Heading>
        <p>{facts}</p>
        <p className={styles.from}>{from}</p>
      </div>
    </>
  );
  if (href) {
    return (
      <Link id={id} href={href} className={`${styles.card} ${styles.link}`} prefetch={false}>
        <div className={styles.head}>
          {head}
          <ChevronRight className={styles.go} size={20} strokeWidth={2} aria-hidden="true" />
        </div>
      </Link>
    );
  }
  return (
    <section id={id} className={styles.card} aria-labelledby={`${id}-name`}>
      <div className={styles.head}>{head}</div>
      <ul className={styles.homes}>
        {homes.map((home) => (
          <li key={home.href}>
            <Link href={home.href} className={styles.home} prefetch={false}>
              <span className={styles.homeName}>{home.name}</span>
              <span className={styles.homeTerms}>
                <span>{home.rent}</span>
                <span className={styles.when}>{home.when}</span>
              </span>
              <ChevronRight
                className={styles.homeGo}
                size={20}
                strokeWidth={2}
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
