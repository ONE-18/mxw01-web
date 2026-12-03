const button = document.getElementById('install-app');
const help = document.getElementById('install-help');
let deferredPrompt = null;
let installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function showInstalled() {
  installed = true;
  deferredPrompt = null;
  button.hidden = true;
  help.textContent = 'App instalada. Ábrela desde su icono; Bluetooth sigue necesitando un navegador compatible.';
}

if (installed) showInstalled();
else if (!window.isSecureContext) {
  help.textContent = 'Para instalar la app, abre esta página mediante HTTPS en Chrome para Android.';
} else {
  help.textContent = 'En Chrome para Android: menú ⋮ → Añadir a pantalla de inicio → Instalar. En iPhone/iPad: Safari → Compartir → Añadir a pantalla de inicio (sin impresión Bluetooth).';
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  if (installed) return;
  deferredPrompt = event;
  button.hidden = false;
});

button.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  const prompt = deferredPrompt;
  deferredPrompt = null;
  button.hidden = true;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome === 'accepted') showInstalled();
  } catch {
    help.textContent = 'No se pudo abrir la instalación. Usa el menú de Chrome → Añadir a pantalla de inicio → Instalar.';
  }
});

window.addEventListener('appinstalled', showInstalled);

if (window.isSecureContext && 'serviceWorker' in navigator) {
  const status=document.getElementById('update-status');
  const check=document.getElementById('check-update');
  const apply=document.getElementById('apply-update');
  let registration, pending=false;
  const offer=()=>{if(registration?.waiting&&navigator.serviceWorker.controller&&registration.waiting.scriptURL!==navigator.serviceWorker.controller.scriptURL){apply.hidden=false;status.textContent='Actualización disponible. No se aplicará sin tu permiso.';}};
  async function checkUpdate(){
    check.disabled=true;
    try{
      const response=await fetch('./version.json?check='+Date.now(),{cache:'no-store'});
      if(!response.ok)throw new Error();
      const info=await response.json();
      if(!/^[a-f0-9]{20}$/.test(info.id))throw new Error();
      registration=await navigator.serviceWorker.register(`./sw.js?v=${info.id}`,{updateViaCache:'none'});
      watch();
      status.textContent=info.id===BUILD_INFO.id?'La aplicación está actualizada.':'Preparando actualización; puedes seguir trabajando.';
      offer();
    }catch{status.textContent='No se pudo comprobar la actualización. Tu contenido sigue intacto.';}
    finally{check.disabled=false;}
  }
  function watch(){
    offer();registration.addEventListener('updatefound',()=>{
      const worker=registration.installing;
      worker?.addEventListener('statechange',offer);
    });
  }
  navigator.serviceWorker.getRegistration().then(existing=>existing||navigator.serviceWorker.register(BUILD_INFO.worker,{updateViaCache:'none'})).then(value=>{registration=value;watch();}).catch(()=>{
    help.textContent='No se pudo preparar el modo sin conexión. La web sigue disponible; recarga con conexión para reintentarlo.';
  });
  function guard(action='status'){
    const detail={action,busy:true,dirty:true};window.dispatchEvent(new CustomEvent('mxw01-update-guard',{detail}));return detail;
  }
  navigator.serviceWorker.addEventListener('message',event=>{
    if(event.data?.type==='PREPARE_UPDATE')event.ports[0]?.postMessage({safe:!guard('prepare').busy});
    if(event.data?.type==='RELEASE_UPDATE')guard('release');
  });
  let controlled=Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(!controlled){controlled=true;return;}
    guard('release');
    if(pending){pending=false;guard('release');if(!guard().busy)location.reload();}
    else{status.textContent='Nueva versión preparada. Recarga solo cuando termines; el contenido no se guarda.';apply.hidden=false;}
  });
  apply.addEventListener('click',async()=>{
    if(guard().busy)return;
    if(!confirm('Actualizar recargará esta pestaña. Se perderán la nota, su formato y la imagen sin guardar. ¿Continuar?'))return;
    if(guard().busy)return;
    if(!registration?.waiting){location.reload();return;}
    pending=true;apply.disabled=true;
    const channel=new MessageChannel();
    const result=await new Promise(resolve=>{
      const timer=setTimeout(()=>resolve(false),5000);
      channel.port1.onmessage=event=>{clearTimeout(timer);resolve(event.data?.ok===true);};
      registration.waiting.postMessage({type:'APPLY_UPDATE'},[channel.port2]);
    });
    channel.port1.close();
    if(!result){pending=false;guard('release');apply.disabled=guard().busy;status.textContent='No se puede actualizar: otra ventana está ocupada o no responde. Termina el trabajo o cierra las otras ventanas y vuelve a intentarlo.';}
  });
  let lastCheck=Date.now();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastCheck>60000){lastCheck=Date.now();checkUpdate();}});
  check.addEventListener('click',checkUpdate);
}
