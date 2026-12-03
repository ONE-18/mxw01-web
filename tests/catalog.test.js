import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('dependency catalog generates thirty licensed Latin families with immutable on-demand faces',async()=>{
 const {catalog}=await import('../web/catalog.js');
 const {generateFonts}=await import('../scripts/fonts.js');
 assert.equal(catalog.length,30);
 assert.equal(new Set(catalog.map(f=>f.family)).size,30);
 assert.ok(new Set(catalog.map(f=>f.category)).size>=5);
 const root=await mkdtemp(join(tmpdir(),'mxw01-fonts-'));
 try {
  const output=await generateFonts(root);
  assert.equal(output.length,30);
  const pkg=JSON.parse(await readFile('package.json','utf8'));
  for(const family of output){
   assert.match(family.version,/^5\.\d+\.\d+$/);
   assert.equal(pkg.dependencies[family.package],family.version);
   assert.match(await readFile(join(root,family.license),'utf8'),/SIL OPEN FONT LICENSE|Apache License/i);
   assert.ok(family.faces.length>=1);
   for(const face of family.faces){
    assert.match(face.url,/^fonts\/[a-z0-9-]+\.[a-f0-9]{20}\.woff2$/);
    assert.equal((await readFile(join(root,face.url))).subarray(0,4).toString(),'wOF2');
    assert.ok(face.style==='normal'||face.style==='italic');
   }
  }
  const css=await readFile(join(root,'fonts.css'),'utf8');
  assert.ok(css.includes('MX Lato'));
  assert.ok(!css.includes('https:'));
 }finally{await rm(root,{recursive:true,force:true});}
});
