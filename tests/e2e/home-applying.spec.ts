import { type Browser, type Page, expect, test } from '@playwright/test';
import { daftEnquiryAsSent } from '../fixtures/emails';
import {
  expectAccessible,
  expectNoSidewaysScroll,
  expectOnePrimary,
  gaffAddress,
  latestEmail,
  screenshot,
  sendTestEmail,
  signedInEmail,
  signUpLandlord,
  signUpOperator,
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

const linkIn = (text: string, label: string) => new RegExp(`${label}: (\\S+)`).exec(text)![1]!;

interface Renter {
  page: Page;
  email: string;
  link: string;
}

async function onAPhone(browser: Browser, link: string): Promise<Page> {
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
async function peopleWhoCame(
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
  await page.getByRole('button', { name: `Invite ${names.length} people` }).click();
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
  await expect(page.getByRole('article', { name: `${names.length} people came` })).toBeVisible();
  return renters;
}

async function justMe(renter: Renter) {
  await renter.page.goto(renter.link);
  await renter.page.getByRole('button', { name: 'It’s just me' }).click();
  await renter.page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(renter.page.getByRole('heading', { name: 'You’ve applied' })).toBeVisible();
}

test('A landlord chooses from a link, and again after the first drops out', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  await signUpOperator(page, 'Larkfield Lettings');
  const to = await gaffAddress(page);
  await switchOnNewLetting(signedInEmail.get(page)!);
  await page.setViewportSize(PHONE);
  const [ana, tom, zed] = (await peopleWhoCame(browser, page, to, ['Ana', 'Tom', 'Zed'])) as [
    Renter,
    Renter,
    Renter,
  ];
  await expect(page.getByText('They’ve all been asked if they’d like to apply.')).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'apply-01-three-came-phone');

  // Ana, with Luís: who's moving in, a few words, and that's it.
  const invited = await latestEmail(ana.email, 'Would you like to live at');
  await ana.page.goto(linkIn(invited.text, 'Apply'));
  await expect(
    ana.page.getByRole('heading', { name: 'Would you like to live here?' }),
  ).toBeVisible();
  await expectOnePrimary(ana.page);
  await expectAccessible(ana.page);
  await screenshot(ana.page, 'apply-02-would-you-like-to-phone');
  await ana.page.getByRole('button', { name: 'Add who’s moving in with you' }).click();
  const adding = ana.page.getByRole('dialog', { name: 'Who’s moving in with you?' });
  await adding.getByLabel('Their name').fill('Luís Costa');
  await adding.getByLabel('Their email').fill(ana.email);
  await adding.getByRole('button', { name: 'Add' }).click();
  await expect(adding.getByText('That’s your own email.')).toBeVisible();
  const luisEmail = `luis.${Date.now()}@example.ie`;
  await adding.getByLabel('Their email').fill(luisEmail);
  await expectAccessible(ana.page);
  await screenshot(ana.page, 'apply-03-who-else-phone');
  await adding.getByRole('button', { name: 'Add' }).click();
  await expect(adding).toBeHidden();
  await ana.page.getByLabel('A few words, if you like').fill('We’d love to stay for years.');
  await expectOnePrimary(ana.page);
  await expectAccessible(ana.page);
  await screenshot(ana.page, 'apply-04-a-few-words-phone');
  await ana.page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(ana.page.getByRole('heading', { name: 'You’ve applied' })).toBeVisible();
  await expectAccessible(ana.page);
  await screenshot(ana.page, 'apply-05-applied-phone');
  await latestEmail(ana.email, 'You’ve applied for');

  // Luís has a page of his own.
  const added = await latestEmail(luisEmail, 'Ana has applied for');
  const luis = await onAPhone(browser, linkIn(added.text, 'Open your page'));
  await expect(luis.getByRole('heading', { name: 'You’ve applied' })).toBeVisible();
  await expect(luis.getByText('Ana', { exact: true })).toBeVisible();
  await expectAccessible(luis);
  await justMe(tom);

  // The agent sends them on: who the landlord is, once.
  await page.reload();
  const applications = page.getByRole('article', { name: '2 applications' });
  await expectOnePrimary(page);
  await expectAccessible(page);
  await screenshot(page, 'apply-06-two-applications-phone');
  await applications.getByRole('link', { name: 'See them' }).click();
  await expect(page.getByText('“We’d love to stay for years.”')).toBeVisible();
  await expectOnePrimary(page);
  await expectAccessible(page);
  await screenshot(page, 'apply-07-the-list-phone');
  await page.setViewportSize({ width: 360, height: 740 });
  await expectNoSidewaysScroll(page);
  await page.setViewportSize(DESKTOP);
  await expectAccessible(page);
  await screenshot(page, 'apply-07-the-list');
  await page.setViewportSize(PHONE);
  await page.getByRole('button', { name: 'Send to the landlord' }).click();
  const owns = page.getByRole('dialog', { name: 'Who owns the home?' });
  await owns.getByLabel('Their name').fill('Declan Byrne');
  await owns.getByRole('button', { name: 'Send to the landlord' }).click();
  await expect(owns.getByText('Enter their email address.')).toBeVisible();
  const declanEmail = `declan.${Date.now()}@example.ie`;
  await owns.getByLabel('Their email').fill(declanEmail);
  await expectAccessible(page);
  await screenshot(page, 'apply-08-who-owns-it-phone');
  await owns.getByRole('button', { name: 'Send to the landlord' }).click();
  await expect(page.getByRole('article', { name: 'Declan is choosing' })).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'apply-09-declan-is-choosing-phone');

  // Declan, on his phone, with no account: the link, a household, and "Offer it".
  const asked = await latestEmail(declanEmail, '2 applications for');
  const declan = await onAPhone(browser, linkIn(asked.text, 'See them'));
  await expect(declan.getByRole('heading', { name: 'Who would you like, Declan?' })).toBeVisible();
  await expectAccessible(declan);
  await expectNoSidewaysScroll(declan);
  await screenshot(declan, 'apply-10-who-would-you-like-phone');
  await declan.getByRole('button', { name: /Ana and Luís/ }).click();
  const offer = declan.getByRole('dialog', { name: 'Offer it to Ana and Luís?' });
  await expectAccessible(declan);
  await screenshot(declan, 'apply-11-offer-it-phone');
  await offer.getByRole('button', { name: 'Offer it' }).click();
  await expect(declan.getByRole('heading', { name: 'Thanks, Declan' })).toBeVisible();
  await expectAccessible(declan);
  await screenshot(declan, 'apply-12-thanks-declan-phone');

  // Everyone hears: both of them, whoever else applied, and whoever only came to see it.
  await latestEmail(ana.email, 'You’ve been chosen for');
  await latestEmail(luisEmail, 'You’ve been chosen for');
  await ana.page.reload();
  await expect(
    ana.page.getByRole('heading', { name: 'It’s yours, if you’d like it' }),
  ).toBeVisible();
  await expectAccessible(ana.page);
  await screenshot(ana.page, 'apply-13-its-yours-phone');
  const no = await latestEmail(tom.email, 'About Apartment 9');
  await latestEmail(zed.email, 'About Apartment 9');
  await tom.page.goto(linkIn(no.text, 'Stay on the list'));
  await expect(
    tom.page.getByRole('heading', { name: 'This one went to someone else' }),
  ).toBeVisible();
  await expectOnePrimary(tom.page);
  await expectAccessible(tom.page);
  await screenshot(tom.page, 'apply-14-someone-else-phone');
  await tom.page.getByRole('button', { name: 'Stay on the list' }).click();
  await expect(tom.page.getByRole('heading', { name: 'You’re on the list' })).toBeVisible();
  await expectAccessible(tom.page);
  await page.goto('/my-homes');
  await expect(page.getByRole('article', { name: 'It’s offered to Ana and Luís' })).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'apply-15-offered-phone');

  // Ana says no. Tom is back in, Declan is asked again, and a second choice works.
  await ana.page.getByRole('button', { name: 'No, it’s not for me' }).click();
  const turning = ana.page.getByRole('dialog', { name: 'Turn it down?' });
  await expectAccessible(ana.page);
  await turning.getByRole('button', { name: 'Turn it down' }).click();
  await expect(ana.page.getByRole('heading', { name: 'Thanks for telling us' })).toBeVisible();
  await latestEmail(tom.email, 'It’s available again');
  await tom.page.reload();
  await expect(tom.page.getByRole('heading', { name: 'You’ve applied' })).toBeVisible();
  await latestEmail(declanEmail, '1 application for');
  await page.reload();
  await expect(page.getByText('The last offer was turned down. 1 application.')).toBeVisible();
  await declan.reload();
  await declan.getByRole('button', { name: /Tom/ }).click();
  await declan.getByRole('button', { name: 'Offer it' }).click();
  await expect(declan.getByRole('heading', { name: 'Thanks, Declan' })).toBeVisible();
  await latestEmail(tom.email, 'You’ve been chosen for');

  // Tom goes quiet: the agent takes it back.
  await page.reload();
  await page.getByRole('link', { name: 'Choose someone else' }).click();
  await expect(page.getByRole('heading', { name: 'It’s offered to Tom' })).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'apply-16-offered-page-phone');
  await page.getByRole('button', { name: 'Choose someone else' }).click();
  await page.getByRole('button', { name: 'Take it back' }).click();
  await expect(page).toHaveURL(/\/my-homes$/);
  await latestEmail(tom.email, 'About Apartment 9');
});

test('An owner letting their own home chooses in their own account', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const email = await signUpLandlord(page, 'Niall Byrne');
  const to = await gaffAddress(page);
  await switchOnNewLetting(email);
  await page.setViewportSize(PHONE);
  const [grace, femi] = (await peopleWhoCame(browser, page, to, ['Grace', 'Femi'])) as [
    Renter,
    Renter,
  ];
  await justMe(grace);
  await expect(grace.page.getByText('Niall reads every one.')).toBeVisible();
  await justMe(femi);
  await page.reload();
  await page
    .getByRole('article', { name: '2 applications' })
    .getByRole('link', { name: 'Choose' })
    .click();
  await expect(page.getByRole('heading', { name: 'Who would you like?' })).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'apply-17-owner-chooses-phone');
  await page.getByRole('button', { name: 'None of these' }).click();
  const none = page.getByRole('dialog', { name: 'None of these?' });
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await expect(none).toBeHidden();
  await page.getByRole('button', { name: /Femi/ }).click();
  await page.getByRole('button', { name: 'Offer it' }).click();
  await expect(page.getByRole('article', { name: 'It’s offered to Femi' })).toBeVisible();
  await latestEmail(femi.email, 'You’ve been chosen for');
  await latestEmail(grace.email, 'About Apartment 9');
});
