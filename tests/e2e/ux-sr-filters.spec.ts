import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';
import { aPng } from '../fixtures/photos';
import { E2E_DATABASE_URL } from '../../playwright.config';
import {
  expectAccessible,
  expectNoSidewaysScroll,
  isoDateInDays,
  screenshot,
  settled,
} from './support';

/**
 * Q64, the first stage of the search filters (UX-SR-16 to UX-SR-27): the bar with Rent, Bedrooms
 * and Move in always on it, the Filters sheet with the count on its button, what to drop when
 * no home fits, the order of the results, a home that doesn't state a fact, and the words the
 * search box reads. Four made-up homes in Dungarvan, which no other journey uses, put live
 * straight into the database, so what each search finds is known. Every journey is signed out.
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
  more: Record<string, unknown> | null;
  availableInDays: number;
  minutesAgo: number;
}

/**
 * - 1 Abbeyside Road says everything, and was listed a minute ago.
 * - 2 Abbeyside Road says some things: a garden, a dryer, no dishwasher, and nothing of its floor.
 * - 3 Abbeyside Road says nothing beyond what a home must.
 * - 4 Abbeyside Road says "no" to outdoor space and to a lift, and isn't free for six weeks.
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
    type: 'duplex',
    furnished: 'part_furnished',
    parking: 'street',
    ber: 'A3',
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
         '{"noPets": false}', 'enquiries', 'live', $11, $11,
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
const bar = (page: Page) => page.getByRole('list', { name: 'What Gaff understood' });
const fits = (page: Page) => page.getByRole('list', { name: /fits? what you asked$/ });
const closeList = (page: Page) => page.getByRole('list', { name: 'Close to what you asked' });
const rents = (page: Page) => fits(page).getByRole('heading');

for (const [width, viewport] of widths) {
  test(`UX-SR-17, UX-SR-18, UX-SR-19, UX-SR-23: the bar, the sheet in order, the count on its button, and a home that doesn’t say (${width})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto(HERE);
    // UX-SR-17: Rent, Bedrooms and Move in are on the bar before they are set.
    await expect(bar(page).getByRole('button')).toHaveText([
      'Filters1 in use',
      'Save search',
      'Dungarvan, Co. Waterford',
      'Rent',
      'Bedrooms',
      'Move in',
    ]);
    await expectNoSidewaysScroll(page);

    await bar(page).getByRole('button', { name: 'Filters' }).click();
    const sheet = page.getByRole('dialog', { name: 'Filters' });
    // UX-SR-18: the common choices first, the rare ones last.
    await expect(sheet.getByRole('heading', { level: 3 })).toHaveText([
      'Rent a month',
      'Rooms',
      'Your move',
    ]);
    await expect(sheet.getByRole('group').locator('legend')).toHaveText([
      'Bedrooms',
      'Exactly this many',
      'Bathrooms',
      'Move in',
      'How long',
      'Do you have a pet?',
      'Type of home',
      'Furnishing',
      'Must have',
      'Energy rating',
      'Listed',
    ]);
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
    await expect(bar(page).getByRole('button', { name: 'Dishwasher' })).toBeVisible();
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

test('UX-SR-20: when no home fits, the sheet offers a filter to drop, with what dropping it gives', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  // A dryer and a B or better: no home has both. One has the dryer; two have the rating.
  await page.goto(`${HERE}&dryer=yes&ber=B`);
  await expect(page.getByRole('heading', { name: 'No homes match yet.' })).toBeVisible();
  await bar(page).getByRole('button', { name: 'Filters' }).click();
  const sheet = page.getByRole('dialog', { name: 'Filters' });
  await expect(sheet.getByRole('button', { name: 'Show the closest homes' })).toBeVisible();
  await expect(sheet.getByText('No home has all of this yet.')).toBeVisible();
  await expect(sheet.getByRole('button', { name: /^Without / })).toHaveText([
    'Without ‘Dryer’: 2 homes',
    'Without the energy rating: 1 home',
  ]);
  await settled(page);
  await screenshot(page, 'ux-sr-filters-drop-390');
  await expectAccessible(page);
  // One tap drops it, and the button says what is left.
  await sheet.getByRole('button', { name: 'Without ‘Dryer’: 2 homes' }).click();
  await expect(sheet.getByRole('checkbox', { name: 'Dryer' })).not.toBeChecked();
  await expect(sheet.getByRole('button', { name: 'Show 2 homes' })).toBeVisible();
  await expect(sheet.getByText('No home has all of this yet.')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Show 2 homes' }).click();
  await expect(page).toHaveURL(`${HERE}&ber=B`);
  await expect(rents(page)).toHaveText(['€1,500 a month', '€2,200 a month']);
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
    await expect(menu.getByRole('menuitemradio')).toHaveText([
      'Newest first',
      'Lowest rent first',
      'Highest rent first',
      'Soonest to move into',
    ]);
    await expect(menu.getByRole('menuitemradio', { name: 'Newest first' })).toBeChecked();
    await settled(page);
    await screenshot(page, `ux-sr-order-${width}`);
    await expectAccessible(page);
    await menu.getByRole('menuitemradio', { name: 'Lowest rent first' }).click();
    await expect(page).toHaveURL(`${HERE}&sort=rent`);
    await expect(rents(page)).toHaveText([
      '€1,300 a month',
      '€1,500 a month',
      '€1,800 a month',
      '€2,200 a month',
    ]);
    await expect(page.getByRole('button', { name: 'Order: Lowest rent first' })).toBeVisible();
    // The order stays as the search changes, and is still one tap from how results are ordered.
    await bar(page).getByRole('button', { name: 'Bedrooms' }).click();
    const beds = page.getByRole('dialog', { name: 'Bedrooms' });
    await beds.getByRole('radio', { name: '2+', exact: true }).check();
    await beds.getByRole('button', { name: 'Show 3 homes' }).click();
    await expect(page).toHaveURL(`${HERE}&beds=2&sort=rent`);
    await expect(rents(page)).toHaveText(['€1,500 a month', '€1,800 a month', '€2,200 a month']);
    await expect(page.getByRole('link', { name: 'How results are ordered' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);
  });
}

test('UX-SR-16: the rent from and to, said at the field when the least is more than the most', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto(HERE);
  await bar(page).getByRole('button', { name: 'Rent' }).click();
  const sheet = page.getByRole('dialog', { name: 'Rent a month' });
  await sheet.getByLabel('At least').fill('2000');
  await sheet.getByLabel('At most').fill('1500');
  await sheet.getByRole('button', { name: /^Show / }).click();
  await expect(sheet.getByText('The least rent can’t be more than the most.')).toBeVisible();
  await expectAccessible(page);
  await sheet.getByLabel('At least').fill('1,400');
  await sheet.getByLabel('At most').fill('1,900');
  await sheet.getByRole('button', { name: 'Show 2 homes' }).click();
  await expect(page).toHaveURL(`${HERE}&min=1400&max=1900`);
  await expect(bar(page).getByRole('button', { name: '€1,400 to €1,900 a month' })).toBeVisible();
  await expect(rents(page)).toHaveText(['€1,500 a month', '€1,800 a month']);
});

test('UX-SR-16: "Now" and "Within a month" beside the move-in date', async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto(HERE);
  await bar(page).getByRole('button', { name: 'Move in' }).click();
  const sheet = page.getByRole('dialog', { name: 'Move in' });
  await expect(sheet.getByRole('radio')).toHaveCount(4);
  // The date itself is asked only of someone who has one in mind.
  await expect(sheet.getByRole('button', { name: /^Move in from/ })).toHaveCount(0);
  await sheet.getByRole('radio', { name: 'Choose a date' }).check();
  await expect(sheet.getByRole('button', { name: /^Move in from/ })).toBeVisible();
  await expectAccessible(page);
  await sheet.getByRole('radio', { name: 'Now', exact: true }).check();
  await sheet.getByRole('button', { name: 'Show 3 homes' }).click();
  await expect(page).toHaveURL(`${HERE}&when=now`);
  await expect(bar(page).getByRole('button', { name: 'Move in now' })).toBeVisible();
  // The home that isn't free for six weeks is close, and says when it is.
  await expect(closeList(page).getByText(/^Free from .+\. You asked for now\.$/)).toBeVisible();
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

test('UX-SR-25, UX-SR-22: the search box reads the new filters, and the order, in a sentence', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto('/');
  await page
    .getByRole('combobox', { name: 'What are you looking for?' })
    .fill('2 bed in Dungarvan with a dishwasher, B rated, cheapest first');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL('/?where=dungarvan&beds=2&dishwasher=yes&ber=B&sort=rent');
  await expect(bar(page).getByRole('button', { name: 'BER B or better' })).toBeVisible();
  await expect(rents(page)).toHaveText(['€1,500 a month', '€2,200 a month']);
  await expect(page.getByRole('button', { name: 'Order: Lowest rent first' })).toBeVisible();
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
