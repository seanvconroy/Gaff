import { ExternalLink } from 'lucide-react';
import { homePageCopy } from '@/copy/home-page';
import { availableFrom, cardFacts } from '@/copy/search';
import { tidyPhone } from '@/domain/organisations/phone';
import { bedroomTypes, tourLink } from '@/domain/lettings/more-facts';
import { videoTour } from '@/domain/lettings/video-tour';
import { type Listing, deposit, publicLocation, rooms } from '@/domain/lettings/private-listing';
import { furnishing, parseEuroToCents, propertyTypes } from '@/domain/lettings/new-letting';
import { describeStay } from '@/domain/criteria/criteria';
import { publicPoint } from '@/domain/map/pin';
import { formatEuro, formatRent } from '@/lib/format';
import type { MapSettings } from '@/lib/map';
import type { PinState } from '@/server/lettings/location';
import { BerBadge } from '@/ui/BerBadge';
import { HomeMap } from '@/ui/HomeMap';
import type { UploadedPhoto } from '@/ui/PhotoUploader';
import { featureNames } from './Fields';
import s from './listing.module.css';

export function Review({
  v,
  photos,
  edit,
  today,
  map,
  pin,
  failed,
}: {
  v: Listing;
  photos: UploadedPhoto[];
  edit: (step: number) => void;
  today: string;
  map: MapSettings | null;
  pin: PinState | null | undefined;
  failed: () => void;
}) {
  const tour = tourLink({ tourUrl: videoTour(v.tourUrl) });
  const title = publicLocation(v);
  const exact = v.street && v.locationConfirmed;
  const facts = cardFacts({ propertyType: v.type!, bedrooms: rooms(v), bathrooms: v.bathrooms });
  const amount = deposit(v);
  const action = (step: number, label: string) => (
    <button
      type="button"
      className={s.link}
      aria-label={'Edit ' + label}
      onClick={() => edit(step)}
    >
      Edit
    </button>
  );
  const row = (step: number, label: string, content: string) => (
    <div className={s.reviewRow}>
      <div>
        <strong>{label}</strong>
        <p>{content}</p>
      </div>
      {action(step, label)}
    </div>
  );
  const section = (step: number, label: string, editLabel = label) => (
    <div className={s.between}>
      <h2 className="type-title">{label}</h2>
      {action(step, editLabel)}
    </div>
  );
  return (
    <div className={s.review}>
      <section>
        {section(8, tour ? 'Photos and video' : 'Photos')}
        <button
          type="button"
          className={s.collage}
          onClick={() => edit(8)}
          aria-label="Arrange photos"
        >
          {photos.slice(0, 3).map((photo, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={photo.id} src={photo.href} alt={i === 0 ? 'Cover photo' : 'Property photo'} />
          ))}
        </button>
        {tour ? (
          <a href={tour.href} target="_blank" rel="noopener noreferrer" className={s.link}>
            {homePageCopy.tour(tour.host)} <ExternalLink size={16} aria-hidden="true" />
            <span className="visually-hidden">{homePageCopy.opensElsewhere}</span>
          </a>
        ) : (
          <button type="button" className={s.link} onClick={() => edit(8)}>
            Add video tour
          </button>
        )}
      </section>
      <section>
        <h2 className="type-title">{title}</h2>
        <div className={s.between}>
          <div>
            <strong>{formatRent(parseEuroToCents(v.rent)!)}</strong>
            <p>{amount ? formatEuro(amount) + ' deposit' : 'No deposit'}</p>
          </div>
          {action(11, 'rent and deposit')}
        </div>
        <div className={s.between}>
          <span>{facts}</span>
          {action(0, 'property type')}
        </div>
        <div className={s.between}>
          <div className={s.rating}>
            <BerBadge rating={v.rating!} />
            {v.berNumber && v.rating !== 'exempt' && (
              <span>{homePageCopy.berNumber(v.berNumber)}</span>
            )}
          </div>
          {action(7, 'BER')}
        </div>
      </section>
      <section>
        <h2 className="type-title">{homePageCopy.lettingDetails}</h2>
        {row(
          12,
          'Availability',
          availableFrom(v.available, today) +
            ' · ' +
            (v.lease ? 'Minimum lease of ' + describeStay(v.lease) : 'No minimum lease'),
        )}
        {row(5, 'Furnishing', furnishing[v.furnishing!])}
        {row(
          4,
          'Rooms',
          [
            v.type === 'studio' ? propertyTypes.studio : bedroomTypes(v),
            v.bathrooms + (v.bathrooms === 1 ? ' bathroom' : ' bathrooms'),
          ].join(' · '),
        )}
      </section>
      <section>
        {section(10, homePageCopy.about, 'Description')}
        <p className={s.description}>{v.description}</p>
      </section>
      <section>
        {section(6, homePageCopy.features, 'Features')}
        <p>
          {[
            ...featureNames(v),
            v.pets === false ? 'No pets' : '',
            v.smoking === false ? 'No smoking indoors' : '',
          ]
            .filter(Boolean)
            .join(' · ') || 'None selected'}
        </p>
      </section>
      <section>
        {section(1, 'Location', 'Public location')}
        <div className={s.between}>
          <p>{exact ? 'Exact location' : 'Area only'}</p>
          <button type="button" className={s.link} onClick={() => edit(2)}>
            Change visibility
          </button>
        </div>
        {map && v.point && pin !== null && (
          <HomeMap
            key={map.provider}
            settings={map}
            point={exact ? v.point : publicPoint(v.point, 'private_landlord')}
            streets={pin?.streets ?? []}
            approximate={!exact}
            onFailure={failed}
            words={{ ...homePageCopy.map, label: homePageCopy.map.label(title) }}
          />
        )}
      </section>
      <section>
        {section(13, 'Enquiries')}
        <p>{v.showPhone ? 'Through Gaff and by phone · ' + tidyPhone(v.phone) : 'Through Gaff'}</p>
      </section>
    </div>
  );
}
