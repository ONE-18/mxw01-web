import { command, ROW_BYTES, SERVICE, UUID } from './protocol.js';

// Ajuste único del retroceso automático: entero de 0 a 30 mm; 0 lo desactiva.
export const POST_PRINT_RETRACTION_MM = 5;

// Escala nativa A2 acotada al rango documentado; no representa vatios.
export const MIN_PRINT_INTENSITY = 0x10;
export const MAX_PRINT_INTENSITY = 0x5d;
export const DEFAULT_PRINT_INTENSITY = MAX_PRINT_INTENSITY;

const SERVICES = [SERVICE, '0000af30-0000-1000-8000-00805f9b34fb'];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export class Printer {
  constructor({ bluetooth = globalThis.navigator?.bluetooth, timeout = 7000, completionTimeout, pause = sleep, onState = () => {}, postPrintRetractionMm = POST_PRINT_RETRACTION_MM } = {}) {
    if (!Number.isInteger(postPrintRetractionMm) || postPrintRetractionMm < 0 || postPrintRetractionMm > 30) {
      throw new Error('El retroceso automático debe ser un entero entre 0 y 30 mm.');
    }
    Object.assign(this, { bluetooth, timeout, completionTimeout, pause, onState, postPrintRetractionMm });
    this.busy = false;
    this.connecting = false;
    this.replies = new Map();
    this.pending = new Map();
    this.onNotification = event => {
      const view = event.target.value;
      if (view.byteLength < 7 || view.getUint8(0) !== 0x22 || view.getUint8(1) !== 0x21) return;
      const length = view.getUint16(4, true);
      // MXW01 replies can have one tail byte; outgoing commands use two.
      // Require the full declared payload and at least one tail byte.
      if (view.byteLength < length + 7) return;
      const id = view.getUint8(2);
      const payload = new Uint8Array(view.buffer, view.byteOffset + 6, length).slice();
      const pending = this.pending.get(id);
      if (pending) { this.pending.delete(id); clearTimeout(pending.timer); pending.resolve(payload); }
      else this.replies.set(id, payload);
    };
    this.onDisconnect = () => {
      for (const {reject, timer} of this.pending.values()) {
        clearTimeout(timer);
        reject(new Error('Conexión perdida. El trabajo puede haberse impreso parcialmente; comprueba el papel antes de repetir.'));
      }
      this.pending.clear();
      this.replies.clear();
      this.onState('disconnected');
    };
  }

  get connected() { return Boolean(this.device?.gatt?.connected && this.control); }

  async connect() {
    if (this.connecting || this.busy) throw new Error('Hay una operación en curso.');
    if (!this.bluetooth) throw new Error('Web Bluetooth no está disponible en este navegador.');
    this.connecting = true;
    this.disconnect();
    this.onState('connecting');
    try {
      // Names/services can vary with firmware. Let the user choose, then validate GATT.
      this.device = await this.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES });
      this.device.addEventListener('gattserverdisconnected', this.onDisconnect);
      const server = await this.device.gatt.connect();
      let service;
      for (const uuid of SERVICES) {
        try { service = await server.getPrimaryService(uuid); break; } catch (error) {
          if (error.name !== 'NotFoundError') throw error;
        }
      }
      if (!service) throw new Error('El dispositivo no ofrece el servicio de la MXW01.');
      this.control = await service.getCharacteristic(UUID.control);
      this.data = await service.getCharacteristic(UUID.data);
      this.notify = await service.getCharacteristic(UUID.notify);
      this.notify.addEventListener('characteristicvaluechanged', this.onNotification);
      await this.notify.startNotifications();
      this.onState('connected');
    } catch (error) { this.disconnect(); throw error; }
    finally { this.connecting = false; }
  }

  disconnect() {
    this.notify?.removeEventListener('characteristicvaluechanged', this.onNotification);
    this.device?.removeEventListener('gattserverdisconnected', this.onDisconnect);
    this.device?.gatt?.disconnect();
    this.control = null;
    this.data = null;
    this.notify = null;
    this.onDisconnect();
  }

  wait(id, timeout = this.timeout) {
    if (!this.connected) return Promise.reject(new Error('La impresora está desconectada.'));
    if (this.replies.has(id)) {
      const payload = this.replies.get(id);
      this.replies.delete(id);
      return Promise.resolve(payload);
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        const error = new Error('La impresora no respondió a tiempo.');
        error.code = 'TIMEOUT';
        reject(error);
      }, timeout);
      this.pending.set(id, { resolve, reject, timer });
    });
  }

  async write(characteristic, bytes) {
    if (!this.connected) throw new Error('Conexión perdida. Comprueba el papel antes de repetir.');
    if (characteristic.properties?.writeWithoutResponse === false) {
      throw new Error('La característica no permite escritura sin respuesta.');
    }
    await characteristic.writeValueWithoutResponse(bytes);
  }

  async testPaper() {
    return this.runPaperMoves([[0xa3,3],[0xa4,3]]);
  }

  async movePaper(direction, distance) {
    if (!['forward','backward'].includes(direction)) throw new Error('Dirección de papel no válida.');
    if (!Number.isInteger(distance) || distance < 1 || distance > 30) throw new Error('La distancia debe ser un entero entre 1 y 30 mm.');
    return this.runPaperMoves([[direction === 'forward' ? 0xa3 : 0xa4,distance]]);
  }

  async runPaperMoves(moves) {
    if (this.busy || this.connecting) throw new Error('Ya hay una operación en curso.');
    if (!this.connected) throw new Error('Conecta primero la impresora.');
    this.busy = true;
    this.replies.clear();
    try {
      await this.#paperMoves(moves);
    } catch (error) {
      this.disconnect();
      throw error;
    } finally { this.busy = false; }
  }

  // Shared under the caller's busy lock; never calls the public motion API.
  async #paperMoves(moves) {
    const standby = async () => {
      for (let attempt = 0; attempt < 20; attempt++) {
        this.replies.delete(0xa1);
        await this.write(this.control, command(0xa1, [0]));
        const status = await this.wait(0xa1);
        if (status.length < 8 || status[6] !== 0) throw new Error('Revisa papel, tapa y alimentación antes de probar el motor.');
        if (status[0] === 0) return;
        await this.pause(250);
      }
      throw new Error('El motor no confirmó detenerse. Revisa la impresora antes de volver a conectar.');
    };
    await standby();
    // A3/A4 distances are approximately millimetres, not raster rows.
    for (const [id, distance] of moves) {
      this.replies.delete(id);
      await this.write(this.control, command(id, [distance & 255, distance >> 8]));
      const accepted = await this.wait(id);
      if (!accepted.length || accepted[0] !== 0) throw new Error('La impresora rechazó la prueba de papel.');
      await this.pause(300);
      await standby();
    }
  }

  async print(bytes, height, progress = () => {}, { intensity = DEFAULT_PRINT_INTENSITY } = {}) {
    if (!Number.isInteger(intensity) || intensity < MIN_PRINT_INTENSITY || intensity > MAX_PRINT_INTENSITY) {
      throw new Error('La intensidad debe ser un entero entre 16 y 93.');
    }
    if (this.busy || this.connecting) throw new Error('Ya hay una operación en curso.');
    if (!this.connected) throw new Error('Conecta primero la impresora.');
    if (!(bytes instanceof Uint8Array) || !Number.isInteger(height) || height < 1 || height > 4096 || bytes.length !== height * ROW_BYTES) {
      throw new Error('Dimensiones de impresión no válidas.');
    }
    this.busy = true;
    this.replies.clear();
    try {
      for (const [id, payload] of [[0xb1,[0]], [0xa2,[intensity]], [0xa1,[0]]]) {
        await this.write(this.control, command(id, payload));
        await this.pause(10);
      }
      const status = await this.wait(0xa1);
      if (status.length < 8 || status[6] !== 0) throw new Error('La impresora no está lista. Revisa papel, tapa y alimentación.');
      await this.write(this.control, command(0xa2, [intensity]));
      await this.pause(10);
      await this.write(this.control, command(0xa9, [height & 255, height >> 8, ROW_BYTES, 0], false));
      const accepted = await this.wait(0xa9);
      if (!accepted.length || accepted[0] !== 0) throw new Error('La impresora rechazó el trabajo.');
      for (let offset = 0; offset < bytes.length; offset += 20) {
        await this.write(this.data, bytes.subarray(offset, offset + 20));
        progress(Math.min(1, (offset + 20) / bytes.length));
      }
      this.replies.delete(0xaa);
      await this.write(this.control, command(0xad, [0], false));
      try {
        await this.wait(0xaa, this.completionTimeout ?? Math.max(15000, height / 20 * 1000));
      } catch (error) {
        if (error.code !== 'TIMEOUT') throw error;
        // Close the session so a late completion cannot confirm a subsequent job.
        this.disconnect();
        return 'unconfirmed';
      }
      if (this.postPrintRetractionMm === 0) return 'confirmed';
      try {
        await this.pause(500);
        await this.#paperMoves([[0xa4, this.postPrintRetractionMm]]);
      } catch (error) {
        throw new Error(`La impresión terminó, pero no se confirmó el retroceso automático de ${this.postPrintRetractionMm} mm. No repitas la impresión; comprueba el papel antes de volver a conectar.`, {cause: error});
      }
      return 'confirmed';
    } catch (error) {
      this.disconnect();
      throw error;
    } finally { this.busy = false; }
  }
}
