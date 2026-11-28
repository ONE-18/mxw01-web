import { WIDTH, ROW_BYTES } from './protocol.js';
import { wrapText } from './layout.js';
import { Printer } from './printer.js?v=short-notifications-1';

const $ = id => document.getElementById(id);
const text = $('text'), canvas = $('preview');
let raster = null;
let uiBusy = false;
let renderError = false;
const supported = window.isSecureContext && Boolean(navigator.bluetooth);
const printer = new Printer({onState(state) {
  $('device-state').textContent = state === 'connected' ? (printer.device.name || 'MXW01 conectada') : state === 'connecting' ? 'Conectando…' : 'Desconectada';
  $('dot').classList.toggle('online', state === 'connected');
  updateControls();
}});

$('compatibility').textContent = !window.isSecureContext
  ? 'Vista de desarrollo por HTTP: puedes preparar texto. La conexión Bluetooth necesita HTTPS; se habilitará en una fase posterior.'
  : !navigator.bluetooth
    ? 'Este navegador no admite Web Bluetooth. Puedes preparar texto; para imprimir utiliza Chrome en Android.'
    : 'Selecciona tu MXW01 en el selector Bluetooth. Mantén esta página abierta durante la impresión.';

function message(content, error = false) {
  $('message').textContent = content;
  $('message').classList.toggle('error', error);
}

function updateControls() {
  $('connect').disabled = !supported || uiBusy;
  $('connect').textContent = printer.connected ? 'Desconectar' : 'Conectar impresora';
  $('print').disabled = uiBusy || !printer.connected || !text.value.trim() || renderError;
  $('feed').disabled = uiBusy || !printer.connected;
  for (const id of ['text','size','align']) $(id).disabled = uiBusy;
}

function render() {
  renderError = false;
  const size = Number($('size').value);
  const font = `${size}px sans-serif`;
  let ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.font = font;
  const lines = wrapText(text.value, value => ctx.measureText(value).width, WIDTH - 24);
  const step = Math.ceil(size * 1.4);
  const height = Math.max(90, lines.length * step + 24);
  $('count').textContent = `${text.value.length} / 5000`;
  if (height > 4096) {
    raster = null;
    renderError = true;
    canvas.height = 90;
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,WIDTH,90);
    $('dimensions').textContent = 'El texto supera el máximo de 4096 filas. Acórtalo o reduce la letra.';
    updateControls();
    return;
  }
  canvas.height = height;
  ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.fillStyle = '#fff'; ctx.fillRect(0,0,WIDTH,height);
  ctx.fillStyle = '#000'; ctx.font = font; ctx.textBaseline = 'top'; ctx.textAlign = $('align').value;
  const x = $('align').value === 'center' ? WIDTH / 2 : $('align').value === 'right' ? WIDTH - 12 : 12;
  lines.forEach((line,index) => ctx.fillText(line, x, 12 + index * step));
  const image = ctx.getImageData(0,0,WIDTH,height);
  raster = new Uint8Array(height * ROW_BYTES);
  for (let pixel = 0; pixel < WIDTH * height; pixel++) {
    const i = pixel * 4;
    const black = image.data[i] < 160;
    if (black) raster[pixel >> 3] |= 1 << (pixel & 7);
    image.data[i] = image.data[i+1] = image.data[i+2] = black ? 0 : 255;
    image.data[i+3] = 255;
  }
  ctx.putImageData(image,0,0);
  $('dimensions').textContent = `${lines.length} líneas · ${WIDTH} × ${height} px · previsualización del envío`;
  updateControls();
}

$('connect').addEventListener('click', async () => {
  if (uiBusy) return;
  if (printer.connected) { printer.disconnect(); message('Impresora desconectada.'); return; }
  uiBusy = true; updateControls();
  try {
    await printer.connect();
    message('Impresora conectada. Ya puedes imprimir tu nota.');
  } catch (error) {
    message(error.name === 'NotFoundError' ? 'Selección cancelada o impresora no encontrada. Puedes intentarlo de nuevo.' : `No se pudo conectar: ${error.message}`, true);
  } finally { uiBusy = false; updateControls(); }
});

async function send(feed = false) {
  if (uiBusy || !printer.connected || (!feed && (!raster || !text.value.trim()))) return;
  uiBusy = true; updateControls();
  $('progress').hidden = false; $('progress').value = 0;
  message(feed ? 'Preparando avance de papel…' : 'Comprobando la impresora…');
  try {
    const result = await printer.print(feed ? new Uint8Array(ROW_BYTES * 40) : raster.slice(), feed ? 40 : canvas.height, value => {
      $('progress').value = value;
      message(value < 1 ? `Enviando… ${Math.round(value * 100)} %` : 'Datos enviados. Esperando confirmación de la impresora…');
    });
    message(result === 'confirmed'
      ? `${feed ? 'Avance' : 'Trabajo'} confirmado por la impresora. Comprueba el resultado en papel.`
      : 'Datos enviados, pero sin confirmación de finalización. Se ha desconectado por seguridad; revisa el papel antes de reconectar y repetir.', result !== 'confirmed');
  } catch (error) { message(`${error.message} No se reintentará automáticamente.`, true); }
  finally { uiBusy = false; $('progress').hidden = true; updateControls(); }
}

$('print').addEventListener('click', () => send());
$('feed').addEventListener('click', () => send(true));
for (const id of ['text','size','align']) $(id).addEventListener(id === 'text' ? 'input' : 'change', render);
window.addEventListener('beforeunload', event => {
  if (uiBusy) { event.preventDefault(); event.returnValue = ''; }
});
render();
