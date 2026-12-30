// SPDX-License-Identifier: MIT
// node scripts/atelier/build.mjs [local/atelier/index.html]
import {build} from 'esbuild'
import {register} from 'tsx/esm/api'
import {createHash} from 'node:crypto'
import {lstat,mkdir,readFile,writeFile} from 'node:fs/promises'
import {dirname,extname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {gunzipSync} from 'node:zlib'

const root=fileURLToPath(new URL('../../',import.meta.url))
const output=process.argv[2]?resolve(process.argv[2]):resolve(root,'local/atelier/index.html')
if(process.argv.length>3||extname(output).toLowerCase()!=='.html')throw Error('请给出一个 .html 文件路径')
if(await lstat(output).catch(error=>{if(error.code!=='ENOENT')throw error}))
  throw Error('文件已存在，请另选一个名称。'+output)
const read=(path,encoding='utf8')=>readFile(resolve(root,path),encoding)
const sha=(data,format='hex')=>createHash('sha256').update(data).digest(format)
const unregister=register()
const {isPortraitPatch,resolvePortrait}=await import('../../src/content/portrait.ts')
const {residentKit}=await import('../../src/view/courtKit.ts')
const {readCage}=await import('../../src/view/atelier/cage.ts')
unregister()

// Only the two public, licensed runtime meshes and the appearance fields.
// A local wardrobe, imported body or a gameplay pack must never be bundled.
const player=await read('public/models/player.bin.gz',null),cage=await read('public/models/atelier.bin.gz',null)
const body=gunzipSync(player,{maxOutputLength:488017})
if(sha(body)!=='9192bb77a1bfc3b369709e4c9930bab1934cbd3185d32b739f634c916e98bf87')
  throw Error('角色身体与已核对来源的基础模型不一致')
const geometry=gunzipSync(cage,{maxOutputLength:3*1024*1024})
readCage(geometry.buffer.slice(geometry.byteOffset,geometry.byteOffset+geometry.byteLength))
const people=JSON.parse(await read('content/packs/campus.people.json')).entities
const roster=people.filter(e=>e.resident).map(({id,name,resident:r})=>{
  const authored=r.appearance
  if(!/^town\.[a-z0-9_-]+$/.test(id)||typeof name!=='string'||!name||!isPortraitPatch(authored))
    throw Error('人物资料不完整。'+id)
  return {id,name,authored,appearance:resolvePortrait(authored),overlay:null,outfit:residentKit({outfit:r.outfit,face:r.face},true)}
})
if(roster.length!==12||new Set(roster.map(r=>r.id)).size!==roster.length)throw Error('工坊需要十二位不同的校园角色')

const {outputFiles,metafile}=await build({
  absWorkingDir:root,entryPoints:['scripts/atelier/main.ts'],
  bundle:true,platform:'browser',format:'iife',target:['es2022','safari17','chrome118'],
  charset:'utf8',minify:true,legalComments:'external',metafile:true,write:false,
  supported:{'inline-script':true},outfile:'atelier.js'
})
const js=outputFiles.find(x=>x.path.endsWith('.js')).text
if(Object.values(metafile.outputs).some(o=>o.imports.length)||/<\/script/i.test(js)||
   outputFiles.some(x=>!x.path.endsWith('.js')&&!x.path.endsWith('.LEGAL.txt')))
  throw Error('有未内联的工坊依赖')
const notice=[
  '五山引擎 · 人物工坊',
  '人体原始网格由 Mint 提供，Young Man in White T-Shirt，CC0 1.0。\nhttps://mint.gg/free-3d-models/young-man-in-white-t-shirt',
  '头部原始拓扑与人体目标参数来自 MakeHuman Community，CC0 1.0。\nhttps://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.ASSETS.md',
  '人物动作 · Quaternius Universal Animation Library 1 / 2 · CC0 1.0',
  'https://quaternius.com/packs/universalanimationlibrary.html',
  'https://quaternius.com/packs/universalanimationlibrary2.html',
  'https://creativecommons.org/publicdomain/zero/1.0/',
  'The 100STYLE Dataset — Ian Mason, Sebastian Starke, Taku Komura · CC BY 4.0',
  'https://www.ianxmason.com/100style/',
  'HOLD — RAI Institute & Boston Dynamics · CC BY 4.0',
  'https://github.com/rai-opensource/hold',
  'https://creativecommons.org/licenses/by/4.0/',
  '五山引擎对动作选段、重定向、重采样、镜像、循环衔接，调整朝向、手臂姿态与足底接触。动作数据保留各自的许可。',
  '五山引擎项目重新雕刻网格，创作发型、肤色、五官与衣装。美术原稿在项目内使用 ImageGen 生成。',
  'SHA-256 (uncompressed)\nplayer.bin  '+sha(body)+'\natelier.bin '+sha(geometry),
  await read('content/campus/LICENSE-MIT')
]
const packages=new Set(Object.keys(metafile.inputs).flatMap(path=>{
  const key=path.split('node_modules/').at(-1)
  if(key===path)return []
  return [key.split('/').slice(0,key.startsWith('@')?2:1).join('/')]
}))
for(const pkg of [...packages].sort()){
  const base='node_modules/'+pkg
  const {version,license}=JSON.parse(await read(base+'/package.json'))
  notice.push(pkg+' '+version+' · '+license,await read(base+'/LICENSE'))
}
notice.push(...outputFiles.filter(f=>f.path.endsWith('.LEGAL.txt')).map(f=>f.text))
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const preview=process.env.WUSHAN_PREVIEW||''
if(!['','motion','crouch.shallow','crouch.deep'].includes(preview))throw Error('未知的工坊预览入口')
const payload=JSON.stringify({preview,player:player.toString('base64'),cage:cage.toString('base64'),roster}).replaceAll('<','\\u003c')
const html=`<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${sha(js,'base64')}'; style-src 'unsafe-inline'; img-src data: blob:; connect-src blob:; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>人物工坊 · 五山引擎</title>
<link rel="icon" href="data:,">
<style>body{margin:0;background:#f6f4ed;color:#193d36;font:16px/1.7 system-ui}#loading{padding:20vh 8vw;text-align:center}#credits{max-width:72ch;margin:auto;padding:5vw;white-space:pre-wrap;overflow-wrap:anywhere}</style>
<body>
<div id="loading" role="status">正在准备人物工坊…</div>
<pre id="credits" hidden>${escape(notice.join('\n\n'))}</pre>
<script id="bundle" type="application/json">${payload}</script>
<script>${js}</script>
</body></html>`
await mkdir(dirname(output),{recursive:true})
await writeFile(output,html,{flag:'wx'})
console.log(output+' · '+roster.length+' 位角色 · '+Math.ceil(Buffer.byteLength(html)/1024)+' KiB')
