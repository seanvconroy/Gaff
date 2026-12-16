import { House } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useId } from 'react';
import { type CardPhoto, CardPhotos } from './CardPhotos';
import styles from './HomeCard.module.css';

/**
 * Home cards (section 8, "Home card"; UX-NV-9, UX-NV-12, UX-DS-10): a home in a list, led by its
 * photo. One column on a phone and a grid three across on a desktop: the same component, with
 * two layouts either side of 900px.
 */
export function HomeGrid({
  label,
  labelledBy,
  beside = false,
  children,
}: {
  /** What the list is, for screen readers, when no heading names it. */
  label?: string;
  /** M57: in a column beside the search map, as many across as fit (at most two), not three. */
  beside?: boolean;
  /** The id of the heading that names the list ("Live"). */
  labelledBy?: string;
  children: ReactNode;
}) {
  return (
    <ul
      className={styles.grid}
      data-beside={beside || undefined}
      aria-label={label}
      aria-labelledby={labelledBy}
    >
      {children}
    </ul>
  );
}

/**
 * One home: its cover photo at 3:2 (or a house icon, never a broken image), its address, and
 * one line in words saying how it's doing. The whole card is one link, named by the title and
 * described by the lines under it. `needsYou` adds a small dot with its words, so it isn't told
 * by colour alone.
 *
 * In search (UX-SR-6, Q85) each line answers one question, in the order a renter decides: the
 * title is the rent, its figure weighed over "a month" (`titleNote`); `facts` say what the home
 * is ("2 bed · 1 bath · Apartment"); the line says where ("Ranelagh, Dublin 6"); `when` says
 * when it can be moved into; `details` say, for a close home, what differs; and `lister` is who
 * lists it: their logo beside the rent, where they have one, and otherwise their name in the
 * quiet last line, which says when the home was listed. `action` is the heart, over the photo's
 * corner. With `photos`, the cover is the first of the home's photos,
 * which can be looked through in place (`CardPhotos`).
 */
export function HomeCard({
  href,
  title,
  titleNote,
  facts,
  line,
  when,
  details,
  lister,
  photo,
  photos,
  photosOf,
  needsYou,
  action,
  tag,
  headingLevel = 3,
  mapKey,
  first = false,
}: {
  href: string;
  /** The home's address, or in search its rent's figure: "€1,850". */
  title: string;
  /** What follows the title in the same line, at an ordinary weight: "a month". */
  titleNote?: string;
  /** What the home is, in ink under the title: "2 bed · 1 bath · Apartment". */
  facts?: string;
  /** One quiet line in words: "Viewings · 8 of 14 booked", or in search where the home is. */
  line?: ReactNode;
  /** A second quiet line: "Available from 1 December". */
  when?: string;
  /** Further short lines in ink, each a sentence or a phrase: what differs, what has changed. */
  details?: readonly ReactNode[];
  /**
   * Q85: who lists the home and when it was listed. With a logo, the logo stands for the lister,
   * at the end of the rent's row, and the last line is the date alone. Without one, the last
   * line is their name and the date; a long name is cut short, the date never is.
   */
  lister?: { name: string; logo?: string | null; listed?: string };
  /** The cover photo. `alt` is empty when the photo only repeats the address beside it. */
  photo?: { src: string; alt: string } | null;
  /**
   * UX-SR-6: the home's photos, the cover first, to look through on the card. Two or more take
   * the cover's place; with fewer the card shows `photo`.
   */
  photos?: readonly CardPhoto[];
  /** The home in words, to name the photos' buttons: "2-bed apartment · Ranelagh, Dublin 6". */
  photosOf?: string;
  /** Words for the dot, when something is waiting on the person: "Needs you". */
  needsYou?: string | null;
  /** One small control over the photo's corner (the heart). It sits above the card's link. */
  action?: ReactNode;
  /** UX-SR-27: two words over the photo's other corner: "New today". It is read with the card. */
  tag?: string;
  headingLevel?: 2 | 3;
  /**
   * M117: in search beside the map, the home's public reference, so its card and its pin light
   * each other up (`data-lit`, set by the map).
   */
  mapKey?: string;
  /**
   * One of the first cards on the page: its cover is asked for with the page, ahead of
   * everything further down, not when it is found to be in view.
   */
  first?: boolean;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const id = useId();
  const described = [
    tag ? `${id}-tag` : '',
    facts ? `${id}-facts` : '',
    line ? `${id}-line` : '',
    when ? `${id}-when` : '',
    ...(details ?? []).map((_, i) => `${id}-${i}`),
    lister?.logo ? `${id}-logo` : '',
    lister && (lister.listed || !lister.logo) ? `${id}-lister` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <li className={styles.card} data-home={mapKey}>
      {action ? <div className={styles.action}>{action}</div> : null}
      {tag ? (
        <p id={`${id}-tag`} className={styles.tag}>
          {tag}
        </p>
      ) : null}
      <div className={styles.photo}>
        {photos && photos.length > 1 ? (
          <CardPhotos href={href} photos={photos} label={photosOf} first={first} />
        ) : photo ? (
          // A home's own photo, already sized where it is stored: nothing for Next to resize.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className={styles.image}
            src={photo.src}
            alt={photo.alt}
            loading={first ? 'eager' : 'lazy'}
            fetchPriority={first ? 'high' : undefined}
          />
        ) : (
          <House size={24} strokeWidth={1.75} aria-hidden="true" />
        )}
      </div>
      <div className={styles.text} data-logo={lister?.logo ? '' : undefined}>
        {lister?.logo ? (
          // A lister's own logo, already small where it is kept. It stands for them on the card,
          // so it is named by them.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            id={`${id}-logo`}
            className={styles.logo}
            src={lister.logo}
            alt={lister.name}
            loading="lazy"
          />
        ) : null}
        <Heading className={styles.heading}>
          <Link
            href={href}
            className={styles.title}
            aria-describedby={described || undefined}
            // A list can hold a hundred homes: none is fetched until it is asked for.
            prefetch={false}
          >
            {title}
            {titleNote ? <span className={styles.titleNote}> {titleNote}</span> : null}
            {/*
              The link's reach over the whole card. It is an element, not `::after`, so that
              whatever measures the link can see it reaches past its words: axe took the line of
              text for the whole target, and failed it when a link in an open list lay across it.
            */}
            <span className={styles.reach} aria-hidden="true" />
          </Link>
        </Heading>
        {facts ? (
          <p id={`${id}-facts`} className={`${styles.detail} ${styles.facts}`}>
            {facts}
          </p>
        ) : null}
        {line ? (
          <p id={`${id}-line`} className={styles.line}>
            {line}
          </p>
        ) : null}
        {when ? (
          <p id={`${id}-when`} className={styles.line}>
            {when}
          </p>
        ) : null}
        {(details ?? []).map((detail, i) => (
          <p key={i} id={`${id}-${i}`} className={styles.detail}>
            {detail}
          </p>
        ))}
        {lister && (lister.listed || !lister.logo) ? (
          <p id={`${id}-lister`} className={styles.lister}>
            {lister.logo ? null : <span className={styles.listerName}>{lister.name}</span>}
            {lister.listed ? (
              <span className={styles.listed}>
                {lister.logo ? lister.listed : ` · ${lister.listed}`}
              </span>
            ) : null}
          </p>
        ) : null}
        {needsYou ? (
          <p className={styles.needs}>
            <span className={styles.dot} aria-hidden="true" />
            {needsYou}
          </p>
        ) : null}
      </div>
    </li>
  );
}
