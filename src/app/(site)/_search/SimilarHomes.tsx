import { cardWords, saveLabel } from '@/copy/search';
import { homePageHref } from '@/domain/search/links';
import type { HomeOnGaff } from '@/server/search/homes';
import { HomeCard, HomeGrid } from '@/ui/HomeCard';
import { SaveHome } from './Saving';
import styles from './search.module.css';

/**
 * M73, M74 (BA-12): similar homes, on a home's page and on its page once it's let. The same
 * cards search shows (UX-SR-6, Q86): the photos, the heart, and the rent, what the home is,
 * where, when it's available and when it was listed. Nothing about anyone, and no count of interest (UX-LS-9).
 */
export function SimilarHomes({
  id,
  heading,
  homes,
  signedIn,
  savedRefs,
  back,
  className,
  headingClassName = 'type-heading',
  beside = true,
}: {
  id: string;
  heading: string;
  homes: readonly HomeOnGaff[];
  signedIn: boolean;
  savedRefs: readonly string[];
  /** Where a heart's sign-in comes back to. */
  back: string;
  /** How the page sets the block apart: on a home's page, by a hairline like its other blocks. */
  className?: string;
  /** The heading's size, where the page's own blocks have a larger one. */
  headingClassName?: string;
  /** In a column beside something, two across at most; false for the page's whole width. */
  beside?: boolean;
}) {
  if (homes.length === 0) return null;
  return (
    <section className={`${styles.section} ${className ?? ''}`} aria-labelledby={id}>
      <h2 id={id} className={headingClassName}>
        {heading}
      </h2>
      <HomeGrid labelledBy={id} beside={beside}>
        {homes.map((home) => {
          const words = cardWords(home);
          const line = words.line;
          return (
            <HomeCard
              key={home.id}
              href={homePageHref(home.id)}
              title={words.rent.figure}
              titleNote={words.rent.per}
              facts={words.facts}
              line={words.where}
              when={words.available}
              listed={words.listed}
              logo={home.logo}
              photo={home.cover}
              photos={home.photos}
              photosOf={line}
              action={
                <SaveHome
                  homeRef={home.id}
                  label={saveLabel(line)}
                  saved={savedRefs.includes(home.id)}
                  signedIn={signedIn}
                  back={back}
                />
              }
            />
          );
        })}
      </HomeGrid>
    </section>
  );
}
