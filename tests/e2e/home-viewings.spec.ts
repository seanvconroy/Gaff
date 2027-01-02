import { type Browser, type Page, expect, test } from '@playwright/test';
import { daftEnquiryAsSent } from '../fixtures/emails';
import { pdfWith } from '../fixtures/documents';
import {
  expectAccessible,
  expectNoSidewaysScroll,
  expectOnePrimary,
  gaffAddress,
  latestEmail,
  screenshot,
  sendTestEmail,
  signedInEmail,
  signUpOperator,
  subjectsSentTo,
  switchOnNewLetting,
} from './support';

// Its pictures are looked at by people.
test.use({ deviceScaleFactor: 2, actionTimeout: 10_000 });

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };
const HOME = 'Apartment 9, Linden Court';

/** A made-up number of their own: two people with one number would be one person. */
const phoneOf = (name: string) =>
  `087${[...name]
    .reduce((n, letter) => (n * 31 + letter.charCodeAt(0)) % 10_000_000, 7)
    .toString()
    .padStart(7, '0')}`;

const enquiryFrom = (name: string, email: string) => ({
  ...daftEnquiryAsSent,
  text: daftEnquiryAsSent.text
    .replace('First name: Priya', `First name: ${name}`)
    .replaceAll('priya.nair@example.ie', email)
    .replaceAll('0871234567', phoneOf(name)),
});

const linkIn = (text: string, label: string) => new RegExp(`${label}: (\\S+)`).exec(text)![1]!;

/** Somebody enquires on Daft, and opens the page in the email they get back. */
async function renterFrom(
  browser: Browser,
  page: Page,
  to: string,
  name: string,
): Promise<{ page: Page; email: string; link: string }> {
  const email = `${name.toLowerCase()}.${Date.now()}@example.ie`;
  await sendTestEmail(page, { to, ...enquiryFrom(name, email) });
  const { text } = await latestEmail(email, 'Yes, it’s still available');
  const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2 });
  const renter = await context.newPage();
  const link = linkIn(text, 'Ask to view');
  await renter.goto(link);
  return { page: renter, email, link };
}

/** Each answer in one tap. */
async function asksToView(renter: Page, stay = 'A year') {
  await renter.getByRole('button', { name: 'Ask to view' }).click();
  await renter.getByRole('button', { name: stay, exact: true }).click();
  await renter.getByRole('button', { name: 'As soon as possible' }).click();
  await expect(renter.getByRole('heading', { name: 'You’ve asked to view' })).toBeVisible();
}

test('From asking to view to who came, on both sides', async ({ page, browser }) => {
  test.setTimeout(180_000);
  await signUpOperator(page, 'Larkfield Lettings');
  const to = await gaffAddress(page);
  await switchOnNewLetting(signedInEmail.get(page)!);
  await page.setViewportSize(PHONE);
  await sendTestEmail(page, { to, ...enquiryFrom('Ana', `ana.${Date.now()}@example.ie`) });
  const fresh = page.getByRole('article', { name: 'Ana just asked about this home' });
  await expect(async () => {
    await page.goto('/my-homes');
    await expect(fresh).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await fresh.getByRole('button', { name: 'Switch on' }).click();
  await expect(fresh).toBeHidden();

  // The BER certificate is added once, and the next person's first email links to it.
  await page.getByRole('link', { name: 'Add a photo' }).click();
  await page
    .locator('input[type="file"][aria-label="BER certificate"]')
    .setInputFiles({ name: 'ber.pdf', mimeType: 'application/pdf', buffer: pdfWith(['BER A3']) });
  await expect(page.getByRole('link', { name: 'BER certificate' })).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'view-01-ber-certificate-phone');
  await page.getByRole('button', { name: 'Done' }).click();

  // The renter: one tap for each thing their enquiry left out.
  const priya = await renterFrom(browser, page, to, 'Priya');
  const paper = await priya.page.request.get(
    (await priya.page.getByRole('link', { name: 'BER certificate' }).getAttribute('href'))!,
  );
  expect(paper.headers()['content-type']).toBe('application/pdf');
  await expectAccessible(priya.page);
  await priya.page.getByRole('button', { name: 'Ask to view' }).click();
  await expect(
    priya.page.getByRole('heading', { name: 'How long would you like to stay?' }),
  ).toBeVisible();
  await expect(priya.page.getByText('2 people · no pets')).toBeVisible();
  await expectAccessible(priya.page);
  await screenshot(priya.page, 'view-02-how-long-phone');
  await priya.page.getByRole('button', { name: 'Two years' }).click();
  await expect(
    priya.page.getByRole('heading', { name: 'When would you like to move in?' }),
  ).toBeVisible();
  await expectAccessible(priya.page);
  await screenshot(priya.page, 'view-03-move-in-phone');
  await priya.page.getByRole('button', { name: 'As soon as possible' }).click();
  await expect(priya.page.getByRole('heading', { name: 'You’ve asked to view' })).toBeVisible();
  await expect(
    priya.page.getByRole('heading', { name: 'Skip the questions next time?' }),
  ).toBeVisible();
  await expectAccessible(priya.page);
  await screenshot(priya.page, 'view-04-asked-phone');
  await priya.page.getByRole('link', { name: 'Not now' }).click();
  await expect(
    priya.page.getByRole('heading', { name: 'Skip the questions next time?' }),
  ).toBeHidden();
  // What they said can be changed.
  await priya.page.getByRole('button', { name: 'Change' }).click();
  const move = priya.page.getByRole('dialog', { name: 'Your move' });
  await move.getByRole('radio', { name: '3 people', exact: true }).check();
  await expectAccessible(priya.page);
  await screenshot(priya.page, 'view-05-change-phone');
  await move.getByRole('button', { name: 'Save' }).click();
  await expect(move).toBeHidden();
  await expect(priya.page.getByText('3 people · as soon as possible · two years')).toBeVisible();

  const tom = await renterFrom(browser, page, to, 'Tom');
  await asksToView(tom.page);
  const zed = await renterFrom(browser, page, to, 'Zed');
  await asksToView(zed.page, 'Less than a year');

  // The agent: a day, a time, and who.
  await page.goto('/my-homes');
  const asked = page.getByRole('article', { name: '3 people would like to see it' });
  await expectOnePrimary(page);
  await expectAccessible(page);
  await screenshot(page, 'view-06-would-like-to-see-phone');
  await asked.getByRole('link', { name: 'Set a viewing' }).click();
  await expect(page.getByRole('heading', { name: 'When suits you?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Invite 3 people' })).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'view-07-when-suits-phone');
  await page.setViewportSize({ width: 360, height: 740 });
  await expectNoSidewaysScroll(page);
  await page.setViewportSize(DESKTOP);
  await expectAccessible(page);
  await screenshot(page, 'view-07-when-suits');
  await page.setViewportSize(PHONE);
  await page.getByRole('button', { name: 'See who' }).click();
  const who = page.getByRole('dialog', { name: 'Who’s invited' });
  await expect(who.getByText('3 people · as soon as possible · two years')).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'view-08-see-who-phone');
  await who.getByRole('checkbox', { name: /Zed/ }).uncheck();
  await who.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Invite 2 people' }).click();
  await expect(page).toHaveURL(/\/my-homes$/);
  await expect(page.getByText('2 picking a time.')).toBeVisible();

  // Zed hears straight away. Priya picks a time in two taps.
  await latestEmail(zed.email, 'About viewing Apartment 9');
  await zed.page.reload();
  await expect(
    zed.page.getByRole('heading', { name: 'We can’t offer you a viewing' }),
  ).toBeVisible();
  await expectAccessible(zed.page);
  await latestEmail(priya.email, 'Come and see');
  await priya.page.reload();
  await expect(priya.page.getByRole('heading', { name: 'Come and see it' })).toBeVisible();
  await expectOnePrimary(priya.page);
  await expectAccessible(priya.page);
  await screenshot(priya.page, 'view-09-pick-a-time-phone');
  await priya.page.getByRole('radio', { name: '10:20am', exact: true }).check();
  await priya.page.getByRole('button', { name: 'Book 10:20am' }).click();
  await expect(priya.page.getByRole('heading', { name: /, 10:20am$/ })).toBeVisible();
  await expectAccessible(priya.page);
  await screenshot(priya.page, 'view-10-booked-phone');
  const calendar = await priya.page.request.get(`${new URL(priya.link).pathname}/viewing.ics`);
  expect(await calendar.text()).toContain('Linden Court');
  await priya.page.getByRole('link', { name: 'Change or cancel' }).click();
  await priya.page.getByRole('radio', { name: '11am', exact: true }).check();
  await expectAccessible(priya.page);
  await screenshot(priya.page, 'view-11-change-phone');
  await priya.page.getByRole('button', { name: 'Move to 11am' }).click();
  await expect(priya.page.getByRole('heading', { name: /, 11am$/ })).toBeVisible();

  // Tom can't, and then he can.
  await tom.page.reload();
  await tom.page.getByRole('button', { name: /^I can’t make / }).click();
  await expect(tom.page.getByRole('heading', { name: 'No problem' })).toBeVisible();
  await expectAccessible(tom.page);
  await screenshot(tom.page, 'view-12-no-problem-phone');
  await tom.page.getByRole('button', { name: 'I can make it after all' }).click();
  await tom.page.getByRole('radio', { name: '11am', exact: true }).check();
  await tom.page.getByRole('button', { name: 'Book 11am' }).click();
  await expect(tom.page.getByRole('heading', { name: /, 11am$/ })).toBeVisible();

  // The day on its card, and someone who asked since.
  await page.reload();
  await expect(page.getByText('Priya, Tom')).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'view-13-the-day-phone');
  await page.setViewportSize(DESKTOP);
  await screenshot(page, 'view-13-the-day');
  await page.setViewportSize(PHONE);
  const late = await renterFrom(browser, page, to, 'Lena');
  await asksToView(late.page);
  await page.goto('/my-homes');
  const more = page.getByRole('article', { name: '1 more person would like to see it' });
  await more.getByRole('link', { name: 'See who' }).click();
  await expect(page.getByRole('button', { name: 'Invite 1 person' })).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'view-14-one-more-phone');
  await page.getByRole('button', { name: 'Invite 1 person' }).click();
  await expect(page.getByText('2 booked, 1 picking a time.')).toBeVisible();

  // Moving it tells everyone, and they pick again.
  await page.getByRole('button', { name: `More for ${HOME}` }).click();
  await expectAccessible(page);
  await page.getByRole('menuitem', { name: 'Move or call off' }).click();
  await expect(page.getByText(/^2 people have booked/)).toBeVisible();
  await page.getByRole('radio', { name: 'Afternoon', exact: true }).check();
  await expectAccessible(page);
  await screenshot(page, 'view-15-move-it-phone');
  await page.getByRole('button', { name: 'Move it' }).click();
  await expect(page.getByText('3 picking a time.')).toBeVisible();
  await priya.page.goto(priya.link);
  await priya.page.getByRole('radio', { name: '1pm', exact: true }).check();
  await priya.page.getByRole('button', { name: 'Book 1pm' }).click();
  await expect(priya.page.getByRole('heading', { name: /, 1pm$/ })).toBeVisible();
  await tom.page.goto(tom.link);
  await tom.page.getByRole('radio', { name: '1pm', exact: true }).check();
  await tom.page.getByRole('button', { name: 'Book 1pm' }).click();
  await expect(tom.page.getByRole('heading', { name: /, 1pm$/ })).toBeVisible();

  // It's over: who came is ticked already.
  await page.reload();
  await page.getByRole('button', { name: `More for ${HOME}` }).click();
  await page.getByRole('menuitem', { name: 'Testing: the viewing’s over' }).click();
  const came = page.getByRole('article', { name: /^Who came on / });
  await expect(came).toBeVisible();
  await expectOnePrimary(page);
  await expectAccessible(page);
  await screenshot(page, 'view-16-who-came-phone');
  await priya.page.reload();
  await expect(priya.page.getByRole('heading', { name: 'Did you make it?' })).toBeVisible();
  await expectAccessible(priya.page);
  await screenshot(priya.page, 'view-17-did-you-make-it-phone');
  await came.getByRole('checkbox', { name: 'Tom' }).uncheck();
  await came.getByRole('button', { name: 'Done' }).click();
  await expect(came).toBeHidden();
  await priya.page.reload();
  await expect(
    priya.page.getByRole('heading', { name: 'Would you like to live here?' }),
  ).toBeVisible();
  await expectAccessible(priya.page);
  await tom.page.reload();
  await expect(tom.page.getByRole('heading', { name: 'Sorry we missed you' })).toBeVisible();
  await expectAccessible(tom.page);
  await tom.page.getByRole('button', { name: 'Ask for another time' }).click();
  await expect(tom.page.getByRole('heading', { name: 'You’re on the list' })).toBeVisible();

  // Nobody is written to twice about the same thing.
  const subjects = await subjectsSentTo(zed.email);
  expect(new Set(subjects).size).toBe(subjects.length);
});

test('A profile in one tap skips the questions for the next home', async ({ page, browser }) => {
  await signUpOperator(page, 'Larkfield Lettings');
  const to = await gaffAddress(page);
  await switchOnNewLetting(signedInEmail.get(page)!);
  const email = `priya.${Date.now()}@example.ie`;
  const about = (home: string, advert: string) => {
    const from = enquiryFrom('Priya', email);
    const change = (text: string) =>
      text.replaceAll('Apartment 9', home).replace('7654321', advert);
    return { ...from, subject: change(from.subject), text: change(from.text) };
  };
  const switchOn = async () => {
    await expect(async () => {
      await page.goto('/my-homes');
      await page.getByRole('button', { name: 'Switch on' }).click({ timeout: 1000 });
    }).toPass({ timeout: 20_000 });
  };
  await sendTestEmail(page, { to, ...about('Apartment 9', '7654321') });
  await switchOn();
  const first = await latestEmail(email, 'Yes, it’s still available: Apartment 9');
  const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2 });
  const renter = await context.newPage();
  await renter.goto(linkIn(first.text, 'Ask to view'));
  await asksToView(renter, 'Two years');

  // The stand-in for Google's own page, signed in with the address they enquired with.
  await renter.getByRole('button', { name: 'Continue with Google' }).click();
  await renter.getByLabel(/email/i).fill(email);
  await renter
    .getByRole('button', { name: /^Continue/ })
    .first()
    .click();
  await expect(renter.getByText('Kept for next time.')).toBeVisible({ timeout: 15_000 });
  await expectAccessible(renter);
  await screenshot(renter, 'view-18-kept-phone');

  await sendTestEmail(page, { to, ...about('Apartment 12', '7654399') });
  await switchOn();
  const second = await latestEmail(email, 'Yes, it’s still available: Apartment 12');
  await renter.goto(linkIn(second.text, 'Ask to view'));
  await expect(renter.getByText('From your profile')).toBeVisible();
  await expect(renter.getByText(/two years/)).toBeVisible();
  await expectAccessible(renter);
  await screenshot(renter, 'view-19-from-your-profile-phone');
  await renter.getByRole('button', { name: 'Ask to view' }).click();
  await expect(renter.getByRole('heading', { name: 'You’ve asked to view' })).toBeVisible();

  // Both homes are in their Enquiries.
  await renter.goto('/enquiries');
  await expect(renter.getByText('Apartment 9, Linden Court')).toBeVisible();
  await expect(renter.getByText('Apartment 12, Linden Court')).toBeVisible();
  await expect(renter.getByText('You’ve asked to view')).toHaveCount(2);
  await expectAccessible(renter);
  await screenshot(renter, 'view-20-enquiries-phone');
});
