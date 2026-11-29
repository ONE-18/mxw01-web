import test from 'node:test';
import assert from 'node:assert/strict';
import { monochrome } from '../web/image.js';
const solid = (value,alpha=255) => Uint8ClampedArray.from(Array.from({length:64},()=>[value,value,value,alpha]).flat());
for (const mode of ['ordered','floyd']) {
  test(`${mode} represents grey as a mix of black and white dots`,()=>{
    const result=monochrome(solid(128),8,8,128,mode);
    const black=Array.from(result.pixels).filter((v,i)=>i%4===0 && v===0).length;
    assert.ok(black>=24 && black<=40, `black pixels: ${black}`);
    assert.deepEqual(result,monochrome(solid(128),8,8,128,mode));
    assert.ok(monochrome(solid(0),8,8,128,mode).bytes.every(v=>v===255));
    assert.ok(monochrome(solid(255),8,8,128,mode).bytes.every(v=>v===0));
    assert.ok(monochrome(solid(0,0),8,8,128,mode).bytes.every(v=>v===0));
  });
}
test('unknown image mode is rejected',()=>assert.throws(()=>monochrome(solid(128),8,8,128,'other'),/modo/i));
