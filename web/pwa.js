const button = document.getElementById('install-app');
const help = document.getElementById('install-help');
const installPanel = document.getElementById('install-panel');
function installStatus(message) {
  help.textContent = message;
  installPanel.hidden = button.hidden && !message;
}
let deferredPrompt = null;
let installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function showInstalled() {
  installed = true;
  deferredPrompt = null;
  button.hidden = true;
  installStatus('');
}

if (installed) showInstalled();

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  if (installed) return;
  deferredPrompt = event;
  button.hidden = false;
  installStatus('');
});

button.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  const prompt = deferredPrompt;
  deferredPrompt = null;
  button.hidden = true;
  installStatus('');
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome === 'accepted') showInstalled();
  } catch {
    installStatus('No se pudo abrir la instalación.');
  }
});

window.addEventListener('appinstalled', showInstalled);

if (window.isSecureContext && 'serviceWorker' in navigator) {
  const status=document.getElementById('update-status');
  const updatePanel=document.getElementById('update-panel');
  const apply=document.getElementById('apply-update');
  function updateStatus(message){status.textContent=message;updatePanel.hidden=apply.hidden&&!message;}
  let registration, pending=false;
  const offer=()=>{if(registration?.waiting&&navigator.serviceWorker.controller&&registration.waiting.scriptURL!==navigator.serviceWorker.controller.scriptURL){apply.hidden=false;updateStatus('Actualización disponible. No se aplicará sin tu permiso.');}};
  async function checkUpdate(){
    try{
      const response=await fetch('./version.json?check='+Date.now(),{cache:'no-store'});
      if(!response.ok)throw new Error();
      const info=await response.json();
      if(!/^[a-f0-9]{20}$/.test(info.id))throw new Error();
      registration=await navigator.serviceWorker.register(`./sw.js?v=${info.id}`,{updateViaCache:'none'});
      watch();
      updateStatus(info.id===BUILD_INFO.id?'La aplicación está actualizada.':'Preparando actualización; puedes seguir trabajando.');
      offer();
    }catch{updateStatus('No se pudo comprobar la actualización. Tu contenido sigue intacto.');}
  }
  function watch(){
    offer();registration.addEventListener('updatefound',()=>{
      const worker=registration.installing;
      worker?.addEventListener('statechange',offer);
    });
  }
  navigator.serviceWorker.getRegistration().then(existing=>existing||navigator.serviceWorker.register(BUILD_INFO.worker,{updateViaCache:'none'})).then(value=>{registration=value;watch();}).catch(()=>{
    installStatus('No se pudo preparar el modo sin conexión. La web sigue disponible; recarga con conexión para reintentarlo.');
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
    else{apply.hidden=false;updateStatus('Nueva versión preparada. Recarga solo cuando termines; el contenido no se guarda.');}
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
    if(!result){pending=false;guard('release');apply.disabled=guard().busy;updateStatus('No se puede actualizar: otra ventana está ocupada o no responde. Termina el trabajo o cierra las otras ventanas y vuelve a intentarlo.');}
  });
  let lastCheck=Date.now();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastCheck>60000){lastCheck=Date.now();checkUpdate();}});
}
