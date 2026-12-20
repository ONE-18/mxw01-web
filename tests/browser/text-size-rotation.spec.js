import {test,expect} from '@playwright/test';
import {writeFileSync} from 'node:fs';

function simulatedPrinter(){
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
 const data={async writeValueWithoutResponse(b){if(window.holdPrint)await new Promise(r=>{window.releasePrint=r;});window.printBytes.push(...b);}};
 device.gatt={connected:false,async connect(){this.connected=true;return this;},async getPrimaryService(){return {async getCharacteristic(uuid){return uuid.includes('ae01')?control:uuid.includes('ae02')?notify:data;}};},disconnect(){this.connected=false;device.dispatchEvent(new Event('gattserverdisconnected'));}};
 Object.defineProperty(navigator,'bluetooth',{value:{async requestDevice(){return device;}}});
}

const raster=page=>page.locator('#preview').evaluate(c=>({width:c.width,height:c.height,pixels:Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data)}));
test.beforeEach(async({page})=>{page.on('dialog',d=>d.accept());});
const note=async(page,text='Árbol pingüino')=>{
 await page.getByLabel('Archivo TXT o Markdown').setInputFiles({name:'size.md',mimeType:'text/markdown',buffer:Buffer.from(text)});
 await expect(page.locator('#text')).toHaveValue(text);
};
test('integer number and slider stay synced; invalid edits clear preview and block printing',async({page})=>{
 await page.goto('/');
 await expect(page.locator('#size')).toHaveAttribute('type','number');
 await expect(page.locator('#size')).toHaveValue('24');
 const before=await raster(page);
 await page.locator('#size').fill('37');
 await expect(page.locator('#size-range')).toHaveValue('37');
 expect((await raster(page)).pixels).not.toEqual(before.pixels);
 await page.locator('#size-range').fill('43');
 await expect(page.locator('#size')).toHaveValue('43');
 for(const value of ['', '7','97','24.5']){
  await page.locator('#size').fill(value);
  await expect(page.locator('#dimensions')).toContainText('entero entre 8 y 96');
  await expect(page.locator('#print')).toBeDisabled();
  const image=await raster(page);expect(image.height).toBe(90);expect(image.pixels.every(x=>x===255)).toBe(true);
 }
 for(const value of ['8','96','24']){
  await page.locator('#size').fill(value);
  await expect(page.locator('#dimensions')).toContainText('384 ×');
 }
 expect(await raster(page)).toEqual(before);
});

test('180 degrees reverses every pixel at identical physical size, including styled local font',async({page})=>{
 await page.goto('/');await note(page,'# ***Árbol***\n**Café** y *pingüino ñ*\n- Pan');
 await page.locator('#font').selectOption('"MX Lato"');
 await expect(page.locator('#size')).toBeEnabled();
 await expect(page.locator('#font-status')).not.toContainText('No se pudo cargar');
 await page.locator('#size').fill('37');
 const before=await raster(page);
 await page.locator('#text-rotation').selectOption('180');
 const after=await raster(page);expect(after.height).toBe(before.height);
 const reversed=[];for(let i=before.pixels.length-4;i>=0;i-=4)reversed.push(...before.pixels.slice(i,i+4));
 expect(after.pixels).toEqual(reversed);
 await page.locator('#text-rotation').selectOption('0');expect(await raster(page)).toEqual(before);
});

test('sideways labels use paper length without shrinking and quarter turns match exact ink',async({page})=>{
 await page.goto('/');
 const source='Etiqueta larga Árbol pingüino 12345 · '.repeat(3).trim();
 await note(page,source);await page.locator('#size').fill('37');
 await page.locator('#text-rotation').selectOption('90');
 await expect(page.locator('#dimensions')).toContainText('1 líneas');
 const right=await page.locator('#preview').evaluate(c=>{window.sidewaysPixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return {width:c.width,height:c.height};});expect(right.width).toBe(384);expect(right.height).toBeGreaterThan(1000);expect(right.height).toBeLessThanOrEqual(4096);
 // Independent horizontal canvas: same 37 px glyphs, then compare inverse-rotated ink, no scale.
 const check=await page.evaluate(({source,right})=>{
  right.pixels=window.sidewaysPixels;
  const w=right.height,c=document.createElement('canvas');c.width=w;c.height=384;
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,w,384);
  ctx.font='37px sans-serif';ctx.fillStyle='#000';ctx.textBaseline='alphabetic';
  const m=ctx.measureText(source),left=Math.max(0,m.actualBoundingBoxLeft||0);
  ctx.fillText(source,12+left,12+Math.max(37,m.actualBoundingBoxAscent||0));
  const p=ctx.getImageData(0,0,w,384).data;
  let mismatch=0,ink=0,opaque=true,edgeInk=0;
  for(let y=0;y<384;y++)for(let x=0;x<w;x++){
   const src=(y*w+x)*4,dst=(x*384+383-y)*4;
   const expected=p[src]<160?0:255;
   if(right.pixels[dst]!==expected)mismatch++;
   if(expected===0){ink++;if(x<12||x>=w-12||y<12||y>=372)edgeInk++;}
   if(right.pixels[dst+3]!==255)opaque=false;
  }
  return {mismatch,ink,opaque,edgeInk};
 },{source,right});
 expect(check).toMatchObject({mismatch:0,opaque:true,edgeInk:0});expect(check.ink).toBeGreaterThan(1000);
 await page.locator('#text-rotation').selectOption('270');
 const mismatch=await page.locator('#preview').evaluate(c=>{const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data,r=window.sidewaysPixels;let n=0;for(let i=0;i<p.length;i+=4)for(let k=0;k<4;k++)if(p[i+k]!==r[r.length-4-i+k])n++;return n;});
 expect(mismatch).toBe(0);
 await note(page,'línea\n'.repeat(30));
 await expect(page.locator('#dimensions')).toContainText('384');await expect(page.locator('#print')).toBeDisabled();
 expect((await raster(page)).pixels.every(x=>x===255)).toBe(true);
 await page.locator('#text-rotation').selectOption('0');
 await expect(page.locator('#dimensions')).toContainText('384 ×');
 await page.locator('#size').fill('96');await note(page,'# título\n'.repeat(35));
 await expect(page.locator('#dimensions')).toContainText('4096');
 expect((await raster(page)).pixels.every(x=>x===255)).toBe(true);
});

for(const viewport of [{width:1280,height:900},{width:390,height:844}])test(`simulated BLE matches every rotation at ${viewport.width}px and controls stay locked`,async({page},testInfo)=>{
 test.setTimeout(60000);
 await page.setViewportSize(viewport);await page.addInitScript(simulatedPrinter);await page.goto('/');
 await note(page,'# ***Café***\n**Árbol** y *pingüino ñ*\n- Pan');
 await page.locator('#font').selectOption('"MX Lato"');await expect(page.locator('#size')).toBeEnabled();await expect(page.locator('#font-status')).not.toContainText('No se pudo cargar');
 await page.locator('#size').fill('29');
 await page.locator('#connect').click();await expect(page.locator('#message')).toContainText('Prueba de papel completada');
 const evidence=[];
 for(const angle of ['0','90','180','270']){
  await page.locator('#text-rotation').selectOption(angle);
  await page.evaluate(()=>{window.printBytes=[];const c=document.querySelector('#preview'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;window.expectedBytes=new Uint8Array(c.height*48);for(let i=0;i<c.width*c.height;i++)if(p[i*4]===0)window.expectedBytes[i>>3]|=1<<(i&7);});
  await page.locator('#intensity').fill('16');
  await page.evaluate(()=>{window.holdPrint=true;});
  await page.locator('#print').click();
  await expect.poll(()=>page.evaluate(()=>Boolean(window.releasePrint))).toBe(true);
  for(const id of ['size','size-range','text-rotation','font','intensity','apply-update'])await expect(page.locator('#'+id)).toBeDisabled();
  await page.evaluate(()=>{window.holdPrint=false;window.releasePrint();window.releasePrint=null;});
  await expect(page.locator('#message')).toContainText('retroceso automático de 5 mm');
  const result=await page.evaluate(()=>({bytes:window.printBytes.length,equal:window.printBytes.length===window.expectedBytes.length&&window.printBytes.every((v,i)=>v===window.expectedBytes[i]),height:document.querySelector('#preview').height}));
  expect(result.equal).toBe(true);evidence.push({angle,...result});
  await page.locator('#intensity').fill('93');
 }
 await page.locator('#size').fill('');await expect(page.locator('#print')).toBeDisabled();
 const sent=await page.evaluate(()=>window.printBytes.length);
 await page.locator('#print').dispatchEvent('click');expect(await page.evaluate(()=>window.printBytes.length)).toBe(sent);
 await page.locator('#size').fill('29');
 await page.locator('#text-rotation').scrollIntoViewIfNeeded();
 const geometry=await page.locator('#size').evaluate(e=>{const r=e.getBoundingClientRect();return {width:r.width,scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth};});
 expect(geometry.scrollWidth).toBeLessThanOrEqual(viewport.width);
 await page.screenshot({path:testInfo.outputPath(`text-controls-${viewport.width}.png`),fullPage:true});
 await page.locator('.preview-live').screenshot({path:testInfo.outputPath(`rotated-preview-${viewport.width}.png`)});
 writeFileSync(testInfo.outputPath('transport.json'),JSON.stringify({viewport,evidence,geometry},null,2));
});

test('default 24px remains byte-identical to the preserved responsive baseline',async({page,context})=>{
 test.skip(!process.env.BASELINE_URL,'Set BASELINE_URL to an isolated build of the preserved layout.');
 await page.goto('/');const candidate=await page.locator('#preview').evaluate(c=>c.toDataURL());
 const baseline=await context.newPage();await baseline.goto(process.env.BASELINE_URL);
 await expect(baseline.locator('#dimensions')).toContainText('previsualización del envío');
 expect(await baseline.locator('#preview').evaluate(c=>c.toDataURL())).toBe(candidate);
 await baseline.close();
});
