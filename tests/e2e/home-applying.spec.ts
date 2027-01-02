import { expect, test } from '@playwright/test';
import { justMe, linkIn, onAPhone, peopleWhoCame, PHONE, type Renter, signsUp } from './homes';
import {
  expectAccessible,
  expectNoSidewaysScroll,
  expectOnePrimary,
  gaffAddress,
  latestEmail,
  screenshot,
  signedInEmail,
  signUpLandlord,
  signUpOperator,
  switchOnNewLetting,
} from './support';

// Its pictures are looked at by people.
test.use({ deviceScaleFactor: 2, actionTimeout: 10_000 });

const DESKTOP = { width: 1280, height: 800 };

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
  await page.getByRole('link', { name: 'See their checks' }).click();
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

test('Somebody added who asked about the home too is asked first, and can say no', async ({
  page,
  browser,
}) => {
  const to = await signsUp(page, 'Larkfield Lettings');
  const [ana, luis] = await peopleWhoCame(browser, page, to, ['Ana', 'Luis']);
  await ana!.page.goto(ana!.link);
  await ana!.page.getByRole('button', { name: 'Add who’s moving in with you' }).click();
  await ana!.page.getByLabel('Their name').fill('Luis Costa');
  await ana!.page.getByLabel('Their email').fill(luis!.email);
  await ana!.page.getByRole('button', { name: 'Add', exact: true }).click();
  await ana!.page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(ana!.page.getByRole('heading', { name: 'You’ve applied' })).toBeVisible();

  const email = await latestEmail(luis!.email, 'Ana has applied for');
  await luis!.page.goto(linkIn(email.text, 'Answer'));
  await expect(
    luis!.page.getByRole('heading', { name: 'Are you moving in with Ana?' }),
  ).toBeVisible();
  await expectAccessible(luis!.page);
  await expectNoSidewaysScroll(luis!.page);
  await screenshot(luis!.page, 'apply-30-together-phone');
  await luis!.page.getByRole('button', { name: 'No, I’m not' }).click();
  // His own enquiry is where it was.
  await expect(
    luis!.page.getByRole('heading', { name: 'Would you like to live here?' }),
  ).toBeVisible();
  await justMe(luis!);
});
