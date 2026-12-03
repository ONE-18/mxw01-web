import { test, expect } from '@playwright/test';

async function share(page, values, image = false) {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.route('**/share-source', route => route.fulfill({contentType:'text/html; charset=utf-8', body:'<!doctype html><form method="post" enctype="multipart/form-data" action="/share-target"><input name="title"><textarea name="text"></textarea><input name="url"><input name="images" type="file"><button>Compartir</button></form>'}));
  await page.goto('/share-source');
  if (image) await page.locator('input[type=file]').setInputFiles(values);
  else for (const [key,value] of Object.entries(values)) await page.locator(`[name=${key}]`).fill(value);
  await page.getByRole('button', {name:'Compartir',exact:true}).click();
  await expect(page.locator('#content')).toBeVisible();
}

test('manifest registers text and image multipart share target', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest.share_target).toEqual({action:'./share-target',method:'POST',enctype:'multipart/form-data',params:{title:'title',text:'text',url:'url',files:[{name:'images',accept:['image/png','image/jpeg']}]}});
});

test('shared text is filled safely, selects text, and never auto-connects', async ({ page }) => {
  const text = '<script>window.injected=true</script>\nHola ñ & adiós $$ $& $` $\'';
  await share(page, {title:'Nota',text,url:'https://example.org/'});
  await expect(page.locator('#content')).toHaveValue('text');
  await expect(page.locator('#text')).toHaveValue(`Nota\n${text}\nhttps://example.org/`);
  await expect(page.getByRole('textbox',{name:'Tu texto',exact:true})).toHaveText(`Nota${text.replaceAll('\n','')}https://example.org/`);
  await expect(page.locator('#dimensions')).toContainText('previsualización del envío');
  await expect(page.locator('#device-state')).toHaveText('Desconectada');
  expect(await page.evaluate(() => window.injected)).toBeUndefined();
  await expect(page.locator('#shared-content')).toHaveCount(0);
});

test('shared PNG selects image mode and renders locally', async ({ page }) => {
  await share(page,{name:'shared.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII=','base64')},true);
  await expect(page.locator('#content')).toHaveValue('image');
  await expect(page.locator('#image-editor')).toBeVisible();
  await expect(page.getByRole('checkbox',{name:'Invertir colores',exact:true})).not.toBeChecked();
  await expect(page.locator('#image-levels')).not.toBeChecked();
  await expect(page.locator('#white-point')).toHaveValue('255');
  await expect(page.locator('#black-point')).toHaveValue('0');
  await expect(page.getByLabel('Rotación de imagen')).toHaveValue('0');
  await expect(page.getByLabel('Reflejo de imagen')).toHaveValue('none');
  await expect(page.locator('#image-status')).toContainText('shared.png');
  await expect(page.locator('#dimensions')).toContainText('Imagen · 384');
  await expect(page.locator('#print')).toBeDisabled();
});

test('rejects oversized text without truncating silently', async ({ page }) => {
  await share(page,{text:'x'.repeat(5001)});
  await expect(page.locator('#message')).toContainText('5000');
  await expect(page.locator('#text')).not.toHaveValue('x'.repeat(5001));
});

test('corrupt image does not announce readiness', async ({ page }) => {
  await share(page,{name:'broken.png',mimeType:'image/png',buffer:Buffer.from('not a PNG')},true);
  await expect(page.locator('#image-status')).toContainText('imagen válida');
  await expect(page.locator('#message')).not.toContainText('Imagen compartida preparada');
});

test('rejects unsupported image without loading it', async ({ page }) => {
  await share(page,{name:'bad.gif',mimeType:'image/gif',buffer:Buffer.from('GIF89a')},true);
  await expect(page.locator('#message')).toContainText('PNG o JPEG');
});
