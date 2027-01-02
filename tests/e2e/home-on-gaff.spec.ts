import { expect, test, type Page } from '@playwright/test';
import { aPng } from '../fixtures/photos';
import { justMe, linkIn, onAPhone, PHONE, type Renter } from './homes';
import {
  addHomeThroughUi,
  asSystem,
  expectAccessible,
  expectNoSidewaysScroll,
  expectOnePrimary,
  homeIdIn,
  latestEmail,
  screenshot,
  signedInEmail,
  signUpOperator,
  signUpRenter,
  switchOnNewLetting,
  toGoLiveThroughUi,
  uniqueEmail,
} from './support';

// Its pictures are looked at by people.
test.use({ deviceScaleFactor: 2, actionTimeout: 10_000 });

const DESKTOP = { width: 1280, height: 800 };

/** Listed on Gaff through the real screens, on the new letting side: it ends on its card. */
async function publish(page: Page, address: string): Promise<string> {
  await page.setViewportSize(DESKTOP);
  await addHomeThroughUi(page, address);
  await page
    .getByLabel('Choose photos')
    .setInputFiles([{ name: 'front.png', mimeType: 'image/png', buffer: aPng([36, 99, 168]) }]);
  await expect(page.getByRole('list', { name: 'Photos' }).getByRole('img')).toHaveCount(1);
  const id = homeIdIn(page.url());
  await toGoLiveThroughUi(page);
  await page.getByRole('button', { name: 'Start taking enquiries' }).click();
  await expect(page).toHaveURL(/\/my-homes$/);
  return id;
}

async function homePath(id: string): Promise<string> {
  const rows = await asSystem('select public_ref as ref from lettings where id = $1', [id]);
  return `/homes/${rows[0]!.ref as string}`;
}

/** The home's questions, and one of their own, from "How many people" to "Sent". */
async function answerAndSend(phone: Page, question: string): Promise<void> {
  await phone.getByRole('radio', { name: '2', exact: true }).check();
  await phone.getByRole('button', { name: 'Next', exact: true }).click();
  await phone.getByRole('radio', { name: 'No', exact: true }).check();
  await phone.getByRole('button', { name: 'Next', exact: true }).click();
  await phone.getByLabel(/Your question/).fill(question);
  await phone.getByRole('button', { name: 'Send', exact: true }).click();
}

test('A home listed on Gaff runs from its card, from publishing it to choosing', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  await signUpOperator(page, 'Larkfield Lettings');
  await switchOnNewLetting(signedInEmail.get(page)!);
  const id = await publish(page, '22 Ranelagh Road');
  const card = page.getByRole('article', { name: 'Gaff is answering for this home' });
  await expect(card).toBeVisible();
  await expectAccessible(page);
  await screenshot(page, 'on-gaff-01-published-desktop');
  await page.setViewportSize(PHONE);
  await expectNoSidewaysScroll(page);
  await screenshot(page, 'on-gaff-01-published-phone');

  // Its listing is a page of its own, with nothing about the letting on it.
  await card.getByRole('link', { name: 'Edit' }).click();
  await expect(page.getByRole('link', { name: 'Your homes' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Views of this letting' })).toHaveCount(0);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await screenshot(page, 'on-gaff-02-listing-phone');
  await page.goto(`/lettings/${id}/who-views`);
  await expect(page).toHaveURL(/\/my-homes$/);

  // A renter with an account asks: one email back, with their own page.
  const path = await homePath(id);
  const aoife = await onAPhone(browser, '/');
  const email = await signUpRenter(aoife, 'Aoife Byrne');
  await aoife.goto(`${path}/ask`);
  await answerAndSend(aoife, 'Who cuts the hedge?');
  await expect(aoife.getByRole('heading', { level: 1, name: 'Sent' })).toBeVisible();
  const first = await latestEmail(email, 'You’ve asked to view');
  const renters: Renter[] = [{ page: aoife, email, link: linkIn(first.text, 'Answer it') }];
  await aoife.goto(renters[0]!.link);
  await expectAccessible(aoife);
  await screenshot(aoife, 'on-gaff-03-asked-phone');

  // One without an account confirms their email first, and that's their page too.
  const typed = uniqueEmail('tom');
  const tom = await onAPhone(browser, `${path}/ask`);
  await tom.getByLabel('Your name').fill('Tom Walsh');
  await tom.getByLabel('Your email').fill(typed);
  await tom.getByRole('button', { name: 'Next', exact: true }).click();
  await answerAndSend(tom, 'Is there parking?');
  await expect(tom.getByText(/Check your email to confirm it’s you/)).toBeVisible();
  await expectAccessible(tom);
  await screenshot(tom, 'on-gaff-04-check-your-email-phone');
  const confirm = await latestEmail(typed, 'Confirm your enquiry');
  renters.push({ page: tom, email: typed, link: linkIn(confirm.text, 'Confirm') });
  await tom.goto(renters[1]!.link);
  await expect(tom.getByRole('heading', { level: 1 })).toBeVisible();
  await expectAccessible(tom);
  await screenshot(tom, 'on-gaff-05-confirmed-phone');

  // What Gaff couldn't answer is on the card, once; then the two who want to see it.
  await page.goto('/my-homes');
  const asked = page.getByRole('article', { name: 'Who cuts the hedge?' });
  await expectOnePrimary(page);
  await expectAccessible(page);
  await screenshot(page, 'on-gaff-06-question-phone');
  await asked.getByRole('button', { name: 'Write a reply' }).click();
  await asked.getByRole('textbox').fill('A gardener, every second week.');
  await asked.getByRole('button', { name: 'Send' }).click();
  // The listing doesn't say about parking, so that's one tap.
  await page
    .getByRole('article', { name: 'Is there parking?' })
    .getByRole('button', { name: 'Yes' })
    .click();
  await expect(page.getByRole('article', { name: '2 people would like to see it' })).toBeVisible();
  await screenshot(page, 'on-gaff-07-two-people-phone');
  await page.getByRole('link', { name: 'Set a viewing' }).click();
  await page.getByRole('button', { name: 'Invite 2 people' }).click();
  await expect(page).toHaveURL(/\/my-homes$/);
  for (const renter of renters) {
    await renter.page.goto(renter.link);
    await renter.page.getByRole('radio').first().check();
    await renter.page.getByRole('button', { name: /^Book / }).click();
    await expect(renter.page.getByRole('link', { name: 'Add to my calendar' })).toBeVisible();
  }
  await page.reload();
  await page.getByRole('button', { name: 'More for 22 Ranelagh Road' }).click();
  await page.getByRole('menuitem', { name: 'Testing: the viewing’s over' }).click();
  await page
    .getByRole('article', { name: /^Who came on / })
    .getByRole('button', { name: 'Done' })
    .click();
  await expect(page.getByRole('article', { name: '2 people came' })).toBeVisible();
  for (const renter of renters) await justMe(renter);
  await page.reload();
  const applications = page.getByRole('article', { name: '2 applications' });
  await applications.getByRole('link', { name: 'See them' }).click();
  await expect(page.getByText('Aoife', { exact: false }).first()).toBeVisible();
});

test('Homes alike in one development share a card, and each can be opened', async ({ page }) => {
  test.setTimeout(120_000);
  await signUpOperator(page, 'Larkfield Lettings');
  const email = signedInEmail.get(page)!;
  await switchOnNewLetting(email);
  const ids = [await publish(page, '1 The Waterside'), await publish(page, '2 The Waterside')];
  const [made] = await asSystem(
    `insert into developments (organisation_id, name, created_by)
     select organisation_id, 'The Waterside', lead_user_id from lettings where id = $1
     returning id`,
    [ids[0]!],
  );
  await asSystem(`update lettings set development_id = $1 where id = $2 or id = $3`, [
    made!.id as string,
    ...ids,
  ]);
  // The older of the two is asked whether it's still available.
  await asSystem(
    `update lettings set freshness_asked_at = now() - interval '4 days', stale_at = now()
     where id = $1`,
    [ids[0]!],
  );
  await page.goto('/my-homes');
  const card = page.getByRole('article', { name: 'Is it still available?' });
  await expect(page.getByRole('article')).toHaveCount(1);
  await expectOnePrimary(page);
  await expectAccessible(page);
  await screenshot(page, 'on-gaff-08-development-desktop');
  await page.setViewportSize(PHONE);
  await expectNoSidewaysScroll(page);
  await screenshot(page, 'on-gaff-08-development-phone');
  await card.getByRole('link', { name: 'See both homes' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'The Waterside' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(2);
  await expectOnePrimary(page);
  await expectAccessible(page);
  await screenshot(page, 'on-gaff-09-its-homes-phone');
  await page.getByRole('button', { name: 'Still available' }).click();
  await expect(page.getByRole('article', { name: 'Is it still available?' })).toHaveCount(0);
});
