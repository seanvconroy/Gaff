'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import {
  chipLabel,
  chipsOf,
  distanceCopy,
  dropWords,
  mustOptions,
  rentWords,
  searchCopy,
  withinWords,
} from '@/copy/search';
import { type DropOffer, dropped } from '@/domain/search/count';
import {
  berBands,
  type FilterKey,
  filterKeys,
  filtersFromParams,
  filtersToParams,
  LISTED_DAYS,
  MAX_PEOPLE,
  musts,
  paramNames,
  type SearchFilters,
  searchHref,
  type SearchKeep,
  searchTypes,
  wholeSearch,
  WITHIN_KM,
  writeBBox,
} from '@/domain/search/filters';
import { writeShapes } from '@/domain/search/shapes';
import { Button } from '@/ui/Button';
import { Chips } from '@/ui/Chips';
import { ChoiceGroup, SelectField, TextField } from '@/ui/Field';
import { FilterChips } from '@/ui/FilterChips';
import { DateField } from '@/ui/Pickers';
import { PlaceSearch } from '@/ui/PlaceSearch';
import { findPlaces } from './places-client';
import { rememberPlace } from './recent';
import { Sheet } from '@/ui/Sheet';
import styles from './search.module.css';

/**
 * UX-SR-3, UX-SR-17 to UX-SR-20: the chips that say what a search asks, and the controls behind
 * them. "Filters" opens every filter as an ordinary control, in the order people decide; a chip
 * opens just its own. Rent, Bedrooms and Move in are always on the bar, set or not. The sheet's
 * button says how many homes fit as each choice is made, and when none does, offers a filter to
 * drop. Pressing it makes the search's address from the controls' values alone (UX-SR-12).
 *
 * The place search asks Gaff's own place index and nothing else (./places-client.ts). The count
 * is asked of Gaff with the same values a search's address holds, and nothing else.
 */

/** What a sheet shows: every filter, or the one (or the few asked together) a chip opens. */
const panels = {
  where: ['where'],
  within: ['within'],
  box: ['box'],
  shapes: ['shapes'],
  rent: ['minRent', 'maxRent'],
  beds: ['beds', 'exactBeds'],
  baths: ['baths'],
  moveIn: ['moveIn', 'moveWhen'],
  stay: ['stay'],
  people: ['people'],
  pets: ['pets'],
  type: ['type'],
  furnished: ['furnished'],
  musts,
  ber: ['ber'],
  listed: ['listed'],
} as const satisfies Record<string, readonly FilterKey[]>;
type OnePanel = keyof typeof panels;
type Panel = 'all' | OnePanel;

const panelOf = (key: FilterKey): OnePanel =>
  (Object.keys(panels) as OnePanel[]).find((panel) =>
    (panels[panel] as readonly FilterKey[]).includes(key),
  )!;

/** Where a search looks: said first on the bar. */
const placeKeys: readonly FilterKey[] = ['where', 'within', 'box', 'shapes'];
/** UX-SR-17: always on the bar, set or not. */
const pinned: readonly OnePanel[] = ['rent', 'beds', 'moveIn'];

const withoutKeys = (filters: SearchFilters, keys: readonly FilterKey[]): SearchFilters => {
  const rest = { ...filters };
  for (const key of keys) delete rest[key];
  return rest;
};

const queryOf = (filters: SearchFilters) =>
  new URLSearchParams(filtersToParams(filters)).toString();

function notFound(typed: string, near: boolean) {
  const missed = searchCopy.where.notFound(typed);
  return near ? missed : `${missed} ${searchCopy.whereNotFound}`;
}

export function SearchControls({
  filters,
  placeName,
  near,
  keep,
  today,
  save,
}: {
  filters: SearchFilters;
  /** The search's place as the index names it: "Ranelagh, Dublin 6". */
  placeName: string;
  /**
   * M113: the place is a street, landmark or townland searched near, and how far by default:
   * "Within" is offered only then.
   */
  near: { defaultKm: number } | null;
  /** What the search's address carries beside its filters: the order, and `rent=1`. */
  keep: SearchKeep;
  /** Today in Ireland: the earliest move-in date. */
  today: string;
  /** "Save search", beside Filters (UX-SR-10). */
  save?: ReactNode;
}) {
  const router = useRouter();
  const [panel, setPanel] = useState<Panel | null>(null);
  const now = new Date();
  const inUse = (keys: readonly FilterKey[]) => keys.some((key) => filters[key] !== undefined);
  const pinnedLabel: Record<string, () => string> = {
    rent: () => rentWords(filters),
    beds: () => chipLabel('beds', filters),
    moveIn: () => chipLabel(filters.moveIn !== undefined ? 'moveIn' : 'moveWhen', filters, now),
  };
  const pinnedKeys = pinned.flatMap((each) => panels[each] as readonly FilterKey[]);
  const chips = [
    ...chipsOf(filters, placeKeys, now, placeName).map((chip) => ({ ...chip, applied: true })),
    ...pinned.map((each) => {
      const applied = inUse(panels[each]);
      return {
        key: panels[each][0] as FilterKey,
        label: applied
          ? pinnedLabel[each]!()
          : searchCopy.pinned[each as keyof typeof searchCopy.pinned],
        applied,
      };
    }),
    ...chipsOf(
      filters,
      filterKeys.filter((key) => !placeKeys.includes(key) && !pinnedKeys.includes(key)),
      now,
    ).map((chip) => ({ ...chip, applied: true })),
  ];
  // The least and the most rent are one filter to a renter, and so are bedrooms and "exactly".
  const count = chipsOf(filters, filterKeys, now, placeName).length;
  const go = (next: SearchFilters) => {
    setPanel(null);
    router.push(searchHref(next, keep));
  };
  const remove = () => {
    if (!panel || panel === 'all') return go({});
    // A place goes with its "Within".
    go(withoutKeys(filters, panel === 'where' ? ['where', 'within'] : panels[panel]));
  };
  return (
    <>
      <FilterChips
        label={searchCopy.understood}
        filtersLabel={searchCopy.filters}
        count={count}
        countSuffix={searchCopy.inUse}
        extra={save}
        chips={chips}
        onFilters={() => setPanel('all')}
        onChip={(key) => setPanel(panelOf(key as FilterKey))}
      />
      {panel ? (
        <FilterSheet
          key={panel}
          panel={panel}
          filters={filters}
          placeName={placeName}
          near={near}
          today={today}
          onClose={() => setPanel(null)}
          onShow={go}
          onRemove={remove}
        />
      ) : null}
    </>
  );
}

/** What the count says of the search the sheet holds. */
interface Counted {
  fits: number;
  offers: DropOffer[];
}

/**
 * The sheet. It holds the search as it would be if "Show homes" were pressed now (`draft`), asks
 * how many homes that is, and says so on the button (UX-SR-19). Its controls are an ordinary
 * form, remade from the search whenever a filter is dropped from the foot (UX-SR-20).
 */
function FilterSheet({
  panel,
  filters,
  placeName,
  near,
  today,
  onClose,
  onShow,
  onRemove,
}: {
  panel: Panel;
  filters: SearchFilters;
  placeName: string;
  near: { defaultKm: number } | null;
  today: string;
  onClose: () => void;
  onShow: (filters: SearchFilters) => void;
  onRemove: () => void;
}) {
  const formId = useId();
  const [base, setBase] = useState(filters);
  const [version, setVersion] = useState(0);
  /** The search the controls hold now, as its address would write it. Null: a value is wrong. */
  const [draft, setDraft] = useState<string | null>(() => queryOf(filters));
  const [counted, setCounted] = useState<{ query: string; answer: Counted } | null>(null);

  useEffect(() => {
    if (draft === null) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search/count?${draft}`, { signal: controller.signal });
        if (!response.ok) return;
        setCounted({ query: draft, answer: (await response.json()) as Counted });
      } catch {
        // The count is a help, never in the way: without it the button says "Show homes".
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [draft]);

  // A count for another search than the one on screen is never shown.
  const answer = counted && counted.query === draft ? counted.answer : null;
  const offers = answer && answer.fits === 0 ? answer.offers : [];
  const drop = (offer: DropOffer) => {
    const next = dropped(
      filtersFromParams(Object.fromEntries(new URLSearchParams(draft ?? ''))),
      offer,
    );
    setBase(next);
    setVersion((was) => was + 1);
    setDraft(queryOf(next));
  };
  const words = searchCopy.labels;
  const title =
    panel === 'all'
      ? searchCopy.filters
      : panel === 'rent'
        ? searchCopy.groups.rent
        : panel === 'musts'
          ? searchCopy.groups.musts
          : panel === 'moveIn'
            ? searchCopy.pinned.moveIn
            : words[panels[panel][0]];
  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      footer={
        <div className={styles.sheetFoot}>
          {offers.length > 0 ? (
            <div className={styles.offers} role="status">
              <p>{searchCopy.sheet.none}</p>
              {offers.map((offer) => (
                <Button key={offer.key} variant="quiet" onClick={() => drop(offer)}>
                  {dropWords(offer)}
                </Button>
              ))}
            </div>
          ) : null}
          <div className={styles.sheetButtons}>
            <Button type="submit" form={formId} variant="primary">
              <span aria-live="polite">
                {answer === null
                  ? searchCopy.sheet.show
                  : answer.fits === 0
                    ? searchCopy.sheet.showClosest
                    : searchCopy.sheet.showCount(answer.fits)}
              </span>
            </Button>
            <Button variant="quiet" onClick={onRemove}>
              {panel === 'all' ? searchCopy.sheet.clear : searchCopy.sheet.remove}
            </Button>
          </div>
        </div>
      }
    >
      <FilterForm
        key={version}
        id={formId}
        panel={panel}
        base={base}
        // The place's name is known for the place the page was opened with.
        placeName={base.where === filters.where ? placeName : ''}
        near={base.where === filters.where ? near : null}
        today={today}
        onChange={(next) => setDraft(next ? queryOf(next) : null)}
        onShow={onShow}
      />
    </Sheet>
  );
}

const RENT_PROBLEM = 'Enter the rent a month in euro, like 2,400.';

/** The sheet's controls: an ordinary form, read whole whenever anything in it changes. */
function FilterForm({
  id,
  panel,
  base,
  placeName,
  near,
  today,
  onChange,
  onShow,
}: {
  id: string;
  panel: Panel;
  /** The search the controls start from. */
  base: SearchFilters;
  placeName: string;
  near: { defaultKm: number } | null;
  today: string;
  /** The search the controls hold now. Null: a value in them is wrong. */
  onChange: (filters: SearchFilters | null) => void;
  onShow: (filters: SearchFilters) => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [where, setWhere] = useState(base.where ?? '');
  const [moving, setMoving] = useState(base.moveIn !== undefined ? 'date' : (base.moveWhen ?? ''));
  const [errors, setErrors] = useState<{ min?: string; max?: string }>({});
  const shows = (key: OnePanel) => panel === 'all' || panel === key;
  const words = searchCopy.labels;

  /** The search as the controls hold it, with what isn't in this sheet kept as it was. */
  function read(
    place: string,
    problems?: { min?: string; max?: string },
    /** A date just chosen, before the form holds it. */
    date?: string,
  ): SearchFilters | null {
    if (!form.current) return null;
    const data = new FormData(form.current);
    const text = (name: string) => {
      const value = data.get(name);
      return typeof value === 'string' && value !== '' ? value : undefined;
    };
    const euro = (name: 'min' | 'max') => {
      const typed = text(name)?.replace(/[€,\s]/g, '');
      const key = name === 'min' ? 'minRent' : 'maxRent';
      if (typed !== undefined && filtersFromParams({ [name]: typed })[key] === undefined) {
        if (problems) problems[name] = RENT_PROBLEM;
        return null;
      }
      return typed;
    };
    const [min, max] = [euro('min'), euro('max')];
    if (min === null || max === null) return null;
    if (min !== undefined && max !== undefined && Number(min) > Number(max)) {
      if (problems) problems.min = searchCopy.rentOrder;
      return null;
    }
    const has = data.getAll('has');
    const shown = filtersFromParams({
      where: place || undefined,
      km: place && place === base.where ? text('km') : undefined,
      min,
      max,
      beds: text('beds'),
      exact: text('exact'),
      baths: text('baths'),
      from: text('when') === 'date' ? (date ?? text('from')) : undefined,
      when: text('when'),
      stay: text('stay'),
      people: text('people'),
      pets: text('pets'),
      type: data.getAll('type').join(',') || undefined,
      furnished: text('furnished'),
      ber: text('ber'),
      new: text('new'),
      ...Object.fromEntries(
        musts.map((must) => [paramNames[must], has.includes(must) ? 'yes' : undefined]),
      ),
    });
    if (panel === 'all') {
      // A map area or drawn areas stay until a place is chosen in their stead (they have no
      // field of their own here).
      const kept = filtersFromParams({
        area: !place && base.box ? writeBBox(base.box) : undefined,
        draw: !place && base.shapes ? writeShapes(base.shapes) : undefined,
      });
      return wholeSearch({ ...kept, ...shown });
    }
    // One chip's sheet: the rest of the search as it was; a new place replaces a map area,
    // drawn areas and its distance.
    const rest = withoutKeys(
      base,
      panel === 'where' ? ['where', 'within', 'box', 'shapes'] : panels[panel],
    );
    const mine: Record<string, unknown> = {};
    const keys: readonly FilterKey[] = panel === 'where' ? ['where', 'within'] : panels[panel];
    for (const key of keys) if (shown[key] !== undefined) mine[key] = shown[key];
    return wholeSearch({ ...rest, ...(mine as SearchFilters) });
  }

  const changed = (place = where, date?: string) => onChange(read(place, undefined, date));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problems: { min?: string; max?: string } = {};
    const next = read(where, problems);
    setErrors(problems);
    if (next) onShow(next);
  }

  const any = { value: '', label: 'Any' };
  const options = (labels: Record<string, string>) =>
    Object.entries(labels).map(([value, label]) => ({ value, label }));
  const grouped = panel === 'all';
  return (
    <form
      id={id}
      ref={form}
      className={styles.sheetForm}
      onSubmit={submit}
      onChange={() => {
        setErrors({});
        changed();
      }}
      noValidate
    >
      {shows('where') ? (
        <PlaceSearch
          name="where-place"
          label={words.where}
          defaultValue={placeName}
          suggest={findPlaces}
          onPick={(option) => {
            setWhere(option.id);
            rememberPlace(option);
            changed(option.id);
          }}
          onQueryChange={(query) => {
            if (!query.trim() && where) {
              setWhere('');
              changed('');
            }
          }}
          notFound={notFound}
          didYouMeanLabel={searchCopy.where.didYouMean}
          foundWords={searchCopy.where.found}
          credit={{ text: searchCopy.where.credit, href: '/map-and-place-data' }}
        />
      ) : null}
      {shows('within') && near && where === base.where ? (
        <Chips
          name="km"
          legend={words.within}
          options={WITHIN_KM.map((km) => ({ value: String(km), label: withinWords(km) }))}
          defaultValue={String(base.within ?? near.defaultKm)}
        />
      ) : null}
      {panel === 'box' ? <p>{distanceCopy.box}</p> : null}
      {panel === 'shapes' ? <p>{distanceCopy.shapes}</p> : null}
      {shows('rent') ? (
        <Group heading={grouped ? searchCopy.groups.rent : null}>
          <div className={styles.pair}>
            <TextField
              name="min"
              label={words.minRent}
              prefix="€"
              width="short"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Any"
              defaultValue={base.minRent ? String(base.minRent) : ''}
              error={errors.min}
            />
            <TextField
              name="max"
              label={words.maxRent}
              prefix="€"
              width="short"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Any"
              defaultValue={base.maxRent ? String(base.maxRent) : ''}
              error={errors.max}
            />
          </div>
        </Group>
      ) : null}
      {shows('beds') || shows('baths') ? (
        <Group heading={grouped ? searchCopy.groups.rooms : null}>
          {shows('beds') ? (
            <>
              <Chips
                name="beds"
                legend={words.beds}
                options={[any, ...searchCopy.bedOptions]}
                defaultValue={base.beds ? String(base.beds) : ''}
              />
              <ChoiceGroup
                name="exact"
                type="checkbox"
                legend={words.exactBeds}
                hideLegend
                options={[{ value: 'yes', label: words.exactBeds }]}
                defaultValue={base.exactBeds ? 'yes' : ''}
              />
            </>
          ) : null}
          {shows('baths') ? (
            <Chips
              name="baths"
              legend={words.baths}
              options={[any, ...searchCopy.bathOptions]}
              defaultValue={base.baths ? String(base.baths) : ''}
            />
          ) : null}
        </Group>
      ) : null}
      {shows('moveIn') || shows('stay') || shows('people') || shows('pets') ? (
        <Group heading={grouped ? searchCopy.groups.move : null}>
          {shows('moveIn') ? (
            <>
              <Chips
                name="when"
                legend={words.moveWhen}
                options={[any, ...searchCopy.moveOptions]}
                defaultValue={moving}
                onChange={(event) => setMoving(event.target.value)}
              />
              {moving === 'date' ? (
                <DateField
                  name="from"
                  label={words.moveIn}
                  min={today}
                  width="medium"
                  defaultValue={base.moveIn ?? ''}
                  placeholder="Any date"
                  onChange={(date) => changed(where, date)}
                />
              ) : null}
            </>
          ) : null}
          {shows('stay') ? (
            <Chips
              name="stay"
              legend={words.stay}
              options={[any, ...options(searchCopy.stays)]}
              defaultValue={base.stay ?? ''}
            />
          ) : null}
          {shows('people') ? (
            <SelectField
              name="people"
              label={words.people}
              width="short"
              defaultValue={base.people ? String(base.people) : ''}
              options={[
                { value: '', label: searchCopy.peopleAny },
                ...Array.from({ length: MAX_PEOPLE }, (_, i) => ({
                  value: String(i + 1),
                  label: String(i + 1),
                })),
              ]}
            />
          ) : null}
          {shows('pets') ? (
            <Chips
              name="pets"
              legend={words.pets}
              options={[any, ...searchCopy.yesNo]}
              defaultValue={base.pets === undefined ? '' : base.pets ? 'yes' : 'no'}
            />
          ) : null}
        </Group>
      ) : null}
      {shows('type') ? (
        <Chips
          name="type"
          type="checkbox"
          legend={words.type}
          options={searchTypes.map((type) => ({ value: type, label: searchCopy.types[type] }))}
          defaultValue={base.type ?? []}
        />
      ) : null}
      {shows('furnished') ? (
        <Chips
          name="furnished"
          legend={words.furnished}
          options={[any, ...searchCopy.furnishOptions]}
          defaultValue={base.furnished === undefined ? '' : base.furnished ? 'yes' : 'no'}
        />
      ) : null}
      {shows('musts') ? (
        <ChoiceGroup
          name="has"
          type="checkbox"
          legend={searchCopy.groups.musts}
          hideLegend={!grouped}
          inline="pairs"
          options={mustOptions}
          defaultValue={musts.filter((must) => base[must])}
        />
      ) : null}
      {shows('ber') ? (
        <Chips
          name="ber"
          legend={words.ber}
          hint={searchCopy.berHint}
          options={[
            any,
            ...berBands.map((band) => ({ value: band, label: searchCopy.berOptions[band] })),
          ]}
          defaultValue={base.ber ?? ''}
        />
      ) : null}
      {shows('listed') ? (
        <Chips
          name="new"
          legend={words.listed}
          options={[
            { value: '', label: 'Any time' },
            ...LISTED_DAYS.map((days) => ({
              value: String(days),
              label: searchCopy.listedOptions[days],
            })),
          ]}
          defaultValue={base.listed ? String(base.listed) : ''}
        />
      ) : null}
    </form>
  );
}

/** UX-SR-18: a few controls under one heading, in the whole sheet; on their own in a chip's. */
function Group({ heading, children }: { heading: string | null; children: ReactNode }) {
  if (!heading) return <>{children}</>;
  return (
    <section className={styles.group}>
      <h3 className={styles.groupHeading}>{heading}</h3>
      {children}
    </section>
  );
}
