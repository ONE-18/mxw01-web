import {test,expect} from '@playwright/test';

test('release is visible and checking updates does not reload or discard a formatted draft',async({page})=>{
 await page.goto('/');
 const info=await(await page.request.get('/version.json?test='+Date.now())).json();
 await expect(page.locator('.version')).toContainText(info.branch);
 await page.getByLabel('Tu texto').fill('Mi borrador privado');
 await page.getByRole('button',{name:'Buscar actualizaciones',exact:true}).click();
 await expect(page.locator('#update-status')).toContainText('actualizada');
 await expect(page.getByLabel('Tu texto')).toHaveText('Mi borrador privado');
});

async function updateFixture(page,context){
 const {createServer}=await import('node:http');
 const origin=process.env.TEST_BASE_URL;
 const info=await(await fetch(origin+'/version.json')).json();
 let current=info.id;
 const next='abcdef0123456789abcd';
 const server=createServer(async(req,res)=>{
  try{
   if(req.url==='/legacy'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Legacy</title><p>Unresponsive old client</p>');return;}
   const url=new URL(req.url,origin);
   const upstream=await fetch(origin+url.pathname+url.search);
   const type=upstream.headers.get('content-type')||'';
   res.statusCode=upstream.status;
   res.setHeader('Content-Type',type);res.setHeader('Cache-Control','no-store');
   if(type.includes('javascript')||type.includes('json')||type.includes('html')||type.includes('manifest')){
    res.end((await upstream.text()).replaceAll(info.id,current));
   }else res.end(Buffer.from(await upstream.arrayBuffer()));
  }catch(error){res.statusCode=500;res.end(String(error));}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url=`http://127.0.0.1:${server.address().port}`;
 await page.goto(url);
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
 return {url,next,advance:()=>{current=next;},close:()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);})};
}

test('waiting update requires consent, cancel preserves draft, explicit acceptance reloads only that tab',async({page,context})=>{
 const fixture=await updateFixture(page,context);
 try{
  const other=await context.newPage();await other.goto(fixture.url);
  await page.getByLabel('Tu texto').fill('NO PERDER');
  await other.getByLabel('Tu texto').fill('OTRA NOTA');
  const controller=await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL);
  fixture.advance();
  await page.getByRole('button',{name:'Buscar actualizaciones',exact:true}).click();
  const apply=page.getByRole('button',{name:'Actualizar y recargar',exact:true});
  await expect(apply).toBeVisible();
  await expect.poll(()=>page.evaluate(async()=>Boolean((await navigator.serviceWorker.getRegistration()).waiting))).toBe(true);
  expect(await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL)).toBe(controller);
  page.once('dialog',dialog=>dialog.dismiss());await apply.click();
  await expect(page.getByLabel('Tu texto')).toHaveText('NO PERDER');
  expect(await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL)).toBe(controller);
  page.once('dialog',dialog=>dialog.accept());await Promise.all([page.waitForEvent('load'),apply.click()]);
  await expect.poll(()=>page.evaluate(()=>navigator.serviceWorker.controller?.scriptURL)).toContain(fixture.next);
  await expect(page.getByLabel('Tu texto')).not.toHaveText('NO PERDER');
  await expect(other.getByLabel('Tu texto')).toHaveText('OTRA NOTA');
  await context.setOffline(true);await page.reload();await expect(page.getByRole('heading',{name:'Texto en papel.'})).toBeVisible();
 }finally{await context.setOffline(false);await fixture.close();}
});

test('unresponsive legacy window denies activation without discarding either draft',async({page,context})=>{
 const fixture=await updateFixture(page,context);
 try{
  const legacy=await context.newPage();await legacy.goto(fixture.url+'/legacy');
  fixture.advance();await page.getByRole('button',{name:'Buscar actualizaciones',exact:true}).click();
  const apply=page.getByRole('button',{name:'Actualizar y recargar',exact:true});await expect(apply).toBeVisible();
  await expect.poll(()=>page.evaluate(async()=>Boolean((await navigator.serviceWorker.getRegistration()).waiting))).toBe(true);
  page.once('dialog',dialog=>dialog.accept());await apply.click();
  await expect(page.locator('#update-status')).toContainText('no responde',{timeout:8000});
  expect(await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL)).not.toContain(fixture.next);
 }finally{await fixture.close();}
});

test('a connecting second tab vetoes activation',async({page,context})=>{
 const fixture=await updateFixture(page,context);
 try{
  const other=await context.newPage();
  await other.addInitScript(()=>Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:()=>new Promise(()=>{})}}));
  await other.goto(fixture.url);await other.getByRole('button',{name:'Conectar impresora',exact:true}).click();
  fixture.advance();await page.getByRole('button',{name:'Buscar actualizaciones',exact:true}).click();
  const apply=page.getByRole('button',{name:'Actualizar y recargar',exact:true});await expect(apply).toBeVisible();
  await expect.poll(()=>page.evaluate(async()=>Boolean((await navigator.serviceWorker.getRegistration()).waiting))).toBe(true);
  page.once('dialog',dialog=>dialog.accept());await apply.click();
  await expect(page.locator('#update-status')).toContainText('otra ventana');
  expect(await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL)).not.toContain(fixture.next);
  await expect(other.getByRole('button',{name:'Actualizar y recargar',exact:true})).toBeDisabled();
 }finally{await fixture.close();}
});
