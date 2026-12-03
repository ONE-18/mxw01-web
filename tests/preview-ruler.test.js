import test from 'node:test';
import assert from 'node:assert/strict';
const ruler=await import('../web/preview-ruler.js').catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});
test('ruler converts raster rows to millimeters and scaled screen positions',()=>{
 assert.equal(typeof ruler.rulerGeometry,'function');
 const g=ruler.rulerGeometry(400,200);
 assert.equal(ruler.RASTER_DOTS_PER_MM,8);
 assert.equal(ruler.PREVIEW_TOP_MARGIN_MM,9);
 assert.equal(g.contentMillimeters,50);
 assert.equal(g.topMarginHeight,36);
 assert.equal(g.height,236);
 assert.equal(g.millimeters,59);
 assert.equal(g.ticks.length,60);
 assert.deepEqual(g.ticks[0],{millimeters:0,y:0,kind:'cm',label:'0'});
 assert.deepEqual(g.ticks[1],{millimeters:1,y:4,kind:'mm',label:''});
 assert.deepEqual(g.ticks[5],{millimeters:5,y:20,kind:'half',label:''});
 assert.deepEqual(g.ticks[10],{millimeters:10,y:40,kind:'cm',label:'1'});
 assert.deepEqual(g.ticks.at(-1),{millimeters:59,y:236,kind:'mm',label:''});
});

test('ruler includes only real rows up to a fractional last millimeter and scales without changing units',()=>{
 const small=ruler.rulerGeometry(90,45), large=ruler.rulerGeometry(4096,2048);
 assert.equal(small.contentMillimeters,11.25);assert.equal(small.millimeters,20.25);assert.equal(small.ticks.at(-1).millimeters,20);assert.equal(small.ticks.at(-1).y,80);
 assert.equal(large.contentMillimeters,512);assert.equal(large.millimeters,521);assert.equal(large.ticks.length,522);
 assert.equal(ruler.rulerGeometry(400,100).ticks[10].y,20);
});
test('ruler rejects invalid raster sizes and screen dimensions',()=>{
 for(const rows of [0,-1,1.5,4097,NaN])assert.throws(()=>ruler.rulerGeometry(rows,100),/regla/i);
 for(const size of [0,-1,Infinity,NaN])assert.throws(()=>ruler.rulerGeometry(90,size),/regla/i);
});
