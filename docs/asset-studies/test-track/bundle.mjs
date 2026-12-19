// SPDX-License-Identifier: GPL-3.0-only
import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const cwd=dirname(fileURLToPath(import.meta.url));
const model=resolve(process.argv[2]);
const filename=resolve(process.argv[3]||'紫荆小巴试驾.html');
const result=await build({absWorkingDir:cwd,entryPoints:['main.js'],alias:{'bus.glb':model},
  loader:{'.glb':'binary'},bundle:true,format:'iife',minify:true,write:false,legalComments:'inline'});
const license=readFileSync(resolve(cwd,'node_modules/three/LICENSE'),'utf8');
const source=readFileSync(resolve(cwd,'index.in.html'),'utf8').replace(/^\uFEFF/,'');
const code=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
writeFileSync(filename,source.replace('/*BUNDLE*/',()=> '/* '+license+' */\n'+code));
console.log(filename,result.outputFiles[0].contents.length);
