import test from 'node:test';
import assert from 'node:assert/strict';

test('wraps text and long words while preserving empty lines and accents', async () => {
  const { wrapText } = await import('../web/layout.js');
  assert.deepEqual(wrapText('áé ñ\n\nabcdef', s => [...s].length, 3), ['áé','ñ','','abc','def']);
});
