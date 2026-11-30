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

for (const mode of ['threshold','ordered','floyd']) {
  test(`${mode} inversion complements final pixels and bytes without changing source`, async () => {
    const { monochrome } = await import('../web/image.js');
    const rgba = Uint8ClampedArray.from(Array.from({length:64}, (_,i) =>
      [i*37%256,i*71%256,i*19%256,i%5===0 ? 0 : i%3===0 ? 128 : 255]).flat());
    const source = rgba.slice();
    for (const threshold of [0,128,160,255]) {
      const normal = monochrome(rgba,8,8,threshold,mode);
      assert.deepEqual(normal,monochrome(rgba,8,8,threshold,mode,false));
      const inverted = monochrome(rgba,8,8,threshold,mode,true);
      assert.deepEqual(inverted.bytes,Uint8Array.from(normal.bytes,v=>v^255));
      assert.deepEqual(inverted.pixels,Uint8ClampedArray.from(normal.pixels,(v,i)=>i%4===3 ? 255 : 255-v));
      for (let i=0;i<64;i++) {
        assert.equal(inverted.pixels[i*4]===0,Boolean(inverted.bytes[i>>3] & (1<<(i&7))));
      }
      assert.deepEqual(monochrome(rgba,8,8,threshold,mode,false),normal);
      assert.deepEqual(rgba,source);
    }
    const transparent = monochrome(new Uint8ClampedArray(32),8,1,160,mode,true);
    assert.deepEqual([...transparent.bytes],[255]);
    assert.equal(transparent.pixels[0],0);
    assert.equal(transparent.pixels[3],255);
  });
}

test('monochrome rejects non-boolean inversion', async () => {
  const { monochrome } = await import('../web/image.js');
  for (const invert of [null,0,1,'false',{}]) {
    assert.throws(()=>monochrome(new Uint8ClampedArray(32),8,1,160,'threshold',invert),/inversión/i);
  }
});
