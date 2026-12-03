import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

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

test('levels remap luminance after white alpha composition without mutating source', async () => {
  const {monochrome} = await import('../web/image.js');
  const rgba=Uint8ClampedArray.from([40,40,40,255,100,100,100,255,150,150,150,255,200,200,200,255,240,240,240,255,0,0,0,0,0,0,0,128,255,255,255,255]);
  const source=rgba.slice();
  const result=monochrome(rgba,8,1,128,'threshold',false,{blackPoint:100,whitePoint:200});
  assert.deepEqual([...result.bytes],[0b01000111]);
  assert.deepEqual(rgba,source);
});

test('levels reject malformed endpoints and options before processing',async()=>{
 const {monochrome}=await import('../web/image.js');
 for(const levels of [null,false,3,[],{},{blackPoint:0},{whitePoint:255},{blackPoint:null,whitePoint:255},...[-1,256,1.5,NaN,Infinity,'10'].flatMap(v=>[{blackPoint:v,whitePoint:255},{blackPoint:0,whitePoint:v}]),{blackPoint:100,whitePoint:100},{blackPoint:200,whitePoint:100}]) {
  assert.throws(()=>monochrome(new Uint8ClampedArray(32),8,1,160,'threshold',false,levels),/niveles/i);
 }
});

for(const mode of ['threshold','ordered','floyd']) {
 test(`${mode} adjusted levels keep cleaned white immune to threshold and incoming diffusion`,async()=>{
  const {monochrome}=await import('../web/image.js');
  const rgba=Uint8ClampedArray.from(Array.from({length:64},(_,i)=>[i%3===0?120:230,i%3===0?120:230,i%3===0?120:230,255]).flat());
  for(const threshold of [0,128,160,230,255]) {
   const result=monochrome(rgba,8,8,threshold,mode,false,{blackPoint:50,whitePoint:220});
   for(let i=0;i<64;i++) if(i%3!==0) assert.equal(result.pixels[i*4],255,`cleaned pixel ${i} at ${threshold}`);
   const inverted=monochrome(rgba,8,8,threshold,mode,true,{blackPoint:50,whitePoint:220});
   assert.deepEqual(inverted.bytes,Uint8Array.from(result.bytes,v=>v^255));
  }
 });
}

test('neutral levels are bit-identical to legacy for all tones, modes and thresholds',async()=>{
 const {monochrome}=await import('../web/image.js');
 const rgba=Uint8ClampedArray.from(Array.from({length:256},(_,i)=>[i,(i*71)%256,(i*37)%256,i]).flat());
 const source=rgba.slice();
 const hash=createHash('sha256');
 for(const mode of ['threshold','ordered','floyd']) for(const threshold of [0,1,128,160,254,255]) for(const invert of [false,true]) {
  const legacy=monochrome(rgba,16,16,threshold,mode,invert);
  hash.update(legacy.bytes);hash.update(legacy.pixels);
  assert.deepEqual(monochrome(rgba,16,16,threshold,mode,invert,{blackPoint:0,whitePoint:255}),legacy);
 }
 // Golden generated from unchanged HEAD 5a4645b: legacy bytes AND pixels.
 assert.equal(hash.digest('hex'),'2c2bbc39b0ce16304e438fa2da4becb495233790e35abd7c17810a6903d6cc73');
 assert.deepEqual(rgba,source);
});
