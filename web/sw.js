// Build replaces both declarations from the complete output graph.
const CACHE = 'mxw01-shell-development';
const ASSETS = [];
const FONT_ASSETS = [];
const FONT_CACHE = 'mxw01-fonts-v1';
const fontURLs = new Set(FONT_ASSETS.map(path => new URL(path,self.registration.scope).href));
const assetURLs = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  // No skipWaiting: una actualización nunca interrumpe una impresión abierta.
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});

// Keep old static caches: an open older tab must retain its exact modules.
// No user content is stored; cache removal is a manual browser-site-data action.
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

let applying=false;
self.addEventListener('message',event=>{
 if(event.data?.type!=='APPLY_UPDATE')return;
 event.waitUntil((async()=>{
  const reply=ok=>event.ports[0]?.postMessage({ok});
  if(applying){reply(false);return;}applying=true;
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  let activated=false;
  try{
   if(!windows.some(client=>client.id===event.source?.id)){reply(false);return;}
   const safe=await Promise.all(windows.map(client=>new Promise(resolve=>{
    const channel=new MessageChannel();
    const timer=setTimeout(()=>{channel.port1.close();resolve(false);},2500);
    channel.port1.onmessage=message=>{clearTimeout(timer);channel.port1.close();resolve(message.data?.safe===true);};
    client.postMessage({type:'PREPARE_UPDATE'},[channel.port2]);
   })));
   const current=await self.clients.matchAll({type:'window',includeUncontrolled:true});
   if(safe.some(value=>!value)||current.some(client=>!windows.some(old=>old.id===client.id))){reply(false);return;}
   activated=true;reply(true);await self.skipWaiting();
  }finally{
   if(!activated)for(const client of windows)client.postMessage({type:'RELEASE_UPDATE'});
   applying=false;
  }
 })());
});

const shareURL = new URL('./share-target', self.registration.scope).href;

async function receiveShare(request) {
  let payload;
  try {
    // Limitar el multipart antes de decodificarlo; nunca enviarlo a nginx.
    const length = Number(request.headers.get('Content-Length'));
    if (length > 11 * 1024 * 1024) throw new Error('El contenido supera el máximo de 10 MB.');
    const data = await request.formData();
    const files = data.getAll('images').filter(file => file instanceof File && file.size);
    if (files.length > 1) throw new Error('Comparte solo una imagen cada vez.');
    if (files.length) {
      const file = files[0];
      if (!['image/png','image/jpeg'].includes(file.type)) throw new Error('Selecciona una imagen PNG o JPEG.');
      if (file.size > 10 * 1024 * 1024) throw new Error('La imagen debe ocupar como máximo 10 MB.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
      payload = {image:{name:file.name,type:file.type,base64:btoa(binary)}};
    } else {
      const values = ['title','text','url'].map(key => data.get(key)).filter(value => typeof value === 'string' && value.trim());
      const text = [...new Set(values)].join('\n');
      if (!text) throw new Error('No se recibió texto ni una imagen.');
      if (text.length > 5000) throw new Error('El texto compartido supera los 5000 caracteres.');
      payload = {text};
    }
  } catch (error) {
    payload = {error: error.message};
  }
  const cache = await caches.open(CACHE);
  const shell = await cache.match(new URL('./', self.registration.scope).href);
  if (!shell) return new Response('Abre la app con conexión antes de compartir.', {status:503});
  // JSON escapado como texto HTML, sin scripts inline ni almacenamiento persistente.
  const encoded = JSON.stringify(payload).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const html = (await shell.text()).replace('</body>', () => `<div id="shared-content" hidden>${encoded}</div></body>`);
  const headers = new Headers(shell.headers);
  headers.delete('Content-Length');
  headers.delete('Content-Encoding');
  headers.set('Cache-Control','no-store');
  headers.set('Content-Type','text/html; charset=utf-8');
  return new Response(html, {headers});
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method === 'POST' && request.url === shareURL) {
    event.respondWith(receiveShare(request));
    return;
  }
  if (request.method !== 'GET') return;
  if(fontURLs.has(request.url)){
    const response=caches.open(FONT_CACHE).then(async cache=>{
      const hit=await cache.match(request);if(hit)return hit;
      const fresh=await fetch(request);
      if(fresh.ok&&fresh.type!=='opaque')await cache.put(request,fresh.clone());
      return fresh;
    });
    event.respondWith(response);event.waitUntil(response.then(()=>{},()=>{}));return;
  }
  // Solo la interfaz estática: nunca almacenar contenido, archivos ni peticiones ajenas.
  if (!assetURLs.has(request.url)) {
    // Exact old version only: never substitute new bytes for an old open tab.
    const url=new URL(request.url);
    if(url.origin===self.location.origin && /^[a-f0-9]{20}$/.test(url.searchParams.get('v')||'')){
      event.respondWith(caches.match(request).then(hit=>hit||fetch(request)));
    }
    return;
  }
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(request)) || fetch(request)));
});
