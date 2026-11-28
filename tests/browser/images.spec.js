import { test, expect } from '@playwright/test';

async function png(page) {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 800; canvas.height = 400;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0,0,800,400);
    ctx.fillStyle = '#777'; ctx.fillRect(0,0,400,400);
    return Array.from(Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]),c => c.charCodeAt(0)));
  });
}

test('PNG upload, threshold, preview and text switching stay local', async ({page}) => {
  const errors = [], outgoing = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request',request => {if (!request.url().startsWith('data:')) outgoing.push(request.url());});
  await page.goto('/');
  const buffer = Buffer.from(await png(page));
  outgoing.length = 0;
  await page.getByLabel('Contenido a imprimir').selectOption('image');
  await expect(page.getByRole('button',{name:'Imprimir imagen',exact:true})).toBeDisabled();
  await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'nota.png',mimeType:'image/png',buffer});
  await expect(page.locator('#dimensions')).toContainText('384 × 192');
  const blacks = () => page.locator('#preview').evaluate(canvas => {
    const d=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    return Array.from(d).filter((v,i)=>i%4===0 && v===0).length;
  });
  expect(await blacks()).toBeGreaterThan(0);
  await page.getByLabel('Umbral blanco y negro').fill('60');
  await page.getByLabel('Umbral blanco y negro').dispatchEvent('input');
  expect(await blacks()).toBe(0);
  await page.getByLabel('Contenido a imprimir').selectOption('text');
  await expect(page.getByLabel('Tu texto')).toBeVisible();
  await page.getByLabel('Contenido a imprimir').selectOption('image');
  await expect(page.locator('#dimensions')).toContainText('384 × 192');
  await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('not an image')});
  await expect(page.locator('#image-status')).toContainText('no contiene una imagen válida');
  await expect(page.getByRole('button',{name:'Imprimir imagen',exact:true})).toBeDisabled();
  expect(outgoing).toEqual([]);
  expect(errors).toEqual([]);
});

test('JPEG is accepted and unsupported or excessive images are rejected',async ({page}) => {
  await page.goto('/');
  await page.getByLabel('Contenido a imprimir').selectOption('image');
  const jpeg = await page.evaluate(() => {
    const c=document.createElement('canvas'); c.width=800; c.height=400;
    return Array.from(Uint8Array.from(atob(c.toDataURL('image/jpeg').split(',')[1]),x=>x.charCodeAt(0)));
  });
  const input=page.getByLabel('Imagen PNG o JPEG');
  await input.setInputFiles({name:'photo.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg)});
  await expect(page.locator('#dimensions')).toContainText('384 × 192');
  await input.setInputFiles({name:'bad.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg/>')});
  await expect(page.locator('#image-status')).toContainText('PNG o JPEG');
  await input.setInputFiles({name:'huge.png',mimeType:'image/png',buffer:Buffer.alloc(10*1024*1024+1)});
  await expect(page.locator('#image-status')).toContainText('10 MB');
  for (const width of [360,1280]) {
    await page.setViewportSize({width,height:850});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
