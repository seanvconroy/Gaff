'use client';
import { Check, Eye, LockKeyhole } from 'lucide-react';
import { homePageCopy } from '@/copy/home-page';
import { mapWords, pinWords } from '@/copy/map';
import { publicLocation, type Listing } from '@/domain/lettings/private-listing';
import { publicPoint } from '@/domain/map/pin';
import type { Point } from '@/domain/places/geo';
import type { MapSettings } from '@/lib/map';
import type { PinState } from '@/server/lettings/location';
import { HomeMap } from '@/ui/HomeMap';
import { PinPicker } from '@/ui/PinPicker';
import s from './listing.module.css';

export function Location({
  v,
  map,
  pin,
  draft,
  setDraft,
  edit,
  loaded,
  failed,
  toggle,
}: {
  v: Listing;
  map: MapSettings | null;
  pin: PinState | null | undefined;
  draft?: Point;
  setDraft: (point: Point) => void;
  edit: (point: Point) => void;
  loaded: () => void;
  failed: () => void;
  toggle: () => void;
}) {
  const address = publicLocation(v);
  if (map && pin === undefined)
    return (
      <div className={s.mapLoading} role="status">
        Loading map…
      </div>
    );
  if (map && pin && draft)
    return (
      <div className={s.stack}>
        <span className={s.viewLabel}>
          <LockKeyhole size={17} aria-hidden="true" />
          Private pin adjustment
        </span>
        <PinPicker
          address={[publicLocation({ ...v, street: true }), v.address?.eircode]
            .filter(Boolean)
            .join(', ')}
          settings={map}
          point={draft}
          close={!!v.point || pin.from === 'street' || pin.from === 'pin'}
          streets={pin.streets}
          words={{
            ...mapWords,
            ...pinWords,
            label: pinWords.mapLabel,
            standIn: 'Illustrative map',
          }}
          onMove={setDraft}
          onReady={loaded}
          onFailed={failed}
        />
      </div>
    );
  const point = v.point ?? pin?.point;
  const words = homePageCopy.map;
  return (
    <div className={s.stack}>
      <div className={s.between}>
        <span className={s.viewLabel}>
          <Eye size={18} aria-hidden="true" />
          Renter preview
        </span>
        {point && pin && map && (
          <button className={s.link} type="button" onClick={() => edit(point)}>
            Check or adjust pin
          </button>
        )}
      </div>
      {map && point && pin ? (
        <HomeMap
          key={String(v.street)}
          settings={map}
          streets={pin.streets}
          point={v.street ? point : publicPoint(point, 'private_landlord')}
          approximate={!v.street}
          previewAddress={address}
          words={{ ...words, label: words.label(address) }}
          onReady={loaded}
          onFailure={failed}
        />
      ) : (
        <div className={s.stack}>
          <strong>{address}</strong>
          <p role="status">
            The map couldn’t load.{' '}
            {v.street
              ? 'Reload to confirm the pin or turn off exact location.'
              : 'Only the area will be shown.'}
          </p>
          <button className={s.link} onClick={() => window.location.reload()}>
            Reload map
          </button>
        </div>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={v.street}
        aria-labelledby="share-label"
        aria-describedby="share-help"
        className={s.shareLocation}
        onClick={toggle}
      >
        <span>
          <span id="share-label">Show exact location</span>
          <small id="share-help">
            {v.street
              ? 'Anyone can see the street address and map pin.'
              : 'Renters get the address when their viewing is confirmed.'}
          </small>
        </span>
        <span className={s.track} aria-hidden="true">
          <span>{v.street && <Check size={16} />}</span>
        </span>
      </button>
    </div>
  );
}
