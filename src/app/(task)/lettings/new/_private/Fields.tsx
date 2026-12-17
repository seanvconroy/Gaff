'use client';
import {
  House,
  Building2,
  DoorOpen,
  Sofa,
  Armchair,
  Box,
  Check,
  Plus,
  Minus,
  CarFront,
  WashingMachine,
  Droplets,
  Wifi,
  Trees,
  Fence,
  ArrowUpDown,
  Utensils,
  MapPin,
  Map,
  Mail,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { minimumStays, describeStay } from '@/domain/criteria/criteria';
import {
  facilities,
  scales,
  publicLocation,
  type Listing,
} from '@/domain/lettings/private-listing';
import { furnishing } from '@/domain/lettings/new-letting';
import { PinPicker } from '@/ui/PinPicker';
import type { MapSettings } from '@/lib/map';
import type { PinState } from '@/server/lettings/location';
import { mapWords, pinWords } from '@/copy/map';
import { Address } from './Address';
import s from './listing.module.css';

export type Profile = {
  name: string;
  email: string;
  phone: string;
  verified: boolean;
  check?: string;
};
const features: Record<(typeof facilities)[number], [string, LucideIcon]> = {
  parking: ['Parking', CarFront],
  washing_machine: ['Washing machine', WashingMachine],
  dryer: ['Tumble dryer', Droplets],
  dishwasher: ['Dishwasher', Utensils],
  broadband: ['Broadband', Wifi],
  garden: ['Garden', Trees],
  balcony: ['Balcony', Fence],
  lift: ['Lift', ArrowUpDown],
};
export const featureNames = (v: Listing) => v.facilities.map((key) => features[key][0]);
function Tile({
  icon: Icon,
  label,
  active,
  click,
  detail,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
  click: () => void;
  detail?: string;
}) {
  return (
    <button aria-pressed={active} className={detail ? s.row : s.tile} onClick={click}>
      <Icon size={detail ? 26 : 32} strokeWidth={1.55} aria-hidden="true" />
      <span>
        {label}
        {detail && <small>{detail}</small>}
      </span>
      {active && <Check className={s.check} size={19} aria-hidden="true" />}
    </button>
  );
}
function Choice({
  active,
  children,
  click,
}: {
  active: boolean;
  children: ReactNode;
  click: () => void;
}) {
  return (
    <button className={s.chip} aria-pressed={active} onClick={click}>
      {children}
    </button>
  );
}
function Amount({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
}) {
  return (
    <label className={s.field}>
      {label}
      <span className={s.money}>
        €
        <input
          inputMode="decimal"
          maxLength={14}
          placeholder="0"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </span>
    </label>
  );
}
export function Fields({
  v,
  change,
  dates,
  profile,
  map,
  pin,
  generate,
  thinking,
}: {
  v: Listing;
  change: (p: Partial<Listing>) => void;
  dates: { today: string; inAYear: string };
  profile: Profile;
  map: MapSettings | null;
  pin: PinState | null;
  generate: () => void;
  thinking: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [calendar, setCalendar] = useState(v.available !== '' && v.available !== dates.today);
  switch (v.step) {
    case 0:
      return (
        <div className={s.grid}>
          {(
            [
              ['house', 'House', House],
              ['apartment', 'Apartment', Building2],
              ['studio', 'Studio', DoorOpen],
            ] as const
          ).map(([type, label, icon]) => (
            <Tile
              key={type}
              icon={icon}
              label={label}
              active={v.type === type}
              click={() => change({ type })}
            />
          ))}
        </div>
      );
    case 1:
      return <Address value={v} change={change} />;
    case 2:
      return (
        <div className={s.stack}>
          <div className={s.row}>
            <MapPin />
            <span>
              {v.address?.addressLine1}
              <small>
                {[
                  v.address?.addressLine2,
                  publicLocation({ ...v, street: false }),
                  v.address?.eircode,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </small>
            </span>
          </div>
          {pin && map && !failed && (
            <>
              <PinPicker
                settings={map}
                point={v.point ?? pin.point}
                close={pin.from === 'street' || pin.from === 'pin'}
                streets={pin.streets}
                words={{
                  ...mapWords,
                  ...pinWords,
                  label: pinWords.mapLabel,
                  standIn: 'Illustrative map',
                }}
                onMove={(point) => change({ point })}
                onFailed={() => setFailed(true)}
              />
              <p>Move the pin if needed. Renters see an approximate location.</p>
            </>
          )}
          {failed && <p role="status">The map couldn’t load. Check the address above.</p>}
        </div>
      );
    case 3:
      return (
        <div className={s.stack}>
          <Tile
            icon={Map}
            label="Area only"
            detail={publicLocation({ ...v, street: false })}
            active={!v.street}
            click={() => change({ street: false })}
          />
          <Tile
            icon={MapPin}
            label="Full address"
            detail={publicLocation({ ...v, street: true })}
            active={v.street}
            click={() => change({ street: true })}
          />
          <p>Your Eircode stays private. The map shows an approximate location for both options.</p>
        </div>
      );
    case 4:
      return (
        <div>
          {(
            [
              ['single', 'Single bedrooms'],
              ['double', 'Double bedrooms'],
              ['twin', 'Twin bedrooms'],
              ['bathrooms', 'Bathrooms'],
            ] as const
          ).map(([key, label]) =>
            v.type === 'studio' && key !== 'bathrooms' ? null : (
              <div className={s.counter} key={key}>
                <span>{label}</span>
                <button
                  aria-label={'Remove ' + label}
                  disabled={v[key] <= (key === 'bathrooms' ? 1 : 0)}
                  onClick={() => change({ [key]: v[key] - 1 })}
                >
                  <Minus size={18} />
                </button>
                <strong aria-live="polite">{v[key]}</strong>
                <button
                  aria-label={'Add ' + label}
                  disabled={v[key] >= 10}
                  onClick={() => change({ [key]: v[key] + 1 })}
                >
                  <Plus size={18} />
                </button>
              </div>
            ),
          )}
        </div>
      );
    case 5:
      return (
        <div className={s.grid}>
          {(['furnished', 'part_furnished', 'unfurnished'] as const).map((key, i) => (
            <Tile
              key={key}
              label={furnishing[key]}
              icon={[Sofa, Armchair, Box][i]!}
              active={v.furnishing === key}
              click={() => change({ furnishing: key })}
            />
          ))}
        </div>
      );
    case 6:
      return (
        <div className={s.stack}>
          <div className={s.features}>
            {facilities.map((k) => (
              <Tile
                key={k}
                label={features[k][0]}
                icon={features[k][1]}
                active={v.facilities.includes(k)}
                click={() =>
                  change({
                    facilities: v.facilities.includes(k)
                      ? v.facilities.filter((a) => a !== k)
                      : [...v.facilities, k],
                  })
                }
              />
            ))}
          </div>
          <h2 className="type-heading">House rules</h2>
          {(['pets', 'smoking'] as const).map((k) => (
            <div
              role="group"
              aria-label={k === 'pets' ? 'Pets' : 'Smoking indoors'}
              className={s.policy}
              key={k}
            >
              <span>{k === 'pets' ? 'Pets' : 'Smoking indoors'}</span>
              <Choice active={v[k] === true} click={() => change({ [k]: true })}>
                Allowed
              </Choice>
              <Choice active={v[k] === false} click={() => change({ [k]: false })}>
                Not allowed
              </Choice>
            </div>
          ))}
        </div>
      );
    case 7:
      return (
        <div className={s.stack}>
          <h2 className="type-heading">When was the BER certificate issued?</h2>
          <div className={s.choices}>
            {(['previous', 'current', 'exempt'] as const).map((scale, i) => (
              <Choice
                key={scale}
                active={v.scale === scale}
                click={() => {
                  if (v.scale !== scale) change({ scale, rating: undefined });
                }}
              >
                {['Before 24 May 2026', 'On or after 24 May 2026', 'BER exempt'][i]}
              </Choice>
            ))}
          </div>
          {v.scale && v.scale !== 'exempt' && (
            <>
              <div className={s.choices} aria-label="BER rating" role="group">
                {scales[v.scale].map((rating) => (
                  <Choice
                    key={rating}
                    active={v.rating === rating}
                    click={() => change({ rating })}
                  >
                    {rating}
                  </Choice>
                ))}
              </div>
              <label className={s.field}>
                BER number (optional)
                <input
                  inputMode="numeric"
                  placeholder="9 digits"
                  value={v.berNumber}
                  maxLength={9}
                  onChange={(e) => change({ berNumber: e.target.value.replace(/\D/g, '') })}
                />
              </label>
            </>
          )}
        </div>
      );
    case 10:
      return (
        <div className={s.stack}>
          <textarea
            aria-label="Property description"
            maxLength={4000}
            placeholder="Describe the home, its layout and the local area."
            value={v.description}
            onChange={(e) => change({ description: e.target.value, mark: undefined })}
          />
          <div className={s.between}>
            <button className={s.chip} disabled={thinking} onClick={generate}>
              <Sparkles size={18} />
              {thinking ? 'Drafting…' : v.description ? 'Redraft with AI' : 'Draft with AI'}
            </button>
            <small>{v.description.length}/4,000</small>
          </div>
          <p>
            {v.mark
              ? 'Drafted by AI. Check the details before publishing.'
              : 'Describe the property and avoid preferences about who should apply.'}
          </p>
        </div>
      );
    case 11:
      return (
        <div className={s.stack}>
          <Amount label="Monthly rent" value={v.rent} onChange={(rent) => change({ rent })} />
          <p>
            <a
              target="_blank"
              rel="noopener noreferrer"
              href="https://rtb.ie/renting/setting-and-reviewing-private-rents/"
            >
              Check the RTB rent-setting rules
            </a>
          </p>
          <h2 className="type-heading">Deposit</h2>
          <div className={s.choices}>
            {(['month', 'none', 'custom'] as const).map((deposit, i) => (
              <Choice
                key={deposit}
                active={deposit === v.deposit}
                click={() => change({ deposit })}
              >
                {['One month’s rent', 'No deposit', 'Other amount'][i]}
              </Choice>
            ))}
          </div>
          {v.deposit === 'custom' && (
            <Amount
              label="Deposit amount"
              value={v.amount}
              onChange={(amount) => change({ amount })}
            />
          )}
        </div>
      );
    case 12:
      return (
        <div className={s.stack}>
          <div className={s.choices}>
            <Choice
              active={v.available === dates.today && !calendar}
              click={() => {
                setCalendar(false);
                change({ available: dates.today });
              }}
            >
              Immediately
            </Choice>
            <Choice
              active={calendar}
              click={() => {
                setCalendar(true);
                if (v.available === dates.today) change({ available: '' });
              }}
            >
              Choose a date
            </Choice>
          </div>
          {calendar && (
            <label className={s.field}>
              Available from
              <input
                type="date"
                min={dates.today}
                max={dates.inAYear}
                value={v.available}
                onChange={(e) => change({ available: e.target.value })}
              />
            </label>
          )}
          <h2 className="type-heading">Minimum lease</h2>
          <div className={s.choices}>
            <Choice active={!v.lease} click={() => change({ lease: 0 })}>
              No minimum
            </Choice>
            {minimumStays.map((lease) => (
              <Choice key={lease} active={v.lease === lease} click={() => change({ lease })}>
                {describeStay(lease).replace('a year', '1 year')}
              </Choice>
            ))}
          </div>
        </div>
      );
    case 13:
      return (
        <div className={s.stack}>
          <div className={s.row}>
            <Mail />
            <span>
              {profile.name}
              <small>{profile.email}</small>
            </span>
          </div>
          <p>Enquiries come through Gaff. Your email stays private.</p>
          <label className={s.policy}>
            Show my phone number on this listing
            <input
              type="checkbox"
              checked={v.showPhone}
              onChange={(e) => change({ showPhone: e.target.checked })}
            />
          </label>
          {v.showPhone &&
            (profile.phone ? (
              <p>
                {profile.phone} ·{' '}
                <a href="/profile" target="_blank" rel="noreferrer">
                  Edit in profile
                </a>
              </p>
            ) : (
              <label className={s.field}>
                Phone number
                <input
                  type="tel"
                  autoComplete="tel"
                  maxLength={32}
                  value={v.phone}
                  onChange={(e) => change({ phone: e.target.value })}
                />
                <small>Saved to your profile when you publish.</small>
              </label>
            ))}
        </div>
      );
    default:
      return null;
  }
}
