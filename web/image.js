export function imageSize(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) throw new Error('Imagen con dimensiones no válidas.');
  const scaled = Math.max(1,Math.round(height * 384 / width));
  if (scaled > 4096) throw new Error('Imagen demasiado larga: el máximo son 4096 filas al ajustar a 384 px.');
  return {width:384,height:Math.max(90,scaled)};
}

export function monochrome(rgba, width, height, threshold = 160, mode = 'threshold', invert = false) {
  if (typeof invert !== 'boolean') throw new Error('La inversión debe ser un booleano.');
  if (!['threshold','ordered','floyd'].includes(mode)) throw new Error('Modo de imagen no válido.');
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 255) throw new Error('El umbral debe estar entre 0 y 255.');
  if (!Number.isInteger(width) || width < 8 || width % 8 || !Number.isInteger(height) || height < 1 || rgba.length !== width * height * 4) throw new Error('Dimensiones de raster no válidas.');
  const pixels = new Uint8ClampedArray(rgba.length);
  const bytes = new Uint8Array(width * height / 8);
  const tones = new Float32Array(width * height);
  const bayer = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  for (let pixel = 0; pixel < tones.length; pixel++) {
    const i = pixel * 4, alpha = rgba[i+3] / 255;
    const luminance = (rgba[i] * .2126 + rgba[i+1] * .7152 + rgba[i+2] * .0722) * alpha + 255 * (1-alpha);
    tones[pixel] = mode === 'threshold' ? luminance : Math.max(0,Math.min(255,luminance + 128 - threshold));
  }
  for (let pixel = 0; pixel < width * height; pixel++) {
    const i = pixel * 4, x = pixel % width, y = Math.floor(pixel / width);
    const cutoff = mode === 'ordered' ? (bayer[(y % 4) * 4 + x % 4] + .5) * 255 / 16 : mode === 'floyd' ? 128 : threshold;
    const black = tones[pixel] < cutoff;
    if (mode === 'floyd') {
      const error = tones[pixel] - (black ? 0 : 255);
      if (x+1 < width) tones[pixel+1] += error * 7/16;
      if (y+1 < height) {
        if (x > 0) tones[pixel+width-1] += error * 3/16;
        tones[pixel+width] += error * 5/16;
        if (x+1 < width) tones[pixel+width+1] += error /16;
      }
    }
    // Invertir la salida, no el error difundido: negativo exacto en los tres modos.
    const outputBlack = invert ? !black : black;
    if (outputBlack) bytes[pixel >> 3] |= 1 << (pixel & 7);
    pixels[i] = pixels[i+1] = pixels[i+2] = outputBlack ? 0 : 255;
    pixels[i+3] = 255;
  }
  return {bytes,pixels};
}

export async function loadImage(file) {
  if (!['image/png','image/jpeg'].includes(file.type)) throw new Error('Selecciona una imagen PNG o JPEG.');
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error('La imagen debe ocupar como máximo 10 MB.');
  const url = await new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
  const image = new Image();
  image.src = url;
  try { await image.decode(); } catch { throw new Error('El archivo no contiene una imagen válida.'); }
  if (image.naturalWidth * image.naturalHeight > 24000000) throw new Error('La imagen supera los 24 megapíxeles.');
  imageSize(image.naturalWidth,image.naturalHeight);
  return image;
}
