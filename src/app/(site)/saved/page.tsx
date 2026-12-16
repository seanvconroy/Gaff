import { Heart } from 'lucide-react';
import type { Metadata } from 'next';
import { savedCopy } from '@/copy/saved';
import { cardWords, saveLabel } from '@/copy/search';
import { cardListerName, homeHref } from '@/domain/homes/home-page';
import { formatRent } from '@/lib/format';
import { requirePerson } from '@/server/context/current-person';
import { type SavedHome, savedHomesOf } from '@/server/saved/homes';
import { savedSearchesOf } from '@/server/saved/searches';
import { ButtonLink } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { HomeCard, HomeGrid } from '@/ui/HomeCard';
import { PageHeader, Stack } from '@/ui/Layout';
import { SaveHome } from '../_search/Saving';
import { searchRows } from './rows';
import { SavedSearchList } from './SavedSearches';
import styles from './saved.module.css';

export const metadata: Metadata = { title: savedCopy.page.title };
export const dynamic = 'force-dynamic';

const c = savedCopy.page;

/**
 * Saved (UX-NV-19, UX-RH "Saved": "What did I like?"): the homes a signed-in renter saved with
 * the heart, as photo cards, and the searches they asked to hear about. A home that has been let
 * stays, marked, until they take it off; so does one that has left Gaff. All of it is theirs
 * alone, read through `withPerson()`; no operator can see any of it (UX-AC-5, UX-MT-14).
 */
export default async function SavedPage() {
  const person = await requirePerson();
  const [homes, searches] = await Promise.all([
    savedHomesOf(person.userId),
    savedSearchesOf(person.userId),
  ]);
  const rows = await searchRows(searches);

  if (homes.length === 0 && rows.length === 0) {
    return (
      <Stack gap={8}>
        <PageHeader title={c.title} />
        <EmptyState
          icon={Heart}
          title={c.noHomes}
          action={
            <ButtonLink href="/" variant="secondary">
              {c.search}
            </ButtonLink>
          }
        >
          <p>{c.noSearches}</p>
        </EmptyState>
      </Stack>
    );
  }

  return (
    <Stack gap={8}>
      <PageHeader title={c.title} />
      <section className={styles.section} aria-labelledby="saved-homes">
        <h2 id="saved-homes" className="type-title">
          {c.homes}
        </h2>
        {homes.length > 0 ? (
          <HomeGrid labelledBy="saved-homes">
            {homes.map((home) => (
              <SavedCard key={home.ref} home={home} />
            ))}
          </HomeGrid>
        ) : (
          <p className={styles.quiet}>{c.noHomes}</p>
        )}
      </section>
      <section className={styles.section} aria-labelledby="saved-searches">
        <h2 id="saved-searches" className="type-title">
          {c.searches}
        </h2>
        {rows.length > 0 ? (
          <SavedSearchList searches={rows} />
        ) : (
          <p className={styles.quiet}>{c.noSearches}</p>
        )}
      </section>
    </Stack>
  );
}

/**
 * M85: what changed since it was saved, in words: a lower rent, new viewing times. That it's
 * been let is its own line. Nothing is emailed about any of these.
 */
function changeWords(home: SavedHome): string[] {
  return home.changes.flatMap((change) => {
    if (change.kind === 'rent_down') {
      return [c.rentDown(formatRent(change.toCents), formatRent(change.fromCents))];
    }
    if (change.kind === 'new_viewings') return [c.newViewings];
    return [];
  });
}

/** One saved home: as search shows it while it's live; marked once it's let or gone. */
function SavedCard({ home }: { home: SavedHome }) {
  if (home.state === 'live') {
    const facts = home.home.home;
    const words = cardWords({
      ...facts,
      rentCents: facts.monthlyRentCents,
      liveAt: home.home.liveAt,
      listerName: cardListerName(home.home.lister),
    });
    const line = words.line;
    return (
      <HomeCard
        href={home.home.href}
        title={words.rent.figure}
        titleNote={words.rent.per}
        facts={words.facts}
        line={words.where}
        when={words.available}
        details={changeWords(home)}
        lister={{ name: words.lister, listed: words.listed }}
        photo={home.home.photos[0] ? { src: home.home.photos[0].small, alt: '' } : null}
        action={
          <SaveHome homeRef={home.ref} label={saveLabel(line)} saved signedIn back="/saved" />
        }
      />
    );
  }
  const title = home.state === 'let' ? home.title : c.gone;
  return (
    <HomeCard
      href={homeHref(home.ref)}
      title={title}
      line={home.state === 'let' ? c.let : c.gone}
      photo={null}
      action={<SaveHome homeRef={home.ref} label={saveLabel(title)} saved signedIn back="/saved" />}
    />
  );
}
