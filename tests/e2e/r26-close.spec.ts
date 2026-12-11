import { devices, expect, test } from '@playwright/test';
import { daftEnquiry } from '../fixtures/emails';
import { expectRenterPageAtBothWidths } from './renter';
import {
  createLettingThroughUi,
  expectAccessible,
  gaffAddress,
  goLiveThroughUi,
  linkInEmail,
  screenshot,
  sendTestEmail,
  signUpOperator,
  subjectsSentTo,
} from './support';
import { expectOverview, openLettingMenu } from './journeys';

test('R26 (basic): a person closes the letting, everyone hears back, and renters see when their details go', async ({
  browser,
  page,
}) => {
  test.slow();
  await signUpOperator(page);
  await createLettingThroughUi(page, '9 Canal View');
  await goLiveThroughUi(page);
  const lettingUrl = page.url().replace(/\?.*$/, '');
  await sendTestEmail(page, {
    to: await gaffAddress(page),
    ...daftEnquiry,
    subject: 'New enquiry: 9 Canal View',
    text: daftEnquiry.text.replaceAll('12 Ranelagh Road, Ranelagh, Dublin 6', '9 Canal View'),
  });
  let renterLink = '';
  await expect(async () => {
    renterLink = await linkInEmail('aoife.byrne@example.ie', 'Your enquiry about 9 Canal View');
  }).toPass({ timeout: 20_000 });

  await page.goto(lettingUrl);
  // UX-LP-5: a rare step that can't be undone, so it waits in the letting's menu, and opens as
  // a task of its own: one question, with the error at it (UX-FL-3).
  await expect(page.getByRole('button', { name: 'Close the letting' })).toHaveCount(0);
  const menu = await openLettingMenu(page, '9 Canal View');
  await menu.getByRole('menuitem', { name: 'Close this letting' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'How did it end?' })).toBeVisible();
  await page.getByRole('button', { name: 'Close the letting' }).click();
  await expect(page.getByText('Choose whether the home is let or withdrawn')).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel('It’s let').check();
  await page.getByRole('button', { name: 'Close the letting' }).click();
  await expect(page.getByText('Closed. Everyone who enquired has been told')).toBeVisible();
  await expectOverview(page, {
    says: 'This letting is closed.',
    next: /Gaff deletes renters’ details on \w+day \d+ \w+( \d{4})?\./,
  });
  await expectAccessible(page);

  await expect(async () => {
    expect(await subjectsSentTo('aoife.byrne@example.ie')).toContain('9 Canal View has been let');
  }).toPass({ timeout: 20_000 });

  const phone = await browser.newContext({
    ...devices['Pixel 7'],
    locale: 'en-IE',
    timezoneId: 'Europe/Dublin',
  });
  const renter = await phone.newPage();
  await renter.goto(renterLink);
  await expect(renter.getByRole('heading', { name: '9 Canal View has been let' })).toBeVisible();
  await expect(
    renter.getByText(/We’ll delete your details from Gaff by \w+day \d+ \w+( \d{4})?\./),
  ).toBeVisible();
  // Nothing is left to do on the page itself; "Talk to a person" stays in the header (rule 6).
  await expect(renter.getByRole('main').getByRole('button')).toHaveCount(0);
  await expectAccessible(renter);
  await screenshot(renter, '34-renter-closed');
  // UX-PP-6: the one notice on a closed home is when their details will be deleted.
  await expectRenterPageAtBothWidths(renter, {
    notices: ['deletion'],
    shots: 'wp12-live-home-let',
  });
  await phone.close();

  await page.goto(`${lettingUrl}/history`);
  await expect(page.getByText('Letting closed: the home is let')).toBeVisible();
});
