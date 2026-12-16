import { availableFrom, cardFacts } from '@/copy/search';
import { developmentCopy } from '@/copy/developments';
import { floorWords } from '@/domain/lettings/more-facts';
import { formatRent, irishToday } from '@/lib/format';
import type { PublicDevelopmentType } from '@/server/developments/public';
import { TypeCard } from '@/ui/TypeCard';
import styles from './homes.module.css';

const copy = developmentCopy.public;

/**
 * BA-15, Q89: a development's types, a card each, with their available homes to choose from:
 * on the development's own page ("Choose a home") and on the page of a home in it ("More homes
 * in …", without the home being looked at). Each home opens its own page, where it is enquired
 * about. What a type is, is said in a home card's own words (`cardFacts`).
 */
export function TypeCards({
  types,
  without,
  headingLevel = 3,
}: {
  types: readonly PublicDevelopmentType[];
  /** The public reference of the home whose page this is: it isn't offered to itself. */
  without?: string;
  headingLevel?: 2 | 3;
}) {
  const today = irishToday();
  const shown = types
    .map((type) => ({ ...type, homes: type.homes.filter((home) => home.ref !== without) }))
    .filter((type) => type.homes.length > 0);
  return (
    <div className={styles.types}>
      {shown.map((type) => (
        <TypeCard
          key={type.ref}
          id={`type-${type.ref}`}
          name={type.name}
          facts={[cardFacts(type), type.floorAreaSqm ? copy.floorArea(type.floorAreaSqm) : null]
            .filter(Boolean)
            .join(' · ')}
          from={copy.typeFrom(
            Math.min(...type.homes.map((home) => home.rentCents)),
            type.homes.length,
          )}
          photo={type.photo ? { src: type.photo.small } : null}
          headingLevel={headingLevel}
          homes={type.homes.map((home) => ({
            href: home.href,
            name:
              home.floor === null
                ? home.unitLabel
                : `${home.unitLabel} · ${floorWords(home.floor)}`,
            rent: formatRent(home.rentCents),
            when: availableFrom(home.availableFrom, today),
          }))}
        />
      ))}
    </div>
  );
}
