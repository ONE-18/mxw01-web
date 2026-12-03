import {test,expect} from '@playwright/test';

const file=(name,text,mimeType='text/plain')=>({name,mimeType,buffer:Buffer.from(text)});
const picker=page=>page.getByLabel('Archivo TXT o Markdown',{exact:true});

test('MD opens native Markdown with original source and renders supported formatting',async({page})=>{
  await page.goto('/');
  const source='# Título\n\n**Café** y *ñ*\n- Pan\n\n';
  await picker(page).setInputFiles(file('nota.md',source));
  await expect(page.getByLabel('Texto Markdown',{exact:true})).toBeVisible();
  await expect(page.locator('#text')).toHaveValue(source);
  await expect(page.locator('#editor-status')).toHaveText('');
  const imported=await page.locator('#preview').evaluate(c=>c.toDataURL());
  await page.getByLabel('Texto Markdown',{exact:true}).fill(source+' extra');
  await page.getByLabel('Texto Markdown',{exact:true}).fill(source);
  await expect.poll(()=>page.locator('#preview').evaluate(c=>c.toDataURL())).toBe(imported);
});

test('TXT imports UTF-8 literally into the visual editor without connecting or uploading',async({page})=>{
  const remote=[];page.on('request',r=>{if(r.method()!=='GET')remote.push(r.url());});
  await page.goto('/');
  const source='# Café ñ\n**literal** <script>window.injected=true</script> 😀';
  await expect(picker(page)).toHaveAttribute('accept','.txt,.md,text/plain,text/markdown');
  await picker(page).setInputFiles(file('nota.TXT','\uFEFF'+source.replaceAll('\n','\r\n'),'application/octet-stream'));
  await expect(page.locator('#text')).toHaveValue(source);
  const editor=page.getByRole('textbox',{name:'Tu texto',exact:true});
  await expect(editor).toBeVisible();
  await expect(editor.locator('strong,h1,script')).toHaveCount(0);
  await expect(page.locator('#document-status')).toContainText('nota.TXT');
  await expect(page.locator('#dimensions')).toContainText('previsualización del envío');
  await expect(page.locator('#device-state')).toHaveText('Desconectada');
  expect(await picker(page).inputValue()).toBe('');
  expect(await page.evaluate(()=>window.injected)).toBeUndefined();
  expect(remote).toEqual([]);
});
