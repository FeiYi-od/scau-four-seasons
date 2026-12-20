// SPDX-License-Identifier: MIT
// Re-run from a clean checkout with tsx scripts/campus/fixtures.ts --check.
// Read the same quantised scene pages the browser receives. No .blend,
// unbatched instance metadata or external model path is needed for this step.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {strict as assert} from 'node:assert'
import survey from './fixtures.xiyuan.json'
import {surveyFaces} from './triangles'
import {bindFixtures,type FixtureTarget} from '../../src/content/fixtures'
import type {Part} from '../../src/content/parts'
import {PackSchema,type Vec} from '../../src/content/schema'
import {forward,right,vadd,wave} from '../../src/kernel/math'

const path='content/packs/campus.fixtures.json'
const inventory='content/campus/fixtures.json'
const offsets=[{id:'left',x:-.30},{id:'right',x:.30}]
export function targets(includeGaps=false){
  const {translation:[tx,ty,tz],angle,scale}=survey.placement
  const c=scale*Math.cos(angle),s=scale*Math.sin(angle)
  const anchors:FixtureTarget[]=[]
  for(const g of survey.groups){
    const [x,y,h]=g.p
    const base:Vec=[tx+x*c-y*s,tz+h-6.13,-ty-x*s-y*c]
    const yaw=angle+g.yaw,floor=Math.round(base[1]*100)/100
    const prefix='xy.picnic.'+g.id,name='西园三楼 · '+g.name
    anchors.push({id:prefix+'.table',name,top:vadd(base,[0,.751,0]),yaw,floor,width:g.width,depth:.746})
    const known=[...g.open,...(g.gaps??[]).map(gap=>gap.slot)].sort()
    assert.deepEqual(known,['a.left','a.right','b.left','b.right'],prefix+': missing or repeated seat decision')
    for(const side of [-1,1]){
      const id=prefix+(side<0?'.a':'.b'),dock=vadd(base,forward(yaw),side*.725)
      anchors.push({id,name:name+(side<0?' A 面长凳':' B 面长凳'),
        top:vadd(dock,[0,.456,0]),yaw:wave(yaw+(side<0?Math.PI:0)),floor,
        width:g.width-.128,depth:.278,slots:offsets.filter(s=>includeGaps||g.open.includes((side<0?'a.':'b.')+s.id))})
    }
  }
  return anchors
}

export function visibleSurfaces(anchors:FixtureTarget[]){
  return surveyFaces(([,,,,x0,y0,z0,x1,y1,z1])=>{
    const near=anchors.filter(({top:[u,h,v]})=>u>=x0-1&&u<=x1+1&&v>=z0-1&&v<=z1+1&&h>=y0&&h<=y1)
    if(!near.length)return
    return (x,y,z)=>near.some(({top:[u,h,v]})=>Math.abs(y-h)<.017&&Math.abs(x-u)<1&&Math.abs(z-v)<1)
  })
}

export function buildFixtures(){
  const anchors=targets(),faces=visibleSurfaces(anchors)
  const {entities,evidence}=bindFixtures(anchors,faces)
  const pack=PackSchema.parse({schema:1,id:'campus.fixtures',map:'campus',title:'西园三楼 · 既有桌凳接触与座位',entities})
  // One actual source instance per table group. Its two benches are
  // physical children and their left/right places are logical slots.
  const parts:Part[]=[]
  for(const g of survey.groups){
    const prefix='xy.picnic.'+g.id
    const source=survey.source+'@'+survey.instancesSha256+'#'+g.index
    for(const key of ['table','a','b']){
      const host=prefix+'.'+key,e=entities.find(t=>t.id===host)!,bound=evidence.find(t=>t.id===host)!
      const render={source,node:'picnic',pieces:bound.sources}
      if(key==='table'){
        parts.push({id:host,host,name:e.name,kind:'solid',render:{...render,instance:g.index}})
        continue
      }
      for(const slot of offsets){
        const suffix=key+'.'+slot.id,id=prefix+'.'+suffix
        const gap=g.gaps?.find(row=>row.slot===suffix)
        parts.push({id,host,name:e.name+(slot.x<0?' · 左':' · 右'),kind:'seat',render,
          p:vadd(bound.top,right(e.yaw??0),slot.x),
          ...(gap?{reason:gap.reason,obstacle:gap.obstacle}:{slots:[id]})})
      }
    }
  }
  return {pack,evidence,parts}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {pack,evidence,parts}=buildFixtures()
  if(process.argv.includes('--write')){
    writeFileSync(path,JSON.stringify(pack,null,2)+'\n')
    writeFileSync(inventory,'[\n'+parts.map(row=>JSON.stringify(row)).join(',\n')+'\n]\n')
  }else{
    assert.deepEqual(JSON.parse(readFileSync(path,'utf8')),pack)
    assert.deepEqual(JSON.parse(readFileSync(inventory,'utf8')),parts)
  }
  console.table(evidence.map(({id,top,width,depth,coverage,triangles})=>({id,y:top[1],width,depth,coverage,triangles})))
}
