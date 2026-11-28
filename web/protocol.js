export const WIDTH = 384;
export const ROW_BYTES = WIDTH / 8;
export const SERVICE = '0000ae30-0000-1000-8000-00805f9b34fb';
export const UUID = {
  control: '0000ae01-0000-1000-8000-00805f9b34fb',
  notify: '0000ae02-0000-1000-8000-00805f9b34fb',
  data: '0000ae03-0000-1000-8000-00805f9b34fb',
};

// Polynomial 0x07, initial value 0; matches the reference implementation.
export function command(id, payload, crc = true) {
  const bytes = Uint8Array.from(payload);
  if (bytes.length > 65535) throw new RangeError('Comando demasiado largo.');
  let checksum = 0;
  for (const byte of bytes) {
    checksum ^= byte;
    for (let bit = 0; bit < 8; bit++) checksum = ((checksum << 1) ^ (checksum & 0x80 ? 7 : 0)) & 255;
  }
  return Uint8Array.from([0x22, 0x21, id, 0, bytes.length & 255, bytes.length >> 8, ...bytes, crc ? checksum : 0, crc ? 255 : 0]);
}
