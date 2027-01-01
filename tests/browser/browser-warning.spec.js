import { test, expect } from '@playwright/test';

const agents = {
  chrome: { brands: ['Chromium', 'Google Chrome'], ua: 'Mozilla/5.0 Chrome/145.0.0.0 Mobile Safari/537.36', warn: false },
  edge: { brands: ['Chromium', 'Microsoft Edge'], ua: 'Mozilla/5.0 Chrome/145.0.0.0 Safari/537.36 Edg/145.0.0.0', warn: true },
  firefox: { ua: 'Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0', warn: true },
  'chrome sin userAgentData (HTTP)': { ua: 'Mozilla/5.0 Chrome/145.0.0.0 Safari/537.36', warn: false },
  'edge sin userAgentData (HTTP)': { ua: 'Mozilla/5.0 Chrome/145.0.0.0 Safari/537.36 Edg/145.0.0.0', warn: true },
  'chrome en iOS': { ua: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 CriOS/145.0 Mobile/15E148 Safari/604.1', warn: true },
};

for (const [name, { brands, ua, warn }] of Object.entries(agents)) {
  test(`aviso de navegador: ${name}`, async ({ page }) => {
    await page.addInitScript(({ brands, ua }) => {
      Object.defineProperty(navigator, 'userAgent', { get: () => ua });
      Object.defineProperty(navigator, 'userAgentData', {
        get: () => brands && { brands: brands.map(brand => ({ brand, version: '145' })) },
      });
    }, { brands, ua });
    await page.goto('/');
    await expect(page.locator('#compatibility')).not.toBeEmpty();
    const warning = page.locator('#browser-warning');
    if (warn) await expect(warning).toContainText('Google Chrome');
    else await expect(warning).toBeHidden();
  });
}
