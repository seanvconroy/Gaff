'use client';

import {
  ArrowUpDown,
  Bath,
  BedSingle,
  Building,
  Building2,
  CircleParking,
  Flower2,
  House,
  type LucideIcon,
  PawPrint,
  Trees,
  Utensils,
  Video,
  WashingMachine,
  Wifi,
  Wind,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  type FormEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import {
  bedWords,
  chipsOf,
  distanceCopy,
  dropWords,
  moveWords,
  plusWords,
  rentWords,
  searchCopy,
  searchedWhere,
  withinWords,
} from '@/copy/search';
import { type DropOffer, dropped } from '@/domain/search/count';
import {
  berBands,
  type FilterKey,
  filterKeys,
  filtersFromParams,
  filtersToParams,
  furnishings,
  LISTED_DAYS,
  MAX_BATHS,
  MAX_BEDS,
  MAX_PLACES,
  type Must,
  musts,
  paramNames,
  RENT_STEPS,
  saysWhere,
  type SearchFilters,
  searchHref,
  type SearchKeep,
  type SearchType,
  searchTypes,
  stays,
  whereKeys,
  wholeSearch,
  WITHIN_KM,
  writeBBox,
} from '@/domain/search/filters';
import { type PlaceReach, reachOfKind } from '@/domain/search/places';
import { writeShapes } from '@/domain/search/shapes';
import { formatEuro } from '@/lib/format';
import { Button } from '@/ui/Button';
import { Chips } from '@/ui/Chips';
import { FieldError, SelectField } from '@/ui/Field';
import { type FilterChip, FilterChips } from '@/ui/FilterChips';
import { DateField } from '@/ui/Pickers';
import { PlaceSearch } from '@/ui/PlaceSearch';
import { Sheet } from '@/ui/Sheet';
import { findPlaces } from './places-client';
import { rememberPlace } from './recent';
import styles from './search.module.css';

/**
 * UX-SR-3, UX-SR-17 to UX-SR-20, UX-SR-33, UX-SR-34: the chips that say what a search asks, and
 * the controls behind them.
 *
 * The bar: "Filters", which opens every filter in one sheet, in the order people decide; where
 * the search looks; Rent, Bedrooms and Move in, which are always there; three things a home
 * either has or hasn't, each turned on and off with one press; then a chip for whatever else is
 * in use. A chip with choices opens them beside itself above 900px, and as a sheet below it.
 *
 * Every set of choices has one button, which says how many homes fit as each choice is made,
 * and when none does, offers a filter to drop. Pressing it makes the search's address from the
 * controls' values alone (UX-SR-12).
 *
 * The place search asks Gaff's own place index and nothing else (./places-client.ts). The count
 * is asked of Gaff with the same values a search's address holds, and nothing else.
 */

/** A place the search names, as the sheet lists it, and what a distance means to it. */
export interface ChosenPlace {
  slug: string;
  /** "Ranelagh, Dublin 6". */
  label: string;
  reach: PlaceReach;
  /** For a place searched near: how far "near" reaches when no distance is chosen. */
  nearKm?: number;
}

/** What a sheet shows: every filter, or the few asked together that a chip opens. */
const panels = {
  where: whereKeys,
  rent: ['minRent', 'maxRent'],
  beds: ['beds', 'maxBeds'],
  baths: ['baths', 'maxBaths'],
  moveIn: ['moveFrom', 'moveTo', 'moveWhen'],
  type: ['type'],
  furnishing: ['furnishing'],
  musts,
  stay: ['stay'],
  ber: ['ber'],
  listed: ['listed'],
} as const satisfies Record<string, readonly FilterKey[]>;
type OnePanel = keyof typeof panels;
type Panel = 'all' | OnePanel;

const panelOf = (key: FilterKey): OnePanel =>
  (Object.keys(panels) as OnePanel[]).find((panel) =>
    (panels[panel] as readonly FilterKey[]).includes(key),
  )!;

/** UX-SR-17: always on the bar, set or not. */
const pinned = ['rent', 'beds', 'moveIn'] as const satisfies readonly OnePanel[];
/** UX-SR-33: on the bar to be turned on with one press. Each is asked of a home, yes or no. */
const quick = ['pets', 'parking', 'outdoor'] as const satisfies readonly Must[];

const typeIcons: Record<SearchType, LucideIcon> = {
  apartment: Building2,
  house: House,
  duplex: Building,
  studio: BedSingle,
};

const mustIcons: Record<Must, LucideIcon> = {
  pets: PawPrint,
  parking: CircleParking,
  outdoor: Trees,
  garden: Flower2,
  washer: WashingMachine,
  dryer: Wind,
  dishwasher: Utensils,
  ensuite: Bath,
  access: ArrowUpDown,
  fibre: Wifi,
  tour: Video,
};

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
  places,
  keep,
  today,
  save,
}: {
  filters: SearchFilters;
  /** The search's places as the index names them: "Ranelagh, Dublin 6", "Rathgar and Donnybrook". */
  placeName: string;
  /** UX-SR-29: each place the search names. */
  places: readonly ChosenPlace[];
  /** What the search's address carries beside its filters: the order, and `rent=1`. */
  keep: SearchKeep;
  /** Today in Ireland: the earliest move-in date. */
  today: string;
  /** "Save search", beside Filters (UX-SR-10). */
  save?: ReactNode;
}) {
  const router = useRouter();
  const [panel, setPanel] = useState<Panel | null>(null);
  /** The chip a panel was opened from: its choices open beside it, and focus comes back to it. */
  const from = useRef<HTMLElement | null>(null);
  const close = () => {
    setPanel(null);
    // The sheet is gone with its state, so focus is put back by hand (UX-DS-21).
    const opener = from.current;
    requestAnimationFrame(() => {
      if (opener?.isConnected) opener.focus();
    });
  };
  const now = new Date();
  const inUse = (keys: readonly FilterKey[]) => keys.some((key) => filters[key] !== undefined);
  const near = places.length > 0 && places.every((place) => place.reach === 'near');
  const whereLabel = filters.box
    ? searchCopy.labels.box
    : filters.shapes
      ? placeName || searchCopy.labels.shapes
      : searchedWhere(placeName, filters.within, near);
  const pinnedLabel: Record<(typeof pinned)[number], () => string> = {
    rent: () => rentWords(filters),
    beds: () => bedWords(filters),
    moveIn: () => moveWords(filters, now),
  };
  const onBar: readonly FilterKey[] = [
    ...whereKeys,
    ...pinned.flatMap((each) => panels[each] as readonly FilterKey[]),
    ...musts,
  ];
  const chips: FilterChip[] = [
    ...(saysWhere(filters) ? [{ key: 'where', label: whereLabel, applied: true }] : []),
    ...pinned.map((each) => {
      const applied = inUse(panels[each]);
      return {
        key: each,
        label: applied ? pinnedLabel[each]() : searchCopy.pinned[each],
        applied,
      };
    }),
    ...quick.map((must) => ({
      key: must,
      label: searchCopy.labels[must],
      applied: filters[must] === true,
      toggle: true,
    })),
    // Whatever else a home must have: each its own chip, taken off with one press.
    ...musts
      .filter((must) => filters[must] && !(quick as readonly Must[]).includes(must))
      .map((must) => ({ key: must, label: searchCopy.labels[must], applied: true, toggle: true })),
    ...chipsOf(
      filters,
      filterKeys.filter((key) => !onBar.includes(key)),
      now,
    ).map((chip) => ({ key: panelOf(chip.key), label: chip.label, applied: true })),
  ];
  // Where a search looks is one filter to a renter, however many places and whatever distance.
  const count =
    (saysWhere(filters) ? 1 : 0) +
    chipsOf(
      filters,
      filterKeys.filter((key) => !(whereKeys as readonly FilterKey[]).includes(key)),
      now,
    ).length;
  const go = (next: SearchFilters) => {
    if (panel) close();
    router.push(searchHref(wholeSearch(next), keep));
  };
  const remove = () => {
    if (!panel || panel === 'all') return go({});
    go(withoutKeys(filters, panels[panel]));
  };
  const press = (key: string, button: HTMLElement) => {
    if ((musts as readonly string[]).includes(key)) {
      const must = key as Must;
      return go(filters[must] ? withoutKeys(filters, [must]) : { ...filters, [must]: true });
    }
    from.current = button;
    setPanel(key as OnePanel);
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
        onFilters={(button) => {
          from.current = button;
          setPanel('all');
        }}
        onChip={press}
      />
      {panel ? (
        <FilterSheet
          key={panel}
          panel={panel}
          anchor={panel === 'all' ? undefined : from}
          filters={filters}
          places={places}
          today={today}
          onClose={close}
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

const titles: Record<Panel, string> = {
  all: searchCopy.filters,
  where: searchCopy.labels.where,
  rent: searchCopy.groups.rent,
  beds: searchCopy.groups.beds,
  baths: searchCopy.groups.baths,
  moveIn: searchCopy.groups.move,
  type: searchCopy.labels.type,
  furnishing: searchCopy.labels.furnishing,
  musts: searchCopy.groups.musts,
  stay: searchCopy.labels.stay,
  ber: searchCopy.labels.ber,
  listed: searchCopy.labels.listed,
};

/**
 * The sheet. It holds the search as it would be if "Show homes" were pressed now (`draft`), asks
 * how many homes that is, and says so on the button (UX-SR-19). Its controls are an ordinary
 * form, remade from the search whenever a filter is dropped from the foot (UX-SR-20).
 */
function FilterSheet({
  panel,
  anchor,
  filters,
  places,
  today,
  onClose,
  onShow,
  onRemove,
}: {
  panel: Panel;
  anchor?: RefObject<HTMLElement | null>;
  filters: SearchFilters;
  places: readonly ChosenPlace[];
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
  return (
    <Sheet
      open
      onClose={onClose}
      title={titles[panel]}
      anchor={anchor}
      wide={panel === 'all'}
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
        // The places' names are known for the places the page was opened with.
        places={places.filter((place) => base.where?.includes(place.slug))}
        today={today}
        onChange={(next) => setDraft(next ? queryOf(next) : null)}
        onShow={onShow}
      />
    </Sheet>
  );
}

const anyChoice = { value: '', label: 'Any' };

/** One to `most`, as a list's choices. */
const counts = (most: number) =>
  Array.from({ length: most }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));

/** The rents offered, with the search's own where it isn't one of them ("under €2,350"). */
function rentChoices(held: number | undefined) {
  const rents =
    held === undefined || RENT_STEPS.includes(held) ? RENT_STEPS : [...RENT_STEPS, held];
  return [...rents]
    .sort((a, b) => a - b)
    .map((rent) => ({ value: String(rent), label: formatEuro(rent * 100) }));
}

/**
 * UX-SR-29: what a distance means to the places chosen. Past a town or neighbourhood it is asked
 * from "This area only". Round roads and landmarks alone it is how far "near" reaches, asked
 * from the distance they already reach (`nearKm`); that isn't known for one just picked, so the
 * distance is asked once the search is shown.
 */
function distanceOf(places: readonly ChosenPlace[]): {
  asked: boolean;
  nearOnly: boolean;
  nearKm: number | null;
} {
  const reaching = places.filter((place) => place.reach !== 'none');
  const nearOnly = reaching.length > 0 && reaching.every((place) => place.reach === 'near');
  if (!nearOnly) return { asked: reaching.length > 0, nearOnly, nearKm: null };
  const known = reaching.every((place) => place.nearKm !== undefined);
  return { asked: known, nearOnly, nearKm: known ? reaching[0]!.nearKm! : null };
}

/** The sheet's controls: an ordinary form, read whole whenever anything in it changes. */
function FilterForm({
  id,
  panel,
  base,
  places: named,
  today,
  onChange,
  onShow,
}: {
  id: string;
  panel: Panel;
  /** The search the controls start from. */
  base: SearchFilters;
  places: readonly ChosenPlace[];
  today: string;
  /** The search the controls hold now. Null: a value in them is wrong. */
  onChange: (filters: SearchFilters | null) => void;
  onShow: (filters: SearchFilters) => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [places, setPlaces] = useState<readonly ChosenPlace[]>(named);
  /** Remade after each pick, so the field is empty for the next place. */
  const [adding, setAdding] = useState(0);
  const [moving, setMoving] = useState(
    base.moveFrom !== undefined || base.moveTo !== undefined ? 'dates' : (base.moveWhen ?? ''),
  );
  /** The two dates as chosen: a date just picked isn't in the form yet when it tells us. */
  const dates = useRef({ from: base.moveFrom ?? '', to: base.moveTo ?? '' });
  const [earliest, setEarliest] = useState(base.moveFrom ?? '');
  const [problem, setProblem] = useState<string | undefined>();
  const shows = (key: OnePanel) => panel === 'all' || panel === key;
  const words = searchCopy.labels;
  const all = panel === 'all';

  /** The search as the controls hold it, with what isn't in this sheet kept as it was. */
  function read(
    chosen: readonly ChosenPlace[],
    problems?: { dates?: string },
  ): SearchFilters | null {
    if (!form.current) return null;
    const data = new FormData(form.current);
    const text = (name: string) => {
      const value = data.get(name);
      return typeof value === 'string' && value !== '' ? value : undefined;
    };
    const dated = text('when') === 'dates';
    const { from, to } = dates.current;
    if (dated && from && to && from > to) {
      if (problems) problems.dates = searchCopy.dateOrder;
      return null;
    }
    const has = data.getAll('has');
    // The distance "near" reaches unless the renter says otherwise isn't theirs to carry.
    const usual = distanceOf(chosen).nearKm;
    const km = usual !== null && base.within === undefined && text('km') === String(usual);
    const shown = filtersFromParams({
      where: chosen.map((place) => place.slug).join(',') || undefined,
      km: chosen.length > 0 && !km ? text('km') : undefined,
      min: text('min'),
      max: text('max'),
      beds: text('beds'),
      maxbeds: text('maxbeds'),
      baths: text('baths'),
      maxbaths: text('maxbaths'),
      earliest: dated ? from || undefined : undefined,
      latest: dated ? to || undefined : undefined,
      when: dated ? undefined : text('when'),
      stay: text('stay'),
      type: data.getAll('type').join(',') || undefined,
      furnishing: data.getAll('furnishing').join(',') || undefined,
      ber: text('ber'),
      new: text('new'),
      ...Object.fromEntries(
        musts.map((must) => [paramNames[must], has.includes(must) ? 'yes' : undefined]),
      ),
    });
    // A map area or drawn areas stay until a place is chosen in their stead (they have no
    // field of their own here).
    const kept = filtersFromParams({
      area: chosen.length === 0 && base.box ? writeBBox(base.box) : undefined,
      draw: chosen.length === 0 && base.shapes ? writeShapes(base.shapes) : undefined,
    });
    if (all) return wholeSearch({ ...kept, ...shown });
    // One chip's sheet: the rest of the search as it was.
    const rest = withoutKeys(base, panels[panel]);
    const mine: Record<string, unknown> = panel === 'where' ? { ...kept } : {};
    for (const key of panels[panel]) if (shown[key] !== undefined) mine[key] = shown[key];
    return wholeSearch({ ...rest, ...(mine as SearchFilters) });
  }

  const changed = (chosen = places) => {
    setProblem(undefined);
    onChange(read(chosen));
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problems: { dates?: string } = {};
    const next = read(places, problems);
    setProblem(problems.dates);
    if (next) onShow(next);
  }

  const choose = (next: readonly ChosenPlace[]) => {
    setPlaces(next);
    changed(next);
  };

  const { asked, nearOnly, nearKm } = distanceOf(places);
  return (
    <form
      id={id}
      ref={form}
      className={all ? styles.sheetForm : styles.panelForm}
      onSubmit={submit}
      onChange={() => changed()}
      noValidate
    >
      {shows('where') ? (
        <Section heading={all ? words.where : null}>
          {panel === 'where' && places.length === 0 && base.box ? <p>{distanceCopy.box}</p> : null}
          {panel === 'where' && places.length === 0 && base.shapes ? (
            <p>{distanceCopy.shapes}</p>
          ) : null}
          {places.length > 0 ? (
            <ul className={styles.places} aria-label={words.where}>
              {places.map((place) => (
                <li key={place.slug} className={styles.place}>
                  <span>{place.label}</span>
                  <button
                    type="button"
                    className={styles.placeRemove}
                    aria-label={searchCopy.places.remove(place.label)}
                    onClick={() => choose(places.filter((each) => each.slug !== place.slug))}
                  >
                    <X size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {places.length < MAX_PLACES ? (
            <PlaceSearch
              key={adding}
              name="where-place"
              label={places.length === 0 ? searchCopy.places.add : searchCopy.places.another}
              suggest={findPlaces}
              onPick={(option) => {
                rememberPlace(option);
                setAdding((was) => was + 1);
                if (places.some((place) => place.slug === option.id)) return;
                choose([
                  ...places,
                  {
                    slug: option.id,
                    label: option.label,
                    reach: reachOfKind(
                      option.kind ?? (option.icon === 'place' ? 'area' : option.icon),
                    ),
                  },
                ]);
              }}
              notFound={notFound}
              didYouMeanLabel={searchCopy.where.didYouMean}
              foundWords={searchCopy.where.found}
            />
          ) : (
            <p className={styles.quiet}>{searchCopy.places.full}</p>
          )}
          {asked ? (
            <SelectField
              // The choices change with the kind of place: start again from what the search holds.
              key={nearOnly ? 'near' : 'area'}
              name="km"
              label={words.within}
              width="medium"
              defaultValue={
                base.within !== undefined ? String(base.within) : nearKm ? String(nearKm) : ''
              }
              options={[
                ...(nearOnly ? [] : [{ value: '', label: searchCopy.places.only }]),
                ...WITHIN_KM.map((km) => ({
                  value: String(km),
                  label: nearOnly ? withinWords(km) : plusWords(km),
                })),
              ]}
            />
          ) : null}
        </Section>
      ) : null}
      {shows('rent') ? (
        <FromTo
          legend={searchCopy.groups.rent}
          heading={all}
          least={{ name: 'min', value: base.minRent, options: rentChoices(base.minRent) }}
          most={{ name: 'max', value: base.maxRent, options: rentChoices(base.maxRent) }}
        />
      ) : null}
      {shows('beds') || shows('baths') ? (
        <div className={all ? styles.columns : undefined}>
          {shows('beds') ? (
            <FromTo
              legend={searchCopy.groups.beds}
              heading={all}
              least={{ name: 'beds', value: base.beds, options: counts(MAX_BEDS) }}
              most={{ name: 'maxbeds', value: base.maxBeds, options: counts(MAX_BEDS) }}
            />
          ) : null}
          {shows('baths') ? (
            <FromTo
              legend={searchCopy.groups.baths}
              heading={all}
              least={{ name: 'baths', value: base.baths, options: counts(MAX_BATHS) }}
              most={{ name: 'maxbaths', value: base.maxBaths, options: counts(MAX_BATHS) }}
            />
          ) : null}
        </div>
      ) : null}
      {shows('moveIn') ? (
        <Section heading={all ? searchCopy.groups.move : null}>
          <Chips
            name="when"
            legend={searchCopy.groups.move}
            hideLegend
            wrap
            options={[anyChoice, ...searchCopy.moveOptions]}
            defaultValue={moving}
            onChange={(event) => setMoving(event.target.value)}
          />
          {moving === 'dates' ? (
            <div className={styles.pair}>
              <DateField
                name="earliest"
                label={words.moveFrom}
                min={today}
                defaultValue={base.moveFrom ?? ''}
                placeholder="Today"
                onChange={(date) => {
                  dates.current.from = date;
                  setEarliest(date);
                  changed();
                }}
              />
              <DateField
                name="latest"
                label={words.moveTo}
                min={earliest && earliest > today ? earliest : today}
                defaultValue={base.moveTo ?? ''}
                placeholder="Any date"
                onChange={(date) => {
                  dates.current.to = date;
                  changed();
                }}
              />
            </div>
          ) : null}
          {problem ? <FieldError id={`${id}-dates`}>{problem}</FieldError> : null}
        </Section>
      ) : null}
      {shows('type') ? (
        <Section heading={all ? words.type : null}>
          <Chips
            name="type"
            type="checkbox"
            legend={words.type}
            hideLegend
            wrap
            options={searchTypes.map((type) => ({
              value: type,
              label: searchCopy.types[type],
              icon: typeIcons[type],
            }))}
            defaultValue={base.type ?? []}
          />
        </Section>
      ) : null}
      {shows('furnishing') ? (
        <Section heading={all ? words.furnishing : null}>
          <Chips
            name="furnishing"
            type="checkbox"
            legend={words.furnishing}
            hideLegend
            wrap
            options={furnishings.map((each) => ({
              value: each,
              label: searchCopy.furnishings[each],
            }))}
            defaultValue={base.furnishing ?? []}
          />
        </Section>
      ) : null}
      {shows('musts') ? (
        <Section heading={all ? searchCopy.groups.musts : null}>
          <Chips
            name="has"
            type="checkbox"
            legend={searchCopy.groups.musts}
            hideLegend
            wrap
            options={musts.map((must) => ({
              value: must,
              label: words[must],
              icon: mustIcons[must],
            }))}
            defaultValue={musts.filter((must) => base[must])}
          />
        </Section>
      ) : null}
      {shows('stay') ? (
        <Section heading={all ? words.stay : null}>
          <Chips
            name="stay"
            legend={searchCopy.stayQuestion}
            wrap
            options={[
              anyChoice,
              ...stays.map((months) => ({
                value: String(months),
                label: searchCopy.stays[months],
              })),
            ]}
            defaultValue={base.stay ? String(base.stay) : ''}
          />
        </Section>
      ) : null}
      {shows('ber') ? (
        <Section heading={all ? words.ber : null}>
          <Chips
            name="ber"
            legend={words.ber}
            hideLegend
            hint={searchCopy.berHint}
            wrap
            options={[
              anyChoice,
              ...berBands.map((band) => ({ value: band, label: searchCopy.berOptions[band] })),
            ]}
            defaultValue={base.ber ?? ''}
          />
        </Section>
      ) : null}
      {shows('listed') ? (
        <Section heading={all ? words.listed : null}>
          <Chips
            name="new"
            legend={words.listed}
            hideLegend
            wrap
            options={[
              { value: '', label: 'Any time' },
              ...LISTED_DAYS.map((days) => ({
                value: String(days),
                label: searchCopy.listedOptions[days],
              })),
            ]}
            defaultValue={base.listed ? String(base.listed) : ''}
          />
        </Section>
      ) : null}
    </form>
  );
}

/**
 * UX-SR-34: one part of the sheet, under its heading. In the whole sheet a hairline parts it
 * from the one before; in a chip's own sheet there is no heading, since the chip said it.
 */
function Section({ heading, children }: { heading: string | null; children: ReactNode }) {
  if (!heading) return <div className={styles.group}>{children}</div>;
  return (
    <section className={styles.part}>
      <h3 className={styles.groupHeading}>{heading}</h3>
      {children}
    </section>
  );
}

interface Bound {
  name: string;
  value: number | undefined;
  options: ReadonlyArray<{ value: string; label: string }>;
}

/**
 * UX-SR-30: one thing asked from and to: the rent, the bedrooms, the bathrooms. Two lists side
 * by side, "At least" and "At most". Choosing a least above the most moves the most up to it,
 * and the other way round, so the two can't cross.
 */
function FromTo({
  legend,
  heading,
  least,
  most,
}: {
  legend: string;
  /** In the whole sheet the legend is the part's heading; in a chip's own it is only read out. */
  heading: boolean;
  least: Bound;
  most: Bound;
}) {
  const low = useRef<HTMLSelectElement>(null);
  const high = useRef<HTMLSelectElement>(null);
  const legendId = useId();
  const keepApart = (moved: 'low' | 'high') => {
    const [a, b] = [low.current, high.current];
    if (!a || !b || a.value === '' || b.value === '' || Number(a.value) <= Number(b.value)) return;
    if (moved === 'low') b.value = a.value;
    else a.value = b.value;
  };
  return (
    <div role="group" aria-labelledby={legendId} className={heading ? styles.part : styles.group}>
      <h3 id={legendId} className={heading ? styles.groupHeading : 'visually-hidden'}>
        {legend}
      </h3>
      <div className={styles.pair}>
        <SelectField
          ref={low}
          name={least.name}
          label={searchCopy.least}
          defaultValue={least.value === undefined ? '' : String(least.value)}
          options={[{ value: '', label: searchCopy.noLeast }, ...least.options]}
          onChange={() => keepApart('low')}
        />
        <SelectField
          ref={high}
          name={most.name}
          label={searchCopy.most}
          defaultValue={most.value === undefined ? '' : String(most.value)}
          options={[{ value: '', label: searchCopy.noMost }, ...most.options]}
          onChange={() => keepApart('high')}
        />
      </div>
    </div>
  );
}
