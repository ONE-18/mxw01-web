export function imageSize(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) throw new Error('Imagen con dimensiones no válidas.');
  const scaled = Math.max(1,Math.round(height * 384 / width));
  if (scaled > 4096) throw new Error('Imagen demasiado larga: el máximo son 4096 filas al ajustar a 384 px.');
  return {width:384,height:Math.max(90,scaled)};
}

export function monochrome(rgba, width, height, threshold = 160) {
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 255) throw new Error('El umbral debe estar entre 0 y 255.');
  if (!Number.isInteger(width) || width < 8 || width % 8 || !Number.isInteger(height) || height < 1 || rgba.length !== width * height * 4) throw new Error('Dimensiones de raster no válidas.');
  const pixels = new Uint8ClampedArray(rgba.length);
  const bytes = new Uint8Array(width * height / 8);
  for (let pixel = 0; pixel < width * height; pixel++) {
    const i = pixel * 4, alpha = rgba[i+3] / 255;
    const luminance = (rgba[i] * .2126 + rgba[i+1] * .7152 + rgba[i+2] * .0722) * alpha + 255 * (1-alpha);
    const black = luminance < threshold;
    if (black) bytes[pixel >> 3] |= 1 << (pixel & 7);
    pixels[i] = pixels[i+1] = pixels[i+2] = black ? 0 : 255;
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
