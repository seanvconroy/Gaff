'use client';

import { Bell, ChevronDown, Copy, Pencil, Share2, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { listedRent } from '@/copy/map';
import { formatEuro } from '@/lib/format';
import { keywordsOf, MAX_KEYWORDS } from '@/domain/search/filters';
import type { AccountMenu as AccountMenuRows } from '@/domain/navigation/account-menu';
import { AccountMenu } from '@/ui/AccountMenu';
import { type AddressOption, AddressSearch } from '@/ui/AddressSearch';
import { Button } from '@/ui/Button';
import { Chips } from '@/ui/Chips';
import { FilterChips, filterChipClass, filterChipWideOnly } from '@/ui/FilterChips';
import { HeartButton } from '@/ui/HeartButton';
import { Keywords } from '@/ui/Keywords';
import { CodeInput } from '@/ui/CodeInput';
import { ChoiceGroup, SelectField, TextField } from '@/ui/Field';
import { Menu, MenuItem } from '@/ui/Menu';
import { OptionRow } from '@/ui/OptionRow';
import { PhotoUploader, type UploadedPhoto } from '@/ui/PhotoUploader';
import { type PlaceOption, PlaceSearch, type PlaceSuggestions } from '@/ui/PlaceSearch';
import { DateField, TimeField } from '@/ui/Pickers';
import { QuestionSteps } from '@/ui/QuestionSteps';
import { RangeSlider } from '@/ui/RangeSlider';
import { SearchBar } from '@/ui/SearchBar';
import { ListAndMap, useListAndMap } from '@/ui/ListAndMap';
import { PinPicker } from '@/ui/PinPicker';
import { type MapPins, SearchMap } from '@/ui/SearchMap';
import { Features } from '@/ui/Features';
import { HeartButton as Heart } from '@/ui/HeartButton';
import { HomeMap } from '@/ui/HomeMap';
import { ShareButton } from '@/ui/ShareButton';
import { Sheet } from '@/ui/Sheet';
import { ToastProvider, useToast } from '@/ui/Toast';
import styles from './ui.module.css';

/** The parts of the component page that need a browser: things that open, move or announce. */

/** Light, dark, or whatever the device is set to: `data-theme` on the page overrides the device. */
export function ThemeSwitch() {
  return (
    <Chips
      name="theme"
      legend="Theme"
      defaultValue="system"
      options={[
        { value: 'system', label: 'As this device' },
        { value: 'light', label: 'Light' },
        { value: 'dark', label: 'Dark' },
      ]}
      onChange={(event) => {
        const theme = event.target.value;
        if (theme === 'system') document.documentElement.removeAttribute('data-theme');
        else document.documentElement.setAttribute('data-theme', theme);
      }}
    />
  );
}

/** A control's own sheet (beside it above 900px), and a wide one. */
export function AnchoredSheetDemo() {
  const [open, setOpen] = useState<'beside' | 'wide' | null>(null);
  const chip = useRef<HTMLButtonElement>(null);
  const rents = ['€1,500', '€2,000', '€2,500'].map((rent) => ({ value: rent, label: rent }));
  const fields = (
    <div className={styles.row}>
      <SelectField
        name="ui-least"
        label="At least"
        options={[{ value: '', label: 'No min' }, ...rents]}
      />
      <SelectField
        name="ui-most"
        label="At most"
        options={[{ value: '', label: 'No max' }, ...rents]}
      />
    </div>
  );
  return (
    <div className={styles.row}>
      <Button ref={chip} onClick={() => setOpen('beside')}>
        Rent
      </Button>
      <Button onClick={() => setOpen('wide')}>Every filter</Button>
      <Sheet
        open={open === 'beside'}
        onClose={() => setOpen(null)}
        title="Rent a month"
        anchor={chip}
        footer={
          <Button variant="primary" onClick={() => setOpen(null)}>
            Show 12 homes
          </Button>
        }
      >
        {fields}
      </Sheet>
      <Sheet
        open={open === 'wide'}
        onClose={() => setOpen(null)}
        title="Filters"
        wide
        footer={
          <Button variant="primary" fullWidth="phone" onClick={() => setOpen(null)}>
            Show 12 homes
          </Button>
        }
      >
        {fields}
      </Sheet>
    </div>
  );
}

export function SheetDemo() {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState('');
  return (
    <div className={styles.row}>
      <Button onClick={() => setOpen(true)}>Change the viewing time</Button>
      {saved ? <p role="status">Moved to {saved}.</p> : null}
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Change the viewing time"
        description="12 Ranelagh Road. Everyone booked is told straight away."
        footer={
          <>
            <Button
              variant="primary"
              fullWidth="phone"
              onClick={() => {
                setSaved('6:30pm');
                setOpen(false);
              }}
            >
              Save the new time
            </Button>
            <Button variant="quiet" fullWidth="phone" onClick={() => setOpen(false)}>
              Keep it as it is
            </Button>
          </>
        }
      >
        <TextField
          name="sheet-note"
          label="A line for the people booked"
          hint="It goes in the email that tells them."
          optional
        />
      </Sheet>
    </div>
  );
}

export function MenuDemo() {
  const [chosen, setChosen] = useState('');
  const [order, setOrder] = useState('Newest first');
  return (
    <div className={styles.row}>
      <Menu label="More for 12 Ranelagh Road" align="start">
        <MenuItem icon={Pencil} onSelect={() => setChosen('Edit the home')}>
          Edit the home
        </MenuItem>
        <MenuItem icon={Share2} onSelect={() => setChosen('Share with the owner')}>
          Share with the owner
        </MenuItem>
        <MenuItem icon={Copy} href="#menu">
          Let it again
        </MenuItem>
        <MenuItem icon={Trash2} destructive onSelect={() => setChosen('Withdraw this letting')}>
          Withdraw this letting
        </MenuItem>
      </Menu>
      {/* UX-SR-22: a choice of one from a few, where the button says the one chosen. */}
      <Menu
        label="Order"
        triggerLabel={`Order: ${order}`}
        words
        align="start"
        trigger={
          <>
            <span>{order}</span>
            <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
          </>
        }
      >
        {['Newest first', 'Lowest rent first', 'Soonest to move into'].map((each) => (
          <MenuItem key={each} current={each === order} onSelect={() => setOrder(each)}>
            {each}
          </MenuItem>
        ))}
      </Menu>
      {chosen ? <p role="status">You chose: {chosen}.</p> : null}
    </div>
  );
}

/** The account menu on the avatar, as the navigation shows it. Nothing in it does anything here. */
export function AccountMenuDemo({ menu }: { menu: AccountMenuRows }) {
  const nothing = async () => undefined;
  return (
    <AccountMenu menu={menu} actions={{ signOut: nothing, switchTo: nothing, add: nothing }} />
  );
}

function ToastButtons() {
  const toast = useToast();
  const [removed, setRemoved] = useState(false);
  return (
    <div className={styles.stack}>
      <div className={styles.row}>
        <Button onClick={() => toast.show({ message: 'Saved' })}>Save</Button>
        <Button
          onClick={() => {
            setRemoved(true);
            toast.show({ message: 'Viewing time removed', undo: () => setRemoved(false) });
          }}
        >
          Remove a viewing time
        </Button>
      </div>
      <p className={styles.muted}>
        {removed
          ? 'Tuesday 24 November, 11am is removed. Undo is offered for ten seconds.'
          : 'Tuesday 24 November, 11am is in the calendar.'}
      </p>
    </div>
  );
}

export function ToastDemo() {
  return (
    <ToastProvider>
      <ToastButtons />
    </ToastProvider>
  );
}

export function PickerDemos() {
  const [date, setDate] = useState('');
  return (
    <div className={styles.fields}>
      <DateField
        name="demo-date"
        label="Viewing date"
        hint={date ? `The form is sent ${date}.` : 'Nothing chosen yet.'}
        value={date}
        onChange={setDate}
        min="2026-11-16"
        max="2027-01-31"
      />
      <DateField name="demo-date-chosen" label="Available from" defaultValue="2026-12-15" />
      <DateField
        name="demo-date-error"
        label="Pay by"
        error="Choose a date to pay by, on or before the day the tenancy starts."
      />
      <TimeField name="demo-time" label="From" from="08:00" until="21:00" />
      <TimeField name="demo-time-chosen" label="Until" defaultValue="18:30" stepMinutes={15} />
    </div>
  );
}

export function CodeDemo() {
  const [sent, setSent] = useState('');
  return (
    <div className={styles.fields}>
      <CodeInput
        name="demo-code"
        label="Enter the 6-digit code"
        hint="We sent it to ann@halcyon.test. It works for 10 minutes."
        onComplete={setSent}
      />
      <p role="status" className={styles.muted}>
        {sent
          ? `Sent ${sent} without a button.`
          : 'When the sixth digit goes in, the code sends itself.'}
      </p>
      <CodeInput
        name="demo-code-error"
        label="Enter the 6-digit code (wrong code)"
        defaultValue="481"
        error="That code isn’t right. Check the email and try again."
      />
    </div>
  );
}

/** Made-up addresses: the component page looks nothing up. */
const demoAddresses: AddressOption[] = [
  { id: 'a', label: '12 Ranelagh Road, Ranelagh, Dublin 6, D06 F2X3' },
  { id: 'b', label: '14 Ranelagh Road, Ranelagh, Dublin 6, D06 F2X5' },
  { id: 'c', label: '22 Harbour Row, Cobh, P24 H9W3' },
];
const findDemoAddresses = async (query: string) =>
  demoAddresses.filter((each) => each.label.toLowerCase().includes(query.toLowerCase()));

/** Address search: type three letters ("ran"), or something that isn't there ("zzz"). */
export function AddressSearchDemo() {
  const [picked, setPicked] = useState('');
  return (
    <div className={styles.fields}>
      <AddressSearch
        name="ui-address-search"
        label="Eircode or address"
        search={findDemoAddresses}
        notFound="We can’t find that. Check the Eircode, or enter the address yourself."
        onPick={(option) => setPicked(option.label)}
      />
      <AddressSearch
        name="ui-address-search-error"
        label="Eircode or address"
        search={findDemoAddresses}
        notFound="We can’t find that. Check the Eircode, or enter the address yourself."
        error="Choose an address from the list, or enter it yourself"
        onPick={(option) => setPicked(option.label)}
      />
      <p role="status">{picked ? `Picked: ${picked}` : ''}</p>
    </div>
  );
}

const demoPlaces: Array<PlaceOption & { group: string }> = [
  {
    group: 'Places',
    id: 'kinsale',
    name: 'Kinsale',
    label: 'Kinsale, Co. Cork',
    description: 'Co. Cork',
    icon: 'place',
  },
  {
    group: 'Places',
    id: 'kinsealy',
    name: 'Kinsealy',
    label: 'Kinsealy, Co. Dublin',
    description: 'Co. Dublin',
    icon: 'place',
  },
  {
    group: 'Streets',
    id: 'kinsale-road-ballyphehane-cork',
    name: 'Kinsale Road',
    label: 'Near Kinsale Road, Ballyphehane',
    description: 'Ballyphehane, Cork',
    icon: 'street',
  },
  {
    group: 'Landmarks',
    id: 'heuston-station-dublin-8',
    name: 'Heuston Station',
    label: 'Near Heuston Station, Dublin 8',
    description: 'Dublin 8',
    icon: 'station',
  },
];

/** A stand-in for Gaff's place index: "kins" finds places and a street; "kinsael" a near one. */
async function findDemoPlaces(query: string): Promise<PlaceSuggestions> {
  const typed = query.trim().toLowerCase();
  const group = (label: string, options: PlaceOption[]) => ({ label, options });
  if (!typed) return { groups: [group('Popular', [demoPlaces[0]!])], didYouMean: false };
  if (typed === 'kinsael') return { groups: [group('Places', [demoPlaces[0]!])], didYouMean: true };
  const found = demoPlaces.filter((p) => p.name.toLowerCase().startsWith(typed));
  const labels = [...new Set(found.map((p) => p.group))];
  return {
    groups: labels.map((label) =>
      group(
        label,
        found.filter((p) => p.group === label),
      ),
    ),
    didYouMean: false,
  };
}

/** Place search: focus it, type "kins", or a near spelling ("kinsael"). */
export function PlaceSearchDemo() {
  const [picked, setPicked] = useState('');
  return (
    <div className={styles.fields}>
      <PlaceSearch
        name="ui-place-search"
        label="Where"
        suggest={findDemoPlaces}
        onPick={(option) => setPicked(option.label)}
        notFound={(typed) => `No places match ‘${typed}’.`}
        didYouMeanLabel="Did you mean"
        foundWords={(count) => (count === 1 ? '1 place found' : `${count} places found`)}
      />
      <p role="status">{picked ? `Picked: ${picked}` : ''}</p>
    </div>
  );
}

/** Option rows: off, on with its one value, and a plain yes or no. */
/** Section 8, "Keywords" (UX-SR-53): the box, with two keywords already added. */
export function KeywordsDemo() {
  return (
    <Keywords
      name="ui-keywords"
      label="Keywords"
      placeholder="Garage, short term"
      add="Add"
      remove={(keyword) => `Remove ${keyword}`}
      most={MAX_KEYWORDS}
      read={keywordsOf}
      defaultValue={['balcony', 'short term']}
    />
  );
}

export function OptionRowDemo() {
  return (
    <div className={styles.fields}>
      <OptionRow
        name="ui-option-people"
        label="Most people"
        hint="The most people who can live there"
        defaultOn
      >
        <TextField
          name="ui-option-people-value"
          label="Most people who can live there"
          width="short"
          inputMode="numeric"
          defaultValue="3"
        />
      </OptionRow>
      <OptionRow
        name="ui-option-stay"
        label="Length of stay"
        hint="For people who plan to stay at least this long"
      >
        <TextField name="ui-option-stay-value" label="Months" width="short" />
      </OptionRow>
      <OptionRow
        name="ui-option-pets"
        label="No pets"
        hint="Assistance dogs are always welcome. They never count as pets."
        defaultOn
      />
    </div>
  );
}

/** A square of one colour, as a picture: the component page stores nothing. */
const swatch = (colour: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><rect width="4" height="3" fill="${colour}"/></svg>`,
  )}`;
const demoPhotos: UploadedPhoto[] = [
  { id: 'front', href: swatch('#2f5d9b') },
  { id: 'kitchen', href: swatch('#c98c3c') },
  { id: 'garden', href: swatch('#5a8c5a') },
  { id: 'plan', href: swatch('#ffffff'), kind: 'floor_plan' },
];

/**
 * Photo uploader: three photos and a floor plan (M44) to reorder, mark and remove, and room for
 * more. A photo added here is shown from the browser's own memory; one named "fail" doesn't
 * upload, to show that tile.
 */
export function PhotoUploaderDemo() {
  return (
    <PhotoUploader
      photos={demoPhotos}
      max={30}
      upload={async (data) => {
        const file = data.get('photo');
        if (!(file instanceof File) || file.name.includes('fail')) {
          return { ok: false, message: 'That photo is too big. Try one under 4 MB.' };
        }
        return {
          ok: true,
          photo: { id: `added-${Date.now()}`, href: swatch('#8a8a8a') },
        };
      }}
      remove={async () => undefined}
      reorder={async () => undefined}
      setKind={async () => undefined}
    />
  );
}

/** Questions one per screen: two made-up ones, sent nowhere. */
export function QuestionStepsDemo() {
  const need = (field: string) => (values: Readonly<Record<string, string>>) =>
    values[field] ? {} : ({ [field]: 'Choose one to carry on' } as Record<string, string>);
  return (
    <QuestionSteps
      label="A few quick questions"
      action={() => {}}
      defaults={{}}
      submit="Send my answers"
      pending="Sending…"
      steps={[
        {
          id: 'people',
          name: 'People',
          title: 'How many people would live here, including you?',
          lead: 'Halcyon Lettings asks everyone the same questions.',
          fields: ['demoPeople'],
          check: need('demoPeople'),
          content: ({ errors }) => (
            <ChoiceGroup
              name="demoPeople"
              legend="How many people would live here, including you?"
              hideLegend
              inline="pairs"
              error={errors.demoPeople}
              options={['1', '2', '3', '4', '5', '6 or more'].map((label) => ({
                value: label,
                label,
              }))}
            />
          ),
        },
        {
          id: 'pets',
          name: 'Pets',
          title: 'Do you have any pets?',
          fields: ['demoPets'],
          check: need('demoPets'),
          content: ({ errors }) => (
            <ChoiceGroup
              name="demoPets"
              legend="Do you have any pets?"
              hideLegend
              hint="Assistance dogs don’t count as pets."
              inline
              error={errors.demoPets}
              options={[
                { value: 'yes', label: 'Yes' },
                { value: 'no', label: 'No' },
              ]}
            />
          ),
        },
      ]}
    />
  );
}

/**
 * The search bar with chips (WP-21, Q60): the box with its suggestions, "Filters", "Save
 * search", and a chip per filter understood. The demo's form goes nowhere; pressing a chip says
 * which one. The heart is shown off and on.
 */
export function SearchBoxDemo() {
  return (
    <ToastProvider>
      <SearchBoxParts />
    </ToastProvider>
  );
}

function SearchBoxParts() {
  const toast = useToast();
  const [saved, setSaved] = useState(false);
  return (
    <div className={styles.fields}>
      <h3 id="ui-search-question" className="visually-hidden">
        Search homes to rent
      </h3>
      <SearchBar
        labelledBy="ui-search-question"
        placeholder="Area, road or what you’re looking for"
        examples={[
          { long: '2 bed in Dublin 6 under €2,000', short: '2 bed in Dublin 6' },
          { long: 'Studio in Galway available now', short: 'Studio in Galway' },
        ]}
        submitLabel="Search"
        action={() => toast.show({ message: 'Searched' })}
        primary={false}
        suggest={findDemoPlaces}
        placeIn={(typed) => (/\d/.test(typed) ? null : typed.trim().toLowerCase())}
        reads={(typed) => (/2.?bed/i.test(typed) ? ['2+ bedrooms'] : [])}
        words={{
          searchFor: 'Search for',
          didYouMean: 'Did you mean',
          found: (count) => (count === 1 ? '1 suggestion' : `${count} suggestions`),
          notFound: (typed) => `No places match ‘${typed}’.`,
          clear: 'Clear the search box',
        }}
      />
      <FilterChips
        label="What Gaff understood"
        filtersLabel="Filters"
        extra={
          <button
            type="button"
            className={filterChipClass}
            onClick={() => toast.show({ message: 'Save search pressed' })}
          >
            <Bell size={16} strokeWidth={2} aria-hidden="true" />
            <span>
              Save<span className={filterChipWideOnly}> search</span>
            </span>
          </button>
        }
        count={4}
        countSuffix="in use"
        chips={[
          { key: 'maxRent', label: 'Up to €2,400 a month' },
          { key: 'beds', label: '2+ bedrooms' },
          { key: 'moveIn', label: 'Move in', applied: false },
          { key: 'musts', label: '2 features' },
        ]}
        onFilters={() => toast.show({ message: 'Filters pressed' })}
        onChip={(key) => toast.show({ message: `Chip pressed: ${key}` })}
      />
      <div className={styles.row}>
        <HeartButton label="Save 2-bed apartment · Ranelagh, Dublin 6" onPress={() => {}} />
        <HeartButton
          label="Save 1-bed apartment · Rathmines, Dublin 6"
          saved={saved}
          onPress={() => setSaved((now) => !now)}
        />
      </div>
    </div>
  );
}

const demoPin = { lat: 53.3263, lng: -6.2563 };
const demoPinWords = {
  label: 'Map for placing the home’s pin',
  pin: 'The home’s pin',
  keyboard:
    'With the pin selected, the arrow keys move it about 10 metres. Hold Shift to move it 50.',
  movesLabel: 'Move the pin a step',
  moves: {
    north: 'Move the pin up',
    south: 'Move the pin down',
    west: 'Move the pin left',
    east: 'Move the pin right',
  },
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  standIn: 'Test map: not Google Maps',
};

/** M38: the pin picker, on the stand-in map, with a made-up street. */
export function PinPickerDemo() {
  const [point, setPoint] = useState(demoPin);
  return (
    <div className={styles.fields}>
      <PinPicker
        settings={{ provider: 'static' }}
        point={point}
        close
        streets={[
          {
            name: 'Example Road',
            line: [
              [
                { lat: 53.3258, lng: -6.2583 },
                { lat: 53.3268, lng: -6.2543 },
              ],
            ],
          },
        ]}
        words={demoPinWords}
        onMove={setPoint}
        onFailed={() => undefined}
      />
      <p role="status">
        {point.lat.toFixed(5)}, {point.lng.toFixed(5)}
      </p>
    </div>
  );
}

/**
 * Made-up homes, placed so the map shows each thing a pin can be at the size it opens at (Q72):
 * a home's rent; one rent partly over another; the homes at one place, with a plus (two flats in
 * one house, four in another, and a development's twelve alike homes); and homes too close to
 * show apart, as a count. In the order of a list: the first is in front.
 */
const demoHome = (
  id: string,
  lat: number,
  lng: number,
  rent: number,
  title: string,
  alike?: number,
) => ({
  id: id.repeat(12),
  lat,
  lng,
  rentCents: rent * 100,
  title,
  ...(alike ? { alike } : {}),
});
const demoPins: MapPins = {
  points: [
    demoHome('a', 53.32796, -6.26425, 2250, '2-bed apartment'),
    demoHome('b', 53.32796, -6.25975, 1850, '1-bed apartment'),
    demoHome('c', 53.32793, -6.2629, 1750, 'Studio'),
    demoHome('9', 53.32775, -6.2637, 1800, '1-bed apartment'),
    demoHome('d', 53.32661, -6.25255, 1950, '1-bed apartment'),
    demoHome('e', 53.32661, -6.25255, 2100, '2-bed apartment'),
    demoHome('f', 53.32392, -6.26245, 1700, '1-bed apartment'),
    demoHome('0', 53.32366, -6.26029, 1600, 'Studio'),
    demoHome('1', 53.32285, -6.25345, 1500, 'Studio'),
    demoHome('2', 53.32285, -6.25345, 1550, 'Studio'),
    demoHome('3', 53.32285, -6.25345, 1650, '1-bed apartment'),
    demoHome('4', 53.32285, -6.25345, 1900, '2-bed apartment'),
    demoHome('5', 53.32204, -6.25795, 2650, '12 alike homes · 2-bed apartment', 12),
  ],
  complete: true,
};
const demoFirstPins = Promise.resolve(demoPins);

// What the map asks of its page, made once: the map takes each as the same from draw to draw.
const demoArea = {
  kind: 'place',
  slug: 'example',
  box: { minLat: 53.32, minLng: -6.265, maxLat: 53.33, maxLng: -6.25 },
} as const;
const demoLoadPins = async () => demoPins;
const demoLoadCard = async (id: string) => {
  const home = demoPins.points.find((point) => point.id === id);
  return {
    id,
    href: '#',
    title: home ? listedRent(home) : '',
    line: `${home?.title ?? ''} · Example, Dublin`,
    free: 'Available now',
    photos: [],
  };
};
const demoNothing = () => undefined;
const demoOpenKind = () => 'larger' as const;

/** The map in a `ListAndMap`, with the control that gives it the list's space. */
function DemoMap() {
  const [hovered, setHovered] = useState<string | null>(null);
  const { expanded, toggleExpanded } = useListAndMap();
  return (
    <SearchMap
      settings={{ provider: 'static' }}
      area={demoArea}
      pinsKey="demo"
      firstPins={demoFirstPins}
      loadPins={demoLoadPins}
      loadCard={demoLoadCard}
      onSearchArea={demoNothing}
      onShapes={demoNothing}
      hovered={hovered}
      onHover={setHovered}
      count={demoNothing}
      openKind={demoOpenKind}
      expanded={expanded}
      onExpand={toggleExpanded}
    />
  );
}

/** M57, M117: the search map and its list, on the stand-in, with made-up pins. */
export function SearchMapDemo() {
  return (
    <ListAndMap
      words={{ showMap: 'Map', showList: 'List' }}
      list={<p>The list of homes sits here, complete without the map.</p>}
      map={
        <div className={styles.mapDemo}>
          <DemoMap />
        </div>
      }
    />
  );
}

/**
 * The range slider with its chart, over made-up rents: a few hundred homes, most of them
 * between €1,500 and €2,400. What is chosen is said under it, as the price boxes do in Search.
 */
export function RangeSliderDemo() {
  const [low, setLow] = useState<number | null>(1500);
  const [high, setHigh] = useState<number | null>(2600);
  const bars = [
    1, 2, 2, 4, 6, 9, 13, 18, 22, 27, 31, 34, 30, 33, 28, 24, 26, 19, 17, 13, 14, 10, 8, 9, 6, 5, 5,
    3, 4, 2, 2, 3, 1, 1, 2, 1, 0, 1, 0, 1,
  ];
  return (
    <div className={styles.fields}>
      <RangeSlider
        min={1000}
        max={5000}
        step={100}
        bars={bars}
        low={low}
        high={high}
        onChange={(nextLow, nextHigh) => {
          setLow(nextLow);
          setHigh(nextHigh);
        }}
        lowLabel="Minimum price"
        highLabel="Maximum price"
        say={(value, end) =>
          value === null ? (end === 'low' ? 'No min' : 'No max') : formatEuro(value * 100)
        }
      />
      <p className={styles.muted} aria-live="polite">
        {low === null ? 'No min' : formatEuro(low * 100)} to{' '}
        {high === null ? 'No max' : formatEuro(high * 100)}
      </p>
    </div>
  );
}

/** A made-up place with a few made-up streets, for the stand-in map on a home's page. */
const homeMapPoint = { lat: 53.3263, lng: -6.2563 };
const homeMapStreets = [
  {
    name: 'Sample Road',
    line: [
      [
        { lat: 53.3263, lng: -6.2605 },
        { lat: 53.3263, lng: -6.2521 },
      ],
    ],
  },
  {
    name: 'Example Avenue',
    line: [
      [
        { lat: 53.3285, lng: -6.2575 },
        { lat: 53.3241, lng: -6.2551 },
      ],
    ],
  },
  {
    name: 'Demo Terrace',
    line: [
      [
        { lat: 53.3249, lng: -6.26 },
        { lat: 53.3249, lng: -6.253 },
      ],
    ],
  },
];
const homeMapWords = {
  label: 'Map showing where 12 Sample Road is',
  approximate: 'Approximate location',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  failed: 'We couldn’t load the map. Try again in a moment.',
};

/**
 * Q89: the parts of a home's page that need a browser: Share and Save over the photos, the
 * features with their sheet, and the map, with a pin and as an area (a private landlord's home).
 */
export function HomePageDemos() {
  const [saved, setSaved] = useState(false);
  return (
    <ToastProvider>
      <div className={styles.fields}>
        <div className={styles.row}>
          <ShareButton
            label="Share 12 Sample Road"
            title="12 Sample Road, Ranelagh, Dublin 6"
            copied="Link copied"
          />
          <Heart
            label="Save 12 Sample Road"
            saved={saved}
            onPress={() => setSaved((now) => !now)}
          />
        </div>
        <Features
          title="Features"
          showAll="Show all 8"
          items={[
            { kind: 'parking', text: 'A parking space' },
            { kind: 'ensuites', text: '1 en-suite' },
            { kind: 'floor', text: '2nd floor, with a lift' },
            { kind: 'heating', text: 'Gas central heating' },
            { kind: 'outdoorSpace', text: 'Balcony' },
            { kind: 'washing_machine', text: 'Washing machine' },
            { kind: 'dishwasher', text: 'Dishwasher' },
            { kind: 'fact', text: 'Bins are collected on Tuesdays' },
          ]}
        />
        <HomeMap
          settings={{ provider: 'static' }}
          point={homeMapPoint}
          approximate={false}
          streets={homeMapStreets}
          words={homeMapWords}
        />
        <HomeMap
          settings={{ provider: 'static' }}
          point={homeMapPoint}
          approximate
          streets={homeMapStreets}
          words={homeMapWords}
        />
      </div>
    </ToastProvider>
  );
}
