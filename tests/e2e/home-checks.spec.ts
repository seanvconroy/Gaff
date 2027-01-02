import { type Browser, expect, type Page, test } from '@playwright/test';
import { payslipPdf, savedWith } from '../fixtures/documents';
import { justMe, linkIn, onAPhone, peopleWhoCame, PHONE, type Renter } from './homes';
import { enterLinkCode } from './renter';
import {
  expectAccessible,
  expectNoSidewaysScroll,
  expectOnePrimary,
  gaffAddress,
  latestEmail,
  screenshot,
  settled,
  signedInEmail,
  signUpLandlord,
  signUpOperator,
  switchOnNewLetting,
} from './support';

// Its pictures are looked at by people.
test.use({ deviceScaleFactor: 2, actionTimeout: 10_000 });

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const slip = (name: string, ago: number, producer?: string) => {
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
const files = (page: Page) => page.locator('input[type=file]');

/** "Start", and the code from their own inbox. */
const opens = (page: Page, email: string) => enterLinkCode(page, email, 'Start');

/** What a landlord is asked, by email, and answers with a tap each. */
async function answers(browser: Browser, email: string, picture?: string) {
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

async function signsUp(page: Page, name: string): Promise<string> {
  await signUpOperator(page, name);
  const to = await gaffAddress(page);
  await switchOnNewLetting(signedInEmail.get(page)!);
  await page.setViewportSize(PHONE);
  return to;
}

test('Two people do their checks on their own phones, and the agent sees what came back', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const to = await signsUp(page, 'Larkfield Lettings');
  const [ana] = (await peopleWhoCame(browser, page, to, ['Ana'])) as [Renter];
  const luisEmail = `luis.${Date.now()}@example.ie`;
  await ana.page.goto(ana.link);
  await ana.page.getByRole('button', { name: 'Add who’s moving in with you' }).click();
  await ana.page.getByLabel('Their name').fill('Luís Costa');
  await ana.page.getByLabel('Their email').fill(luisEmail);
  await ana.page.getByRole('button', { name: 'Add', exact: true }).click();
  await ana.page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(title(ana.page, 'You’ve applied')).toBeVisible();

  // The landlord told the agent who.
  await page.reload();
  await page.getByRole('link', { name: 'See them' }).click();
  await page.getByRole('link', { name: 'They’ve told me who' }).click();
  await page.getByRole('button', { name: /Ana and Luís/ }).click();
  await page.getByRole('button', { name: 'Offer it' }).click();
  await expect(page.getByRole('article', { name: 'It’s offered to Ana and Luís' })).toBeVisible();

  // Ana: what's ahead is there to see, and a code opens it.
  const offer = await latestEmail(ana.email, 'You’ve been chosen for');
  expect(offer.text).toContain('Three quick checks, then the lease.');
  const phone = ana.page;
  await phone.goto(linkIn(offer.text, 'Start'));
  await expect(title(phone, 'It’s yours, if you’d like it')).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Scan it' })).toHaveCount(0);
  await expectOnePrimary(phone);
  await expectAccessible(phone);
  await expectNoSidewaysScroll(phone);
  await screenshot(phone, 'checks-01-its-yours-phone');
  await opens(phone, ana.email);

  // Who she is.
  await expect(phone.getByRole('button', { name: 'Scan it' })).toBeVisible();
  await expectOnePrimary(phone);
  await expectAccessible(phone);
  await screenshot(phone, 'checks-02-who-you-are-phone');
  await phone.getByRole('button', { name: 'Scan it' }).click();
  await phone.getByLabel('Name on the ID').fill('Ana Pereira');
  await phone.getByRole('button', { name: 'The ID and selfie match' }).click();
  await expect(phone.getByText('Your ID says Ana Pereira.', { exact: false })).toBeVisible();
  await expectAccessible(phone);
  await screenshot(phone, 'checks-03-another-name-phone');
  await phone.getByRole('button', { name: 'Both names are mine' }).click();

  // That she can pay: three payslips at once, and one to look at.
  await expect(phone.getByRole('button', { name: 'Add them' })).toBeVisible();
  await expectOnePrimary(phone);
  await expectAccessible(phone);
  await screenshot(phone, 'checks-04-can-pay-phone');
  await phone.getByRole('button', { name: 'I don’t have payslips' }).click();
  const others = phone.getByRole('dialog', { name: 'What do you have?' });
  await expect(others.getByRole('button', { name: 'Luís is paying the rent' })).toBeVisible();
  await expectAccessible(phone);
  await screenshot(phone, 'checks-05-what-do-you-have-phone');
  await phone.keyboard.press('Escape');
  await files(phone).setInputFiles([
    slip('Ana Pereira', 75),
    slip('Ana Pereira', 45),
    slip('Ana Pereira', 15, 'Adobe Photoshop 25.0'),
  ]);
  await expect(phone.getByText('last saved in an editing app', { exact: false })).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Remove payslip' })).toHaveCount(3);
  await expectOnePrimary(phone);
  await expectAccessible(phone);
  await expectNoSidewaysScroll(phone);
  await screenshot(phone, 'checks-06-payslips-phone');
  await phone.getByRole('button', { name: 'It’s right' }).click();
  await expect(phone.getByText('You said it’s right')).toBeVisible();
  await phone.getByRole('button', { name: 'Send', exact: true }).click();

  // Her last landlord.
  await expect(phone.getByLabel('Their name')).toBeVisible();
  await expectOnePrimary(phone);
  await expectAccessible(phone);
  await screenshot(phone, 'checks-07-last-landlord-phone');
  const orla = `orla.${Date.now()}@example.com`;
  await phone.getByLabel('Their name').fill('Orla Brennan');
  await phone.getByLabel('Their email').fill(orla);
  await phone.getByRole('button', { name: 'Ask them' }).click();
  await expect(title(phone, 'That’s everything from you')).toBeVisible();
  await expect(phone.getByText('Luís has a few things left.')).toBeVisible();
  await expect(phone.getByText('We’ve asked Orla Brennan')).toBeVisible();
  await expectAccessible(phone);
  await expectNoSidewaysScroll(phone);
  await screenshot(phone, 'checks-08-everything-from-you-phone');
  await answers(browser, orla, 'checks-09-a-reference-phone');

  // Luís, on his own phone: nothing of Ana's is on it. He'd rather show his ID.
  const his = await latestEmail(luisEmail, 'You’ve been chosen for');
  const luis = await onAPhone(browser, linkIn(his.text, 'Start'));
  await opens(luis, luisEmail);
  await luis.getByRole('button', { name: /^Show it to .* instead$/ }).click();
  await expect(luis.getByRole('button', { name: 'Add them' })).toBeVisible();
  await expect(luis.getByText('Ana Pereira')).toHaveCount(0);
  await luis.getByRole('button', { name: 'I don’t have payslips' }).click();
  await luis.getByRole('button', { name: 'Ana is paying the rent' }).click();
  await luis.getByRole('button', { name: 'Someone else who knows you' }).click();
  await luis.getByRole('button', { name: 'My college' }).click();
  await expect(luis.getByText('Your college')).toBeVisible();
  await luis.getByLabel('Their name').fill('Noel Carty');
  await luis.getByLabel('Their email').fill('noel.carty@college.example');
  await luis.getByRole('button', { name: 'Ask them' }).click();
  await expect(title(luis, 'That’s everything from you')).toBeVisible();
  await expectAccessible(luis);

  // The agent: one ID to look at, then what came back.
  await page.goto('/my-homes');
  const check = page.getByRole('article', { name: 'Check Luís’s ID' });
  await expectAccessible(page);
  await screenshot(page, 'checks-10-check-his-id-phone');
  await check.getByRole('link', { name: 'Check it' }).click();
  await page.getByRole('button', { name: /^ID/ }).click();
  const id = page.getByRole('dialog', { name: 'ID' });
  await expect(id.getByText('It says Ana Pereira.', { exact: false })).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'checks-11-his-id-phone');
  await id.getByRole('button', { name: 'It’s them, on a video call' }).click();
  await expect(page.getByRole('button', { name: /^ID checked/ })).toBeVisible();
  await page.getByRole('button', { name: /^References/ }).click();
  await expect(page.getByText('Your landlord has to agree in writing')).toBeVisible();
  await page.getByRole('button', { name: 'They’ve agreed, go on without it' }).click();
  await expect(title(page, 'Ana and Luís are ready')).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await screenshot(page, 'checks-12-both-ready-phone');
  await page.getByRole('button', { name: /^Can pay the rent/ }).click();
  const pay = page.getByRole('dialog', { name: 'Can pay the rent' });
  await expect(pay.getByText('€3,410 a month after tax')).toBeVisible();
  await expect(pay.getByText('Ana says it’s right.')).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'checks-13-can-pay-phone');
  const opened = await page.request.get(
    (await pay.getByRole('link', { name: 'Payslip' }).first().getAttribute('href'))!,
  );
  expect(opened.headers()['content-type']).toBe('application/pdf');
  expect(opened.headers()['cache-control']).toContain('no-store');
  await page.goto('/my-homes');
  await expect(page.getByRole('article', { name: 'Ana and Luís are ready' })).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'checks-14-ready-card-phone');
  await phone.reload();
  await expect(title(phone, 'That’s everything')).toBeVisible();
  await expect(phone.getByText('Your lease is next.')).toBeVisible();
  await expectAccessible(phone);
  await screenshot(phone, 'checks-15-everything-phone');
});

test('An owner and one renter: few taps each, and the owner shows who they are too', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const email = await signUpLandlord(page, 'Niall Byrne', { verified: false });
  const to = await gaffAddress(page);
  await switchOnNewLetting(email);
  await page.setViewportSize(PHONE);
  const [grace] = (await peopleWhoCame(browser, page, to, ['Grace'])) as [Renter];
  await justMe(grace);
  await page.reload();
  await page.getByRole('link', { name: 'Choose' }).click();
  await page.getByRole('button', { name: /Grace/ }).click();
  await page.getByRole('button', { name: 'Offer it' }).click();

  const asked = page.getByRole('article', { name: 'Show who you are' });
  await expectAccessible(page);
  await screenshot(page, 'checks-16-owner-id-phone');
  await asked.getByRole('link', { name: 'Show who you are' }).click();
  await settled(page);
  await expectOnePrimary(page);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Scan it' }).click();
  await page.getByRole('button', { name: 'The ID and selfie match' }).click();
  await expect(title(page, 'It’s offered to Grace')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Scan it' })).toHaveCount(0);
  await expectAccessible(page);

  // Grace's selfie doesn't work out the first time, and her landlord never answers.
  const phone = grace.page;
  await phone.goto(grace.link);
  await opens(phone, grace.email);
  await phone.getByRole('button', { name: 'Scan it' }).click();
  await phone.getByRole('button', { name: 'The selfie doesn’t match' }).click();
  await expect(phone.getByText('The selfie didn’t match your ID.', { exact: false })).toBeVisible();
  await expectAccessible(phone);
  await phone.getByRole('button', { name: 'Scan it' }).click();
  await phone.getByRole('button', { name: 'The ID and selfie match' }).click();
  // The name she enquired with is on the ID by default.
  await files(phone).setInputFiles([75, 45, 15].map((ago) => slip('Grace Nair', ago)));
  await phone.getByRole('button', { name: 'Send', exact: true }).click();
  const old = `peter.${Date.now()}@example.com`;
  await phone.getByLabel('Their name').fill('Peter Lane');
  await phone.getByLabel('Their email').fill(old);
  await phone.getByRole('button', { name: 'Ask them' }).click();
  await expect(phone.getByText('We’ve asked Peter Lane')).toBeVisible();
  const { text } = await latestEmail(old, 'A reference for');
  const peter = await onAPhone(browser, linkIn(text, 'Answer them'));
  await peter.getByRole('button', { name: 'I can’t give this reference' }).click();
  await expect(title(peter, 'Thanks for telling us')).toBeVisible();
  const told = await latestEmail(grace.email, 'Your reference for');
  await phone.goto(linkIn(told.text, 'Ask someone else'));
  await opens(phone, grace.email);
  await expect(phone.getByText('Peter Lane can’t give one.', { exact: false })).toBeVisible();
  await expectAccessible(phone);
  await screenshot(phone, 'checks-17-ask-someone-else-phone');
  const work = `hr.${Date.now()}@work.example`;
  await phone.getByLabel('Their name').fill('Ruth Doyle');
  await phone.getByLabel('Their email').fill(work);
  await phone.getByRole('button', { name: 'Ask them' }).click();
  await expect(title(phone, 'That’s everything from you')).toBeVisible();
});
