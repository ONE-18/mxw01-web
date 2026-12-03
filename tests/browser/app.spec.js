import { test, expect } from '@playwright/test';
import {mode} from './native-editor.js';

for (const distance of [7,0]) {
  test(`configured post-print distance ${distance} agrees with UI and transport`, async ({page}) => {
    // Change only the exported source setting before app load, including the bundled app's external import.
    await page.route('**/printer.js?*',async route => {
      const response = await route.fetch();
      const source = await response.text();
      expect(source).toContain('export const POST_PRINT_RETRACTION_MM = 5;');
      await route.fulfill({response,body:source.replace('export const POST_PRINT_RETRACTION_MM = 5;',`export const POST_PRINT_RETRACTION_MM = ${distance};`)});
    });
    await page.addInitScript(() => {
      const device = new EventTarget(), notify = new EventTarget();
      const reply = (id,payload) => {
        const b = Uint8Array.from([34,33,id,0,payload.length,0,...payload,0,255]);
        notify.value = new DataView(b.buffer);
        notify.dispatchEvent(new Event('characteristicvaluechanged'));
      };
      notify.startNotifications = async () => notify;
      window.motorCommands = [];
      const control = {async writeValueWithoutResponse(b) {
        if (b[2] === 0xa1) reply(0xa1,[0,0,0,0,0,0,0,0]);
        if ([0xa3,0xa4].includes(b[2])) { window.motorCommands.push([b[2],b[6],b[7]]); reply(b[2],[window.rejectRetraction ? 1 : 0]); }
        if (b[2] === 0xa9) reply(0xa9,[0]);
        if (b[2] === 0xad) reply(0xaa,[0]);
      }};
      const data = {async writeValueWithoutResponse() {}};
      device.gatt = {connected:false,async connect() {this.connected=true;return this;},async getPrimaryService() {return {async getCharacteristic(uuid) {return uuid.includes('ae01') ? control : uuid.includes('ae02') ? notify : data;}};},disconnect() {this.connected=false;device.dispatchEvent(new Event('gattserverdisconnected'));}};
      Object.defineProperty(navigator,'bluetooth',{value:{async requestDevice() {return device;}}});
    });
    await page.goto('/');
    await page.getByRole('button',{name:'Conectar impresora'}).click();
    await expect(page.locator('#message')).toContainText('Prueba de papel completada');
    await page.getByLabel('Tu texto').fill('Distancia configurable');
    await page.getByRole('button',{name:'Imprimir texto',exact:true}).click();
    await expect(page.locator('#message')).toContainText('Trabajo confirmado por la impresora');
    if (distance) await expect(page.locator('#message')).toContainText(`retroceso automático de ${distance} mm`);
    else await expect(page.locator('#message')).toContainText('retroceso automático desactivado');
    expect(await page.evaluate(() => window.motorCommands.slice(2))).toEqual(distance ? [[0xa4,distance,0]] : []);
    await expect(page.locator('#message')).not.toHaveClass('error');
    if (distance) {
      await page.evaluate(() => { window.rejectRetraction = true; });
      await page.getByRole('button',{name:'Imprimir texto',exact:true}).click();
      await expect(page.locator('#message')).toContainText(`retroceso automático de ${distance} mm`);
      await expect(page.locator('#message')).toContainText('No repitas la impresión');
      await expect(page.locator('#device-state')).toHaveText('Desconectada');
    }
  });
}

test('intensity changes rendered simulation but not bitmap and resets to maximum without persistence', async ({page}, testInfo) => {
  await page.goto('/');
  const intensity=page.getByRole('slider',{name:'Intensidad de impresión',exact:true});
  await expect(intensity).toBeVisible();
  await expect(intensity).toHaveAttribute('min','16');
  await expect(intensity).toHaveAttribute('max','93');
  await expect(intensity).toHaveAttribute('step','1');
  await expect(intensity).toHaveValue('93');
  await expect(intensity).toHaveAttribute('aria-valuetext','Máxima (93)');
  await expect(page.locator('#intensity-value')).toHaveText('93 / 93 · Máxima');
  const canvas=page.locator('#preview');
  await expect(canvas).toHaveCSS('opacity','1');
  await expect(page.locator('.paper')).toHaveCSS('background-color','rgb(255, 255, 255)');
  const preview=await canvas.evaluate(c=>c.toDataURL());
  await intensity.fill('16');
  await expect(page.locator('#intensity-value')).toHaveText('16 / 93');
  await expect(canvas).toHaveCSS('opacity','0.25');
  expect(await canvas.evaluate(c=>c.toDataURL())).toBe(preview);
  const low=await canvas.screenshot({path:testInfo.outputPath('intensity-16.png')});
  let previous=0.25;
  for (const value of [17,42,70,92,93]) {
    await intensity.fill(String(value));
    const alpha=await canvas.evaluate(c=>Number(getComputedStyle(c).opacity));
    expect(alpha).toBeGreaterThan(previous);
    expect(alpha).toBeLessThanOrEqual(1);
    expect(await canvas.evaluate(c=>c.toDataURL())).toBe(preview);
    previous=alpha;
  }
  await expect(canvas).toHaveCSS('opacity','1');
  const high=await canvas.screenshot({path:testInfo.outputPath('intensity-93.png')});
  expect(low.equals(high)).toBe(false);
  // Read the rendered PNGs, not the canonical bitmap: black becomes gray on white.
  const darkest=bytes=>page.evaluate(async bytes=>{
    const image=await createImageBitmap(new Blob([Uint8Array.from(bytes)],{type:'image/png'}));
    const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
    const ctx=c.getContext('2d');ctx.drawImage(image,0,0);image.close();
    const pixels=ctx.getImageData(0,0,c.width,c.height).data;
    let minimum=255;
    for(let i=0;i<pixels.length;i+=4) minimum=Math.min(minimum,pixels[i]);
    return minimum;
  },Array.from(bytes));
  expect(await darkest(high)).toBe(0);
  expect(await darkest(low)).toBeGreaterThan(180);
  const disclaimer='Simulación orientativa de intensidad; el resultado depende del papel y de la impresora.';
  await expect(page.locator('#preview-simulation')).toHaveText(disclaimer);
  await expect(canvas).toHaveAttribute('aria-describedby','preview-simulation');
  await expect(canvas).toHaveAttribute('aria-label',/texto e imagen/);
  await expect(page.locator('#intensity-hint')).toContainText('no está calibrada');
  await intensity.fill('16');
  await page.getByLabel('Contenido a imprimir').selectOption('image');
  await expect(intensity).toBeVisible();
  await expect(intensity).toHaveValue('16');
  await page.getByLabel('Contenido a imprimir').selectOption('text');
  await expect(intensity).toHaveValue('16');
  expect(await page.evaluate(()=>localStorage.length)).toBe(0);
  await page.reload();
  await expect(intensity).toHaveValue('93');
  await expect(canvas).toHaveCSS('opacity','1');
});

test('intensity locks during image decoding and preserves its selection', async ({page}) => {
  await page.addInitScript(() => {
    const decode=HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode=async function() {
      await new Promise(resolve=>{window.releaseImageDecode=resolve;});
      return decode.call(this);
    };
  });
  await page.goto('/');
  const intensity=page.getByRole('slider',{name:'Intensidad de impresión',exact:true});
  await intensity.fill('42');
  await page.getByLabel('Contenido a imprimir').selectOption('image');
  const bytes=await page.evaluate(()=>{
    const c=document.createElement('canvas'); c.width=384;c.height=90;
    return Array.from(Uint8Array.from(atob(c.toDataURL().split(',')[1]),x=>x.charCodeAt(0)));
  });
  await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'load.png',mimeType:'image/png',buffer:Buffer.from(bytes)});
  await expect(intensity).toBeDisabled();
  for (const id of ['image-levels','white-point','black-point','reset-levels']) await expect(page.locator('#'+id)).toBeDisabled();
  await expect(page.locator('#image-status')).toHaveText('Preparando imagen…');
  await expect.poll(()=>page.evaluate(()=>typeof window.releaseImageDecode)).toBe('function');
  await page.evaluate(()=>window.releaseImageDecode());
  await expect(intensity).toBeEnabled();
  await expect(intensity).toHaveValue('42');
});

test('editor renders monochrome text and adapts to mobile and desktop', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', {name: 'Texto en papel.'})).toBeVisible();
  await page.getByLabel('Tu texto').fill('¡Hola, Juan!\nÁrbol, pingüino y ñ.\n\n' + 'palabralarga'.repeat(12));
  await page.getByLabel('Tamaño de letra').selectOption('32');
  await page.getByLabel('Alineación').selectOption('center');
  await expect(page.locator('#preview')).toHaveAttribute('width', '384');
  const bitmap = await page.locator('#preview').evaluate(canvas => {
    const pixels = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    let black = 0, invalid = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] === 0) black++;
      if (![0,255].includes(pixels[i]) || pixels[i] !== pixels[i+1] || pixels[i] !== pixels[i+2]) invalid++;
    }
    return {black, invalid, height: canvas.height};
  });
  expect(bitmap.black).toBeGreaterThan(0);
  expect(bitmap.invalid).toBe(0);
  expect(bitmap.height).toBeGreaterThan(90);
  for (const width of [360, 1280]) {
    await page.setViewportSize({width, height: 850});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByLabel('Tu texto')).toBeVisible();
  }
  await page.getByLabel('Tu texto').fill('');
  await expect(page.getByRole('button', {name: 'Imprimir texto', exact: true})).toBeDisabled();
  expect(errors).toEqual([]);
});

test('plain LAN HTTP explains secure context without disabling editor', async ({ page }) => {
  // An insecure origin routed to the isolated server tests the same policy without LAN binding.
  await page.route('http://mxw01-insecure.test/**',async route=>{const url=new URL(route.request().url());const response=await page.request.fetch(`${process.env.TEST_BASE_URL||'http://127.0.0.1:18085'}${url.pathname}${url.search}`);await route.fulfill({response});});
  await page.goto('http://mxw01-insecure.test/');
  await expect(page.locator('#compatibility')).toContainText('HTTPS');
  await expect(page.getByRole('button', {name: 'Conectar impresora'})).toBeDisabled();
  await page.getByLabel('Tu texto').fill('Sigo pudiendo preparar texto.');
  await expect(page.locator('#preview')).toBeVisible();
});

test('secure browser can connect, lock duplicate submissions and report acknowledged print', async ({ page }) => {
  await page.addInitScript(() => {
    const device = new EventTarget();
    device.name = 'MXW01 de prueba';
    let notify;
    const reply = (id, payload) => {
      const b = Uint8Array.from([34,33,id,0,payload.length,0,...payload,0,255]);
      notify.value = new DataView(b.buffer);
      notify.dispatchEvent(new Event('characteristicvaluechanged'));
    };
    notify = new EventTarget();
    notify.startNotifications = async () => notify;
    window.motorCommands = [];
    window.intensityCommands = [];
    const control = {async writeValueWithoutResponse(b) {
      if (b[2] === 0xa2) window.intensityCommands.push(Array.from(b));
      if (b[2] === 0xa1) reply(0xa1,[0,0,0,0,0,0,0,0]);
      if ([0xa3,0xa4].includes(b[2])) {
        window.motorCommands.push([b[2],b[6],b[7]]);
        if (window.rejectRetraction && b[2] === 0xa4) { reply(b[2],[1]); return; }
        setTimeout(() => reply(b[2],[0]),100);
      }
      if (b[2] === 0xa9) reply(0xa9,[0]);
      if (b[2] === 0xad) setTimeout(() => reply(0xaa,[0]),100);
    }};
    window.printBytes=[];
    const data = {async writeValueWithoutResponse(b) {window.printBytes.push(...b);}};
    device.gatt = {connected:false, async connect() {this.connected=true;return this;}, async getPrimaryService() {return {async getCharacteristic(uuid) {return uuid.includes('ae01') ? control : uuid.includes('ae02') ? notify : data;}};}, disconnect() {this.connected=false;device.dispatchEvent(new Event('gattserverdisconnected'));}};
    Object.defineProperty(navigator, 'bluetooth', {value:{async requestDevice() {return device;}}});
  });
  await page.goto('/');
  const intensity=page.getByRole('slider',{name:'Intensidad de impresión',exact:true});
  await page.getByRole('button', {name:'Conectar impresora'}).click();
  await expect(intensity).toBeDisabled();
  await expect(page.locator('#device-state')).toContainText('MXW01 de prueba');
  await expect(page.locator('#message')).toContainText('Prueba inicial');
  await expect(page.getByRole('button', {name:'Imprimir texto', exact:true})).toBeDisabled();
  await expect(page.locator('#message')).toContainText('Prueba de papel completada');
  expect(await page.evaluate(() => window.motorCommands)).toEqual([[0xa3,3,0],[0xa4,3,0]]);
  await page.getByLabel('Distancia de papel (mm)').fill('12');
  await page.getByRole('button', {name:'Avanzar papel',exact:true}).click();
  await expect(page.getByRole('button', {name:'Retroceder papel',exact:true})).toBeDisabled();
  await expect(page.locator('#message')).toContainText('Avance de 12 mm');
  await expect(page.getByRole('button', {name:'Retroceder papel',exact:true})).toBeEnabled();
  await page.getByLabel('Distancia de papel (mm)').fill('5');
  await page.getByRole('button', {name:'Retroceder papel',exact:true}).click();
  await expect(page.locator('#message')).toContainText('Retroceso de 5 mm');
  await expect(page.getByRole('button', {name:'Avanzar papel',exact:true})).toBeEnabled();
  expect(await page.evaluate(() => window.motorCommands)).toEqual([[0xa3,3,0],[0xa4,3,0],[0xa3,12,0],[0xa4,5,0]]);
  await page.getByLabel('Distancia de papel (mm)').fill('31');
  await expect(page.getByRole('button', {name:'Avanzar papel',exact:true})).toBeDisabled();
  await expect(page.getByRole('button', {name:'Retroceder papel',exact:true})).toBeDisabled();
  await page.getByLabel('Distancia de papel (mm)').fill('5');
  await mode(page,'Markdown');
  await page.getByLabel('Texto Markdown').fill('# Título\n**Negrita** y *cursiva*\n- Café');
  const expectedRaster=await page.locator('#preview').evaluate(c=>{
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const bytes=new Uint8Array(c.height*48);
    for(let i=0;i<c.width*c.height;i++)if(pixels[i*4]===0)bytes[i>>3]|=1<<(i&7);
    return Array.from(bytes);
  });
  expect(await page.evaluate(()=>window.intensityCommands)).toEqual([]);
  await intensity.fill('16');
  await page.getByRole('button', {name:'Imprimir texto', exact:true}).click();
  await expect(intensity).toBeDisabled();
  await expect(page.locator('#note-editor')).toHaveAttribute('inert','');
  await expect(page.getByLabel('Tipografía de la nota')).toBeDisabled();
  await expect(page.getByRole('button', {name:'Imprimir texto', exact:true})).toBeDisabled();
  await expect(page.locator('#message')).toContainText('confirmado por la impresora');
  await expect(page.locator('#message')).toContainText('retroceso automático de 5 mm');
  expect(await page.evaluate(() => window.motorCommands.slice(4))).toEqual([[0xa4,5,0]]);
  expect(await page.evaluate(()=>window.printBytes)).toEqual(expectedRaster);
  expect(await page.evaluate(()=>window.intensityCommands)).toEqual(Array.from({length:2},()=>[34,33,162,0,1,0,16,112,255]));
  const imageBytes = await page.evaluate(() => {
    const c=document.createElement('canvas'); c.width=384; c.height=24;
    const ctx=c.getContext('2d'); ctx.fillStyle='#e6e6e6'; ctx.fillRect(0,0,384,24); ctx.fillStyle='#969696'; ctx.fillRect(0,0,100,24);
    return Array.from(Uint8Array.from(atob(c.toDataURL('image/png').split(',')[1]),x=>x.charCodeAt(0)));
  });
  // Un borrador Markdown inválido no debe bloquear una imagen independiente.
  await page.getByLabel('Texto Markdown').fill('- uno\n  - dos');
  await expect(page.locator('#editor-status')).toContainText('anidadas');
  await page.getByLabel('Contenido a imprimir').selectOption('image');
  await page.getByLabel('Imagen PNG o JPEG').setInputFiles({name:'print.png',mimeType:'image/png',buffer:Buffer.from(imageBytes)});
  await expect(page.getByRole('button',{name:'Imprimir imagen',exact:true})).toBeEnabled();
  await page.getByRole('checkbox',{name:'Ajustar niveles de imagen',exact:true}).check();
  await page.getByLabel('Limpiar fondo').fill('220');
  await page.getByLabel('Oscurecer figura').fill('120');
  await page.getByLabel('Rotación de imagen').selectOption('180');
  await page.getByLabel('Reflejo de imagen').selectOption('horizontal');
  const previewBytes=()=>page.locator('#preview').evaluate(c=>{
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const bytes=new Uint8Array(c.height*48);
    for(let i=0;i<c.width*c.height;i++)if(pixels[i*4]===0)bytes[i>>3]|=1<<(i&7);
    return Array.from(bytes);
  });
  for(const mode of ['threshold','ordered','floyd']) {
    await page.getByLabel('Representación de tonos').selectOption(mode);
    const normal=await previewBytes();
    await page.getByRole('checkbox',{name:'Invertir colores',exact:true}).check();
    const inverted=await previewBytes();
    const bitmap=await page.locator('#preview').evaluate(c=>c.toDataURL());
    const selectedIntensity=mode === 'ordered' ? '93' : '16';
    await intensity.fill(selectedIntensity);
    await expect(page.locator('#preview')).toHaveCSS('opacity',selectedIntensity === '93' ? '1' : '0.25');
    expect(await page.locator('#preview').evaluate(c=>c.toDataURL())).toBe(bitmap);
    expect(await previewBytes()).toEqual(inverted);
    expect(inverted).toEqual(normal.map((v,i)=>i<24*48 ? v^255 : 0));
    await page.evaluate(()=>{window.printBytes=[];});
    await page.getByRole('button',{name:'Imprimir imagen',exact:true}).click();
    await expect(intensity).toBeDisabled();
    for (const id of ['image-levels','white-point','black-point','reset-levels']) await expect(page.locator('#'+id)).toBeDisabled();
    await expect(page.getByLabel('Contenido a imprimir')).toBeDisabled();
    await expect(page.getByRole('checkbox',{name:'Invertir colores',exact:true})).toBeDisabled();
    await expect(page.locator('#message')).toContainText('confirmado por la impresora');
    await expect(page.locator('#message')).toContainText('retroceso automático de 5 mm');
    expect(await page.evaluate(() => window.motorCommands.slice(4))).toEqual(Array.from({length:['threshold','ordered','floyd'].indexOf(mode)+2}, () => [0xa4,5,0]));
    expect(await page.evaluate(()=>window.printBytes)).toEqual(inverted);
    expect(await page.evaluate(()=>window.intensityCommands.slice(-2))).toEqual(Array.from({length:2},()=>[34,33,162,0,1,0,Number(selectedIntensity),selectedIntensity === '93' ? 148 : 112,255]));
    expect(await page.evaluate(()=>window.intensityCommands.length)).toBe((['threshold','ordered','floyd'].indexOf(mode)+2)*2);
    await expect(intensity).toBeEnabled();
    await expect(page.getByRole('checkbox',{name:'Invertir colores',exact:true})).toBeEnabled();
    await page.getByRole('checkbox',{name:'Invertir colores',exact:true}).uncheck();
  }
  await page.evaluate(() => { window.rejectRetraction = true; window.printBytes = []; });
  await page.getByRole('button', {name:'Imprimir imagen', exact:true}).click();
  await expect(page.locator('#message')).toContainText('La impresión terminó, pero');
  await expect(page.locator('#message')).toContainText('retroceso automático de 5 mm');
  await expect(page.locator('#message')).toContainText('No repitas la impresión');
  await expect(page.locator('#message')).not.toContainText('sin confirmación de finalización');
  await expect(page.locator('#message')).toHaveClass('error');
  expect(await page.evaluate(() => window.motorCommands.slice(4))).toEqual(Array.from({length:5}, () => [0xa4,5,0]));
  expect(await page.evaluate(() => window.printBytes.length)).toBeGreaterThan(0);
  await expect(page.getByRole('button', {name:'Imprimir imagen', exact:true})).toBeDisabled();
  await expect(page.locator('#device-state')).toHaveText('Desconectada');
});
