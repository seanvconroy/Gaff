import { test, expect } from '@playwright/test';
import { signUpLandlord, expectNoSidewaysScroll } from './support';
import { aPng } from '../fixtures/photos';

test('Private landlord can resume, review, verify once and publish without a rent history', async ({
  page,
}) => {
  test.setTimeout(120000);
  const output = process.env.PRIVATE_LISTING_REVIEW;
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const click = async (name: string) => button(name).click();
  const next = () => click('Next');
  const capture = async (n: number) => {
    if (!output) return;
    await page.waitForTimeout(380);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.waitForTimeout(180);
      if (n === 18 && width === 390) {
        // Put fixed mobile controls at the foot of the full-page capture.
        await page.setViewportSize({
          width,
          height: await page.evaluate(() => document.documentElement.scrollHeight),
        });
      }
      await expectNoSidewaysScroll(page);
      await page.screenshot({
        path: output + '/' + width + '-' + n + '.png',
        fullPage: true,
        style: 'footer{position:static!important}',
      });
    }
  };
  await signUpLandlord(page, 'Mary Byrne', { verified: false });
  await expect(button('Apartment')).toBeVisible();
  await capture(1);
  await click('Apartment');
  await next();
  const address = page.getByRole('combobox', { name: 'Eircode or address' });
  await address.fill('Ranelagh');
  await expect(page.getByRole('option').first()).toBeVisible();
  await capture(2);
  await page.getByRole('option').first().click();
  await next();
  await expect(page.getByRole('heading', { name: 'Is this the right address?' })).toBeVisible();
  await capture(3);
  await next();
  await expect(button('Next')).toBeEnabled();
  await capture(4);
  await next();
  await click('Add Double bedrooms');
  await click('Add Single bedrooms');
  await capture(5);
  await click('Save and exit');
  await page.waitForURL(/\/lettings$/);
  await expect(page.getByRole('link', { name: /12 Ranelagh Road/ })).toBeVisible();
  await page.goto('/lettings/new');
  await capture(0);
  await page.getByRole('link', { name: /12 Ranelagh Road/ }).click();
  await expect(page.getByRole('heading', { name: 'How many rooms are there?' })).toBeVisible();
  await next();
  await click('Furnished');
  await capture(6);
  await next();
  for (const name of ['Washing machine', 'Dishwasher', 'Balcony', 'Broadband']) await click(name);
  await page.getByRole('group', { name: 'Pets' }).getByText('Allowed', { exact: true }).click();
  await page.getByRole('group', { name: 'Smoking indoors' }).getByText('Not allowed').click();
  await capture(7);
  await next();
  await click('On or after 24 May 2026');
  await click('B');
  await capture(8);
  await next();
  await expect(page.getByLabel('Choose photos')).toBeAttached();
  await capture(9);
  const files = process.env.PRIVATE_REVIEW_PHOTOS;
  await page.getByLabel('Choose photos').setInputFiles(
    files
      ? ['living', 'kitchen', 'bed'].map((name) => files + '/' + name + '.jpg')
      : [20, 90, 160].map((n) => ({
          name: n + '.png',
          mimeType: 'image/png',
          buffer: aPng([n, 60, 150]),
        })),
  );
  await expect(page.getByRole('list', { name: 'Photos' }).getByRole('img')).toHaveCount(3, {
    timeout: 20000,
  });
  await next();
  await expect(page.getByRole('heading', { name: 'Choose your cover photo' })).toBeVisible();
  await capture(10);
  await next();
  const desc = page.getByLabel('Property description');
  await expect(desc).toBeVisible();
  await expect(button('Drafting…')).toHaveCount(0);
  await desc.fill(
    'A furnished two-bedroom apartment in Ranelagh, Dublin 6. The open-plan kitchen and living space opens onto a balcony. There’s a double bedroom, a single bedroom and a bathroom.',
  );
  await capture(11);
  await next();
  await page.getByLabel('Monthly rent', { exact: false }).fill('2400');
  await capture(12);
  await next();
  await click('Immediately');
  await click('1 year');
  await capture(13);
  await next();
  await expect(page.getByLabel('Show my phone number on this listing')).not.toBeChecked();
  await capture(14);
  await next();
  await expect(button('Verify identity')).toBeVisible();
  await expect(page.getByText('12 Ranelagh Road', { exact: false })).toHaveCount(0);
  await capture(15);
  await click('Edit Public location');
  await next();
  await expect(page.getByRole('heading', { name: 'Is this the right address?' })).toBeVisible();
  await next();
  await click('Save changes');
  await click('Edit Rooms');
  await click('Save changes');
  await click('Verify identity');
  await click('The ID and selfie match');
  await expect(button('Publish listing')).toBeVisible({ timeout: 15000 });
  await capture(16);
  await click('Publish listing');
  await expect(page.getByText('Your listing is live')).toBeVisible({ timeout: 10000 });
  await capture(17);
  await page.getByRole('link', { name: 'View listing' }).click();
  await page.waitForURL(/\/homes\//);
  await page.context().clearCookies();
  await page.reload();
  await expect(page.locator('body')).toContainText('Ranelagh');
  await expect(page.locator('body')).toContainText('A year or longer');
  await expect(page.locator('body')).toContainText('Not indoors');
  await expect(page.locator('body')).not.toContainText('12 Ranelagh Road');
  await expect(page.locator('body')).not.toContainText('D06 F2X3');
  await capture(18);
});

test('Autocomplete previews stay unconfirmed until a separate sample is chosen', async ({
  page,
}) => {
  await signUpLandlord(page, 'Anne Byrne', { verified: false });
  await page.getByRole('button', { name: 'Apartment', exact: true }).click();
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await next.click();
  const queries: string[] = [];
  await page.route('**/api/lettings/capture', async (route) => {
    queries.push(route.request().postDataJSON().query);
    await route.fulfill({
      json: {
        preview: true,
        choices: [{ title: 'General Post Office, Dublin, D01 F5P2' }],
        sample: {
          title: '12 Ranelagh Road, Ranelagh, Dublin 6',
          address: {
            addressLine1: '12 Ranelagh Road',
            area: 'Ranelagh, Dublin 6',
            county: 'Dublin',
            eircode: 'D06 F2X3',
          },
        },
      },
    });
  });
  const input = page.getByRole('combobox', { name: 'Eircode or address' });
  await input.fill('D01 F5P2');
  await expect(page.getByRole('option')).toBeVisible();
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(input).toHaveValue('General Post Office, Dublin, D01 F5P2');
  await expect(next).toBeDisabled();
  await page.getByRole('button', { name: /Use sample address/ }).click();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(page.getByRole('heading', { name: 'Is this the right address?' })).toBeVisible();
  expect(queries).toEqual(['D01 F5P2']);
});
