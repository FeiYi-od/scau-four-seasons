// SPDX-License-Identifier: GPL-3.0-only
// Run from any folder: node build.mjs /path/to/Campus-Cart.glb /path/to/ride.html
import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';

const here=dirname(fileURLToPath(import.meta.url));
const [input,output]=process.argv.slice(2);
if(!input||!output||!input.toLowerCase().endsWith('.glb')||!output.toLowerCase().endsWith('.html')) {
  throw Error('Usage: node build.mjs Campus-Cart.glb ride.html');
}
const three=dirname(createRequire(import.meta.url).resolve('three'));
const license=await readFile(resolve(three,'..','LICENSE'),'utf8');
const result=await build({
  entryPoints:[resolve(here,'ride.js')],bundle:true,format:'iife',
  target:'es2020',minify:true,write:false,legalComments:'inline',
  loader:{'.glb':'binary'},alias:{'original-cart':resolve(input)}
});
const script=result.outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script');
const html=(await readFile(resolve(here,'page.in.html'),'utf8'))
  .replace('/*BUNDLE*/',()=>script)
  .replace('<!--THREE_LICENSE-->',()=>['<!--','three.js',license,'-->'].join('\n'));
await writeFile(resolve(output),html);
console.log('离线文件已生成',output,Buffer.byteLength(html));
