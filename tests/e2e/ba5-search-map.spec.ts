import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import pg from 'pg';
import { aPng } from '../fixtures/photos';
import { E2E_DATABASE_URL } from '../../playwright.config';
import { expectAccessible, expectNoSidewaysScroll, isoDateInDays, screenshot } from './support';

/**
 * BA-5: the search map, on the stand-in (MAP_PROVIDER unset in end-to-end runs): M57, M113,
 * M117, M119, M125, M127, M131, M132, M133, M137; and Q60: the list follows the map, areas
 * are drawn on it (UX-SR-13), and the nearest homes are offered when none is there (UX-SR-15). The homes are made-up homes put live straight
 * into the database, in Kenmare, which no other journey uses, each with the point its lister
 * placed (or none). Every journey runs signed out.
 */
const phone = { width: 390, height: 844 };
const desktop = { width: 1280, height: 900 };
const STREET = 'main-street-kenmare-county-kerry';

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
  point: { lat: number; lng: number } | null;
  /** How many photos it has: one unless said (UX-SR-6). */
  photos?: number;
}

/** Made-up live homes in Kenmare, let by a made-up confirmed agency, on Gaff. */
async function liveHomes(homes: Home[]): Promise<void> {
  const made = await asSystem("select 1 from organisations where name = 'Kenmare Bay Lettings'");
  if (made.length > 0) return;
  const userId = randomUUID();
  const [org] = await asSystem<{ id: string }>(
    `insert into organisations (name, kind, confirmed_at, psra_licence_number, inbound_slug)
     values ('Kenmare Bay Lettings', 'agency', now(), '7770045', $1) returning id`,
    [`kenmare-${userId.slice(0, 8)}`],
  );
  await asSystem('insert into users (id, name, email) values ($1, $2, $3)', [
    userId,
    'Úna Test',
    `una.${userId.slice(0, 8)}@kenmare.test`,
  ]);
  for (const [i, home] of homes.entries()) {
    const [letting] = await asSystem<{ id: string }>(
      `insert into lettings (organisation_id, address_line1, area, county, monthly_rent_cents,
         available_from, property_type, bedrooms, furnished, parking, criteria, stage, status,
         created_by, lead_user_id, live_at, ber_rating, latitude, longitude, point_source,
         point_set_at)
       values ($1, $2, 'Kenmare', 'Kerry', $3, $4, 'apartment', 2, 'furnished', 'street',
         '{"noPets": true}', 'enquiries', 'live', $5, $5, now() - make_interval(hours => $6),
         'C1', $7, $8, $9, $10) returning id`,
      [
        org!.id,
        home.address,
        home.rent * 100,
        isoDateInDays(3),
        userId,
        i + 1,
        home.point?.lat ?? null,
        home.point?.lng ?? null,
        home.point ? 'letter' : null,
        home.point ? new Date() : null,
      ],
    );
    for (let position = 0; position < (home.photos ?? 1); position++) {
      // Each photo its own colour, so a journey can see which one is showing.
      const photo = aPng([36 + 60 * position, 99, 168]);
      const key = `homes/${org!.id}/${randomUUID()}.png`;
      await asSystem(
        'insert into dev_photo_store (key, content_type, bytes, size) values ($1, $2, $3, $4)',
        [key, 'image/png', photo, photo.length],
      );
      await asSystem(
        `insert into letting_photos (organisation_id, letting_id, position, storage_key,
           content_type, bytes, created_by)
         values ($1, $2, $3, $4, 'image/png', $5, $6)`,
        [org!.id, letting!.id, position, key, photo.length, userId],
      );
    }
  }
}

test.beforeAll(async () => {
  const henryStreet = { lat: 51.87897, lng: -9.58351 };
  await liveHomes([
    { address: '3 Main Street', rent: 1400, point: { lat: 51.87975, lng: -9.5827 }, photos: 3 },
    { address: '8 Henry Street', rent: 1650, point: henryStreet },
    // Two homes at one point: each has its own pin, one under the other (M117, Q71).
    { address: 'Apartment 2, 8 Henry Street', rent: 1700, point: henryStreet },
    // In Kenmare by its address, but its pin is about 3.6 km out (M113 measures the pin).
    { address: '1 Sneem Road', rent: 1500, point: { lat: 51.91, lng: -9.6 } },
    // No pin placed: in the list, never on the map (M125).
    { address: '12 Shelbourne Street', rent: 1550, point: null },
  ]);
});

const map = (page: Page) => page.getByRole('group', { name: 'Map of the homes in this search' });
/** A home's price on the map (Q69): never a small pin, and never a price with other homes under it. */
const pin = (page: Page, name: RegExp) =>
  map(page).getByRole('button', { name }).and(page.locator('[aria-pressed]'));
/** A pin's pill, as it is drawn: its box on the screen. */
const pillBox = (pinOnMap: Locator) =>
  pinOnMap.evaluate((el) => {
    const { x, y, width, height } = el.firstElementChild!.getBoundingClientRect();
    return { x, y, width, height };
  });
/** Whether one pin is drawn in front of another. */
const inFront = async (front: Locator, behind: Locator) =>
  front.evaluate(
    (el, other) =>
      Number(getComputedStyle(el).zIndex) > Number(getComputedStyle(other as Element).zIndex),
    await behind.elementHandle(),
  );
/** A price with other homes right under it, or a small pin of several: pressing it goes in on them. */
const crowd = (page: Page) => map(page).getByRole('button', { name: /homes? here: zoom in$/ });
/** The homes found: "5 homes" for a place alone, "2 homes fit what you asked" with filters. */
const fits = (page: Page) =>
  page.getByRole('list', { name: /fits? what you asked$|^(\d+|Over 1,000) homes?$/ });

/**
 * UX-SR-8: no part of the map is off the screen: it is under whatever is above it and its foot
 * is clear of the screen's foot, with nothing of it to scroll to.
 */
async function expectMapOnScreen(page: Page, screen: { width: number; height: number }) {
  const box = (await map(page).boundingBox())!;
  expect(box.y, 'the map’s top is on the screen').toBeGreaterThanOrEqual(0);
  expect(box.y + box.height, 'the map’s foot is on the screen').toBeLessThanOrEqual(screen.height);
  expect(box.x + box.width, 'the map’s side is on the screen').toBeLessThanOrEqual(screen.width);
  expect(box.height, 'the map has room to be used').toBeGreaterThan(300);
}

/**
 * M117 (Q69): homes too close to show apart are a price with the others under it, or small pins.
 * Pressing one goes in on them, until the pin asked for shows its own price.
 */
async function zoomInTo(page: Page, name: RegExp): Promise<void> {
  for (let tries = 0; tries < 6; tries++) {
    if (await pin(page, name).isVisible()) return;
    const together = crowd(page).first();
    if (await together.isVisible()) await together.click();
    else await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await page.waitForTimeout(200);
  }
  await expect(pin(page, name)).toBeVisible();
}

async function mapCounts(): Promise<Record<string, number>> {
  const rows = await asSystem<{ event: string; kind: string; count: number }>(
    'select event, kind, count from map_daily_counts',
  );
  return Object.fromEntries(rows.map((r) => [`${r.event}:${r.kind}`, r.count]));
}

/** Drags the stand-in map by its middle, as a renter's finger or mouse would. */
async function dragMap(page: Page, by: { x: number; y: number }): Promise<void> {
  const box = (await map(page).boundingBox())!;
  // A spot on the map with no pin under it: the top left quarter.
  const start = { x: box.x + box.width * 0.2, y: box.y + box.height * 0.75 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + by.x / 2, start.y + by.y / 2, { steps: 4 });
  await page.mouse.move(start.x + by.x, start.y + by.y, { steps: 4 });
  await page.mouse.up();
}

test('M57, M117, M125, M127, Q60: beside the list at 1280px, a pin and its card light each other, a pin opens its card, and the list follows the map as the renter moves it', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: desktop, locale: 'en-IE' });
  const page = await context.newPage();
  const before = await mapCounts();
  await page.goto('/?where=kenmare');
  await expect(fits(page).getByRole('listitem')).toHaveCount(5);
  // The map is beside the list, and loads with the page (M119, Q69).
  await expect(map(page)).toBeVisible();
  await expect(page.getByText('Test map: not Google Maps')).toBeVisible();
  const listBox = (await fits(page).boundingBox())!;
  const mapBox = (await map(page).boundingBox())!;
  expect(mapBox.x).toBeGreaterThan(listBox.x + listBox.width - 1);
  // UX-SR-8: the whole map is on the screen from the top of the page: under the header, level
  // with the homes' heading, and clear of the screen's foot.
  await expectMapOnScreen(page, desktop);
  const bar = (await page.getByRole('banner').boundingBox())!;
  expect(mapBox.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  const heading = (await page.getByRole('heading', { name: '5 homes' }).boundingBox())!;
  expect(Math.abs(mapBox.y - heading.y)).toBeLessThan(16);
  // UX-SR-1 (Q69): the search and its filters are the header: over the homes and the map alike.
  const banner = page.getByRole('banner');
  await expect(banner.getByRole('combobox')).toBeVisible();
  await expect(banner.getByRole('list', { name: 'What Gaff understood' })).toBeVisible();
  const search = (await banner.getByRole('combobox').boundingBox())!;
  expect(search.y + search.height).toBeLessThanOrEqual(mapBox.y);
  // It stays where it is as the list scrolls under the navigation.
  await page.mouse.move(listBox.x + 40, listBox.y + 40);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  expect((await map(page).boundingBox())!.y).toBeCloseTo(mapBox.y, 0);
  await expectMapOnScreen(page, desktop);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  // M125: four have a pin; the fifth is in the list alone. The map has no sentence about it
  // (Q71): a pin is a rent, and that is all the map says.
  await expect(page.getByText(/homes? on the map/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Map', exact: true })).toBeHidden();
  // Q60: there is no "Search this area" to press: the list follows the map by itself.
  await expect(page.getByRole('button', { name: 'Search this area' })).toHaveCount(0);

  // M127: resizing the window isn't the renter's move: the search stays the place.
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.waitForTimeout(900);
  await expect(page).toHaveURL('/?where=kenmare');
  await page.setViewportSize(desktop);
  await page.waitForTimeout(900);
  await expect(page).toHaveURL('/?where=kenmare');

  // M117 (Q69): every pin is a price or a small pin, never a count. At first the town's homes are too
  // close to show apart: one price with the others under it. Pressing it goes in on them. That
  // is the renter's own move, so the search becomes the homes in view (Q60): only homes with a
  // pin can be in it.
  await expect(crowd(page).first()).toBeVisible();
  await expect(map(page).getByText(/^\d+$/)).toHaveCount(0);
  await zoomInTo(page, /^€1,650 a month/);
  await zoomInTo(page, /^€1,400 a month/);
  await page.waitForURL(/[?&]area=/);
  await expect(page.getByRole('list', { name: 'What Gaff understood' })).toContainText('Map area');
  await expect(fits(page).getByRole('link', { name: '€1,550 a month' })).toHaveCount(0);
  await expect(fits(page).getByRole('link', { name: '€1,400 a month' })).toBeVisible();
  // Q71: the two homes at one point each have their own pin with their own rent, the dearer
  // straight under the cheaper and partly behind it, with its figures whole.
  const henry = pin(page, /^€1,650 a month/);
  const upstairs = pin(page, /^€1,700 a month/);
  await expect(henry).toHaveText('€1,650');
  await expect(upstairs).toHaveText('€1,700');
  const over = await pillBox(henry);
  const under = await pillBox(upstairs);
  expect(Math.abs(under.x + under.width / 2 - (over.x + over.width / 2))).toBeLessThanOrEqual(1);
  expect(Math.round(under.y - over.y)).toBe(24);
  expect(await inFront(henry, upstairs)).toBe(true);
  await expect(map(page).getByText(/^From/)).toHaveCount(0);
  // Pointing at a card lights its pin.
  const mainStreet = pin(page, /^€1,400 a month/);
  await fits(page).getByRole('link', { name: '€1,400 a month' }).hover();
  await expect(mainStreet).toHaveAttribute('data-on', 'true');
  await expectAccessible(page);
  await screenshot(page, 'ba5-search-map-1280');

  await mainStreet.click();
  const card = page.getByRole('article', { name: 'Chosen home: €1,400 a month' });
  await expect(card).toBeVisible();
  await expect(card).toContainText('2-bed apartment · Kenmare, Co. Kerry');
  // M117: the card is beside its pin, whole inside the map, and doesn't cover the pin.
  const onMap = (await map(page).boundingBox())!;
  const cardBox = (await card.boundingBox())!;
  const pinBox = (await mainStreet.boundingBox())!;
  expect(cardBox.x).toBeGreaterThanOrEqual(onMap.x);
  expect(cardBox.y).toBeGreaterThanOrEqual(onMap.y);
  expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(onMap.x + onMap.width);
  expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(onMap.y + onMap.height);
  expect(
    pinBox.y >= cardBox.y + cardBox.height || pinBox.y + pinBox.height <= cardBox.y,
    'the card is over or under its pin, not across it',
  ).toBe(true);
  // UX-SR-6: its photos are looked through on the card, as they are in the list.
  await card.getByRole('button', { name: /^Next photo/ }).click();
  await expect(card.getByRole('status')).toHaveText('Photo 2 of 3');
  await expectAccessible(page);
  await screenshot(page, 'ba5-search-map-card-1280');
  await card.getByRole('button', { name: 'Close' }).click();
  // Pointed at, the pin behind comes to the front; pressed, it opens its own home.
  await upstairs.hover();
  await expect(upstairs).toHaveAttribute('data-on', 'true');
  expect(await inFront(upstairs, henry)).toBe(true);
  await upstairs.click();
  const second = page.getByRole('article', { name: 'Chosen home: €1,700 a month' });
  await expect(second).toBeVisible();
  await second.getByRole('button', { name: 'Close' }).click();

  // Q60: the renter drags the map, and the search follows to the new view. The map stays
  // where they put it: the pin they were looking at has moved with their hand.
  const areaBefore = new URL(page.url()).searchParams.get('area');
  const pinBefore = (await mainStreet.boundingBox())!;
  await dragMap(page, { x: -120, y: 0 });
  await expect
    .poll(() => new URL(page.url()).searchParams.get('area'), { timeout: 5000 })
    .not.toBe(areaBefore);
  await page.waitForTimeout(600);
  const pinAfter = (await mainStreet.boundingBox())!;
  expect(Math.round(pinAfter.x - pinBefore.x)).toBe(-120);
  // Back returns to the place, in one step: the moves replaced each other.
  await page.goBack();
  await expect(page).toHaveURL('/?where=kenmare');
  await expect(fits(page).getByRole('listitem')).toHaveCount(5);

  // M133: counted by fixed codes, with nothing about the search.
  await expect
    .poll(async () => {
      const after = await mapCounts();
      return [
        (after['opened:larger'] ?? 0) > (before['opened:larger'] ?? 0),
        (after['shown:larger'] ?? 0) > (before['shown:larger'] ?? 0),
        (after['pin_opened:'] ?? 0) > (before['pin_opened:'] ?? 0),
        (after['area_searched:'] ?? 0) > (before['area_searched:'] ?? 0),
      ];
    })
    .toEqual([true, true, true, true]);
  await context.close();
});

test('Q71: prices may lie partly over each other, and at every zoom none is more than a third hidden', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: desktop, locale: 'en-IE' });
  const page = await context.newPage();
  await page.goto('/?where=kenmare');
  await expect(map(page)).toBeVisible();
  await expect(crowd(page).first()).toBeVisible();
  const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
  const zoomOut = page.getByRole('button', { name: 'Zoom out', exact: true });
  /** The most of any price that the prices drawn in front of it cover, as a share of it. */
  const mostHidden = () =>
    map(page).evaluate((root) => {
      const prices = [...root.querySelectorAll('[role=button]')]
        .filter((pinOnMap) => !pinOnMap.querySelector('[data-small]'))
        .map((pinOnMap) => ({
          z: Number(getComputedStyle(pinOnMap).zIndex),
          box: pinOnMap.firstElementChild!.getBoundingClientRect(),
        }));
      return Math.max(
        0,
        ...prices.map((mine) => {
          const covered = prices
            .filter((other) => other.z > mine.z)
            .reduce((sum, { box }) => {
              const across =
                Math.min(mine.box.right, box.right) - Math.max(mine.box.left, box.left);
              const down = Math.min(mine.box.bottom, box.bottom) - Math.max(mine.box.top, box.top);
              return sum + (across > 0 && down > 0 ? across * down : 0);
            }, 0);
          return covered / (mine.box.width * mine.box.height);
        }),
      );
    });
  // The pins are laid out for the view the map is in, going in and coming back out: a layout
  // made for the view before would leave prices piled on each other.
  let prices = 0;
  for (let step = 0; step < 8; step++) {
    await zoomIn.click();
    await page.waitForTimeout(250);
    expect(await mostHidden(), `after going in ${step + 1} times`).toBeLessThanOrEqual(0.35);
    prices = Math.max(prices, await map(page).locator('[role=button][aria-pressed]').count());
  }
  // Going in gave the three homes in the town room for a price each.
  expect(prices).toBeGreaterThanOrEqual(3);
  for (let step = 0; step < 6; step++) {
    await zoomOut.click();
    await page.waitForTimeout(250);
    expect(await mostHidden(), `after coming out ${step + 1} times`).toBeLessThanOrEqual(0.35);
  }
  await context.close();
});

test('Q70, Q71: every kind of pin, on the component page: a small pin opens into its price when pointed at and stays the same pin; prices overlap; homes at one point', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: desktop, locale: 'en-IE' });
  const page = await context.newPage();
  await page.goto('/dev/ui');
  const section = page.getByRole('region', { name: 'List and map' });
  await section.scrollIntoViewIfNeeded();
  const demo = section.getByRole('group', { name: 'Map of the homes in this search' });
  await expect(demo).toBeVisible();
  const on = (name: RegExp) => demo.getByRole('button', { name });
  await expect(on(/^€2,250 a month/)).toBeVisible();
  // Q71: the map carries no sentence, and a pin says a rent and nothing else.
  await expect(demo.getByText(/homes? on the map|^From/)).toHaveCount(0);
  await expect(demo.getByText(/^\d+$/)).toHaveCount(0);

  // Q70: a home squeezed between two prices is a small pin: the price pill without its words,
  // white, and no bigger than 20 by 12px.
  const small = on(/^€1,750 a month/);
  await expect(small.locator('[data-small]')).toHaveCount(1);
  await expect(demo.locator('[role=button]:has([data-small])')).toHaveCount(1);
  const closed = await pillBox(small);
  expect(closed.width).toBeLessThanOrEqual(20);
  expect(closed.height).toBeLessThanOrEqual(12);
  await expect(small).not.toHaveAttribute('aria-pressed', /.*/);
  await screenshot(page, 'ba5-search-map-pins-1280');

  // Pointed at, it opens into its price where it is. It is the same element all along, and
  // nothing is put on the map or taken off it while the pointer rests there and moves about:
  // a pin that was swapped for another under the pointer used to flicker.
  const handle = await small.elementHandle();
  await demo.evaluate((root) => {
    const changes = { count: 0 };
    (window as unknown as { pinChanges: typeof changes }).pinChanges = changes;
    new MutationObserver((records) => {
      for (const record of records) {
        const pins = [...record.addedNodes, ...record.removedNodes].filter(
          (node) => node instanceof Element && node.matches('[role=button]'),
        );
        changes.count += pins.length;
      }
    }).observe(root, { childList: true, subtree: true });
  });
  const middle = { x: closed.x + closed.width / 2, y: closed.y + closed.height / 2 };
  await page.mouse.move(middle.x, middle.y + 90);
  await page.mouse.move(middle.x, middle.y, { steps: 6 });
  await expect(small).toHaveAttribute('data-on', 'true');
  await expect.poll(async () => (await pillBox(small)).height).toBe(32);
  const open = await pillBox(small);
  expect(open.width).toBeGreaterThan(60);
  await expect(small).toHaveText('€1,750');
  // It opened about its own middle, in front of the prices beside it: the pointer is still on it.
  expect(Math.abs(open.x + open.width / 2 - middle.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(open.y + open.height / 2 - middle.y)).toBeLessThanOrEqual(1);
  expect(await inFront(small, on(/^€2,250 a month/))).toBe(true);
  for (let move = 0; move < 12; move++) {
    await page.mouse.move(middle.x + (move % 3) - 1, middle.y + (move % 2));
    await page.waitForTimeout(40);
    expect(await small.getAttribute('data-on'), `still open after move ${move + 1}`).toBe('true');
    expect((await pillBox(small)).height, `still its price after move ${move + 1}`).toBe(32);
  }
  expect(await small.evaluate((el, first) => el === first, handle)).toBe(true);
  expect(
    await page.evaluate(() => (window as unknown as { pinChanges: { count: number } }).pinChanges),
  ).toEqual({ count: 0 });
  await screenshot(page, 'ba5-search-map-small-pin-open-1280');

  // Pointed away from, it closes again; the keyboard opens it too, and Enter opens its home.
  await page.mouse.move(middle.x, middle.y + 90, { steps: 4 });
  await expect(small).not.toHaveAttribute('data-on', 'true');
  await expect.poll(async () => (await pillBox(small)).height).toBe(12);
  await small.focus();
  await expect.poll(async () => (await pillBox(small)).height).toBe(32);
  await page.keyboard.press('Enter');
  const card = section.getByRole('article', { name: 'Chosen home: €1,750 a month' });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Close' }).click();
  await page.mouse.move(middle.x, middle.y + 90);

  // Q71: one price lies partly over another, the first in the list in front. Pointing at the
  // one behind brings it forward, and it goes back when the pointer leaves.
  const front = on(/^€1,700 a month/);
  const behind = on(/^€1,600 a month/);
  const a = await pillBox(front);
  const b = await pillBox(behind);
  expect(
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height,
  ).toBe(true);
  expect(await inFront(front, behind)).toBe(true);
  // Its right-hand end is clear of the one in front: pointed at there.
  await page.mouse.move(b.x + b.width - 8, b.y + b.height / 2, { steps: 4 });
  await expect(behind).toHaveAttribute('data-on', 'true');
  expect(await inFront(behind, front)).toBe(true);
  await page.mouse.move(b.x + b.width / 2, b.y + 120, { steps: 4 });
  await expect(behind).not.toHaveAttribute('data-on', 'true');
  expect(await inFront(front, behind)).toBe(true);

  // Two homes at one point: a price each, the dearer straight under the cheaper.
  const cheaper = await pillBox(on(/^€1,950 a month/));
  const dearer = await pillBox(on(/^€2,100 a month/));
  expect(
    Math.abs(dearer.x + dearer.width / 2 - (cheaper.x + cheaper.width / 2)),
  ).toBeLessThanOrEqual(1);
  expect(Math.round(dearer.y - cheaper.y)).toBe(24);

  // Four homes at one point would be a column down the map: one pin with the lowest rent,
  // drawn as a stack, which lists them.
  const four = on(/^4 homes here, from €1,500 a month/);
  await expect(four).toHaveText('€1,500');
  await expect(four.locator('[data-stack]')).toHaveCount(1);
  await four.click();
  const list = section.getByRole('article', { name: '4 homes here' });
  await expect(list.getByRole('link')).toHaveCount(4);
  await list.getByRole('button', { name: 'Close' }).click();
  await context.close();
});

test('UX-SR-6: a home’s photos are looked through on its card, without opening the home', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: desktop, locale: 'en-IE' });
  const page = await context.newPage();
  await page.goto('/?where=kenmare');
  const card = fits(page).getByRole('listitem').filter({ hasText: '€1,400 a month' });
  const strip = card.locator('[data-photo-strip]');
  const next = card.getByRole('button', { name: /^Next photo/ });
  const previous = card.getByRole('button', { name: /^Previous photo/ });
  const at = () => strip.evaluate((el) => Math.round(el.scrollLeft / el.clientWidth));
  // The page brings the cover alone; the rest come as the renter looks.
  await expect(card.locator('img')).toHaveCount(1);
  // The buttons are named by the home, and there is none for where there's nowhere to go.
  await expect(next).toHaveAccessibleName('Next photo: 2-bed apartment · Kenmare, Co. Kerry');
  await expect(previous).toHaveCount(0);
  // A home with one photo has its cover and no buttons.
  const single = fits(page).getByRole('listitem').filter({ hasText: '€1,650 a month' });
  await expect(single.locator('img')).toHaveCount(1);
  await expect(single.getByRole('button', { name: /photo/ })).toHaveCount(0);

  await next.click();
  await expect(card.getByRole('status')).toHaveText('Photo 2 of 3');
  await expect.poll(at).toBe(1);
  await expect(previous).toBeVisible();
  // With the keyboard: at the last photo Next is gone, and focus is on Previous, not lost.
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(card.getByRole('status')).toHaveText('Photo 3 of 3');
  await expect.poll(at).toBe(2);
  await expect(next).toHaveCount(0);
  await expect(previous).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card.getByRole('status')).toHaveText('Photo 2 of 3');
  await expect.poll(at).toBe(1);
  // Looking through photos is not a search and not a visit: the address hasn't changed.
  await expect(page).toHaveURL('/?where=kenmare');
  await expectAccessible(page);
  // (A full-page screenshot lays the page out again, which takes a strip back to its cover.)
  await screenshot(page, 'ux-sr-6-card-photos-1280');

  // The card still has one link by name (the strip is the same link, kept out of the way of
  // a screen reader and the Tab key), and a press on a photo opens the home.
  await expect(card.getByRole('link')).toHaveCount(1);
  await strip.click({ position: { x: 150, y: 40 } });
  await expect(page).toHaveURL(/\/homes\/[0-9a-f]{12}/);
  await expect(page.getByRole('heading', { level: 1, name: '3 Main Street' })).toBeVisible();
  await context.close();
});

test('UX-SR-6: on a phone a card’s photos are swiped, with buttons that do the same', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: phone, locale: 'en-IE', hasTouch: true });
  const page = await context.newPage();
  await page.goto('/?where=kenmare');
  const card = fits(page).getByRole('listitem').filter({ hasText: '€1,400 a month' });
  const strip = card.locator('[data-photo-strip]');
  await strip.scrollIntoViewIfNeeded();
  // A swipe: the strip moves to the next photo and says where it is.
  await strip.evaluate((el) => el.scrollTo({ left: el.clientWidth, behavior: 'instant' }));
  await expect(card.getByRole('status')).toHaveText('Photo 2 of 3');
  // UX-DS-17: nothing needs the swipe: Previous and Next do the same.
  await card.getByRole('button', { name: /^Next photo/ }).click();
  await expect(card.getByRole('status')).toHaveText('Photo 3 of 3');
  await card.getByRole('button', { name: /^Previous photo/ }).click();
  await expect(card.getByRole('status')).toHaveText('Photo 2 of 3');
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  await screenshot(page, 'ux-sr-6-card-photos-390');
  await context.close();
});

const chips = (page: Page) => page.getByRole('list', { name: 'What Gaff understood' });
const drawn = (page: Page) => new URL(page.url()).searchParams.get('draw');
const corners = (page: Page) => page.getByRole('button', { name: /^Corner \d+ of \d+/ });

/** Where a pin is on the screen: its middle. */
async function middleOf(page: Page, name: RegExp): Promise<{ x: number; y: number }> {
  const box = (await pin(page, name).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('UX-SR-13: an area is drawn on the map by tapping its corners, searched at once, reshaped by a corner, added to, and removed', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: desktop, locale: 'en-IE' });
  const page = await context.newPage();
  const before = await mapCounts();
  await page.goto('/?where=kenmare');
  await expect(map(page)).toBeVisible();
  await expect(crowd(page).first()).toBeVisible();
  // Zoomed in until the homes in the town stand apart (which searches the view, Q60).
  await zoomInTo(page, /^€1,650 a month/);
  await zoomInTo(page, /^€1,400 a month/);
  await page.waitForURL(/[?&]area=/);
  const main = await middleOf(page, /^€1,400 a month/);
  const henry = await middleOf(page, /^€1,650 a month/);

  // Draw: tap four corners round Main Street's home alone, and finish.
  await page.getByRole('button', { name: 'Draw', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Draw round the area you want' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Finish' })).toHaveCount(0);
  const away = main.x < henry.x ? -1 : 1;
  const between = (main.x + henry.x) / 2;
  const square = [
    { x: main.x + away * 90, y: main.y - 70 },
    { x: between, y: main.y - 70 },
    { x: between, y: main.y + 70 },
    { x: main.x + away * 90, y: main.y + 70 },
  ];
  for (const corner of square) await page.mouse.click(corner.x, corner.y);
  await expectAccessible(page);
  await screenshot(page, 'ux-sr-13-drawing-1280');
  await page.getByRole('button', { name: 'Finish' }).click();

  // It is the search at once: its chip, the homes inside it in the list, and its address.
  await page.waitForURL(/[?&]draw=/);
  await expect(chips(page)).toContainText('Drawn area near Kenmare');
  await expect(page).not.toHaveURL(/[?&](area|where)=/);
  await expect(fits(page).getByRole('link', { name: '€1,400 a month' })).toBeVisible();
  await expect(fits(page).getByRole('listitem')).toHaveCount(1);
  // The new area shows its corners straight away, with how to reshape it.
  await expect(corners(page)).toHaveCount(4);
  await expect(page.getByRole('status').filter({ hasText: 'Drag a corner' })).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'ux-sr-13-drawn-1280');

  // Reshape: drag the corner beside Henry Street past its pin, and those homes are in too.
  // The map hasn't moved under the renter's hand.
  const first = drawn(page);
  const reach = henry.x + (henry.x - main.x > 0 ? 80 : -80);
  await page.mouse.move(square[1]!.x, square[1]!.y);
  await page.mouse.down();
  await page.mouse.move((square[1]!.x + reach) / 2, main.y - 80, { steps: 4 });
  await page.mouse.move(reach, henry.y - 90, { steps: 4 });
  await page.mouse.up();
  await page.mouse.move(square[2]!.x, square[2]!.y);
  await page.mouse.down();
  await page.mouse.move(reach, henry.y + 90, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => drawn(page)).not.toBe(first);
  await expect(fits(page).getByRole('listitem')).toHaveCount(3);
  expect(await middleOf(page, /^€1,400 a month/)).toEqual(main);
  await expect(corners(page)).toHaveCount(4);

  // A corner is pulled out of a side, moved with the keyboard, and taken away again.
  const reshaped = drawn(page);
  await page.getByRole('button', { name: 'Add a corner here' }).first().press('Enter');
  await expect(corners(page)).toHaveCount(5);
  const added = page.getByRole('button', { name: /^Corner 2 of 5/ });
  await added.focus();
  await added.press('ArrowUp');
  await expect.poll(() => drawn(page)).not.toBe(reshaped);
  await page.getByRole('button', { name: /^Corner 2 of 5/ }).press('Delete');
  await expect(corners(page)).toHaveCount(4);
  // With the corner gone the area is as it was, and so is the search's address.
  await expect.poll(() => drawn(page)).toBe(reshaped);

  // Moving the map looks around; it doesn't change a drawn search.
  const kept = drawn(page);
  await dragMap(page, { x: 60, y: 40 });
  await page.waitForTimeout(900);
  expect(drawn(page)).toBe(kept);

  // Done puts the corners away; pressing the outline, or Edit, brings them back.
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(corners(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(corners(page)).toHaveCount(4);

  // Another area, traced in one stroke this time, somewhere with no homes.
  await page.getByRole('button', { name: 'Draw another area' }).click();
  const mapBox = (await map(page).boundingBox())!;
  const at = { x: mapBox.x + mapBox.width * 0.2, y: mapBox.y + mapBox.height * 0.82 };
  await page.mouse.move(at.x + 50, at.y);
  await page.mouse.down();
  for (let i = 1; i <= 24; i++) {
    const turn = (i / 24) * 2 * Math.PI;
    await page.mouse.move(at.x + Math.cos(turn) * 50, at.y + Math.sin(turn) * 40);
  }
  await page.mouse.up();
  await expect(chips(page)).toContainText('2 drawn areas near Kenmare');
  await expect(fits(page).getByRole('listitem')).toHaveCount(3);
  await expectAccessible(page);
  await screenshot(page, 'ux-sr-13-two-areas-1280');

  // The address is the search: opened afresh, it draws both areas and finds the same homes.
  const shared = await context.newPage();
  await shared.goto(page.url());
  await expect(chips(shared)).toContainText('2 drawn areas near Kenmare');
  await expect(fits(shared).getByRole('listitem')).toHaveCount(3);
  await expect(shared.getByRole('button', { name: 'Edit' })).toBeVisible();
  await shared.close();

  // The area in hand is removed; then the last one is cleared, and the search is the view.
  await page.getByRole('button', { name: 'Remove this area' }).click();
  await expect(chips(page)).toContainText('Drawn area near Kenmare');
  await expect(chips(page)).not.toContainText('2 drawn areas');
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.waitForURL(/[?&]area=/);
  await expect(page).not.toHaveURL(/[?&]draw=/);
  await expect(page.getByRole('button', { name: 'Draw', exact: true })).toBeVisible();
  const pinNow = await middleOf(page, /^€1,400 a month/);
  expect(Math.round(pinNow.x - main.x)).toBe(60);

  await expect
    .poll(async () => {
      const after = await mapCounts();
      return ['area_drawn:', 'area_reshaped:', 'area_removed:'].map(
        (code) => (after[code] ?? 0) > (before[code] ?? 0),
      );
    })
    .toEqual([true, true, true]);
  await context.close();
});

test('UX-SR-13: on a phone, an area is traced with a finger, too small a slip is refused, and the keyboard draws a square', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: phone, locale: 'en-IE', hasTouch: true });
  const page = await context.newPage();
  await page.goto('/?where=kenmare');
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  await expect(map(page)).toBeVisible();
  await page.getByRole('button', { name: 'Draw', exact: true }).click();
  const box = (await map(page).boundingBox())!;
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  // A slip: a line a few pixels long is no area, and Gaff says so and waits.
  await page.mouse.move(centre.x, centre.y + 150);
  await page.mouse.down();
  await page.mouse.move(centre.x + 14, centre.y + 151, { steps: 3 });
  await page.mouse.up();
  await expect(
    page.getByRole('status').filter({ hasText: 'That was too small to search' }),
  ).toBeVisible();
  await expect(page).toHaveURL('/?where=kenmare');

  // A loop round the middle of the map, where the town's homes are.
  await page.mouse.move(centre.x + 120, centre.y);
  await page.mouse.down();
  for (let i = 1; i <= 30; i++) {
    const turn = (i / 30) * 2 * Math.PI;
    await page.mouse.move(centre.x + Math.cos(turn) * 120, centre.y + Math.sin(turn) * 120);
  }
  await page.mouse.up();
  await page.waitForURL(/[?&]draw=/);
  await expect(chips(page)).toContainText('Drawn area near Kenmare');
  await expect(corners(page).first()).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  await screenshot(page, 'ux-sr-13-drawn-390');
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(fits(page).getByRole('link', { name: '€1,400 a month' })).toBeVisible();

  // Escape leaves drawing with nothing changed; Enter draws a square to reshape (no dragging,
  // WCAG 2.5.7).
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  await page.getByRole('button', { name: 'Remove this area' }).click();
  await page.waitForURL(/[?&]area=/);
  await page.getByRole('button', { name: 'Draw', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&]draw=/);
  await page.getByRole('button', { name: 'Draw', exact: true }).click();
  await page.keyboard.press('Enter');
  await page.waitForURL(/[?&]draw=/);
  await expect(corners(page)).toHaveCount(4);
  await context.close();
});

test('UX-SR-15: with no home where the renter searched, the nearest homes that fit the rest, nearest first', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: desktop, locale: 'en-IE' });
  const page = await context.newPage();
  // A map area just north of the town, with no home in it.
  await page.goto('/?area=-9.6,51.885,-9.57,51.89&beds=2');
  await expect(page.getByRole('heading', { name: 'No homes match yet.' })).toBeVisible();
  const nearest = page.getByRole('list', { name: 'The nearest homes' });
  await expect(nearest.getByRole('listitem').first()).toContainText('€1,400 a month');
  await expect(nearest.getByRole('listitem').first()).toContainText(/\d+ m away|km away/);
  // The home without a pin can't be measured, so it isn't offered as near.
  await expect(nearest.getByRole('link', { name: '€1,550 a month' })).toHaveCount(0);
  // What else was asked still holds: nothing with three bedrooms is near.
  await page.goto('/?area=-9.6,51.885,-9.57,51.89&beds=3');
  await expect(page.getByRole('list', { name: 'The nearest homes' })).toHaveCount(0);
  await expectAccessible(page);
  await context.close();
});

test('M57, M119: below 900px the list comes first, complete, and "Map" swaps it for the map', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: phone, locale: 'en-IE' });
  const page = await context.newPage();
  await page.goto('/?where=kenmare');
  await expect(fits(page).getByRole('listitem')).toHaveCount(5);
  // Nothing of the map loads until it's asked for.
  await expect(map(page)).toHaveCount(0);
  await expect(page.getByText('Test map: not Google Maps')).toHaveCount(0);
  const show = page.getByRole('button', { name: 'Map', exact: true });
  await expect(show).toBeVisible();
  // UX-SR-1 (Q69): the search and its filters are in the header here too, over the homes.
  const banner = page.getByRole('banner');
  await expect(banner.getByRole('combobox')).toBeVisible();
  await expect(banner.getByRole('list', { name: 'What Gaff understood' })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  await screenshot(page, 'ba5-search-list-390');

  await show.click();
  await expect(map(page)).toBeVisible();
  await expect(fits(page)).toBeHidden();
  // UX-SR-8: the map fills the screen under the search, whole: the page has nothing to scroll,
  // and "List" is over the map's foot.
  await expectMapOnScreen(page, phone);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(phone.height);
  const mapBox = (await map(page).boundingBox())!;
  const back = (await page.getByRole('button', { name: 'List', exact: true }).boundingBox())!;
  expect(back.y).toBeGreaterThan(mapBox.y);
  expect(back.y + back.height).toBeLessThan(mapBox.y + mapBox.height);
  await zoomInTo(page, /^€1,650 a month/);
  await pin(page, /^€1,650 a month/).click();
  await expect(page.getByRole('article', { name: 'Chosen home: €1,650 a month' })).toBeVisible();
  await expectNoSidewaysScroll(page);
  // Going in was the renter's move: the search has followed the map (Q60).
  await page.waitForURL(/[?&]area=/);
  await expectAccessible(page);
  await screenshot(page, 'ba5-search-map-390');
  // M117, UX-SR-6: a home's card is at the map's foot, over "List", with its photos to swipe.
  // A search that only Main Street's home fits, so its pin stands alone on the map.
  await page.goto('/?where=kenmare&max=1400');
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  await pin(page, /^€1,400 a month/).click();
  const card = page.getByRole('article', { name: 'Chosen home: €1,400 a month' });
  await expect(card).toBeVisible();
  const cardBox = (await card.boundingBox())!;
  const under = (await page.getByRole('button', { name: 'List', exact: true }).boundingBox())!;
  expect(cardBox.y).toBeGreaterThan((await map(page).boundingBox())!.y);
  expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(under.y);
  await card.getByRole('button', { name: /^Next photo/ }).click();
  await expect(card.getByRole('status')).toHaveText('Photo 2 of 3');
  await expectMapOnScreen(page, phone);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  await screenshot(page, 'ba5-search-map-card-390');

  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(fits(page)).toBeVisible();
  await context.close();
});

test('M113, M137: near a street, the homes whose pin is within the distance, which the renter changes with "Within"', async ({
  browser,
}) => {
  for (const viewport of [phone, desktop]) {
    const context = await browser.newContext({ viewport, locale: 'en-IE' });
    const page = await context.newPage();
    await page.goto(`/?where=${STREET}`);
    const found = fits(page);
    // Within 3 km of Main Street (outside a city): the three pinned homes nearby, not the one
    // 3.6 km out, nor the one without a pin (its address names another street).
    await expect(found.getByRole('listitem')).toHaveCount(3);
    await expect(found.getByRole('link', { name: '€1,500 a month' })).toHaveCount(0);
    await expect(found.getByRole('link', { name: '€1,550 a month' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Filters' }).click();
    const sheet = page.getByRole('dialog', { name: 'Filters' });
    const within = sheet.getByRole('group', { name: 'Within' });
    await expect(within.getByRole('radio', { name: 'Within 3 km' })).toBeChecked();
    await expectAccessible(page);
    await screenshot(page, `ba5-within-${viewport.width}`);
    await within.getByRole('radio', { name: 'Within 5 km' }).check();
    await sheet.getByRole('button', { name: /^Show / }).click();
    await page.waitForURL(/km=5/);
    await expect(fits(page).getByRole('listitem')).toHaveCount(4);
    await expect(page.getByRole('list', { name: 'What Gaff understood' })).toContainText(
      'Within 5 km',
    );
    if (viewport === desktop) {
      // The street is drawn on the map, with its credit (M137).
      await expect(map(page)).toBeVisible();
      await expect(page.getByRole('link', { name: 'Places © OpenStreetMap' })).toBeVisible();
    }
    await context.close();
  }
});

/** UX-SR-28: where the host says a connection is, as Vercel's two headers. */
const connectionAt = (lat: number, lng: number) => ({
  'x-vercel-ip-latitude': String(lat),
  'x-vercel-ip-longitude': String(lng),
});

test('UX-SR-28 (Q69): with no place asked for, Search opens on the homes near the renter, and on all of Ireland when it can’t tell', async ({
  browser,
}) => {
  // Someone whose connection is in Kenmare: the list and the map are the homes round the town.
  const near = await browser.newContext({
    viewport: desktop,
    locale: 'en-IE',
    extraHTTPHeaders: connectionAt(51.8801, -9.5835),
  });
  const page = await near.newPage();
  await page.goto('/');
  // The four with a pin (the fifth has none, so it is nowhere on a map), counted in the heading.
  await expect(page.getByRole('heading', { name: '4 homes', exact: true })).toBeVisible();
  await expect(fits(page).getByRole('listitem')).toHaveCount(4);
  await expect(fits(page).getByRole('link', { name: '€1,400 a month' })).toBeVisible();
  // It is where the map starts, not a search: nothing in the address, and no chip for it.
  await expect(page).toHaveURL('/');
  await expect(chips(page)).not.toContainText('Map area');
  await expect(page.getByRole('button', { name: 'Save search' })).toHaveCount(0);
  // The map is on the town, not the island: the home out the Sneem road stands on its own.
  await expect(map(page)).toBeVisible();
  await expect(pin(page, /^€1,500 a month/)).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'ux-sr-28-nearby-1280');

  // A filter keeps the search there: the homes near them that fit, and the map hasn't moved.
  await page.goto('/?max=1400');
  await expect(page.getByRole('heading', { name: '1 home fits what you asked' })).toBeVisible();
  await expect(fits(page).getByRole('link', { name: '€1,400 a month' })).toBeVisible();
  // Moving the map makes it a search of the renter's own: the map area, in the address.
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
  await page.waitForURL(/[?&]area=/);
  await expect(chips(page)).toContainText('Map area');
  await near.close();

  // Abroad, or where nothing is known: every home, on all of Ireland, as before.
  const everywhere = await browser.newContext({ viewport: desktop, locale: 'en-IE' });
  const all = await everywhere.newPage();
  await all.goto('/');
  await expect(fits(all).getByRole('link', { name: '€1,550 a month' })).toBeVisible();
  const every = await fits(all).getByRole('listitem').count();
  expect(every).toBeGreaterThanOrEqual(5);
  await everywhere.close();
  const abroad = await browser.newContext({
    viewport: desktop,
    locale: 'en-IE',
    extraHTTPHeaders: connectionAt(51.5072, -0.1276),
  });
  const away = await abroad.newPage();
  await away.goto('/');
  await expect(fits(away).getByRole('listitem')).toHaveCount(every);
  await abroad.close();
});

test('Q69: the map’s own controls are always there: Zoom in, Zoom out, and beside the list a bigger map; and its pins come with the page', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: desktop, locale: 'en-IE' });
  const page = await context.newPage();
  // The pins come with the page: the map doesn't ask for them, however it is moved.
  const asked: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/api/search/points') asked.push(url.search);
  });
  await page.goto('/?where=kenmare');
  await expect(crowd(page).first()).toBeVisible();
  const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
  const zoomOut = page.getByRole('button', { name: 'Zoom out', exact: true });
  const bigger = page.getByRole('button', { name: 'Make the map bigger' });
  // In the map's top right corner, one above the other.
  const mapBox = (await map(page).boundingBox())!;
  for (const control of [bigger, zoomIn, zoomOut]) {
    const box = (await control.boundingBox())!;
    expect(box.x + box.width).toBeGreaterThan(mapBox.x + mapBox.width - 80);
    expect(box.y).toBeLessThan(mapBox.y + 200);
  }
  await expect(page.getByText(/homes? on the map\.$/)).toHaveCount(0);

  // A bigger map: it takes the list's space, and gives it back. Neither is the renter moving
  // the map, so the search stays the place.
  await bigger.click();
  await expect(fits(page)).toBeHidden();
  await expect
    .poll(async () => (await map(page).boundingBox())!.width)
    .toBeGreaterThan(mapBox.width * 1.5);
  await expectMapOnScreen(page, desktop);
  await expectAccessible(page);
  await screenshot(page, 'q68-map-bigger-1280');
  await page.getByRole('button', { name: 'Show the list' }).click();
  await expect(fits(page)).toBeVisible();
  await page.waitForTimeout(600);
  await expect(page).toHaveURL('/?where=kenmare');

  // Zoom in is the renter's move: the search follows, to homes anywhere the map may be moved
  // to. Their pins come with the redrawn page too: the map still asks for nothing.
  await zoomIn.click();
  await page.waitForURL(/[?&]area=/);
  await dragMap(page, { x: -60, y: 0 });
  await page.waitForTimeout(600);
  await zoomOut.click();
  await page.waitForTimeout(600);
  expect(asked).toEqual([]);
  await context.close();
});

test('M132: no map for robots: the list alone', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: desktop,
    userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  });
  const page = await context.newPage();
  await page.goto('/?where=kenmare');
  await expect(fits(page).getByRole('listitem')).toHaveCount(5);
  await expect(map(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Map', exact: true })).toHaveCount(0);
  await context.close();
});
