// SPDX-License-Identifier: MIT
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import type {Atlas} from '../content/surface'
import type {Entity,Vec} from '../content/schema'
import type {Part} from '../content/parts'

type Row=[number,number]
type Span=[page:number,chunk:number,start:number,count:number]
type Profile={id:string;kind:'stone'|'planter';center:Vec;levels:Row[];inside?:Row[];soil?:Row
  foot?:Row[];footOffsetXZ?:number[];source:{wsp:Span[];foliage?:{wsp:Span[]};blender:[string,number,number,number][]}}
type Archive={schema:number;units:string;revision:string;geometry:string;contact:string;fit:string;pages:string[];profiles:Profile[]}
const file='content/campus/gate-profiles.json'
export function gateObjects(){
  const data:Archive=JSON.parse(readFileSync(file,'utf8'))
  const atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
  const fit=createHash('sha256').update(readFileSync('src/view/gateFit.json','utf8').trimEnd()).digest('hex')
  if(data.schema!==1||data.units!=='m'||data.revision!==atlas.source||data.geometry!==atlas.geometry.sha256||
     data.contact!==atlas.contact.sha256||data.fit!==fit)throw Error('gate-profile-source')
  const entities:Entity[]=[],parts:Part[]=[],origins:Record<string,string>={}
  const fragments:NonNullable<Atlas['fragments']>={}
  for(const [i,r] of data.profiles.entries()){
    const {id,kind,center,levels}=r
    const stone=kind==='stone'
    if(stone&&(!r.foot?.length||!r.footOffsetXZ||Math.hypot(...r.footOffsetXZ)>.003))throw Error('gate-foot '+id)
    if(!stone&&(!r.inside?.length||!r.soil))throw Error('gate-rim '+id)
    // Below the seam the stone is borne by a separate turned foot.
    // On the planter the outer lip returns inwards to the soil, leaving
    // the visible shallow recess. Leaf faces identify a pot but don't block.
    const profile:Row[]=stone?[...r.foot!,...levels.filter(([h])=>h>r.foot!.at(-1)![0]+.001)]:
      [...levels,...r.inside!.filter(([h])=>h>r.soil![0]+.001),r.soil!]
    const name=(stone?'华农牌坊 · 石球 ':'华农牌坊 · 花钵 ')+id.split('.').at(-1)
    entities.push({id,name,p:center,tags:['fixture',kind],body:{mode:'fixed',shape:'lathe',sides:stone?24:32,profile,surface:'stone'}})
    const source=origins[id]=file+'#/profiles/'+i
    parts.push({id,host:id,name,kind:'solid',render:{source,node:r.source.blender[0][0],instance:r.source.blender[0][1]}})
    for(const [page,chunk,first,count] of [...r.source.wsp,...r.source.foliage?.wsp??[]]){
      const tag=data.pages[page]
      if(!tag)throw Error('gate-page '+id)
      ;(fragments[tag]??=[]).push([chunk,first,count,id])
    }
  }
  return {entities,parts,origins,fragments}
}
