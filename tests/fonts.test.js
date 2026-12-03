import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('six distinguishable local families ship licensed WOFF2 faces with pinned provenance',async()=>{
 const css=await readFile('web/fonts.css','utf8');
 const provenance=JSON.parse(await readFile('web/fonts/provenance.json','utf8'));
 assert.equal(provenance.length,6);
 for(const family of ['lato','merriweather','roboto-mono','oswald','caveat','pacifico']) {
  const source=provenance.find(p=>p.family===family);
  assert.equal(source.version,'5.3.0');
  assert.match(await readFile(`web/fonts/${family}-LICENSE.txt`,'utf8'),/SIL OPEN FONT LICENSE/);
  assert.ok(source.files.length>=1);
  for(const file of source.files){
   assert.ok(css.includes(`fonts/${file.name}`));
   const bytes=await readFile(`web/fonts/${file.name}`);
   assert.equal(bytes.subarray(0,4).toString(),'wOF2');
   const {createHash}=await import('node:crypto');
   assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sha256);
  }
 }
 const html=await readFile('web/index.html','utf8');
 for(const family of ['MX Lato','MX Merriweather','MX Roboto Mono','MX Oswald','MX Caveat','MX Pacifico'])assert.ok(html.includes(family));
});
