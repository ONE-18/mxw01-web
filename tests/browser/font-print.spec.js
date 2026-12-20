import {test,expect} from '@playwright/test';

for(const family of ['Lato','Merriweather','Roboto Mono','Oswald','Caveat','Pacifico','Inter'])test(`${family} sends exact loaded styled preview bytes with intensity and normal retraction`,async({page})=>{
  const extension='md',source='# ***Árbol***\n**Café** y *pingüino ñ*\n- Pan';
  await page.addInitScript(()=>{
    const device=new EventTarget(),notify=new EventTarget();
    const reply=(id,payload)=>{const b=Uint8Array.from([34,33,id,0,payload.length,0,...payload,0,255]);notify.value=new DataView(b.buffer);notify.dispatchEvent(new Event('characteristicvaluechanged'));};
    notify.startNotifications=async()=>notify;
    window.commands=[];window.printBytes=[];
    const control={async writeValueWithoutResponse(b){
      window.commands.push(Array.from(b));
      if(b[2]===0xa1)reply(0xa1,[0,0,0,0,0,0,0,0]);
      if([0xa3,0xa4,0xa9].includes(b[2]))reply(b[2],[0]);
      if(b[2]===0xad)reply(0xaa,[0]);
    }};
    const data={async writeValueWithoutResponse(b){window.printBytes.push(...b);}};
    device.gatt={connected:false,async connect(){this.connected=true;return this;},async getPrimaryService(){return {async getCharacteristic(uuid){return uuid.includes('ae01')?control:uuid.includes('ae02')?notify:data;}};},disconnect(){this.connected=false;device.dispatchEvent(new Event('gattserverdisconnected'));}};
    Object.defineProperty(navigator,'bluetooth',{value:{async requestDevice(){return device;}}});
  });
  await page.goto('/');
  await page.getByLabel('Archivo TXT o Markdown').setInputFiles({name:`nota.${extension}`,mimeType:'text/plain',buffer:Buffer.from(source)});
  await expect(page.locator('#text')).toHaveValue(source);
  await page.locator('#font').selectOption(`"MX ${family}"`);
  await expect(page.locator('#size')).toBeEnabled();
  await expect(page.locator('#font-status')).not.toContainText('No se pudo cargar');
  expect(await page.evaluate(()=>window.commands)).toEqual([]);
  const raster=()=>page.locator('#preview').evaluate(c=>{const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data,b=new Uint8Array(c.height*48);for(let i=0;i<c.width*c.height;i++)if(p[i*4]===0)b[i>>3]|=1<<(i&7);return Array.from(b);});
  const expected=await raster();
  await page.getByLabel('Intensidad de impresión',{exact:true}).fill('16');
  expect(await raster()).toEqual(expected);
  await page.getByRole('button',{name:'Conectar impresora',exact:true}).click();
  await expect(page.locator('#message')).toContainText('Prueba de papel completada');
  await page.getByRole('button',{name:'Imprimir texto',exact:true}).click();
  await expect(page.locator('#message')).toContainText('retroceso automático de 5 mm');
  expect(await page.evaluate(()=>window.printBytes)).toEqual(expected);
  expect(await page.evaluate(()=>window.commands.filter(b=>b[2]===0xa2))).toEqual(Array.from({length:2},()=>[34,33,162,0,1,0,16,112,255]));
  expect(await page.evaluate(()=>window.commands.filter(b=>[0xa3,0xa4].includes(b[2])).map(b=>[b[2],b[6],b[7]]))).toEqual([[0xa3,3,0],[0xa4,3,0],[0xa4,5,0]]);
});

test('file import works offline and never persists the document or filename',async({page,context})=>{
  await page.goto('/');await page.evaluate(()=>navigator.serviceWorker.ready);
  await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);await page.reload();
  const source='**Offline ñ**';
  await page.getByLabel('Archivo TXT o Markdown').setInputFiles({name:'private.md',mimeType:'text/markdown',buffer:Buffer.from(source)});
  await expect(page.locator('#text')).toHaveValue(source);
  await expect(page.locator('#editor-status')).toHaveText('');
  await expect(page.locator('#dimensions')).toContainText('384 ×');
  expect(await page.evaluate(()=>localStorage.length)).toBe(0);
  expect(await page.evaluate(()=>sessionStorage.length)).toBe(0);
  await page.reload();
  await expect(page.locator('#text')).not.toHaveValue(source);
  await expect(page.locator('#document-status')).toHaveText('');
});
