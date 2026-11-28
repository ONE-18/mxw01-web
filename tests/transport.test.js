import test from 'node:test';
import assert from 'node:assert/strict';

// Fake GATT only: the real state machine, packet creation and parsing run unchanged.
function rig({ complete = true, status = 0, disconnect = false, shortFrames = false } = {}) {
  const listeners = new Map();
  const calls = [];
  const device = new EventTarget();
  device.name = 'MXW01';
  function reply(id, payload) {
    const b = Uint8Array.from([0x22,0x21,id,0,payload.length,0,...payload,...(shortFrames ? [0] : [0,255])]);
    const event = new Event('characteristicvaluechanged');
    Object.defineProperty(event, 'target', {value: {value: new DataView(b.buffer)}});
    listeners.get('notify')?.(event);
  }
  const control = {
    async writeValueWithoutResponse(bytes) {
      calls.push([...bytes]);
      if (bytes[2] === 0xa1) reply(0xa1, [0,0,0,0,0,0,status,0]);
      if (bytes[2] === 0xa9) reply(0xa9, [0]);
      if (bytes[2] === 0xad && complete) reply(0xaa, [0]);
    },
  };
  const notify = { addEventListener(_, fn) {listeners.set('notify', fn);}, removeEventListener() {}, async startNotifications() {return this;} };
  const data = { async writeValueWithoutResponse(bytes) {
    calls.push([...bytes]);
    if (disconnect) {device.gatt.connected = false; device.dispatchEvent(new Event('gattserverdisconnected'));}
  }};
  const service = { async getCharacteristic(uuid) {return uuid.includes('ae01') ? control : uuid.includes('ae02') ? notify : data;} };
  device.gatt = {connected: false, async connect() {this.connected = true; return this;}, async getPrimaryService() {return service;}, disconnect() {this.connected = false; device.dispatchEvent(new Event('gattserverdisconnected'));}};
  const bluetooth = {async requestDevice() {return device;}};
  return { bluetooth, calls, device };
}

test('sends serial 20-byte chunks and distinguishes completion from missing confirmation', async () => {
  const { Printer } = await import('../web/printer.js');
  for (const complete of [true, false]) {
    const fake = rig({complete});
    const printer = new Printer({bluetooth: fake.bluetooth, timeout: 25, completionTimeout: 25, pause: async () => {}});
    await printer.connect();
    assert.equal(await printer.print(new Uint8Array(48), 1), complete ? 'confirmed' : 'unconfirmed');
    assert.deepEqual(fake.calls.map(b => b.length), [9,9,9,9,12,20,20,8,9]);
    printer.disconnect();
  }
});

test('rejects overlapping jobs without sending a second request', async () => {
  const { Printer } = await import('../web/printer.js');
  const fake = rig();
  const printer = new Printer({bluetooth:fake.bluetooth, pause:async () => {}});
  await printer.connect();
  const first = printer.print(new Uint8Array(48), 1);
  await assert.rejects(printer.print(new Uint8Array(48), 1), /operación en curso/);
  assert.equal(await first, 'confirmed');
  assert.equal(fake.calls.filter(b => b[2] === 0xa9).length, 1);
  printer.disconnect();
});

test('printer-not-ready status prevents raster transmission', async () => {
  const { Printer } = await import('../web/printer.js');
  const fake = rig({status:1});
  const printer = new Printer({bluetooth:fake.bluetooth, pause:async () => {}});
  await printer.connect();
  await assert.rejects(printer.print(new Uint8Array(48), 1), /no está lista/);
  assert.equal(fake.calls.length, 3);
  assert.equal(printer.busy, false);
  assert.equal(printer.connected, false);
});

test('disconnect during raster transmission is not reported as success', async () => {
  const { Printer } = await import('../web/printer.js');
  const fake = rig({disconnect:true});
  const printer = new Printer({bluetooth:fake.bluetooth, pause:async () => {}});
  await printer.connect();
  await assert.rejects(printer.print(new Uint8Array(48), 1), /Conexión perdida/);
  assert.equal(printer.busy, false);
  assert.equal(fake.calls.filter(b => b[2] === 0xad).length, 0);
});

test('rejects invalid raster dimensions before sending any bytes', async () => {
  const { Printer } = await import('../web/printer.js');
  const fake = rig();
  const printer = new Printer({bluetooth:fake.bluetooth, pause:async () => {}});
  await printer.connect();
  for (const height of [0,-1,1.5,4097]) await assert.rejects(printer.print(new Uint8Array(48), height), /Dimensiones/);
  await assert.rejects(printer.print(new Uint8Array(47), 1), /Dimensiones/);
  assert.equal(fake.calls.length, 0);
  printer.disconnect();
});

test('accepts MXW01 notifications with one tail byte rather than two', async () => {
  const { Printer } = await import('../web/printer.js');
  const fake = rig({shortFrames:true});
  const printer = new Printer({bluetooth:fake.bluetooth, timeout:25, completionTimeout:25, pause:async () => {}});
  await printer.connect();
  assert.equal(await printer.print(new Uint8Array(48),1), 'confirmed');
  printer.disconnect();
});
