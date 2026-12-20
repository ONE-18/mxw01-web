import {test,expect} from '@playwright/test';
const families=['Lato','Merriweather','Roboto Mono','Oswald','Caveat','Pacifico'].map(n=>`"MX ${n}"`);
const select=(page,family)=>page.locator('#font').selectOption(family);
const preview=page=>page.locator('#preview').evaluate(c=>c.toDataURL());

test('font loading blocks stale printing and update activation until real faces are ready',async({page})=>{
 await page.addInitScript(()=>{
  const load=document.fonts.load;
  window.releaseFonts=null;
  document.fonts.load=async function(...args){
   if(args[0].includes('MX Lato'))await new Promise(resolve=>{window.releaseFonts=resolve;});
   return load.apply(this,args);
  };
 });
 await page.goto('/');
 const before=await preview(page);
 await select(page,families[0]);
 await expect(page.locator('#font-status')).toContainText('Cargando');
 await expect(page.locator('#size')).toBeDisabled();
 await expect(page.locator('#print')).toBeDisabled();
 expect(await preview(page)).toBe(before);
 expect(await page.evaluate(()=>{const detail={action:'inspect'};dispatchEvent(new CustomEvent('mxw01-update-guard',{detail}));return detail.busy;})).toBe(true);
 // Switch while the first face is pending; its later completion must not win.
 await select(page,families[1]);
 await expect(page.locator('#font')).toHaveValue(families[1]);
 await expect(page.locator('#size')).toBeEnabled();
 const chosen=await preview(page);
 await page.evaluate(()=>window.releaseFonts());
 await expect(page.locator('#font')).toHaveValue(families[1]);
 expect(await preview(page)).toBe(chosen);
 await expect(page.locator('#text')).toHaveValue('Una cosa cada vez.\n\nHaz espacio para lo importante.');
});

test('font failure is explicit and cannot print a fallback raster; generic choice recovers',async({page})=>{
 await page.addInitScript(()=>{
  const load=document.fonts.load;
  document.fonts.load=function(...args){return args[0].includes('MX Lato')?Promise.reject(new Error('offline broken font')):load.apply(this,args);};
 });
 await page.goto('/');
 await select(page,families[0]);
 await expect(page.locator('#font-status')).toContainText('No se pudo cargar');
 await expect(page.locator('#print')).toBeDisabled();
 await expect(page.locator('#size')).toBeEnabled();
 await select(page,'serif');
 await expect(page.locator('#font-status')).toBeEmpty();
 await expect(page.locator('#dimensions')).toContainText('384 ×');
});

test('all six local fonts really load offline and yield distinct styled rasters with clear margins',async({page,context})=>{
 test.setTimeout(60000);
 const remote=[];page.on('request',r=>{if(!['127.0.0.1','mxw01.proxlocal.duckdns.org'].includes(new URL(r.url()).hostname))remote.push(r.url());});
 await page.goto('/');await page.evaluate(()=>navigator.serviceWorker.ready);
 await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
 for(const family of ['"MX Inter"','"MX Lora"','"MX JetBrains Mono"','"MX Dancing Script"','"MX Anton"',...families]){await select(page,family);await expect(page.locator('#size')).toBeEnabled();await expect(page.locator('#font-status')).not.toContainText('No se pudo cargar');}
 await context.setOffline(true);await page.reload();
 await page.getByLabel('Archivo TXT o Markdown').setInputFiles({name:'fonts.md',mimeType:'text/markdown',buffer:Buffer.from('# ***ÁÉÍÓÚ fj***\n## *jjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjj*\n- **Árbol** y *pingüino*\n1. WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW')});
 const rasters=[];
 for(const family of ['sans-serif','serif','monospace','"MX Inter"','"MX Lora"','"MX JetBrains Mono"','"MX Dancing Script"','"MX Anton"',...families]){
  await select(page,family);
  if(family.includes('MX')){
   await expect(page.locator('#size')).toBeEnabled();
   await expect(page.locator('#font-status')).not.toContainText('No se pudo cargar');
   expect(await page.evaluate(async family=>{
    for(const style of ['','bold ','italic ','bold italic ']){
     const faces=await document.fonts.load(`${style}24px ${family}`,'Árbol pingüino ñ');
     if(!faces.length||!document.fonts.check(`${style}24px ${family}`,'Árbol pingüino ñ'))return false;
    }return true;
   },family)).toBe(true);
  }
  for(const size of ['20','24','32'])for(const align of ['left','center','right']){
   await page.locator('#size').fill(size);await page.locator('#align').selectOption(align);
   const edges=await page.locator('#preview').evaluate(c=>{
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let edge=0,ink=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4]===0){ink++;if(x<8||x>=c.width-8||y<8||y>=c.height-8)edge++;}
    return {edge,ink};
   });expect(edges.edge,`${family}/${size}/${align}`).toBe(0);expect(edges.ink).toBeGreaterThan(0);
  }
  rasters.push(await preview(page));
 }
 expect(new Set(rasters).size).toBe(rasters.length);
 expect(remote).toEqual([]);
});
