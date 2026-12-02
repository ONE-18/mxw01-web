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
  navigator.serviceWorker.register('./sw.js?v=intensity-restored-1', {updateViaCache:'none'}).catch(() => {
    help.textContent = 'No se pudo preparar el modo sin conexión. La web sigue disponible; recarga con conexión para reintentarlo.';
  });
}
