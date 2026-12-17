import { tidyPhone } from '@/domain/organisations/phone';
import { tourLink } from '@/domain/lettings/more-facts';
import { videoTour } from '@/domain/lettings/video-tour';
import {
  type Listing,
  listingTitle,
  deposit,
  publicLocation,
  rooms,
} from '@/domain/lettings/private-listing';
import { furnishing, parseEuroToCents } from '@/domain/lettings/new-letting';
import { describeStay } from '@/domain/criteria/criteria';
import { formatDateWithYear, formatEuro, formatRent } from '@/lib/format';
import type { UploadedPhoto } from '@/ui/PhotoUploader';
import { featureNames } from './Fields';
import s from './listing.module.css';

export function Review({
  v,
  photos,
  edit,
}: {
  v: Listing;
  photos: UploadedPhoto[];
  edit: (step: number) => void;
}) {
  const tour = tourLink({ tourUrl: videoTour(v.tourUrl) });
  const row = (step: number, label: string, content: string) => (
    <div className={s.reviewRow}>
      <div>
        <strong>{label}</strong>
        <p>{content}</p>
      </div>
      <button className={s.link} aria-label={'Edit ' + label} onClick={() => edit(step)}>
        Edit
      </button>
    </div>
  );
  return (
    <div className={s.review}>
      <button className={s.collage} onClick={() => edit(8)} aria-label="Edit photos">
        {photos.slice(0, 3).map((photo, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={photo.id} src={photo.href} alt={i === 0 ? 'Cover photo' : 'Property photo'} />
        ))}
      </button>
      {tour && (
        <div className={s.reviewRow}>
          <a href={tour.href} target="_blank" rel="noopener noreferrer" className={s.link}>
            Watch the tour on {tour.host}
          </a>
          <button className={s.link} aria-label="Edit video tour" onClick={() => edit(8)}>
            Edit
          </button>
        </div>
      )}
      <div className={s.between}>
        <h2 className="type-title">
          {listingTitle(v)} in {v.address?.area}
        </h2>
        <button className={s.link} onClick={() => edit(0)}>
          Edit property
        </button>
      </div>
      {row(
        11,
        formatRent(parseEuroToCents(v.rent) ?? 0),
        deposit(v) ? formatEuro(deposit(v)!) + ' deposit' : 'No deposit',
      )}
      {row(
        12,
        'Availability',
        formatDateWithYear(v.available) +
          ' · ' +
          (v.lease ? 'Minimum lease of ' + describeStay(v.lease) : 'No minimum lease'),
      )}
      {row(10, 'Description', v.description)}
      {row(1, 'Public location', publicLocation(v))}
      {row(
        4,
        'Rooms',
        (v.type === 'studio' ? 'Studio' : rooms(v) + (rooms(v) === 1 ? ' bedroom' : ' bedrooms')) +
          ' · ' +
          v.bathrooms +
          (v.bathrooms === 1 ? ' bathroom' : ' bathrooms'),
      )}
      {row(5, 'Furnishing', furnishing[v.furnishing!])}
      {row(
        6,
        'Facilities',
        [
          ...featureNames(v),
          v.pets === false ? 'No pets' : '',
          v.smoking === false ? 'No smoking indoors' : '',
        ]
          .filter(Boolean)
          .join(' · ') || 'None selected',
      )}
      {row(
        7,
        'BER',
        v.rating === 'exempt' ? 'Exempt' : [v.rating, v.berNumber].filter(Boolean).join(' · '),
      )}
      {row(
        13,
        'Enquiries',
        v.showPhone ? 'Through Gaff and by phone · ' + tidyPhone(v.phone) : 'Through Gaff',
      )}
    </div>
  );
}
