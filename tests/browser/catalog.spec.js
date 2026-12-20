import {test,expect} from '@playwright/test';
const ready=async page=>{await page.goto('/');await page.evaluate(()=>navigator.serviceWorker.ready);await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);};

test('one native font dropdown downloads nothing until selection and caches only its own faces',async({page,context})=>{
 const fonts=[];page.on('request',r=>{if(r.url().includes('.woff2'))fonts.push(r.url());});
 await ready(page);
 await expect(page.locator('#font option')).toHaveCount(33);
 expect(fonts).toEqual([]);
 await expect(page.locator('#font-search, #font-category')).toHaveCount(0);
 const dropdown=page.getByRole('combobox',{name:'Tipografía de la nota',exact:true});
 expect(await dropdown.evaluate(el=>el.tagName)).toBe('SELECT');
 expect(await dropdown.evaluate(el=>el.multiple||el.size>1)).toBe(false);
 await dropdown.focus();
 await dropdown.press('Home');
 await dropdown.press('ArrowDown');
 await expect(dropdown).toHaveValue('serif');
 await dropdown.press('Home');
 await expect(page.locator('#font')).toHaveValue('sans-serif');
 expect(fonts).toEqual([]);
 await page.locator('#font').selectOption('"MX Lato"');
 await expect(page.locator('#size')).toBeEnabled();
 await expect(page.locator('#font-status')).not.toContainText('No se pudo cargar');
 expect(new Set(fonts).size).toBe(4);
 expect(fonts.every(url=>url.includes('/fonts/lato-latin-')&&!url.includes('?'))).toBe(true);
 await expect.poll(()=>page.evaluate(async()=> (await(await caches.open('mxw01-fonts-v1')).keys()).length)).toBe(4);
 await expect(page.locator('#font')).toHaveValue('"MX Lato"');
 await expect(page.locator('#font option')).toHaveCount(33);
 await context.setOffline(true);await page.reload();
 await page.locator('#font').selectOption('"MX Lato"');
 await expect(page.locator('#size')).toBeEnabled();
 await expect(page.locator('#font-status')).not.toContainText('No se pudo cargar');
 await page.locator('#font').selectOption('"MX Inter"');
 await expect(page.locator('#font-status')).toContainText('No se pudo cargar');
 await expect(page.locator('#font-status')).toContainText('sin conexión');
 await expect(page.locator('#print')).toBeDisabled();
 await page.locator('#font').selectOption('serif');
 await expect(page.locator('#font-status')).toBeEmpty();
});

test('all thirty dependency families load real four-style combinations with distinct rasters',async({page})=>{
 test.setTimeout(60000);await ready(page);
 const catalog=await(await page.request.get('/font-catalog.json')).json();
 expect(catalog).toHaveLength(30);
 const rasters=[];
 for(const font of catalog){
  await page.locator('#font').selectOption(font.family);
  await expect(page.locator('#size')).toBeEnabled();
  await expect(page.locator('#font-status')).not.toContainText('No se pudo cargar');
  expect(await page.evaluate(async family=>{
   for(const style of ['','bold ','italic ','bold italic '])if(!(await document.fonts.load(`${style}24px ${family}`,'Árbol pingüino ñ')).length)return false;
   return true;
  },font.family)).toBe(true);
  rasters.push(await page.locator('#preview').evaluate(c=>c.toDataURL()));
 }
 expect(new Set(rasters).size).toBe(30);
});
