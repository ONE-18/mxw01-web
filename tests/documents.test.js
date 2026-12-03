import test from 'node:test';
import assert from 'node:assert/strict';
import {readDocument,MAX_DOCUMENT_BYTES} from '../web/documents.js';
const file=(name,text,type='text/plain')=>new File([text],name,{type});

test('documents decode BOM, Unicode and line endings without interpreting TXT',async()=>{
  assert.deepEqual(await readDocument(file('Café.TXT','\ufeff# ñ 😀\r\n**literal**\rFin\n')), {text:'# ñ 😀\n**literal**\nFin\n',markdown:false});
});
test('document extension determines mode, not inconsistent mobile MIME',async()=>{
  for(const type of ['','application/octet-stream','image/png','text/plain'])assert.deepEqual(await readDocument(file('note.MD','**Café**',type)),{text:'**Café**',markdown:true});
  for(const name of ['note','note.pdf','note.md.exe'])await assert.rejects(readDocument(file(name,'Texto','text/markdown')),/\.txt o .md/);
});
test('document character limit counts UTF-16 units exactly like the editor',async()=>{
  assert.equal((await readDocument(file('note.txt','😀'.repeat(2500)))).text.length,5000);
  await assert.rejects(readDocument(file('note.txt','😀'.repeat(2500)+'x')),/5000/);
});
test('empty, whitespace-only and invalid UTF-8 documents are rejected',async()=>{
  for(const value of ['', ' \r\n\t','\ufeff'])await assert.rejects(readDocument(file('empty.txt',value)),/vacío/);
  for(const value of [new Uint8Array([0xc3,0x28]),new Uint8Array([0xff,0xfe,65,0]),new Uint8Array([0xe2,0x82])])await assert.rejects(readDocument(file('bad.txt',value)),/UTF-8/);
});
test('oversized documents are rejected before reading and also checked after reading',async()=>{
  assert.equal(MAX_DOCUMENT_BYTES,32768);
  let reads=0;
  await assert.rejects(readDocument({name:'big.txt',size:32769,arrayBuffer(){reads++;throw new Error('must not read');}}),/32 KiB/);
  assert.equal(reads,0);
  await assert.rejects(readDocument({name:'big.md',size:1,async arrayBuffer(){return new ArrayBuffer(32769);}}),/32 KiB/);
});
test('read failures propagate without a document to apply',async()=>{
  await assert.rejects(readDocument({name:'bad.txt',size:1,async arrayBuffer(){throw new Error('lectura fallida');}}),/lectura fallida/);
});
