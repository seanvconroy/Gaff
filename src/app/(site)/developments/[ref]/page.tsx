import { Flag } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { developmentCopy } from '@/copy/developments';
import { homePageCopy } from '@/copy/home-page';
import { legalCopy, legalLinks } from '@/copy/legal';
import { availableFrom } from '@/copy/search';
import { developmentFacts, developmentHref } from '@/domain/developments/development';
import { homePageRobots, reportHref } from '@/domain/homes/home-page';
import { parkingOptions } from '@/domain/lettings/new-letting';
import { env } from '@/lib/env';
import { formatRent, irishToday } from '@/lib/format';
import { mapSettings } from '@/lib/map';
import { currentPerson } from '@/server/context/current-person';
import { publicDevelopmentPage } from '@/server/developments/public';
import { streetsRound } from '@/server/lettings/location';
import { ActionCard } from '@/ui/ActionCard';
import { BerBadge } from '@/ui/BerBadge';
import { Features } from '@/ui/Features';
import { Gallery } from '@/ui/Gallery';
import { HomeMap } from '@/ui/HomeMap';
import { Lister } from '@/ui/Lister';
import { ShareButton } from '@/ui/ShareButton';
import { ShowMore } from '@/ui/ShowMore';
import styles from '../../_homes/home-page.module.css';
import { TypeCards } from '../../_homes/TypeCards';

const copy = developmentCopy.public;

type Params = { params: Promise<{ ref: string }> };

/**
 * M75: a sharing preview. Not indexed yet: robots.txt and the sitemap name homes' and places'
 * pages only (M111), so a development's page waits for them to name it too.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const page = await publicDevelopmentPage((await params).ref);
  if (!page) return { title: copy.notAvailable.title };
  const href = developmentHref(page.ref);
  const description = `${copy.homesAvailable(page.free)} · ${page.area}`;
  return {
    metadataBase: new URL(env().APP_URL),
    title: `${page.name}, ${page.area}`,
    description,
    alternates: { canonical: href },
    robots: homePageRobots({ live: false, searchIndexing: env().SEARCH_INDEXING === 'on' }),
    openGraph: {
      type: 'website',
      siteName: 'Gaff',
      url: href,
      title: page.name,
      description,
      ...(page.photos[0] ? { images: [{ url: page.photos[0].preview, alt: '' }] } : {}),
    },
  };
}

/**
 * M75 (BA-15), Q87: a development's page, open to anyone. It is a home's page with one block
 * changed: the same photos, head, map and lister, and where a home has its letting details, a
 * development has "Choose a home": its types, a card each, with the homes available in each,
 * every one opening its own page, where it is enquired about. Made from the homes that have
 * pages of their own, so a let home drops out as it does everywhere. Nothing about any person.
 */
export default async function DevelopmentPage({ params }: Params) {
  const [page, person] = await Promise.all([
    publicDevelopmentPage((await params).ref),
    currentPerson(),
  ]);
  if (!page) notFound();
  const { lister, logo, phone } = page;
  const parking = parkingOptions[page.parking as keyof typeof parkingOptions];
  const description = (page.description ?? '')
    .split(/\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const settings = mapSettings();
  const streets =
    settings?.provider === 'static' && page.point ? await streetsRound(page.point) : [];
  const call = phone
    ? { label: homePageCopy.call(phone), href: `tel:${phone.replace(/[^\d+]/g, '')}` }
    : null;
  const title = `${page.name}, ${page.area}`;
  // A report is about a listing: the first home here stands for the development's.
  const first = page.types[0]?.homes[0];
  return (
    <article className={`${styles.page} ${styles.withBar}`} aria-labelledby="development-title">
      {page.photos.length > 0 ? (
        <Gallery
          photos={page.photos}
          label={page.name}
          actions={
            <ShareButton
              label={homePageCopy.share(page.name)}
              title={title}
              copied={homePageCopy.linkCopied}
            />
          }
        />
      ) : null}
      <div className={styles.columns}>
        <div className={styles.content}>
          <header className={styles.head}>
            <h1 id="development-title" className={styles.title}>
              {title}
            </h1>
            <p className={styles.facts}>{developmentFacts(page.types)}</p>
            <div className={styles.meta}>
              {page.ber ? <BerBadge rating={page.ber.from} to={page.ber.to} /> : null}
              <p className={styles.muted}>
                {copy.homesAvailable(page.free)} · {availableFrom(page.availableFrom, irishToday())}
              </p>
            </div>
          </header>

          <section id="homes" className={styles.block} aria-labelledby="homes-heading">
            <h2 id="homes-heading" className={styles.heading}>
              {copy.choose}
            </h2>
            <TypeCards types={page.types} />
          </section>

          {description.length > 0 ? (
            <section className={styles.block} aria-labelledby="about">
              <h2 id="about" className={styles.heading}>
                {copy.about}
              </h2>
              <ShowMore
                paragraphs={description}
                more={homePageCopy.showMore}
                less={homePageCopy.showLess}
              />
            </section>
          ) : null}

          {parking ? (
            <section className={styles.block} aria-labelledby="features">
              <h2 id="features" className={styles.heading}>
                {homePageCopy.features}
              </h2>
              <Features
                items={[{ kind: 'parking', text: parking }]}
                title={homePageCopy.features}
                showAll=""
              />
            </section>
          ) : null}

          {settings && page.point ? (
            <section className={styles.block} aria-labelledby="where">
              <h2 id="where" className={styles.heading}>
                {homePageCopy.where}
              </h2>
              <HomeMap
                settings={settings}
                point={page.point}
                approximate={false}
                streets={streets}
                words={{ ...homePageCopy.map, label: homePageCopy.map.label(page.name) }}
              />
            </section>
          ) : null}

          <section id="let-by" className={styles.block} aria-labelledby="let-by-heading">
            <h2 id="let-by-heading" className={styles.heading}>
              {copy.letBy}
            </h2>
            <Lister
              name={lister.name}
              logo={logo}
              line={
                lister.kind === 'agency' && lister.licence
                  ? homePageCopy.licence(lister.licence)
                  : null
              }
              call={call}
            />
          </section>
        </div>

        <ActionCard
          price={copy.from(formatRent(page.fromRentCents))}
          logo={logo}
          action={{ href: '#homes', label: copy.seeHomes }}
          call={call}
          by={{ label: homePageCopy.letByName(lister.name), href: '#let-by' }}
          aboveTabBar={person !== null}
          room={false}
        />
      </div>
      <div className={styles.report}>
        {first ? (
          <Link href={reportHref(first.ref)} className={styles.reportLink}>
            <Flag size={20} strokeWidth={1.75} aria-hidden="true" />
            {homePageCopy.report}
          </Link>
        ) : null}
        <nav aria-label={legalCopy.footer}>
          <ul className={styles.legal}>
            {legalLinks.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={styles.reportLink}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </article>
  );
}
