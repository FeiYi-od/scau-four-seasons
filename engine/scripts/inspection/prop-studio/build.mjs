// SPDX-License-Identifier: MIT
// node scripts/inspection/prop-studio/build.mjs [local/prop-studio/index.html]
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {dirname,extname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../../../',import.meta.url))
const output=process.argv[2]?resolve(process.argv[2]):resolve(root,'local/prop-studio/index.html')
if(extname(output).toLowerCase()!=='.html')throw Error('目标文件应为 .html')
const read=path=>readFile(resolve(root,path),'utf8')
const local=path=>readFile(new URL(path,import.meta.url),'utf8')
const {outputFiles,metafile}=await build({
  absWorkingDir:root,entryPoints:['scripts/inspection/prop-studio/main.ts'],
  bundle:true,platform:'browser',format:'iife',target:['es2022','safari17','chrome118'],
  charset:'utf8',minify:true,legalComments:'external',metafile:true,write:false,
  supported:{'inline-script':true},outfile:'prop-studio.js'
})
const js=outputFiles.find(x=>x.path.endsWith('.js')).text
if(Object.values(metafile.outputs).some(o=>o.imports.length)||/<\/script/i.test(js))
  throw Error('脚本必须全部内联')
const licenses=[
  ['three','Three.js 与 OrbitControls'],
  ['lucide','Lucide 与 Feather 图标'],
  ['zod','Zod'],
  ['@dimforge/rapier3d-compat','Rapier 3D · Dimforge / Sébastien Crozet','content/campus/Apache-2.0.txt']
]
const notice=['五山引擎 · 道具工坊',await read('content/campus/LICENSE-MIT')]
for(const [pkg,title,file] of licenses){
  const base='node_modules/'+pkg
  const {version,license}=JSON.parse(await read(base+'/package.json'))
  notice.push(title+' '+version+' · '+license,await read(file??base+'/LICENSE'))
}
notice.push(...outputFiles.filter(x=>x.path.endsWith('.LEGAL.txt')).map(x=>x.text))
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const hash=s=>'sha256-'+createHash('sha256').update(s).digest('base64')
const css=(await local('style.css')).replace(/\r\n?/g,'\n')
const html=(await local('shell.html')).replace('STYLE-HASH',hash(css)).replace('SCRIPT-HASH',hash(js))
  .replace('/*CSS*/',()=>css)
  .replace('<!--NOTICE-->',()=>escape(notice.join('\n\n')))
  .replace('<!--APP-->',()=>'<script>'+js+'</script>')
await mkdir(dirname(output),{recursive:true})
await writeFile(output,html)
console.log(output+' · '+Math.ceil(Buffer.byteLength(html)/1024)+' KiB')
