import { test, expect } from '@playwright/test';
import { signUpLandlord, expectAccessible, expectNoSidewaysScroll } from './support';
import { aPng } from '../fixtures/photos';

for (const exact of [false, true])
  test(
    'Private landlord can resume, review, verify once and publish with ' +
      (exact ? 'exact location' : 'area only'),
    async ({ page }) => {
      test.setTimeout(120000);
      const output = !exact && process.env.PRIVATE_LISTING_REVIEW;
      const button = (name: string) => page.getByRole('button', { name, exact: true });
      const click = async (name: string) => button(name).click();
      const next = () => click('Next');
      const capture = async (
        n: number | 'type' | '12-custom' | 'calendar' | 'selected-date' | 'phone',
      ) => {
        if (!output) return;
        await page.waitForTimeout(380);
        await page.evaluate(() => document.fonts.ready);
        for (const width of [390, 1280]) {
          await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
          await page.waitForTimeout(180);
          if (n === 18 && width === 390) {
            // Put fixed mobile controls at the foot of the full-page capture.
            await page.setViewportSize({
              width,
              height: await page.evaluate(() => document.documentElement.scrollHeight),
            });
          }
          await expectNoSidewaysScroll(page);
          await page.screenshot({
            path: output + '/' + width + '-' + n + '.png',
            fullPage: true,
            style: 'footer{position:static!important}',
          });
        }
      };
      await signUpLandlord(page, 'Mary Byrne', { verified: false });
      await expect(page.getByRole('heading', { name: 'Enter your address' })).toBeVisible();
      await expect(button('Save and exit')).toHaveCount(0);
      await expect(button('Back')).toHaveCount(0);
      await expect(page.getByRole('progressbar', { name: 'Step 1 of 13' })).toBeVisible();
      await capture(1);
      const address = page.getByRole('combobox', { name: 'Eircode or address' });
      await address.fill('Ranelagh');
      await expect(page.getByRole('option').first()).toBeVisible();
      await capture(2);
      await page.getByRole('option').first().click();
      await next();
      await expect(
        page.getByRole('heading', { name: 'How should renters see your location?' }),
      ).toBeVisible();
      const visibility = page.getByRole('switch', { name: 'Show exact location' });
      await expect(visibility).toBeChecked();
      await expect(visibility).toHaveAccessibleDescription(
        'Let renters see the street address and map pin on the listing.',
      );
      await expect(page.getByText('12 Ranelagh Road', { exact: false })).toBeVisible();
      await expect(page.locator('[data-home-map] [data-pin]')).toBeVisible();
      await expect(page.getByText(/D06 F2X3/)).toHaveCount(0);
      await expectAccessible(page);
      await capture(3);
      if (exact) await click('Confirm pin');
      else {
        await click('Check or adjust pin');
        await expect(page.getByText(/D06 F2X3/)).toBeVisible();
        await click('Cancel');
        await expect(visibility).toBeChecked();
        await click('Check or adjust pin');

        const hint = page.getByText('Drag the map to move the pin');
        await expect(hint).toBeVisible();
        await expect(page.getByText(/10 metres|approximate location/)).toHaveCount(0);
        const map = page.getByRole('group', { name: 'Map for placing the home’s pin' });
        const rect = (await map.boundingBox())!;
        const x = rect.x + rect.width / 2,
          y = rect.y + rect.height / 2;
        const road = map.locator('polyline').first();
        const original = await road.getAttribute('points');
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 18, y + 15, { steps: 5 });
        await page.mouse.up();
        await expect(hint).toHaveCount(0);
        await expect(road).not.toHaveAttribute('points', original!);
        const moved = await road.getAttribute('points');
        await click('Zoom out');
        await expect(road).not.toHaveAttribute('points', moved!);
        await click('Zoom in');
        await expect(road).toHaveAttribute('points', moved!);
        await button('Move the pin up').press('ArrowDown');
        await expect(road).not.toHaveAttribute('points', moved!);
        await expectAccessible(page);
        await click('Done');
        await visibility.click();
        await expect(visibility).not.toBeChecked();
        await expect(page.locator('[data-home-map] [data-area]')).toBeVisible();
        await expect(page.getByText(/12 Ranelagh Road|D06 F2X3/)).toHaveCount(0);
        await capture(4);
        await next();
      }
      await expect(button('Apartment')).toBeVisible();
      await expect(button('Next')).toBeDisabled();
      await click('Back');
      await expect(visibility).toBeChecked({ checked: exact });
      await next();
      await click('Apartment');
      await capture('type');
      await next();
      await click('Add Double bedrooms');
      await click('Add Single bedrooms');
      await capture(5);
      await click('Save and exit');
      await page.waitForURL(/\/lettings$/);
      await expect(page.getByRole('link', { name: /12 Ranelagh Road/ })).toBeVisible();
      await page.goto('/lettings/new');
      await capture(0);
      await page.getByRole('link', { name: /12 Ranelagh Road/ }).click();
      await expect(page.getByRole('heading', { name: 'How many rooms are there?' })).toBeVisible();
      await next();
      await click('Furnished');
      await capture(6);
      await next();
      const facilities = [
        'Parking',
        'Bike storage',
        'Broadband',
        'Lift',
        'Washing machine',
        'Tumble dryer',
        'Dishwasher',
        'Step-free access',
        'Garden or patio',
        'Balcony or terrace',
        'Pets allowed',
        'Smoking allowed',
      ];
      await expect(page.getByRole('heading', { name: 'House rules' })).toHaveCount(0);
      for (const name of facilities) {
        await expect(button(name)).toHaveAttribute('aria-pressed', 'false');
        await click(name);
        await expect(button(name)).toHaveAttribute('aria-pressed', 'true');
      }
      if (!exact) {
        await click('Pets allowed');
        await click('Smoking allowed');
      }
      await expectAccessible(page);
      for (const [width, cols] of [
        [390, 2],
        [768, 3],
        [1280, 4],
      ] as const) {
        await page.setViewportSize({ width, height: 900 });
        await expectNoSidewaysScroll(page);
        const first = await button('Parking').boundingBox();
        expect((await button(facilities[cols - 1]!).boundingBox())!.y).toBe(first!.y);
        expect((await button(facilities[cols]!).boundingBox())!.y).toBeGreaterThan(first!.y);
      }
      await capture(7);
      await next();
      const issueDate = page.getByRole('group', { name: 'BER certificate issue date' });
      const rating = page.getByRole('group', { name: 'BER rating' });
      const number = page.getByLabel('BER number (optional)');
      const exempt = rating.getByRole('button', { name: 'BER exempt' });
      await expect(issueDate.getByText('BER certificate issue date')).toBeVisible();
      await expect(issueDate.getByRole('button')).toHaveCount(2);
      await expect(rating).toHaveCount(0);
      await expect(number).toHaveCount(0);
      await click('Before 24 May 2026');
      await expect(rating.getByText('BER rating')).toBeVisible();
      await expect(exempt).toHaveCount(0);
      await click('B1');
      await click('On or after 24 May 2026');
      await expect(rating.getByText('BER rating')).toBeVisible();
      await expect(button('B1')).toHaveCount(0);
      await number.fill('123456789');
      await exempt.click();
      await expect(exempt).toHaveAttribute('aria-pressed', 'true');
      await expect(number).toHaveCount(0);
      await click('Before 24 May 2026');
      await expect(exempt).toHaveCount(0);
      await next();
      await expect(page.getByText('Select the rating on your BER certificate.')).toBeVisible();
      await click('On or after 24 May 2026');
      await expect(exempt).toHaveAttribute('aria-pressed', 'false');
      await expect(number).toHaveValue('');
      await click(exact ? 'BER exempt' : 'B');
      if (!exact) await number.fill('123456789');
      await expectAccessible(page);
      await capture(8);
      await next();
      await expect(page.getByLabel('Choose photos')).toBeAttached();
      await expectAccessible(page);
      await capture(9);
      let uploader = page;
      if (exact) {
        await page.setViewportSize({ width: 1280, height: 900 });
        await click('Add from phone');
        await expect(page.getByRole('dialog').getByText(/Scan with your phone/)).toBeVisible();
        const draft = new URL(page.url()).searchParams.get('draft');
        expect(draft).toBeTruthy();
        uploader = await page.context().newPage();
        await uploader.setViewportSize({ width: 390, height: 844 });
        const qr = page.getByRole('link', { name: /Open this draft’s photos/ });
        const href = await qr.getAttribute('href');
        expect(new URL(href!).searchParams.get('next')).toBe('/lettings/new/photos/' + draft);
        await uploader.goto(href!);
        await expect(uploader.getByRole('heading', { name: 'Add photos' })).toBeVisible();
      }
      const files = process.env.PRIVATE_REVIEW_PHOTOS;
      await uploader.getByLabel('Choose photos').setInputFiles(
        files
          ? ['living', 'kitchen', 'bed'].map((name) => files + '/' + name + '.jpg')
          : [20, 90, 160].map((n) => ({
              name: n + '.png',
              mimeType: 'image/png',
              buffer: aPng([n, 60, 150]),
            })),
      );
      const selection = uploader.getByRole('dialog', { name: 'Upload photos' });
      await expect(selection.getByText('3 photos selected')).toBeVisible();
      await expect(selection.getByRole('img')).toHaveCount(3);
      if (!exact) {
        await capture(90);
        await click('Remove selected photo 3');
        await expect(selection.getByText('2 photos selected')).toBeVisible();
        await selection
          .getByLabel('Choose photos')
          .setInputFiles(
            files
              ? [files + '/bed.jpg']
              : [{ name: '160.png', mimeType: 'image/png', buffer: aPng([160, 60, 150]) }],
          );
      }
      await selection.getByRole('button', { name: 'Upload', exact: true }).click();
      if (exact) {
        await expect(page.getByText('3 photos in your draft')).toBeVisible({ timeout: 20000 });
        await click('Done');
        await uploader.close();
      }
      const gallery = page.getByRole('list', { name: 'Photos' });
      await expect(gallery.getByRole('img')).toHaveCount(3, { timeout: 20000 });
      await expect(page.getByRole('heading', { name: 'Arrange your photos' })).toBeVisible();
      await expect(page.getByText('Drag to reorder.', { exact: true })).toBeVisible();
      await expect(page.getByText('3 photos', { exact: true })).toHaveCount(0);
      await expect(page.getByText('Cover photo', { exact: true })).toHaveCount(1);
      const more = gallery.getByRole('button', { name: 'Add more', exact: true });
      const plus = button('Add photos');
      await page.setViewportSize({ width: 1280, height: 900 });
      await expect(button('Add from phone')).not.toBeVisible();
      await plus.press('ArrowDown');
      const computer = page.getByRole('menuitem', { name: 'Add from computer' });
      const phone = page.getByRole('menuitem', { name: 'Add from phone' });
      await expect(computer).toBeFocused();
      await expect(phone).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(plus).toBeFocused();
      await more.click();
      await expect(computer).toBeVisible();
      await expect(phone).toBeVisible();
      if (exact) {
        await phone.click();
        await expect(page.getByRole('dialog').getByText(/Scan with your phone/)).toBeVisible();
        await click('Done');
        await expect(page.getByRole('dialog')).not.toBeVisible();
      } else {
        const [picker] = await Promise.all([page.waitForEvent('filechooser'), computer.click()]);
        await picker.setFiles({
          name: 'extra.png',
          mimeType: 'image/png',
          buffer: aPng([132, 80, 208]),
        });
        await expect(selection.getByText('1 photo selected')).toBeVisible();
        await selection.getByRole('button', { name: 'Cancel' }).click();
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await expectNoSidewaysScroll(page);
      for (const trigger of [plus, more]) {
        const [picker] = await Promise.all([page.waitForEvent('filechooser'), trigger.click()]);
        await picker.setFiles([]);
      }
      await page.setViewportSize({ width: 1280, height: 900 });
      await expect(gallery.getByRole('img')).toHaveCount(3);
      if (!exact) {
        const tiles = gallery.getByRole('listitem');
        const original = await gallery.getByRole('img').nth(1).getAttribute('src');
        await tiles.nth(1).dragTo(tiles.nth(2));
        await expect(gallery.getByRole('img').nth(2)).toHaveAttribute('src', original!);
        await expect(button('Next')).toBeEnabled();
      }
      const second = await gallery.getByRole('img').nth(1).getAttribute('src');
      await click('Photo 2 of 3');
      await page.getByRole('menuitem', { name: 'Make cover photo' }).click();
      await expect(gallery.getByRole('img').first()).toHaveAttribute('src', second!);
      await expect(button('Next')).toBeEnabled();
      const tour = page.getByLabel('Video tour (optional)');
      await tour.fill('https://youtube.com/channel/not-a-tour');
      await next();
      await expect(page.getByText(/Enter a YouTube or Vimeo/)).toBeVisible();
      const provider = exact ? 'Vimeo' : 'YouTube';
      const url = exact
        ? 'https://vimeo.com/123456789'
        : 'https://www.youtube.com/watch?v=abc123def45';
      await tour.fill(exact ? url : 'https://youtu.be/abc123def45?si=example');
      await expect(page.getByRole('link', { name: /Preview on/ })).toHaveCount(0);
      await expect(page.getByRole('checkbox', { name: /Use photos to draft/ })).toHaveCount(0);
      await expect(button('Use details only')).toHaveCount(0);
      await expect(page.getByText(/Our AI provider uses/)).toHaveCount(0);
      await expectAccessible(page);
      await capture(10);
      await next();
      const desc = page.getByLabel('Property description');
      await expect(desc).toBeVisible();
      await expect(button('Drafting…')).toHaveCount(0);
      await expect(desc).not.toHaveValue('');
      await desc.fill('Separate utility room');
      await click('Improve with AI');
      await expect(desc).toHaveValue(/Separate utility room\./);
      await click('Undo');
      await expect(desc).toHaveValue('Separate utility room');
      await desc.fill(
        'A furnished two-bedroom apartment in Ranelagh, Dublin 6. The open-plan kitchen and living space opens onto a balcony. There’s a double bedroom, a single bedroom and a bathroom.',
      );
      await capture(11);
      await next();
      const rent = page.getByLabel('Monthly rent');
      const deposit = page.getByLabel('Deposit amount');
      await expect(page.getByRole('link', { name: /RTB/ })).toHaveCount(0);
      await expect(button('One month’s rent')).toHaveAttribute('aria-pressed', 'true');
      await expect(deposit).toHaveCount(0);
      await rent.fill('2400');
      await capture(12);
      await click('Other amount');
      await expect(rent).toHaveCSS('height', '48px');
      await expect(deposit).toHaveCSS('height', '48px');
      await deposit.fill('2400.01');
      await next();
      await expect(page.getByRole('main').getByRole('alert')).toContainText(
        'Enter a deposit up to one month’s rent.',
      );
      await deposit.fill('1200');
      await capture('12-custom');
      await expectAccessible(page);
      if (!exact) {
        await click('No deposit');
        await expect(deposit).toHaveCount(0);
        await click('One month’s rent');
      }
      await next();
      await expect(page.locator('input[type=date]')).toHaveCount(0);
      const availability = page.getByRole('group', { name: 'Available from' });
      const calendar = page.getByRole('dialog', { name: 'Choose a date' });
      await click('Immediately');
      await click('Choose a date');
      await expect(calendar.getByRole('grid')).toBeVisible();
      await expect(calendar.getByRole('button', { name: 'Previous month' })).toBeDisabled();
      await page.keyboard.press('Escape');
      await expect(button('Choose a date')).toBeFocused();
      await expect(button('Immediately')).toHaveAttribute('aria-pressed', 'true');
      await button('Choose a date').press('ArrowDown');
      await expect(calendar.locator('[aria-current=date]')).toBeFocused();
      await page.keyboard.press('ArrowRight');
      await capture('calendar');
      await page.keyboard.press('Enter');
      await expect(calendar).toBeHidden();
      const chosen = availability.getByRole('button', { pressed: true });
      await expect(chosen).toHaveText(/\d+ [A-Za-z]+/);
      await expect(chosen).toBeFocused();
      const chosenDay = await chosen.innerText();
      await chosen.click();
      await expect(calendar.getByRole('button', { name: chosenDay, exact: true })).toBeFocused();
      await page.keyboard.press('Escape');
      await click('1 year');
      await capture('selected-date');
      await expectAccessible(page);
      if (!exact) {
        await click('Immediately');
        await expect(button('Choose a date')).toHaveAttribute('aria-pressed', 'false');
      }
      await capture(13);
      await next();
      await expect(
        page.getByRole('heading', { name: 'Show your phone number on the listing?' }),
      ).toBeVisible();
      const phoneField = page.getByRole('textbox', { name: 'Phone number' });
      await expect(button('Keep it private')).toHaveAttribute('aria-pressed', 'true');
      await expect(phoneField).toHaveCount(0);
      await expect(page.getByText('Mary Byrne')).toHaveCount(0);
      await expectAccessible(page);
      await capture(14);
      await click('Show my number');
      await phoneField.fill('123');
      await next();
      await expect(page.getByText('Enter a valid phone number.')).toBeVisible();
      await phoneField.fill('087 123 4567');
      await capture('phone');
      await expectAccessible(page);
      await click('Keep it private');
      await expect(phoneField).toHaveCount(0);
      if (exact) {
        await click('Show my number');
        await expect(phoneField).toHaveValue('087 123 4567');
      }
      await next();
      await expect(
        page.getByText(exact ? 'Through Gaff and by phone · 087 123 4567' : 'Through Gaff', {
          exact: true,
        }),
      ).toBeVisible();
      const heading = exact ? '12 Ranelagh Road, Ranelagh, Dublin 6' : 'Ranelagh, Dublin 6';
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
      await expect(
        page.locator('[data-home-map] ' + (exact ? '[data-pin]' : '[data-area]')).first(),
      ).toBeVisible();
      await expect(page.getByText('1 single, 1 double', { exact: false })).toBeVisible();
      if (!exact) await expect(page.getByText(/Available now/)).toBeVisible();
      await expect(button('Edit property')).toHaveCount(0);
      await click('Edit property type');
      await expect(
        page.getByRole('heading', { name: 'What type of property are you letting?' }),
      ).toBeVisible();
      await click('Save changes');
      await click('Edit Enquiries');
      if (exact) {
        await expect(phoneField).toHaveValue('087 123 4567');
        await phoneField.fill('087 765 4321');
      } else {
        await expect(phoneField).toHaveCount(0);
      }
      await click('Save changes');
      await expect(
        page.getByText(exact ? 'Through Gaff and by phone · 087 765 4321' : 'Through Gaff', {
          exact: true,
        }),
      ).toBeVisible();
      await expect(button('Verify identity')).toBeVisible();
      if (exact)
        await expect(page.getByText('12 Ranelagh Road', { exact: false }).first()).toBeVisible();
      else await expect(page.getByText('12 Ranelagh Road', { exact: false })).toHaveCount(0);
      if (exact) await expect(page.getByText('Exempt', { exact: true })).toBeVisible();
      await expect(button('Video tour')).toBeVisible();
      await expect(
        page.getByText(exact ? '€1,200 deposit' : '€2,400 deposit', { exact: false }),
      ).toBeVisible();
      await capture(15);
      await click('Change visibility');
      await expect(visibility).toBeChecked({ checked: exact });
      await click('Save changes');
      await click('Edit Public location');
      await next();
      await expect(
        page.getByRole('heading', { name: 'How should renters see your location?' }),
      ).toBeVisible();
      await expect(visibility).toBeChecked({ checked: exact });
      await click('Save changes');
      await click('Edit Rooms');
      await click('Save changes');
      await click('Verify identity');
      await click('The ID and selfie match');
      await expect(button('Publish listing')).toBeVisible({ timeout: 15000 });
      await capture(16);
      await click('Publish listing');
      await expect(page.getByText('Your listing is live')).toBeVisible({ timeout: 10000 });
      await capture(17);
      await page.getByRole('link', { name: 'View listing' }).click();
      await page.waitForURL(/\/homes\//);
      await page.context().clearCookies();
      await page.reload();
      await expect(page.locator('h1')).toHaveText(heading);
      const contact = page.locator('[data-action-bar]');
      await expect(contact).toContainText('€2,400 a month');
      await expect(contact).toContainText(exact ? '€1,200 deposit' : '€2,400 deposit');
      await expect(contact.getByText('Identity verified')).toBeVisible();
      await expect(page.getByRole('region', { name: 'Let by' })).toHaveCount(1);
      await expect(page.locator('section[aria-labelledby="letting-details"]')).not.toContainText(
        'Deposit',
      );
      if (!exact)
        await expect(page.locator('[data-private-home] header')).toContainText(
          'BER number 123456789',
        );
      await expect(page.locator('section[aria-labelledby="letting-details"]')).toContainText(
        '1 single, 1 double',
      );
      await expect(page.locator('section[aria-labelledby="features"]')).not.toContainText(
        /Deposit|Bedroom types|Video tour|BER number/,
      );
      const player = exact
        ? 'https://player.vimeo.com/video/123456789'
        : 'https://www.youtube-nocookie.com/embed/abc123def45';
      await page.route(player + '**', (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Tour' }),
      );
      await expect(page.locator('dialog iframe')).toHaveCount(0);
      await button('Video tour').click();
      const viewer = page.getByRole('dialog');
      await expect(viewer.frameLocator('iframe').getByText('Tour')).toBeVisible();
      await expect(viewer.getByRole('link', { name: 'Open on ' + provider })).toHaveAttribute(
        'href',
        url,
      );
      await viewer.getByRole('button', { name: 'Next' }).click();
      await expect(viewer.locator('iframe')).toHaveCount(0);
      await page.keyboard.press('ArrowLeft');
      await expect(viewer.locator('iframe')).toHaveCount(0);
      await viewer.getByRole('button', { name: 'Video tour' }).click();
      await expect(viewer.frameLocator('iframe').getByText('Tour')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(button('Video tour')).toBeFocused();
      await expect(page.getByRole('link', { name: 'Enquire', exact: true }).first()).toBeVisible();
      await expect(page.locator('a[href="tel:0871234567"]')).toHaveCount(0);
      if (exact) await expect(page.locator('a[href="tel:0877654321"]').first()).toBeVisible();
      else await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
      await expect(page.locator('body')).toContainText('Ranelagh');
      await expect(page.getByText('Minimum lease', { exact: true })).toBeVisible();
      await expect(page.getByText('1 year', { exact: true })).toBeVisible();
      await expect(page.locator('body')).not.toContainText('Not indoors');
      await expect(page.locator('body')).not.toContainText('No pets');
      await page
        .getByRole('button', { name: /Show all \d+ features$/ })
        .first()
        .click();
      const sheet = page.getByRole('dialog');
      for (const name of facilities.slice(0, 10)) await expect(sheet).toContainText(name);
      for (const name of ['Pets allowed', 'Smoking allowed'])
        await expect(sheet.getByText(name)).toHaveCount(exact ? 1 : 0);
      await page.keyboard.press('Escape');
      if (exact) {
        await expect(page.locator('body')).toContainText('12 Ranelagh Road');
        await expect(page.getByRole('link', { name: /Get directions/ })).toBeVisible();
        await expect(page.getByText('Approximate location')).toHaveCount(0);
      } else {
        await expect(page.locator('body')).not.toContainText('12 Ranelagh Road');

        await expect(page.getByText('Approximate location')).toBeVisible();
        await expect(page.getByRole('link', { name: /Get directions/ })).toHaveCount(0);
      }
      await expect(page.locator('body')).not.toContainText('D06 F2X3');
      for (const width of [320, 390, 900, 901, 1360]) {
        await page.setViewportSize({ width, height: 844 });
        await expectNoSidewaysScroll(page);
        await expect(contact).toBeVisible();
        const phone = width <= 900;
        await expect(page.locator('[data-top-bar]')).toBeVisible({ visible: !phone });
        await expect(page.locator('main header').getByText(/deposit/)).toBeVisible({
          visible: phone,
        });
        await expect(contact.getByText(/deposit/)).toBeVisible({ visible: !phone });
        await expect(contact).toHaveCSS('position', phone ? 'fixed' : 'sticky');
        if (phone) {
          await page.evaluate(() => window.scrollTo(0, 0));
          const photos = page.getByRole('region', { name: /^Photos of / }).first();
          await expect.poll(async () => (await photos.boundingBox())?.y).toBe(0);
          await expect(contact.getByRole('link', { name: 'Enquire' })).toBeInViewport();
        }
        if (width === 390 || width === 1360) await expectAccessible(page);
      }
      await capture(18);
      const href = new URL(page.url()).pathname;
      await page.setViewportSize({ width: exact ? 1360 : 390, height: 844 });
      await page.goto('/?max=3000');
      // A listing has a pin reference only when the renter opens the map.
      const result = page
        .getByRole('main')
        .getByRole('listitem')
        .filter({ has: page.locator('a[href^="' + href + '"]') })
        .first();
      await expect(result).toBeVisible();
      await expect(result.getByRole('heading')).toHaveText(heading);
      await expect(result).not.toContainText('D06 F2X3');
      if (!exact) await expect(result).not.toContainText('12 Ranelagh Road');
      const searchURL = page.url();
      await result.getByRole('link').first().click();
      await expect(page.locator('h1')).toHaveText(heading);
      await page.getByRole('link', { name: 'Back to search' }).click();
      await expect(page).toHaveURL(searchURL);
      await expect(result).toBeVisible();
    },
  );

test('A landlord can confirm suggestions, edit the address and enter it manually during an outage', async ({
  page,
}) => {
  test.setTimeout(80000);
  const output = process.env.PRIVATE_LISTING_REVIEW;
  const capture = async (name: string) => {
    if (!output) return;
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await expectNoSidewaysScroll(page);
      await page.screenshot({
        path: output + '/' + width + '-' + name + '.png',
        animations: 'disabled',
      });
    }
  };
  await signUpLandlord(page, 'Anne Byrne', { verified: false });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const next = button('Next');
  await expect(button('Save and exit')).toHaveCount(0);
  const input = page.getByRole('combobox', { name: 'Eircode or address' });
  const street = page.getByLabel('Street address', { exact: true });
  const town = page.getByLabel('City or town', { exact: true });
  const county = page.getByRole('combobox', { name: 'County' });
  const code = page.getByLabel('Eircode', { exact: true });
  await expect(button('Enter address manually')).toBeVisible();
  await button('Enter address manually').click();
  await expect(street).toHaveValue('');
  await capture('manual');
  await button('Back').click();
  const queries: string[] = [];
  await page.route('**/api/lettings/capture', async (route) => {
    const query = route.request().postDataJSON().query;
    queries.push(query);
    if (query === 'No match') return route.fulfill({ json: { choices: [] } });
    if (query === 'Offline') return route.fulfill({ status: 503 });
    const choices = [
      ['Dublin 6', 'D06 EN29'],
      ['Dublin 4', 'D04 E6V3'],
      ['Longford', 'N39 N2C4'],
    ].map(([area, eircode]) => ({
      title: ['13 Oaklands Drive', area, eircode].join(', '),
      prefill: {
        addressLine1: '13 Oaklands Drive',
        area,
        county: area === 'Longford' ? 'Longford' : 'Dublin',
        eircode,
      },
    }));
    return route.fulfill({
      json: { choices: query === 'd06en29' ? choices.slice(0, 1) : choices },
    });
  });
  await input.fill('13 oaklands drive');
  await expect(page.getByRole('option')).toHaveCount(3);
  await expect(page.getByText(/preview only|sample address/i)).toHaveCount(0);
  await capture('results');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(street).toHaveValue('13 Oaklands Drive');
  await expect(town).toHaveValue('Dublin 6');
  await expect(county).toHaveValue('Dublin');
  await expect(county.locator('option:checked')).toHaveText('Dublin');
  await expect(page.getByText(/Apartment, building or townland/)).toHaveCount(0);
  await expect(code).toHaveValue('D06 EN29');
  expect(queries).toEqual(['13 oaklands drive']);
  await expectAccessible(page);
  await capture('confirm');
  await expect(button('Save and exit')).toHaveCount(0);
  await expect(page).toHaveURL(/\/lettings\/new$/);
  await button('Back').click();
  await input.fill('d06en29');
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option')).toContainText('D06 EN29');
  await page.getByRole('option').click();
  await street.fill('13A Oaklands Drive');
  await next.click();
  await expect(page.getByText('13A Oaklands Drive', { exact: false })).toBeVisible();
  await button('Back').click();
  await expect(street).toHaveValue('13A Oaklands Drive');
  await button('Back').click();
  await input.fill('No match');
  await expect(page.getByText(/No matches/)).toBeVisible();
  await expect(button('Enter address manually')).toBeVisible();
  await button('Clear address').click();
  await expect(input).toHaveValue('');
  await button('Return to address').click();
  await expect(street).toHaveValue('13A Oaklands Drive');
  await button('Back').click();
  await input.fill('Offline');
  await expect(page.getByText(/search is unavailable/)).toBeVisible();
  await button('Enter address manually').click();
  await street.fill('Sea View');
  await town.fill('Kinvara');
  await county.selectOption('Galway');
  await code.fill('invalid');
  await next.click();
  await expect(page.getByRole('alert').filter({ hasText: 'valid Eircode' })).toBeVisible();
  await code.fill('');
  await expect(button('Save and exit')).toHaveCount(0);
  await next.click();
  await expect(code).toBeFocused();
  await expect(page.getByText('Enter the property’s Eircode.')).toBeVisible();
  await code.fill('h91f2x3');
  await next.click();
  await expect(button('Save and exit')).toBeVisible();
  await button('Save and exit').click();
  await page.waitForURL(/\/lettings$/);
  await page.goto('/lettings/new');
  await page
    .getByRole('link', { name: /Sea View/ })
    .first()
    .click();
  await expect(
    page.getByRole('heading', { name: 'How should renters see your location?' }),
  ).toBeVisible();
  await expect(page.getByText('Sea View', { exact: false })).toBeVisible();
});
