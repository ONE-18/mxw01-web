import {test,expect} from '@playwright/test';

test.use({browserName:'firefox'});

test('browsers without a styleable select get a list showing each font in its own face',async({page})=>{
 const fonts=[];page.on('request',r=>{if(r.url().includes('.woff2'))fonts.push(r.url());});
 await page.goto('/');
 await expect(page.locator('#font option')).toHaveCount(33);
 const button=page.getByRole('button',{name:/^Tipografía de la nota/});
 await expect(button).toHaveText('Sans · sin remates');
 await expect(page.locator('#font')).toBeHidden();
 const list=page.getByRole('listbox',{name:'Tipografía de la nota'});
 await expect(list).toBeHidden();
 expect(fonts).toEqual([]);
 await button.click();
 const options=list.getByRole('option');
 await expect(options).toHaveCount(33);
 const lato=list.getByRole('option',{name:'Lato · moderna'});
 await expect.poll(()=>lato.evaluate(el=>getComputedStyle(el).fontFamily)).toContain('MX Lato');
 await expect.poll(()=>fonts.some(url=>url.includes('/lato-'))).toBe(true);
 expect(fonts.some(url=>url.includes('/bebas-neue-'))).toBe(false);
 expect(fonts.length).toBeLessThan(30);
 await page.screenshot({path:'/tmp/pw-shot/font-list.png'});
 await options.last().click();
 await expect(list).toBeHidden();
 await expect(page.locator('#font')).toHaveValue('"MX Bebas Neue"');
 await expect(button).toHaveText('Bebas Neue');
 await expect(page.locator('#font-status')).not.toContainText('No se pudo cargar');
 await expect.poll(()=>fonts.some(url=>url.includes('/bebas-neue-'))).toBe(true);
});

test('the fallback list works with the keyboard and closes without changing the font',async({page})=>{
 await page.goto('/');
 const button=page.getByRole('button',{name:/^Tipografía de la nota/});
 const list=page.getByRole('listbox',{name:'Tipografía de la nota'});
 await button.focus();
 await page.keyboard.press('Enter');
 await expect(list.getByRole('option',{name:'Sans · sin remates'})).toBeFocused();
 await page.keyboard.press('ArrowDown');
 await page.keyboard.press('Enter');
 await expect(page.locator('#font')).toHaveValue('serif');
 await expect(button).toBeFocused();
 await page.keyboard.press('ArrowDown');
 await page.keyboard.press('End');
 await page.keyboard.press('Escape');
 await expect(list).toBeHidden();
 await expect(page.locator('#font')).toHaveValue('serif');
 await button.click();
 await page.getByRole('heading',{level:1}).click();
 await expect(list).toBeHidden();
});
