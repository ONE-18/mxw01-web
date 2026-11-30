import {build} from 'esbuild';
import {rm,mkdir,cp} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});
await mkdir('dist',{recursive:true});
await cp('web','dist',{recursive:true});
// Solo app.js se empaqueta; las URLs versionadas de módulos auxiliares quedan locales.
await build({entryPoints:['web/app.js'],outfile:'dist/app.js',bundle:true,format:'esm',target:['chrome109'],minify:true,loader:{'.png':'dataurl','.svg':'dataurl'},legalComments:'linked',external:['./protocol.js','./rich-layout.js?*','./printer.js?*','./image.js?*']});
await Promise.all(['editor.js','rich-text.js','print-model.js'].map(name=>rm(`dist/${name}`)));
