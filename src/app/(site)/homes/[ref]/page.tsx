import { CirclePlay, ExternalLink, Flag } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache, type ReactNode } from 'react';
import { answersBesideDetails } from '@/copy/fit';
import { availableFrom, cardFacts, cardListed } from '@/copy/search';
import { developmentCopy } from '@/copy/developments';
import { homePageCopy as copy } from '@/copy/home-page';
import { legalCopy, legalLinks } from '@/copy/legal';
import { developmentFacts, developmentHref } from '@/domain/developments/development';
import { questionsFor } from '@/domain/criteria/criteria';
import { answersToOffer } from '@/domain/profile/offer-back';
import { savedCopy } from '@/copy/saved';
import {
  FEATURES_SHOWN,
  homeDescription,
  homeFeatures,
  homeFloorArea,
  homeLettingPairs,
  homeHref,
  homesInHref,
  homePageRobots,
  homeTitle,
  reportHref,
  sharePreview,
} from '@/domain/homes/home-page';
import { tourLink } from '@/domain/lettings/more-facts';
import { filtersFromParams } from '@/domain/search/filters';
import { placePageName, placePath } from '@/domain/search/place-pages';
import { homeStructuredData, jsonForScript } from '@/domain/search/structured-data';
import { askHref } from '@/domain/search/links';
import { env } from '@/lib/env';
import { formatRent, irishToday } from '@/lib/format';
import { type MapSettings, mapSettings } from '@/lib/map';
import { readRenterProfile } from '@/server/accounts/renter-profile';
import { currentPerson } from '@/server/context/current-person';
import { type PublicDevelopment, publicDevelopmentPage } from '@/server/developments/public';
import { type PublicHome, type PublicHomePage, publicHomePage } from '@/server/homes/public-homes';
import { streetsRound } from '@/server/lettings/location';
import { savedHomeRefs } from '@/server/saved/homes';
import { similarTo, similarToLiveHome } from '@/server/search/similar';
import { ActionCard } from '@/ui/ActionCard';
import { BerBadge } from '@/ui/BerBadge';
import { ButtonLink } from '@/ui/Button';
import { DetailGrid } from '@/ui/DetailGrid';
import { Features } from '@/ui/Features';
import { Gallery } from '@/ui/Gallery';
import { DirectionsLink } from '@/ui/DirectionsLink';
import { HomeMap, type MapStreet } from '@/ui/HomeMap';
import { Lister } from '@/ui/Lister';
import { Notice } from '@/ui/Notice';
import { Outcome } from '@/ui/Outcome';
import { ShareButton } from '@/ui/ShareButton';
import { ShowMore } from '@/ui/ShowMore';
import { StatusPill } from '@/ui/StatusPill';
import { TypeCard } from '@/ui/TypeCard';
import { SaveHome } from '../../_search/Saving';
import { SimilarHomes } from '../../_search/SimilarHomes';
import styles from '../../_homes/home-page.module.css';
import { Costs, PrivateContact } from './PrivateContact';
import { ListingToolbar } from './ListingToolbar';
import s from './private.module.css';
import { PageOpened } from './PageOpened';

/** One read per request, shared by the page and its sharing preview. */
const pageFor = cache((ref: string) => publicHomePage(ref));

type Params = {
  params: Promise<{ ref: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * UX-LS-11: a sharing preview (the address, the rent and the cover photo), and a page search
 * engines may index where the deployment allows it (`SEARCH_INDEXING=on`, production only). Only
 * a live home's page is indexed; "has been let" and "not available" aren't. Nothing about any person, and the lister isn't named.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const page = await pageFor((await params).ref);
  if (page?.state !== 'live') {
    return { title: page ? copy.let.title : copy.notAvailable.title };
  }
  const robots = homePageRobots({ live: true, searchIndexing: env().SEARCH_INDEXING === 'on' });
  const { home, photos, href } = page.home;
  const preview = sharePreview(home);
  return {
    metadataBase: new URL(env().APP_URL),
    title: preview.title,
    description: preview.description,
    alternates: { canonical: href },
    robots,
    openGraph: {
      type: 'website',
      siteName: 'Gaff',
      url: href,
      title: preview.title,
      description: preview.description,
      // M43: the 1,200 px JPEG kept for link previews.
      images: [{ url: photos[0]!.preview, alt: '' }],
    },
    twitter: {
      card: 'summary_large_image',
      title: preview.title,
      description: preview.description,
    },
  };
}

/**
 * A home's public page (UX-LS-1 to UX-LS-11, section 5, "A home's page"): open to anyone, signed
 * in or not. Built from the letting through the one public query (`publicHomePage`), so it holds
 * facts about the home, Gaff's own letting details, and the lister as renters may know them;
 * nothing about any renter or owner, and nothing about who has enquired (rule 3).
 *
 * A let home says so until the scheduled job removes it (UX-LS-10). Anything else that has no
 * page (switched off, hidden, never there) is "not available" (`not-found.tsx`).
 */
export default async function HomePage({ params, searchParams }: Params) {
  const [{ ref }, query] = await Promise.all([params, searchParams]);
  const [page, person] = await Promise.all([pageFor(ref), currentPerson()]);
  if (!page) notFound();
  // WP-23: the hearts know which homes this person already saved.
  const savedRefs = person ? await savedHomeRefs(person.userId) : [];
  if (page.state === 'let') {
    // UX-LS-10, M74: it says so plainly, and offers its place's page and similar homes nearby.
    const similar = await similarTo(page.facts);
    const place = similar.place ? placePageName(similar.place) : page.place;
    return (
      <div className={styles.letPage}>
        <div className={styles.state}>
          <Outcome tone="info" title={copy.let.title} headingLevel={1}>
            <p className={styles.stateHome}>{page.title}</p>
            <p>{copy.let.text}</p>
            <div className={styles.stateAction}>
              <ButtonLink
                href={similar.place ? placePath(similar.place) : homesInHref(page.place)}
                variant="primary"
              >
                {copy.let.otherHomes(place)}
              </ButtonLink>
            </div>
          </Outcome>
        </div>
        <SimilarHomes
          id="similar-homes"
          heading={copy.similar}
          homes={similar.homes}
          signedIn={person !== null}
          savedRefs={savedRefs}
          back={homeHref(ref)}
        />
      </div>
    );
  }
  // UX-AV-3: what search carried in goes on to "Ask to view", to be confirmed there.
  const ask = askHref(ref, filtersFromParams(query));
  const saved = savedRefs.includes(ref);
  // M73: up to three live homes like it nearby, from the same public query search reads.
  const similar = await similarToLiveHome(ref);
  // BA-15: the other homes of its own development are one card on the page already.
  const unit = page.home.unit;
  const nearby = unit
    ? similar.homes.filter((home) => home.alike?.developmentRef !== unit.developmentRef)
    : similar.homes;
  // UX-MT-10: a signed-in renter's own kept answers, beside what the home is for. Read only for
  // them, through their own profile; nothing of it reaches whoever lets the home (UX-MT-14).
  const beside = person ? await keptBeside(person.userId, page.home.home.criteria) : [];
  // Q89: the map of where it is, and for the stand-in map the streets it draws.
  const settings = mapSettings();
  const map =
    settings && page.where
      ? {
          settings,
          where: page.where,
          streets: settings.provider === 'static' ? await streetsRound(page.where.point) : [],
        }
      : null;
  // BA-15: the other homes in its development, a card a type.
  const development = page.home.unit
    ? await publicDevelopmentPage(page.home.unit.developmentRef)
    : null;
  return (
    <LiveHome
      privateHome={page.privateHome}
      beside={beside}
      home={page.home}
      map={map}
      development={development}
      ask={ask}
      aboveTabBar={person !== null}
      save={
        <SaveHome
          showText={page.privateHome}
          homeRef={ref}
          label={savedCopy.heart.page}
          saved={saved}
          signedIn={person !== null}
          back={page.home.href}
        />
      }
      similar={
        nearby.length > 0 && (
          <SimilarHomes
            id="similar-homes"
            heading={copy.similar}
            homes={nearby}
            signedIn={person !== null}
            savedRefs={savedRefs}
            back={page.home.href}
            className={styles.block}
            headingClassName={styles.heading}
            beside={false}
          />
        )
      }
      structuredData={structuredDataOf(page.home)}
    />
  );
}

/**
 * M111: the page's structured data, from the same public facts it shows (src/domain/search/
 * structured-data.ts), with full web addresses, and escaped so nothing in it can end its script.
 */
function structuredDataOf(home: PublicHome): string {
  const base = env().APP_URL;
  return jsonForScript(
    homeStructuredData({
      url: new URL(home.href, base).href,
      home: home.home,
      lister: home.lister,
      imageUrls: home.photos.map((photo) => new URL(photo.src, base).href),
    }),
  );
}

/** UX-MT-10: their kept answers to what this home asks, as "You said: …" lines. */
async function keptBeside(
  userId: string,
  criteria: PublicHome['home']['criteria'],
): Promise<string[]> {
  if (!criteria) return [];
  const profile = await readRenterProfile(userId);
  if (!profile.exists) return [];
  const offered = answersToOffer(profile.answers, questionsFor(criteria), irishToday());
  return answersBesideDetails(criteria, offered);
}

/** Q89: where the home is, for the page's map. */
type HomeWhere = NonNullable<Extract<PublicHomePage, { state: 'live' }>['where']>;

function LiveHome({
  privateHome,
  beside,
  home: found,
  map,
  development,
  ask,
  aboveTabBar,
  save,
  similar,
  structuredData,
}: {
  privateHome: boolean;
  /** UX-MT-10: a signed-in renter's kept answers beside the letting details. */
  beside: readonly string[];
  home: PublicHome;
  /** Q89: the map, where the home has a pin and this copy of Gaff has a map. */
  map: { settings: MapSettings; where: HomeWhere; streets: readonly MapStreet[] } | null;
  /** BA-15: its development, for "More homes in …". Null: a home on its own. */
  development: PublicDevelopment | null;
  ask: string;
  aboveTabBar: boolean;
  /** Save (the heart), over the photos beside Share. */
  save: ReactNode;
  /** M73: similar homes nearby, before the page's foot. */
  similar: ReactNode;
  /** M111: the page's structured data, as JSON safe inside a script. */
  structuredData: string;
}) {
  const { home, photos, floorPlans, lister, logo, phone, ref, unit } = found;
  const title = homeTitle(home);
  const features = [
    ...homeFeatures(home, privateHome),
    // M40: the BER's own number, among everything else the lister said.
    ...(!privateHome && home.more?.berNumber
      ? [{ kind: 'fact' as const, text: copy.berNumber(home.more.berNumber) }]
      : []),
  ];
  const details = homeLettingPairs(home, privateHome);
  const description = homeDescription(home.description);
  const tour = tourLink(home.more ?? {});
  const closed = !found.askable;
  const call = phone
    ? { label: copy.call(phone), href: `tel:${phone.replace(/[^\d+]/g, '')}` }
    : null;
  // Its development's other homes: the lowest rent among them, and how many.
  const others = (development?.types ?? [])
    .flatMap((type) => type.homes)
    .filter((other) => other.ref !== ref);
  const actions = (
    <>
      <ShareButton
        text={privateHome ? 'Share' : undefined}
        label={copy.share(home.addressLine1)}
        title={title}
        copied={copy.linkCopied}
      />
      {save}
    </>
  );
  const video = tour ? (
    <a
      className={privateHome ? s.tour : undefined}
      href={tour.href}
      target="_blank"
      rel="noopener noreferrer nofollow"
    >
      {privateHome ? (
        <>
          <CirclePlay aria-hidden="true" size={18} />
          Video tour<span className="visually-hidden"> on {tour.host}</span>
        </>
      ) : (
        copy.tour(tour.host)
      )}
      <ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" />
      <span className="visually-hidden">{copy.opensElsewhere}</span>
    </a>
  ) : null;
  const price = { rent: home.monthlyRentCents, deposit: home.more?.listing?.depositCents };
  const location = map && (
    <section className={styles.block} aria-labelledby="where">
      <h2 id="where" className={styles.heading}>
        {copy.where}
      </h2>
      <HomeMap
        settings={map.settings}
        point={map.where.point}
        approximate={map.where.approximate}
        streets={map.streets}
        words={{ ...copy.map, label: copy.map.label(home.addressLine1) }}
      />
      {privateHome && map.where.approximate && home.more?.listing?.street === false && (
        <p className={styles.muted}>You’ll get the exact address when you book a viewing.</p>
      )}
      {!map.where.approximate && home.more?.listing?.exactPin && (
        <DirectionsLink
          variant={privateHome ? 'quiet' : 'secondary'}
          address={map.where.point.lat + ', ' + map.where.point.lng}
        >
          Get directions
        </DirectionsLink>
      )}
    </section>
  );
  return (
    <article
      className={`${styles.page} ${closed ? '' : styles.withBar}`}
      data-private-home={privateHome || undefined}
      aria-labelledby="home-title"
    >
      {/* M92: one count for the day that the page was opened. No cookies, nothing about who. */}
      <PageOpened homeRef={ref} />
      {privateHome && <ListingToolbar>{actions}</ListingToolbar>}
      <div className={privateHome ? s.media : undefined}>
        <Gallery
          photos={[
            ...photos,
            ...floorPlans.map((plan) => ({ ...plan, kind: 'floor_plan' as const })),
          ]}
          label={home.addressLine1}
          compact={privateHome}
          actions={privateHome ? undefined : actions}
          tour={privateHome ? video : undefined}
        />
      </div>
      {!privateHome && video && <p className={styles.tour}>{video}</p>}
      <div className={styles.columns}>
        <div className={styles.content}>
          {/* Q89: a home card's lines in a card's order: where, what, and when. The rent is in
              the action card, beside this on a desktop and at the foot of a phone's screen. */}
          <header className={styles.head}>
            <h1 id="home-title" className={styles.title}>
              {title}
            </h1>
            {privateHome && (
              <div className={closed ? undefined : s.mobileCosts}>
                <Costs {...price} />
              </div>
            )}
            <p className={styles.facts}>
              {[cardFacts(home), homeFloorArea(home)].filter(Boolean).join(' · ')}
            </p>
            <div className={styles.meta}>
              {!privateHome && home.berRating ? <BerBadge rating={home.berRating} /> : null}
              <p className={styles.muted}>
                {(!closed || !privateHome) && (
                  <>{availableFrom(home.availableFrom, irishToday())} · </>
                )}
                {cardListed(found.liveAt)}
              </p>
            </div>
            {privateHome && home.berRating && (
              <div className={s.energy}>
                <BerBadge rating={home.berRating} />
                {home.more?.berNumber && home.berRating !== 'exempt' && (
                  <span>{copy.berNumber(home.more.berNumber)}</span>
                )}
              </div>
            )}
            {unit ? (
              // BA-15 (M33, M75): the development it is part of.
              <p>
                <Link href={developmentHref(unit.developmentRef, unit.typeRef)}>
                  {developmentCopy.partOf(unit.developmentName)}
                </Link>
              </p>
            ) : null}
          </header>

          {closed ? (
            // UX-LP-5, M52 (BA-14): its lister has stopped taking enquiries. The page stays.
            <div className={styles.block} data-enquiries-closed="">
              <Notice tone="info" title={copy.closed.title}>
                <p>{copy.closed.text}</p>
                <p>
                  {privateHome && similar ? (
                    <a href="#similar-homes" className={styles.closedLink}>
                      See similar homes nearby
                    </a>
                  ) : (
                    <Link href="/" className={styles.closedLink}>
                      {copy.closed.otherHomes}
                    </Link>
                  )}
                </p>
              </Notice>
            </div>
          ) : null}

          {(details.length > 0 || beside.length > 0) && (
            <section className={styles.block} aria-labelledby="letting-details">
              <h2 id="letting-details" className={styles.heading}>
                {copy.lettingDetails}
              </h2>
              <DetailGrid details={details} />
              {beside.length > 0 ? (
                <div className={styles.beside} data-beside="">
                  <p className={styles.muted}>{copy.yourAnswers}</p>
                  {beside.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              ) : null}
            </section>
          )}

          {description.length > 0 ? (
            <section className={styles.block} aria-labelledby="about">
              <h2 id="about" className={styles.heading}>
                {copy.about}
              </h2>
              <ShowMore paragraphs={description} more={copy.showMore} less={copy.showLess} />
            </section>
          ) : null}

          {features.length > 0 ? (
            <section className={styles.block} aria-labelledby="features">
              <h2 id="features" className={styles.heading}>
                {copy.features}
              </h2>
              <Features
                items={features}
                shown={FEATURES_SHOWN}
                title={copy.features}
                showAll={copy.showAllFeatures(features.length) + (privateHome ? ' features' : '')}
              />
            </section>
          ) : null}

          {!privateHome && location}
          {!privateHome && (
            <section id="let-by" className={styles.block} aria-labelledby="let-by-heading">
              <h2 id="let-by-heading" className={styles.heading}>
                {copy.letBy}
              </h2>
              <Lister
                name={lister.name}
                logo={logo}
                line={
                  lister.kind === 'agency' && lister.licence ? copy.licence(lister.licence) : null
                }
                mark={
                  lister.kind === 'landlord' && lister.identityVerified ? (
                    // Q47, UX-TS-1: a private landlord's homes are public only once they've
                    // confirmed it's them, and say so beside their first name.
                    <StatusPill tone="success" large>
                      {copy.identityVerified}
                    </StatusPill>
                  ) : null
                }
                call={call}
              />
            </section>
          )}

          {unit && development && others.length > 0 ? (
            // BA-15, Q89: the rest of its development, as one card that opens it.
            <section className={styles.block} aria-labelledby="more-homes">
              <h2 id="more-homes" className={styles.heading}>
                {copy.moreHomes(unit.developmentName)}
              </h2>
              <TypeCard
                id="development"
                href={developmentHref(unit.developmentRef)}
                name={development.name}
                facts={developmentFacts(development.types)}
                from={developmentCopy.public.typeFrom(
                  Math.min(...others.map((other) => other.rentCents)),
                  others.length,
                )}
                photo={development.photos[0] ? { src: development.photos[0].small } : null}
              />
            </section>
          ) : null}
        </div>

        {closed ? null : privateHome ? (
          <PrivateContact
            {...price}
            ask={ask}
            call={call}
            name={lister.name}
            verified={lister.kind === 'landlord' && lister.identityVerified}
          />
        ) : (
          <ActionCard
            price={formatRent(home.monthlyRentCents)}
            logo={logo}
            action={{ href: ask, label: copy.enquire }}
            call={call}
            by={{ label: copy.letByName(lister.name), href: '#let-by' }}
            aboveTabBar={aboveTabBar}
            room={false}
          />
        )}
      </div>
      {privateHome && location}
      {similar}
      {/* UX-LG-9: the foot of a home's page is where someone who isn't signed in finds
          Gaff's terms, its privacy notice and its cookies page. */}
      <div className={styles.report}>
        <Link href={reportHref(ref)} className={styles.reportLink}>
          <Flag size={20} strokeWidth={1.75} aria-hidden="true" />
          {copy.report}
        </Link>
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
      <script
        type="application/ld+json"
        // M111: structured data, escaped so no text can end the script (`jsonForScript`).
        dangerouslySetInnerHTML={{ __html: structuredData }}
      />
    </article>
  );
}
