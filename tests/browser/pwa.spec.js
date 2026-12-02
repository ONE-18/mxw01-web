import { test, expect } from '@playwright/test';

async function ready(page) {
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(1);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
}

test('registers a worker, opens offline and never saves user content', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await ready(page);
  expect(await page.evaluate(async () => new URL((await navigator.serviceWorker.ready).active.scriptURL).search)).toBe('?v=intensity-restored-1');
  await page.getByLabel('Tu texto').fill('NOTA PRIVADA QUE NO DEBE GUARDARSE');
  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    return (await Promise.all(names.map(async name => (await (await caches.open(name)).keys()).map(r => new URL(r.url).pathname)))).flat();
  });
  expect(cached).toContain('/app.js');
  expect(cached).toContain('/image.js');
  expect(await page.evaluate(async()=>{
    const cache=await caches.open('mxw01-shell-intensity-restored-1');
    return (await cache.keys()).map(r=>new URL(r.url).pathname+new URL(r.url).search);
  })).toEqual(expect.arrayContaining(['/app.js?v=intensity-restored-1','/app.css?v=intensity-restored-1','/style.css?v=intensity-restored-1','/pwa.js?v=intensity-restored-1','/printer.js?v=intensity-restored-1','/image.js?v=intensity-restored-1']));
  expect(cached).not.toContain('/unrelated');
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await context.setOffline(true);
  await page.reload();
  const intensity=page.getByRole('slider',{name:'Intensidad de impresión',exact:true});
  await expect(intensity).toHaveValue('93');
  await intensity.fill('16');
  await expect(page.locator('#intensity-value')).toHaveText('16 / 93');
  await expect(page.locator('#preview')).toHaveCSS('opacity','0.25');
  await expect(page.locator('#preview-simulation')).toHaveText('Simulación orientativa de intensidad; el resultado depende del papel y de la impresora.');
  await expect(page.getByRole('heading', {name:'Texto en papel.'})).toBeVisible();
  await expect(page.getByLabel('Tu texto')).not.toHaveText('NOTA PRIVADA QUE NO DEBE GUARDARSE');
  await page.getByLabel('Tu texto').fill('Preparada sin red');
  await expect(page.locator('#dimensions')).toContainText('previsualización del envío');
  await page.getByLabel('Contenido a imprimir').selectOption('image');
  const invert=page.getByRole('checkbox',{name:'Invertir colores',exact:true});
  await expect(invert).not.toBeChecked();
  await invert.check();
  await expect(invert).toBeChecked();
  expect(errors).toEqual([]);
});

test('offers the browser install prompt and hides it after acceptance', async ({ page }) => {
  await ready(page);
  await expect(page.getByRole('button', {name:'Instalar app',exact:true})).toBeHidden();
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', {cancelable:true});
    event.prompt = async () => { window.installPromptCalls = (window.installPromptCalls || 0) + 1; };
    event.userChoice = Promise.resolve({outcome:'accepted'});
    window.dispatchEvent(event);
  });
  await page.getByRole('button', {name:'Instalar app',exact:true}).click();
  expect(await page.evaluate(() => window.installPromptCalls)).toBe(1);
  await expect(page.getByRole('button', {name:'Instalar app',exact:true})).toBeHidden();
});

test('explains manual installation and standalone mode without a fake install button', async ({ page }) => {
  await ready(page);
  await expect(page.locator('#install-help')).toContainText('Chrome');
  await expect(page.getByRole('button', {name:'Instalar app',exact:true})).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(page.locator('#install-help')).toContainText('instalada');
});

test('Chromium reports no installability errors', async ({ page, context }) => {
  await ready(page);
  const session = await context.newCDPSession(page);
  const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
  expect(installabilityErrors).toEqual([]);
});

test('publishes an installable standalone manifest with real PNG icons', async ({ page, request }) => {
  await page.goto('/');
  const link = page.locator('link[rel="manifest"]');
  await expect(link).toHaveCount(1);
  const response = await request.get(await link.getAttribute('href'));
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toContain('application/manifest+json');
  const manifest = await response.json();
  expect(manifest.name).toBe('MXW01 · Texto en papel');
  expect(manifest.short_name).toBe('MXW01');
  expect(manifest.id).toBe('./');
  expect(manifest.start_url).toBe('./');
  expect(manifest.scope).toBe('./');
  expect(manifest.display).toBe('standalone');
  expect(manifest.share_target.method).toBe('POST');
  for (const size of [192, 512]) {
    const icon = manifest.icons.find(icon => icon.sizes === `${size}x${size}` && icon.purpose === 'any');
    expect(icon).toBeTruthy();
    expect(icon.type).toBe('image/png');
    const response = await request.get(icon.src);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toContain('image/png');
    const bytes = await response.body();
    expect([...bytes.subarray(0, 8)]).toEqual([137,80,78,71,13,10,26,10]);
    expect(bytes.readUInt32BE(16)).toBe(size);
    expect(bytes.readUInt32BE(20)).toBe(size);
  }
});
