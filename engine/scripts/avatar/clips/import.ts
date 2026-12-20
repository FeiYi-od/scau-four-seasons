// SPDX-License-Identifier: MIT
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {dirname,basename,resolve} from 'node:path'
import {parseArgs} from 'node:util'
import {loadTake} from './load'
import {bakeClip,type Options} from './bake'

const usage=`node --import tsx scripts/avatar/clips/import.ts <motion.fbx|.glb|.bvh> <new.json>
  --list                     inspect takes without writing output
  --animation NAME|INDEX     select the animation (zero-based)
  --start SEC --end SEC      trim before measuring
  --fps HZ                   output rate (default 30, range 1–120)
  --up y|z|-y|-z             up after decoding (default y)
  --metres SCALE             metres per source unit, auto-detected if omitted
  --map path.json            anatomical socket to exact source node
  --smooth SEC               centred upper-body filter, 0–0.15
  --head bind|first          use rest gaze or align the first gaze to the torso
  --ground measured|planted  infer support, or pin both soles for a stationary take
  --name NAME --license ID --credit TEXT --url SOURCE
  --report new-report.json   audit selected names, measurements and contact changes`

const string={type:'string'} as const
const {positionals:[file,output,...extra],values:v}=parseArgs({allowPositionals:true,options:{
  animation:string,start:string,end:string,fps:string,metres:string,up:string,map:string,
  smooth:string,head:string,ground:string,name:string,license:string,credit:string,url:string,report:string,
  list:{type:'boolean'},help:{type:'boolean'}
}})
if(v.help){console.log(usage);process.exit(0)}
if(!file||(!output&&!v.list)||extra.length)throw Error(usage)
const take=await loadTake(file)
if(v.list){
  console.log(JSON.stringify(take.clips.map(({name,duration,tracks},index)=>({index,name,duration,tracks:tracks.length})),null,2))
}else{
  const up=v.up??'y',ground=v.ground??'measured',head=v.head??'bind'
  if(head!=='bind'&&head!=='first')throw Error('无效头部基准')
  if(up!=='y'&&up!=='z'&&up!=='-y'&&up!=='-z')throw Error('无效向上轴')
  if(ground!=='measured'&&ground!=='planted')throw Error('无效地面模式')
  const number=(s:string|undefined)=>s===undefined?undefined:Number(s)
  const opt:Options={start:number(v.start),end:number(v.end),fps:number(v.fps),metres:number(v.metres),
    smooth:number(v.smooth),ground,head,up,name:v.name??basename(file),license:v.license,credit:v.credit,url:v.url,
    animation:v.animation&&/^\d+$/.test(v.animation)?Number(v.animation):v.animation,
    map:v.map?JSON.parse(readFileSync(v.map,'utf8')):undefined}
  if(existsSync(output)||v.report&&(existsSync(v.report)||resolve(v.report)===resolve(output)))
    throw Error('请指定未占用的输出路径')
  const {clip,report}=bakeClip(take,opt)
  const {measuredContacts,...metrics}=report
  const changes=(bits:number[])=>bits.flatMap((contact,i)=>contact===bits[i-1]?[]:
    [{frame:i,seconds:i*clip.duration/(bits.length-1),contact}])
  const audit={source:clip.source,...metrics,ground,measured:changes(measuredContacts),
    contact:changes(clip.frames.map(f=>f.contact))}
  mkdirSync(dirname(output),{recursive:true})
  if(v.report)mkdirSync(dirname(v.report),{recursive:true})
  writeFileSync(output,JSON.stringify(clip)+'\n',{flag:'wx'})
  if(v.report)writeFileSync(v.report,JSON.stringify(audit,null,2)+'\n',{flag:'wx'})
  console.log(JSON.stringify({name:clip.source.name,frames:metrics.frames,seconds:metrics.seconds,
    metres:metrics.metres,displacement:metrics.displacement,contacts:audit.contact.length,license:clip.source.license}))
}
