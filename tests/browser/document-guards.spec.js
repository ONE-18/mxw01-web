import {test,expect} from '@playwright/test';
const picker=p=>p.getByLabel('Archivo TXT o Markdown',{exact:true});
const upload=(p,name,text)=>picker(p).setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(text)});

test('replacing an edited draft requires consent; cancellation and reselection preserve it',async({page})=>{
  await page.goto('/');
  await page.getByLabel('Tu texto',{exact:true}).fill('Mi borrador');
  await expect(page.locator('#text')).toHaveValue('Mi borrador');
  const preview=await page.locator('#preview').evaluate(c=>c.toDataURL());
  const dialogs=[];page.on('dialog',async d=>{dialogs.push(d.message());await d.dismiss();});
  await upload(page,'nuevo.txt','Nuevo');
  await expect(page.locator('#document-status')).toContainText('cancelada');
  await expect(page.locator('#text')).toHaveValue('Mi borrador');
  expect(await page.locator('#preview').evaluate(c=>c.toDataURL())).toBe(preview);
  expect(dialogs).toHaveLength(1);
  page.removeAllListeners('dialog');page.on('dialog',d=>d.accept());
  await upload(page,'nuevo.txt','Nuevo');
  await expect(page.locator('#text')).toHaveValue('Nuevo');
});

test('reading locks editing, update activation, print and hardware controls; a second selection cannot race',async({page})=>{
  await page.addInitScript(()=>{
    const read=File.prototype.arrayBuffer;
    File.prototype.arrayBuffer=async function(){await new Promise(resolve=>window.releaseDocument=resolve);return read.call(this);};
  });
  await page.goto('/');
  await upload(page,'first.txt','Primero');
  await expect(page.locator('#document-status')).toHaveText('Leyendo archivo…');
  for(const id of ['document-file','content','intensity','connect','print','distance','feed','retract','apply-update'])await expect(page.locator('#'+id)).toBeDisabled();
  await expect(page.getByLabel('Tu texto',{exact:true})).toHaveAttribute('contenteditable','false');
  expect(await page.evaluate(()=>{const detail={action:'check'};dispatchEvent(new CustomEvent('mxw01-update-guard',{detail}));return detail.busy;})).toBe(true);
  await picker(page).evaluate(el=>{const dt=new DataTransfer();dt.items.add(new File(['Segundo'],'second.txt'));el.files=dt.files;el.dispatchEvent(new Event('change'));});
  await page.evaluate(()=>window.releaseDocument());
  await expect(page.locator('#text')).toHaveValue('Primero');
  await expect(picker(page)).toBeEnabled();
});

for(const [name,buffer,warning] of [
  ['empty.txt',Buffer.from(' \n'),'vacío'],
  ['encoding.txt',Buffer.from([0xc3,0x28]),'UTF-8'],
  ['long.md',Buffer.from('x'.repeat(5001)),'5000'],
  ['large.txt',Buffer.alloc(32769,120),'32 KiB'],
  ['fake.pdf',Buffer.from('Hola'),'\.txt o .md'],
])test(`rejects ${name} without replacing the draft or its raster`,async({page})=>{
  await page.goto('/');
  const source=await page.locator('#text').inputValue(),preview=await page.locator('#preview').evaluate(c=>c.toDataURL());
  await picker(page).setInputFiles({name,mimeType:'text/plain',buffer});
  await expect(page.locator('#document-status')).toContainText(warning);
  await expect(page.locator('#text')).toHaveValue(source);
  expect(await page.locator('#preview').evaluate(c=>c.toDataURL())).toBe(preview);
});

for(const source of ['- uno\n  - dos','<script>window.injected=true</script>\n<img src="https://invalid.example/x">','![imagen](https://invalid.example/x)','[enlace](https://invalid.example/)'])test(`unsupported MD keeps literal source and blocks stale preview: ${source.slice(0,20)}`,async({page})=>{
  const remote=[];page.on('request',r=>{if(r.url().includes('invalid.example'))remote.push(r.url());});
  await page.goto('/');
  await upload(page,'unsafe.md',source);
  await expect(page.locator('#text')).toHaveValue(source);
  await expect(page.getByLabel('Texto Markdown',{exact:true})).toBeVisible();
  await expect(page.locator('#editor-status')).not.toBeEmpty();
  await expect(page.locator('#dimensions')).toContainText('Corrige');
  await expect(page.locator('#print')).toBeDisabled();
  const black=await page.locator('#preview').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4!==3&&v!==255));
  expect(black).toBe(false);expect(remote).toEqual([]);
  expect(await page.evaluate(()=>window.injected)).toBeUndefined();
});

test('document height limit blocks printing without truncating the source',async({page})=>{
  await page.goto('/');
  const source='W '.repeat(2500);
  await upload(page,'tall.txt',source);
  await page.getByLabel('Tamaño de letra').selectOption('32');
  await expect(page.locator('#text')).toHaveValue(source);
  await expect(page.locator('#dimensions')).toContainText('4096');
  await expect(page.locator('#print')).toBeDisabled();
});
