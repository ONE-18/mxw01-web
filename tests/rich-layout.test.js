import test from 'node:test';
import assert from 'node:assert/strict';

test('styled wrapping measures every style and keeps glyph ink inside padded rows', async () => {
  const {layoutRichText} = await import('../web/rich-layout.js');
  const calls=[];
  const measure=(text,font)=>{calls.push(font);return {width:text.length*(font.includes('bold')?9:5),actualBoundingBoxLeft:2,actualBoundingBoxRight:text.length*9+2,actualBoundingBoxAscent:18,actualBoundingBoxDescent:5};};
  const result=layoutRichText([{kind:'h1',runs:[{text:'abc def ghi',bold:true,italic:true}]}],{size:20,family:'serif',width:100,measure});
  assert.ok(result.lines.length>1);
  assert.ok(calls.every(font=>font.includes('bold')&&font.includes('italic')&&font.includes('serif')));
  for(const line of result.lines) { assert.ok(line.width<=76); assert.ok(line.baseline>=18); }
  assert.ok(result.height>=90);
  assert.throws(()=>layoutRichText(Array.from({length:200},()=>({kind:'h1',runs:[{text:'X'}]})),{size:32,family:'serif',width:384,measure}),/4096/);
});

test('long words have no phantom empty row and mixed italic overhang stays within bounds',async()=>{
  const {layoutRichText}=await import('../web/rich-layout.js');
  const measure=(text,font)=>({width:text.length*10,actualBoundingBoxLeft:font.includes('italic')?8:0,actualBoundingBoxRight:text.length*10+2,actualBoundingBoxAscent:20,actualBoundingBoxDescent:5});
  const result=layoutRichText([{kind:'p',runs:[{text:'abcdefghijklmno'}]}],{size:20,family:'sans-serif',width:100,measure});
  assert.ok(result.lines.every(line=>line.pieces.some(p=>p.text.length)));
  const mixed=layoutRichText([{kind:'p',runs:[{text:'A'},{text:'B',italic:true}]}],{size:20,family:'serif',width:100,measure});
  assert.equal(mixed.lines[0].left,0);
  assert.ok(mixed.lines[0].width<=76);
});
