import { expect, type Page, test } from '@playwright/test';
import { justMe, peopleWhoCame, signsUp } from './homes';

/**
 * Anybody may press anything, in any order. An agent and two renters press whatever is in front
 * of them, typing sense and nonsense, and nothing may break: no error, no empty screen, no words
 * a program wrote, nothing off the side. RANDOM_SEED and RANDOM_PRESSES ask for another run; the
 * one in CI is always the same, so a failure can be had again.
 */
const SEED = Number(process.env.RANDOM_SEED ?? 7);
const PRESSES = Number(process.env.RANDOM_PRESSES ?? 160);

const TYPED = [
  '',
  'a',
  'Sam Lee',
  'sam@example.com',
  '2400',
  '-1',
  '2027-02-30',
  'xx 99',
  '<b>hi</b>',
];
const OFF_LIMITS = /sign out|^Gaff$|google|apple|connect|outlook|gmail|testing/i;

test('Whatever is pressed, in whatever order, nothing breaks', async ({ page, browser }) => {
  test.setTimeout(300_000);
  const to = await signsUp(page, 'Larkfield Lettings');
  const [ana, femi] = await peopleWhoCame(browser, page, to, ['Ana', 'Femi']);
  await justMe(ana!);

  let seed = SEED;
  const pick = (n: number) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return (seed >> 8) % n;
  };
  const pressed: string[] = [];
  const faults: string[] = [];
  const fault = (what: string) => faults.push(`${what}\n  after: ${pressed.slice(-8).join(' > ')}`);

  const side = (who: string, on: Page, start: string) => {
    on.on('pageerror', (error) => fault(`${who}: ${error.message}`));
    on.on('response', (answer) => {
      if (answer.status() >= 500)
        fault(`${who}: ${answer.status()} ${new URL(answer.url()).pathname}`);
    });
    on.on('dialog', (dialog) => void dialog.dismiss());
    return { who, on, start, path: new URL(start, page.url()).pathname };
  };
  const sides = [
    side('agent', page, '/my-homes'),
    side('Ana', ana!.page, ana!.link),
    side('Femi', femi!.page, femi!.link),
  ];
  for (const { on, start } of sides) await on.goto(start);

  for (let i = 0; i < PRESSES && faults.length === 0; i++) {
    const { who, on, start, path } = sides[pick(sides.length)]!;
    const root = (await on.getByRole('dialog').count()) ? on.getByRole('dialog').last() : on;
    for (const box of await root
      .locator(
        'input:not([type=radio]):not([type=checkbox]):not([type=file]):visible, textarea:visible',
      )
      .all()) {
      if (pick(3) > 0) continue;
      const isDate = (await box.getAttribute('type').catch(() => null)) === 'date';
      await box
        .fill(isDate ? '2027-03-01' : TYPED[pick(TYPED.length)]!, { timeout: 1000 })
        .catch(() => undefined);
    }
    const things = await root
      .locator(
        'button:visible:enabled, a[href]:visible, input[type=radio]:visible, [role=menuitem]:visible',
      )
      .all();
    const thing = things[pick(Math.max(1, things.length))];
    const said = thing
      ? (await thing.getAttribute('aria-label').catch(() => '')) ||
        (await thing.textContent({ timeout: 1000 }).catch(() => '')) ||
        'a choice'
      : '';
    const href = (await thing?.getAttribute('href').catch(() => null)) ?? '';
    const stays = !href || /^(\/my-homes|\/r\/|\?|#)/.test(href) || href.includes(path);
    if (!thing || OFF_LIMITS.test(said) || !stays || /\.ics|papers\//.test(href)) {
      if (things.length < 3) await on.goto(start);
      continue;
    }
    pressed.push(`${who}: ${said.trim().replace(/\s+/g, ' ').slice(0, 40)}`);
    await thing.click({ timeout: 1500 }).catch(() => undefined);
    await on.waitForLoadState('domcontentloaded');
    await on.waitForTimeout(120);
    const words = (await on.locator('body').innerText()).replace(/\s+/g, ' ');
    const odd =
      /.{0,40}(?:undefined|NaN|\[object|\bnull\b|Infinity|Application error|went wrong).{0,40}/.exec(
        words,
      );
    if (odd) fault(`${who} read: ${odd[0]}`);
    if (words.length < 12) fault(`${who} has an empty screen at ${new URL(on.url()).pathname}`);
    const wide = await on.evaluate(() => {
      const edge = window.innerWidth + 1;
      if (document.documentElement.scrollWidth <= edge) return null;
      const out = [...document.querySelectorAll('body *')].filter(
        (each) => each.getBoundingClientRect().right > edge,
      );
      const what = out.at(-1);
      return `${location.pathname}: ${what?.tagName} ${what?.className} "${what?.textContent?.slice(0, 40)}"`;
    });
    if (wide) fault(`${who}: off the side at ${wide}`);
    const now = new URL(on.url()).pathname;
    if (!now.startsWith('/my-homes') && !now.startsWith('/r/')) await on.goto(start);
  }
  expect(faults).toEqual([]);
  expect(pressed.length).toBeGreaterThan(PRESSES / 4);
});
