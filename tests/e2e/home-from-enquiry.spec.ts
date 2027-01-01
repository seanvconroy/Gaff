import { expect, test } from '@playwright/test';
import { daftEnquiryAsSent } from '../fixtures/emails';
import {
  expectAccessible,
  expectNoSidewaysScroll,
  expectOnePrimary,
  gaffAddress,
  openAccountMenu,
  screenshot,
  sendTestEmail,
  signedInEmail,
  signUpOperator,
  subjectsSentTo,
  switchOnNewLetting,
} from './support';

// Its pictures are looked at by people.
test.use({ deviceScaleFactor: 2 });

test('A first enquiry makes a home and its card; nothing is public and nothing is sent', async ({
  page,
}) => {
  await signUpOperator(page, 'Larkfield Lettings');
  const to = await gaffAddress(page);

  // Nobody sees the new side until Gaff's team switches it on.
  await page.goto('/my-homes');
  await expect(page).toHaveURL(/\/today$/);
  await switchOnNewLetting(signedInEmail.get(page)!);
  await page.goto('/');
  await expect(page).toHaveURL(/\/my-homes$/);
  await expect(page.getByRole('heading', { name: 'No homes yet' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expectAccessible(page);

  await sendTestEmail(page, { to, ...daftEnquiryAsSent });
  const card = page.getByRole('article', { name: 'Priya just asked about this home' });
  await expect(async () => {
    await page.goto('/my-homes');
    await expect(card).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(card.getByText('Apartment 9, Linden Court')).toBeVisible();
  await expectAccessible(page);
  await expectOnePrimary(page);
  await screenshot(page, 'new-1-first-enquiry');

  // At a phone's width, the same card.
  await page.setViewportSize({ width: 390, height: 844 });
  await expectAccessible(page);
  await screenshot(page, 'new-1-first-enquiry-phone');
  await page.setViewportSize({ width: 360, height: 740 });
  await expectNoSidewaysScroll(page);
  await card.getByRole('button', { name: 'Switch on' }).click();
  const on = page.getByRole('article', { name: 'Gaff is on for this home' });
  await expect(on.getByText('1 person has asked about it.')).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'new-2-switched-on');

  // A second home is a second card, above the one that needs nobody.
  await sendTestEmail(page, {
    to,
    ...daftEnquiryAsSent,
    subject: daftEnquiryAsSent.subject.replace('Apartment 9', 'Apartment 19'),
    text: daftEnquiryAsSent.text
      .replaceAll('Apartment 9', 'Apartment 19')
      .replaceAll('7654321', '7654399'),
  });
  await expect(async () => {
    await page.goto('/my-homes');
    await expect(page.getByRole('article')).toHaveCount(2, { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByRole('article').first()).toContainText('Apartment 19, Linden Court');
  await expectOnePrimary(page);
  await screenshot(page, 'new-3-two-homes');

  // They can change their mind.
  await on.getByRole('button', { name: 'Switch off' }).click();
  await expect(page.getByRole('article', { name: 'You’re answering this one' })).toBeVisible();

  // Nothing went to the renter, and the home isn't on any of the old screens, or in search.
  expect(await subjectsSentTo('priya.nair@example.ie')).toEqual([]);
  await page.goto('/lettings');
  await expect(page.getByText('Linden Court')).toHaveCount(0);
  await page.goto('/to-rent/dublin');
  await expect(page.getByText('Linden Court')).toHaveCount(0);

  // The wordmark and signing in again both come back to their homes.
  await page.goto('/lettings');
  await openAccountMenu(page);
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Gaff', exact: true }).first().click();
  await expect(page).toHaveURL(/\/my-homes$/);
});
