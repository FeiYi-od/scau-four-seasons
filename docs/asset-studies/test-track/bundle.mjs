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
// Optional offline build from the same revision of the repository campus.
const real=process.env.WUSHAN_CAMPUS==='1';
const campus=real?await (await import('./build-campus.mjs')).buildCampus(engine,engine):null;
const result=await build({absWorkingDir:cwd,entryPoints:['main.js'],metafile:true,
  alias:{'bus.glb':model,
    'wushan-twigs':resolve(engine,'src/view/botany/atlas.ts'),
    'wushan-trees':resolve(engine,'src/view/botany/forms.ts'),
    'wushan-avatar':resolve(engine,'src/view/avatar.ts')},
  plugins:[{name:'shared-three',setup(ctx){
    ctx.onResolve({filter:/^campus-data$/},()=>({path:'campus-data',namespace:'atlas'}));
    ctx.onLoad({filter:/.*/,namespace:'atlas'},()=>({contents:campus?.data||new Uint8Array(),loader:'binary'}));
    ctx.onLoad({filter:/\.glb$/i},({path})=>({contents:stampGLB(readFileSync(path)),loader:'binary'}));
    ctx.onResolve({filter:/^three$/},()=>({path:resolve(cwd,'node_modules/three/build/three.module.js')}));
  }}],
  define:{__CAMPUS__:String(real),__PLAYER__:JSON.stringify(student.toString('base64'))},
  loader:{'.glb':'binary'},bundle:true,format:'iife',minify:true,write:false,legalComments:'inline'});
// Optional source inventory for packaging a fully offline rebuild.
if(process.argv[4]){
  const files=Object.keys(result.metafile.inputs).map(f=>relative(engine,resolve(cwd,f)).replaceAll('\\','/'))
    .filter(f=>f.startsWith('src/'));
  if(campus)files.push(...campus.sources,'content/campus/CREDITS.md','content/campus/LICENSE');
  writeFileSync(process.argv[4],[...new Set([mesh,'LICENSE-MIT','docs/avatar.md',...files])].sort().join('\n'));
}
const license=[
  ...(real?['Wushan campus · KevinYoung-Kw and scau-four-seasons contributors',
    ...['CREDITS.md','LICENSE'].map(name=>readFileSync(resolve(engine,'content/campus',name),'utf8'))]:[]),
  readFileSync(resolve(cwd,'node_modules/three/LICENSE'),'utf8'),
  readFileSync(resolve(engine,'LICENSE-MIT'),'utf8'),
  'Wushan student mesh and texture · Young Man in White T-Shirt by Mint · CC0 1.0',
  'https://mint.gg/free-3d-models/young-man-in-white-t-shirt',
  'https://creativecommons.org/publicdomain/zero/1.0/'
].join('\n');
const source=readFileSync(resolve(cwd,'index.in.html'),'utf8').replace(/^\uFEFF/,'');
const code=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
// Git for Windows can check out the engine license with CRLF.
const page=source.replace('紫荆小巴 · 试驾场',real?'紫荆小巴 · 泰山九栋实景路测':'紫荆小巴 · 试驾场').replace('/*BUNDLE*/',()=> '/* '+license.replaceAll('*/','* /')+' */\n'+code);
writeFileSync(filename,page.replace(/\r\n/g,'\n'));
console.log(filename,result.outputFiles[0].contents.length);
