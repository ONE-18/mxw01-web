import test from 'node:test';
import assert from 'node:assert/strict';

test('image fits printer width proportionally and rejects excessive height', async () => {
  const { imageSize } = await import('../web/image.js');
  assert.deepEqual(imageSize(800,400), {width:384,height:192});
  assert.deepEqual(imageSize(100,10), {width:384,height:90});
  assert.throws(() => imageSize(1,1000), /larga/);
  assert.throws(() => imageSize(0,100), /dimensiones/);
});

test('monochrome raster uses luminance, white alpha background and LSB packing', async () => {
  const { monochrome } = await import('../web/image.js');
  const rgba = Uint8ClampedArray.from([0,0,0,255,255,255,255,255,0,0,0,0,0,0,0,255,255,0,0,255,0,255,0,255,0,0,255,255,255,255,255,255]);
  const result = monochrome(rgba,8,1,160);
  assert.deepEqual([...result.bytes], [0b01011001]);
  assert.equal(result.pixels[8],255);
  assert.equal(result.pixels[11],255);
  assert.throws(() => monochrome(rgba,8,1,256), /umbral/);
});
