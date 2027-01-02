import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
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
    // Two homes at one point: one pin, with the lower rent and a plus, that lists them (Q72).
    { address: 'Apartment 2, 8 Henry Street', rent: 1700, point: henryStreet },
    // In Kenmare by its address, but its pin is about 3.6 km out (M113 measures the pin).
    { address: '1 Sneem Road', rent: 1500, point: { lat: 51.91, lng: -9.6 } },
    // No pin placed: in the list, never on the map (M125).
    { address: '12 Shelbourne Street', rent: 1550, point: null },
  ]);
});

const map = (page: Page) => page.getByRole('group', { name: 'Map of the homes in this search' });
/**
 * A home's pin on the map, or a place's (Q72): a rent, which says whether its card or list is
 * open. Never a count.
 */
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
/** A count (Q72): homes too close to show apart. Pressing it goes in on them. */
const crowd = (page: Page) => map(page).getByRole('button', { name: /^\d+ homes: zoom in$/ });
/** The homes found: "5 homes" for a place alone, "2 homes" with filters. */
const fits = (page: Page) =>
  page.getByRole('list', { name: /^Homes (to rent )?in Ireland$|^(\d+|Over 1,000) homes?$/ });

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
 * M117 (Q72): homes too close to show apart are a count. Pressing one goes in on them, until the
 * pin asked for shows its own rent.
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
  await expect(map(page)).toHaveCount(0);
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await expect(page).toHaveURL('/?where=kenmare&view=map');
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
  await expect(page.getByRole('link', { name: 'Map', exact: true })).toBeHidden();
  // Q60: there is no "Search this area" to press: the list follows the map by itself.
  await expect(page.getByRole('button', { name: 'Search this area' })).toHaveCount(0);

  // M127: resizing the window isn't the renter's move: the search stays the place.
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.waitForTimeout(900);
  await expect(page).toHaveURL('/?where=kenmare&view=map');
  await page.setViewportSize(desktop);
  await page.waitForTimeout(900);
  await expect(page).toHaveURL('/?where=kenmare&view=map');

  // M117 (Q72): a pin says what it stands for. At first the town's homes are too close to show
  // apart: a count, a bare number that no rent could be taken for. A home pointed at in the
  // list still shows on the map, as its own rent over the count.
  await expect(crowd(page).first()).toBeVisible();
  await expect(crowd(page).first()).toHaveText(/^\d+$/);
  // Main Street's home is one of the count's: no pin says its rent while nothing points at it.
  const pointedAt = map(page).getByRole('button', { name: /^€1,400 a month/ });
  await page.getByRole('heading', { name: '5 homes' }).hover();
  await expect(pointedAt).toHaveCount(0);
  await fits(page).getByRole('link', { name: '€1,400 a month' }).hover();
  await expect(pointedAt).toHaveText('€1,400');
  await expect(pointedAt).toHaveAttribute('data-on', 'true');
  await page.getByRole('heading', { name: '5 homes' }).hover();
  await expect(pointedAt).toHaveCount(0);
  // Pressing the count goes in on its homes. That is the renter's own move, so the search
  // becomes the homes in view (Q60): only homes with a pin can be in it.
  await zoomInTo(page, /^2 homes here, from €1,650 a month/);
  await zoomInTo(page, /^€1,400 a month/);
  await page.waitForURL(/[?&]area=/);
  // Q75, Q88: where a search looks is the words in the search box, a map area included.
  await expect(page.getByRole('combobox', { name: 'What are you looking for?' })).toHaveValue(
    'Map area',
  );
  await expect(fits(page).getByRole('link', { name: '€1,550 a month' })).toHaveCount(0);
  await expect(fits(page).getByRole('link', { name: '€1,400 a month' })).toBeVisible();
  // Q72: the two homes at one point are one pin: the lower of their rents, and a plus.
  const shared = pin(page, /^2 homes here, from €1,650 a month/);
  await expect(shared).toHaveText('€1,650+');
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
  // Q86: what a card in the list says: what the home is, where, and when it's available.
  await expect(card).toContainText(/2 bed · (\d bath · )?Apartment/);
  await expect(card).toContainText('Kenmare, Co. Kerry');
  await expect(card).toContainText(/Available (now|from \d+ \w+)/);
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
  // Pressed, the place's pin lists its homes, cheapest first.
  await shared.click();
  await expect(shared).toHaveAttribute('aria-pressed', 'true');
  const list = page.getByRole('article', { name: '2 homes here' });
  await expect(list.getByRole('link')).toHaveText([/^€1,650 a month/, /^€1,700 a month/]);
  await list.getByRole('button', { name: 'Close' }).click();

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
  await expect(page).toHaveURL('/?where=kenmare&view=map');
  await expect(fits(page).getByRole('listitem')).toHaveCount(5);

  // M133: counted by fixed codes, with nothing about the search.
  await expect
    .poll(async () => {
      const after = await mapCounts();
      return [
        (after['opened:larger'] ?? 0) > (before['opened:larger'] ?? 0),
        (after['shown:larger'] ?? 0) > (before['shown:larger'] ?? 0),
        (after['pin_opened:'] ?? 0) > (before['pin_opened:'] ?? 0),
        (after['group_opened:'] ?? 0) > (before['group_opened:'] ?? 0),
        (after['area_searched:'] ?? 0) > (before['area_searched:'] ?? 0),
      ];
    })
    .toEqual([true, true, true, true, true]);
  await context.close();
});

test('Q72: at every zoom the map is rents where there is room and counts where there isn’t: no rent more than a third hidden, and nothing touching a count', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: desktop, locale: 'en-IE' });
  const page = await context.newPage();
  await page.goto('/?where=kenmare');
  await expect(map(page)).toHaveCount(0);
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await expect(page).toHaveURL('/?where=kenmare&view=map');
  await expect(map(page)).toBeVisible();
  await expect(crowd(page).first()).toBeVisible();
  const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
  const zoomOut = page.getByRole('button', { name: 'Zoom out', exact: true });
  /**
   * What is wrong with the pins in view, if anything: the most of any rent that the pins drawn
   * in front of it cover, as a share of it; and whether anything comes within reach of a count.
   */
  const laidOut = () =>
    map(page).evaluate((root) => {
      const pins = [...root.querySelectorAll<HTMLElement>('[role=button]')].map((pinOnMap) => ({
        count: pinOnMap.dataset.kind === 'count',
        z: Number(getComputedStyle(pinOnMap).zIndex),
        box: pinOnMap.firstElementChild!.getBoundingClientRect(),
      }));
      const shared = (a: DOMRect, b: DOMRect) => {
        const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        return across > 0 && down > 0 ? across * down : 0;
      };
      const hidden = pins.map((mine) => {
        const covered = pins
          .filter((other) => other.z > mine.z)
          .reduce((sum, other) => sum + shared(mine.box, other.box), 0);
        return covered / (mine.box.width * mine.box.height);
      });
      return {
        mostHidden: Math.max(0, ...hidden),
        countTouched: pins.some(
          (mine) =>
            mine.count && pins.some((other) => other !== mine && shared(mine.box, other.box) > 0),
        ),
        kinds: pins.map((each) => (each.count ? 'count' : 'rent')).sort(),
      };
    });
  // The pins are laid out for the view the map is in, going in and coming back out: a layout
  // made for the view before would leave rents piled on each other.
  const seen: string[] = [];
  for (let step = 0; step < 8; step++) {
    await zoomIn.click();
    await page.waitForTimeout(250);
    const now = await laidOut();
    expect(now.mostHidden, `after going in ${step + 1} times`).toBeLessThanOrEqual(0.35);
    expect(now.countTouched, `after going in ${step + 1} times`).toBe(false);
    seen.push(now.kinds.join(','));
  }
  // Going in, the town's homes came out of their count into rents of their own.
  expect(seen).toContain('rent,rent');
  for (let step = 0; step < 6; step++) {
    await zoomOut.click();
    await page.waitForTimeout(250);
    const now = await laidOut();
    expect(now.mostHidden, `after coming out ${step + 1} times`).toBeLessThanOrEqual(0.35);
    expect(now.countTouched, `after coming out ${step + 1} times`).toBe(false);
  }
  await context.close();
});

test('Q70, Q72: every kind of pin, on the component page: a rent, a rent behind another, a place and a count; and pointing at a pin never puts another over it', async ({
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
  await expect(on(/^€1,850 a month/)).toBeVisible();
  // Q71: the map carries no sentence.
  await expect(demo.getByText(/homes? on the map|^From/)).toHaveCount(0);
  await screenshot(page, 'ba5-search-map-pins-1280');

  // Q72: what each pin shows. A home: its rent. A place: the lowest rent there, and a plus.
  // Homes too close to show apart: how many, as a bare number in a round pill.
  await expect(on(/^€1,850 a month, 1-bed apartment/)).toHaveText('€1,850');
  await expect(on(/^2 homes here, from €1,950 a month/)).toHaveText('€1,950+');
  await expect(on(/^4 homes here, from €1,500 a month/)).toHaveText('€1,500+');
  await expect(on(/^12 homes here, from €2,650 a month/)).toHaveText('€2,650+');
  const count = on(/^3 homes: zoom in$/);
  await expect(count).toHaveText('3');
  const round = await pillBox(count);
  expect(round.height).toBeCloseTo(32, 1);
  expect(round.width).toBeLessThanOrEqual(34);
  await expect(count).not.toHaveAttribute('aria-pressed', /.*/);

  // Q70: pointing at a pin changes that pin and nothing else. No pin is put on the map or taken
  // off it while the pointer rests on one and moves about: one put over the pin under the
  // pointer is what used to make it flicker.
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
  const pinChanges = () =>
    page.evaluate(() => (window as unknown as { pinChanges: { count: number } }).pinChanges.count);

  // One rent lies partly over another, the first in the list in front. Pointing at the one
  // behind brings it forward, in ink, and it stays there while the pointer rests and moves.
  const front = on(/^€1,700 a month/);
  const behind = on(/^€1,600 a month/);
  const a = await pillBox(front);
  const b = await pillBox(behind);
  expect(
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height,
  ).toBe(true);
  expect(await inFront(front, behind)).toBe(true);
  const handle = await behind.elementHandle();
  // Its right-hand end is clear of the one in front: pointed at there.
  const clear = { x: b.x + b.width - 8, y: b.y + b.height / 2 };
  await page.mouse.move(clear.x, clear.y + 90);
  await page.mouse.move(clear.x, clear.y, { steps: 6 });
  await expect(behind).toHaveAttribute('data-on', 'true');
  expect(await inFront(behind, front)).toBe(true);
  for (let move = 0; move < 12; move++) {
    await page.mouse.move(clear.x - (move % 3), clear.y + (move % 2));
    await page.waitForTimeout(40);
    expect(await behind.getAttribute('data-on'), `still lit after move ${move + 1}`).toBe('true');
    expect(await inFront(behind, front), `still in front after move ${move + 1}`).toBe(true);
  }
  expect(await behind.evaluate((el, first) => el === first, handle)).toBe(true);
  expect(await pinChanges()).toBe(0);
  await screenshot(page, 'ba5-search-map-pin-pointed-at-1280');
  await page.mouse.move(clear.x, clear.y + 120, { steps: 4 });
  await expect(behind).not.toHaveAttribute('data-on', 'true');
  expect(await inFront(front, behind)).toBe(true);

  // A count answers the pointer without becoming a home: nothing is lit, and nothing added.
  await count.hover();
  await page.waitForTimeout(150);
  await expect(demo.locator('[data-on]')).toHaveCount(0);
  expect(await pinChanges()).toBe(0);

  // A place lists its homes; the pin stays lit while its list is open.
  const flats = on(/^2 homes here, from €1,950 a month/);
  await flats.click();
  await expect(flats).toHaveAttribute('aria-pressed', 'true');
  const two = section.getByRole('article', { name: '2 homes here' });
  await expect(two.getByRole('link')).toHaveText([/^€1,950 a month/, /^€2,100 a month/]);
  await two.getByRole('button', { name: 'Close' }).click();
  await on(/^4 homes here, from €1,500 a month/).click();
  const four = section.getByRole('article', { name: '4 homes here' });
  await expect(four.getByRole('link')).toHaveCount(4);
  await four.getByRole('button', { name: 'Close' }).click();
  // A development's alike homes are one pin and one card, from their lowest rent.
  await on(/^12 homes here, from €2,650 a month/).click();
  const development = section.getByRole('article', { name: 'Chosen home: From €2,650 a month' });
  await expect(development).toContainText('12 alike homes');
  await development.getByRole('button', { name: 'Close' }).click();

  // The keyboard reaches a pin and opens it as a press does.
  const single = on(/^€1,850 a month, 1-bed apartment/);
  // The pointer is taken off the map first, so nothing it rests on is pointed at instead.
  await section.getByRole('heading', { name: 'List and map' }).hover();
  await single.focus();
  await expect(single).toHaveAttribute('data-on', 'true');
  // Reached with Tab, the pin itself shows Gaff's focus ring (UX-DS-20).
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(single).toBeFocused();
  expect(
    await single.evaluate((el) => {
      const probe = document.createElement('i');
      probe.style.color = 'var(--color-focus)';
      document.body.append(probe);
      const focus = getComputedStyle(probe).color;
      probe.remove();
      const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(el);
      return outlineStyle === 'solid' && parseFloat(outlineWidth) >= 2 && outlineColor === focus;
    }),
    'the focused pin shows the focus ring',
  ).toBe(true);
  await page.keyboard.press('Enter');
  const card = section.getByRole('article', { name: 'Chosen home: €1,850 a month' });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Close' }).click();

  // The count goes in on its homes: they come apart into rents of their own, whole inside the
  // map and clear of its controls.
  await count.click();
  await expect(count).toHaveCount(0);
  const frame = (await demo.boundingBox())!;
  for (const name of [/^€2,250 a month/, /^€1,750 a month/, /^€1,800 a month/]) {
    await expect(on(name)).toHaveAttribute('aria-pressed', 'false');
    const box = await pillBox(on(name));
    expect(box.x).toBeGreaterThanOrEqual(frame.x + 12);
    expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width - 12);
    expect(box.y).toBeGreaterThanOrEqual(frame.y + 12);
    expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height - 12);
  }
  await screenshot(page, 'ba5-search-map-count-opened-1280');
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

/** Q75: where a search looks, a map area and drawn areas included, is said in the search box. */
/** Q88: where a search looks is the words in the search box: a place, "Map area", drawn areas. */
const whereBox = (page: Page) => page.getByRole('combobox', { name: 'What are you looking for?' });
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
  await expect(map(page)).toHaveCount(0);
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await expect(page).toHaveURL('/?where=kenmare&view=map');
  await expect(map(page)).toBeVisible();
  await expect(crowd(page).first()).toBeVisible();
  // Zoomed in, a level at a time, until the homes in the town stand apart with room to draw
  // round one of them (which searches the view, Q60).
  const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
  for (let step = 0; step < 8; step++) {
    await zoomIn.click();
    await page.waitForTimeout(250);
    const apart =
      (await pin(page, /^€1,400 a month/).isVisible()) &&
      (await pin(page, /^2 homes here, from €1,650 a month/).isVisible());
    if (!apart) continue;
    const [a, b] = [
      await middleOf(page, /^€1,400 a month/),
      await middleOf(page, /^2 homes here, from €1,650 a month/),
    ];
    if (Math.abs(a.x - b.x) >= 40) break;
  }
  await page.waitForURL(/[?&]area=/);
  const main = await middleOf(page, /^€1,400 a month/);
  const henry = await middleOf(page, /^2 homes here, from €1,650 a month/);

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
  await expect(whereBox(page)).toHaveValue('Drawn area near Kenmare');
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
  await expect(whereBox(page)).toHaveValue('2 drawn areas near Kenmare');
  await expect(fits(page).getByRole('listitem')).toHaveCount(3);
  await expectAccessible(page);
  await screenshot(page, 'ux-sr-13-two-areas-1280');

  // The address is the search: opened afresh, it draws both areas and finds the same homes.
  const shared = await context.newPage();
  await shared.goto(page.url());
  await expect(whereBox(shared)).toHaveValue('2 drawn areas near Kenmare');
  await expect(fits(shared).getByRole('listitem')).toHaveCount(3);
  await expect(shared.getByRole('button', { name: 'Edit' })).toBeVisible();
  await shared.close();

  // The area in hand is removed; then the last one is cleared, and the search is the view.
  await page.getByRole('button', { name: 'Remove this area' }).click();
  await expect(whereBox(page)).toHaveValue('Drawn area near Kenmare');
  await expect(whereBox(page)).not.toHaveValue('2 drawn areas');
  // The map's own "Clear": the search box has one too, for its words.
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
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
  await page.getByRole('link', { name: 'Map', exact: true }).click();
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
  await expect(page).toHaveURL('/?where=kenmare&view=map');

  // A loop round the middle of the map, where the town's homes are.
  await page.mouse.move(centre.x + 120, centre.y);
  await page.mouse.down();
  for (let i = 1; i <= 30; i++) {
    const turn = (i / 30) * 2 * Math.PI;
    await page.mouse.move(centre.x + Math.cos(turn) * 120, centre.y + Math.sin(turn) * 120);
  }
  await page.mouse.up();
  await page.waitForURL(/[?&]draw=/);
  await expect(whereBox(page)).toHaveValue('Drawn area near Kenmare');
  await expect(corners(page).first()).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  await screenshot(page, 'ux-sr-13-drawn-390');
  await page.getByRole('link', { name: 'List', exact: true }).click();
  await expect(fits(page).getByRole('link', { name: '€1,400 a month' })).toBeVisible();

  // Escape leaves drawing with nothing changed; Enter draws a square to reshape (no dragging,
  // WCAG 2.5.7).
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  // Opening the same area again starts in viewing mode, with the original outline.
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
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
  await expect(page.getByRole('heading', { name: 'No exact matches' })).toBeVisible();
  const nearest = page.getByRole('list', { name: 'Homes nearby' });
  await expect(nearest.getByRole('listitem').first()).toContainText('€1,400 a month');
  // Q88: nearby is within two kilometres of the area's edge, so a card needn't say how far.
  await expect(nearest).not.toContainText(/ away/);
  // The home without a pin can't be measured, so it isn't offered as near.
  await expect(nearest.getByRole('link', { name: '€1,550 a month' })).toHaveCount(0);
  await settled(page);
  await screenshot(page, 'q85-no-exact-nearby-1280');
  await expectAccessible(page);
  // Q85: nothing offers to widen the search: the homes nearby are already on the screen.
  await expect(page.getByRole('link', { name: 'Show homes nearby' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Show homes nearby' })).toHaveCount(0);
  // What else was asked still holds: nothing with three bedrooms is near.
  await page.goto('/?area=-9.6,51.885,-9.57,51.89&beds=3');
  await expect(page.getByRole('list', { name: 'Homes nearby' })).toHaveCount(0);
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
  const show = page.getByRole('link', { name: 'Map', exact: true });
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
  // and "List" sits above the map.
  await expectMapOnScreen(page, phone);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(phone.height);
  const mapBox = (await map(page).boundingBox())!;
  const back = (await page.getByRole('link', { name: 'List', exact: true }).boundingBox())!;
  expect(back.y + back.height).toBeLessThanOrEqual(mapBox.y);
  await expect(page.getByRole('button', { name: 'Save search' })).toBeVisible();
  await zoomInTo(page, /^2 homes here, from €1,650 a month/);
  const henryStreet = pin(page, /^2 homes here, from €1,650 a month/);
  await henryStreet.click();
  const shared = page.getByRole('article', { name: '2 homes here' });
  await expect(shared).toBeVisible();
  // Q72: the list is at the map's foot, and the pin that was pressed is in view above it.
  await expect
    .poll(async () => {
      const pinBox = (await henryStreet.boundingBox())!;
      return pinBox.y + pinBox.height <= (await shared.boundingBox())!.y;
    })
    .toBe(true);
  await expectNoSidewaysScroll(page);
  // Going in was the renter's move: the search has followed the map (Q60).
  await page.waitForURL(/[?&]area=/);
  await expectAccessible(page);
  await screenshot(page, 'ba5-search-map-390');
  // M117, UX-SR-6: a home's card is at the map's foot, with its photos to swipe.
  // A search that only Main Street's home fits, so its pin stands alone on the map.
  await page.goto('/?where=kenmare&max=1400');
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await pin(page, /^€1,400 a month/).click();
  const card = page.getByRole('article', { name: 'Chosen home: €1,400 a month' });
  await expect(card).toBeVisible();
  const cardBox = (await card.boundingBox())!;
  const under = (await map(page).boundingBox())!;
  expect(cardBox.y).toBeGreaterThan((await map(page).boundingBox())!.y);
  expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(under.y + under.height);
  await card.getByRole('button', { name: /^Next photo/ }).click();
  await expect(card.getByRole('status')).toHaveText('Photo 2 of 3');
  await expectMapOnScreen(page, phone);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  await screenshot(page, 'ba5-search-map-card-390');

  await page.getByRole('link', { name: 'List', exact: true }).click();
  await expect(fits(page)).toBeVisible();
  await context.close();
});

test('M113, M137, Q75: near a street, the homes whose pin is within the distance, which the renter changes in the search box', async ({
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

    // Q88: the street is the words in the search box, and how far "near" reaches is its own
    // control on the bar, starting at what "near" is there.
    await expect(page.getByRole('combobox', { name: 'What are you looking for?' })).toHaveValue(
      /^Near Main Street/,
    );
    await page.getByRole('button', { name: 'Distance', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Distance' });
    const distance = sheet.getByRole('group', { name: 'Distance' });
    await expect(distance.getByRole('radio')).toHaveCount(6);
    await expect(distance.getByRole('radio', { name: 'Within 3 km' })).toBeChecked();
    await expectAccessible(page);
    await screenshot(page, `ba5-within-${viewport.width}`);
    // Chosen, the button counts the homes, and pressed, the search is made again.
    await distance.getByRole('radio', { name: 'Within 5 km' }).check();
    await sheet.getByRole('button', { name: 'Show 4 homes' }).click();
    await page.waitForURL(/km=5/);
    await expect(fits(page).getByRole('listitem')).toHaveCount(4);
    // The distance is said on its own chip.
    await expect(page.getByRole('button', { name: 'Within 5 km', exact: true })).toBeVisible();
    if (viewport === desktop) {
      await page.getByRole('link', { name: 'Map', exact: true }).click();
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

test('UX-SR-28 (Q69): Search starts nationwide even with a known county and the map follows the same search', async ({
  browser,
}) => {
  // Someone whose connection is in Kenmare: the county may be suggested but does not restrict results.
  const near = await browser.newContext({
    viewport: desktop,
    locale: 'en-IE',
    extraHTTPHeaders: connectionAt(51.8801, -9.5835),
  });
  const page = await near.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Homes to rent in Ireland' })).toBeVisible();
  await expect(fits(page).getByRole('link', { name: '€1,550 a month' }).first()).toBeVisible();
  const total = await fits(page).getByRole('listitem').count();
  expect(total).toBeGreaterThanOrEqual(5);
  await expect(page).toHaveURL('/');
  await expect(map(page)).toHaveCount(0);
  await expect(whereBox(page)).not.toHaveValue('Map area');
  await expect(page.getByRole('button', { name: 'Save search' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Price', exact: true }).click();
  const price = page.getByRole('dialog', { name: 'Price' });
  await expect(price.getByRole('button', { name: `Show ${total} homes` })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await expect(map(page)).toBeVisible();
  await expect(fits(page).getByRole('listitem')).toHaveCount(total);
  await expectAccessible(page);
  await screenshot(page, 'search-nationwide-1280');
  await page.getByRole('link', { name: 'List', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/?max=1400');
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await expect(fits(page).getByRole('link', { name: '€1,400 a month' }).first()).toBeVisible();
  // Moving the map makes it a search of the renter's own: the map area, in the address.
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await page.waitForURL(/[?&]area=/);
  await expect(whereBox(page)).toHaveValue('Map area');
  await near.close();

  // Abroad, or where nothing is known: every home, on all of Ireland, as before.
  const everywhere = await browser.newContext({ viewport: desktop, locale: 'en-IE' });
  const all = await everywhere.newPage();
  await all.goto('/');
  await expect(fits(all).getByRole('link', { name: '€1,550 a month' }).first()).toBeVisible();
  const every = await fits(all).getByRole('listitem').count();
  expect(every).toBe(total);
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
  await expect(map(page)).toHaveCount(0);
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await expect(page).toHaveURL('/?where=kenmare&view=map');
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
  await expect(page).toHaveURL('/?where=kenmare&view=map');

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
  await expect(page.getByRole('link', { name: 'Map', exact: true })).toHaveCount(0);
  await context.close();
});
