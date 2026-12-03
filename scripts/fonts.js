import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {catalog} from '../web/catalog.js';

export async function generateFonts(root){
 await mkdir(`${root}/fonts`,{recursive:true});
 await mkdir(`${root}/licenses`,{recursive:true});
 const output=[];let css='/* Generated from pinned Fontsource dependencies; no runtime CDN. */\n';
 for(const family of catalog){
  const dir=`node_modules/${family.package}`;
  const pkg=JSON.parse(await readFile(`${dir}/package.json`,'utf8'));
  const metadata=JSON.parse(await readFile(`${dir}/metadata.json`,'utf8'));
  if(pkg.version!==family.version)throw new Error(`Font version mismatch: ${family.package}`);
  const license=`licenses/${family.id}.txt`;
  await writeFile(`${root}/${license}`,await readFile(`${dir}/LICENSE`));
  const faces=[];
  for(const face of family.faces){
   const bytes=await readFile(`${dir}/${face.path}`);
   if(bytes.subarray(0,4).toString()!=='wOF2')throw new Error(`Invalid WOFF2: ${face.path}`);
   const sha256=createHash('sha256').update(bytes).digest('hex');
   const url=`fonts/${face.path.split('/').at(-1).replace('.woff2','')}.${sha256.slice(0,20)}.woff2`;
   await writeFile(`${root}/${url}`,bytes);
   faces.push({url,weight:face.weight,style:face.style,sha256,bytes:bytes.length});
   css+=`@font-face{font-family:${family.family};font-style:${face.style};font-weight:${face.weight};font-display:block;src:url("${url}") format("woff2")}\n`;
  }
  const {faces:_,...info}=family;
  output.push({...info,license,licenseType:metadata.license.type,faces});
 }
 await writeFile(`${root}/fonts.css`,css);
 await writeFile(`${root}/font-catalog.json`,JSON.stringify(output));
 return output;
}
