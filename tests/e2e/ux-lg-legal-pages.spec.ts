import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from '../../playwright.config';
import { aPng } from '../fixtures/photos';
import {
  addHomeThroughUi,
  afterGoingLive,
  expectAccessible,
  expectNoSidewaysScroll,
  homeIdIn,
  openAccountMenu,
  screenshot,
  signUpOperator,
  toGoLiveThroughUi,
} from './support';

/**
 * Gaff's legal pages (UX-LG-1 to UX-LG-11): the terms, the privacy notice, the cookies page, the
 * data processing terms and each lister's notice to renters, and the few places they're shown.
 */

const widths = [390, 1280] as const;
const viewport = (width: number) => ({ width, height: width === 390 ? 844 : 900 });

const pages = [
  { path: '/terms', title: 'Terms of use', section: 'How search results are ordered' },
  { path: '/privacy', title: 'Privacy notice', section: 'Your rights' },
  { path: '/cookies', title: 'Cookies', section: 'Turning cookies off' },
  {
    path: '/terms/data-processing',
    title: 'Data processing terms',
    section: 'If something goes wrong',
  },
] as const;

async function asSystem<T extends pg.QueryResultRow>(sql: string, params: unknown[]): Promise<T[]> {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query('begin');
    await client.query("select set_config('app.rls_bypass', 'on', true)");
    const { rows } = await client.query<T>(sql, params);
    await client.query('commit');
    return rows;
  } finally {
    await client.end();
  }
}

/** A heading is in the part of the page on the screen. */
async function expectOnScreen(page: Page, name: RegExp): Promise<void> {
  const heading = page.getByRole('heading', { level: 2, name });
  await expect(heading).toBeInViewport();
}

test('UX-LG-1, UX-LG-3, UX-LG-5 to UX-LG-7: the terms, the privacy notice, the cookies page and the data processing terms open for anyone, at both widths', async ({
  page,
}) => {
  test.slow();
  for (const { path, title, section } of pages) {
    for (const width of widths) {
      await page.setViewportSize(viewport(width));
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
      // Each says when its words last changed: the privacy notice and the cookies page on 16
      // December (Q74), the others on the 15th.
      await expect(page.getByText(/^Last updated 1[56] December 2026$/)).toBeVisible();
      await expect(
        page.getByRole('heading', { level: 2, name: 'The short version' }),
      ).toBeVisible();
      // No navigation: the wordmark, the page, and the other legal pages at its foot.
      await expect(page.getByRole('banner').getByRole('link')).toHaveCount(1);
      const foot = page.getByRole('contentinfo').getByRole('navigation', {
        name: 'Terms and privacy',
      });
      await expect(foot.getByRole('link')).toHaveText([
        'Terms',
        'Privacy',
        'Cookies',
        'Data processing terms',
      ]);

      // UX-DS-27: the links to each section are behind "On this page" on a phone, and beside
      // the text on a desktop. Either way one press reaches a section.
      const contents = page.getByRole('navigation', { name: 'On this page' });
      await expect(contents).toHaveCount(1);
      if (width === 390) {
        await expect(contents.getByRole('link', { name: section })).toBeHidden();
        await contents.getByText('On this page').click();
      }
      await contents.getByRole('link', { name: section }).click();
      await expectOnScreen(page, new RegExp(`^\\d+\\. ${section}$`));
      await expect(page).toHaveURL(/#[a-z-]+$/);

      await expectNoSidewaysScroll(page);
      await expectAccessible(page);
      await page.goto(path);
      await screenshot(page, `ux-lg${path.replaceAll('/', '-')}-${width}`);
    }
  }

  // The notices don't print a blank where the company's details will go.
  await page.goto('/terms');
  await expect(page.getByText(/\bnull\b|\bundefined\b/)).toHaveCount(0);

  // UX-LG-6: every cookie is in a table, and the page says why there is no banner.
  await page.goto('/cookies');
  const cookies = page.getByRole('table', { name: 'Gaff’s own cookies' });
  await expect(cookies.getByText('better-auth.session_token', { exact: true })).toBeVisible();
  await expect(cookies.getByText('gaff_last_method', { exact: true })).toBeVisible();
  await expect(page.getByText('so there’s no cookie banner to answer')).toBeVisible();
  // And there is none: opening Gaff signed out sets no cookie at all.
  await page.context().clearCookies();
  await page.goto('/cookies');
  await page.goto('/terms');
  expect(await page.context().cookies()).toEqual([]);

  // UX-LG-5: the notice names who handles details, and where.
  await page.goto('/privacy');
  const companies = page.getByRole('table', { name: 'Companies that handle details for Gaff' });
  for (const company of ['Vercel', 'Supabase', 'Resend', 'Sinch', 'Google', 'Apple']) {
    await expect(companies.getByText(company, { exact: true })).toBeVisible();
  }
  // A link between the pages works.
  await page.getByRole('link', { name: 'cookies page' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Cookies' })).toBeVisible();
});

test('UX-LG-8 to UX-LG-11: a lister agrees at their first go-live, and a renter finds the notices where their details are asked for', async ({
  browser,
  page,
}) => {
  test.slow();
  const agency = `Halcyon Lettings ${String(Date.now()).slice(-5)}`;
  await signUpOperator(page, agency);

  // UX-LG-11 (Q64): the first go-live is where a lister agrees, in one line with two links.
  await addHomeThroughUi(page, '21 Ranelagh Road');
  await page
    .getByLabel('Choose photos')
    .setInputFiles([{ name: 'front.png', mimeType: 'image/png', buffer: aPng([36, 99, 168]) }]);
  await expect(page.getByRole('list', { name: 'Photos' }).getByRole('img')).toHaveCount(1);
  const lettingId = homeIdIn(page.url());
  await toGoLiveThroughUi(page);
  const agree = page.getByRole('paragraph').filter({ hasText: 'Going live means you agree' });
  await expect(agree).toBeVisible();
  await expect(agree.getByRole('link', { name: /^terms/ })).toHaveAttribute('href', '/terms');
  await expect(agree.getByRole('link', { name: /^data processing terms/ })).toHaveAttribute(
    'href',
    '/terms/data-processing',
  );
  await expectAccessible(page);
  await screenshot(page, 'ux-lg-go-live');
  await page.getByRole('button', { name: 'Start taking enquiries' }).click();
  await expect(page.getByRole('heading', { name: / is live$/ })).toBeVisible();
  await page.getByRole('checkbox', { name: 'No', exact: true }).check();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await afterGoingLive(page);

  // It isn't asked again: the lister has agreed.
  await addHomeThroughUi(page, '22 Ranelagh Road');
  await toGoLiveThroughUi(page);
  await expect(page.getByText(/Going live means you agree/)).toHaveCount(0);

  // UX-LG-9: signed in, the pages are on Help.
  await page.goto('/today');
  const menu = await openAccountMenu(page);
  await menu.getByRole('menuitem', { name: 'Help' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible();
  const help = page.getByRole('list', { name: 'Terms and privacy' });
  await expect(help.getByRole('link')).toHaveText([
    'Terms',
    'Privacy',
    'Cookies',
    'Data processing terms',
  ]);
  await expectAccessible(page);

  const [home] = await asSystem<{ ref: string; slug: string }>(
    `select l.public_ref as ref, o.inbound_slug as slug from lettings l
     join organisations o on o.id = l.organisation_id where l.id = $1`,
    [lettingId],
  );

  for (const width of widths) {
    const context = await browser.newContext({ viewport: viewport(width), locale: 'en-IE' });
    const visitor = await context.newPage();

    // UX-LG-9: signed out, the foot of a home's page has the three.
    await visitor.goto(`/homes/${home!.ref}`);
    const foot = visitor.getByRole('navigation', { name: 'Terms and privacy' });
    await expect(foot.getByRole('link')).toHaveText(['Terms', 'Privacy', 'Cookies']);
    await expect(foot.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
    // UX-LG-6: as the cookies page says, searching and looking at homes keeps no cookie.
    await visitor.goto('/');
    await expect(visitor.getByRole('main')).toBeVisible();
    await visitor.goto(`/homes/${home!.ref}`);
    expect(await context.cookies()).toEqual([]);
    await expectNoSidewaysScroll(visitor);
    await expectAccessible(visitor);

    // UX-LG-10 (GDPR Article 13): the screen that takes a name and an email links to the
    // lister's own notice, beside the flow, so nothing typed is lost.
    await visitor
      .getByRole('complementary', { name: 'Ask to view' })
      .getByRole('link', { name: 'Ask to view' })
      .click();
    await expect(
      visitor.getByRole('heading', { level: 1, name: 'Who should we reply to?' }),
    ).toBeVisible();
    const notice = visitor.getByRole('link', { name: /^How your details are used/ });
    await expect(notice).toBeVisible();
    await expect(notice).toHaveAttribute('href', `/privacy/${home!.slug}`);
    await expect(notice).toHaveAttribute('target', '_blank');
    await expectAccessible(visitor);

    // UX-LG-8: the lister's notice covers every stage, in the frame of a renter's page.
    await visitor.goto(`/privacy/${home!.slug}`);
    await expect(
      visitor.getByRole('heading', { level: 1, name: 'How we use your details' }),
    ).toBeVisible();
    await expect(visitor.getByText(`${agency} is responsible for your details.`)).toBeVisible();
    for (const heading of [
      'What we ask for, and when',
      'An AI assistant helps, and a person decides',
      'Who sees your details',
      'How long we keep them',
      'Your rights',
    ]) {
      await expect(visitor.getByRole('heading', { level: 2, name: heading })).toBeVisible();
    }
    const stages = visitor.getByRole('table', { name: 'What is collected at each stage' });
    await expect(stages.getByText('If you’re chosen, or you’re the backup')).toBeVisible();
    await expect(
      visitor.getByText('deleted automatically 30 days after it’s let or the letting closes'),
    ).toBeVisible();
    await expect(
      visitor.getByRole('link', { name: 'Gaff’s privacy notice' }).first(),
    ).toBeVisible();
    await expectNoSidewaysScroll(visitor);
    await expectAccessible(visitor);
    await screenshot(visitor, `ux-lg-lister-notice-${width}`);
    await context.close();
  }
});
