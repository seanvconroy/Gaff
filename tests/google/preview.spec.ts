import { test, expect } from '@playwright/test';
import { signUpLandlord } from '../e2e/support';

test('A late tile keeps the same renter preview and a later Google refusal preserves privacy', async ({
  page,
}) => {
  // Simulate one visible tile while Google is still waiting for the rest. No API key needed.
  await page.route('**/maps/vt?*', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="100%" height="100%" fill="green"/></svg>',
    }),
  );
  await page.addInitScript(() => {
    if (!location.pathname.endsWith('/setup/pin')) return;

    class MapView {
      element: HTMLElement;
      constructor(element: HTMLElement) {
        this.element = element;

        const image = new Image();
        image.src = '/maps/vt?test';
        image.style.cssText = 'width:100%;height:100%';
        element.append(image);
      }
      getDiv() {
        return this.element;
      }
      getBounds() {
        return {};
      }
      getProjection() {
        return {};
      }
      // Never fire tilesloaded.
      addListener() {
        return { remove() {} };
      }
      setOptions() {}
      moveCamera({ zoom }: { zoom: number }) {
        this.element.dataset.zoom = String(zoom);
      }
    }
    const maps = {
      Settings: { getInstance: () => ({}) },
      version: '3.66.0',
      Map: MapView,
      Circle: class {
        setMap() {}
      },
      event: { addListener: () => ({ remove() {} }), clearInstanceListeners() {} },
      importLibrary: async () => ({ AdvancedMarkerElement: class extends EventTarget {} }),
    };
    Object.assign(window, { google: { maps } });
  });
  await signUpLandlord(page);
  await page.getByRole('combobox', { name: 'Eircode or address' }).fill('Ranelagh');
  await page.getByRole('option').first().click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  const visibility = page.getByRole('switch', { name: 'Show exact location' });
  await expect(visibility).toBeChecked();
  const image = page.locator('[data-home-map] img');
  await expect(image).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm pin' })).toBeEnabled({ timeout: 13500 });
  await image.evaluate((img) => img.setAttribute('data-first-map', ''));
  await visibility.click();
  await expect(visibility).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Check pin', exact: true })).toBeEnabled({
    timeout: 13500,
  });
  await expect(image).toBeVisible();
  await expect(page.getByText(/12 Ranelagh Road|D06 F2X3/)).toHaveCount(0);
  await expect(image).toHaveAttribute('data-first-map', '');
  await expect(page.locator('[data-zoom="15"] img')).toBeVisible();
  await page.evaluate(() => (window as Window & { gm_authFailure?: () => void }).gm_authFailure!());
  await expect(page.locator('[data-home-map][data-provider="static"] [data-area]')).toBeVisible();
  await expect(visibility).not.toBeChecked();
  await expect(page.getByText(/12 Ranelagh Road|D06 F2X3/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Check pin', exact: true })).toBeEnabled();
});
