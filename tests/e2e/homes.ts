import { type Browser, expect, type Page } from '@playwright/test';
import { daftEnquiryAsSent } from '../fixtures/emails';
import { latestEmail, sendTestEmail } from './support';

/** What the journeys of a home that starts from an enquiry share. */
export const PHONE = { width: 390, height: 844 };
export const HOME = 'Apartment 9, Linden Court';

/** A made-up number of their own: two people with one number would be one person. */
const phoneOf = (name: string) =>
  `087${[...name]
    .reduce((n, letter) => (n * 31 + letter.charCodeAt(0)) % 10_000_000, 7)
    .toString()
    .padStart(7, '0')}`;

const people = (n: number) => (n === 1 ? '1 person' : `${n} people`);

export const linkIn = (text: string, label: string) =>
  new RegExp(`${label}: (\\S+)`).exec(text)![1]!;

export interface Renter {
  page: Page;
  email: string;
  link: string;
}

export async function onAPhone(browser: Browser, link: string): Promise<Page> {
  const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2 });
  const phone = await context.newPage();
  await phone.goto(link);
  return phone;
}

const enquire = (page: Page, to: string, name: string, email: string) =>
  sendTestEmail(page, {
    to,
    ...daftEnquiryAsSent,
    text: daftEnquiryAsSent.text
      .replace('First name: Priya', `First name: ${name}`)
      .replaceAll('priya.nair@example.ie', email)
      .replaceAll('0871234567', phoneOf(name)),
  });

/** People who enquired, were invited, picked a time, and have been ticked as having come. */
export async function peopleWhoCame(
  browser: Browser,
  page: Page,
  to: string,
  names: readonly string[],
): Promise<Renter[]> {
  const renters: Renter[] = [];
  for (const [i, name] of names.entries()) {
    const email = `${name.toLowerCase()}.${Date.now()}@example.ie`;
    await enquire(page, to, name, email);
    if (i === 0) {
      await expect(async () => {
        await page.goto('/my-homes');
        await page.getByRole('button', { name: 'Switch on' }).click({ timeout: 1000 });
      }).toPass({ timeout: 20_000 });
    }
    const { text } = await latestEmail(email, 'Yes, it’s still available');
    const link = linkIn(text, 'Ask to view');
    const renter = await onAPhone(browser, link);
    await renter.getByRole('button', { name: 'Ask to view' }).click();
    await renter.getByRole('button', { name: 'Two years', exact: true }).click();
    await renter.getByRole('button', { name: 'As soon as possible' }).click();
    await expect(renter.getByRole('heading', { name: 'You’ve asked to view' })).toBeVisible();
    renters.push({ page: renter, email, link });
  }
  await page.goto('/my-homes');
  await page.getByRole('link', { name: 'Set a viewing' }).click();
  await page.getByRole('button', { name: `Invite ${people(names.length)}` }).click();
  await expect(page).toHaveURL(/\/my-homes$/);
  for (const renter of renters) {
    await renter.page.goto(renter.link);
    await renter.page.getByRole('radio').first().check();
    await renter.page.getByRole('button', { name: /^Book / }).click();
    await expect(renter.page.getByRole('link', { name: 'Add to my calendar' })).toBeVisible();
  }
  await page.reload();
  await page.getByRole('button', { name: `More for ${HOME}` }).click();
  await page.getByRole('menuitem', { name: 'Testing: the viewing’s over' }).click();
  const came = page.getByRole('article', { name: /^Who came on / });
  await came.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('article', { name: `${people(names.length)} came` })).toBeVisible();
  return renters;
}

export async function justMe(renter: Renter) {
  await renter.page.goto(renter.link);
  await renter.page.getByRole('button', { name: 'It’s just me' }).click();
  await renter.page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(renter.page.getByRole('heading', { name: 'You’ve applied' })).toBeVisible();
}
