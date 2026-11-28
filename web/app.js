import { WIDTH, ROW_BYTES } from './protocol.js';
import { wrapText } from './layout.js';
import { Printer } from './printer.js?v=paper-controls-1';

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
    : 'Al conectar, el papel avanzará y retrocederá unos 3 mm como prueba. Deja papel colocado y mantén libre la salida.';

function message(content, error = false) {
  $('message').textContent = content;
  $('message').classList.toggle('error', error);
}

function updateControls() {
  $('connect').disabled = !supported || uiBusy;
  $('connect').textContent = printer.connected ? 'Desconectar' : 'Conectar impresora';
  $('print').disabled = uiBusy || !printer.connected || !text.value.trim() || renderError;
  const distance = Number($('distance').value);
  const validDistance = Number.isInteger(distance) && distance >= 1 && distance <= 30;
  for (const id of ['feed','retract']) $(id).disabled = uiBusy || !printer.connected || !validDistance;
  $('distance').disabled = uiBusy;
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
  let testing = false;
  try {
    await printer.connect();
    testing = true;
    message('Prueba inicial: avanzando y retrocediendo el papel unos 3 mm…');
    await printer.testPaper();
    message('Prueba de papel completada: avance y retroceso confirmados por protocolo. Comprueba el movimiento; ya puedes imprimir.');
  } catch (error) {
    message(testing ? `Falló la prueba inicial: ${error.message} No se reintentará automáticamente; revisa el papel antes de reconectar.` : error.name === 'NotFoundError' ? 'Selección cancelada o impresora no encontrada. Puedes intentarlo de nuevo.' : `No se pudo conectar: ${error.message}`, true);
  } finally { uiBusy = false; updateControls(); }
});

async function send() {
  if (uiBusy || !printer.connected || !raster || !text.value.trim()) return;
  uiBusy = true; updateControls();
  $('progress').hidden = false; $('progress').value = 0;
  message('Comprobando la impresora…');
  try {
    const result = await printer.print(raster.slice(), canvas.height, value => {
      $('progress').value = value;
      message(value < 1 ? `Enviando… ${Math.round(value * 100)} %` : 'Datos enviados. Esperando confirmación de la impresora…');
    });
    message(result === 'confirmed'
      ? 'Trabajo confirmado por la impresora. Comprueba el resultado en papel.'
      : 'Datos enviados, pero sin confirmación de finalización. Se ha desconectado por seguridad; revisa el papel antes de reconectar y repetir.', result !== 'confirmed');
  } catch (error) { message(`${error.message} No se reintentará automáticamente.`, true); }
  finally { uiBusy = false; $('progress').hidden = true; updateControls(); }
}

$('print').addEventListener('click', () => send());
async function move(direction) {
  if (uiBusy || !printer.connected) return;
  const distance = Number($('distance').value);
  if (!Number.isInteger(distance) || distance < 1 || distance > 30) {
    message('Escoge una distancia entera entre 1 y 30 mm.',true);
    return;
  }
  uiBusy = true; updateControls();
  message(direction === 'forward' ? 'Avanzando papel…' : 'Retrocediendo papel…');
  try {
    await printer.movePaper(direction,distance);
    message(`${direction === 'forward' ? 'Avance' : 'Retroceso'} de ${distance} mm aproximadamente confirmado por protocolo. Comprueba el papel.`);
  } catch (error) { message(`${error.message} No se reintentará automáticamente.`,true); }
  finally { uiBusy = false; updateControls(); }
}
$('feed').addEventListener('click', () => move('forward'));
$('retract').addEventListener('click', () => move('backward'));
$('distance').addEventListener('input',updateControls);
for (const id of ['text','size','align']) $(id).addEventListener(id === 'text' ? 'input' : 'change', render);
window.addEventListener('beforeunload', event => {
  if (uiBusy) { event.preventDefault(); event.returnValue = ''; }
});
render();
