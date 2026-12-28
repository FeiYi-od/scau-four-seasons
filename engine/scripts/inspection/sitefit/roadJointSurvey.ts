// SPDX-License-Identifier: MIT
// node --import tsx scripts/inspection/sitefit/roadJointSurvey.ts sides.json NEW.json
// A read-only proposal. Never infer a weld just from a small mean opening:
// the side report can include overlapping clips, L1, and retired stretches.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {SpatialPages,type Block} from '../../../src/adapters/mapGeometryPages'
import {groundProjection} from '../../../src/adapters/mapGroundProjection'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import type {WorldDef} from '../../../src/content/schema'
import {roadParcels} from '../../../src/view/roads'
import {RoadOverlay} from '../../../src/view/roadOverlay'
import {roadJoints} from './roadJoints'

type Origin={page:string;chunk:number;face:number;side:number;band:number;ink:string;fragment:number}
type Side={origins:Origin[];meanHeight:number}
type Report={schema:number;world:string;source:string;geometry:string;summary:{sites:number};sites:Side[]}
type Group={b:Block;ink:string;axes:Map<number,number[]>}
type Plan={page:string;chunk:number;frame:number[];colour:string;ties:number[][];rows:number[];stations:number[][]}
const paints=new Set(['797b7705','aeaa9900','b5ad9900','aa947a00'])
const point=(b:Block,i:number,p=b.position)=>[0,1,2].map(k=>Math.round((b.part[1+k]+p[i+k]*b.part[4])*2000))
const address=(b:Block)=>b.ref.page+'/'+b.chunk
const xz=(p:number[])=>p[0]+','+p[2]

/** Only an inverse *whole* edge of nested native grids can nominate a
 * vertex. The same page pair may have many entirely unrelated sides. */
export function matchingAxes(fine:number[][],coarse:number[][],pitch:number){
  const axes:number[]=[]
  if(pitch!==.001&&pitch!==.0005)return axes
  for(let j=0;j<2;j++){
    const a=fine[j],b=coarse[1-j]
    if(a[0]!==b[0]||a[2]!==b[2]||Math.abs(a[1]-b[1])>2000*pitch)return []
    if(a[1]!==b[1])axes.push(j)
  }
  return axes
}

export function surveyJoints(def:WorldDef,report:Report){
  const atlas=def.atlas!,s=surfaceFor(def)!,pages=new SpatialPages(atlas,'.')
  assert(report.schema===1&&report.world===def.version&&report.source===atlas.source&&
    report.geometry===atlas.geometry.sha256&&report.summary.sites===report.sites.length,'Wrong side survey')
  const read=(r:Origin)=>{
    const b=pages.blocks(pages.locate({page:r.page,chunk:r.chunk,sourceFace:r.face}))[r.chunk]
    assert(b.ref.level===0&&b.part[0]>r.face&&r.face>=0&&b.fragment===r.fragment&&[0,1,2].includes(r.side))
    const at=[0,1].map(i=>9*r.face+3*((r.side+i)%3))
    return {b,at,q:b.part[4],xyz:at.map(i=>point(b,i))}
  }
  const groups=new Map<string,Group>()
  let pairs=0,native=0
  for(const [index,{origins,meanHeight}] of report.sites.entries()){
    if(origins.length!==2||meanHeight>.00101)continue
    const [r,t]=origins
    if(r.band||t.band||r.ink!==t.ink||!paints.has(r.ink)||r.page===t.page&&r.chunk===t.chunk)continue
    pairs++
    let a=read(r),b=read(t)
    if(a.q>b.q)[a,b]=[b,a]
    if(b.q!==2*a.q)continue
    const axes=matchingAxes(a.xyz,b.xyz,a.q)
    if(!axes.length)continue
    native++
    const key=address(a.b)+'/'+r.ink
    let g=groups.get(key)
    if(!g)groups.set(key,g={b:a.b,ink:r.ink,axes:new Map()})
    for(const j of axes){
      const at=a.at[j]+1
      g.axes.set(at,[...g.axes.get(at)??[],index])
    }
  }

  const plans:Plan[]=[],rejected:{page:string;chunk:number;reason:string}[]=[]
  for(const {b,ink,axes} of groups.values()){
    const page=b.ref.page,chunk=b.chunk,frame=b.part.slice(0,5)
    const owner=roadParcels.flatMap(p=>p.chunks).find(c=>c.page===page&&c.chunk===chunk)
    const refs=new Set([b.ref]),wanted=new Set<string>()
    for(const i of axes.keys()){
      const v=point(b,i-1)
      wanted.add(v.join())
      for(const ref of pages.near(v[0]/2000,v[2]/2000,.005))if(ref.level===0)refs.add(ref)
    }
    const blocks=[...refs].flatMap(ref=>pages.blocks(ref))
    const ties=roadJoints(s,blocks,owner??{page,chunk,frame,covers:[],marks:[]},parseInt(ink,16))
      .filter(([i])=>wanted.has(point(b,i-1).join()))
    if(!ties.length)continue

    // Rebuild every incident face through the installed overlays, not
    // just the two parents in the shortlist. Extra children participate.
    const changes=new Map(ties.map(([i,,y])=>[i,y]))
    const changed=new Set(ties.map(([i])=>xz(point(b,i-1))))
    const edges=new Map<string,string[]>()
    const add=(a:number[],d:number[])=>{
      const k=xz(a)+'/'+xz(d)
      edges.set(k,[...edges.get(k)??[],a.join()+'/'+d.join()])
    }
    let reason=''
    for(const ref of refs){
      const apply=groundProjection(atlas,s,ref.bounds)
      for(const block of pages.blocks(ref)){
        if(block.part[5]!==0||!(block.ink instanceof Uint8Array))continue
        const projected=apply(block.chunk,block.fragment,block.part,block.position.slice(),block.ink.slice())
        const p=projected.position
        if(address(block)===address(b)){
          if(ties.some(([i,old])=>p[i]!==old)){
            reason=ties.every(([i,,next])=>p[i]===next)?'already-aligned':'altered-source'
            break
          }
          for(const [i,y] of changes)p[i]=y
        }
        for(let i=0;i<p.length;i+=9){
          const v=[0,3,6].map(k=>point(block,i+k,p))
          for(let j=0;j<3;j++){
            const a=v[j],d=v[(j+1)%3]
            if(!changed.has(xz(a))&&!changed.has(xz(d)))continue
            const k=i*4/3
            if(i>=block.part[0]*9||Buffer.from(projected.ink.subarray(k,k+4)).toString('hex')!==ink)
              reason='non-native-neighbour'
            for(const [u,y,w] of [a,d]){
              const x=u/2000,z=w/2000,levels=s.levels(x,z)
              if(levels.length!==1||!levels[0].id.startsWith('surface.ground.')||
                 Math.abs(levels[0].y-y/2000)>.006||s.isWet(x,z)||s.roads?.crossingAt(x,z)||s.roads?.nearDeck(x,z))
                reason='protected-layer'
            }
            add(a,d)
          }
        }
      }
      if(reason)break
    }
    if(!reason&&!closedEdges(edges))reason='open-neighbour'
    if(reason)rejected.push({page,chunk,reason})
    else{
      const rows=[...new Set(ties.flatMap(([i])=>axes.get(i)??[]))].sort((a,b)=>a-b)
      const vertices=new Map<string,number[]>()
      for(const [i,old,next] of ties){
        const xyz=point(b,i-1).map(v=>v/2000)
        vertices.set(xyz.join(),[...xyz,Math.round((xyz[1]+(next-old)*b.part[4])*2000)/2000])
      }
      plans.push({page,chunk,frame,colour:ink,ties,rows,stations:[...vertices.values()]})
    }
  }
  verifyProjection(def,pages,plans)
  return {schema:1,world:def.version,geometry:report.geometry,pairs,native,groups:groups.size,plans,rejected}
}

// Reapply all accepted adjustments to private WSP copies before the
// installed pipeline. Any competing shift, child or colour change aborts
// the proposal. The final projection must equal the exact sparse edit.
function verifyProjection(def:WorldDef,pages:SpatialPages,plans:Plan[]){
  const atlas=def.atlas!,s=surfaceFor(def)!,geometry=atlas.geometry.sha256
  const overlay=new RoadOverlay(geometry,{geometry,chunks:plans.map(r=>({...r,marks:[],covers:[]}))})
  for(const page of new Set(plans.map(r=>r.page))){
    const ref=pages.locate({page,chunk:0,sourceFace:0})
    const raw=groundProjection(atlas,s,ref.bounds),trial=groundProjection(atlas,s,ref.bounds)
    for(const b of pages.blocks(ref)){
      if(b.part[5]||!(b.ink instanceof Uint8Array))continue
      const p=b.position.slice()
      overlay.stitch(page,b.chunk,b.part,p)
      const before=raw(b.chunk,b.fragment,b.part,b.position.slice(),b.ink.slice())
      const after=trial(b.chunk,b.fragment,b.part,p,b.ink.slice())
      const expected=before.position.slice()
      overlay.stitch(page,b.chunk,b.part,expected.subarray(0,b.part[0]*9))
      assert.deepEqual(after.position,expected)
      assert.deepEqual(after.ink,before.ink)
      assert.deepEqual(after.parents,before.parents)
    }
  }
}

export function closedEdges(edges:Map<string,string[]>){
  if(!edges.size)return false
  for(const [k,list] of edges){
    const [a,b]=k.split('/'),[left,right]=list[0].split('/')
    const other=edges.get(b+'/'+a)
    if(a===b||list.length!==1||other?.length!==1||other[0]!==right+'/'+left)return false
  }
  return true
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [input,out]=process.argv.slice(2)
  assert(out,'Expected sides.json NEW.json')
  const raw=readFileSync(input),def=compile(loadSources('campus'),'campus')
  const plan=surveyJoints(def,JSON.parse(raw.toString('utf8')))
  writeFileSync(out,JSON.stringify({...plan,sha256:createHash('sha256').update(raw).digest('hex')})+'\n',{flag:'wx'})
  console.log(plan.pairs,plan.native,plan.groups,plan.plans.length,'proposed frames,',plan.rejected.length,'held')
}
