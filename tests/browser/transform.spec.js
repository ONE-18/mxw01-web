import {test,expect} from '@playwright/test';

const preview = page => page.locator('#preview').evaluate(c => Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data));

test('inversion is reversible after every tone mode and preserves text, transforms and white paper padding',async ({page})=>{
  await page.goto('/');
  const textRaster = await preview(page);
  const buffer=Buffer.from(await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=384;c.height=24;
    const x=c.getContext('2d');
    x.fillStyle='#777';x.fillRect(0,0,192,24);x.fillStyle='black';x.fillRect(192,0,96,24);
    return Array.from(Uint8Array.from(atob(c.toDataURL().split(',')[1]),v=>v.charCodeAt(0)));
  }));
  await page.getByLabel('Contenido a imprimir').selectOption('image');
  const invert=page.getByRole('checkbox',{name:'Invertir colores',exact:true});
  await expect(invert).not.toBeChecked();
  await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'short.png',mimeType:'image/png',buffer});
  await expect(page.locator('#dimensions')).toContainText('384 × 90');
  await page.getByLabel('Rotación de imagen').selectOption('180');
  await page.getByLabel('Reflejo de imagen').selectOption('horizontal');
  for(const mode of ['threshold','ordered','floyd']) {
    await page.getByLabel('Representación de tonos').selectOption(mode);
    const normal=await preview(page);
    await invert.check();
    const negative=await preview(page);
    expect(negative).toEqual(normal.map((v,i)=>i<384*24*4 && i%4!==3 ? 255-v : v));
    // Original transparent pixels are white before inversion, black afterwards.
    expect(negative[(383*4)]).toBe(0);
    expect(negative.slice(384*24*4).every(v=>v===255)).toBe(true);
    await invert.uncheck();
    expect(await preview(page)).toEqual(normal);
  }
  await invert.check();
  const negative=await preview(page);
  await page.getByLabel('Contenido a imprimir').selectOption('text');
  expect(await preview(page)).toEqual(textRaster);
  await expect(invert).toBeHidden();
  await page.getByLabel('Contenido a imprimir').selectOption('image');
  await expect(invert).toBeChecked();
  expect(await preview(page)).toEqual(negative);
  await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'new.png',mimeType:'image/png',buffer});
  await expect(invert).not.toBeChecked();
  await expect(page.getByLabel('Rotación de imagen')).toHaveValue('0');
  await expect(page.getByLabel('Reflejo de imagen')).toHaveValue('none');
});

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
