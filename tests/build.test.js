import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

test('build derives a stable version and complete local graph; source edits invalidate every resource',async()=>{
 const root=await mkdtemp(join(tmpdir(),'mxw01-build-'));
 try {
  for(const p of ['web','scripts','package.json','package-lock.json'])await cp(p,join(root,p),{recursive:true});
  await cp('node_modules',join(root,'node_modules'),{recursive:true});
  const build=()=>execFileSync(process.execPath,['scripts/build.js'],{cwd:root,env:{...process.env,BUILD_BRANCH:'test/branch',BUILD_COMMIT:'1234567890abcdef',BUILD_DIRTY:'true'}});
  build();const first=JSON.parse(await readFile(join(root,'dist/version.json'),'utf8'));
  assert.match(first.id,/^[a-f0-9]{20}$/);assert.equal(first.branch,'test/branch');assert.equal(first.dirty,true);
  const html=await readFile(join(root,'dist/index.html'),'utf8');
  assert.ok(html.includes(`app.js?v=${first.id}`));assert.ok(html.includes(`manifest.webmanifest?v=${first.id}`));
  const app=await readFile(join(root,'dist/app.js'),'utf8');
  assert.ok(app.includes(`./printer.js?v=${first.id}`));
  const printer=await readFile(join(root,'dist/printer.js'),'utf8');assert.ok(printer.includes(`./protocol.js?v=${first.id}`));assert.ok(printer.includes('export const POST_PRINT_RETRACTION_MM = 5;'));
  const sw=await readFile(join(root,'dist/sw.js'),'utf8');
  const shell=JSON.parse(sw.match(/const ASSETS = (\[[^;]+\]);/)[1]);
  const demand=JSON.parse(sw.match(/const FONT_ASSETS = (\[[^;]+\]);/)[1]);
  assert.ok(demand.length>=30);
  assert.ok(shell.every(url=>!url.includes('.woff2')),'font binaries must never be installed with the shell');
  assert.ok(demand.every(url=>/\.[a-f0-9]{20}\.woff2$/.test(url)));
  const css=await readFile(join(root,'dist/fonts.css'),'utf8');
  for(const url of demand)assert.ok(css.includes(url.slice(2)),'CSS and exact demand allowlist agree');
  for(const p of ['app.js','app.css','style.css','pwa.js','printer.js','protocol.js','image.js','rich-layout.js','manifest.webmanifest','icons/icon-192.png']) assert.ok(sw.includes(`${p}?v=${first.id}`),p);
  assert.ok(sw.includes(`mxw01-shell-${first.id}`));assert.ok(!sw.includes('intensity-restored-1'));
  const pwa=await readFile(join(root,'dist/pwa.js'),'utf8');
  build();assert.equal(await readFile(join(root,'dist/pwa.js'),'utf8'),pwa,'same version must have identical immutable bytes');assert.equal(JSON.parse(await readFile(join(root,'dist/version.json'),'utf8')).id,first.id);
  await writeFile(join(root,'web/protocol.js'),printer+'\n// changed\n');
  build();assert.notEqual(JSON.parse(await readFile(join(root,'dist/version.json'),'utf8')).id,first.id);
 }finally{await rm(root,{recursive:true,force:true});}
});
