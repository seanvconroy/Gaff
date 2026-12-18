import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import pg from 'pg';
import { aPng } from '../fixtures/photos';
import { E2E_DATABASE_URL } from '../../playwright.config';
import {
  expectAccessible,
  expectNoSidewaysScroll,
  isoDateInDays,
  pickDate,
  screenshot,
  settled,
} from './support';

/**
 * The search filters, as the founder agreed them on 16 December 2026 (Q75), over what came
 * before (Q65, Q74; UX-SR-16 to UX-SR-34): the row with Price, Bedrooms and Move in always on
 * it and nothing else until it is set; where a search looks in the search box itself, as chips,
 * with a distance round one place alone; the Filters sheet in parts, with nothing to pick from
 * a list: a price is typed, rooms and a lease are stepped to, dates come from a calendar and
 * the rest are chips; the count on its button, "Show closest homes" when nothing fits, and
 * "Clear". Four made-up homes in Dungarvan, which no other journey uses, put live straight into
 * the database, so what each search finds is known. Every journey is signed out.
 */
const phone = { width: 390, height: 844 };
const desktop = { width: 1280, height: 900 };
const widths = [
  ['390', phone],
  ['1280', desktop],
] as const;

async function asSystem<T extends pg.QueryResultRow>(sql: string, params: unknown[] = []) {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query('begin');
    await client.query("select set_config('app.rls_bypass', 'on', true)");
    const { rows } = await client.query<T>(sql, params);
    await client.query('commit');
    return rows;
  } finally {
    await client.end();
  }
}

interface Home {
  address: string;
  rent: number;
  beds: number;
  baths: number | null;
  type: string;
  furnished: string | null;
  parking: string | null;
  ber: string;
  /** The shortest lease its lister gives, in months; none said without it. */
  minStay?: number;
  more: Record<string, unknown> | null;
  /** Q84: what its lister wrote of it, which keywords are looked for in. */
  description?: string;
  availableInDays: number;
  minutesAgo: number;
}

/**
 * - 1 Abbeyside Road says everything, and was listed a minute ago. Its shortest lease is 6 months.
 * - 2 Abbeyside Road says some things: a garden, a dryer, no dishwasher, and nothing of its
 *   floor. A year's lease at least.
 * - 3 Abbeyside Road says nothing beyond what a home must.
 * - 4 Abbeyside Road says "no" to outdoor space and to a lift, isn't free for six weeks, and
 *   asks for two years.
 */
const homes: Home[] = [
  {
    address: '1 Abbeyside Road',
    rent: 1500,
    beds: 2,
    baths: 1,
    type: 'apartment',
    furnished: 'furnished',
    parking: 'space',
    ber: 'B2',
    minStay: 6,
    description: 'A bright flat with a south-facing balcony, and a Garage at the back.',
    more: {
      outdoorSpace: 'balcony',
      appliances: ['washing_machine', 'dishwasher'],
      floor: 2,
      lift: true,
      broadband: 'fibre',
    },
    availableInDays: 0,
    minutesAgo: 1,
  },
  {
    address: '2 Abbeyside Road',
    rent: 1800,
    beds: 3,
    baths: 2,
    type: 'house',
    furnished: 'unfurnished',
    parking: 'none',
    ber: 'D1',
    minStay: 12,
    description: 'A house with a conservatory. Short-term lets considered.',
    more: { outdoorSpace: 'garden', appliances: ['washing_machine', 'dryer'] },
    availableInDays: 0,
    minutesAgo: 30 * 60,
  },
  {
    address: '3 Abbeyside Road',
    rent: 1300,
    beds: 1,
    baths: null,
    type: 'apartment',
    furnished: null,
    parking: null,
    ber: 'C2',
    more: null,
    availableInDays: 0,
    minutesAgo: 5 * 24 * 60,
  },
  {
    address: '4 Abbeyside Road',
    rent: 2200,
    beds: 2,
    baths: 2,
    type: 'apartment',
    furnished: 'part_furnished',
    parking: 'street',
    ber: 'A3',
    minStay: 24,
    more: { outdoorSpace: 'none', appliances: ['dishwasher'], floor: 1, lift: false },
    availableInDays: 45,
    minutesAgo: 9 * 24 * 60,
  },
];

test.beforeAll(async () => {
  // Once a run: after a failure the next test starts a new worker, which runs this again.
  const made = await asSystem("select 1 from organisations where name = 'Comeragh Lettings'");
  if (made.length > 0) return;
  const userId = randomUUID();
  const [org] = await asSystem<{ id: string }>(
    `insert into organisations (name, kind, confirmed_at, psra_licence_number, inbound_slug)
     values ('Comeragh Lettings', 'agency', now(), '7770002', $1) returning id`,
    [`comeragh-${userId.slice(0, 8)}`],
  );
  await asSystem('insert into users (id, name, email) values ($1, $2, $3)', [
    userId,
    'Declan Test',
    `declan.${userId.slice(0, 8)}@comeragh.test`,
  ]);
  const photo = aPng([58, 95, 168]);
  for (const home of homes) {
    const [letting] = await asSystem<{ id: string }>(
      `insert into lettings (organisation_id, address_line1, area, county, monthly_rent_cents,
         available_from, property_type, bedrooms, bathrooms, furnished, parking, more_facts,
         criteria, stage, status, created_by, lead_user_id, live_at, ber_rating, description)
       values ($1, $2, 'Dungarvan', 'Waterford', $3, $4, $5, $6, $7, $8, $9, $10,
         $14, 'enquiries', 'live', $11, $11,
         now() - make_interval(mins => $12), $13, $15) returning id`,
      [
        org!.id,
        home.address,
        home.rent * 100,
        isoDateInDays(home.availableInDays),
        home.type,
        home.beds,
        home.baths,
        home.furnished,
        home.parking,
        home.more ? JSON.stringify(home.more) : null,
        userId,
        home.minutesAgo,
        home.ber,
        JSON.stringify({
          noPets: false,
          ...(home.minStay ? { minStayMonths: home.minStay } : {}),
        }),
        home.description ?? null,
      ],
    );
    const key = `homes/${org!.id}/${randomUUID()}.png`;
    await asSystem(
      'insert into dev_photo_store (key, content_type, bytes, size) values ($1, $2, $3, $4)',
      [key, 'image/png', photo, photo.length],
    );
    await asSystem(
      `insert into letting_photos (organisation_id, letting_id, position, storage_key,
         content_type, bytes, created_by)
       values ($1, $2, 0, $3, 'image/png', $4, $5)`,
      [org!.id, letting!.id, key, photo.length, userId],
    );
  }
});

const HERE = '/?where=dungarvan';
const DUNGARVAN = 'Dungarvan, Co. Waterford';
const bar = (page: Page) => page.getByRole('list', { name: 'What Gaff understood' });
const fits = (page: Page) =>
  page.getByRole('list', { name: /^Homes (to rent )?in Ireland$|^(\d+|Over 1,000) homes?$/ });
const closeList = (page: Page) => page.getByRole('list', { name: 'Close matches' });
const rents = (page: Page) => fits(page).getByRole('heading');
const box = (page: Page) => page.getByRole('combobox', { name: 'What are you looking for?' });
/** A stepper, by what it asks: its value, and its two buttons. */
const stepper = (within: Locator, name: string, buttons = name) => {
  const group = within.getByRole('group', { name, exact: true });
  return {
    value: group.getByRole('status'),
    fewer: group.getByRole('button', { name: `Fewer: ${buttons}` }),
    more: group.getByRole('button', { name: `More: ${buttons}` }),
  };
};

for (const [width, viewport] of widths) {
  test(`UX-SR-40, UX-SR-34, UX-SR-19, UX-SR-23, Q75: the row, the sheet in its parts, the count on its button, and a home that doesn’t say (${width})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto(HERE);
    // Q75, Q84, Q88: Distance (the search has a town), Price and Bedrooms are on the row before
    // they are set, and nothing else is. Where the search looks is the words in the search box,
    // and isn't counted.
    await expect(page.getByRole('button', { name: 'Distance' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save search' })).toBeVisible();
    await expect(bar(page).getByRole('button')).toHaveText(
      width === '390' ? ['Price', 'Beds', 'Filters'] : ['Price', 'Bedrooms', 'Move in', 'Filters'],
      { useInnerText: true },
    );
    await expect(bar(page).getByText('Dungarvan')).toHaveCount(0);
    await expect(box(page)).toHaveValue(DUNGARVAN);
    await expectNoSidewaysScroll(page);

    await bar(page).getByRole('button', { name: 'Filters', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Filters' });
    // UX-SR-42, Q78: one part for each thing asked, in the order a renter decides: does it fit
    // me, can I get it in time, what is it like. Q88: first, how far round the place to look.
    // No "Where" among them, and no line of help under any heading.
    await expect(sheet.getByRole('heading', { level: 3 })).toHaveText([
      'Distance',
      'Price',
      'Rooms',
      'Type of home',
      'Furnishing',
      'Move in',
      'Listed',
      'Lease length',
      'Features',
      'Keywords',
      'Energy rating',
    ]);
    await expect(sheet.getByText('The BER. A is the cheapest to heat.')).toHaveCount(0);
    await expect(sheet.getByText('How long you plan to stay')).toHaveCount(0);
    // Q75: nothing in the sheet opens a list to pick from.
    await expect(sheet.locator('select')).toHaveCount(0);
    await expect(sheet.getByRole('combobox')).toHaveCount(0);
    // Nothing here asks about the renter (UX-SR-32).
    await expect(sheet.getByText(/People|Do you have a pet/)).toHaveCount(0);
    // Q75: "Features" shows the six asked for most, then the rest behind "Show more".
    const features = sheet.getByRole('group', { name: 'Features', exact: true });
    await expect(features.getByRole('checkbox')).toHaveCount(6);
    await expect(features.getByRole('checkbox', { name: 'Pets allowed' })).toBeVisible();
    await expect(sheet.getByRole('group', { name: 'More features' })).toHaveCount(0);
    const more = sheet.getByRole('button', { name: 'Show more' });
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await more.click();
    await expect(
      sheet.getByRole('group', { name: 'More features' }).getByRole('checkbox'),
    ).toHaveCount(12);
    for (const label of [
      'Parking',
      'Washing machine',
      'Tumble dryer',
      'Dishwasher',
      'Bike storage',
      'Broadband',
      'Lift',
      'Step-free access',
      'Garden or patio',
      'Balcony or terrace',
      'Smoking allowed',
    ]) {
      await expect(sheet.getByRole('checkbox', { name: label, exact: true })).toBeVisible();
    }
    await expect(sheet.getByRole('button', { name: 'Show less' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    // UX-SR-19: the count is on the button, and changes with each choice.
    await expect(sheet.getByRole('button', { name: 'Show 4 homes' })).toBeVisible();
    await sheet.getByRole('checkbox', { name: 'Dishwasher' }).check();
    await expect(sheet.getByRole('button', { name: 'Show 2 homes' })).toBeVisible();
    await settled(page);
    await screenshot(page, `ux-sr-filters-count-${width}`);
    await expectAccessible(page);
    await sheet.getByRole('button', { name: 'Show 2 homes' }).click();
    await expect(page).toHaveURL(`${HERE}&dishwasher=yes`);
    await expect(page.getByRole('heading', { name: '2 homes' })).toBeVisible();
    await expect(rents(page)).toHaveText(['€1,500 a month', '€2,200 a month']);
    // A feature in use is a chip alongside the primary filters.
    await expect(page.getByRole('button', { name: 'Distance' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save search' })).toBeVisible();
    await expect(bar(page).getByRole('button')).toHaveText(
      width === '390'
        ? ['Price', 'Beds', 'Dishwasher', 'Filters']
        : ['Price', 'Bedrooms', 'Move in', 'Dishwasher', 'Filters'],
      { useInnerText: true },
    );
    // UX-SR-23, Q88: the home that doesn't say is a close match, with no word of why; the
    // one whose lister said it has none isn't shown.
    await expect(closeList(page).getByRole('heading')).toHaveText(['€1,300 a month']);
    await expect(page.getByRole('heading', { name: '€1,800 a month' })).toHaveCount(0);
    await expect(page.getByRole('main')).not.toContainText(/You asked|Doesn’t say/);
    await expectNoSidewaysScroll(page);
    await settled(page);
    await screenshot(page, `ux-sr-filters-doesnt-say-${width}`);
    await expectAccessible(page);
  });
}

test('UX-SR-38, Q75: a feature behind "Show more" stays asked for when it is out of view, and the features are one chip', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto(`${HERE}&parking=yes&dishwasher=yes`);
  await expect(rents(page)).toHaveText(['€1,500 a month', '€2,200 a month']);
  // Two features are one chip, which says how many.
  await bar(page).getByRole('button', { name: '2 features' }).click();
  const sheet = page.getByRole('dialog', { name: 'Features' });
  // One of the features behind "Show more" is asked for, so they are in view to begin with.
  await expect(sheet.getByRole('checkbox', { name: 'Dishwasher' })).toBeChecked();
  await expect(sheet.getByRole('checkbox', { name: 'Parking' })).toBeChecked();
  await sheet.getByRole('button', { name: 'Show less' }).click();
  await expect(sheet.getByRole('checkbox', { name: 'Dishwasher' })).toBeHidden();
  await expectAccessible(page);
  // Out of view, it is still asked for: the count and the search keep it.
  await sheet.getByRole('checkbox', { name: 'Outdoor space' }).check();
  await sheet.getByRole('button', { name: 'Show 1 home' }).click();
  await expect(page).toHaveURL(`${HERE}&parking=yes&outdoor=yes&dishwasher=yes`);
  await expect(bar(page).getByRole('button', { name: '3 features' })).toBeVisible();
  await expect(rents(page)).toHaveText(['€1,500 a month']);
  // "Clear" on a chip's own sheet clears what that chip asks, and nothing else.
  await bar(page).getByRole('button', { name: '3 features' }).click();
  await sheet.getByRole('button', { name: 'Clear' }).click();
  await expect(page).toHaveURL(HERE);
  await expect(rents(page)).toHaveCount(4);
});

test('UX-SR-39, Q75: when no home fits the button says "Show closest homes" and nothing more; "Clear" leaves where the search looks', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  // A dryer and a B or better: no home has both. One has the dryer; two have the rating.
  await page.goto(`${HERE}&dryer=yes&ber=B`);
  await expect(page.getByRole('heading', { name: 'No exact matches' })).toBeVisible();
  await bar(page).getByRole('button', { name: 'Filters', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Filters' });
  await expect(sheet.getByRole('button', { name: 'Show closest homes' })).toBeVisible();
  // Q75: no sentence about it, and no filter offered to drop.
  await expect(sheet.getByText('No home has all of this yet.')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: /^Without / })).toHaveCount(0);
  // One word for clearing, here as on a chip's own sheet.
  await expect(sheet.getByRole('button', { name: 'Clear', exact: true })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /^(Clear all|Remove)$/ })).toHaveCount(0);
  await settled(page);
  await screenshot(page, 'ux-sr-filters-closest-390');
  await expectAccessible(page);
  await sheet.getByRole('button', { name: 'Show closest homes' }).click();
  await expect(page).toHaveURL(`${HERE}&dryer=yes&ber=B`);
  // Q88: none is a close match. Three miss one of the two, each because its lister said so
  // (a rating below B; a list of appliances with no dryer in it); the fourth misses both.
  await expect(closeList(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'No exact matches' })).toBeVisible();

  // "Clear" on the whole sheet clears every filter, and the place stays in the search box.
  await bar(page).getByRole('button', { name: 'Filters', exact: true }).click();
  await sheet.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page).toHaveURL(HERE);
  await expect(box(page)).toHaveValue(DUNGARVAN);
  await expect(rents(page)).toHaveCount(4);
});

for (const [width, viewport] of widths) {
  test(`UX-SR-22: the results in the order the renter chose (${width})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(HERE);
    // Newest first unless asked.
    await expect(rents(page)).toHaveText([
      '€1,500 a month',
      '€1,800 a month',
      '€1,300 a month',
      '€2,200 a month',
    ]);
    const order = page.getByRole('button', { name: 'Sort, Newest first' });
    await order.click();
    const menu = page.getByRole('menu', { name: 'Order' });
    // Q75: "price", as on the filter.
    await expect(menu.getByRole('menuitemradio')).toHaveText([
      'Newest first',
      'Lowest price first',
      'Highest price first',
      'Soonest to move into',
    ]);
    await expect(menu.getByRole('menuitemradio', { name: 'Newest first' })).toBeChecked();
    await settled(page);
    await screenshot(page, `ux-sr-order-${width}`);
    await expectAccessible(page);
    await menu.getByRole('menuitemradio', { name: 'Lowest price first' }).click();
    await expect(page).toHaveURL(`${HERE}&sort=rent`);
    await expect(rents(page)).toHaveText([
      '€1,300 a month',
      '€1,500 a month',
      '€1,800 a month',
      '€2,200 a month',
    ]);
    await expect(page.getByRole('button', { name: 'Sort, Lowest price first' })).toBeVisible();
    // The order stays as the search changes.
    await bar(page)
      .getByRole('button', { name: /^(Beds|Bedrooms)$/ })
      .click();
    const beds = page.getByRole('dialog', { name: /^(Beds|Bedrooms)$/ });
    await stepper(beds, 'Bedrooms').more.click();
    await stepper(beds, 'Bedrooms').more.click();
    await beds.getByRole('button', { name: 'Show 3 homes' }).click();
    await expect(page).toHaveURL(`${HERE}&beds=2&sort=rent`);
    await expect(rents(page)).toHaveText(['€1,500 a month', '€1,800 a month', '€2,200 a month']);
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);
  });
}

test('UX-SR-36, UX-SR-41, Q75, Q79: the price is typed, Min and Max, with no chart over it, and what is wrong is said at the field', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  const charts: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/search/prices')) charts.push(request.url());
  });
  await page.goto(HERE);
  await bar(page).getByRole('button', { name: 'Price' }).click();
  const sheet = page.getByRole('dialog', { name: 'Price' });
  // Two boxes to type in, and no list to pick from.
  await expect(sheet.getByRole('textbox')).toHaveCount(2);
  await expect(sheet.locator('select')).toHaveCount(0);
  const [min, max] = [
    sheet.getByLabel('Min', { exact: true }),
    sheet.getByLabel('Max', { exact: true }),
  ];
  await expect(min).toHaveAttribute('placeholder', 'No min');
  await expect(max).toHaveAttribute('placeholder', 'No max');
  // UX-SR-41, Q79: the chart of rents is off, so there are the two boxes and nothing over them,
  // and nothing is asked of Gaff for one.
  await expect(sheet.getByRole('slider')).toHaveCount(0);
  await expect(sheet.locator('svg rect')).toHaveCount(0);
  await expect(sheet.getByText(/At least|At most/)).toHaveCount(0);
  // Q85: nothing typed in a price box is wrong, so there is no message. A box keeps only digits,
  // a price below the least a home is let for is brought up to it, and Max is never below Min:
  // each is settled as its box is left.
  await min.fill('lots');
  await expect(min).toHaveValue('');
  await min.fill('50');
  await min.blur();
  await expect(min).toHaveValue('100');
  await min.fill('2000');
  await max.fill('1500');
  await max.blur();
  await expect(max).toHaveValue('2,000');
  await expect(min).toHaveValue('2,000');
  await expect(sheet.getByText(/Enter a price|can’t be more/)).toHaveCount(0);
  await expectAccessible(page);
  await min.fill('1,400');
  await max.fill('1,900');
  await sheet.getByRole('button', { name: 'Show 2 homes' }).click();
  await expect(page).toHaveURL(`${HERE}&min=1400&max=1900`);
  await expect(bar(page).getByRole('button', { name: '€1,400 to €1,900 a month' })).toBeVisible();
  await expect(rents(page)).toHaveText(['€1,500 a month', '€1,800 a month']);
  // A price from the search's address is shown with its comma.
  await bar(page).getByRole('button', { name: '€1,400 to €1,900 a month' }).click();
  await expect(min).toHaveValue('1,400');
  await expect(max).toHaveValue('1,900');
  await sheet.getByRole('button', { name: 'Close' }).click();
  // The Filters sheet asks the price the same way.
  await bar(page).getByRole('button', { name: 'Filters', exact: true }).click();
  const filters = page.getByRole('dialog', { name: 'Filters' });
  await expect(filters.getByRole('textbox', { name: 'Min', exact: true })).toHaveValue('1,400');
  await expect(filters.getByRole('slider')).toHaveCount(0);
  await filters.getByRole('button', { name: 'Close' }).click();
  expect(charts).toEqual([]);
  // "Clear" takes the price off, and the chip says what it asks again.
  await bar(page).getByRole('button', { name: '€1,400 to €1,900 a month' }).click();
  await sheet.getByRole('button', { name: 'Clear' }).click();
  await expect(page).toHaveURL(HERE);
  await expect(bar(page).getByRole('button', { name: 'Price' })).toBeVisible();
});

for (const [width, viewport] of widths) {
  test(`UX-SR-36, UX-SR-40, Q75: rooms are stepped to, as a least, and a chip’s choices open beside it (${width})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto(HERE);
    await bar(page)
      .getByRole('button', { name: /^(Beds|Bedrooms)$/ })
      .click();
    const beds = page.getByRole('dialog', { name: /^(Beds|Bedrooms)$/ });
    // One press is one step: nothing opens, and nothing is typed.
    await expect(beds.locator('select')).toHaveCount(0);
    await expect(beds.getByRole('textbox')).toHaveCount(0);
    await expect(beds.getByText(/Exactly this many|At most|Max/)).toHaveCount(0);
    const bedrooms = stepper(beds, 'Bedrooms');
    await expect(bedrooms.value).toHaveText('Any');
    await expect(bedrooms.fewer).toBeDisabled();
    await bedrooms.more.click();
    await expect(bedrooms.value).toHaveText('1+');
    await bedrooms.more.click();
    await expect(bedrooms.value).toHaveText('2+');
    await expect(beds.getByRole('button', { name: 'Show 3 homes' })).toBeVisible();
    // UX-SR-33: above 900px the choices open beside their chip, with the page still in view.
    const chip = await bar(page)
      .getByRole('button', { name: /^(Beds|Bedrooms)$/ })
      .boundingBox();
    const panel = await beds.boundingBox();
    if (width === '1280') {
      expect(panel!.y).toBeGreaterThan(chip!.y + chip!.height - 1);
      expect(panel!.width).toBeLessThan(480);
    } else {
      expect(panel!.width).toBe(phone.width);
    }
    await settled(page);
    await screenshot(page, `ux-sr-filters-beds-${width}`);
    await expectAccessible(page);
    await beds.getByRole('button', { name: 'Show 3 homes' }).click();
    await expect(page).toHaveURL(`${HERE}&beds=2`);
    await expect(bar(page).getByRole('button', { name: '2+ bedrooms' })).toBeVisible();
    await expect(rents(page)).toHaveText(['€1,500 a month', '€1,800 a month', '€2,200 a month']);
    // One bedroom fewer is a close match, and its card says so by saying what it is.
    await expect(closeList(page).getByRole('heading')).toHaveText(['€1,300 a month']);
    // Bathrooms are asked the same way, from the sheet, and the run ends at "3+".
    await bar(page).getByRole('button', { name: 'Filters', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Filters' });
    await expect(stepper(sheet, 'Bedrooms').value).toHaveText('2+');
    const bathrooms = stepper(sheet, 'Bathrooms');
    await bathrooms.more.click();
    await bathrooms.more.click();
    await bathrooms.more.click();
    await expect(bathrooms.value).toHaveText('3+');
    await expect(bathrooms.more).toBeDisabled();
    await bathrooms.fewer.click();
    await expect(bathrooms.value).toHaveText('2+');
    await sheet.getByRole('button', { name: 'Show 2 homes' }).click();
    await expect(page).toHaveURL(`${HERE}&beds=2&baths=2`);
    await expect(bar(page).getByRole('button', { name: '2+ bathrooms' })).toBeVisible();
    await expect(rents(page)).toHaveText(['€1,800 a month', '€2,200 a month']);
    await expectNoSidewaysScroll(page);
  });
}

test('UX-SR-37, Q75: moving in is two optional dates, the earliest and the latest, and nothing else', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  const [from, to] = [isoDateInDays(30), isoDateInDays(60)];
  // Q84: moving in has no chip on the row until it is asked; then its chip opens the two dates.
  await page.goto(HERE);
  await expect(bar(page).getByRole('button', { name: /^Move in/ })).toHaveCount(0);
  await page.goto(`${HERE}&latest=${to}`);
  await bar(page)
    .getByRole('button', { name: /Move in by / })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Move in' });
  // Q75: no "Now", "Within a month" or "Choose dates": the two dates are there to begin with.
  await expect(sheet.getByRole('radio')).toHaveCount(0);
  await expect(sheet.getByText(/Within a month|Choose dates/)).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: /^Earliest/ })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /^Latest/ })).toBeVisible();
  await settled(page);
  await screenshot(page, 'ux-sr-filters-dates-390');
  await expectAccessible(page);
  // Chosen from the calendar, the count follows: one home comes free between the two days.
  await pickDate(page, 'Earliest', from, sheet);
  await sheet.getByRole('button', { name: 'Show 1 home' }).click();
  await expect(page).toHaveURL(`${HERE}&earliest=${from}&latest=${to}`);
  await expect(rents(page)).toHaveText(['€2,200 a month']);
  // The three free now are close: free early, with nothing said of how long they'd wait.
  await expect(closeList(page).getByRole('listitem')).toHaveCount(3);
  await expect(bar(page).getByRole('button', { name: /Move in \d/ })).toBeVisible();
  // Either date on its own. Up to a day: the homes free by then, the ones free now among them.
  await page.goto(`${HERE}&latest=${isoDateInDays(20)}`);
  await expect(rents(page)).toHaveText(['€1,500 a month', '€1,800 a month', '€1,300 a month']);
  await expect(bar(page).getByRole('button', { name: /Move in by / })).toBeVisible();
  // Free twenty-five days after the latest day asked: within thirty, so a close match (Q88).
  await expect(closeList(page).getByRole('heading')).toHaveText(['€2,200 a month']);
  await page.goto(`${HERE}&earliest=${from}`);
  await expect(rents(page)).toHaveText(['€2,200 a month']);
  await expect(bar(page).getByRole('button', { name: /Move in from / })).toBeVisible();
  // An address from before still opens the search it was: free by that day, or free now.
  await page.goto(`${HERE}&from=${isoDateInDays(20)}`);
  await expect(page.getByRole('heading', { name: '3 homes' })).toBeVisible();
  await page.goto(`${HERE}&when=now`);
  await expect(page.getByRole('heading', { name: '3 homes' })).toBeVisible();
  await expect(bar(page).getByRole('button', { name: 'Move in now' })).toBeVisible();
});

test('UX-SR-37: beside its chip, a date’s calendar opens inside the sheet, and Escape closes the calendar alone', async ({
  page,
}) => {
  await page.setViewportSize(desktop);
  // Q84: moving in is a chip once it is asked.
  await page.goto(`${HERE}&earliest=${isoDateInDays(10)}`);
  await bar(page)
    .getByRole('button', { name: /Move in from / })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Move in' });
  await sheet.getByRole('button', { name: /^Latest/ }).click();
  const calendar = page.getByRole('dialog', { name: 'Choose a date' });
  await expect(calendar).toBeVisible();
  // The calendar is no wider than the sheet it was opened from, and inside it on both sides.
  const [outer, inner] = [await sheet.boundingBox(), await calendar.boundingBox()];
  expect(inner!.x).toBeGreaterThanOrEqual(outer!.x);
  expect(inner!.x + inner!.width).toBeLessThanOrEqual(outer!.x + outer!.width);
  // Escape closes the calendar, and the sheet it was opened from stays.
  await page.keyboard.press('Escape');
  await expect(calendar).toBeHidden();
  await expect(sheet.getByRole('button', { name: /^Latest/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
});

for (const [width, viewport] of widths) {
  test(`UX-SR-66, Q88: the place is the words in the search box, and the distance round it is its own control (${width})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto(HERE);
    // A location search like any other: the place is the box's words. No chip in it, and
    // nothing that says "Add" or "Change".
    await expect(box(page)).toHaveValue(DUNGARVAN);
    await expect(page.getByRole('search').getByRole('button', { name: /^Remove / })).toHaveCount(0);
    await expect(box(page)).toHaveAttribute('placeholder', 'Search by area');
    // Left as it is, Search does nothing: the page is already this search.
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL(HERE);

    // How far round the place to look is its own control on the bar, as Rightmove and Zoopla
    // have it, with the count on its button like any other filter.
    await page.getByRole('button', { name: 'Distance' }).click();
    const sheet = page.getByRole('dialog', { name: 'Distance' });
    const distance = sheet.getByRole('group', { name: 'Distance' });
    await expect(distance.locator('label')).toHaveText([
      'This area only',
      '+ 1 km',
      '+ 2 km',
      '+ 5 km',
      '+ 10 km',
    ]);
    await expect(distance.getByRole('radio', { name: 'This area only' })).toBeChecked();
    await settled(page);
    await screenshot(page, `ux-sr-filters-distance-${width}`);
    await expectAccessible(page);
    await distance.getByRole('radio', { name: '+ 5 km' }).check();
    await sheet.getByRole('button', { name: 'Show 4 homes' }).click();
    await expect(page).toHaveURL(`${HERE}&km=5`);
    // The chip says the distance; the box says the place, and only the place.
    await expect(page.getByRole('button', { name: '+ 5 km' })).toBeVisible();
    await expect(box(page)).toHaveValue(DUNGARVAN);
    await expect(rents(page)).toHaveCount(4);
    // "Clear", on the chip's own choices, is this area only again.
    await page.getByRole('button', { name: '+ 5 km' }).click();
    await sheet.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page).toHaveURL(HERE);

    // Picking another place searches there, and leaves the rest of the search as it was,
    // its distance too.
    await page.goto(`${HERE}&km=5&beds=2`);
    await box(page).fill('Lismore');
    await page.getByRole('option', { name: 'Lismore Co. Waterford', exact: true }).click();
    await expect(page).toHaveURL('/?where=lismore&km=5&beds=2');
    await expect(box(page)).toHaveValue('Lismore, Co. Waterford');
    await expect(page.getByRole('button', { name: '+ 5 km' })).toBeVisible();
    await settled(page);
    await screenshot(page, `q88-location-${width}`);
    await expectAccessible(page);
    // So does a place typed and searched.
    await box(page).fill('Dungarvan');
    await box(page).press('Enter');
    await expect(page).toHaveURL(`${HERE}&km=5&beds=2`);
    // An address that names two places, as one could until Q87, opens on the first.
    await page.goto('/?where=dungarvan%2Clismore&beds=2');
    await expect(box(page)).toHaveValue(DUNGARVAN);
    // The box's own clear button empties it; searched empty, the search looks everywhere, and
    // has no distance to ask.
    await page.getByRole('button', { name: 'Clear the search box' }).click();
    await expect(box(page)).toHaveValue('');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL('/?beds=2');
    await expect(page.getByRole('button', { name: 'Distance' })).toHaveCount(0);
    // The Filters sheet asks the distance too, first.
    await page.goto(HERE);
    await bar(page).getByRole('button', { name: 'Filters', exact: true }).click();
    const filters = page.getByRole('dialog', { name: 'Filters' });
    await expect(filters.getByRole('group').first()).toHaveAccessibleName('Distance');
    await expectNoSidewaysScroll(page);
  });
}

test('UX-SR-38, Q75: the lease is a range, Min and Max, over the shortest lease a lister gives', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto(HERE);
  await bar(page).getByRole('button', { name: 'Filters', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Filters' });
  const least = stepper(sheet, 'Min', 'Lease length, Min');
  const most = stepper(sheet, 'Max', 'Lease length, Max');
  await expect(least.value).toHaveText('Any');
  // Q84: the lengths Daft asks in: 3, 6 and 9 months, then 1, 2 and 3 years.
  for (const length of ['3 months', '6 months', '9 months', '1 year']) {
    await least.more.click();
    await expect(least.value).toHaveText(length);
  }
  // Two homes ask for a year or more.
  await expect(sheet.getByRole('button', { name: 'Show 2 homes' })).toBeVisible();
  for (let step = 0; step < 4; step++) await most.more.click();
  await expect(most.value).toHaveText('1 year');
  await expectAccessible(page);
  await sheet.getByRole('button', { name: 'Show 1 home' }).click();
  await expect(page).toHaveURL(`${HERE}&minlease=12&maxlease=12`);
  await expect(bar(page).getByRole('button', { name: 'Lease 1 year' })).toBeVisible();
  await expect(rents(page)).toHaveText(['€1,800 a month']);
  // Its own chip opens the two steppers, and nothing else.
  await bar(page).getByRole('button', { name: 'Lease 1 year' }).click();
  const lease = page.getByRole('dialog', { name: 'Lease length' });
  await expect(stepper(lease, 'Min', 'Lease length, Min').value).toHaveText('1 year');
  await expect(lease.getByText('How long you plan to stay')).toHaveCount(0);
  await lease.getByRole('button', { name: 'Close' }).click();

  // Up to a year: a home that asks for no shortest lease fits; one that asks for two doesn't.
  await page.goto(`${HERE}&maxlease=12`);
  await expect(bar(page).getByRole('button', { name: 'Lease up to 1 year' })).toBeVisible();
  await expect(rents(page)).toHaveText(['€1,500 a month', '€1,800 a month', '€1,300 a month']);
  // Q88: the home whose lister asks for two years is no close match.
  await expect(closeList(page)).toHaveCount(0);
  // From a year: a home that doesn't say is close (UX-SR-23); one that says six months isn't.
  await page.goto(`${HERE}&minlease=12`);
  await expect(bar(page).getByRole('button', { name: 'Lease from 1 year' })).toBeVisible();
  await expect(rents(page)).toHaveText(['€1,800 a month', '€2,200 a month']);
  await expect(closeList(page).getByRole('heading')).toHaveText(['€1,300 a month']);
});

test('Q84: keywords are typed under Features, looked for in what a lister wrote, and a home that doesn’t say one is close', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto(HERE);
  await bar(page).getByRole('button', { name: 'Filters', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Filters' });
  const typed = sheet.getByRole('textbox', { name: 'Keywords' });
  // Enter adds what is typed, as a chip that pressing takes out. Any case finds any case.
  await typed.fill('GARAGE');
  await typed.press('Enter');
  await expect(sheet.getByRole('button', { name: 'Remove garage' })).toBeVisible();
  await expect(typed).toHaveValue('');
  await expect(sheet.getByRole('button', { name: 'Show 1 home' })).toBeVisible();
  // What is typed counts before it is added: no home says both.
  await typed.fill('Short-term');
  await expect(sheet.getByRole('button', { name: 'Show closest homes' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(sheet.getByRole('button', { name: 'Remove short term' })).toBeVisible();
  await settled(page);
  await screenshot(page, 'ux-sr-filters-keywords-390');
  await expectAccessible(page);
  await sheet.getByRole('button', { name: 'Remove garage' }).click();
  await sheet.getByRole('button', { name: 'Show 1 home' }).click();
  await expect(page).toHaveURL(`${HERE}&kw=short+term`);
  await expect(rents(page)).toHaveText(['€1,800 a month']);
  // The others don't mention it, which isn't a home saying no: they are close.
  await expect(closeList(page).getByRole('listitem')).toHaveCount(3);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  // Its own chip opens the box and its keywords, and "Clear" takes them off.
  await bar(page).getByRole('button', { name: '‘short term’' }).click();
  const own = page.getByRole('dialog', { name: 'Keywords' });
  await expect(own.getByRole('button', { name: 'Remove short term' })).toBeVisible();
  await own.getByRole('button', { name: 'Clear' }).click();
  await expect(page).toHaveURL(HERE);
  // Part of a word isn't the word, and several keywords are one chip.
  await page.goto(`${HERE}&kw=garage,balcon`);
  await expect(bar(page).getByRole('button', { name: '2 keywords' })).toBeVisible();
  await expect(fits(page)).toHaveCount(0);
  await expect(closeList(page).getByRole('listitem').first()).toBeVisible();
});

test('UX-SR-38, UX-SR-32, Q75: the kinds of home and of furnishing, "Listed", and an address from before', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto(HERE);
  await bar(page).getByRole('button', { name: 'Filters', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Filters' });
  // Q75: an apartment, a studio or a house. A duplex is an apartment.
  await expect(
    sheet.getByRole('group', { name: 'Type of home' }).getByRole('checkbox'),
  ).toHaveCount(3);
  for (const kind of ['Apartment', 'Studio', 'House']) {
    await expect(sheet.getByRole('checkbox', { name: kind, exact: true })).toBeVisible();
  }
  await expect(sheet.getByText('Duplex')).toHaveCount(0);
  await expect(sheet.getByRole('group', { name: 'Listed' }).getByRole('radio')).toHaveCount(6);
  await sheet.getByRole('checkbox', { name: 'Part furnished' }).check();
  await sheet.getByRole('checkbox', { name: 'Unfurnished', exact: true }).check();
  await sheet.getByRole('radio', { name: 'Last 14 days' }).check();
  await sheet.getByRole('button', { name: 'Show 2 homes' }).click();
  await expect(page).toHaveURL(`${HERE}&furnishing=part_furnished%2Cunfurnished&new=14`);
  await expect(
    bar(page).getByRole('button', { name: '2 furnishing options, Part furnished or unfurnished' }),
  ).toHaveText('2 furnishing options');
  await bar(page)
    .getByRole('button', { name: /more applied filters/i })
    .click();
  await expect(
    page
      .getByRole('dialog', { name: 'More applied filters' })
      .getByText('Listed in the last 14 days'),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(rents(page)).toHaveText(['€1,800 a month', '€2,200 a month']);
  await page.goto(`${HERE}&type=house`);
  await expect(bar(page).getByRole('button', { name: 'House', exact: true })).toBeVisible();
  await expect(rents(page)).toHaveText(['€1,800 a month']);
  // An address from before still opens the nearest search there is now: "exactly 2" is 2 or
  // more, a stay of a year is a lease of up to a year, a duplex is an apartment, and how many
  // people is asked of no home.
  await page.goto(
    `${HERE}&furnished=yes&exact=yes&beds=2&maxbeds=2&stay=year&people=3&type=duplex`,
  );
  await expect(bar(page).getByRole('button', { name: 'Apartment' })).toBeVisible();
  await bar(page)
    .getByRole('button', { name: /more applied filters/i })
    .click();
  const overflow = page.getByRole('dialog', { name: 'More applied filters' });
  await expect(
    overflow.getByRole('button', { name: 'Furnishing Furnished', exact: true }),
  ).toBeVisible();
  await expect(
    overflow.getByRole('button', { name: 'Lease length Lease up to 1 year', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(rents(page)).toHaveText(['€1,500 a month']);
});

test('UX-SR-16, UX-SR-23: "Ground floor or a lift", and "Listed", from a search’s address', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto(`${HERE}&access=yes`);
  await expect(rents(page)).toHaveText(['€1,500 a month']);
  // Q88: the two that don't say are close; the one upstairs with no lift, as its lister said,
  // isn't shown.
  await expect(closeList(page).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: '€2,200 a month' })).toHaveCount(0);
  // "Listed": the two homes listed in the last three days, and an older one is never close.
  await page.goto(`${HERE}&new=3`);
  await expect(rents(page)).toHaveText(['€1,500 a month', '€1,800 a month']);
  await expect(closeList(page)).toHaveCount(0);
  await expect(bar(page).getByRole('button', { name: 'Listed in the last 3 days' })).toBeVisible();
});

test('UX-SR-25, UX-SR-22: the search box reads the filters, and the order, in a sentence', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto('/');
  await box(page).fill('2 bed in Dungarvan with a dishwasher, B rated, cheapest first');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL('/?where=dungarvan&beds=2&dishwasher=yes&ber=B&sort=rent');
  await bar(page)
    .getByRole('button', { name: /more applied filters/i })
    .click();
  await page
    .getByRole('dialog', { name: 'More applied filters' })
    .getByRole('button', { name: /BER B or better/ })
    .click();
  await expect(
    page.getByRole('dialog', { name: 'Energy rating' }).getByRole('radio', { name: 'B or better' }),
  ).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(box(page)).toHaveValue(DUNGARVAN);
  await expect(rents(page)).toHaveText(['€1,500 a month', '€2,200 a month']);
  await expect(page.getByRole('button', { name: 'Sort, Lowest price first' })).toBeVisible();
});

test('UX-SR-27: a home listed today says "New today" on its photo', async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto(HERE);
  const cards = fits(page).getByRole('listitem');
  const tag = cards.filter({ hasText: '€1,500 a month' }).getByText('New today');
  await expect(tag).toBeVisible();
  await expect(fits(page).getByText('New today')).toHaveCount(1);
  // Nothing lies over it: it is in front of the home's photos, which lie over the card's link.
  await tag.scrollIntoViewIfNeeded();
  expect(
    await tag.evaluate((el: HTMLElement) => {
      // A press goes through the tag to the photos, so it is asked as if it took presses.
      el.style.pointerEvents = 'auto';
      const box = el.getBoundingClientRect();
      const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      el.style.pointerEvents = '';
      return top === el;
    }),
  ).toBe(true);
  await settled(page);
  await screenshot(page, 'ux-sr-new-today-390');
  await expectAccessible(page);
});

test('applied groups resize into one row and edit independently from the overflow sheet', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto(HERE + '&max=2300&beds=2&type=house&furnishing=furnished&parking=yes&pets=yes');
  const chips = bar(page).getByRole('button');
  await expect(chips).toHaveText(['Up to €2,300', '2+ beds', 'House', '+2', 'Filters']);
  await page.setViewportSize({ width: 320, height: 680 });
  await expect(chips).toHaveText(['Up to €2,300', '2+ beds', '+3', 'Filters']);
  await expectNoSidewaysScroll(page);
  await page.setViewportSize(phone);
  await bar(page).getByRole('button', { name: /^\+2/ }).click();
  const extra = page.getByRole('dialog', { name: 'More applied filters' });
  await expect(extra.getByRole('button', { name: /Furnished/ })).toBeVisible();
  await page.setViewportSize(desktop);
  await expect(extra).toHaveCount(0);
  await page.setViewportSize(phone);
  const more = bar(page).getByRole('button', { name: /^\+2/ });
  await expect(more).toBeVisible();
  await expect(extra).toHaveCount(0);
  await more.click();
  await extra.getByRole('button', { name: /Features/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Features' });
  await expect(sheet.getByRole('checkbox', { name: 'Parking' })).toBeChecked();
  await expect(sheet.getByRole('checkbox', { name: 'Pets allowed' })).toBeChecked();
  await sheet.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page).not.toHaveURL(/parking=|pets=/);
  await page.setViewportSize(desktop);
  await expect(chips).toHaveText([
    'Up to €2,300',
    '2+ beds',
    'Move in',
    'House',
    'Furnished',
    'Filters',
  ]);
  await expect(box(page)).toHaveValue(DUNGARVAN);
});

test('a relative move-in date survives editing another filter and switching from map to list', async ({
  page,
}) => {
  await page.setViewportSize(desktop);
  await page.goto(HERE + '&when=month&sort=rent&view=map');
  await bar(page).getByRole('button', { name: 'Filters', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Filters' });
  await expect(sheet.getByRole('checkbox', { name: 'Move in within a month' })).toBeChecked();
  await sheet.getByRole('checkbox', { name: 'Apartment', exact: true }).check();
  await sheet.getByRole('button', { name: 'Show 2 homes' }).click();
  await expect(page).toHaveURL(/type=apartment/);
  await page.getByRole('link', { name: 'List', exact: true }).click();
  await expect(page).not.toHaveURL(/view=map/);
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({
    where: 'dungarvan',
    when: 'month',
    sort: 'rent',
    type: 'apartment',
  });
  await bar(page)
    .getByRole('button', { name: /Move in within a month/ })
    .click();
  await page
    .getByRole('dialog', { name: 'Move in' })
    .getByRole('button', { name: 'Clear', exact: true })
    .click();
  await expect(page).not.toHaveURL(/when=/);
  // The apartment available in 45 days now joins the two available immediately.
  await expect(rents(page)).toHaveText(['€1,300 a month', '€1,500 a month', '€2,200 a month']);
});
