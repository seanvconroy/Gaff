import { type Browser, expect, type Page, test } from '@playwright/test';
import { payslipPdf } from '../fixtures/documents';
import {
  doesTheirChecks,
  justMe,
  linkIn,
  onAPhone,
  peopleWhoCame,
  PHONE,
  type Renter,
  signsUp,
} from './homes';
import { enterLinkCode } from './renter';
import {
  confirmItsYou,
  expectAccessible,
  expectNoSidewaysScroll,
  expectOnePrimary,
  gaffAddress,
  latestEmail,
  screenshot,
  settled,
  signUpLandlord,
  switchOnNewLetting,
} from './support';

// Its pictures are looked at by people.
test.use({ deviceScaleFactor: 2, actionTimeout: 10_000 });

const IBAN = 'IE29AIBK93115212345678';
const title = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const aYearAgo = () => new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
const printOut = (name: string) => ({
  name,
  mimeType: 'application/pdf',
  buffer: payslipPdf({ name, date: aYearAgo(), netCents: 100, frequency: 'Monthly' }),
});

async function looksRight(page: Page, picture?: string) {
  await settled(page);
  await expectOnePrimary(page);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  if (picture) await screenshot(page, picture);
}

/** Their turn, from the email: a code from their own inbox, and their name on a button. */
async function opensLease(browser: Browser, email: string, page?: Page): Promise<Page> {
  const asked = await latestEmail(email, /landlord/.test(email) ? 'Your turn' : 'Your lease');
  const link = linkIn(asked.text, 'Read and sign');
  const phone = page ?? (await onAPhone(browser, link));
  if (page) await page.goto(link);
  await expect(phone.getByRole('button', { name: /^Sign as / })).toHaveCount(0);
  await enterLinkCode(phone, email);
  return phone;
}

test('Two renters and two landlords sign on four phones, and the keys wait for the money', async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const to = await signsUp(page, 'Harbour Lettings');
  const [ana] = (await peopleWhoCame(browser, page, to, ['Ana'])) as [Renter];
  const luisEmail = `luis.${Date.now()}@example.ie`;
  await ana.page.goto(ana.link);
  await ana.page.getByRole('button', { name: 'Add who’s moving in with you' }).click();
  await ana.page.getByLabel('Their name').fill('Luís Costa');
  await ana.page.getByLabel('Their email').fill(luisEmail);
  await ana.page.getByRole('button', { name: 'Add', exact: true }).click();
  await ana.page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(title(ana.page, 'You’ve applied')).toBeVisible();
  await page.reload();
  await page.getByRole('link', { name: 'See them' }).click();
  await page.getByRole('link', { name: 'They’ve told me who' }).click();
  await page.getByRole('button', { name: /Ana and Luís/ }).click();
  await page.getByRole('button', { name: 'Offer it' }).click();
  await expect(page.getByRole('article', { name: 'It’s offered to Ana and Luís' })).toBeVisible();
  const anas = await doesTheirChecks(browser, { email: ana.email, name: 'Ana Nair' });
  const luiss = await doesTheirChecks(browser, { email: luisEmail, name: 'Luís Costa' });

  // Everything Gaff knows is filled in: what's left is the last rent, and who owns the home.
  await page.goto('/my-homes');
  await looksRight(page, 'lease-01-ready-card-phone');
  await page.getByRole('link', { name: 'Send the lease' }).click();
  await expect(title(page, 'Ana and Luís are ready')).toBeVisible();
  await looksRight(page, 'lease-02-send-phone');
  await page.getByLabel('What did the last tenants pay?').fill('1000');
  await page.getByLabel('When was that set?').fill(aYearAgo());
  await expect(page.getByText(/^The most it can be is €1,0\d\d/)).toBeVisible();
  await looksRight(page, 'lease-03-over-the-limit-phone');
  await page.getByRole('radio', { name: 'The tenants left themselves' }).check();
  await expect(page.getByText(/^The most it can be is/)).toHaveCount(0);
  const declan = `declan.landlord.${Date.now()}@example.com`;
  const niamh = `niamh.landlord.${Date.now()}@example.com`;
  await page.getByLabel('Their name').fill('Declan Roche');
  await page.getByLabel('Their email').fill(declan);
  await page.getByLabel('Their address').fill('4 Sea Road, Galway');
  await page.getByRole('button', { name: 'Two people own it' }).click();
  await page.getByLabel('The second owner’s name').fill('Niamh Roche');
  await page.getByLabel('The second owner’s email').fill(niamh);
  await page.getByLabel('The second owner’s address').fill('4 Sea Road, Galway');
  await page.getByLabel('Name on the account').fill('Harbour Client Account');
  await page.getByLabel('IBAN').fill('IE00 1234');
  await page.getByLabel('A number they can ring to check it').fill('01 234 5678');
  await page.getByRole('button', { name: 'Send the lease' }).click();
  // What's wrong is said at its field, and nothing typed is lost.
  await expect(page.getByText('Check that against your bank’s details.')).toBeVisible();
  await expect(page.getByLabel('The second owner’s name')).toHaveValue('Niamh Roche');
  await expectAccessible(page);
  await page.getByLabel('IBAN').fill(IBAN);
  await page.getByRole('button', { name: 'Read it all' }).click();
  const whole = page.getByRole('dialog');
  await expect(whole.getByText('Niamh Roche', { exact: false }).first()).toBeVisible();
  await looksRight(page, 'lease-04-read-it-all-phone');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Send the lease' }).click();
  await confirmItsYou(page);
  await expect(page.getByRole('article', { name: 'Out for signing' })).toBeVisible();
  await looksRight(page, 'lease-05-out-for-signing-phone');

  // Ana, then Luís, each on their own phone.
  await opensLease(browser, ana.email, anas);
  await expect(title(anas, 'Your lease')).toBeVisible();
  await looksRight(anas, 'lease-06-your-lease-phone');
  await anas.getByRole('button', { name: 'Sign as Ana Nair' }).click();
  await expect(title(anas, 'You’ve signed')).toBeVisible();
  await expect(anas.getByText('Luís signs next.')).toBeVisible();
  await looksRight(anas, 'lease-07-signed-phone');
  await opensLease(browser, luisEmail, luiss);
  await luiss.getByRole('button', { name: 'Sign as Luís Costa' }).click();
  await expect(luiss.getByText('Declan and Niamh sign next.')).toBeVisible();

  // Each landlord, behind a code of their own.
  const owners: Array<[string, string]> = [
    [declan, 'Declan Roche'],
    [niamh, 'Niamh Roche'],
  ];
  const phones: Page[] = [];
  for (const [email, name] of owners) {
    const phone = await opensLease(browser, email);
    await expect(phone.getByText('Ana and Luís have signed.')).toBeVisible();
    await looksRight(phone, name.startsWith('Declan') ? 'lease-08-landlord-phone' : undefined);
    await phone.getByRole('button', { name: `Sign as ${name}` }).click();
    await expect(title(phone, /^(Thanks, Declan|Everyone has signed)$/)).toBeVisible();
    phones.push(phone);
  }
  await expect(title(phones[1]!, 'Everyone has signed')).toBeVisible();
  await looksRight(phones[1]!, 'lease-09-everyone-signed-phone');

  // Where the money goes is on the page, past the code, and in no email.
  const pays = await latestEmail(ana.email, 'Everyone has signed');
  expect(pays.text.replace(/\s/g, '')).not.toContain(IBAN);
  await anas.reload();
  await expect(title(anas, /^€[\d,]+, then the keys$/)).toBeVisible();
  await expect(anas.getByText('IE29 AIBK 9311 5212 3456 78')).toBeVisible();
  await looksRight(anas, 'lease-10-then-the-keys-phone');
  await anas.getByRole('button', { name: 'I’ve paid' }).click();
  await expect(title(anas, 'Thanks. We’re watching for it')).toBeVisible();
  await looksRight(anas, 'lease-11-watching-phone');

  // No keys until somebody says it's in.
  await page.goto('/my-homes');
  await expect(page.getByRole('article', { name: /^Has €[\d,]+ arrived\?$/ })).toBeVisible();
  await looksRight(page, 'lease-12-has-it-arrived-phone');
  await page.getByRole('button', { name: 'Not yet' }).click();
  await expect(page.getByRole('article', { name: /^Waiting for €/ })).toBeVisible();
  await anas.reload();
  await expect(anas.getByText(/the keys on|Welcome home/)).toHaveCount(0);
  await page.getByRole('button', { name: 'The money is in' }).click();
  await expect(page.getByRole('article', { name: 'It’s let' })).toBeVisible();
  await looksRight(page, 'lease-13-its-let-phone');
  await anas.reload();
  await expect(title(anas, /^(You get the keys on|Welcome home, Ana)/)).toBeVisible();
  await looksRight(anas, 'lease-14-the-keys-phone');
  const copy = anas.getByRole('link', { name: 'Your lease' });
  const opened = await anas.request.get((await copy.getAttribute('href'))!);
  expect(opened.headers()['content-type']).toBe('application/pdf');
  // Somebody with the link alone is asked for a code first.
  const stranger = await onAPhone(browser, anas.url());
  const shut = await stranger.request.get(opened.url(), { maxRedirects: 0 });
  expect(shut.status()).toBe(303);

  // The jobs left, each on its own page.
  await page.getByRole('link', { name: /^The rent notice/ }).click();
  await expect(title(page, 'The rent notice')).toBeVisible();
  await looksRight(page);
  const files = page.locator('input[type=file]');
  // The last tenants left by themselves, so the rent isn’t held to theirs.
  for (const [i, name] of ['Three homes like it', 'The RTB’s notice, signed'].entries()) {
    await files.nth(i).setInputFiles(printOut('result.pdf'));
    await expect(page.getByRole('button', { name: `Change ${name}` })).toBeVisible();
  }
  await looksRight(page, 'lease-15-rent-notice-phone');
  const notice = page.getByRole('link', { name: 'Read the notice' });
  const made = await page.request.get((await notice.getAttribute('href'))!);
  expect(made.headers()['content-type']).toBe('application/pdf');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('link', { name: /^How the home runs/ }).click();
  await expect(title(page, 'How the home runs')).toBeVisible();
  await page.getByLabel('What comes with it').fill('Fridge, oven, washing machine, two beds');
  await page
    .getByLabel('How things work')
    .fill('Bins go out on Tuesday. The heating is on a timer.');
  await looksRight(page, 'lease-16-pack-phone');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: /^Register with the RTB/ }).click();
  await expect(
    page.getByText('type it straight into the RTB’s site', { exact: false }).first(),
  ).toBeVisible();
  await looksRight(page, 'lease-17-register-phone');
  await page.getByRole('button', { name: 'It’s registered' }).click();
  await page.getByRole('link', { name: /^Take the advert down/ }).click();
  await expect(title(page, 'Take the advert down')).toBeVisible();
  await looksRight(page, 'lease-18-advert-phone');
  await page.getByRole('button', { name: 'It’s down' }).click();
  // Nothing left to do: the home leaves the list, and its lease is kept.
  await page.getByRole('link', { name: 'Homes you’ve let' }).click();
  await expect(title(page, 'Homes you’ve let')).toBeVisible();
  await looksRight(page, 'lease-29-homes-let-phone');
  await page.getByRole('link', { name: /Linden Court/ }).click();
  await expect(title(page, 'It’s let')).toBeVisible();
  await expect(page.getByRole('link', { name: 'The signed lease' })).toBeVisible();
  await looksRight(page, 'lease-30-kept-phone');

  // And the landlord hears how it ended.
  await phones[0]!.reload();
  await expect(title(phones[0]!, 'It’s let')).toBeVisible();
  await looksRight(phones[0]!, 'lease-19-landlord-let-phone');
});

test('An owner lets to one person: the lease, a signature, and the money', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const email = await signUpLandlord(page, 'Niall Byrne');
  const to = await gaffAddress(page);
  await switchOnNewLetting(email);
  await page.setViewportSize(PHONE);
  const [grace] = (await peopleWhoCame(browser, page, to, ['Grace'])) as [Renter];
  await justMe(grace);
  await page.reload();
  await page.getByRole('link', { name: 'Choose' }).click();
  await page.getByRole('button', { name: /Grace/ }).click();
  await page.getByRole('button', { name: 'Offer it' }).click();
  await expect(page.getByRole('article', { name: 'It’s offered to Grace' })).toBeVisible();
  const phone = await doesTheirChecks(browser, { email: grace.email, name: 'Grace Nair' });

  await page.goto('/my-homes');
  await page.getByRole('link', { name: 'Send the lease' }).click();
  await looksRight(page, 'lease-20-owner-send-phone');
  await page.getByRole('checkbox', { name: 'Nobody has rented it in the last two years' }).check();
  await expect(page.getByLabel('What did the last tenants pay?')).toHaveCount(0);
  await page.getByLabel('Your address').fill('1 Hill Street, Cork');
  await page.getByLabel('Name on the account').fill('Niall Byrne');
  await page.getByLabel('IBAN').fill(IBAN);
  const ring = page.getByLabel('A number they can ring to check it');
  if (await ring.count()) await ring.fill('087 123 4567');
  await page.getByRole('button', { name: 'Send the lease' }).click();
  await confirmItsYou(page);
  await expect(page.getByRole('article', { name: 'Out for signing' })).toBeVisible();

  // Something to put right, after it went: Grace signs the new one.
  await page.getByRole('link', { name: 'See the lease' }).click();
  await expect(title(page, 'Out for signing')).toBeVisible();
  await looksRight(page, 'lease-21-standing-phone');
  await page.getByRole('link', { name: 'Put something right' }).click();
  await expect(title(page, 'Put the lease right')).toBeVisible();
  await looksRight(page, 'lease-22-put-right-phone');
  await page.getByLabel('For', { exact: true }).selectOption({ label: 'Two years' });
  await page.getByRole('button', { name: 'Send the lease' }).click();
  await expect(page.getByRole('article', { name: 'Out for signing' })).toBeVisible();
  await opensLease(browser, grace.email, phone);
  await expect(phone.getByText('Two years')).toBeVisible();
  await phone.getByRole('button', { name: 'Sign as Grace Nair' }).click();
  await expect(phone.getByText('Niall signs next.')).toBeVisible();

  await page.goto('/my-homes');
  await looksRight(page, 'lease-23-your-turn-phone');
  await page.getByRole('link', { name: 'Read and sign' }).click();
  await expect(title(page, 'Your turn to sign')).toBeVisible();
  await looksRight(page, 'lease-24-owner-signs-phone');
  await page.getByRole('button', { name: /^Sign as / }).click();
  await expect(title(page, 'Everyone has signed')).toBeVisible();

  // Half of it lands first.
  await phone.reload();
  await phone.getByRole('button', { name: 'I’ve paid' }).click();
  await expect(title(phone, 'Thanks. We’re watching for it')).toBeVisible();
  await page.goto('/my-homes');
  await page.getByRole('link', { name: 'Only some of it has arrived' }).click();
  await expect(title(page, 'Everyone has signed')).toBeVisible();
  await page.getByLabel('How much has arrived so far?').fill('500');
  await looksRight(page, 'lease-25-some-of-it-phone');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('article', { name: 'Waiting for €4,300' })).toBeVisible();
  await phone.reload();
  await looksRight(phone, 'lease-26-the-rest-phone');
  await page.goto('/my-homes');
  await page.getByRole('button', { name: 'The money is in' }).click();
  await expect(page.getByRole('article', { name: 'It’s let' })).toBeVisible();
});

test('The lease an agency sends is its own setting', async ({ page }) => {
  await signsUp(page, 'Quayside Lettings');
  await page.goto('/settings');
  await page.getByRole('link', { name: /Your lease/ }).click();
  await expect(title(page, 'Your lease')).toBeVisible();
  await looksRight(page, 'lease-27-setting-phone');
  await page.locator('input[type=file]').setInputFiles(printOut('our-lease.pdf'));
  await expect(page.getByRole('link', { name: 'Your own lease' })).toBeVisible();
  await looksRight(page, 'lease-28-own-lease-phone');
});
