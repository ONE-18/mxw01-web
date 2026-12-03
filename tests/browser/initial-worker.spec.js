import {test,expect} from '@playwright/test';
test('checking the current release during first worker installation does not offer a false update',async({page})=>{
 await page.route('**/fonts.css?*',async route=>{await new Promise(resolve=>setTimeout(resolve,1000));await route.continue();});
 await page.goto('/');
 await page.getByRole('button',{name:'Buscar actualizaciones',exact:true}).click();
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
 await expect(page.locator('#apply-update')).toBeHidden();
 await expect(page.locator('#update-status')).not.toContainText('Actualización disponible');
});
