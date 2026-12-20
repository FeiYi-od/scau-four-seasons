// SPDX-License-Identifier: MIT
// node scripts/inspection/atelier/turnaround.mjs --out local/atelier/review --check
// Inspect local studio assets only. No web server, runtime exports or writes
// to the game asset tree. One browser context, one subject at a time.
import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {gunzipSync} from 'node:zlib'
import {build} from 'esbuild'
import {launch} from '../../chrome.mjs'

const here=fileURLToPath(new URL('.',import.meta.url))
const {values:args}=parseArgs({options:{
  root:{type:'string',default:resolve(here,'../../..')},out:{type:'string',default:'local/atelier/turnaround'},
  only:{type:'string',default:'qiao,lin,ning,jun'},check:{type:'boolean'},help:{type:'boolean'}
}})
if(args.help){
  console.log('node scripts/inspection/atelier/turnaround.mjs [--out directory] [--only qiao,lin,ning,jun] [--root repo] [--check]')
  process.exit(0)
}
const names=[...new Set(args.only.split(','))]
if(names.some(x=>!['qiao','lin','ning','jun'].includes(x)))throw Error('角色应为 qiao、lin、ning 或 jun')
const source=resolve(args.root),out=resolve(args.out)
const sha=b=>createHash('sha256').update(b).digest('hex')
const assets={}
function read(file){
  const bytes=readFileSync(join(source,file))
  assets[file]=sha(bytes)
  return bytes
}
const binary=name=>gunzipSync(read('public/models/'+name+'.bin.gz'),{maxOutputLength:12*1024*1024}).toString('base64')
const input={mesh:binary('atelier'),body:binary('player'),mapping:JSON.parse(read('art/atelier/landmarks.json'))}
const plates=names.map(name=>{
  const base='art/atelier/'+name,guide=JSON.parse(read(base+'.guides.json')),image=read(base+'.png')
  if(guide.file!==name+'.png'||sha(image)!==guide.digest)throw Error(name+' 的原画与标注版本不匹配')
  return {name,guide,sheet:image.toString('base64')}
})
const js=await build({entryPoints:[join(here,'stage.mjs')],bundle:true,format:'iife',platform:'browser',
  alias:{'@game':join(source,'src')},write:false})
const bundle=js.outputFiles[0]
const result={schema:1,panel:724,renderer:sha(bundle.contents),assets,students:[],warnings:[]}
const browser=await launch()
mkdirSync(out,{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:724,height:724}})
  const errors=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
  page.on('pageerror',e=>errors.push(e.message))
  await page.setContent('<!doctype html><body style="margin:0;cursor:none"></body>')
  await page.mouse.move(-10,-10)
  await page.addScriptTag({content:bundle.text})
  await page.evaluate(data=>window.studio(data),input)
  for(const plate of plates){
    const row=await page.evaluate(data=>window.turn(data),plate)
    if(errors.length)throw Error(errors.join('\n'))
    const {name,open,closed,poses,pictures,fiducials}=row
    for(const [camera,picture]of Object.entries(pictures)){
      writeFileSync(join(out,name+'-'+camera+'.png'),Buffer.from(picture.png.split(',')[1],'base64'))
      delete picture.png
    }
    const warn=what=>result.warnings.push(name+' · '+what)
    if(open.visible.some(x=>!x))warn('睁眼状态未能检测到双眼')
    if(closed.visible.some(x=>x>0)||closed.opening>.2)warn('闭眼后仍可见眼球或眼帘间隙超过 0.2 mm')
    const gap=Math.max(...Object.values(poses).map(p=>p.maxGapMm))
    if(gap>.05)warn('颈部缝合偏差超过 0.05 mm')
    row.reference={digest:plate.guide.digest,centres:plate.guide.centres,pixelsPerMm:plate.guide.pixelsPerMm,
      crown:plate.guide.crown,nape:plate.guide.nape}
    result.students.push(row)
    const edge=pictures.front.edges
    console.log(name,'颏底 Δy',fiducials.chinY,'px  头宽 Δ',edge.width-edge.target,
      'px  闭眼眼球',closed.visible.join('/'),'px  接缝',gap,'mm  转头需检查',poses.turn.through90,'面')
  }
}finally{await browser.close()}

const template=readFileSync(join(here,'turnaround.html'),'utf8')
const html=template.replace('<!--PACK-->',()=>JSON.stringify(result).replaceAll('<','\\u003c'))
writeFileSync(join(out,'index.html'),html)
for(const row of result.students)for(const shot of Object.values(row.pictures)){
  delete shot.web;delete shot.reference;delete shot.spans;delete shot.target
}
writeFileSync(join(out,'metrics.json'),JSON.stringify(result,null,2)+'\n')
console.log(join(out,'index.html'))
if(result.warnings.length){
  console.warn(result.warnings.join('\n'))
  if(args.check)process.exitCode=1
}
