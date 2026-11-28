import test from 'node:test';
import assert from 'node:assert/strict';
import { Printer } from '../web/printer.js';

function fixture({ error = 0, rejectFeed = false, missingReply = false, stuck = false } = {}) {
  const commands = [];
  const notify = new EventTarget();
  notify.startNotifications = async () => notify;
  let moving = 0;
  const reply = (id, payload) => {
    const bytes = Uint8Array.from([34,33,id,0,payload.length,0,...payload,0]);
    notify.value = new DataView(bytes.buffer);
    notify.dispatchEvent(new Event('characteristicvaluechanged'));
  };
  const control = { async writeValueWithoutResponse(bytes) {
    const id = bytes[2];
    commands.push([...bytes]);
    if (missingReply) return;
    if (id === 0xa1) {
      const state = moving ? (stuck ? 2 : --moving ? 2 : 0) : 0;
      reply(id, [state,0,0,80,20,0,error, error ? 1 : 0,0,0]);
    }
    if (id === 0xa3 || id === 0xa4) {
      moving = 2;
      reply(id, [id === 0xa3 && rejectFeed ? 1 : 0]);
    }
  }};
  const device = new EventTarget();
  device.gatt = {
    connected:false,
    async connect() {this.connected = true; return this;},
    async getPrimaryService() {return {async getCharacteristic(uuid) {return uuid.includes('ae02') ? notify : control;}};},
    disconnect() {this.connected = false; device.dispatchEvent(new Event('gattserverdisconnected'));},
  };
  const states = [];
  const printer = new Printer({bluetooth:{async requestDevice() {return device;}}, timeout:25, pause:async () => {}, onState:state => states.push(state)});
  return {printer, commands, states};
}

test('paper test advances 3mm then retracts 3mm only after standby', async () => {
  const {printer, commands} = fixture();
  await printer.connect();
  await printer.testPaper();
  assert.deepEqual(commands.map(b => b[2]), [0xa1,0xa3,0xa1,0xa1,0xa4,0xa1,0xa1]);
  assert.deepEqual(commands.filter(b => [0xa3,0xa4].includes(b[2])).map(b => b.slice(6,8)), [[3,0],[3,0]]);
  assert.equal(printer.connected, true);
  assert.equal(printer.busy, false);
  printer.disconnect();
});

test('paper error prevents any motor command', async () => {
  const {printer, commands} = fixture({error:1});
  await printer.connect();
  await assert.rejects(printer.testPaper(), /papel/);
  assert.deepEqual(commands.map(b => b[2]), [0xa1]);
  assert.equal(printer.connected, false);
});

test('rejected forward movement never triggers reverse or an automatic retry', async () => {
  const {printer, commands} = fixture({rejectFeed:true});
  await printer.connect();
  await assert.rejects(printer.testPaper(), /rechaz/);
  assert.deepEqual(commands.map(b => b[2]), [0xa1,0xa3]);
  assert.equal(printer.connected, false);
});

test('paper test locks concurrent printing', async () => {
  const {printer} = fixture();
  await printer.connect();
  const motion = printer.testPaper();
  await assert.rejects(printer.print(new Uint8Array(48),1), /operación en curso/);
  await assert.rejects(printer.testPaper(), /operación en curso/);
  await motion;
  printer.disconnect();
});

test('missing status response times out without moving paper', async () => {
  const {printer, commands} = fixture({missingReply:true});
  await printer.connect();
  await assert.rejects(printer.testPaper(), /tiempo/);
  assert.deepEqual(commands.map(b => b[2]), [0xa1]);
  assert.equal(printer.connected, false);
});

test('motor that stays busy never receives a reverse command', async () => {
  const {printer, commands} = fixture({stuck:true});
  await printer.connect();
  await assert.rejects(printer.testPaper(), /detenerse/);
  assert.equal(commands.filter(b => b[2] === 0xa3).length,1);
  assert.equal(commands.filter(b => b[2] === 0xa4).length,0);
  assert.equal(printer.connected,false);
});

test('manual motion sends the chosen direction and millimetres without raster', async () => {
  for (const [direction, distance, id] of [['forward',12,0xa3],['backward',5,0xa4],['forward',30,0xa3]]) {
    const {printer, commands} = fixture();
    await printer.connect();
    await printer.movePaper(direction,distance);
    assert.deepEqual(commands.map(b => b[2]), [0xa1,id,0xa1,0xa1]);
    assert.deepEqual(commands[1].slice(6,8),[distance,0]);
    printer.disconnect();
  }
});

test('invalid manual distance or direction cannot move the motor', async () => {
  const {printer, commands} = fixture();
  await printer.connect();
  for (const distance of [0,-1,31,1.5,NaN,Infinity,'5',null]) {
    await assert.rejects(printer.movePaper('forward',distance), /distancia/i);
  }
  await assert.rejects(printer.movePaper('other',5), /dirección/i);
  assert.equal(commands.length,0);
  printer.disconnect();
});
