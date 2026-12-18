import { House } from 'lucide-react';
import { HomeLink } from './HomeLink';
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
  comparison = false,
  beside = false,
  children,
}: {
  /** What the list is, for screen readers, when no heading names it. */
  label?: string;
  /** M57: in a column beside the search map, as many across as fit (at most two), not three. */
  beside?: boolean;
  /** One comparison row per result, stacking at narrower list widths. */
  comparison?: boolean;
  /** The id of the heading that names the list ("Live"). */
  labelledBy?: string;
  children: ReactNode;
}) {
  return (
    <ul
      className={styles.grid}
      data-comparison={comparison || undefined}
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
 * In search (UX-SR-6, Q86) each line answers one question, in the order a renter decides: the
 * title is the rent, its figure weighed over "a month" (`titleNote`); `facts` say what the home
 * is ("2 bed · 1 bath · Apartment"); the line says where ("Ranelagh, Dublin 6"); `when` says
 * when it can be moved into; `details` say, for a close home, what differs; and `listed` is the
 * quiet last line, when the home was listed. An agency's `logo` stands for it beside the rent,
 * and nothing else on a card says who lists it. `action` is the heart, over the photo's corner.
 * With `photos`, the cover is the first of the home's photos,
 * which can be looked through in place (`CardPhotos`).
 */
export function HomeCard({
  href,
  title,
  titleNote,
  rentAboveTitle,
  facts,
  line,
  when,
  details,
  listed,
  logo,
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
  /** Keep rent first when the public address is the linked heading. */
  rentAboveTitle?: { figure: string; per: string };
  /** What the home is, in ink under the title: "2 bed · 1 bath · Apartment". */
  facts?: string;
  /** One quiet line in words: "Viewings · 8 of 14 booked", or in search where the home is. */
  line?: ReactNode;
  /** A second quiet line: "Available from 1 December". */
  when?: string;
  /** Further short lines in ink, each a sentence or a phrase: what differs, what has changed. */
  details?: readonly ReactNode[];
  /** Q86: when the home was listed, the quiet last line: "Listed 3 days ago". */
  listed?: string;
  /**
   * Q86: the logo of the agency that lists the home, at the end of the rent's row. `name` is
   * the agency's, which names the picture. Nothing is drawn for a lister without one.
   */
  logo?: { src: string; name: string } | null;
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
    rentAboveTitle ? `${id}-rent` : '',
    facts ? `${id}-facts` : '',
    line ? `${id}-line` : '',
    when ? `${id}-when` : '',
    ...(details ?? []).map((_, i) => `${id}-${i}`),
    logo ? `${id}-logo` : '',
    listed ? `${id}-listed` : '',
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
      <div className={styles.text} data-logo={logo ? '' : undefined}>
        {logo ? (
          // An agency's own logo, already small where it is kept. It stands for the agency on
          // the card, so it is named by it.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            id={`${id}-logo`}
            className={styles.logo}
            src={logo.src}
            alt={logo.name}
            loading="lazy"
          />
        ) : null}
        {rentAboveTitle ? (
          <p id={`${id}-rent`} className={styles.heading}>
            {rentAboveTitle.figure}
            <span className={styles.titleNote}> {rentAboveTitle.per}</span>
          </p>
        ) : null}
        <Heading className={rentAboveTitle ? styles.location : styles.heading}>
          <HomeLink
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
          </HomeLink>
        </Heading>
        {facts ? (
          <p id={`${id}-facts`} className={`${styles.detail} ${styles.facts}`}>
            {facts}
          </p>
        ) : null}
        {line ? (
          <p id={`${id}-line`} className={`${styles.line} ${styles.location}`}>
            {line}
          </p>
        ) : null}
        {when ? (
          <p id={`${id}-when`} className={`${styles.line} ${styles.available}`}>
            {when}
          </p>
        ) : null}
        {(details ?? []).map((detail, i) => (
          <p key={i} id={`${id}-${i}`} className={styles.detail}>
            {detail}
          </p>
        ))}
        {listed ? (
          <p id={`${id}-listed`} className={`${styles.line} ${styles.posted}`}>
            {listed}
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
