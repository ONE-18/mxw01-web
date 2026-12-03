import {test,expect} from '@playwright/test';
const preview=page=>page.locator('#preview').evaluate(c=>c.toDataURL());
const set=async(page,id,value)=>{await page.locator('#'+id).fill(String(value));await page.locator('#'+id).dispatchEvent('input');};
async function fixture(page,height=24) {
 return Buffer.from(await page.evaluate(height=>{
  const c=document.createElement('canvas');c.width=384;c.height=height;
  const x=c.getContext('2d');x.fillStyle='#e6e6e6';x.fillRect(0,0,384,height);
  x.fillStyle='#969696';x.fillRect(0,0,96,height);x.clearRect(288,0,96,height);
  return Array.from(Uint8Array.from(atob(c.toDataURL().split(',')[1]),v=>v.charCodeAt(0)));
 },height));
}
test('optional levels clean background live and reset to the exact original preview',async({page})=>{
 await page.goto('/');
 await page.getByLabel('Contenido a imprimir').selectOption('image');
 const enabled=page.getByRole('checkbox',{name:'Ajustar niveles de imagen',exact:true});
 await expect(enabled).not.toBeChecked();
 await expect(page.getByLabel('Limpiar fondo')).toBeDisabled();
 await expect(page.getByLabel('Oscurecer figura')).toBeDisabled();
 const buffer=await fixture(page);
 await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'levels.png',mimeType:'image/png',buffer});
 await expect(page.locator('#dimensions')).toContainText('384 × 90');
 const original=await preview(page);
 await enabled.check();
 expect(await preview(page)).toBe(original);
 await set(page,'white-point',220);
 await set(page,'threshold',255);
 for(const mode of ['threshold','ordered','floyd']) {
  await page.getByLabel('Representación de tonos').selectOption(mode);
  const pixels=await page.locator('#preview').evaluate(c=>Array.from(c.getContext('2d').getImageData(0,0,384,90).data));
  expect(pixels[200*4]).toBe(255);
  expect(pixels[320*4]).toBe(255);
  expect(pixels.slice(384*24*4).every(v=>v===255)).toBe(true);
 }
 await expect(page.locator('#white-point-value')).toHaveText('220');
 await page.getByLabel('Representación de tonos').selectOption('threshold');
 await set(page,'threshold',160);
 expect(await preview(page)).not.toBe(original);
 await set(page,'black-point',140);
 await expect(page.locator('#black-point-value')).toHaveText('140');
 expect(await preview(page)).toBe(original);
 await enabled.uncheck();
 expect(await preview(page)).toBe(original);
 await enabled.check();
 await page.getByRole('button',{name:'Restablecer niveles',exact:true}).click();
 await expect(enabled).not.toBeChecked();
 await expect(page.locator('#white-point')).toHaveValue('255');
 await expect(page.locator('#black-point')).toHaveValue('0');
 expect(await preview(page)).toBe(original);
});

test('new image resets levels while text switching preserves them and enforces non-crossing endpoints',async({page})=>{
 await page.goto('/');
 const text=await preview(page);
 await page.getByLabel('Contenido a imprimir').selectOption('image');
 const buffer=await fixture(page);
 const upload=()=>page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'new.png',mimeType:'image/png',buffer});
 await upload();
 const enabled=page.locator('#image-levels');await enabled.check();
 await set(page,'white-point',220);await set(page,'black-point',100);
 await expect(page.locator('#black-point')).toHaveAttribute('max','219');
 await expect(page.locator('#white-point')).toHaveAttribute('min','101');
 const adjusted=await preview(page);
 await page.getByLabel('Contenido a imprimir').selectOption('text');
 expect(await preview(page)).toBe(text);
 await page.getByLabel('Contenido a imprimir').selectOption('image');
 await expect(enabled).toBeChecked();expect(await preview(page)).toBe(adjusted);
 await upload();
 await expect(enabled).not.toBeChecked();
 await expect(page.locator('#black-point')).toHaveValue('0');
 await expect(page.locator('#white-point')).toHaveValue('255');
 await expect(page.locator('#black-point-value')).toHaveText('0');
 await expect(page.locator('#white-point-value')).toHaveText('255');
});

test('levels compose after rotation and mirror, inversion only complements actual rows, and renders are noncumulative',async({page})=>{
 await page.goto('/');
 await page.getByLabel('Contenido a imprimir').selectOption('image');
 await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'geometry.png',mimeType:'image/png',buffer:await fixture(page,192)});
 await page.locator('#image-levels').check();
 await set(page,'white-point',220);await set(page,'black-point',120);
 for(const rotation of ['0','90','180','270']) {
  await page.getByLabel('Rotación de imagen').selectOption(rotation);
  for(const mirror of ['none','horizontal','vertical','both']) {
   await page.getByLabel('Reflejo de imagen').selectOption(mirror);
   for(const mode of ['threshold','ordered','floyd']) {
    await page.getByLabel('Representación de tonos').selectOption(mode);
    const normal=await preview(page);
    await page.locator('#preview').evaluate(c=>{window.normalPixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;});
    await page.locator('#invert').check();
    expect(await page.locator('#preview').evaluate(c=>{
     const inverse=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
     return inverse.every((v,i)=>v===(i%4===3?255:255-window.normalPixels[i]));
    })).toBe(true);
    await page.locator('#invert').uncheck();
    expect(await preview(page)).toBe(normal);
   }
  }
 }
 await page.getByLabel('Rotación de imagen').selectOption('0');
 await page.getByLabel('Reflejo de imagen').selectOption('none');
 await page.getByLabel('Representación de tonos').selectOption('threshold');
 const before=await preview(page);
 await set(page,'black-point',0);await set(page,'black-point',120);
 expect(await preview(page)).toBe(before);
 for(const width of [360,1280]) {
  await page.setViewportSize({width,height:850});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
});

test('level fields are visible only while adjustments are enabled',async({page})=>{
 await page.goto('/');
 await page.locator('#content').selectOption('image');
 const toggle=page.getByRole('checkbox',{name:'Ajustar niveles de imagen',exact:true});
 const fields=['#white-point','#white-point-value','#black-point','#black-point-value','#reset-levels','#levels-hint','label[for="white-point"]','label[for="black-point"]'];
 const visibility=async visible=>{for(const selector of fields)await expect(page.locator(selector))[visible?'toBeVisible':'toBeHidden']();};
 await expect(toggle).toBeVisible();await expect(toggle).not.toBeChecked();await visibility(false);
 await toggle.check();await visibility(true);
 await expect(page.locator('#white-point')).toBeEnabled();await expect(page.locator('#black-point')).toBeEnabled();
 await set(page,'white-point',220);await set(page,'black-point',80);
 await toggle.uncheck();await visibility(false);await expect(toggle).toBeVisible();
 await toggle.check();await visibility(true);
 await expect(page.locator('#white-point')).toHaveValue('220');await expect(page.locator('#black-point')).toHaveValue('80');
 await page.locator('#reset-levels').click();await visibility(false);await expect(toggle).not.toBeChecked();
 await toggle.check();await expect(page.locator('#white-point')).toHaveValue('255');await expect(page.locator('#black-point')).toHaveValue('0');
 await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'new.png',mimeType:'image/png',buffer:await fixture(page)});
 await visibility(false);await expect(toggle).not.toBeChecked();
});
