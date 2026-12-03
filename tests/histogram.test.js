import test from 'node:test';
import assert from 'node:assert/strict';
import * as histogram from '../web/image.js';

test('histogram counts original luminance over white without mutation',()=>{
 assert.equal(typeof histogram.luminanceHistogram,'function');
 const rgba=Uint8ClampedArray.from([0,0,0,255,255,255,255,255,0,0,0,0,0,0,0,128,255,0,0,255,0,255,0,255,0,0,255,255]);
 const original=rgba.slice();
 const bins=histogram.luminanceHistogram(rgba);
 assert.equal(bins.length,256);
 assert.equal(bins.reduce((a,b)=>a+b,0),7);
 for(const [tone,count] of [[0,1],[255,2],[127,1],[54,1],[182,1],[18,1]]) assert.equal(bins[tone],count);
 assert.deepEqual(rgba,original);
 assert.deepEqual([...histogram.luminanceHistogram(new Uint8ClampedArray())],Array(256).fill(0));
});
