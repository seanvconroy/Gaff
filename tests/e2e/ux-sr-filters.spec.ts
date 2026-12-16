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
         criteria, stage, status, created_by, lead_user_id, live_at, ber_rating)
       values ($1, $2, 'Dungarvan', 'Waterford', $3, $4, $5, $6, $7, $8, $9, $10,
         $14, 'enquiries', 'live', $11, $11,
         now() - make_interval(mins => $12), $13) returning id`,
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
  page.getByRole('list', { name: /fits? what you asked$|^(\d+|Over 1,000) homes?$/ });
const closeList = (page: Page) => page.getByRole('list', { name: 'Close to what you asked' });
const rents = (page: Page) => fits(page).getByRole('heading');
const box = (page: Page) => page.getByRole('combobox', { name: 'What are you looking for?' });
/** The places in the search box: the first list of them (open, the list under it has them too). */
const inBox = (page: Page) => page.getByRole('search').getByRole('list', { name: 'Where' }).first();
/** Every chosen place in full, at the head of the open list. */
const inList = (page: Page) => page.getByRole('search').getByRole('list', { name: 'Where' }).last();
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
    // Q75: Price, Bedrooms and Move in are on the row before they are set, and nothing else is.
    // Where the search looks isn't a filter: it is in the search box, and isn't counted.
    await expect(bar(page).getByRole('button')).toHaveText([
      'Filters',
      'Save search',
      'Price',
      'Bedrooms',
      'Move in',
    ]);
    await expect(bar(page).getByText('Dungarvan')).toHaveCount(0);
    await expect(inBox(page).getByRole('button', { name: `Remove ${DUNGARVAN}` })).toBeVisible();
    await expectNoSidewaysScroll(page);

    await bar(page).getByRole('button', { name: 'Filters' }).click();
    const sheet = page.getByRole('dialog', { name: 'Filters' });
    // UX-SR-42, Q78: one part for each thing asked, in the order a renter decides: does it fit
    // me, can I get it in time, what is it like. No "Where" among them, and no line of help
    // under any heading.
    await expect(sheet.getByRole('heading', { level: 3 })).toHaveText([
      'Price',
      'Rooms',
      'Type of home',
      'Furnishing',
      'Move in',
      'Listed',
      'Lease length',
      'Features',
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
    await expect(features.getByRole('checkbox', { name: 'Pets considered' })).toBeVisible();
    await expect(sheet.getByRole('group', { name: 'More features' })).toHaveCount(0);
    const more = sheet.getByRole('button', { name: 'Show more' });
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await more.click();
    await expect(
      sheet.getByRole('group', { name: 'More features' }).getByRole('checkbox'),
    ).toHaveCount(5);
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
    await expect(page.getByRole('heading', { name: '2 homes fit what you asked' })).toBeVisible();
    await expect(rents(page)).toHaveText(['€1,500 a month', '€2,200 a month']);
    // A feature in use is a chip on the row, and "Filters" counts it.
    await expect(bar(page).getByRole('button')).toHaveText([
      'Filters1 in use',
      'Save search',
      'Price',
      'Bedrooms',
      'Move in',
      'Dishwasher',
    ]);
    // UX-SR-23: one home says it has none; one doesn't say, and says so. Neither is hidden.
    await expect(closeList(page).getByRole('listitem')).toHaveCount(2);
    await expect(closeList(page).getByText('No dishwasher. You asked for one.')).toBeVisible();
    await expect(
      closeList(page).getByText('Doesn’t say whether it has a dishwasher. You asked for one.'),
    ).toBeVisible();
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
  // One of the five behind "Show more" is asked for, so they are in view to begin with.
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
  await expect(page.getByRole('heading', { name: 'No homes match yet.' })).toBeVisible();
  await bar(page).getByRole('button', { name: 'Filters' }).click();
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
  // Three homes each miss on one of the two; the fourth misses both, and isn't shown.
  await expect(closeList(page).getByRole('listitem')).toHaveCount(3);

  // "Clear" on the whole sheet clears every filter, and the place stays in the search box.
  await bar(page).getByRole('button', { name: 'Filters' }).click();
  await sheet.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page).toHaveURL(HERE);
  await expect(inBox(page).getByRole('button', { name: `Remove ${DUNGARVAN}` })).toBeVisible();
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
    const order = page.getByRole('button', { name: 'Order: Newest first' });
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
    await expect(page.getByRole('button', { name: 'Order: Lowest price first' })).toBeVisible();
    // The order stays as the search changes.
    await bar(page).getByRole('button', { name: 'Bedrooms' }).click();
    const beds = page.getByRole('dialog', { name: 'Bedrooms' });
    await stepper(beds, 'Bedrooms').more.click();
    await stepper(beds, 'Bedrooms').more.click();
    await beds.getByRole('button', { name: 'Show 3 homes' }).click();
    await expect(page).toHaveURL(`${HERE}&beds=2&sort=rent`);
    await expect(rents(page)).toHaveText(['€1,500 a month', '€1,800 a month', '€2,200 a month']);
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);
  });
}

test('UX-SR-36, Q75: the price is typed, Min and Max, and what is wrong is said at the field', async ({
  page,
}) => {
  await page.setViewportSize(phone);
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
  // UX-SR-41: an empty box says where the line over it ends, once the chart has come.
  await expect(min).toHaveAttribute('placeholder', '1,200');
  await expect(max).toHaveAttribute('placeholder', '2,200+');
  await expect(sheet.getByText(/At least|At most/)).toHaveCount(0);
  await min.fill('2000');
  await max.fill('1500');
  await sheet.getByRole('button', { name: /^Show / }).click();
  await expect(sheet.getByText('Min can’t be more than Max.')).toBeVisible();
  await expectAccessible(page);
  await min.fill('lots');
  await sheet.getByRole('button', { name: /^Show / }).click();
  await expect(sheet.getByText('Enter a price in euro, like 2,400.')).toBeVisible();
  await min.fill('1,400');
  await max.fill('1,900');
  await sheet.getByRole('button', { name: 'Show 2 homes' }).click();
  await expect(page).toHaveURL(`${HERE}&min=1400&max=1900`);
  await expect(bar(page).getByRole('button', { name: '€1,400 to €1,900 a month' })).toBeVisible();
  await expect(rents(page)).toHaveText(['€1,500 a month', '€1,800 a month']);
  // "Clear" takes the price off, and the chip says what it asks again.
  await bar(page).getByRole('button', { name: '€1,400 to €1,900 a month' }).click();
  await sheet.getByRole('button', { name: 'Clear' }).click();
  await expect(page).toHaveURL(HERE);
  await expect(bar(page).getByRole('button', { name: 'Price' })).toBeVisible();
});

for (const [width, viewport] of widths) {
  test(`UX-SR-41, Q77: the price on a chart, a handle at each end of it, and the two boxes under it (${width})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto(HERE);
    await bar(page).getByRole('button', { name: 'Price' }).click();
    const sheet = page.getByRole('dialog', { name: 'Price' });
    const low = sheet.getByRole('slider', { name: 'Minimum price' });
    const high = sheet.getByRole('slider', { name: 'Maximum price' });
    const [min, max] = [
      sheet.getByLabel('Min', { exact: true }),
      sheet.getByLabel('Max', { exact: true }),
    ];
    // Dungarvan's four homes are €1,300 to €2,200: a line of €1,000, from €1,200.
    await expect(low).toHaveAttribute('aria-valuemin', '1200');
    await expect(high).toHaveAttribute('aria-valuemax', '2200');
    // A handle at its end is no limit, and its box is empty, saying where the line ends.
    await expect(low).toHaveAttribute('aria-valuetext', 'No min');
    await expect(high).toHaveAttribute('aria-valuetext', 'No max');
    await expect(min).toHaveValue('');
    await expect(min).toHaveAttribute('placeholder', '1,200');
    await expect(max).toHaveAttribute('placeholder', '2,200+');
    // The chart is a drawing: nothing in it is read out or stopped at.
    await expect(sheet.locator('svg[aria-hidden="true"] rect').first()).toBeAttached();
    await expect(sheet.getByRole('img')).toHaveCount(0);

    // From the keyboard: a step is €50, and the box and the count follow the handle.
    await low.focus();
    for (let step = 0; step < 5; step++) await page.keyboard.press('ArrowRight');
    await expect(low).toHaveAttribute('aria-valuetext', '€1,450');
    await expect(low).toHaveCSS('outline-style', 'solid');
    await expect(min).toHaveValue('1,450');
    await expect(sheet.getByRole('button', { name: 'Show 3 homes' })).toBeVisible();
    await high.focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(max).toHaveValue('2,100');
    await expect(sheet.getByRole('button', { name: 'Show 2 homes' })).toBeVisible();
    // The two can't cross: the low one stops a step short of the high one.
    await low.press('End');
    await expect(min).toHaveValue('2,050');
    await low.press('Home');
    await expect(min).toHaveValue('');
    await expect(low).toHaveAttribute('aria-valuetext', 'No min');
    await expect(sheet.getByRole('button', { name: 'Show 3 homes' })).toBeVisible();

    // A price typed moves its handle.
    await max.fill('1600');
    await expect(high).toHaveAttribute('aria-valuenow', '1600');
    await expect(sheet.getByRole('button', { name: 'Show 2 homes' })).toBeVisible();

    // Dragged: the low handle, at €1,200, to half way to the high one, at €1,600.
    const [from, to] = [await low.boundingBox(), await high.boundingBox()];
    const y = from!.y + from!.height / 2;
    const start = from!.x + from!.width / 2;
    const end = to!.x + to!.width / 2;
    await page.mouse.move(start, y);
    await page.mouse.down();
    await page.mouse.move((start + end) / 2, y, { steps: 6 });
    await page.mouse.up();
    await expect(min).toHaveValue('1,400');
    await expect(sheet.getByRole('button', { name: 'Show 1 home' })).toBeVisible();
    // A handle is a target of 44px, inside the sheet at both ends.
    expect(from!.width).toBeGreaterThanOrEqual(44);
    expect(from!.height).toBeGreaterThanOrEqual(44);
    const panel = await sheet.boundingBox();
    expect(from!.x).toBeGreaterThanOrEqual(panel!.x);
    await settled(page);
    await screenshot(page, `ux-sr-filters-price-${width}`);
    await expectAccessible(page);
    await expectNoSidewaysScroll(page);

    await sheet.getByRole('button', { name: 'Show 1 home' }).click();
    await expect(page).toHaveURL(`${HERE}&min=1400&max=1600`);
    await expect(bar(page).getByRole('button', { name: '€1,400 to €1,600 a month' })).toBeVisible();
    await expect(rents(page)).toHaveText(['€1,500 a month']);

    // The Filters sheet asks the price the same way, from the search's address.
    await bar(page).getByRole('button', { name: 'Filters' }).click();
    const filters = page.getByRole('dialog', { name: 'Filters' });
    const [lowest, highest] = [
      filters.getByRole('slider', { name: 'Minimum price' }),
      filters.getByRole('slider', { name: 'Maximum price' }),
    ];
    await expect(lowest).toHaveAttribute('aria-valuenow', '1400');
    await expect(highest).toHaveAttribute('aria-valuenow', '1600');
    await expect(filters.getByRole('textbox', { name: 'Min', exact: true })).toHaveValue('1,400');
    await expect(filters.getByRole('textbox', { name: 'Max', exact: true })).toHaveValue('1,600');
    // The chart counts the homes that fit the rest of what is asked: with three bedrooms there
    // is one, at €1,800, and the line is drawn round it. The price asked for stays as it was.
    const bedrooms = stepper(filters, 'Bedrooms');
    await bedrooms.more.click();
    await bedrooms.more.click();
    await bedrooms.more.click();
    await expect(lowest).toHaveAttribute('aria-valuemin', '1300');
    await expect(highest).toHaveAttribute('aria-valuemax', '2300');
    await expect(lowest).toHaveAttribute('aria-valuenow', '1400');
    await expect(filters.getByRole('textbox', { name: 'Max', exact: true })).toHaveValue('1,600');
    await expect(filters.getByRole('button', { name: 'Show closest homes' })).toBeVisible();
    // "Clear" puts both handles back at their ends.
    await filters.getByRole('button', { name: 'Clear' }).click();
    await expect(page).toHaveURL(HERE);
  });
}

for (const [width, viewport] of widths) {
  test(`UX-SR-36, UX-SR-40, Q75: rooms are stepped to, as a least, and a chip’s choices open beside it (${width})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto(HERE);
    await bar(page).getByRole('button', { name: 'Bedrooms' }).click();
    const beds = page.getByRole('dialog', { name: 'Bedrooms' });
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
    const chip = await bar(page).getByRole('button', { name: 'Bedrooms' }).boundingBox();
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
    await expect(closeList(page).getByText('1 bedroom. You asked for 2 or more.')).toBeVisible();
    // Bathrooms are asked the same way, from the sheet, and the run ends at "3+".
    await bar(page).getByRole('button', { name: 'Filters' }).click();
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
  await page.goto(HERE);
  await bar(page).getByRole('button', { name: 'Move in' }).click();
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
  const [from, to] = [isoDateInDays(30), isoDateInDays(60)];
  await pickDate(page, 'Earliest', from, sheet);
  await expect(sheet.getByRole('button', { name: 'Show 1 home' })).toBeVisible();
  await pickDate(page, 'Latest', to, sheet);
  await sheet.getByRole('button', { name: 'Show 1 home' }).click();
  await expect(page).toHaveURL(`${HERE}&earliest=${from}&latest=${to}`);
  await expect(rents(page)).toHaveText(['€2,200 a month']);
  // The three free now are close, each saying so.
  await expect(closeList(page).getByText(/^Free now\. You asked to move in from /)).toHaveCount(3);
  await expect(bar(page).getByRole('button', { name: /^Move in \d/ })).toBeVisible();
  // Either date on its own. Up to a day: the homes free by then, the ones free now among them.
  await page.goto(`${HERE}&latest=${isoDateInDays(20)}`);
  await expect(rents(page)).toHaveText(['€1,500 a month', '€1,800 a month', '€1,300 a month']);
  await expect(bar(page).getByRole('button', { name: /^Move in by / })).toBeVisible();
  await expect(closeList(page).getByText(/ at the latest\.$/)).toBeVisible();
  await page.goto(`${HERE}&earliest=${from}`);
  await expect(rents(page)).toHaveText(['€2,200 a month']);
  await expect(bar(page).getByRole('button', { name: /^Move in from / })).toBeVisible();
  // An address from before still opens the search it was: free by that day, or free now.
  await page.goto(`${HERE}&from=${isoDateInDays(20)}`);
  await expect(page.getByRole('heading', { name: '3 homes fit what you asked' })).toBeVisible();
  await page.goto(`${HERE}&when=now`);
  await expect(page.getByRole('heading', { name: '3 homes fit what you asked' })).toBeVisible();
  await expect(bar(page).getByRole('button', { name: 'Move in now' })).toBeVisible();
});

test('UX-SR-37: beside its chip, a date’s calendar opens inside the sheet, and Escape closes the calendar alone', async ({
  page,
}) => {
  await page.setViewportSize(desktop);
  await page.goto(HERE);
  await bar(page).getByRole('button', { name: 'Move in' }).click();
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
  test(`UX-SR-35, Q75: places are in the search box; a distance goes with one place alone (${width})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto(HERE);
    // The place is a chip in the box, and the box asks for another.
    const dungarvan = inBox(page).getByRole('button', { name: `Remove ${DUNGARVAN}` });
    await expect(dungarvan).toHaveText('Dungarvan');
    await expect(box(page)).toHaveAttribute('placeholder', 'Add');
    // With one place, the open list starts with the distance round it: one press each.
    await box(page).click();
    const distance = page.getByRole('search').getByRole('group', { name: 'Distance' });
    await expect(distance.getByRole('radio')).toHaveCount(5);
    await expect(distance.getByRole('radio', { name: 'This area only' })).toBeChecked();
    await settled(page);
    await screenshot(page, `ux-sr-filters-distance-${width}`);
    await expectAccessible(page);
    await distance.getByRole('radio', { name: '+ 5 km' }).check();
    await expect(page).toHaveURL(`${HERE}&km=5`);
    await expect(dungarvan).toHaveText('Dungarvan + 5 km');
    await expect(rents(page)).toHaveCount(4);

    // Picking a second place adds it, and leaves the rest of the search as it was. With two
    // places there is no distance, so the one asked for goes.
    await page.goto(`${HERE}&km=5&beds=2`);
    await box(page).fill('Lismore');
    await page.getByRole('option', { name: 'Lismore Co. Waterford', exact: true }).click();
    await expect(page).toHaveURL('/?where=dungarvan%2Clismore&beds=2');
    await expect(dungarvan).toHaveText('Dungarvan');
    await expect(box(page)).toHaveValue('');
    await expect(rents(page)).toHaveCount(3);
    if (width === '390') {
      // A phone's box has room for one place: the rest are "+1", which opens the list.
      await expect(inBox(page).getByRole('button')).toHaveText(['Dungarvan', '+1']);
      await inBox(page).getByRole('button', { name: '1 more place' }).click();
    } else {
      await expect(inBox(page).getByRole('button')).toHaveText(['Dungarvan', 'Lismore']);
      await box(page).click();
    }
    // Open, the list starts with every place in full, and offers no distance.
    await expect(inList(page).getByRole('listitem')).toHaveText([
      DUNGARVAN,
      'Lismore, Co. Waterford',
    ]);
    await expect(distance).toHaveCount(0);
    await settled(page);
    await screenshot(page, `ux-sr-filters-places-${width}`);
    await expectAccessible(page);
    // Each place is taken out on its own; the other stays, with the rest of the search.
    await inList(page).getByRole('button', { name: 'Remove Lismore, Co. Waterford' }).click();
    await expect(page).toHaveURL(`${HERE}&beds=2`);
    await expect(inBox(page).getByRole('button')).toHaveText(['Dungarvan']);
    await dungarvan.click();
    await expect(page).toHaveURL('/?beds=2');
    await expect(page.getByRole('search').getByRole('list', { name: 'Where' })).toHaveCount(0);
    await expect(box(page)).toHaveAttribute('placeholder', 'Area, road or Eircode');
    await expectNoSidewaysScroll(page);
  });
}

test('UX-SR-38, Q75: the lease is a range, Min and Max, over the shortest lease a lister gives', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto(HERE);
  await bar(page).getByRole('button', { name: 'Filters' }).click();
  const sheet = page.getByRole('dialog', { name: 'Filters' });
  const least = stepper(sheet, 'Min', 'Lease length, Min');
  const most = stepper(sheet, 'Max', 'Lease length, Max');
  await expect(least.value).toHaveText('Any');
  await least.more.click();
  await expect(least.value).toHaveText('6 months');
  await least.more.click();
  await expect(least.value).toHaveText('1 year');
  // Two homes ask for a year or more.
  await expect(sheet.getByRole('button', { name: 'Show 2 homes' })).toBeVisible();
  await most.more.click();
  await most.more.click();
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
  await expect(
    closeList(page).getByText('2 years or longer. You asked for up to 1 year.'),
  ).toBeVisible();
  // From a year: a home that doesn't say is close, and says so (UX-SR-23).
  await page.goto(`${HERE}&minlease=12`);
  await expect(bar(page).getByRole('button', { name: 'Lease from 1 year' })).toBeVisible();
  await expect(rents(page)).toHaveText(['€1,800 a month', '€2,200 a month']);
  await expect(
    closeList(page).getByText('6 months or longer. You asked for at least 1 year.'),
  ).toBeVisible();
  await expect(
    closeList(page).getByText('Doesn’t say its shortest lease. You asked for at least 1 year.'),
  ).toBeVisible();
});

test('UX-SR-38, UX-SR-32, Q75: the kinds of home and of furnishing, "Listed", and an address from before', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto(HERE);
  await bar(page).getByRole('button', { name: 'Filters' }).click();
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
    bar(page).getByRole('button', { name: 'Part furnished or unfurnished' }),
  ).toBeVisible();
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
  await expect(bar(page).getByRole('button')).toHaveText([
    'Filters4 in use',
    'Save search',
    'Price',
    '2+ bedrooms',
    'Move in',
    'Apartment',
    'Furnished',
    'Lease up to 1 year',
  ]);
  await expect(rents(page)).toHaveText(['€1,500 a month']);
});

test('UX-SR-16, UX-SR-23: "Ground floor or a lift", and "Listed", from a search’s address', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto(`${HERE}&access=yes`);
  await expect(rents(page)).toHaveText(['€1,500 a month']);
  await expect(
    closeList(page).getByText('Upstairs, with no lift. You asked for the ground floor or a lift.'),
  ).toBeVisible();
  await expect(
    closeList(page).getByText(
      'Doesn’t say whether it’s on the ground floor or has a lift. You asked for one of them.',
    ),
  ).toHaveCount(2);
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
  await expect(bar(page).getByRole('button', { name: 'BER B or better' })).toBeVisible();
  await expect(inBox(page).getByRole('button', { name: `Remove ${DUNGARVAN}` })).toBeVisible();
  await expect(rents(page)).toHaveText(['€1,500 a month', '€2,200 a month']);
  await expect(page.getByRole('button', { name: 'Order: Lowest price first' })).toBeVisible();
});

test('UX-SR-27: a home listed today says "New today" on its photo', async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto(HERE);
  const cards = fits(page).getByRole('listitem');
  await expect(cards.filter({ hasText: '€1,500 a month' }).getByText('New today')).toBeVisible();
  await expect(fits(page).getByText('New today')).toHaveCount(1);
  await settled(page);
  await screenshot(page, 'ux-sr-new-today-390');
  await expectAccessible(page);
});
