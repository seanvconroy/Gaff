import { type Page, expect, test } from '@playwright/test';
import { daftEnquiryAsSent } from '../fixtures/emails';
import {
  closeInbox,
  expectAccessible,
  expectNoSidewaysScroll,
  expectOnePrimary,
  latestEmail,
  screenshot,
  sendTestEmail,
  signedInEmail,
  signUpOperator,
  switchOnNewLetting,
} from './support';

// Its pictures are looked at by people.
test.use({ deviceScaleFactor: 2 });

const PHONE = { width: 390, height: 844 };

/** Their screen, looked at properly: on a phone, where most will see it first. */
async function look(page: Page, name: string) {
  await expectOnePrimary(page);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  await screenshot(page, name);
}

/** What Outlook itself would ask, at the stand-in. */
async function atOutlook(page: Page, account: string, options: { work?: boolean } = {}) {
  await expect(page.getByRole('heading', { name: /^Stand-in for Outlook/ })).toBeVisible();
  await page.getByLabel('Their Outlook address').fill(account);
  if (options.work) await page.getByText('A work account').click();
  await page.getByRole('button', { name: 'Let Gaff read it' }).click();
}

test('One press connects an inbox, and the next enquiry in it is on their screen', async ({
  page,
}) => {
  await signUpOperator(page, 'Larkfield Lettings');
  await switchOnNewLetting(signedInEmail.get(page)!);
  await page.setViewportSize(PHONE);
  const own = `ann-${crypto.randomUUID().slice(0, 8)}@larkfield.example.ie`;
  const shared = `lettings-${own.slice(4)}`;

  await page.goto('/my-homes');
  await expect(
    page.getByRole('heading', { name: 'Every enquiry, answered in minutes' }),
  ).toBeVisible();
  await look(page, 'connect-1-phone');

  // Cancelled at Outlook: nothing has changed, and there's a way on if it wanted an IT person.
  await page.getByRole('button', { name: 'Connect Outlook' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('It isn’t connected yet.')).toBeVisible();
  await look(page, 'connect-2-cancelled-phone');

  // A work account with no Daft email of its own: they're asked which inbox, once.
  await page.getByRole('button', { name: 'Connect Outlook' }).click();
  await atOutlook(page, own, { work: true });
  await expect(
    page.getByRole('heading', { name: 'Which inbox do enquiries arrive in?' }),
  ).toBeVisible();
  await expect(page.getByLabel('Email address')).toHaveValue(own);
  await look(page, 'connect-3-which-inbox-phone');
  await page.getByLabel('Email address').fill(shared);
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await atOutlook(page, own, { work: true });
  await expect(page.getByRole('heading', { name: 'You’re connected' })).toBeVisible();
  await look(page, 'connect-4-connected-phone');

  await sendTestEmail(page, {
    ...daftEnquiryAsSent,
    to: shared,
  });
  await expect(async () => {
    await page.goto('/my-homes');
    await expect(
      page.getByRole('article', { name: 'Priya just asked about this home' }),
    ).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });

  // It stops letting Gaff in: that comes before anything else on the screen.
  await closeInbox(shared);
  await page.goto('/my-homes');
  const closed = page.getByRole('article', { name: 'Connect Outlook again' });
  await expect(closed).toBeVisible();
  await look(page, 'connect-9-dropped-phone');
  await closed.getByRole('button', { name: 'Connect again' }).click();
  await atOutlook(page, own, { work: true });
  await expect(closed).toBeHidden();
  await expect(
    page.getByRole('article', { name: 'Priya just asked about this home' }),
  ).toBeVisible();

  // What's connected, and letting it go.
  await page.getByRole('link', { name: 'Your inbox' }).click();
  await expect(page.getByRole('heading', { name: 'Your inbox' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: shared })).toBeVisible();
  await page.getByLabel(/^Your website’s enquiries come from/).fill('web@larkfield.example.ie');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await page.getByRole('button', { name: 'Answer them all' }).click();
  await expect(page.getByText('Gaff answers from the first enquiry')).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  await screenshot(page, 'connect-5-your-inbox-phone');
  await page.setViewportSize({ width: 1280, height: 800 });
  await expectAccessible(page);
  await screenshot(page, 'connect-5-your-inbox');
  await page.setViewportSize(PHONE);
  await page.getByRole('button', { name: `Disconnect ${shared}` }).click();
  const sheet = page.getByRole('dialog', { name: `Disconnect ${shared}?` });
  await expect(sheet).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'connect-6-disconnect-phone');
  await sheet.getByRole('button', { name: 'Disconnect', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Every enquiry, answered in minutes' }),
  ).toBeVisible();
});

test('An IT person approves it once, and they carry on', async ({ page, browser }) => {
  await signUpOperator(page, 'Larkfield Lettings');
  const email = signedInEmail.get(page)!;
  await switchOnNewLetting(email);
  await page.setViewportSize(PHONE);
  await page.goto('/my-homes');
  await page.getByRole('button', { name: 'Connect Outlook' }).click();
  await page.getByRole('button', { name: 'Only my IT person can approve this' }).click();
  await expect(
    page.getByRole('heading', { name: 'Your IT person approves it once' }),
  ).toBeVisible();
  await look(page, 'connect-7-it-person-phone');
  // The message waits for them, wherever they go next.
  await page.goto('/my-homes');
  await expect(page).toHaveURL(/\/connect$/);
  const message = await page
    .getByRole('link', { name: 'Open it in an email' })
    .getAttribute('href');
  const url = /https?:\/\/\S+/.exec(new URL(message!).searchParams.get('body')!)![0];

  // The IT person has no account with Gaff, and needs none.
  const theirs = await browser.newContext();
  const it = await theirs.newPage();
  await it.goto(url);
  await it.getByRole('button', { name: 'Approve' }).click();
  await expect(it.getByRole('heading', { name: 'Gaff is approved' })).toBeVisible();
  await expectAccessible(it);
  await theirs.close();

  const told = await latestEmail(email, 'You can connect your inbox now');
  expect(told.text).toContain('/connect');
  await page.goto('/connect');
  await expect(page.getByRole('heading', { name: 'You’re approved' })).toBeVisible();
  await look(page, 'connect-8-approved-phone');
});
