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
  Mail,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { minimumStays, describeStay } from '@/domain/criteria/criteria';
import { facilities, scales, type Listing } from '@/domain/lettings/private-listing';
import { furnishing } from '@/domain/lettings/new-letting';
import { facilityLabels } from '@/domain/lettings/facilities';
import { facilityIcons } from '@/ui/facility-icons';
import { TextField } from '@/ui/Field';
import { Address } from './Address';
import s from './listing.module.css';

export type Profile = {
  name: string;
  email: string;
  phone: string;
  verified: boolean;
  check?: string;
};
const tiles = [...facilities, 'pets', 'smoking'] as const;
type TileKey = (typeof tiles)[number];
const facilityKey = (key: TileKey) => (key === 'garden' ? 'gardenPatio' : key);
function selected(v: Listing, key: TileKey) {
  return key === 'pets' || key === 'smoking' ? v[key] === true : v.facilities.includes(key);
}
export const featureNames = (v: Listing) =>
  tiles.filter((k) => selected(v, k)).map((k) => facilityLabels[facilityKey(k)]);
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
  name,
  label,
  value,
  onChange,
}: {
  name: 'rent' | 'amount';
  label: string;
  value: string;
  onChange: (text: string) => void;
}) {
  return (
    <TextField
      name={name}
      label={
        <>
          {label}
          <span className="visually-hidden"> in euro</span>
        </>
      }
      prefix="€"
      inputMode="decimal"
      autoComplete="off"
      maxLength={14}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
export function Fields({
  v,
  change,
  dates,
  profile,
  generate,
  thinking,
  undo,
  usedPhotos,
}: {
  v: Listing;
  change: (p: Partial<Listing>) => void;
  dates: { today: string; inAYear: string };
  profile: Profile;
  generate: () => void;
  thinking: boolean;
  undo?: () => void;
  usedPhotos: boolean;
}) {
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
        <div className={s.features}>
          {tiles.map((k) => (
            <Tile
              key={k}
              label={facilityLabels[facilityKey(k)]}
              icon={facilityIcons[facilityKey(k)]}
              active={selected(v, k)}
              click={() => {
                // Removing permission returns it to unspecified. Older drafts can still have an explicit ban.
                if (k === 'pets' || k === 'smoking') change({ [k]: v[k] ? undefined : true });
                else
                  change({
                    facilities: v.facilities.includes(k)
                      ? v.facilities.filter((a) => a !== k)
                      : [...v.facilities, k],
                  });
              }}
            />
          ))}
        </div>
      );
    case 7:
      return (
        <div className={s.stack}>
          <div className={s.field} role="group" aria-labelledby="ber-issue-date">
            <span id="ber-issue-date">BER certificate issue date</span>
            <div className={s.choices}>
              {(['previous', 'current'] as const).map((scale, i) => (
                <Choice
                  key={scale}
                  active={v.scale === scale}
                  click={() => {
                    if (v.scale !== scale) change({ scale, rating: undefined });
                  }}
                >
                  {['Before 24 May 2026', 'On or after 24 May 2026'][i]}
                </Choice>
              ))}
            </div>
          </div>
          {v.scale && (
            <>
              <div className={s.field} role="group" aria-labelledby="ber-rating">
                <span id="ber-rating">BER rating</span>
                <div className={s.choices}>
                  {scales[v.scale].map((rating) => (
                    <Choice
                      key={rating}
                      active={v.rating === rating}
                      click={() =>
                        change(rating === 'exempt' ? { rating, berNumber: '' } : { rating })
                      }
                    >
                      {rating === 'exempt' ? 'BER exempt' : rating}
                    </Choice>
                  ))}
                </div>
              </div>
              {v.rating !== 'exempt' && (
                <label className={s.field}>
                  BER number (optional)
                  <input
                    className={s.berNumber}
                    inputMode="numeric"
                    placeholder="9 digits"
                    value={v.berNumber}
                    maxLength={9}
                    onChange={(e) => change({ berNumber: e.target.value.replace(/\D/g, '') })}
                  />
                </label>
              )}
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
            placeholder="Write a description or add a few notes about the layout and features."
            value={v.description}
            onChange={(e) => change({ description: e.target.value, mark: undefined })}
          />
          <div className={s.between}>
            <button className={s.chip} disabled={thinking} onClick={generate}>
              <Sparkles size={18} />
              {thinking ? 'Drafting…' : v.description.trim() ? 'Improve with AI' : 'Draft with AI'}
            </button>
            <small>{v.description.length}/4,000</small>
          </div>
          <div className={s.between}>
            <p role="status">
              {thinking
                ? 'You can start typing while you wait.'
                : v.mark
                  ? usedPhotos
                    ? 'Drafted by AI. Check the details from your photos before publishing.'
                    : 'Drafted by AI. Check the details before publishing.'
                  : 'AI uses your text and property details. Leave out personal information and the exact address.'}
            </p>
            {undo && !thinking && (
              <button className={s.link} onClick={undo}>
                Undo
              </button>
            )}
          </div>
        </div>
      );
    case 11:
      return (
        <div className={s.stack}>
          <Amount
            name="rent"
            label="Monthly rent"
            value={v.rent}
            onChange={(rent) => change({ rent })}
          />
          <div className={s.field} role="group" aria-labelledby="deposit-choice">
            <span id="deposit-choice">Deposit</span>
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
          </div>
          {v.deposit === 'custom' && (
            <Amount
              name="amount"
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
