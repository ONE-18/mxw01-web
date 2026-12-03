// Solo lectura local: extensión autorizada, UTF-8 estricto y límites antes de editar.
export const MAX_DOCUMENT_BYTES = 32 * 1024;
export async function readDocument(file) {
  const extension = /\.(txt|md)$/i.exec(file.name)?.[1].toLowerCase();
  if (!extension) throw new Error('Selecciona un archivo .txt o .md.');
  if (file.size > MAX_DOCUMENT_BYTES) throw new Error('El archivo supera 32 KiB.');
  const bytes = await file.arrayBuffer();
  if (bytes.byteLength > MAX_DOCUMENT_BYTES) throw new Error('El archivo supera 32 KiB.');
  let text;
  try { text = new TextDecoder('utf-8', {fatal:true}).decode(bytes).replace(/\r\n?/g,'\n'); }
  catch { throw new Error('El archivo no contiene UTF-8 válido. Guárdalo como UTF-8.'); }
  if (!text.trim()) throw new Error('El archivo está vacío.');
  if (text.length > 5000) throw new Error('El archivo supera 5000 caracteres. No se ha recortado.');
  return {text, markdown:extension === 'md'};
}
