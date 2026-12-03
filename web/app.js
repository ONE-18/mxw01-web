import { watchPreviewRuler } from './preview-ruler.js';
import { WIDTH, ROW_BYTES } from './protocol.js';
import { layoutRichText, drawRichText } from './rich-layout.js';
import { createEditor } from './editor.js';
import { readDocument } from './documents.js';
import { Printer, MIN_PRINT_INTENSITY, MAX_PRINT_INTENSITY, DEFAULT_PRINT_INTENSITY } from './printer.js';
import { imageSize, monochrome, loadImage, luminanceHistogram } from './image.js';

const $ = id => document.getElementById(id);
const text = $('text'), canvas = $('preview');
watchPreviewRuler(canvas,$('preview-ruler'),$('preview-top-margin'));
$('intensity').min = MIN_PRINT_INTENSITY;
$('intensity').max = MAX_PRINT_INTENSITY;
$('intensity').value = DEFAULT_PRINT_INTENSITY;
function updateIntensity() {
  const value = Number($('intensity').value);
  const maximum = value === MAX_PRINT_INTENSITY;
  // Aproximación visual no calibrada: solo CSS, nunca píxeles ni bytes de impresión.
  const fraction = (value - MIN_PRINT_INTENSITY) / (MAX_PRINT_INTENSITY - MIN_PRINT_INTENSITY);
  canvas.style.opacity = String(0.25 + 0.75 * Math.max(0, Math.min(1, fraction)));
  $('intensity-value').textContent = `${value} / ${MAX_PRINT_INTENSITY}${maximum ? ' · Máxima' : ''}`;
  $('intensity').setAttribute('aria-valuetext',maximum ? `Máxima (${value})` : String(value));
}
$('intensity').addEventListener('input',updateIntensity);
updateIntensity();
const editor = createEditor(render);
let raster = null;
let uiBusy = false;
let renderError = false;
let selectedImage = null;
let imageLoading = false;
let fontLoading = false;
let fontFailure = false;
let activeFamily = 'sans-serif';
let fontGeneration = 0;
let fontCatalog=[];
const genericFonts=[...$('font').options].slice(0,3).map(({value,textContent})=>({family:value,label:textContent,category:'Dispositivo'}));
const fontFamilies = new Set(genericFonts.map(f=>f.family));
function filterFonts(){
 const current=$('font').value||'sans-serif';
 const search=$('font-search').value.trim().toLocaleLowerCase('es');
 const category=$('font-category').value;
 const matches=fontCatalog.filter(f=>(!category||f.category===category)&&`${f.label} ${f.category}`.toLocaleLowerCase('es').includes(search));
 const all=[...genericFonts,...fontCatalog];
 const visible=all.filter(f=>f.family===current||(!search&&!category?true:matches.includes(f)));
 $('font').replaceChildren(...visible.map(f=>new Option(f.label,f.family,false,f.family===current)));
 $('font-count').textContent=`${matches.length} de ${fontCatalog.length} familias Fontsource · 3 del dispositivo. La selección actual se conserva.`;
}
$('font-search').addEventListener('input',filterFonts);
$('font-category').addEventListener('change',filterFonts);
$('font').disabled=true;
const catalogReady=fetch('./font-catalog.json').then(r=>{if(!r.ok)throw new Error('Catálogo no disponible');return r.json();}).then(data=>{
 fontCatalog=data;
 for(const f of data)fontFamilies.add(f.family);
 for(const category of new Set(data.map(f=>f.category)))$('font-category').add(new Option(category,category));
 filterFonts();updateControls();
}).catch(()=>{$('font-count').textContent='Catálogo no disponible. Las 3 fuentes del dispositivo siguen disponibles.';updateControls();});
async function selectFont() {
  const generation = ++fontGeneration;
  const family = $('font').value;
  fontFailure = false;
  if (!fontFamilies.has(family)) return;
  if (!family.includes('MX ')) {
    fontLoading = false; activeFamily = family;
    $('font-status').textContent = 'Fuente del dispositivo.';
    render(); return;
  }
  fontLoading = true;
  $('font-status').textContent = 'Cargando tipografía local…';
  updateControls();
  let timer;
  try {
    await Promise.race([
      (async()=>{
        const selected=fontCatalog.find(f=>f.family===family);
        if(!navigator.onLine){
          for(const face of selected.faces)if(!await caches.match(new URL(face.url,location.href).href))throw new Error('Fuente no descargada');
        }
        // Let the demand-only worker own the first download, including a quick first selection.
        if(navigator.serviceWorker&&!navigator.serviceWorker.controller){
          await navigator.serviceWorker.ready;
          if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
        }
        for (const style of ['', 'bold ', 'italic ', 'bold italic ']) {
          const faces = await document.fonts.load(`${style}24px ${family}`, 'Árbol pingüino ñ');
          if (generation !== fontGeneration) return;
          if (!faces.length || !document.fonts.check(`${style}24px ${family}`, 'Árbol pingüino ñ')) throw new Error('Fuente no disponible');
        }
      })(),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Tiempo de carga agotado')),12000);})
    ]);
    if (generation !== fontGeneration) return;
    activeFamily = family;
    const selected=fontCatalog.find(f=>f.family===family);
    $('font-status').textContent = `${family.replaceAll('"','').replace('MX ','')} lista · Fontsource local, disponible sin conexión mientras el navegador conserve la caché. ${selected?.synthetic||'Negrita y cursiva diseñadas.'}`;
  } catch {
    if (generation !== fontGeneration) return;
    fontFailure = true;
    $('font-status').textContent = 'No se pudo cargar la tipografía. Si estás sin conexión, selecciona una fuente ya utilizada o del dispositivo. Elige otra fuente o vuelve a seleccionarla; no se imprimirá una sustitución.';
  } finally {
    clearTimeout(timer);
    if (generation === fontGeneration) { fontLoading = false; render(); }
  }
}
let updateLock = false;
let updateLease;
window.addEventListener('mxw01-update-guard',event=>{
  const request=event.detail;
  if(request.action==='release'){updateLock=false;clearTimeout(updateLease);updateControls();return;}
  request.busy=uiBusy||imageLoading||fontLoading||printer.busy||printer.connecting;
  request.dirty=draftChanged();
  if(request.action==='prepare'&&!request.busy){
    updateLock=true;updateControls();
    clearTimeout(updateLease);updateLease=setTimeout(()=>{updateLock=false;updateControls();},8000);
  }
});
const initialText=text.value,initialBlocks=JSON.stringify(editor.blocks);
function draftChanged() { return Boolean(selectedImage)||text.value!==initialText||JSON.stringify(editor.blocks)!==initialBlocks; }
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
  $('image-level-fields').hidden = !$('image-levels').checked;
  const busy=uiBusy||updateLock||fontLoading;
  $('font').disabled=uiBusy||updateLock||imageLoading;
  for(const id of ['font-search','font-category'])$(id).disabled=uiBusy||updateLock||imageLoading;
  $('apply-update').disabled=busy||imageLoading||printer.busy||printer.connecting;
  $('connect').disabled = !supported || busy;
  $('connect').textContent = printer.connected ? 'Desconectar' : 'Conectar impresora';
  const imageMode = $('content').value === 'image';
  $('print').textContent = imageMode ? 'Imprimir imagen' : 'Imprimir texto';
  $('print').disabled = busy || imageLoading || !printer.connected || !raster || (!imageMode && editor.empty) || renderError || (!imageMode && (editor.invalid || fontFailure));
  const distance = Number($('distance').value);
  const validDistance = Number.isInteger(distance) && distance >= 1 && distance <= 30;
  for (const id of ['feed','retract']) $(id).disabled = busy || !printer.connected || !validDistance;
  $('distance').disabled = busy;
  editor.setDisabled(busy || imageLoading);
  for (const id of ['text','size','align','content','image-file','document-file','threshold','image-mode','rotation','mirror','invert','intensity','image-levels','reset-levels']) $(id).disabled = busy || imageLoading;
  for (const id of ['black-point','white-point']) $(id).disabled = busy || imageLoading || !$('image-levels').checked;
}

function renderHistogram(rgba) {
  const bins = luminanceHistogram(rgba);
  const maximum = Math.max(...bins);
  $('histogram-bars').setAttribute('d',Array.from(bins,(count,tone)=>{
    const h = maximum ? count / maximum * 88 : 0;
    return count ? `M${12+tone} 96v-${h}h1v${h}Z` : '';
  }).join(''));
  const enabled = $('image-levels').checked;
  const black = enabled ? Number($('black-point').value) : 0;
  const white = enabled ? Number($('white-point').value) : 255;
  const threshold = Number($('threshold').value);
  const cutoff = black + threshold * (white-black) / 255;
  const dither = $('image-mode').value !== 'threshold';
  for (const [id,value] of [['histogram-black',black],['histogram-white',white],['histogram-threshold',cutoff]]) {
    $(id).setAttribute('x1',String(12+value));
    $(id).setAttribute('x2',String(12+value));
    $(id).setAttribute('visibility',id === 'histogram-threshold' || enabled ? 'visible' : 'hidden');
  }
  $('histogram-threshold').setAttribute('stroke-dasharray',dither ? '4 3' : 'none');
  const mode = dither
    ? `Naranja discontinuo: referencia de oscuridad ${threshold} (128 neutro); no es un corte blanco/negro.`
    : `Naranja continuo: umbral ${threshold}, equivalente a ${cutoff.toFixed(1)} en los tonos originales. ${threshold === 0 ? 'Con umbral 0 ningún tono pasa a negro.' : 'Los tonos inferiores pasan a negro; los demás, a blanco.'}`;
  $('histogram-summary').textContent = `${rgba.length/4} píxeles de imagen; altura máxima: ${maximum} píxeles por tono. ${mode} ${enabled ? `Negro punteado: punto negro ${black}. Azul a trazos: punto blanco ${white}.` : 'Niveles desactivados.'} Distribución antes de niveles, puntos y antes de invertir; sin relleno del papel. Solo informativo, sin interacción.`;
  $('image-histogram').hidden = false;
}

function render() {
  renderError = false;
  $('image-histogram').hidden = true;
  const imageMode = $('content').value === 'image';
  $('text-editor').hidden = imageMode;
  $('image-editor').hidden = !imageMode;
  if (imageMode) {
    raster = null;
    canvas.height = 90;
    const ctx = canvas.getContext('2d', {willReadFrequently:true});
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,WIDTH,90);
    $('dimensions').textContent = 'Selecciona una imagen para preparar la impresión.';
    if (selectedImage && !imageLoading) {
      const rotation = Number($('rotation').value);
      const swap = rotation === 90 || rotation === 270;
      const sourceWidth = swap ? selectedImage.naturalHeight : selectedImage.naturalWidth;
      const sourceHeight = swap ? selectedImage.naturalWidth : selectedImage.naturalHeight;
      let height;
      try { ({height} = imageSize(sourceWidth,sourceHeight)); }
      catch (error) { renderError = true; $('dimensions').textContent = error.message; updateControls(); return; }
      const drawHeight = Math.max(1,Math.round(sourceHeight * WIDTH / sourceWidth));
      canvas.height = height;
      ctx.fillStyle = '#fff'; ctx.fillRect(0,0,WIDTH,height);
      ctx.save();
      ctx.translate(WIDTH / 2,drawHeight / 2);
      ctx.scale($('mirror').value === 'horizontal' || $('mirror').value === 'both' ? -1 : 1,$('mirror').value === 'vertical' || $('mirror').value === 'both' ? -1 : 1);
      ctx.rotate(rotation * Math.PI / 180);
      const scale = WIDTH / sourceWidth;
      ctx.drawImage(selectedImage,-selectedImage.naturalWidth * scale / 2,-selectedImage.naturalHeight * scale / 2,selectedImage.naturalWidth * scale,selectedImage.naturalHeight * scale);
      ctx.restore();
      // Convertir solo las filas de imagen; el relleno mínimo de papel queda blanco.
      const image = ctx.getImageData(0,0,WIDTH,drawHeight);
      renderHistogram(image.data);
      const result = monochrome(image.data,WIDTH,drawHeight,Number($('threshold').value),$('image-mode').value,$('invert').checked,$('image-levels').checked ? {blackPoint:Number($('black-point').value),whitePoint:Number($('white-point').value)} : undefined);
      image.data.set(result.pixels); ctx.putImageData(image,0,0);
      raster = new Uint8Array(height * ROW_BYTES);
      raster.set(result.bytes);
      $('dimensions').textContent = `Imagen · ${WIDTH} × ${height} px · previsualización del envío`;
    }
    updateControls();
    return;
  }
  if(fontLoading || fontFailure){updateControls();return;}
  if(editor.invalid){raster=null;renderError=true;canvas.height=90;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,WIDTH,90);$('dimensions').textContent='Corrige el formato Markdown antes de imprimir.';$('count').textContent=`${editor.length} / 5000`;updateControls();return;}
  const size = Number($('size').value);
  let ctx = canvas.getContext('2d', {willReadFrequently:true});
  let layout;
  $('count').textContent = `${editor.length} / 5000`;
  try {
    layout = layoutRichText(editor.blocks, {size, family:activeFamily, width:WIDTH,
      measure(value,font) {ctx.font=font;return ctx.measureText(value);}});
  } catch(error) {
    raster = null; renderError = true; canvas.height=90;
    ctx.fillStyle='#fff';ctx.fillRect(0,0,WIDTH,90);
    $('dimensions').textContent=error.message;updateControls();return;
  }
  const {height,lines}=layout;
  canvas.height=height;
  ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#fff';ctx.fillRect(0,0,WIDTH,height);
  drawRichText(ctx,layout,$('align').value,WIDTH);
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
  if (uiBusy || updateLock || fontLoading) return;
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
  if (uiBusy || updateLock || fontLoading || imageLoading || !printer.connected || !raster || renderError || ($('content').value === 'text' && (editor.empty || editor.invalid || fontFailure))) return;
  const intensity = Number($('intensity').value);
  uiBusy = true; updateControls();
  $('progress').hidden = false; $('progress').value = 0;
  message('Comprobando la impresora…');
  try {
    const result = await printer.print(raster.slice(), canvas.height, value => {
      $('progress').value = value;
      message(value < 1 ? `Enviando… ${Math.round(value * 100)} %` : 'Datos enviados. Esperando confirmación de la impresora…');
    }, {intensity});
    message(result === 'confirmed'
      ? `Trabajo confirmado por la impresora; ${printer.postPrintRetractionMm === 0
        ? 'retroceso automático desactivado'
        : `retroceso automático de ${printer.postPrintRetractionMm} mm aproximadamente confirmado por protocolo`}. Comprueba el resultado en papel.`
      : 'Datos enviados, pero sin confirmación de finalización. Se ha desconectado por seguridad; revisa el papel antes de reconectar y repetir.', result !== 'confirmed');
  } catch (error) { message(`${error.message} No se reintentará automáticamente.`, true); }
  finally { uiBusy = false; $('progress').hidden = true; updateControls(); }
}

$('print').addEventListener('click', () => send());
async function move(direction) {
  if (uiBusy || updateLock || fontLoading || !printer.connected) return;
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
$('content').addEventListener('change',render);
$('threshold').addEventListener('input',render);
$('image-mode').addEventListener('change',render);
for (const id of ['rotation','mirror','invert']) $(id).addEventListener('change',render);
function updateLevels() {
  const black = Number($('black-point').value), white = Number($('white-point').value);
  $('black-point').max = white - 1;
  $('white-point').min = black + 1;
  $('black-point-value').textContent = String(black);
  $('white-point-value').textContent = String(white);
}
function resetLevels() {
  $('image-levels').checked = false;
  // Restore constraints first: previous endpoints may exclude neutral values.
  $('black-point').max = 254;
  $('white-point').min = 1;
  $('black-point').value = 0;
  $('white-point').value = 255;
  updateLevels();
}
$('image-levels').addEventListener('change',render);
for (const id of ['black-point','white-point']) $(id).addEventListener('input',()=>{updateLevels();render();});
$('reset-levels').addEventListener('click',()=>{resetLevels();render();});
async function selectImage(file) {
  resetLevels();
  selectedImage = null;
  $('rotation').value = '0';
  $('mirror').value = 'none';
  $('invert').checked = false;
  if (!file) { $('image-status').textContent = ''; render(); return; }
  imageLoading = true; render();
  $('image-status').textContent = 'Preparando imagen…';
  try {
    selectedImage = await loadImage(file);
    $('image-status').textContent = `${file.name} · procesada solo en este dispositivo`;
  } catch (error) { $('image-status').textContent = error.message; }
  finally { imageLoading = false; render(); }
}
$('image-file').addEventListener('change', () => selectImage($('image-file').files[0]));
async function selectDocument(file) {
  if (!file || uiBusy || updateLock || fontLoading || imageLoading || printer.busy || printer.connecting) return;
  uiBusy = true; updateControls();
  $('document-status').textContent = 'Leyendo archivo…';
  try {
    const document = await readDocument(file);
    if (draftChanged() && !confirm('Abrir este archivo sustituirá la nota actual y su formato. La imagen se conserva. ¿Continuar?')) {
      $('document-status').textContent = 'Apertura cancelada. Se conserva la nota actual.';
      return;
    }
    if (document.markdown) editor.setMarkdown(document.text);
    else editor.setPlain(document.text);
    render();
    $('document-status').textContent = `${file.name} · preparado solo en este dispositivo`;
  } catch (error) { $('document-status').textContent = error.message; }
  finally { uiBusy = false; updateControls(); }
}
$('document-file').addEventListener('change', () => {
  const file = $('document-file').files[0];
  $('document-file').value = '';
  void selectDocument(file);
});
$('font').addEventListener('change', () => void selectFont());
for (const id of ['size','align']) $(id).addEventListener('change', render);
window.addEventListener('beforeunload', event => {
  if (uiBusy) { event.preventDefault(); event.returnValue = ''; }
});
render();

const shared = $('shared-content');
if (shared) {
  const encoded = shared.textContent;
  shared.remove();
  // Sustituir la entrada POST evita reenvíos al recargar; nada queda en la URL.
  history.replaceState(null, '', './');
  try {
    const payload = JSON.parse(encoded);
    if (payload.error) message(payload.error, true);
    else if (payload.image) {
      $('content').value = 'image';
      const image = payload.image;
      const bytes = Uint8Array.from(atob(image.base64), char => char.charCodeAt(0));
      await selectImage(new File([bytes], image.name, {type:image.type}));
      if (selectedImage && raster && !renderError) message('Imagen compartida preparada. Conecta la impresora cuando quieras imprimir.');
      else message('No se pudo preparar la imagen compartida. Revisa el aviso de la imagen.', true);
    } else if (typeof payload.text === 'string') {
      $('content').value = 'text';
      editor.setPlain(payload.text);
      render();
      message('Texto compartido preparado. Conecta la impresora cuando quieras imprimir.');
    }
  } catch { message('No se pudo preparar el contenido compartido.', true); }
}
