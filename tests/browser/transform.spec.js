import {test,expect} from '@playwright/test';
test('rotation and screen-axis mirrors transform preview without modifying original',async ({page})=>{
  await page.goto('/');
  const buffer=Buffer.from(await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=384;c.height=192;
    const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,384,192);x.fillStyle='black';x.fillRect(0,0,192,96);
    return Array.from(Uint8Array.from(atob(c.toDataURL().split(',')[1]),v=>v.charCodeAt(0)));
  }));
  await page.getByLabel('Contenido a imprimir').selectOption('image');
  await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'corner.png',mimeType:'image/png',buffer});
  await expect(page.locator('#dimensions')).toContainText('384 × 192');
  const corners=()=>page.locator('#preview').evaluate(c=>{
    const x=c.getContext('2d');return [[10,10],[c.width-11,10],[10,c.height-11],[c.width-11,c.height-11]].map(([a,b])=>x.getImageData(a,b,1,1).data[0]);
  });
  expect(await corners()).toEqual([0,255,255,255]);
  await page.getByLabel('Reflejo de imagen').selectOption('horizontal');
  expect(await corners()).toEqual([255,0,255,255]);
  await page.getByLabel('Reflejo de imagen').selectOption('vertical');
  expect(await corners()).toEqual([255,255,0,255]);
  await page.getByLabel('Reflejo de imagen').selectOption('none');
  await page.getByLabel('Rotación de imagen').selectOption('90');
  await expect(page.locator('#dimensions')).toContainText('384 × 768');
  expect(await corners()).toEqual([255,0,255,255]);
  await page.getByLabel('Rotación de imagen').selectOption('180');
  expect(await corners()).toEqual([255,255,255,0]);
  await page.getByLabel('Rotación de imagen').selectOption('270');
  expect(await corners()).toEqual([255,255,0,255]);
  await page.getByLabel('Rotación de imagen').selectOption('0');
  expect(await corners()).toEqual([0,255,255,255]);
  await page.getByLabel('Reflejo de imagen').selectOption('horizontal');
  await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'new.png',mimeType:'image/png',buffer});
  await expect(page.getByLabel('Reflejo de imagen')).toHaveValue('none');
  await expect(page.getByLabel('Rotación de imagen')).toHaveValue('0');
});
