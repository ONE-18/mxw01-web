import {test,expect} from '@playwright/test';
async function image(page,height) {
 const buffer=Buffer.from(await page.evaluate(height=>{
  const c=document.createElement('canvas');c.width=384;c.height=height;
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,384,height);x.fillStyle='#000';x.fillRect(32,16,128,40);
  return Array.from(Uint8Array.from(atob(c.toDataURL().split(',')[1]),v=>v.charCodeAt(0)));
 },height));
 await page.locator('#content').selectOption('image');
 await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'ruler.png',mimeType:'image/png',buffer});
 await expect(page.locator('#dimensions')).toContainText(`384 × ${Math.max(90,height)}`);
}
async function aligned(page,mm) {
 const c=await page.locator('#preview').boundingBox();
 const tick=await page.locator(`#preview-ruler [data-mm="${mm}"] line`).boundingBox();
 const rows=await page.locator('#preview').getAttribute('height');
 expect(Math.abs(tick.y-(c.y+(mm-9)*8*c.height/Number(rows)))).toBeLessThan(1);
}
test('preview ruler has centimeter numbers, half-centimeter and millimeter ticks without changing raster',async({page},testInfo)=>{
 await page.goto('/');
 await expect(page.locator('#preview-ruler')).toBeVisible();
 await image(page,400);
 await expect(page.locator('#preview-ruler')).toHaveAttribute('aria-label',/59 mm/);
 await expect(page.locator('#preview-ruler [data-mm]')).toHaveCount(60);
 for(const [mm,kind,label] of [[0,'cm','0'],[1,'mm',''],[5,'half',''],[10,'cm','1'],[50,'cm','5']]) {
  const tick=page.locator(`#preview-ruler [data-mm="${mm}"]`);
  await expect(tick).toHaveAttribute('data-kind',kind);
  await expect(tick.locator('text')).toHaveText(label);
 }
 const raster=await page.locator('#preview').evaluate(c=>c.toDataURL());
 for(const width of [360,1280]) {
  await page.setViewportSize({width,height:850});
  await expect.poll(async()=>{const c=await page.locator('#preview').boundingBox();const r=await page.locator('#preview-ruler').boundingBox();const margin=await page.locator('#preview-top-margin').boundingBox();return Math.abs(c.height+margin.height-r.height);}).toBeLessThan(1);
  await aligned(page,0);await aligned(page,9);await aligned(page,10);await aligned(page,50);
  const paper=await page.locator('.paper').boundingBox(),content=await page.locator('#preview').boundingBox();
  expect(Math.abs(content.y-paper.y-9*8*content.height/400)).toBeLessThan(1);
  expect(await page.locator('#preview').evaluate(c=>c.toDataURL())).toBe(raster);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
 await page.setViewportSize({width:360,height:850});
 await page.locator('.paper-bed').screenshot({path:testInfo.outputPath('ruler-mobile.png')});
 await page.locator('#content').selectOption('text');
 const rows=await page.locator('#preview').getAttribute('height');
 await expect(page.locator('#preview-ruler [data-mm]')).toHaveCount(Math.floor(Number(rows)/8+9)+1);
 await expect(page.locator('#ruler-hint')).toContainText('9 mm');
});
test('ruler scrolls with tall previews and follows rotation and minimum paper padding',async({page})=>{
 await page.goto('/');await image(page,1600);
 await expect(page.locator('#preview-ruler [data-mm]')).toHaveCount(210);
 await page.locator('.paper-bed').evaluate(el=>{el.scrollTop=150;});
 await aligned(page,50);
 await page.locator('#rotation').selectOption('90');
 const rows=Number(await page.locator('#preview').getAttribute('height'));
 await expect(page.locator('#preview-ruler [data-mm]')).toHaveCount(Math.floor(rows/8+9)+1);
 await image(page,24);
 await expect(page.locator('#preview-ruler')).toHaveAttribute('aria-label',/20.25 mm/);
 await expect(page.locator('#preview-ruler [data-mm]')).toHaveCount(21);
 await aligned(page,10);
});
