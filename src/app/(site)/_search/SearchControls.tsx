'use client';
import { facilityIcons } from '@/ui/facility-icons';

import {
  ArrowUpDown,
  Bath,
  BedSingle,
  Building2,
  Flower2,
  House,
  type LucideIcon,
  Trees,
  Video,
  Wifi,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { BBox } from '@/domain/places/geo';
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
  featureWords,
  plusWords,
  rentWords,
  searchCopy,
  withinWords,
} from '@/copy/search';
import {
  berBands,
  type FilterKey,
  filterKeys,
  filtersFromParams,
  filtersToParams,
  furnishings,
  keywordsOf,
  leases,
  LISTED_DAYS,
  MAX_BATHS,
  MAX_BEDS,
  MAX_KEYWORDS,
  type Must,
  musts,
  paramNames,
  saysWhere,
  type SearchFilters,
  searchHref,
  type SearchKeep,
  type SearchType,
  searchTypes,
  whereKeys,
  wholeSearch,
  WITHIN_KM,
} from '@/domain/search/filters';
import { Button } from '@/ui/Button';
import { Chips } from '@/ui/Chips';
import { FieldError } from '@/ui/Field';
import { type FilterChip, FilterChips } from '@/ui/FilterChips';
import { Keywords } from '@/ui/Keywords';
import { DateField } from '@/ui/Pickers';
import { Sheet } from '@/ui/Sheet';
import { Stepper } from '@/ui/Stepper';
import { priceTyped, settlePrices } from '@/domain/search/prices';
import { PriceFilter } from './PriceFilter';
import styles from './search.module.css';

/**
 * UX-SR-3, UX-SR-17 to UX-SR-19, Q75: the chips that say what a search asks, and the controls
 * behind them. Where a search looks isn't here: it is in the search bar (`SearchField`).
 *
 * Q88: how far round the place to look is here, as its own chip, "Distance", first on the bar
 * while the search has a place that can take one: "This area only", or a distance past it, as
 * Rightmove and Zoopla ask it. It is in the Filters sheet too, first.
 *
 * The bar: "Filters", which opens every filter in one sheet, in the order people decide; then
 * Price and Bedrooms, which are always there (Q84); then a chip for whatever else is in use.
 * A chip opens its own choices, beside itself above 900px and as a sheet below it.
 *
 * Nothing here opens a list to pick from: a rent is typed, a number of rooms is stepped to, a
 * date is picked from a calendar, and everything else is a chip to press. What is asked from
 * and to says "Min" and "Max". Every set of choices has one button, which says how many homes
 * fit as each choice is made ("Show closest homes" when none does), and "Clear". Pressing the
 * button makes the search's address from the controls' values alone (UX-SR-12).
 *
 * The count is asked of Gaff with the same values a search's address holds, and nothing else:
 * except that a search which names no place is counted where its homes are shown, in the box
 * near the renter that the list and the map opened on (UX-SR-28). The button's number is always
 * the number of homes its press shows.
 */

/** What a sheet shows: every filter, or the few asked together that a chip opens. */
const panels = {
  within: ['within'],
  rent: ['minRent', 'maxRent'],
  beds: ['beds'],
  baths: ['baths'],
  type: ['type'],
  furnishing: ['furnishing'],
  moveIn: ['moveFrom', 'moveTo', 'moveWhen'],
  listed: ['listed'],
  lease: ['minLease', 'maxLease'],
  musts,
  keywords: ['keywords'],
  ber: ['ber'],
} as const satisfies Record<string, readonly FilterKey[]>;
type OnePanel = keyof typeof panels;
type Panel = 'all' | OnePanel;

const panelOf = (key: FilterKey): OnePanel =>
  (Object.keys(panels) as OnePanel[]).find((panel) =>
    (panels[panel] as readonly FilterKey[]).includes(key),
  )!;

/** UX-SR-17: always on the bar, set or not. */
const pinned = ['rent', 'beds'] as const satisfies readonly OnePanel[];
const typeIcons: Record<SearchType, LucideIcon> = {
  apartment: Building2,
  studio: BedSingle,
  house: House,
};
/** Q75: the features shown before "Show more", the ones renters ask for most. */
const FIRST_FEATURES = 6;

const mustIcons: Record<Must, LucideIcon> = {
  pets: facilityIcons.pets,
  parking: facilityIcons.parking,
  outdoor: Trees,
  garden: Flower2,
  washer: facilityIcons.washing_machine,
  dryer: facilityIcons.dryer,
  dishwasher: facilityIcons.dishwasher,
  ensuite: Bath,
  access: ArrowUpDown,
  fibre: Wifi,
  tour: Video,
  bikeStorage: facilityIcons.bikeStorage,
  broadband: facilityIcons.broadband,
  lift: facilityIcons.lift,
  stepFree: facilityIcons.stepFree,
  gardenPatio: facilityIcons.gardenPatio,
  balcony: facilityIcons.balcony,
  smoking: facilityIcons.smoking,
};

/** Q88: what a distance means to the search's place, for the Distance chip and its choices. */
export interface DistanceOf {
  /** Past a town or neighbourhood's own edge, or how far "near" a road or landmark reaches. */
  reach: 'area' | 'near';
  /** Near a road or landmark: how far "near" reaches when the renter hasn't said. */
  usualKm?: number;
}

/** The distances offered past a town or neighbourhood. */
const PLUS_KM = [1, 2, 5, 10] as const;

/** The distance's choices, for this place, with the one the search holds among them. */
function distanceOptions(distance: DistanceOf, within: number | undefined) {
  if (distance.reach === 'near') {
    return WITHIN_KM.map((km) => ({ value: String(km), label: withinWords(km) }));
  }
  const offered = [...new Set([...PLUS_KM, ...(within ? [within] : [])])].sort((a, b) => a - b);
  return [
    { value: '', label: searchCopy.places.only },
    ...offered.map((km) => ({ value: String(km), label: plusWords(km) })),
  ];
}

const withoutKeys = (filters: SearchFilters, keys: readonly FilterKey[]): SearchFilters => {
  const rest = { ...filters };
  for (const key of keys) delete rest[key];
  return rest;
};

/** The search to count: as its address has it, in the box the homes are shown in (`nearby`). */
const queryOf = (filters: SearchFilters, nearby: BBox | null) =>
  new URLSearchParams(
    filtersToParams(nearby && !saysWhere(filters) ? { ...filters, box: nearby } : filters),
  ).toString();

export function SearchControls({
  filters,
  keep,
  today,
  priceChart = false,
  save,
  nearby = null,
  distance = null,
}: {
  filters: SearchFilters;
  /** What the search's address carries beside its filters: the order, and `rent=1`. */
  keep: SearchKeep;
  /** Today in Ireland: the earliest move-in date. */
  today: string;
  /** UX-SR-41 (Q79): the chart of rents over the price's boxes. Off unless the copy turns it on. */
  priceChart?: boolean;
  /** "Save search", beside Filters (UX-SR-10). */
  save?: ReactNode;
  /** UX-SR-28: the box near the renter that a search naming no place shows its homes in. */
  nearby?: BBox | null;
  /** Q88: what a distance means to the search's place. Null: no place, or one that takes none. */
  distance?: DistanceOf | null;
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
  const pinnedLabel: Record<(typeof pinned)[number], () => string> = {
    rent: () => rentWords(filters),
    beds: () => bedWords(filters),
  };
  /** What has its own place on the bar, or none: where the search looks is in the search bar. */
  const placed: readonly FilterKey[] = [
    ...whereKeys,
    ...pinned.flatMap((each) => panels[each] as readonly FilterKey[]),
    ...musts,
  ];
  const others = chipsOf(
    filters,
    filterKeys.filter((key) => !placed.includes(key)),
    now,
  ).map((chip) => ({ key: panelOf(chip.key), label: chip.label, applied: true }));
  const chips: FilterChip[] = [
    // Q88: the distance round the place, while there is a place that can take one.
    ...(distance
      ? [
          {
            key: 'within',
            label:
              filters.within === undefined
                ? searchCopy.labels.within
                : distance.reach === 'near'
                  ? withinWords(filters.within)
                  : plusWords(filters.within),
            applied: filters.within !== undefined,
          },
        ]
      : []),
    ...pinned.map((each) => {
      const applied = inUse(panels[each]);
      return {
        key: each,
        label: applied ? pinnedLabel[each]() : searchCopy.pinned[each],
        applied,
      };
    }),
    // Q75: the features asked for are one chip, in the order of the sheet.
    ...others.filter((chip) => orderOf(chip.key) < orderOf('musts')),
    ...(inUse(musts) ? [{ key: 'musts', label: featureWords(filters), applied: true }] : []),
    ...others.filter((chip) => orderOf(chip.key) > orderOf('musts')),
  ];
  // What "Filters" counts: each thing asked of a home, and not where the search looks.
  const count =
    chipsOf(
      filters,
      filterKeys.filter((key) => !(whereKeys as readonly FilterKey[]).includes(key)),
      now,
    ).length - Math.max(0, musts.filter((must) => filters[must]).length - 1);
  const go = (next: SearchFilters) => {
    if (panel) close();
    router.push(searchHref(wholeSearch(next), keep));
  };
  const clear = () => {
    // Where the search looks is the search bar's: clearing the filters leaves it.
    const kept: SearchFilters = {};
    for (const key of whereKeys)
      if (filters[key] !== undefined) Object.assign(kept, { [key]: filters[key] });
    if (!panel || panel === 'all') return go(kept);
    go(withoutKeys(filters, panels[panel]));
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
        onChip={(key, button) => {
          from.current = button;
          setPanel(key as OnePanel);
        }}
      />
      {panel ? (
        <FilterSheet
          key={panel}
          panel={panel}
          anchor={panel === 'all' ? undefined : from}
          filters={filters}
          nearby={nearby}
          distance={distance}
          today={today}
          priceChart={priceChart}
          onClose={close}
          onShow={go}
          onClear={clear}
        />
      ) : null}
    </>
  );
}

const orderOf = (panel: string) => Object.keys(panels).indexOf(panel);

/** What the count says of the search the sheet holds. */
interface Counted {
  fits: number;
}

const titles: Record<Panel, string> = {
  all: searchCopy.filters,
  within: searchCopy.labels.within,
  rent: searchCopy.groups.rent,
  beds: searchCopy.groups.beds,
  baths: searchCopy.groups.baths,
  moveIn: searchCopy.groups.move,
  type: searchCopy.labels.type,
  furnishing: searchCopy.labels.furnishing,
  musts: searchCopy.groups.musts,
  keywords: searchCopy.labels.keywords,
  lease: searchCopy.labels.minLease,
  ber: searchCopy.labels.ber,
  listed: searchCopy.labels.listed,
};

/**
 * The sheet. It holds the search as it would be if its button were pressed now (`draft`), asks
 * how many homes that is, and says so on the button (UX-SR-19). When none fits the button says
 * "Show closest homes", and nothing more (Q75).
 */
function FilterSheet({
  panel,
  anchor,
  filters,
  nearby,
  distance,
  today,
  priceChart,
  onClose,
  onShow,
  onClear,
}: {
  panel: Panel;
  anchor?: RefObject<HTMLElement | null>;
  filters: SearchFilters;
  nearby: BBox | null;
  distance: DistanceOf | null;
  today: string;
  priceChart: boolean;
  onClose: () => void;
  onShow: (filters: SearchFilters) => void;
  onClear: () => void;
}) {
  const formId = useId();
  /** The search the controls hold now, as it would be counted. Null: a value is wrong. */
  const [draft, setDraft] = useState<string | null>(() => queryOf(filters, nearby));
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
  return (
    <Sheet
      open
      onClose={onClose}
      title={titles[panel]}
      anchor={anchor}
      wide={panel === 'all'}
      footer={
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
          <Button variant="quiet" onClick={onClear}>
            {searchCopy.sheet.clear}
          </Button>
        </div>
      }
    >
      <FilterForm
        id={formId}
        panel={panel}
        base={filters}
        nearby={nearby}
        distance={distance}
        today={today}
        priceChart={priceChart}
        onChange={(next) => setDraft(next ? queryOf(next, nearby) : null)}
        onShow={onShow}
      />
    </Sheet>
  );
}

const anyStep = { value: '', label: searchCopy.any };

/** "Any", then one to `most`, each "or more": a stepper's run for a number of rooms. */
const roomSteps = (most: number) => [
  anyStep,
  ...Array.from({ length: most }, (_, i) => ({ value: String(i + 1), label: `${i + 1}+` })),
];

/** The sheet's controls: an ordinary form, read whole whenever anything in it changes. */
function FilterForm({
  id,
  panel,
  base,
  nearby,
  distance,
  today,
  priceChart,
  onChange,
  onShow,
}: {
  id: string;
  panel: Panel;
  /** The search the controls start from. */
  base: SearchFilters;
  /** The box the homes are shown in when the search names no place: the chart counts there too. */
  nearby: BBox | null;
  /** Q88: what a distance means to the search's place, or null where there is none to ask. */
  distance: DistanceOf | null;
  today: string;
  priceChart: boolean;
  /** The search the controls hold now. Null: a value in them is wrong. */
  onChange: (filters: SearchFilters | null) => void;
  onShow: (filters: SearchFilters) => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  /**
   * What a stepper or a calendar holds: when one tells us it has changed, the form doesn't hold
   * the new value yet, so it is read from here.
   */
  const held = useRef<Record<string, string>>({});
  const [others, setOthers] = useState(() =>
    queryOf({ ...base, minRent: undefined, maxRent: undefined }, nearby),
  );
  const [earliest, setEarliest] = useState(base.moveFrom ?? '');
  const [errors, setErrors] = useState<{ dates?: string }>({});
  const [allFeatures, setAllFeatures] = useState(() =>
    musts.slice(FIRST_FEATURES).some((must) => base[must]),
  );
  const shows = (key: OnePanel) => panel === 'all' || panel === key;
  const words = searchCopy.labels;
  const all = panel === 'all';

  /** The search as the controls hold it, with what isn't in this sheet kept as it was. */
  function read(problems?: { dates?: string }): SearchFilters | null {
    if (!form.current) return null;
    const data = new FormData(form.current);
    const text = (name: string) => {
      const value = name in held.current ? held.current[name] : data.get(name);
      return typeof value === 'string' && value !== '' ? value : undefined;
    };
    // Q85: a price is settled, never refused: PriceFilter hands over prices a search can hold,
    // and what the boxes held as the sheet opened is settled the same way.
    const prices = settlePrices(
      priceTyped(text('min') ?? ''),
      priceTyped(text('max') ?? ''),
      'max',
    );
    const [min, max] = [prices.min ?? undefined, prices.max ?? undefined].map((price) =>
      price === undefined ? undefined : String(price),
    );
    const [from, to] = [text('earliest'), text('latest')];
    if (from && to && from > to) {
      if (problems) problems.dates = searchCopy.dateOrder;
      return null;
    }
    const has = data.getAll('has');
    const shown = filtersFromParams({
      min,
      max,
      beds: text('beds'),
      baths: text('baths'),
      earliest: from,
      latest: to,
      minlease: text('minlease'),
      maxlease: text('maxlease'),
      type: data.getAll('type').join(',') || undefined,
      furnishing: data.getAll('furnishing').join(',') || undefined,
      kw: text('kw'),
      ber: text('ber'),
      new: text('new'),
      ...Object.fromEntries(
        musts.map((must) => [paramNames[must], has.includes(must) ? 'yes' : undefined]),
      ),
    });
    // Where the search looks is the search bar's, and stays as it is.
    const rest = withoutKeys(
      base,
      all
        ? filterKeys.filter((key) => !(whereKeys as readonly FilterKey[]).includes(key))
        : panels[panel],
    );
    // Q88: the distance round the place is asked here. What "near" reaches anyway isn't the
    // renter's to carry, and a distance is only ever one the search may hold.
    if (distance && shows('within')) {
      const km = Number(text('km') ?? '');
      delete rest.within;
      if ((WITHIN_KM as readonly number[]).includes(km) && km !== distance.usualKm) {
        rest.within = km;
      }
    }
    if (all) return wholeSearch({ ...rest, ...shown });
    const mine: Record<string, unknown> = {};
    for (const key of panels[panel]) if (shown[key] !== undefined) mine[key] = shown[key];
    return wholeSearch({ ...rest, ...(mine as SearchFilters) });
  }

  const changed = () => {
    setErrors({});
    const now = read();
    onChange(now);
    // What the price chart is counted over: the search as it stands, less its price.
    if (now) setOthers(queryOf({ ...now, minRent: undefined, maxRent: undefined }, nearby));
  };
  /** A stepper or a calendar has a new value. */
  const hold = (name: string, value: string) => {
    held.current[name] = value;
    changed();
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problems: { dates?: string } = {};
    const next = read(problems);
    setErrors(problems);
    if (next) onShow(next);
  }

  const featureOptions = musts.map((must) => ({
    value: must,
    label: words[must],
    icon: mustIcons[must],
  }));
  return (
    <form
      id={id}
      ref={form}
      className={all ? styles.sheetForm : styles.panelForm}
      onSubmit={submit}
      onChange={changed}
      noValidate
    >
      {distance && shows('within') ? (
        <Section heading={all ? words.within : null}>
          <Chips
            name="km"
            legend={words.within}
            hideLegend
            wrap
            options={distanceOptions(distance, base.within)}
            defaultValue={
              base.within !== undefined
                ? String(base.within)
                : distance.usualKm !== undefined
                  ? String(distance.usualKm)
                  : ''
            }
          />
        </Section>
      ) : null}
      {shows('rent') ? (
        <Section heading={all ? searchCopy.groups.rent : null}>
          <PriceFilter
            min={base.minRent}
            max={base.maxRent}
            chart={priceChart}
            others={others}
            onPrice={(min, max) => {
              held.current.min = min;
              held.current.max = max;
              changed();
            }}
          />
        </Section>
      ) : null}
      {shows('beds') || shows('baths') ? (
        <Section heading={all ? searchCopy.groups.rooms : null}>
          {shows('beds') ? (
            <Stepper
              name="beds"
              label={searchCopy.groups.beds}
              steps={roomSteps(MAX_BEDS)}
              defaultValue={base.beds ? String(base.beds) : ''}
              fewer={searchCopy.fewer(searchCopy.groups.beds)}
              more={searchCopy.more(searchCopy.groups.beds)}
              onChange={(value) => hold('beds', value)}
            />
          ) : null}
          {shows('baths') ? (
            <Stepper
              name="baths"
              label={searchCopy.groups.baths}
              steps={roomSteps(MAX_BATHS)}
              defaultValue={base.baths ? String(base.baths) : ''}
              fewer={searchCopy.fewer(searchCopy.groups.baths)}
              more={searchCopy.more(searchCopy.groups.baths)}
              onChange={(value) => hold('baths', value)}
            />
          ) : null}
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
      {shows('moveIn') ? (
        <Section heading={all ? searchCopy.groups.move : null}>
          <div className={styles.dates}>
            <DateField
              name="earliest"
              fill
              label={words.moveFrom}
              min={today}
              defaultValue={base.moveFrom ?? ''}
              placeholder={searchCopy.any}
              onChange={(date) => {
                setEarliest(date);
                hold('earliest', date);
              }}
            />
            <DateField
              name="latest"
              fill
              label={words.moveTo}
              min={earliest && earliest > today ? earliest : today}
              defaultValue={base.moveTo ?? ''}
              placeholder={searchCopy.any}
              onChange={(value) => hold('latest', value)}
            />
          </div>
          {errors.dates ? <FieldError id={`${id}-dates`}>{errors.dates}</FieldError> : null}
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
      {shows('lease') ? (
        <Section heading={all ? words.minLease : null}>
          <Stepper
            name="minlease"
            label={searchCopy.min}
            steps={[
              anyStep,
              ...leases.map((months) => ({
                value: String(months),
                label: searchCopy.leases[months],
              })),
            ]}
            defaultValue={base.minLease ? String(base.minLease) : ''}
            fewer={searchCopy.fewer(`${words.minLease}, ${searchCopy.min}`)}
            more={searchCopy.more(`${words.minLease}, ${searchCopy.min}`)}
            onChange={(value) => hold('minlease', value)}
          />
          <Stepper
            name="maxlease"
            label={searchCopy.max}
            steps={[
              anyStep,
              ...leases.map((months) => ({
                value: String(months),
                label: searchCopy.leases[months],
              })),
            ]}
            defaultValue={base.maxLease ? String(base.maxLease) : ''}
            fewer={searchCopy.fewer(`${words.minLease}, ${searchCopy.max}`)}
            more={searchCopy.more(`${words.minLease}, ${searchCopy.max}`)}
            onChange={(value) => hold('maxlease', value)}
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
            options={featureOptions.slice(0, FIRST_FEATURES)}
            defaultValue={musts.filter((must) => base[must])}
          />
          {/* The rest are in the form whether or not they are in view, so none is lost. */}
          <div hidden={!allFeatures}>
            <Chips
              name="has"
              type="checkbox"
              legend={searchCopy.moreFeatures}
              hideLegend
              wrap
              options={featureOptions.slice(FIRST_FEATURES)}
              defaultValue={musts.filter((must) => base[must])}
            />
          </div>
          <div>
            <Button
              variant="quiet"
              aria-expanded={allFeatures}
              onClick={() => setAllFeatures((was) => !was)}
            >
              {allFeatures ? searchCopy.showLess : searchCopy.showMore}
            </Button>
          </div>
        </Section>
      ) : null}
      {shows('keywords') ? (
        <Section heading={all ? words.keywords : null}>
          <Keywords
            name="kw"
            label={words.keywords}
            placeholder={searchCopy.keywords.placeholder}
            add={searchCopy.keywords.add}
            remove={searchCopy.keywords.remove}
            most={MAX_KEYWORDS}
            read={keywordsOf}
            defaultValue={base.keywords ?? []}
            onChange={(value) => hold('kw', value)}
          />
        </Section>
      ) : null}
      {shows('ber') ? (
        <Section heading={all ? words.ber : null}>
          <Chips
            name="ber"
            legend={words.ber}
            hideLegend
            wrap
            options={[
              { value: '', label: searchCopy.any },
              ...berBands.map((band) => ({ value: band, label: searchCopy.berOptions[band] })),
            ]}
            defaultValue={base.ber ?? ''}
          />
        </Section>
      ) : null}
    </form>
  );
}

/**
 * UX-SR-34: one part of the sheet, under its heading, with the control straight under it and no
 * line of help between (Q75). In the whole sheet a hairline parts it from the one before; in a
 * chip's own sheet there is no heading, since the chip said it.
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
