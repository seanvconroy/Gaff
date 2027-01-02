import { type Page, expect, test } from '@playwright/test';
import { daftEnquiryAsSent } from '../fixtures/emails';
import {
  expectAccessible,
  expectNoSidewaysScroll,
  expectOnePrimary,
  gaffAddress,
  latestEmail,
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

const PHONE = { width: 390, height: 844 };

/** The same enquiry about another home, or from someone else. */
const enquiry = (over: { home?: string; message?: string; name?: string; email?: string } = {}) => {
  const change = (text: string) =>
    text
      .replaceAll('Apartment 9', over.home ?? 'Apartment 9')
      .replace('7654321', over.home ? `76543${over.home.replace(/\D/g, '')}` : '7654321')
      .replace('Hi, is this still available? We could move in January.', over.message ?? '$&')
      .replace('First name: Priya', `First name: ${over.name ?? 'Priya'}`)
      .replaceAll('priya.nair@example.ie', over.email ?? 'priya.nair@example.ie')
      .replaceAll('0871234567', over.name ? '0861112222' : '0871234567');
  return {
    ...daftEnquiryAsSent,
    subject: change(daftEnquiryAsSent.subject),
    text: change(daftEnquiryAsSent.text),
  };
};

/** Their homes, once what was sent has been read by its job. */
async function until(page: Page, title: string | RegExp) {
  const card = page.getByRole('article', { name: title });
  await expect(async () => {
    await page.goto('/my-homes');
    await expect(card).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  return card;
}

test('From a first enquiry to an answer everyone gets, on both sides', async ({
  page,
  browser,
}) => {
  await signUpOperator(page, 'Larkfield Lettings');
  const to = await gaffAddress(page);

  // Nobody sees the new side until Gaff's team switches it on.
  await page.goto('/my-homes');
  await expect(page).toHaveURL(/\/today$/);
  await switchOnNewLetting(signedInEmail.get(page)!);
  await page.goto('/');
  await expect(page).toHaveURL(/\/my-homes$/);
  await expect(
    page.getByRole('heading', { name: 'Every enquiry, answered in minutes' }),
  ).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expectAccessible(page);

  await sendTestEmail(page, {
    to,
    ...enquiry({ message: 'Hi, is this still available? Is there parking?' }),
  });
  const card = await until(page, 'Priya just asked about this home');
  await expect(card.getByText('Apartment 9, Linden Court')).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'new-1-first-enquiry');
  expect(await subjectsSentTo('priya.nair@example.ie')).toEqual([]);

  // Before saying yes, they see exactly what would go.
  await page.setViewportSize(PHONE);
  await expectAccessible(page);
  await screenshot(page, 'new-1-first-enquiry-phone');
  await card.getByRole('button', { name: 'See what Priya gets' }).click();
  const sheet = page.getByRole('dialog', { name: 'What Priya gets' });
  await expect(sheet.getByText('I’m Gaff, an AI assistant answering for')).toBeVisible();
  const box = await sheet.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(PHONE.width);
  await expectAccessible(page);
  await screenshot(page, 'new-2-what-she-gets-phone');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 360, height: 740 });
  await expectNoSidewaysScroll(page);
  await page.setViewportSize(PHONE);
  await card.getByRole('button', { name: 'Switch on' }).click();

  // What Gaff can't answer is asked once.
  const question = page.getByRole('article', { name: 'Is there parking?' });
  await expect(question.getByText(/Priya asked\. Answer once/)).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'new-3-question-phone');

  // The renter's side: the email, then one page with one button.
  const letter = await latestEmail('priya.nair@example.ie', 'Yes, it’s still available');
  expect(letter.text).toContain('I’ve asked');
  const link = /Ask to view: (\S+)/.exec(letter.text)![1]!;
  const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2 });
  const renter = await context.newPage();
  // Opened by its bare address: the email's button goes straight to what's still to ask.
  await renter.goto(link.split('?')[0]!);
  await expect(renter.getByRole('heading', { name: 'Apartment 9, Linden Court' })).toBeVisible();
  await expectAccessible(renter);
  await screenshot(renter, 'new-4-renter-page-phone');
  await renter.getByRole('button', { name: 'Ask a question' }).click();
  const ask = renter.getByRole('dialog', { name: 'Ask about the home' });
  await expect(ask.getByText('You’re asking Gaff, an AI assistant.')).toBeVisible();
  await ask.getByRole('button', { name: 'Is there a lift?' }).click();
  await expect(ask.getByText(/^I’ll ask \S+, and email you the answer\.$/)).toBeVisible();
  await ask.getByRole('textbox', { name: 'Your question' }).fill('How much is the rent?');
  await ask.getByRole('button', { name: 'Send' }).click();
  await expect(ask.getByText('It’s €2,400 a month.')).toBeVisible();
  await expectAccessible(renter);
  await screenshot(renter, 'new-5-renter-asks-phone');
  await renter.keyboard.press('Escape');
  await renter.getByRole('button', { name: 'Ask to view' }).click();
  await renter.getByRole('button', { name: 'A year', exact: true }).click();
  await renter.getByRole('button', { name: 'As soon as possible' }).click();
  await expect(renter.getByRole('heading', { name: 'You’ve asked to view' })).toBeVisible();
  await expectAccessible(renter);

  // One tap, then one reply in their own words, and nothing is left to do.
  await question.getByRole('button', { name: 'Yes' }).click();
  const lift = page.getByRole('article', { name: 'Is there a lift?' });
  await lift.getByRole('button', { name: 'Write a reply' }).click();
  await lift.getByRole('button', { name: 'Send' }).click();
  await expect(lift.getByText('Write your reply')).toBeVisible();
  await lift.getByRole('textbox', { name: 'Your reply' }).fill('Yes, to every floor.');
  await expectAccessible(page);
  await screenshot(page, 'new-6-write-a-reply-phone');
  await lift.getByRole('button', { name: 'Send' }).click();
  const done = page.getByRole('article', { name: '1 person would like to see it' });
  await expect(done).toBeVisible();
  await latestEmail('priya.nair@example.ie', 'About Apartment 9');
  await renter.goto(link);
  await expect(renter.getByText('Yes, to every floor.')).toBeVisible();
  await expect(renter.getByText('Yes, there is.')).toBeVisible();
  await expectAccessible(renter);
  await screenshot(renter, 'new-7-renter-waits-phone');
  await renter.setViewportSize({ width: 1280, height: 800 });
  await expectAccessible(renter);
  await screenshot(renter, 'new-7-renter-waits');
  await context.close();

  // The next person who asks is told at once, and nobody is bothered.
  await sendTestEmail(page, {
    to,
    ...enquiry({ message: 'Is there any parking?', name: 'Tom', email: 'tom@example.ie' }),
  });
  await expect(async () => {
    const told = await latestEmail('tom@example.ie', 'Yes, it’s still available');
    expect(told.text).toContain('Is there any parking?\nYes, there is.');
  }).toPass({ timeout: 20_000 });
  await page.goto('/my-homes');
  await expect(done).toBeVisible();

  // A photo is offered, and nothing waits for it.
  await done.getByRole('link', { name: 'Add a photo' }).click();
  await expect(page.getByRole('heading', { name: 'Apartment 9, Linden Court' })).toBeVisible();
  await page.getByLabel(/BER rating/).selectOption('B2');
  await expectAccessible(page);
  await screenshot(page, 'new-8-add-a-photo-phone');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page).toHaveURL(/\/my-homes$/);

  // The home isn't on any of the old screens, or in search.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/lettings');
  await expect(page.getByText('Linden Court')).toHaveCount(0);
  await openAccountMenu(page);
  await page.keyboard.press('Escape');
  await page.goto('/to-rent/dublin');
  await expect(page.getByText('Linden Court')).toHaveCount(0);

  // The wordmark comes back to their homes.
  await page.goto('/lettings');
  await page.getByRole('link', { name: 'Gaff', exact: true }).first().click();
  await expect(page).toHaveURL(/\/my-homes$/);
});

test('After three homes, Gaff offers to answer for every new one; “Which home?” is asked once', async ({
  page,
}) => {
  await signUpOperator(page, 'Larkfield Lettings');
  const to = await gaffAddress(page);
  await switchOnNewLetting(signedInEmail.get(page)!);
  await page.setViewportSize(PHONE);
  for (const home of ['Apartment 21', 'Apartment 22', 'Apartment 23']) {
    await sendTestEmail(page, { to, ...enquiry({ home }) });
    const card = await until(page, 'Priya just asked about this home');
    await expectOnePrimary(page);
    await card.getByRole('button', { name: 'Switch on' }).click();
    await expect(card).toBeHidden();
  }
  const offer = page.getByRole('article', { name: 'Answer for every new home?' });
  await expect(offer).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'new-9-every-home-phone');
  await offer.getByRole('button', { name: 'Yes, every new home' }).click();
  await expect(offer).toBeHidden();
  await sendTestEmail(page, {
    to,
    ...enquiry({ home: 'Apartment 24', name: 'Tom', email: 'tom@example.ie' }),
  });
  await until(page, /^Tom (was|has been) answered/);
  await screenshot(page, 'new-10-answered-phone');

  // An address with no apartment number might be any of them: nothing is sent until they say.
  const ana = enquiry({ home: 'Apartment 25', name: 'Ana', email: 'ana.costa@example.ie' });
  const noNumber = (text: string) => text.replaceAll(/apartment[ -]25(?:, |-)/gi, '');
  await sendTestEmail(page, {
    to,
    ...ana,
    subject: noNumber(ana.subject),
    text: noNumber(ana.text),
  });
  const which = await until(page, 'Which home is Ana asking about?');
  await expectAccessible(page);
  await screenshot(page, 'new-11-which-home-phone');
  expect(await subjectsSentTo('ana.costa@example.ie')).toEqual([]);
  await which.getByRole('button', { name: 'Apartment 22, Linden Court' }).click();
  await expect(which).toBeHidden();
  await expect(async () => {
    expect(await subjectsSentTo('ana.costa@example.ie')).toHaveLength(1);
  }).toPass({ timeout: 20_000 });
});
