// SPDX-License-Identifier: MIT
import {measureFlicker} from '../flicker.mjs'
import {groundProbe} from './probe.mjs'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

const [views,html,folder,...args]=process.argv.slice(2)
if(!folder)throw Error('run.mjs <views.json> <offline HTML or local URL> <new report folder> [--touch] [--sources] [--require-closed] [camera ...]')
const shots=JSON.parse(readFileSync(views,'utf8'))
const tags=new Set()
const strict=args.includes('--require-closed'),unresolved=[]
const grid=(v,max)=>Number.isInteger(v)&&v>=0&&v<max
const valid=p=>{
  if(!Array.isArray(p)||![2,5,7].includes(p.length))return false
  const [x,y,page,chunk,face,width=1344,height=840]=p
  return grid(width,1e6)&&grid(height,1e6)&&grid(x,width)&&grid(y,height)&&
    (p.length===2||/^[0-9a-f]{16}$/.test(page)&&grid(chunk,1e6)&&grid(face,1e6))
}
let checked=0
for(const [tag,id,eye,target,,,rays=[]] of shots){
  if(!Array.isArray(rays)||!rays.every(valid))
    throw Error('Invalid witness '+tag)
  if(!/^[a-z0-9][a-z0-9._-]*$/i.test(tag)||tags.has(tag)||typeof id!=='string'||
     ![eye,target].every(p=>p.length===3&&p.every(Number.isFinite))||eye[0]===target[0]&&eye[2]===target[2])
    throw Error('Invalid view '+tag)
  tags.add(tag)
}
if(existsSync(join(folder,'wobble.json')))throw Error('Use a fresh report folder')
await measureFlicker(shots,[html,folder,...args.filter(a=>a!=='--require-closed')],async(page,pose,rest)=>{
  const {width,height,focus,tick}=rest
  const {image,...report}=await page.evaluate(groundProbe,{pose,width,height,focus,tick})
  const tag=pose[0]
  writeFileSync(join(folder,tag+'.png'),Buffer.from(image.split(',')[1],'base64'),{flag:'wx'})
  console.log('ground',tag,'sky rays',report.gaps.length,'close surfaces',report.peaks.filter(p=>p.nearPair).length)
  for(const {reference,layers:[hit]} of report.rays){
    checked++
    const [,,page,chunk,face]=reference
    // The 6.55 km recess can be green. A ray through a hole can hit that
    // background instead of the sky. Only a named backdrop probe expects it.
    const tile=hit?.tile
    const wrong=page?tile?.page!==page||tile.chunk!==chunk||tile.sourceFace!==face:
      tile?.page==='f647a6b352435262'&&tile.chunk===4&&tile.sourceFace===0
    if(!hit||hit.path.includes('天空')||wrong)unresolved.push([tag,...reference])
  }
  delete rest.focus
  rest.ground={pose,...report}
})
if(checked)console.log('Reference rays',checked,'unresolved',unresolved.length)
if(strict&&(!checked||unresolved.length))throw Error('Expected closed reference rays '+JSON.stringify(unresolved))
