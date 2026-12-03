import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const set=async(page,id,value)=>{await page.locator('#'+id).fill(String(value));await page.locator('#'+id).dispatchEvent('input');};
async function fixture(page) {
 return Buffer.from(await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=768;c.height=48;
  const x=c.getContext('2d');
  for(const [i,tone] of [0,64,128,192].entries()){x.fillStyle=`rgb(${tone} ${tone} ${tone})`;x.fillRect(i*192,0,192,48);}
  x.clearRect(576,0,192,48);
  return Array.from(Uint8Array.from(atob(c.toDataURL().split(',')[1]),v=>v.charCodeAt(0)));
 }));
}
const upload=async(page,buffer)=>{await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'histogram.png',mimeType:'image/png',buffer});await expect(page.locator('#dimensions')).toContainText('384 × 90');};
const bitmap=page=>page.locator('#preview').evaluate(c=>c.toDataURL());
// Run once against unchanged HEAD, then compare the same deterministic rasters.
test('histogram feature preserves baseline rasters for all modes and adjustments',async({page},testInfo)=>{
 await page.goto('/');await page.locator('#content').selectOption('image');await upload(page,await fixture(page));
 const actual={};
 for(const mode of ['threshold','ordered','floyd']) for(const levels of [false,true]) for(const invert of [false,true]) {
  await page.locator('#image-mode').selectOption(mode);
  await page.locator('#image-levels').setChecked(levels);
  if(levels){await set(page,'black-point',40);await set(page,'white-point',220);}
  await page.locator('#invert').setChecked(invert);
  for(const t of [0,128,160,255]) {
   await set(page,'threshold',t);
   actual[[mode,levels,invert,t].join('/')]=createHash('sha256').update(await bitmap(page)).digest('hex');
  }
 }
 expect(actual).toEqual(JSON.parse(readFileSync(new URL('../fixtures/histogram-rasters.json',import.meta.url),'utf8')));
});

test('informative histogram shows original image tones, synchronized markers, and no interaction',async({page})=>{
 await page.goto('/');
 await page.locator('#content').selectOption('image');
 await expect(page.locator('#image-histogram')).toBeHidden();
 await upload(page,await fixture(page));
 const graph=page.locator('#image-histogram');
 await expect(graph).toBeVisible();
 await expect(page.locator('#histogram-summary')).toContainText('9216 píxeles');
 await expect(page.locator('#histogram-summary')).toContainText('2304');
 const bars=await page.locator('#histogram-bars').getAttribute('d');
 expect((bars.match(/M/g)||[]).length).toBe(4);
 await expect(page.locator('#histogram-threshold')).toHaveAttribute('x1','172');
 const before=await bitmap(page);
 await page.locator('#histogram-chart').click({position:{x:50,y:40},force:true});
 expect(await bitmap(page)).toBe(before);
 await expect(page.locator('#threshold')).toHaveValue('160');
 await page.locator('#image-levels').check();
 await set(page,'black-point',40);await set(page,'white-point',220);
 expect(Number(await page.locator('#histogram-threshold').getAttribute('x1'))).toBeCloseTo(12+40+160*180/255);
 await expect(page.locator('#histogram-black')).toHaveAttribute('x1','52');
 await expect(page.locator('#histogram-white')).toHaveAttribute('x1','232');
 expect(await page.locator('#histogram-bars').getAttribute('d')).toBe(bars);
 await page.locator('#invert').check();
 expect(await page.locator('#histogram-bars').getAttribute('d')).toBe(bars);
 await set(page,'threshold',0);
 await expect(page.locator('#histogram-summary')).toContainText('ningún tono pasa a negro');
 await set(page,'threshold',255);
 await expect(page.locator('#histogram-threshold')).toHaveAttribute('x1','232');
 await page.locator('#image-mode').selectOption('ordered');
 await expect(page.locator('#histogram-summary')).toContainText('no es un corte');
 await expect(page.locator('#histogram-threshold')).toHaveAttribute('stroke-dasharray','4 3');
 await expect(page.locator('#histogram-summary')).toContainText('antes de invertir');
 await page.locator('#reset-levels').click();
 await expect(page.locator('#histogram-black')).toHaveAttribute('visibility','hidden');
 await page.setViewportSize({width:360,height:800});
 const bounds=await graph.boundingBox();expect(bounds.x+bounds.width).toBeLessThanOrEqual(360);
 await graph.screenshot({path:'.git/image-histogram-evidence/histogram-mobile.png'});
 await page.locator('#content').selectOption('text');await expect(graph).toBeHidden();
 await page.locator('#content').selectOption('image');await expect(graph).toBeVisible();
 await page.locator('#image-file').setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('bad')});
 await expect(page.locator('#image-status')).toContainText('válida');await expect(graph).toBeHidden();
});
