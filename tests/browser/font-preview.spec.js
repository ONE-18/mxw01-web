import {test,expect} from '@playwright/test';

test.use({viewport:{width:390,height:844},hasTouch:true});

test('each font option is shown in its own face, loaded only when scrolled into view',async({page})=>{
 const fonts=[];page.on('request',r=>{if(r.url().includes('.woff2'))fonts.push(r.url());});
 await page.goto('/');
 const options=page.locator('#font option');
 await expect(options).toHaveCount(33);
 expect(fonts).toEqual([]);
 await page.locator('#font').click();
 const family=locator=>locator.evaluate(el=>getComputedStyle(el).fontFamily);
 for(const [value,expected] of [['serif','serif'],['monospace','monospace'],['"MX Lato"','MX Lato']])
  await expect.poll(()=>family(page.locator(`#font option[value='${value}']`))).toMatch(new RegExp('^"?'+expected));
 const last=options.last();
 await expect(last).not.toBeInViewport();
 await expect.poll(()=>fonts.length).toBeGreaterThan(0);
 expect(fonts.some(url=>url.includes('/bebas-neue-'))).toBe(false);
 expect(fonts.length).toBeLessThan(30);
 await last.scrollIntoViewIfNeeded();
 await expect.poll(()=>family(last)).toContain('MX Bebas Neue');
 await expect.poll(()=>fonts.some(url=>url.includes('/bebas-neue-'))).toBe(true);
 await page.screenshot({path:'/tmp/pw-shot/font-picker.png'});
 await last.click();
 await expect(page.locator('#font')).toHaveValue('"MX Bebas Neue"');
 await expect(page.locator('#size')).toBeEnabled();
 await expect(page.locator('#font-status')).not.toContainText('No se pudo cargar');
});

test('the styled font list still works with the keyboard',async({page})=>{
 await page.goto('/');
 const dropdown=page.getByRole('combobox',{name:'Tipografía de la nota',exact:true});
 await dropdown.focus();
 await page.keyboard.press('Enter');
 await expect(page.locator("#font option[value='sans-serif']")).toBeFocused();
 await page.keyboard.press('ArrowDown');
 await page.keyboard.press('Enter');
 await expect(dropdown).toHaveValue('serif');
 await expect(page.locator("#font option[value='serif']")).not.toBeVisible();
});
