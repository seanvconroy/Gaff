import { type Browser, type BrowserContext, expect, type Page, test } from '@playwright/test';
import { daftEnquiryAsSent } from '../fixtures/emails';
import { answers, doesTheirChecks, HOME, linkIn, onAPhone, PHONE, slip } from './homes';
import { enterLinkCode } from './renter';
import {
  confirmItsYou,
  expectAccessible,
  expectNoSidewaysScroll,
  expectOnePrimary,
  latestEmail,
  screenshot,
  sendTestEmail,
  settled,
  signedInEmail,
  signUpLandlord,
  signUpOperator,
  switchOnNewLetting,
} from './support';

/**
 * The whole letting, from connecting an inbox to the keys, for an agency and for an owner. Every
 * screen of it is looked at in the eight sizes the agreed prototype was tried in, and every tap
 * is counted: one more than there is today fails here, and is the founder's to agree.
 */
test.use({ actionTimeout: 10_000 });

const SIZES: ReadonlyArray<[number, number]> = [
  [1440, 900],
  [1100, 800],
  [1000, 800],
  [860, 760],
  [720, 900],
  [610, 800],
  [390, 844],
  [360, 740],
];

/**
 * Every tap from connecting an inbox to the keys, each email opened being one. A landlord new to
 * the agency is typed in once (one tap of the agent's), and a code comes before the checks, the
 * lease and the bank details (three of the renter's, one of the landlord's).
 */
const MOST = { agent: 13, owner: 15, renter: 22, landlord: 6 } as const;

const title = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const card = (page: Page, name: string | RegExp) => page.getByRole('article', { name });
const aYearAgo = () => new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);

/** What one person has pressed, in order: buttons, links and choices, never typing. */
class Taps {
  readonly made: string[] = [];
  /** Another company's page, or one made for testing, isn't Gaff's to count. */
  async watch(context: BrowserContext) {
    await context.exposeBinding('tapped', ({ page }, what: string) => {
      if (!/^\/(dev|checks\/stand-in)\b/.test(new URL(page.url()).pathname)) this.made.push(what);
    });
    await context.addInitScript(() => {
      document.addEventListener(
        'pointerdown',
        (event) => {
          const on = (event.target as Element).closest?.(
            'button, a, label, [role=menuitem], [role=option], input[type=radio], input[type=checkbox]',
          );
          const said = on?.getAttribute('aria-label') ?? on?.textContent ?? '';
          const { tapped } = window as unknown as { tapped: (what: string) => void };
          if (on) tapped(said.trim().replace(/\s+/g, ' ').slice(0, 60));
        },
        true,
      );
    });
  }
  /** Something pressed that a journey does another way: a link in an email, a file picker. */
  also(what: string) {
    this.made.push(`(${what})`);
  }
}

/** Every size: nothing runs off the side, one primary button. The widest and narrowest: axe. */
async function everySize(page: Page, name: string) {
  const before = page.viewportSize()!;
  await settled(page);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await expectNoSidewaysScroll(page);
    await expectOnePrimary(page);
    if (width === 1440 || width === 360) {
      await expectAccessible(page);
      await screenshot(page, `play-${name}-${width}`);
    }
  }
  await page.setViewportSize(before);
}

async function phoneOf(browser: Browser, link: string, taps: Taps): Promise<Page> {
  const context = await browser.newContext({ viewport: PHONE });
  await taps.watch(context);
  const phone = await context.newPage();
  taps.also('the email');
  await phone.goto(link);
  return phone;
}

async function opens(phone: Page, link: string, taps: Taps) {
  taps.also('the email');
  await phone.goto(link);
}

for (const mode of ['agent', 'owner'] as const) {
  test(`From connecting an inbox to the keys: an ${mode}, at every size, tap by tap`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(480_000);
    const isOwner = mode === 'owner';
    const at = (name: string) => `${mode}-${name}`;
    const [lister, renter, landlord] = [new Taps(), new Taps(), new Taps()];
    if (isOwner) await switchOnNewLetting(await signUpLandlord(page, 'Niall Byrne'));
    else {
      await signUpOperator(page, 'Larkfield Lettings');
      await switchOnNewLetting(signedInEmail.get(page)!);
    }
    await page.setViewportSize(PHONE);
    await lister.watch(page.context());

    // One press connects the inbox.
    await page.goto('/my-homes');
    await everySize(page, at('01-connect'));
    await page.getByRole('button', { name: 'Connect Outlook' }).click();
    const inbox = `lettings-${crypto.randomUUID().slice(0, 8)}@example.ie`;
    await page.getByLabel('Their Outlook address').fill(inbox);
    await page.getByRole('button', { name: 'Let Gaff read it' }).click();
    await expect(page.getByRole('heading', { name: 'You’re connected' })).toBeVisible();
    await everySize(page, at('02-connected'));

    // The first enquiry makes the home.
    const email = `priya.${Date.now()}@example.ie`;
    await sendTestEmail(page, {
      ...daftEnquiryAsSent,
      to: inbox,
      text: daftEnquiryAsSent.text
        .replaceAll('priya.nair@example.ie', email)
        .replace('We could move in January.', 'Is there parking?'),
    });
    await expect(async () => {
      await page.goto('/my-homes');
      await expect(card(page, 'Priya just asked about this home')).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 20_000 });
    await everySize(page, at('03-first-enquiry'));
    await page.getByRole('button', { name: 'Switch on' }).click();
    await expect(card(page, 'Is there parking?')).toBeVisible();
    await everySize(page, at('04-question'));
    await card(page, 'Is there parking?').getByRole('button', { name: 'Yes', exact: true }).click();
    await expect(card(page, 'Is there parking?')).toHaveCount(0);
    await everySize(page, at('05-answering'));

    // Priya asks to view.
    const first = await latestEmail(email, 'Yes, it’s still available');
    const phone = await phoneOf(browser, linkIn(first.text, 'Ask to view'), renter);
    await expect(phone.getByRole('button', { name: 'Two years', exact: true })).toBeVisible();
    await everySize(phone, at('r02-how-long'));
    await phone.getByRole('button', { name: 'Two years', exact: true }).click();
    await expect(phone.getByRole('button', { name: 'As soon as possible' })).toBeVisible();
    await everySize(phone, at('r03-from-when'));
    await phone.getByRole('button', { name: 'As soon as possible' }).click();
    await expect(title(phone, 'You’ve asked to view')).toBeVisible();
    await everySize(phone, at('r04-asked'));

    await page.reload();
    await expect(card(page, '1 person would like to see it')).toBeVisible();
    await everySize(page, at('06-would-like-to-see-it'));
    await page.getByRole('link', { name: 'Set a viewing' }).click();
    await expect(title(page, 'When suits you?')).toBeVisible();
    await everySize(page, at('07-when-suits'));
    await page.getByRole('button', { name: 'Invite 1 person' }).click();
    await expect(page).toHaveURL(/\/my-homes$/);
    await everySize(page, at('08-invited'));

    const times = await latestEmail(email, 'Come and see');
    await opens(phone, linkIn(times.text, 'Pick a time'), renter);
    await everySize(phone, at('r05-pick-a-time'));
    await phone.getByRole('radio').first().check();
    await phone.getByRole('button', { name: /^Book / }).click();
    await expect(phone.getByRole('link', { name: 'Add to my calendar' })).toBeVisible();
    await everySize(phone, at('r06-booked'));

    // The day comes and goes.
    await page.reload();
    await everySize(page, at('09-who-is-coming'));
    const soFar = lister.made.length;
    await page.getByRole('button', { name: `More for ${HOME}` }).click();
    await page.getByRole('menuitem', { name: 'Testing: the viewing’s over' }).click();
    const came = card(page, /^Who came on /);
    await expect(came).toBeVisible();
    lister.made.length = soFar;
    await everySize(page, at('10-who-came'));
    await came.getByRole('button', { name: 'Done' }).click();
    await expect(card(page, '1 person came')).toBeVisible();

    // They apply, for the two of them.
    const invited = await latestEmail(email, 'Would you like to live at');
    await opens(phone, linkIn(invited.text, 'Apply'), renter);
    await everySize(phone, at('r07-live-here'));
    await phone.getByRole('button', { name: 'Add who’s moving in with you' }).click();
    const tomEmail = `tom.${Date.now()}@example.ie`;
    await phone.getByLabel('Their name').fill('Tom Walsh');
    await phone.getByLabel('Their email').fill(tomEmail);
    await everySize(phone, at('r08-who-else'));
    await phone.getByRole('button', { name: 'Add', exact: true }).click();
    await phone.getByLabel('A few words, if you like').fill('We’d love to stay for years.');
    await everySize(phone, at('r09-apply'));
    await phone.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(title(phone, 'You’ve applied')).toBeVisible();
    await everySize(phone, at('r10-applied'));

    // A person chooses: the owner themselves, or the landlord by link.
    await page.reload();
    await everySize(page, at('11-applied'));
    const declan = `declan.${Date.now()}@example.com`;
    let theirs: Page | null = null;
    if (isOwner) {
      await page.getByRole('link', { name: 'Choose' }).click();
      await everySize(page, at('12-choose'));
      await page.getByRole('button', { name: /Priya and Tom/ }).click();
      await everySize(page, at('13-offer-it'));
      await page.getByRole('button', { name: 'Offer it' }).click();
    } else {
      await page.getByRole('link', { name: 'See them' }).click();
      await everySize(page, at('12-applications'));
      await page.getByRole('button', { name: 'Send to the landlord' }).click();
      const owns = page.getByRole('dialog', { name: 'Who owns the home?' });
      await owns.getByLabel('Their name').fill('Declan Roche');
      await owns.getByLabel('Their email').fill(declan);
      await everySize(page, at('13-who-owns-it'));
      await owns.getByRole('button', { name: 'Send to the landlord' }).click();
      await expect(card(page, 'Declan is choosing')).toBeVisible();
      await everySize(page, at('14-choosing'));
      const asked = await latestEmail(declan, '1 application for');
      theirs = await phoneOf(browser, linkIn(asked.text, 'See them'), landlord);
      await everySize(theirs, at('l01-choose'));
      await theirs.getByRole('button', { name: /Priya and Tom/ }).click();
      await everySize(theirs, at('l02-offer-it'));
      await theirs.getByRole('button', { name: 'Offer it' }).click();
      await expect(title(theirs, 'Thanks, Declan')).toBeVisible();
      await everySize(theirs, at('l03-thanks'));
      await page.goto('/my-homes');
    }
    await expect(card(page, 'It’s offered to Priya and Tom')).toBeVisible();
    await everySize(page, at('15-offered'));

    // Three checks, each their own.
    const chosen = await latestEmail(email, 'You’ve been chosen for');
    await opens(phone, linkIn(chosen.text, 'Start'), renter);
    await expect(title(phone, 'It’s yours, if you’d like it')).toBeVisible();
    await everySize(phone, at('r11-its-yours'));
    await enterLinkCode(phone, email, 'Start');
    await expect(phone.getByRole('button', { name: 'Scan it' })).toBeVisible();
    await everySize(phone, at('r12-who-you-are'));
    await phone.getByRole('button', { name: 'Scan it' }).click();
    await phone.getByLabel('Name on the ID').fill('Priya Nair');
    await phone.getByRole('button', { name: 'The ID and selfie match' }).click();
    await expect(phone.getByRole('button', { name: 'Add them' })).toBeVisible();
    await everySize(phone, at('r13-can-pay'));
    renter.also('Add them, and the files');
    await phone
      .locator('input[type=file]')
      .setInputFiles([75, 45, 15].map((ago) => slip('Priya Nair', ago)));
    await expect(phone.getByRole('button', { name: 'Remove payslip' })).toHaveCount(3);
    await everySize(phone, at('r14-payslips'));
    await phone.getByRole('button', { name: 'Send', exact: true }).click();
    const orla = `orla.${Date.now()}@example.com`;
    await phone.getByLabel('Their name').fill('Orla Brennan');
    await phone.getByLabel('Their email').fill(orla);
    await everySize(phone, at('r15-last-landlord'));
    await phone.getByRole('button', { name: 'Ask them' }).click();
    await answers(browser, orla);
    await doesTheirChecks(browser, { email: tomEmail, name: 'Tom Walsh' });
    await phone.goto(linkIn(chosen.text, 'Start'));
    await everySize(phone, at('r16-thats-everything'));

    // An owner shows who they are, as their renters did.
    await page.reload();
    if (isOwner && (await card(page, 'Show who you are').count())) {
      await everySize(page, at('16-own-id'));
      await page.getByRole('link', { name: 'Show who you are' }).click();
      await page.getByRole('button').last().click();
    }
    await expect(card(page, 'Priya and Tom are ready')).toBeVisible();
    await everySize(page, at('17-ready'));
    await page.getByRole('link', { name: 'Send the lease' }).click();
    await page.getByLabel('What did the last tenants pay?').fill('2390');
    await page.getByLabel('When was that set?').fill(aYearAgo());
    if (isOwner) await page.getByLabel('Your address').fill('1 Hill Street, Cork');
    else await page.getByLabel('Declan Roche’s address').fill('4 Sea Road, Galway');
    await page.getByLabel('Name on the account').fill('Client Account');
    await page.getByLabel('IBAN').fill('IE29AIBK93115212345678');
    const ring = page.getByLabel('A number they can ring to check it');
    if ((await ring.inputValue()) === '') await ring.fill('01 234 5678');
    await everySize(page, at('18-send-the-lease'));
    await page.getByRole('button', { name: 'Send the lease' }).click();
    // The account tenants pay into is new: they confirm it's them, this once.
    await confirmItsYou(page);
    await expect(card(page, 'Out for signing')).toBeVisible();
    await everySize(page, at('19-out-for-signing'));

    // They sign, then whoever owns the home.
    const signs = async (on: Page, to: string, taps: Taps, subject: string, picture: string) => {
      await opens(on, linkIn((await latestEmail(to, subject)).text, 'Read and sign'), taps);
      await enterLinkCode(on, to);
      await expect(on.getByRole('button', { name: /^Sign as / })).toBeVisible();
      await everySize(on, at(`${picture}-sign`));
      await on.getByRole('button', { name: /^Sign as / }).click();
      await expect(on.getByRole('button', { name: /^Sign/ })).toHaveCount(0);
    };
    await signs(phone, email, renter, 'Your lease', 'r17');
    await expect(title(phone, 'You’ve signed')).toBeVisible();
    await everySize(phone, at('r18-signed'));
    const toms = await latestEmail(tomEmail, 'Your lease');
    const tom = await onAPhone(browser, linkIn(toms.text, 'Read and sign'));
    await signs(tom, tomEmail, new Taps(), 'Your lease', 'r19');
    await expect(title(tom, 'You’ve signed')).toBeVisible();
    if (theirs) {
      await signs(theirs, declan, landlord, 'Your turn', 'l04');
      await expect(title(theirs, 'Everyone has signed')).toBeVisible();
      await everySize(theirs, at('l05-signed'));
    } else {
      await page.reload();
      await everySize(page, at('20-your-turn'));
      await page.getByRole('link', { name: 'Read and sign' }).click();
      await everySize(page, at('21-sign'));
      await page.getByRole('button', { name: /^Sign as / }).click();
      await expect(title(page, 'Everyone has signed')).toBeVisible();
    }

    // The money, then the keys.
    await opens(
      phone,
      linkIn((await latestEmail(email, 'Everyone has signed')).text, 'See how to pay'),
      renter,
    );
    await enterLinkCode(phone, email);
    await expect(title(phone, '€4,800, then the keys')).toBeVisible();
    await everySize(phone, at('r20-how-to-pay'));
    await phone.getByRole('button', { name: 'I’ve paid' }).click();
    await expect(title(phone, 'Thanks. We’re watching for it')).toBeVisible();
    await everySize(phone, at('r21-watching'));
    await page.goto('/my-homes');
    await expect(card(page, 'Has €4,800 arrived?')).toBeVisible();
    await everySize(page, at('22-has-it-arrived'));
    await page.getByRole('button', { name: 'Yes, it’s in' }).click();
    await expect(card(page, 'It’s let')).toBeVisible();
    await everySize(page, at('23-let'));
    await phone.reload();
    await everySize(phone, at('r22-keys'));

    // One fewer is a better letting: bring these down with it. One more is asked about first.
    expect(lister.made, 'whoever lets the home').toHaveLength(MOST[mode]);
    expect(renter.made, 'the renter').toHaveLength(MOST.renter);
    expect(landlord.made, 'the landlord').toHaveLength(isOwner ? 0 : MOST.landlord);
  });
}
