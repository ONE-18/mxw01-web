import test from 'node:test';
import assert from 'node:assert/strict';

// Fake GATT only: the real state machine, packet creation and parsing run unchanged.
function rig({ complete = true, status = 0, disconnect = false, shortFrames = false, onControl = () => false } = {}) {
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
      if (onControl(bytes[2], reply, device)) return;
      if (bytes[2] === 0xa1) reply(0xa1, [0,0,0,0,0,0,status,0]);
      if (bytes[2] === 0xa9) reply(0xa9, [0]);
      if (bytes[2] === 0xa4) reply(0xa4, [0]);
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
    assert.deepEqual(fake.calls.map(b => b.length), complete ? [9,9,9,9,12,20,20,8,9,9,10,9] : [9,9,9,9,12,20,20,8,9]);
    assert.deepEqual(fake.calls.filter(b => b[2] === 0xa4).map(b => b.slice(6,8)), complete ? [[5,0]] : []);
    assert.deepEqual(fake.calls.slice(9).map(b => b[2]), complete ? [0xa1,0xa4,0xa1] : []);
    printer.disconnect();
  }
});

test('per-job intensity drives both exact A2 frames and defaults back to maximum', async () => {
  const { Printer } = await import('../web/printer.js');
  const { command } = await import('../web/protocol.js');
  const fake = rig();
  const printer = new Printer({bluetooth:fake.bluetooth,pause:async () => {}});
  await printer.connect();
  for (const intensity of [16,42,93,undefined]) {
    fake.calls.length = 0;
    assert.equal(await printer.print(new Uint8Array(48),1,undefined,{intensity}),'confirmed');
    assert.deepEqual(fake.calls.filter(b => b[2] === 0xa2), Array.from({length:2}, () => [...command(0xa2,[intensity ?? 93])])) ;
  }
  printer.disconnect();
});

test('intensity bounds are exported and invalid values have no transport or state side effects', async () => {
  const { Printer, MIN_PRINT_INTENSITY, MAX_PRINT_INTENSITY, DEFAULT_PRINT_INTENSITY } = await import('../web/printer.js');
  assert.equal(MIN_PRINT_INTENSITY,16);
  assert.equal(MAX_PRINT_INTENSITY,93);
  assert.equal(DEFAULT_PRINT_INTENSITY,93);
  const fake = rig();
  const printer = new Printer({bluetooth:fake.bluetooth,pause:async () => {}});
  await printer.connect();
  printer.replies.set(0xa1,new Uint8Array([7]));
  for (const intensity of [0,1,15,94,255,-1,16.5,NaN,Infinity,-Infinity,'93','',null,true,{},[]]) {
    await assert.rejects(printer.print(new Uint8Array(48),1,undefined,{intensity}),/intensidad.*entero entre 16 y 93/i);
    assert.equal(fake.calls.length,0);
    assert.equal(printer.busy,false);
    assert.equal(printer.connected,true);
    assert.deepEqual(printer.replies.get(0xa1),new Uint8Array([7]));
  }
  printer.disconnect();
});

test('intensity is captured once before asynchronous writes', async () => {
  const { Printer } = await import('../web/printer.js');
  const fake = rig();
  const options = {intensity:16};
  const printer = new Printer({bluetooth:fake.bluetooth,pause:async () => { options.intensity=93; }});
  await printer.connect();
  assert.equal(await printer.print(new Uint8Array(48),1,undefined,options),'confirmed');
  assert.deepEqual(fake.calls.filter(b => b[2] === 0xa2).map(b => b[6]),[16,16]);
  printer.disconnect();
});

test('post-print retraction defaults to the exported setting and accepts a custom distance', async () => {
  const { Printer, POST_PRINT_RETRACTION_MM } = await import('../web/printer.js');
  assert.equal(POST_PRINT_RETRACTION_MM,5);
  for (const distance of [undefined,7,30]) {
    const fake = rig();
    const printer = new Printer({bluetooth:fake.bluetooth, postPrintRetractionMm:distance, pause:async () => {}});
    assert.equal(printer.postPrintRetractionMm,distance ?? POST_PRINT_RETRACTION_MM);
    await printer.connect();
    assert.equal(await printer.print(new Uint8Array(48),1),'confirmed');
    assert.deepEqual(fake.calls.filter(b => b[2] === 0xa4).map(b => b.slice(6,8)),[[distance ?? POST_PRINT_RETRACTION_MM,0]]);
    printer.disconnect();
  }
});

test('zero disables post-print motion and settling without changing completion semantics', async () => {
  const { Printer } = await import('../web/printer.js');
  for (const complete of [true,false]) {
    const fake = rig({complete});
    const pauses = [];
    const printer = new Printer({bluetooth:fake.bluetooth, postPrintRetractionMm:0, completionTimeout:25, pause:async ms => pauses.push(ms)});
    await printer.connect();
    assert.equal(await printer.print(new Uint8Array(48),1),complete ? 'confirmed' : 'unconfirmed');
    assert.deepEqual(fake.calls.map(b => b.length),[9,9,9,9,12,20,20,8,9]);
    assert.equal(pauses.includes(500),false);
    assert.equal(printer.busy,false);
    assert.equal(printer.connected,complete);
    printer.disconnect();
  }
});

test('invalid post-print distance fails at construction before Bluetooth access or commands', async () => {
  const { Printer } = await import('../web/printer.js');
  const fake = rig();
  let requests = 0;
  const bluetooth = {async requestDevice() { requests++; return fake.bluetooth.requestDevice(); }};
  for (const postPrintRetractionMm of [-1,31,1.5,NaN,Infinity,-Infinity,'5','',null,true,{},[]]) {
    assert.throws(() => new Printer({bluetooth,postPrintRetractionMm}), /entero entre 0 y 30 mm/);
  }
  assert.equal(requests,0);
  assert.deepEqual(fake.calls,[]);
});

test('custom post-print retraction failure names the configured distance and retains its cause', async () => {
  const { Printer } = await import('../web/printer.js');
  const fake = rig({onControl:id => id === 0xa4});
  const printer = new Printer({bluetooth:fake.bluetooth, postPrintRetractionMm:7, timeout:25, pause:async () => {}});
  await printer.connect();
  await assert.rejects(printer.print(new Uint8Array(48),1), error => {
    assert.match(error.message,/retroceso automático de 7 mm.*No repitas la impresión/);
    assert.equal(error.cause.code,'TIMEOUT');
    return true;
  });
  assert.deepEqual(fake.calls.filter(b => b[2] === 0xa4).map(b => b.slice(6,8)),[[7,0]]);
  assert.equal(printer.connected,false);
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

test('completed print with missing retraction ACK is an explicit non-reprint error', async () => {
  const { Printer } = await import('../web/printer.js');
  const fake = rig({onControl: id => id === 0xa4});
  const printer = new Printer({bluetooth:fake.bluetooth, timeout:25, pause:async () => {}});
  await printer.connect();
  await assert.rejects(printer.print(new Uint8Array(48),1), /La impresión terminó, pero .*retroceso.*No repitas la impresión/);
  assert.equal(fake.calls.filter(b => b[2] === 0xa4).length,1);
  assert.equal(fake.calls.filter(b => b[2] === 0xa9).length,1);
  assert.equal(printer.connected,false);
  assert.equal(printer.busy,false);
});

test('post-print safety failures disconnect without retrying or losing completed-print wording', async t => {
  const { Printer } = await import('../web/printer.js');
  for (const scenario of ['reject','empty-ack','status-fault','short-status','busy-before','busy-after','missing-status','disconnect']) {
    await t.test(scenario, async () => {
      let completed = false, moved = false;
      const fake = rig({onControl(id, reply, device) {
        if (id === 0xad) completed = true;
        if (id === 0xa4) {
          moved = true;
          if (scenario === 'disconnect') { setTimeout(() => { device.gatt.connected = false; device.dispatchEvent(new Event('gattserverdisconnected')); },0); return true; }
          if (scenario === 'reject' || scenario === 'empty-ack') { reply(id, scenario === 'reject' ? [1] : []); return true; }
        }
        if (id === 0xa1 && completed) {
          if (scenario === 'missing-status') return true;
          const payload = [scenario === 'busy-before' || (scenario === 'busy-after' && moved) ? 2 : 0,0,0,0,0,0,scenario === 'status-fault' ? 1 : 0,0];
          reply(id, scenario === 'short-status' ? payload.slice(0,7) : payload);
          return true;
        }
      }});
      const printer = new Printer({bluetooth:fake.bluetooth, timeout:25, pause:async () => {}});
      await printer.connect();
      await assert.rejects(printer.print(new Uint8Array(48),1), error => {
        assert.match(error.message,/La impresión terminó, pero .*retroceso.*No repitas la impresión/);
        assert.doesNotMatch(error.message,/parcialmente|antes de repetir/);
        return true;
      });
      const expectedMoves = ['reject','empty-ack','busy-after','disconnect'].includes(scenario) ? 1 : 0;
      assert.equal(fake.calls.filter(b => b[2] === 0xa4).length,expectedMoves);
      assert.equal(fake.calls.filter(b => b[2] === 0xa9).length,1);
      assert.equal(printer.connected,false);
      assert.equal(printer.busy,false);
    });
  }
});

test('print lock remains held through retraction ACK and final standby', async () => {
  const { Printer } = await import('../web/printer.js');
  for (const phase of ['ack','standby']) {
    let release, reached;
    const ready = new Promise(resolve => { reached = resolve; });
    let moved = false;
    const fake = rig({onControl(id, reply) {
      if (id === 0xa4) moved = true;
      if ((phase === 'ack' && id === 0xa4) || (phase === 'standby' && moved && id === 0xa1)) {
        release = () => reply(id, id === 0xa4 ? [0] : [0,0,0,0,0,0,0,0]);
        reached();
        return true;
      }
    }});
    const printer = new Printer({bluetooth:fake.bluetooth, timeout:1000, pause:async () => {}});
    await printer.connect();
    const printing = printer.print(new Uint8Array(48),1);
    await ready;
    assert.equal(printer.busy,true);
    const count = fake.calls.length;
    await assert.rejects(printer.print(new Uint8Array(48),1), /operación en curso/);
    await assert.rejects(printer.movePaper('forward',5), /operación en curso/);
    await assert.rejects(printer.movePaper('backward',5), /operación en curso/);
    await assert.rejects(printer.testPaper(), /operación en curso/);
    await assert.rejects(printer.connect(), /operación en curso/);
    assert.equal(fake.calls.length,count);
    release();
    assert.equal(await printing,'confirmed');
    assert.equal(printer.busy,false);
    printer.disconnect();
  }
});

test('fresh standby replaces stale A1 and A4 replies and waits for motor idle', async () => {
  const { Printer } = await import('../web/printer.js');
  let completed = false, polls = 0, moved = false;
  const fake = rig({onControl(id, reply) {
    if (id === 0xad) { completed = true; reply(0xa1,[0,0,0,0,0,0,1,0]); reply(0xa4,[1]); }
    if (id === 0xa1 && completed && !moved) {
      reply(id,[++polls === 1 ? 2 : 0,0,0,0,0,0,0,0]);
      return true;
    }
    if (id === 0xa4) { assert.equal(polls,2); moved = true; }
  }});
  const printer = new Printer({bluetooth:fake.bluetooth, timeout:25, pause:async () => {}});
  await printer.connect();
  assert.equal(await printer.print(new Uint8Array(48),1),'confirmed');
  assert.equal(fake.calls.filter(b => b[2] === 0xa4).length,1);
  printer.disconnect();
});

test('disconnect after AA during settling prevents retraction with completed-print error', async () => {
  const { Printer } = await import('../web/printer.js');
  const fake = rig();
  const printer = new Printer({bluetooth:fake.bluetooth, pause:async ms => {if (ms === 500) printer.disconnect();}});
  await printer.connect();
  await assert.rejects(printer.print(new Uint8Array(48),1), /La impresión terminó, pero .*retroceso.*No repitas la impresión/);
  assert.equal(fake.calls.filter(b => b[2] === 0xa4).length,0);
});

test('accepts MXW01 notifications with one tail byte rather than two', async () => {
  const { Printer } = await import('../web/printer.js');
  const fake = rig({shortFrames:true});
  const printer = new Printer({bluetooth:fake.bluetooth, timeout:25, completionTimeout:25, pause:async () => {}});
  await printer.connect();
  assert.equal(await printer.print(new Uint8Array(48),1), 'confirmed');
  printer.disconnect();
});
