import { expect, test, type Page } from '@playwright/test';
import { expectAccessible, screenshot, signUpOperator } from '../e2e/support';
import {
  COUNTY,
  NEEDS_KEY,
  RANELAGH_PIN,
  SEARCH,
  SEARCHED,
  closeOn,
  expectAttributionClear,
  expectMapReady,
  expectOnlyTheOriginSent,
  expectPolicyHolds,
  fits,
  hasKey,
  mapStage,
  phone,
  pinsInMap,
  watch,
  watchViews,
} from './support';
import { MAP_HOMES } from './global-setup';

/**
 * BA-5 (the live line's M136): Google's real map, with the test run's own key, in a production
 * build. It draws after the page, shows Gaff's pins by name, stays where the renter leaves it,
 * keeps the content security policy, leaves Google's logo and terms uncovered, and tells Google
 * nothing of what was searched. Screenshots go to screenshots/google for a person to look over:
 * they aren't compared, because Google's map changes.
 */

test.skip(!hasKey, NEEDS_KEY);

/** Q69: a price with other homes right under it, or a small pin of several: pressing it goes in. */
const CROWD = /homes? here: zoom in$/;

/** The map has stopped moving and the page has caught up with it. */
async function settled(page: Page): Promise<void> {
  let last = '';
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await pinsInMap(page)) + page.url();
        const still = now === last;
        last = now;
        return still;
      },
      { intervals: [700], timeout: 15_000 },
    )
    .toBe(true);
}

test('M136, M117, M127: on a computer, the real map draws with the page, shows its pins, and opens a pin’s card', async ({
  page,
}) => {
  test.slow();
  const seen = watch(page);
  await page.goto(COUNTY);
  await expect(fits(page).getByRole('listitem')).toHaveCount(4);
  await expectMapReady(page);
  await expect.poll(() => seen.counted).toEqual(['opened:larger', 'shown:larger']);

  // Q69: beside the list the map starts with the page, not after it: Google's script is asked
  // for once the page's own scripts are running, and its buttons are Gaff's own.
  await expect(page.getByRole('button', { name: 'Zoom in', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zoom out', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Make the map bigger' })).toBeVisible();
  await screenshot(page, 'google/map-county');

  // M117 (Q69): homes too close to show apart go in when pressed, until the Ranelagh pin
  // shows its own price.
  const ranelagh = mapStage(page).getByRole('button', { name: RANELAGH_PIN, exact: true });
  for (let i = 0; i < 6 && !(await ranelagh.isVisible()); i++) {
    const together = mapStage(page).getByRole('button', { name: CROWD }).first();
    if (await together.isVisible()) await together.click();
    else await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await settled(page);
  }
  await expect(ranelagh).toBeVisible();
  // M57, Q60: the renter's own move is the search: the list follows to the homes in view.
  await page.waitForURL(/[?&]area=/);
  await expect(page.getByRole('button', { name: 'Search this area' })).toHaveCount(0);

  // M127: the map stays where the renter left it.
  const left = (await pinsInMap(page))[RANELAGH_PIN]!;
  await page.waitForTimeout(2000);
  const stayed = (await pinsInMap(page))[RANELAGH_PIN]!;
  expect(Math.abs(stayed.x - left.x) + Math.abs(stayed.y - left.y)).toBeLessThan(2);

  await ranelagh.click();
  const card = page.getByRole('article', { name: 'Chosen home: €2,250 a month' });
  await expect(card.getByRole('link')).toBeVisible();
  // Google's logo and terms are never covered: not by the card, and not by Gaff's controls.
  await expectAttributionClear(page, mapStage(page));
  await screenshot(page, 'google/map-card');
  await card.getByRole('button', { name: 'Close' }).click();

  // M127: resizing the window isn't the renter's move: the map stays, and so does the search.
  await settled(page);
  const before = (await pinsInMap(page))[RANELAGH_PIN]!;
  const searched = page.url();
  await page.setViewportSize({ width: 1200, height: 860 });
  await settled(page);
  await page.waitForTimeout(1000);
  expect(page.url()).toBe(searched);
  expect((await pinsInMap(page))[RANELAGH_PIN]).toBeDefined();
  expect(before).toBeDefined();

  // UX-SR-13: an area is drawn over Google's map, by tapping its corners, and is the search.
  // What is drawn is Gaff's own layer: nothing of it is sent to Google.
  const at = (await pinsInMap(page))[RANELAGH_PIN]!;
  await page.getByRole('button', { name: 'Draw', exact: true }).click();
  for (const [dx, dy] of [
    [-90, -70],
    [90, -70],
    [90, 70],
    [-90, 70],
  ] as const) {
    await page.mouse.click(at.x + dx, at.y + dy);
  }
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.waitForURL(/[?&]draw=/);
  await expect(page.getByRole('button', { name: /^Corner \d+ of 4/ })).toHaveCount(4);
  // The corners sit where they were tapped: the layer and Google's map agree on where things are.
  const corner = (await page.getByRole('button', { name: /^Corner 1 of 4/ }).boundingBox())!;
  expect(Math.abs(corner.x + corner.width / 2 - (at.x - 90))).toBeLessThan(3);
  expect(Math.abs(corner.y + corner.height / 2 - (at.y - 70))).toBeLessThan(3);
  await expectAttributionClear(page, mapStage(page));
  await screenshot(page, 'google/map-drawn');

  expectPolicyHolds(seen);
  expectOnlyTheOriginSent(seen, SEARCHED);
  await expectAccessible(page);
});

test('M127, M117: from a map of all of Ireland, a search for a place moves the map to the place, and a price that stands for several homes opens onto them', async ({
  page,
}) => {
  test.slow();
  const view = watchViews(page);
  const wholeIsland = () => (view() ? view()!.maxLng - view()!.minLng > 3 : false);
  const ranelagh = MAP_HOMES.filter((home) => home.area.startsWith('Ranelagh'));

  // The first screen: every home, on a map of the whole island.
  await page.goto('/');
  await expectMapReady(page);
  await expect.poll(wholeIsland).toBe(true);
  // A place is searched from here, in the same document. The map goes to the place: it used to
  // go to the middle of the island, zoomed in, because Google held the move to the old view.
  await page.getByRole('combobox', { name: 'What are you looking for?' }).fill('Ranelagh');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.waitForURL(/[?&]where=ranelagh/);
  await expect.poll(() => closeOn(view(), ranelagh), { timeout: 15_000 }).toBe(true);
  // Its homes are on the map: as their prices, or as small pins.
  await expect.poll(async () => Object.keys(await pinsInMap(page)).length).toBeGreaterThan(0);
  await screenshot(page, 'google/map-place-from-ireland');

  // M117 (Q69): and a price that stands for several homes, chosen on the whole island, opens
  // onto its own homes, all of them.
  await page.goto('/');
  await expectMapReady(page);
  await expect.poll(wholeIsland).toBe(true);
  await mapStage(page).getByRole('button', { name: CROWD }).first().click();
  await expect.poll(() => closeOn(view(), [...MAP_HOMES]), { timeout: 15_000 }).toBe(true);
  // The renter's own move is the search (Q60).
  await page.waitForURL(/[?&]area=/);
});

test('Q70, Q71: on the real map, two homes at one point each have their own price, one under the other, and pointing at the one behind brings it forward and keeps it there', async ({
  page,
}) => {
  test.slow();
  await page.goto(SEARCH);
  await expectMapReady(page);
  await settled(page);
  // The two homes on Elmwood Avenue are at one point. Going in gives each its own price.
  const cheaper = mapStage(page).getByRole('button', { name: /^€1,950 a month/ });
  const dearer = mapStage(page).getByRole('button', { name: /^€2,100 a month/ });
  const showsPrice = async (pin: typeof cheaper) =>
    (await pin.count()) === 1 && (await pin.locator('[data-price]').count()) === 1;
  for (let i = 0; i < 6 && !((await showsPrice(cheaper)) && (await showsPrice(dearer))); i++) {
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await settled(page);
  }
  expect(await showsPrice(cheaper), 'the cheaper home shows its price').toBe(true);
  expect(await showsPrice(dearer), 'the dearer home shows its price').toBe(true);
  await expect(mapStage(page).getByText(/^From/)).toHaveCount(0);
  // The dearer is straight under the cheaper, three quarters of a pin down: Google's marker
  // is set from its point by as much as the layout counted.
  const over = (await cheaper.locator('span').first().boundingBox())!;
  const under = (await dearer.locator('span').first().boundingBox())!;
  expect(Math.abs(under.x + under.width / 2 - (over.x + over.width / 2))).toBeLessThanOrEqual(2);
  expect(Math.abs(under.y - over.y - 24)).toBeLessThanOrEqual(2);
  await screenshot(page, 'google/map-own-pins');

  // Pointed at, the one behind comes to the front and stays there while the pointer rests and
  // moves on it. No marker is added to the map or taken off it: one put over a pin under the
  // pointer is what used to make it flicker (Q70).
  const markers = () => mapStage(page).locator('gmp-advanced-marker').count();
  const before = await markers();
  // Where the two overlap: the cheaper is in front here until the dearer is pointed at.
  const shared = { x: under.x + under.width / 2, y: under.y + 4 };
  const onTop = () =>
    page.evaluate(
      ({ x, y }) =>
        document
          .elementFromPoint(x, y)
          ?.closest('gmp-advanced-marker')
          ?.getAttribute('aria-label') ?? '',
      shared,
    );
  expect(await onTop()).toMatch(/^€1,950 a month/);
  const clear = { x: under.x + under.width / 2, y: under.y + under.height - 6 };
  await page.mouse.move(clear.x, clear.y + 80);
  await page.mouse.move(clear.x, clear.y, { steps: 6 });
  await expect(dearer.locator('[data-on]')).toHaveCount(1);
  for (let move = 0; move < 12; move++) {
    await page.mouse.move(clear.x + (move % 3) - 1, clear.y - (move % 2));
    await page.waitForTimeout(60);
    expect(await dearer.locator('[data-on]').count(), `still lit after move ${move + 1}`).toBe(1);
    expect(await onTop(), `still in front after move ${move + 1}`).toMatch(/^€2,100 a month/);
    expect(await markers(), `the same markers after move ${move + 1}`).toBe(before);
  }
  await screenshot(page, 'google/map-own-pins-pointed-at');
  // Pointed away from, it goes back behind.
  await page.mouse.move(clear.x, clear.y + 120, { steps: 4 });
  await expect(dearer.locator('[data-on]')).toHaveCount(0);
  expect(await onTop()).toMatch(/^€1,950 a month/);
});

test.describe('on a phone', () => {
  test.use(phone);

  test('M136, M57: the map opens from "Map", draws, and keeps Google’s credits clear', async ({
    page,
  }) => {
    const seen = watch(page);
    await page.goto(SEARCH);
    await page.getByRole('button', { name: 'Map', exact: true }).click();
    await expectMapReady(page);
    await expect.poll(() => seen.counted).toEqual(['opened:phone', 'shown:phone']);
    await expectAttributionClear(page, mapStage(page));
    await screenshot(page, 'google/map-phone');
    expectPolicyHolds(seen);
    expectOnlyTheOriginSent(seen, SEARCHED);
    await expectAccessible(page);
  });
});

test('M38, M136: the lister places the pin on Google’s map with the buttons and the keys', async ({
  page,
}) => {
  test.slow();
  const seen = watch(page);
  await signUpOperator(page);
  await page.goto('/lettings/new');
  await page.getByRole('link', { name: 'Fill it in myself' }).click();
  await page.getByRole('button', { name: 'Enter it myself' }).click();
  await page.getByLabel('Address', { exact: true }).fill('40 Highfield Road');
  await page.getByLabel('Town or area').fill('Rathgar, Dublin 6');
  await page.getByLabel('County').selectOption('Dublin');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  const pin = page.getByRole('button', { name: 'The home’s pin' });
  await expect(pin).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Move the pin up' }).click();
  await pin.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('status').filter({ hasText: /^The pin is/ })).toBeVisible();
  await expectAttributionClear(page, page.locator('[data-provider="google"]'));
  await screenshot(page, 'google/pin');
  expectPolicyHolds(seen);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Rent and date' })).toBeVisible();
});
