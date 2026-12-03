import {test,expect} from '@playwright/test';
const upload=(p,name,text)=>p.getByLabel('Archivo TXT o Markdown',{exact:true}).setInputFiles({name,mimeType:'',buffer:Buffer.from(text)});

test('TXT preserves leading and trailing spaces and empty final lines literally',async({page})=>{
  await page.goto('/');
  const source='  # Título  \n\n**literal**  \n\n';
  await upload(page,'spaces.txt',source);
  await expect(page.locator('#text')).toHaveValue(source);
  await expect(page.getByLabel('Tu texto',{exact:true}).locator('h1,strong')).toHaveCount(0);
});

test('file names are text, not markup, and opening leaves typography and intensity unchanged',async({page})=>{
  await page.goto('/');
  await page.getByLabel('Tipografía de la nota').selectOption('monospace');
  await page.getByLabel('Tamaño de letra').selectOption('20');
  await page.getByLabel('Alineación').selectOption('right');
  await page.getByLabel('Intensidad de impresión',{exact:true}).fill('42');
  await upload(page,'<img onerror=alert(1)>.txt','Café');
  await expect(page.locator('#document-status')).toContainText('<img onerror=alert(1)>.txt');
  await expect(page.locator('#document-status img')).toHaveCount(0);
  for(const [id,value] of [['font','monospace'],['size','20'],['align','right'],['intensity','42']])await expect(page.locator('#'+id)).toHaveValue(value);
});

test('read failure preserves a dirty draft without asking permission to replace it',async({page})=>{
  await page.addInitScript(()=>{File.prototype.arrayBuffer=async()=>{throw new Error('Lectura interrumpida');};});
  await page.goto('/');
  await page.getByLabel('Tu texto',{exact:true}).fill('Conservar');
  await expect(page.locator('#text')).toHaveValue('Conservar');
  const dialogs=[];page.on('dialog',async d=>{dialogs.push(d.message());await d.dismiss();});
  await upload(page,'failed.txt','Nuevo');
  await expect(page.locator('#document-status')).toHaveText('Lectura interrumpida');
  await expect(page.locator('#text')).toHaveValue('Conservar');
  expect(dialogs).toEqual([]);
});

test('opening a note keeps the selected image and its canonical preview for later',async({page})=>{
  await page.goto('/');
  const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=384;c.height=90;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,384,90);ctx.fillStyle='black';ctx.fillRect(20,20,50,30);return Array.from(Uint8Array.from(atob(c.toDataURL().split(',')[1]),x=>x.charCodeAt(0)));});
  await page.getByLabel('Contenido a imprimir').selectOption('image');
  await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'keep.png',mimeType:'image/png',buffer:Buffer.from(png)});
  await expect(page.locator('#image-status')).toContainText('keep.png');
  const image=await page.locator('#preview').evaluate(c=>c.toDataURL());
  await page.getByLabel('Contenido a imprimir').selectOption('text');
  const dialogs=[];page.on('dialog',async d=>{dialogs.push(d.message());await d.accept();});
  await upload(page,'note.md','**Nueva nota**');
  await expect(page.locator('#text')).toHaveValue('**Nueva nota**');
  expect(dialogs).toHaveLength(1);
  await page.getByLabel('Contenido a imprimir').selectOption('image');
  expect(await page.locator('#preview').evaluate(c=>c.toDataURL())).toBe(image);
  await expect(page.locator('#image-status')).toContainText('keep.png');
});
