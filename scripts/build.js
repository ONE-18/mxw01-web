import {build} from 'esbuild';
import {generateFonts} from './fonts.js';
import {rm,mkdir,cp,readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const git=(...args)=>{try{return execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return 'unknown';}};
const dirty=process.env.BUILD_DIRTY ?? (git('status','--porcelain')==='unknown'?'unknown':String(Boolean(git('status','--porcelain'))));
const metadata={branch:process.env.BUILD_BRANCH||git('branch','--show-current'),commit:process.env.BUILD_COMMIT||git('rev-parse','HEAD'),dirty:dirty==='unknown'?'unknown':dirty==='true'};
async function files(dir){const out=[];for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name)))out.push(...(e.isDirectory()?await files(`${dir}/${e.name}`):[`${dir}/${e.name}`]));return out;}
await rm('dist',{recursive:true,force:true});await mkdir('dist',{recursive:true});await cp('web','dist',{recursive:true});
const fonts=await generateFonts('dist');
await rm('dist/catalog.js');
const hash=createHash('sha256').update(JSON.stringify(metadata)).update(JSON.stringify(fonts));
for(const file of [...await files('web'),...await files('scripts'),'package.json','package-lock.json'])hash.update(file).update(await readFile(file));
const id=hash.digest('hex').slice(0,20);
const version={...metadata,id,builtAt:new Date().toISOString(),worker:`./sw.js?v=${id}`};
await build({entryPoints:['web/app.js'],outfile:'dist/app.js',bundle:true,format:'esm',target:['chrome109'],minify:true,loader:{'.png':'dataurl','.svg':'dataurl'},legalComments:'linked',external:['./protocol.js','./rich-layout.js','./printer.js','./image.js','./rich-layout.js?*','./printer.js?*','./image.js?*']});
await Promise.all(['editor.js','rich-text.js','print-model.js'].map(name=>rm(`dist/${name}`)));
for(const file of await files('dist')){
 if(!/\.(js|css|html|webmanifest)$/.test(file)||file==='dist/sw.js')continue;
 let source=await readFile(file,'utf8');
 source=source.replace(/(["'])([^"'\s]+\.(?:js|css|png|webmanifest|woff2|json))(?:\?[^"'\s]*)?\1/g,(all,q,path)=>/^(?:https?:|data:|fonts\/)/.test(path)?all:`${q}${path}?v=${id}${q}`);
 if(file==='dist/pwa.js')source=`const BUILD_INFO=${JSON.stringify({...metadata,id,worker:version.worker})};\n`+source;
 if(file==='dist/index.html')source=source.replace('V1 · PERSONAL',`${metadata.branch} · ${metadata.commit.slice(0,8)} · ${metadata.dirty===true?'modificado':metadata.dirty===false?'limpio':'estado desconocido'}`.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'));
 await writeFile(file,source);
}
const fontAssets=fonts.flatMap(f=>f.faces.map(face=>'./'+face.url));
const assets=['./','./index.html',...(await files('dist')).filter(p=>p!=='dist/index.html'&&p!=='dist/sw.js'&&!p.startsWith('dist/fonts/')).map(p=>`./${p.slice(5)}?v=${id}`)];
let sw=await readFile('web/sw.js','utf8');
sw=sw.replace('const FONT_ASSETS = [];',`const FONT_ASSETS = ${JSON.stringify(fontAssets)};`);
sw=sw.replace(/const CACHE = [^;]+;/,`const CACHE = 'mxw01-shell-${id}';`).replace(/const ASSETS = \[[\s\S]*?\];/,`const ASSETS = ${JSON.stringify(assets)};`);
await writeFile('dist/sw.js',sw);await writeFile('dist/version.json',JSON.stringify(version,null,2)+'\n');
console.log(`Build ${id}: ${metadata.branch} ${metadata.commit} dirty=${metadata.dirty}`);
