import {test,expect} from '@playwright/test';
test('image representation selector changes the actual monochrome preview',async ({page})=>{
  await page.goto('/');
  const buffer=Buffer.from(await page.evaluate(()=>{
    const c=document.createElement('canvas'); c.width=384;c.height=96;
    const x=c.getContext('2d');x.fillStyle='#808080';x.fillRect(0,0,384,96);
    return Array.from(Uint8Array.from(atob(c.toDataURL().split(',')[1]),v=>v.charCodeAt(0)));
  }));
  await page.getByLabel('Contenido a imprimir').selectOption('image');
  await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'grey.png',mimeType:'image/png',buffer});
  await expect(page.locator('#dimensions')).toContainText('384 × 96');
  const pixels=()=>page.locator('#preview').evaluate(c=>{
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    return Array.from(d).filter((v,i)=>i%4===0 && v===0).length;
  });
  expect(await pixels()).toBe(384*96);
  for(const mode of ['ordered','floyd']) {
    await page.getByLabel('Representación de tonos').selectOption(mode);
    await page.getByLabel('Umbral blanco y negro').fill('128');
    await page.getByLabel('Umbral blanco y negro').dispatchEvent('input');
    expect(await pixels()).toBeGreaterThan(384*96*.35);
    expect(await pixels()).toBeLessThan(384*96*.65);
  }
});
