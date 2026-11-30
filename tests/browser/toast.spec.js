import {test,expect} from '@playwright/test';
test('complete supplied TOAST UI interface owns toolbar and Markdown WYSIWYG tabs',async({page})=>{
  await page.goto('/');
  await expect(page.locator('.toastui-editor-defaultUI')).toBeVisible();
  await expect(page.locator('.toastui-editor-defaultUI-toolbar')).toBeVisible();
  await expect(page.locator('.toastui-editor-mode-switch')).toBeVisible();
  await expect(page.locator('#editor-mode,#format-toolbar')).toHaveCount(0);
  await page.locator('.toastui-editor-mode-switch').getByText('Markdown',{exact:true}).click();
  await expect(page.locator('.toastui-editor-md-container .ProseMirror')).toBeVisible();
  await page.locator('.toastui-editor-mode-switch').getByText('WYSIWYG',{exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Tu texto',exact:true})).toBeVisible();
});
test('native heading menu only offers supported H1 H2 and paragraph',async({page})=>{
 await page.goto('/');await page.locator('button.heading').click();
 await expect(page.locator('.toastui-editor-popup-body li:visible')).toHaveCount(3);
});
test('official conversions preserve literal prefixes and combined emphasis',async({page})=>{
 await page.goto('/');const editor=page.getByRole('textbox',{name:'Tu texto',exact:true});
 for(const value of ['1. literal','2) literal','- literal','+ literal','> literal','# literal','**literal**','a*']){
  await editor.fill(value);await expect(page.locator('#text')).toHaveValue(value);
  const raster=await page.locator('#preview').evaluate(c=>c.toDataURL());
  await page.locator('.toastui-editor-mode-switch').getByText('Markdown',{exact:true}).click();
  await expect(page.getByLabel('Texto Markdown',{exact:true})).toBeVisible();
  await page.locator('.toastui-editor-mode-switch').getByText('WYSIWYG',{exact:true}).click();
  await expect(editor).toHaveText(value);expect(await page.locator('#preview').evaluate(c=>c.toDataURL())).toBe(raster);
 }
});

test('native editor runs offline with no external requests or CSP violations',async({page,context})=>{
 const external=[],errors=[];page.on('request',r=>{if(new URL(r.url()).origin!==new URL(process.env.TEST_BASE_URL||'http://127.0.0.1:18085').origin)external.push(r.url());});
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.cspViolations=[];document.addEventListener('securitypolicyviolation',e=>window.cspViolations.push(e.violatedDirective));});
 await page.goto('/');await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>navigator.serviceWorker.controller);
 await context.setOffline(true);await page.reload();
 const editor=page.getByLabel('Tu texto',{exact:true});await editor.fill('Sin red');await expect(page.locator('#text')).toHaveValue('Sin red');await editor.selectText();await page.locator('button.bold').click();
 await expect(editor.locator('strong')).toHaveText('Sin red');
 await page.getByText('Markdown',{exact:true}).click();await page.getByText('WYSIWYG',{exact:true}).click();
 expect(await page.evaluate(()=>window.cspViolations)).toEqual([]);expect(external).toEqual([]);expect(errors).toEqual([]);
});
test('library serialization preserves boundary stars and both marks or vetoes without loss',async({page})=>{
 await page.goto('/');const editor=page.getByLabel('Tu texto',{exact:true});
 for(const text of ['a*','*a','*','**','***','*a*','a**','a\\*','a*\\'])for(const marks of [['bold'],['italic'],['bold','italic']]){
  await editor.fill('');await editor.fill(text);await expect(page.locator('#text')).toHaveValue(text);await editor.selectText();
  // Explicitly clear previously retained marks using the current toolbar state.
  for(const name of ['bold','italic']){const button=page.locator(`button.${name}`);if((await button.getAttribute('class')).includes('active')!==marks.includes(name))await button.click();}
  const raster=await page.locator('#preview').evaluate(c=>c.toDataURL());
  await page.getByText('Markdown',{exact:true}).click();
  if(await page.getByLabel('Texto Markdown',{exact:true}).isVisible())await page.getByText('WYSIWYG',{exact:true}).click();
  else await expect(page.locator('#editor-status')).toContainText('sin pérdida');
  await expect(editor).toHaveText(text);expect(await page.locator('#preview').evaluate(c=>c.toDataURL())).toBe(raster);
 }
});
test('empty Markdown clears preview rather than reusing an old AST',async({page})=>{
 await page.goto('/');await page.getByText('Markdown',{exact:true}).click();
 await page.getByLabel('Texto Markdown',{exact:true}).fill('**Previous**');await expect(page.locator('#text')).toHaveValue('**Previous**');
 await page.getByLabel('Texto Markdown',{exact:true}).fill('');await expect(page.locator('#text')).toHaveValue('');
 await expect(page.locator('#count')).toHaveText('0 / 5000');
 await page.getByText('WYSIWYG',{exact:true}).click();await expect(page.getByLabel('Tu texto',{exact:true})).toHaveText('');
});
