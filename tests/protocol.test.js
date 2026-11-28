import test from 'node:test';
import assert from 'node:assert/strict';

test('builds setup packet matching the Python reference', async () => {
  const { command } = await import('../web/protocol.js');
  assert.deepEqual([...command(0xa2, [0x5d])], [0x22,0x21,0xa2,0,1,0,0x5d,0x94,0xff]);
});
