'use client';
import { useEffect, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import type { Listing } from '@/domain/lettings/private-listing';
import s from './listing.module.css';

type Choice = { title: string; link?: string; address?: Listing['address'] };
type ResponseData = {
  choices?: Choice[];
  address?: Listing['address'];
  token?: string;
  preview?: boolean;
  sample?: Choice;
  unavailable?: boolean;
};
export function Address({
  value,
  change,
}: {
  value: Listing;
  change: (patch: Partial<Listing>) => void;
}) {
  const [options, setOptions] = useState<Choice[]>([]);
  const [sample, setSample] = useState<Choice>();
  const [previewTitle, setPreviewTitle] = useState('');
  const [notice, setNotice] = useState('');
  const [active, setActive] = useState(-1);
  const [link, setLink] = useState('');
  const token = useRef<string>('');
  const input = useRef<HTMLInputElement>(null);
  const query = value.query ?? '';
  const selected = !!value.address;
  const onChange = useRef(change);
  useEffect(() => {
    onChange.current = change;
  });
  useEffect(() => {
    if (selected || query.trim().length < 3) return;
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
          setSample(data.preview ? data.sample : undefined);
          if (data.token) token.current = data.token;
          if (data.address) {
            onChange.current({ address: data.address, point: undefined });
            setNotice('');
          } else {
            setOptions(data.choices ?? []);
            setNotice(
              data.unavailable
                ? 'Live address search is unavailable. Try again shortly.'
                : data.choices?.length
                  ? ''
                  : 'No match. Try the full Eircode or add the town.',
            );
          }
        } catch {
          if (!abort.signal.aborted) {
            token.current = '';
            setNotice(
              link
                ? 'We couldn’t confirm this address. Try searching again, or save and exit to come back later.'
                : 'Address search is unavailable. Try again shortly.',
            );
          }
        }
      },
      link ? 0 : 180,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, selected, link]);
  function reset() {
    setPreviewTitle('');
    setSample(undefined);
    setActive(-1);
    setOptions([]);
    setNotice('');
    setLink('');
  }
  function pick(option: Choice) {
    if (sample && !option.address && !option.link) {
      setOptions([]);
      setActive(-1);
      setPreviewTitle(option.title);
      return;
    }
    reset();
    if (option.address) change({ address: option.address, point: undefined, query: option.title });
    else if (option.link) setLink(option.link);
  }
  return (
    <div className={s.stack}>
      <div className={s.search}>
        <Search size={22} />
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
          value={previewTitle || query}
          onChange={(e) => {
            reset();
            change({ query: e.target.value, address: undefined, point: undefined });
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') reset();
            if (!options.length) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setActive(
                (active + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length,
              );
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
              change({ query: '', address: undefined, point: undefined });
              input.current?.focus();
            }}
          >
            <X size={19} />
          </button>
        )}
      </div>
      <div role="listbox" aria-label="Addresses" id="addresses" hidden={!options.length}>
        {options.map((o, i) => (
          <button
            id={'addr-' + i}
            key={i}
            className={s.option}
            role="option"
            aria-selected={active === i}
            onClick={() => pick(o)}
          >
            <MapPin size={20} />
            {o.title}
          </button>
        ))}
      </div>
      {notice && <p role="status">{notice}</p>}
      {sample && !selected && (
        <div>
          <p role="status">
            {previewTitle
              ? 'This address is a preview only. Use the sample address to continue testing.'
              : 'Live suggestions are for preview only.'}
          </p>
          <button type="button" className={s.link} onClick={() => pick(sample)}>
            Use sample address · {sample.address?.addressLine1}
          </button>
        </div>
      )}
      {value.address && (
        <div className={s.row}>
          <MapPin />
          <span>
            {value.address.addressLine1}
            <small>
              {[value.address.addressLine2, value.address.area, value.address.eircode]
                .filter(Boolean)
                .join(', ')}
            </small>
          </span>
        </div>
      )}
    </div>
  );
}
