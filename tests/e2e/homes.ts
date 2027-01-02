import { type Browser, expect, type Page } from '@playwright/test';
import { payslipPdf, savedWith } from '../fixtures/documents';
import { daftEnquiryAsSent } from '../fixtures/emails';
import { enterLinkCode } from './renter';
import {
  expectAccessible,
  expectNoSidewaysScroll,
  gaffAddress,
  latestEmail,
  screenshot,
  sendTestEmail,
  signedInEmail,
  signUpOperator,
  switchOnNewLetting,
} from './support';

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

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
export const slip = (name: string, ago: number, producer?: string) => {
  const made = payslipPdf({
    name,
    date: daysAgo(ago),
    netCents: 341_000,
    frequency: 'Monthly',
  });
  return {
    name: `payslip-${ago}.pdf`,
    mimeType: 'application/pdf',
    buffer: producer ? savedWith(made, producer) : made,
  };
};

const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

/** What a landlord is asked, by email, and answers with a tap each. */
export async function answers(browser: Browser, email: string, picture?: string) {
  const asked = await latestEmail(email, 'A reference for');
  const referee = await onAPhone(browser, linkIn(asked.text, 'Answer them'));
  const pick = (question: string, answer: string) =>
    referee.getByRole('group', { name: question }).getByRole('radio', { name: answer }).check();
  await pick('Did ', 'Yes');
  await pick('For how long?', '1 to 3 years');
  await pick('Was the rent paid on time?', 'Always');
  await pick('Were there any problems?', 'No');
  await pick('How did it end?', 'They gave notice');
  if (picture) {
    await expectAccessible(referee);
    await expectNoSidewaysScroll(referee);
    await screenshot(referee, picture);
  }
  await referee.getByRole('button', { name: 'Send my reference' }).click();
  await expect(title(referee, 'Thank you')).toBeVisible();
  await expectAccessible(referee);
}

/** An agency on the new letting side, on a phone. Returns its Gaff address. */
export async function signsUp(page: Page, name: string): Promise<string> {
  await signUpOperator(page, name);
  const to = await gaffAddress(page);
  await switchOnNewLetting(signedInEmail.get(page)!);
  await page.setViewportSize(PHONE);
  return to;
}

/** Somebody who was chosen does all three of their checks, and their landlord answers. */
export async function doesTheirChecks(
  browser: Browser,
  { email, name }: { email: string; name: string },
): Promise<Page> {
  const offer = await latestEmail(email, 'You’ve been chosen for');
  const phone = await onAPhone(browser, linkIn(offer.text, 'Start'));
  await enterLinkCode(phone, email, 'Start');
  await phone.getByRole('button', { name: 'Scan it' }).click();
  await phone.getByLabel('Name on the ID').fill(name);
  await phone.getByRole('button', { name: 'The ID and selfie match' }).click();
  await expect(phone.getByRole('button', { name: 'Add them' })).toBeVisible();
  await phone
    .locator('input[type=file]')
    .setInputFiles([slip(name, 75), slip(name, 45), slip(name, 15)]);
  await expect(phone.getByRole('button', { name: 'Remove payslip' })).toHaveCount(3);
  await phone.getByRole('button', { name: 'Send', exact: true }).click();
  const landlord = `landlord.${email}`;
  await phone.getByLabel('Their name').fill('Orla Brennan');
  await phone.getByLabel('Their email').fill(landlord);
  await phone.getByRole('button', { name: 'Ask them' }).click();
  await answers(browser, landlord);
  return phone;
}
