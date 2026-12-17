'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, MapPin, Pencil, Search, X } from 'lucide-react';
import type { Listing } from '@/domain/lettings/private-listing';
import { addressCase, formattedAddress, type AddressInput } from '@/domain/lettings/irish-address';
import { counties, normaliseEircode } from '@/domain/lettings/new-letting';
import s from './listing.module.css';

type Choice = {
  title: string;
  link?: string;
  address?: Listing['address'];
  prefill?: AddressInput;
};
type ResponseData = { choices?: Choice[]; address?: Listing['address']; token?: string };
type Props = { value: Listing; change: (patch: Partial<Listing>) => void };

export function Address({ value, change }: Props) {
  const fields = value.addressInput ?? value.address;
  if (!fields) return <SearchAddress value={value} change={change} />;
  function edit(patch: Partial<AddressInput>) {
    change({ addressInput: { ...fields!, ...patch } });
  }
  function field(
    key: 'addressLine1' | 'area' | 'eircode',
    label: string,
    max: number,
    autocomplete: string,
  ) {
    return (
      <label className={s.addressField}>
        <span>{label}</span>
        <input
          name={key}
          type="text"
          maxLength={max}
          autoComplete={autocomplete}
          required
          value={
            key === 'addressLine1'
              ? [fields?.addressLine1, fields?.addressLine2].filter(Boolean).join(', ')
              : (fields?.[key] ?? '')
          }
          onChange={(e) =>
            edit(
              key === 'addressLine1'
                ? { addressLine1: e.target.value, addressLine2: undefined }
                : { [key]: e.target.value },
            )
          }
          onBlur={
            key === 'eircode'
              ? (e) => {
                  const code = normaliseEircode(e.target.value);
                  if (code && code !== e.target.value) edit({ eircode: code });
                }
              : undefined
          }
        />
      </label>
    );
  }
  return (
    <div className={s.stack}>
      <div className={s.addressGroup}>
        <div className={s.addressField}>
          <span>Country</span>Ireland
        </div>
      </div>
      <div className={s.addressGroup}>
        {field('addressLine1', 'Street address', 120, 'address-line1')}
        {field('area', 'City or town', 80, 'address-level2')}
        <label className={s.addressField}>
          <span>County</span>
          <select
            required
            name="county"
            autoComplete="address-level1"
            value={fields.county}
            onChange={(e) => edit({ county: e.target.value })}
          >
            <option value="">Select a county</option>
            {counties.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <ChevronDown size={20} aria-hidden="true" />
        </label>
        {field('eircode', 'Eircode', 12, 'postal-code')}
      </div>
      <p>Your Eircode stays private.</p>
    </div>
  );
}

function suggestionLabel(title: string, query: string) {
  const parts = title
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const code = normaliseEircode(parts.at(-1) ?? '');
  if (code) parts.pop();
  const byCode = code && normaliseEircode(query) === code;
  const lines = parts.map(addressCase);
  const first = byCode ? code : lines.shift() || code || title;
  const secondary = [...lines, ...(code && !byCode ? [code] : [])];
  if (!secondary.some((line) => line.toLowerCase() === 'ireland')) secondary.push('Ireland');
  return (
    <span>
      {first}
      <small>{secondary.join(', ')}</small>
    </span>
  );
}

function SearchAddress({ value, change }: Props) {
  const [options, setOptions] = useState<Choice[]>([]);
  const [notice, setNotice] = useState('');
  const [active, setActive] = useState(-1);
  const [link, setLink] = useState('');
  const token = useRef('');
  const input = useRef<HTMLInputElement>(null);
  const query = value.query ?? '';
  const onChange = useRef(change);
  useEffect(() => {
    onChange.current = change;
  });
  useEffect(() => {
    if (query.trim().length < 3) return;
    const abort = new AbortController();
    const timer = setTimeout(
      async () => {
        setNotice('Searching…');
        try {
          const response = await fetch('/api/lettings/capture', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query, token: token.current, link }),
            signal: abort.signal,
          });
          if (!response.ok) throw Error();
          const data: ResponseData = await response.json();
          if (abort.signal.aborted) return;
          if (data.token) token.current = data.token;
          if (data.address) {
            onChange.current({ addressInput: formattedAddress(data.address) });
          } else {
            setOptions(data.choices ?? []);
            setNotice(
              data.choices?.length
                ? ''
                : 'No matches. Try adding the town or enter your address manually.',
            );
          }
        } catch {
          if (!abort.signal.aborted) {
            token.current = '';
            setNotice(
              link
                ? 'We couldn’t retrieve this address. Try again or enter it manually.'
                : 'Address search is unavailable. You can enter your address manually.',
            );
          }
        }
      },
      link ? 0 : 200,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, link]);

  function reset() {
    setActive(-1);
    setOptions([]);
    setNotice('');
    setLink('');
  }
  function pick(option: Choice) {
    reset();
    if (option.link) setLink(option.link);
    else if (option.prefill || option.address)
      change({ addressInput: option.prefill ?? option.address });
  }
  return (
    <div className={s.addressSearch}>
      <div className={s.search}>
        <Search size={20} aria-hidden="true" />
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-label="Eircode or address"
          aria-expanded={options.length > 0}
          aria-controls="addresses"
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? 'addr-' + active : undefined}
          autoComplete="off"
          maxLength={180}
          placeholder="Enter an Eircode or address"
          value={query}
          onChange={(e) => {
            reset();
            change({ query: e.target.value });
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') reset();
            if (!options.length) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              const next =
                e.key === 'ArrowDown'
                  ? (active + 1) % options.length
                  : active <= 0
                    ? options.length - 1
                    : active - 1;
              setActive(next);
              document.getElementById('addr-' + next)?.scrollIntoView({ block: 'nearest' });
            }
            if (e.key === 'Enter' && options[active]) {
              e.preventDefault();
              pick(options[active]);
            }
          }}
        />
        {query && (
          <button
            aria-label="Clear address"
            onClick={() => {
              reset();
              change({ query: '' });
              input.current?.focus();
            }}
          >
            <X size={19} />
          </button>
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
      {options.length > 0 && <small>Suggested</small>}
      <div
        role="listbox"
        aria-label="Addresses"
        id="addresses"
        hidden={!options.length}
        className={s.suggestions}
      >
        {options.map((o, i) => (
          <button
            id={'addr-' + i}
            key={i}
            className={s.option}
            role="option"
            aria-selected={active === i}
            onClick={() => pick(o)}
          >
            <MapPin size={22} aria-hidden="true" />
            {suggestionLabel(o.title, query)}
          </button>
        ))}
      </div>
      <button
        className={s.option}
        type="button"
        onClick={() => {
          const code = normaliseEircode(query);
          change({
            addressInput: {
              addressLine1: code ? '' : query.trim().slice(0, 120),
              area: '',
              county: '',
              eircode: code ?? undefined,
            },
          });
        }}
      >
        <Pencil size={20} aria-hidden="true" />
        Enter address manually
      </button>
    </div>
  );
}
