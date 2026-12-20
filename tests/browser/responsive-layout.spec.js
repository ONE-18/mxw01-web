import {test,expect} from '@playwright/test';

async function previewInView(page) {
 const bed=await page.locator('.paper-bed').boundingBox();
 const viewport=page.viewportSize();
 expect(bed.y).toBeGreaterThanOrEqual(0);
 expect(bed.y+bed.height).toBeLessThanOrEqual(viewport.height);
 expect(bed.height).toBeGreaterThanOrEqual(60);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
}

for(const viewport of [{width:360,height:740},{width:390,height:844},{width:1280,height:850}]) {
 test(`preview stays useful while adjusting a long note at ${viewport.width}px`,async({page},testInfo)=>{
  await page.setViewportSize(viewport);
  await page.goto('/');
  await page.getByLabel('Archivo TXT o Markdown').setInputFiles({name:'long.txt',mimeType:'text/plain',buffer:Buffer.from('Una nota larga para revisar el diseño.\n'.repeat(30))});
  await expect(page.locator('#dimensions')).toContainText('384 ×');
  await page.locator('#font').scrollIntoViewIfNeeded();
  await page.locator('#font').selectOption('"MX Lato"');
  await expect(page.locator('#size')).toBeEnabled();
  await expect(page.locator('#font-status')).not.toContainText('No se pudo cargar');
  await previewInView(page);
  await page.locator('#align').scrollIntoViewIfNeeded();
  await page.locator('#align').selectOption('center');
  await previewInView(page);
  const align=await page.locator('#align').boundingBox();
  expect(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id,{x:align.x+align.width/2,y:align.y+align.height/2})).toBe('align');
  if(viewport.width<761){
   const live=await page.locator('.preview-live').boundingBox();
   expect(live.height).toBeLessThanOrEqual(viewport.height*0.4);
  }
  await page.screenshot({path:testInfo.outputPath('text-adjustment.png')});
 });
}

test('range controls keep each title and value next to its slider',async({page})=>{
 await page.setViewportSize({width:360,height:740});
 await page.goto('/');
 await page.locator('#content').selectOption('image');
 await page.locator('#image-levels').check();
 for(const id of ['intensity','white-point','black-point','threshold']){
  const label=await page.locator(`label[for="${id}"]`).boundingBox();
  const slider=await page.locator('#'+id).boundingBox();
  expect(slider.y-label.y-label.height,id).toBeLessThanOrEqual(2);
  expect(slider.y+slider.height/2-label.y-label.height,id).toBeLessThanOrEqual(24);
  expect(slider.width,id).toBeGreaterThan(200);
 }
});

for(const viewport of [{width:320,height:568},{width:360,height:740},{width:740,height:360},{width:768,height:1024},{width:844,height:390},{width:1280,height:850}]){
 test(`image controls and tall preview remain usable at ${viewport.width}x${viewport.height}`,async({page},testInfo)=>{
  await page.setViewportSize(viewport);
  await page.goto('/');
  const buffer=Buffer.from(await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=384;canvas.height=1600;
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='#eee';ctx.fillRect(0,0,384,1600);
   ctx.fillStyle='#555';ctx.fillRect(32,16,150,1550);
   return Array.from(Uint8Array.from(atob(canvas.toDataURL().split(',')[1]),c=>c.charCodeAt(0)));
  }));
  await page.locator('#content').selectOption('image');
  await page.locator('#image-file').setInputFiles({name:'tall.png',mimeType:'image/png',buffer});
  await expect(page.locator('#dimensions')).toContainText('384 × 1600');
  await page.locator('#image-levels').check();
  for(const id of ['white-point','black-point','threshold','intensity']){
   const slider=page.locator('#'+id);
   await slider.scrollIntoViewIfNeeded();
   await slider.focus();
   await slider.press(id==='white-point'||id==='intensity'?'ArrowLeft':'ArrowRight');
   await previewInView(page);
   const rect=await slider.boundingBox();
   expect(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id,{x:rect.x+rect.width/2,y:rect.y+rect.height/2})).toBe(id);
  }
  await page.locator('#threshold').scrollIntoViewIfNeeded();
  await page.screenshot({path:testInfo.outputPath('image-adjustment.png')});
  const scroller=page.locator('.paper-bed');
  expect(await scroller.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
  await scroller.evaluate(el=>{el.scrollTop=500;});
  expect(await scroller.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  await page.locator('#rotation').selectOption('90');
  await page.locator('#mirror').selectOption('horizontal');
  await page.locator('#content').selectOption('text');
  const editor=page.getByLabel('Tu texto');
  await editor.scrollIntoViewIfNeeded();
  await editor.fill('Nota editable después de ajustar la imagen.');
  await expect(page.locator('#text')).toHaveValue('Nota editable después de ajustar la imagen.');
  await previewInView(page);
  // Print and manual movement stay reachable, but cannot run disconnected.
  for(const id of ['print','feed','retract']){
   await page.locator('#'+id).scrollIntoViewIfNeeded();
   await expect(page.locator('#'+id)).toBeInViewport();
   await expect(page.locator('#'+id)).toBeDisabled();
  }
 });
}

for(const mode of ['WYSIWYG','Markdown']){
 test(`sticky preview covers the real ${mode} editor without visual bleed`,async({page},testInfo)=>{
  await page.setViewportSize({width:360,height:740});
  await page.goto('/');
  await page.locator('#document-file').setInputFiles({name:mode==='Markdown'?'stacking.md':'stacking.txt',mimeType:'text/plain',buffer:Buffer.from('Una nota larga para revisar el diseño.\n'.repeat(30))});
  await expect(page.getByRole('textbox',{name:mode==='Markdown'?'Texto Markdown':'Tu texto',exact:true})).toBeVisible();
  await page.locator('#font').selectOption('"MX Lato"');
  await expect(page.locator('#size')).toBeEnabled();
  await expect(page.locator('#font-status')).not.toContainText('No se pudo cargar');
  await page.locator('#align').scrollIntoViewIfNeeded();
  await page.locator('#align').selectOption('center');
  await page.locator('#align').focus();
  await previewInView(page);
  const live=page.locator('.preview-live');
  // Sample the whole card, including the paper, disclaimer and dimensions.
  const intruders=await live.evaluate(el=>{
   const rect=el.getBoundingClientRect(),hits=[];
   for(let y=rect.top+10;y<rect.bottom-10;y+=12)for(let x=rect.left+10;x<rect.right-10;x+=12){
    const hit=document.elementFromPoint(x,y);
    if(hit&&!el.contains(hit))hits.push({x,y,tag:hit.tagName,className:hit.className});
   }
   return hits;
  });
  await page.screenshot({path:testInfo.outputPath('text-stacking.png')});
  expect(intruders.length,`editor hit targets above preview: ${JSON.stringify(intruders.slice(0,3))}`).toBe(0);
  // A transparent/incorrectly stacked card would change when the editor disappears.
  // Exclude the border's fractional last pixel and intentionally transparent rounded corners.
  const rect=await live.boundingBox();
  const clip={x:Math.ceil(rect.x)+2,y:Math.ceil(rect.y)+2,width:Math.floor(rect.width)-4,height:Math.floor(rect.height)-4};
  const before=await page.screenshot({clip,path:testInfo.outputPath('preview-with-editor.png')});
  await page.locator('#note-editor').evaluate(el=>{el.style.visibility='hidden';});
  const covered=await page.screenshot({clip,path:testInfo.outputPath('preview-without-editor.png')});
  await page.locator('#note-editor').evaluate(el=>{el.style.visibility='';});
  const difference=await page.evaluate(async images=>{
   const pixels=await Promise.all(images.map(async bytes=>{
    const image=await createImageBitmap(new Blob([Uint8Array.from(bytes)],{type:'image/png'}));
    const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);image.close();
    return {width:canvas.width,height:canvas.height,data:ctx.getImageData(0,0,canvas.width,canvas.height).data};
   }));
   const [a,b]=pixels;let count=0,left=a.width,top=a.height,right=0,bottom=0;
   for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
    const at=(y*a.width+x)*4;
    if(a.data.slice(at,at+4).some((value,index)=>value!==b.data[at+index])){count++;left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);}
   }
   return {count,bounds:[left,top,right,bottom],sizes:[[a.width,a.height],[b.width,b.height]]};
  },[Array.from(before),Array.from(covered)]);
  console.log('stacking screenshot pixel difference',mode,difference);
  expect(difference.count,'preview pixels must not depend on editor content behind it').toBe(0);
  // Move editor text and then its toolbar behind different parts of the fixed card.
  await page.locator('#align').blur();
  for(const targetTop of [60,180]){
   await page.locator('#note-editor').evaluate((el,top)=>scrollBy(0,el.getBoundingClientRect().top-top),targetTop);
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   expect(Math.abs((await page.locator('#note-editor').boundingBox()).y-targetTop)).toBeLessThan(2);
   expect(await live.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    for(let y=rect.top+10;y<rect.bottom-10;y+=12)for(let x=rect.left+10;x<rect.right-10;x+=12){
     const hit=document.elementFromPoint(x,y);
     if(hit&&!el.contains(hit))return false;
    }
    return true;
   })).toBe(true);
  }
  await page.screenshot({path:testInfo.outputPath('text-scroll-overlap.png')});
  // Tall canvas/ruler must stay inside the paper scroller, even after scrolling.
  for(const scrollTop of [0,400]){
   await page.locator('.paper-bed').evaluate((el,top)=>{el.scrollTop=top;},scrollTop);
   expect(await page.locator('.paper-bed').evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return [rect.left+30,(rect.left+rect.right)/2,rect.right-30].every(x=>
     !document.elementFromPoint(x,rect.bottom+3)?.closest('.paper-bed'));
   })).toBe(true);
  }
 });
}
