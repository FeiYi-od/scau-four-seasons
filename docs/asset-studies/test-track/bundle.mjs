// SPDX-License-Identifier: GPL-3.0-only
import {stampGLB} from './stamp-glb.mjs';
import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
const cwd=dirname(fileURLToPath(import.meta.url));
const model=resolve(process.argv[2]);
const filename=resolve(process.argv[3]||'紫荆小巴试驾.html');
// Share the same Three instance with the upstream runtime, even when engine/ has its own install.
const engine=resolve(process.env.WUSHAN_ENGINE||resolve(cwd,'../../../engine'));
const mesh='public/models/player.bin.gz';
const student=gunzipSync(readFileSync(resolve(engine,mesh)));
const result=await build({absWorkingDir:cwd,entryPoints:['main.js'],metafile:true,
  alias:{'bus.glb':model,'wushan-avatar':resolve(engine,'src/view/avatar.ts')},
  plugins:[{name:'shared-three',setup(ctx){
    ctx.onLoad({filter:/\.glb$/i},({path})=>({contents:stampGLB(readFileSync(path)),loader:'binary'}));
    ctx.onResolve({filter:/^three$/},()=>({path:resolve(cwd,'node_modules/three/build/three.module.js')}));
  }}],
  define:{__PLAYER__:JSON.stringify(student.toString('base64'))},
  loader:{'.glb':'binary'},bundle:true,format:'iife',minify:true,write:false,legalComments:'inline'});
// Optional source inventory for packaging a fully offline rebuild.
if(process.argv[4]){
  const files=Object.keys(result.metafile.inputs).map(f=>relative(engine,resolve(cwd,f)).replaceAll('\\','/'))
    .filter(f=>f.startsWith('src/'));
  writeFileSync(process.argv[4],[mesh,'LICENSE-MIT','docs/avatar.md',...files].sort().join('\n'));
}
const license=[
  readFileSync(resolve(cwd,'node_modules/three/LICENSE'),'utf8'),
  readFileSync(resolve(engine,'LICENSE-MIT'),'utf8'),
  'Wushan student mesh and texture · Young Man in White T-Shirt by Mint · CC0 1.0',
  'https://mint.gg/free-3d-models/young-man-in-white-t-shirt',
  'https://creativecommons.org/publicdomain/zero/1.0/'
].join('\n');
const source=readFileSync(resolve(cwd,'index.in.html'),'utf8').replace(/^\uFEFF/,'');
const code=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
// Git for Windows can check out the engine license with CRLF.
const page=source.replace('/*BUNDLE*/',()=> '/* '+license+' */\n'+code);
writeFileSync(filename,page.replace(/\r\n/g,'\n'));
console.log(filename,result.outputFiles[0].contents.length);
