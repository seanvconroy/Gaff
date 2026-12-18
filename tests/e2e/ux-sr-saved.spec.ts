import { randomUUID } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import pg from 'pg';
import { aPng } from '../fixtures/photos';
import { E2E_DATABASE_URL } from '../../playwright.config';
import {
  expectAccessible,
  isoDateInDays,
  latestCodeFor,
  openAccountMenu,
  screenshot,
  settled,
  signOut,
  signUpLandlord,
  signUpRenter,
  uniqueEmail,
} from './support';

/**
 * Work package WP-23: saved homes and alerts (UX-SR-10, UX-MT-13 to UX-MT-16, Saved in the
 * renter's home, Profile's "What you're looking for"). Made-up homes are put live straight into
 * the database, in towns no other journey uses, by a made-up confirmed agency. Screenshots are
 * screenshots/wp23-<screen>-<width>.png.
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

let agency: { id: string; userId: string } | null = null;

/** The made-up agency that lists these journeys' homes. */
async function theAgency(): Promise<{ id: string; userId: string }> {
  if (agency) return agency;
  const [found] = await asSystem<{ id: string; user_id: string }>(
    `select o.id, l.created_by as user_id from organisations o
     left join lettings l on l.organisation_id = o.id
     where o.name = 'Atlantic Lettings' limit 1`,
  );
  if (found?.user_id) return (agency = { id: found.id, userId: found.user_id });
  const userId = randomUUID();
  await asSystem('insert into users (id, name, email) values ($1, $2, $3)', [
    userId,
    'Nuala Test',
    `nuala.${userId.slice(0, 8)}@atlantic.test`,
  ]);
  const [org] = found
    ? [{ id: found.id }]
    : await asSystem<{ id: string }>(
        `insert into organisations (name, kind, confirmed_at, psra_licence_number, inbound_slug)
         values ('Atlantic Lettings', 'agency', now(), '7770002', $1) returning id`,
        [`atlantic-${userId.slice(0, 8)}`],
      );
  return (agency = { id: org!.id, userId });
}

/** A made-up home put live on Gaff now: with a BER and a photo, let by a confirmed agency. */
async function aHomeGoesLive(home: {
  address: string;
  area: string;
  county: string;
  rent: number;
  beds: number;
}): Promise<string> {
  const { id, userId } = await theAgency();
  const [letting] = await asSystem<{ id: string; public_ref: string }>(
    `insert into lettings (organisation_id, address_line1, area, county, monthly_rent_cents,
       available_from, property_type, bedrooms, furnished, parking, criteria, stage, status,
       created_by, lead_user_id, live_at, ber_rating)
     values ($1, $2, $3, $4, $5, $6, 'apartment', $7, 'furnished', 'street', $8, 'enquiries',
       'live', $9, $9, now(), 'B2') returning id, public_ref`,
    [
      id,
      home.address,
      home.area,
      home.county,
      home.rent * 100,
      isoDateInDays(10),
      home.beds,
      JSON.stringify({ maxOccupants: 3, noPets: true }),
      userId,
    ],
  );
  const photo = aPng([36, 99, 168]);
  const key = `homes/${id}/${randomUUID()}.png`;
  await asSystem(
    'insert into dev_photo_store (key, content_type, bytes, size) values ($1, $2, $3, $4)',
    [key, 'image/png', photo, photo.length],
  );
  await asSystem(
    `insert into letting_photos (organisation_id, letting_id, position, storage_key,
       content_type, bytes, created_by)
     values ($1, $2, 0, $3, 'image/png', $4, $5)`,
    [id, letting!.id, key, photo.length, userId],
  );
  return letting!.public_ref;
}

/**
 * Runs the alert job, as a home going live queues it (M86, M87: as soon as one is listed), and
 * waits until it has run.
 */
async function runTheAlertJob(): Promise<void> {
  await asSystem(
    "select graphile_worker.add_job('instant_search_alerts', '{}'::json, job_key => 'instant_search_alerts')",
  );
  await expect(async () => {
    const [left] = await asSystem<{ n: number }>(
      `select count(*)::int as n from graphile_worker._private_jobs j
       join graphile_worker._private_tasks t on t.id = j.task_id
       where t.identifier in ('instant_search_alerts', 'send_saved_search_email')`,
    );
    expect(left!.n).toBe(0);
  }).toPass({ timeout: 30_000 });
}

async function mailTo(address: string) {
  return asSystem<{ subject: string; text: string; html: string }>(
    'select subject, text, html from dev_outbox where to_address = $1 order by created_at',
    [address],
  );
}

/** UX-SR-46: the "Save search" sheet, opened by the chip: how often, then its one button. */
async function saveFromSheet(page: Page, often?: string): Promise<void> {
  const sheet = page.getByRole('dialog', { name: 'Save search' });
  if (often) await sheet.getByRole('radio', { name: often }).check();
  await sheet.getByRole('button', { name: 'Save search' }).click();
}

async function emailAsPage(browser: Browser, html: string, name: string): Promise<void> {
  for (const [width, viewport] of widths) {
    const context = await browser.newContext({ viewport });
    const mail = await context.newPage();
    await mail.setContent(html);
    await expectAccessible(mail);
    await screenshot(mail, `wp23-${name}-${width}`);
    await context.close();
  }
}

async function atBothWidths(page: Page, name: string): Promise<void> {
  for (const [width, viewport] of widths) {
    await page.setViewportSize(viewport);
    await settled(page);
    await expectAccessible(page);
    await screenshot(page, `wp23-${name}-${width}`);
  }
  await page.setViewportSize(phone);
}

test('WP-23: a renter saves a home with the heart and sees it in Saved', async ({ page }) => {
  await aHomeGoesLive({
    address: '7 Market Street',
    area: 'Clifden',
    county: 'Galway',
    rent: 1600,
    beds: 2,
  });
  await page.setViewportSize(phone);
  await signUpRenter(page);
  await page.goto('/?where=clifden');
  const heart = page.getByRole('button', { name: 'Save 2-bed apartment · Clifden, Co. Galway' });
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
  await heart.click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('link', { name: 'Saved', exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Saved' })).toBeVisible();
  const homes = page.getByRole('list', { name: 'Homes' });
  await expect(homes.getByRole('link', { name: '€1,600 a month' })).toHaveAttribute(
    'href',
    /^\/homes\/[0-9a-f]{12}$/,
  );
  await atBothWidths(page, 'saved');

  // Taken off with the heart, it goes from Saved.
  await homes.getByRole('button', { name: 'Save 2-bed apartment · Clifden, Co. Galway' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Removed from Saved' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Homes you save appear here. Tap the heart on any home.' }),
  ).toBeVisible();
});

test('WP-23: signed out, the heart on a home’s page asks for a sign-in, then saves it', async ({
  browser,
}) => {
  const ref = await aHomeGoesLive({
    address: '9 Market Street',
    area: 'Clifden',
    county: 'Galway',
    rent: 1650,
    beds: 1,
  });
  const context = await browser.newContext({ viewport: phone, locale: 'en-IE' });
  const page = await context.newPage();
  await page.goto(`/homes/${ref}`);
  await page.getByRole('button', { name: 'Save this home' }).click();
  await expect(page.getByRole('heading', { name: /Sign in/ }).first()).toBeVisible();
  const email = uniqueEmail('aoife');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
  await page.getByLabel('Six-digit code').fill(await latestCodeFor(email));
  // Back on the home's page, with it saved.
  await expect(page).toHaveURL(new RegExp(`/homes/${ref}$`));
  await expect(page.getByRole('button', { name: 'Save this home' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await atBothWidths(page, 'home-saved');
  await page.goto('/saved');
  await expect(page.getByRole('list', { name: 'Homes' }).getByRole('listitem')).toHaveCount(1);
  await context.close();
});

test('Q83, UX-SR-10, UX-SR-43, UX-SR-47: signed out, saving a search takes a sign-in; a matching home goes live; the alert arrives once; "Unsubscribe" stops them', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: phone, locale: 'en-IE' });
  const page = await context.newPage();
  // Nothing in Westport yet: the empty state.
  await page.goto('/?where=westport&beds=2&max=1800');
  await expect(page.getByRole('heading', { name: 'No exact matches' })).toBeVisible();
  // Q85: the empty state's button has the chip's name: one thing, called one thing.
  await page.getByRole('main').getByRole('button', { name: 'Save search' }).click();
  // Q83: a sign-in, and nothing else is asked first.
  await expect(page.getByRole('heading', { name: /Sign in/ }).first()).toBeVisible();
  const email = uniqueEmail('ciara');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
  await page.getByLabel('Six-digit code').fill(await latestCodeFor(email));
  // Back on the search, with the sheet they asked for open: the search in words, and how often.
  await expect(page).toHaveURL(/[?&]where=westport/);
  const sheet = page.getByRole('dialog', { name: 'Save search' });
  await expect(
    sheet.getByText('Westport, Co. Mayo · Up to €1,800 a month · 2+ bedrooms'),
  ).toBeVisible();
  await expect(sheet.getByRole('textbox')).toHaveCount(0);
  await expect(sheet.getByRole('radio')).toHaveCount(4);
  for (const often of ['Instantly', 'Daily', 'Weekly', 'Never']) {
    await expect(sheet.getByRole('radio', { name: often, exact: true })).toBeVisible();
  }
  await expect(sheet.getByRole('radio', { name: 'Instantly' })).toBeChecked();
  for (const [width, viewport] of widths) {
    await page.setViewportSize(viewport);
    await expectAccessible(page);
    await screenshot(page, `ux-sr-save-sheet-${width}`);
  }
  await page.setViewportSize(phone);
  await saveFromSheet(page);
  await expect(page.getByRole('status').filter({ hasText: 'Search saved' })).toBeVisible();

  // UX-MT-13: what is kept is the chips' values: no sentence. No email is sent to confirm it.
  const [kept] = await asSystem<{ filters: unknown; frequency: string }>(
    `select s.filters, s.frequency from saved_searches s
     join users u on u.id = s.user_id where u.email = $1`,
    [email],
  );
  expect(kept).toEqual({
    filters: { where: ['westport'], beds: 2, maxRent: 1800 },
    frequency: 'instant',
  });
  const alertsTo = async () =>
    (await mailTo(email)).filter((mail) => /^New: |new homes fit/.test(mail.subject));

  // A home that fits goes live, and one that is only close. The job runs twice: one email.
  const ref = await aHomeGoesLive({
    address: '14 James Street',
    area: 'Westport',
    county: 'Mayo',
    rent: 1700,
    beds: 2,
  });
  await aHomeGoesLive({
    address: '16 James Street',
    area: 'Westport',
    county: 'Mayo',
    rent: 2100,
    beds: 2,
  });
  await runTheAlertJob();
  await runTheAlertJob();
  const alerts = await alertsTo();
  expect(alerts.map((mail) => mail.subject)).toEqual([
    'New: 2-bed apartment in Westport, €1,700 a month',
  ]);
  const alert = alerts[0]!;
  expect(alert.text).toContain(`/homes/${ref}`);
  expect(alert.text).not.toContain('16 James Street');
  // UX-SR-47, Q86: the home is a card, as search shows it: its photo, which opens its page,
  // what it is, where and when it's available. Never its address, or who lists it.
  expect(alert.html).toMatch(
    new RegExp(`<a href="[^"]+/homes/${ref}"><img src="[^"]+/media/homes/[^"]+"`),
  );
  expect(alert.html).toMatch(/2 bed · (\d bath · )?Apartment/);
  expect(alert.html).toContain('Westport, Co. Mayo');
  expect(alert.html).toMatch(/Available (now|from \d+ \w+)</);
  expect(alert.html).not.toContain('14 James Street');
  expect(alert.text).not.toContain('14 James Street');
  await emailAsPage(browser, alert.html, 'email-alert');

  // The alert's home opens on Gaff.
  await page.goto(`/homes/${ref}`);
  await expect(page.getByRole('heading', { level: 1, name: /14 James Street/ })).toBeVisible();

  // Q83: "Manage alerts" is Saved, where this search's alerts are set.
  expect(alert.text).toMatch(/Manage alerts: \S+\/saved\n/);
  await page.goto('/saved');
  await expect(page.getByLabel('Email alerts')).toHaveValue('instant');

  // "Unsubscribe" needs no sign-in. UX-SR-43: opening the link stops nothing; its button does.
  const stopUrl = /https?:\/\/\S+\/alerts\/[A-Za-z0-9_-]{43}\/stop/.exec(alert.text)![0];
  const signedOut = await browser.newContext({ viewport: phone, locale: 'en-IE' });
  const other = await signedOut.newPage();
  await other.goto(new URL(stopUrl).pathname);
  await other.reload();
  await expect(
    other.getByRole('heading', { level: 1, name: 'Unsubscribe from these emails?' }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Email alerts')).toHaveValue('instant');
  await atBothWidths(other, 'stop');
  await other.getByRole('button', { name: 'Unsubscribe' }).click();
  await expect(other.getByRole('heading', { level: 1, name: 'You’re unsubscribed' })).toBeVisible();
  await atBothWidths(other, 'stopped');
  // The search stays on Saved, set to never.
  await page.reload();
  await expect(page.getByLabel('Email alerts')).toHaveValue('off');
  await signedOut.close();
  await context.close();
});

test('Q85: someone who lets homes signs in to save a search, and lands back on it with the sheet open', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: desktop, locale: 'en-IE' });
  const page = await context.newPage();
  // They let a home they own, and nothing else: Gaff opens on the letting side for them.
  const email = await signUpLandlord(page);
  await page.goto('/today');
  await signOut(page);

  // Signed out, they look for a home and ask to save the search.
  await page.goto('/?where=westport&beds=3');
  await page.getByRole('button', { name: 'Save search' }).click();
  await expect(page.getByRole('heading', { name: /Sign in/ }).first()).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
  await page.getByLabel('Six-digit code').fill(await latestCodeFor(email));

  // Back on the search, never Today, with the sheet they asked for open.
  await expect(page).toHaveURL(/[?&]where=westport/);
  const sheet = page.getByRole('dialog', { name: 'Save search' });
  await expect(sheet.getByText('Westport, Co. Mayo · 3+ bedrooms')).toBeVisible();
  await saveFromSheet(page);
  await expect(page.getByRole('status').filter({ hasText: 'Search saved' })).toBeVisible();
  // They are on the renting side now, where Saved is; what they let is one switch away.
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Saved' })).toBeVisible();
  const menu = await openAccountMenu(page);
  await expect(menu.getByRole('menuitem', { name: 'Switch to letting' })).toBeVisible();
  await context.close();
});

test('UX-SR-10: a renter saves a search, sees it on Profile and Saved, switches emails off and removes it', async ({
  page,
}) => {
  await aHomeGoesLive({
    address: '3 Strand Street',
    area: 'Dingle',
    county: 'Kerry',
    rent: 1500,
    beds: 1,
  });
  await page.setViewportSize(phone);
  await signUpRenter(page);
  // Homes fit: "Save search", beside Filters, saves it for the homes still to come. The
  // address uses the first place list's ID for Dingle: it still opens Dingle (M56).
  await page.goto('/?where=dingle&beds=1');
  await page.getByRole('button', { name: 'Save search' }).click();
  // UX-SR-46: the sheet says what is being saved and asks how often.
  const sheet = page.getByRole('dialog', { name: 'Save search' });
  await expect(sheet.getByText('Dingle, Co. Kerry · 1+ bedrooms')).toBeVisible();
  await saveFromSheet(page, 'Daily');
  await expect(page.getByRole('status').filter({ hasText: 'Search saved' })).toBeVisible();
  // The chip says it's saved, and opens Saved.
  await expect(
    page.getByRole('link', { name: 'Search saved. Open your saved searches' }),
  ).toHaveAttribute('href', '/saved');

  await page.goto('/saved');
  await expect(page.getByRole('link', { name: 'Dingle, Co. Kerry · 1+ bedrooms' })).toBeVisible();
  // How often is the search's own, as chosen, and changed here.
  await expect(page.getByLabel('Email alerts')).toHaveValue('daily');
  await page.getByLabel('Email alerts').selectOption({ label: 'Never' });
  await expect(page.getByRole('status').filter({ hasText: 'Alerts updated' })).toBeVisible();
  await atBothWidths(page, 'saved-searches');

  await page.goto('/profile');
  const looking = page.getByRole('region', { name: 'What you’re looking for' });
  const search = looking.getByRole('link', { name: 'Dingle, Co. Kerry · 1+ bedrooms' });
  await expect(search).toHaveAttribute('href', '/?where=dingle-daingean-ui-chuis&beds=1');
  await atBothWidths(page, 'profile-looking');

  await looking.getByRole('button', { name: 'Remove Dingle, Co. Kerry · 1+ bedrooms' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Search removed' })).toBeVisible();
  await expect(looking.getByText('Nothing yet.', { exact: false })).toBeVisible();
});

test('UX-SR-10, UX-SR-13: a drawn area is saved with its search, named on Saved, and opens as it was drawn', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signUpRenter(page);
  // A square round the middle of Dingle, as a search's address carries it, with two bedrooms.
  const square = 'spg}Hn}u}@?ovA~p@??nvA';
  await page.goto(`/?draw=${encodeURIComponent(square)}&beds=2`);
  const results = page.getByRole('main');
  // Q75: where a search looks, a drawn area included, is said in the search box.
  await expect(page.getByRole('combobox', { name: 'What are you looking for?' })).toHaveValue(
    'Drawn area near Dingle',
  );
  await results.getByRole('button', { name: 'Save search' }).click();
  await saveFromSheet(page);
  await expect(page.getByRole('status').filter({ hasText: 'Search saved' })).toBeVisible();
  await expect(results.getByText('Search saved.')).toBeVisible();
  await expect(results.getByRole('link', { name: 'Manage alerts' })).toHaveAttribute(
    'href',
    '/saved',
  );

  // Saved names it by the area it is near, and opens the same search, drawn on the map.
  await page.goto('/saved');
  const saved = page.getByRole('link', { name: 'Drawn area near Dingle · 2+ bedrooms' });
  await expect(saved).toBeVisible();
  await expectAccessible(page);
  await saved.click();
  await expect(page).toHaveURL(/[?&]draw=/);
  await page.getByRole('link', { name: 'Map', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Edit' })).toBeVisible();
  // It is already saved: the chip says so.
  await expect(
    page.getByRole('link', { name: 'Search saved. Open your saved searches' }),
  ).toBeVisible();
});

test('UX-SR-49, UX-SR-50: Saved says what is new in a search; opened and changed, it is updated in place', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await signUpRenter(page);
  await page.goto('/?where=tralee&beds=1&max=1600');
  await page.getByRole('main').getByRole('button', { name: 'Save search' }).click();
  await saveFromSheet(page);
  // Q85: in the button's place, that it is saved and the way to its alerts.
  await expect(page.getByRole('main').getByText('Search saved.')).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Manage alerts' })).toHaveAttribute(
    'href',
    '/saved',
  );
  // Saved has it, with nothing new: the search has finished being saved before a home is listed.
  await page.goto('/saved');
  await expect(page.getByLabel('Email alerts')).toHaveValue('instant');
  await expect(page.getByText(/^\d+ new$/)).toHaveCount(0);

  // A home that fits is listed. Saved says so.
  await aHomeGoesLive({
    address: '8 Castle Street',
    area: 'Tralee',
    county: 'Kerry',
    rent: 1500,
    beds: 1,
  });
  await page.goto('/saved');
  const search = page.getByRole('link', {
    name: 'Tralee, Co. Kerry · Up to €1,600 a month · 1+ bedrooms',
  });
  await expect(search).toBeVisible();
  await expect(page.getByText('1 new', { exact: true })).toBeVisible();
  await atBothWidths(page, 'saved-new');

  // Opening it is looking at it: the count is gone.
  await search.click();
  await expect(
    page.getByRole('link', { name: 'Search saved. Open your saved searches' }),
  ).toBeVisible();
  await page.goto('/saved');
  await expect(search).toBeVisible();
  await expect(page.getByText('1 new', { exact: true })).toHaveCount(0);

  // UX-SR-50: opened from Saved and changed, "Save search" offers to update it.
  await search.click();
  await expect(
    page.getByRole('link', { name: 'Search saved. Open your saved searches' }),
  ).toBeVisible();
  await page.goto('/?where=tralee&beds=1&max=1800');
  await page.getByRole('button', { name: 'Save search' }).click();
  const sheet = page.getByRole('dialog', { name: 'Save search' });
  await expect(
    sheet.getByText(
      'You opened your saved search “Tralee, Co. Kerry · Up to €1,600 a month · 1+ bedrooms” and changed it.',
    ),
  ).toBeVisible();
  await expect(sheet.locator('[data-button="primary"]')).toHaveCount(1);
  await expectAccessible(page);
  await screenshot(page, 'ux-sr-update-sheet-390');
  await sheet.getByRole('button', { name: 'Update saved search' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Search updated' })).toBeVisible();
  await page.goto('/saved');
  await expect(
    page.getByRole('link', { name: 'Tralee, Co. Kerry · Up to €1,800 a month · 1+ bedrooms' }),
  ).toBeVisible();
  await expect(search).toHaveCount(0);

  // A search somewhere else is a new search: nothing offers to change this one.
  await page.goto('/?where=dingle&beds=2');
  await page.getByRole('button', { name: 'Save search' }).first().click();
  await expect(sheet.getByRole('radio')).toHaveCount(4);
  await expect(sheet.getByRole('button', { name: 'Update saved search' })).toHaveCount(0);
});

test('UX-SR-43: a mail app’s own unsubscribe is one post, and opening its address stops nothing', async ({
  page,
  request,
}) => {
  await page.setViewportSize(phone);
  const renter = await signUpRenter(page);
  await page.goto('/?where=listowel&beds=1');
  await page.getByRole('button', { name: 'Save search' }).first().click();
  await saveFromSheet(page);
  await expect(page.getByRole('main').getByText('Search saved.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Manage alerts' })).toHaveAttribute('href', '/saved');
  await aHomeGoesLive({
    address: '2 Church Street',
    area: 'Listowel',
    county: 'Kerry',
    rent: 1300,
    beds: 1,
  });
  await runTheAlertJob();
  const alerts = (await mailTo(renter)).filter((mail) => mail.subject.startsWith('New: '));
  const [alert] = alerts;
  expect(alert!.subject).toBe('New: 1-bed apartment in Listowel, €1,300 a month');
  const token = /\/alerts\/([A-Za-z0-9_-]{43})\/stop/.exec(alert!.text)![1]!;

  // Opened, it asks first, and changes nothing.
  const opened = await request.get(`/api/alerts/${token}/stop`, { maxRedirects: 0 });
  expect(opened.status()).toBe(307);
  expect(opened.headers().location).toContain(`/alerts/${token}/stop`);
  await page.goto('/saved');
  await expect(page.getByLabel('Email alerts')).toHaveValue('instant');
  // Posted to, it stops the emails.
  const posted = await request.post(`/api/alerts/${token}/stop`, {
    form: { 'List-Unsubscribe': 'One-Click' },
  });
  expect(posted.status()).toBe(200);
  await page.reload();
  await expect(page.getByLabel('Email alerts')).toHaveValue('off');
});
