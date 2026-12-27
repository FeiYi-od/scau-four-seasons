// SPDX-License-Identifier: MIT
// node --import tsx scripts/inspection/sitefit/bakeRoadWelds.ts [NEW.json [plans.json]]
// Optional scope from roadJointSurvey.ts. Only its reviewed frame addresses
// are inputs. Never reuse its axes, stations, heights or cached projection.
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {compileAtlas} from '../../../src/content/compileAtlas'
import type {Atlas,SurfaceData} from '../../../src/content/surface'
import {SpatialPages,type Block,type PageRef} from '../../../src/adapters/mapGeometryPages'
import {groundProjection} from '../../../src/adapters/mapGroundProjection'
import {activeRoads} from '../../../src/view/roads'
import {RoadOverlay} from '../../../src/view/roadOverlay'
import {composeWelds,weldFrames,weldStamp,type WeldFrame,type WeldScope} from '../../../src/view/grounds/roadWelds'
import built from '../../../src/view/grounds/roadWelds.json'
import {roadJoints} from './roadJoints'
import {closedEdges} from './roadJointSurvey'

type Address=Pick<WeldFrame,'page'|'chunk'|'colour'>
const xz=(p:number[])=>p[0]+','+p[2]
const xyz=(b:Block,p:Int16Array,i:number)=>[0,1,2].map(k=>Math.round((b.part[1+k]+p[i+k]*b.part[4])*2000))
const byAddress=(a:Address,b:Address)=>a.page<b.page?-1:a.page>b.page?1:a.chunk-b.chunk

export function bakeRoadWelds(atlas:Atlas,s:SurfaceData,approved:Address[]=built.frames,root='.'){
  const pages=new SpatialPages(atlas,root),geometry=atlas.geometry.sha256
  const active=activeRoads(atlas),frames:WeldFrame[]=[],affected=new Set<string>(),refs=new Set<PageRef>()
  const legacy=new RoadOverlay(geometry,{geometry,chunks:active})
  for(const {page,chunk,colour} of [...approved].sort(byAddress)){
    assert.equal(colour,'797b7705','Only asphalt has been qualified')
    const owner=active.find(c=>c.page===page&&c.chunk===chunk)
    const b=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    const [,x,,z,q]=b.part,frame=b.part.slice(0,5)
    // The full signed Int16 extent, not a radius around one witness face.
    const blocks=pages.near(x,z,32768*q+.005).filter(r=>r.level===0).flatMap(r=>pages.blocks(r))
    const ties=roadJoints(s,blocks,owner??{page,chunk,frame,covers:[],marks:[]},parseInt(colour,16))
    assert(ties.length,'No eligible full fan in '+page+'/'+chunk)
    frames.push({page,chunk,colour,frame,ties})
    for(const [i,old,next] of ties){
      assert.equal(i%3,1)
      assert.equal(Math.abs(next-old),1)
      const v=xyz(b,b.position,i-1)
      affected.add(xz(v))
      for(const r of pages.near(v[0]/2000,v[2]/2000,.005))refs.add(r)
    }
  }
  const chunks=weldFrames(frames),expected=new RoadOverlay(geometry,{geometry,chunks})
  const combined=new RoadOverlay(geometry,{geometry,chunks:composeWelds(active,frames)})
  const owners:WeldScope['owners']=[],probes=new Map<string,number[]>()
  const edges=new Map<string,string[]>(),seen=new Set<string>(),tested=new Set<string>()
  let corners=0,faces=0
  for(const ref of refs){
    const page=ref.page,before=groundProjection(atlas,s,ref.bounds,legacy)
    const trial=groundProjection(atlas,s,ref.bounds,combined)
    for(const b of pages.blocks(ref)){
      const {chunk,fragment,part}=b
      if(part[5]||!(b.ink instanceof Uint8Array)){
        for(let i=0;i<b.position.length;i+=3)assert(!affected.has(xz(xyz(b,b.position,i))),'Textured neighbour')
        continue
      }
      const a=before(chunk,fragment,part,b.position.slice(),b.ink.slice())
      const c=trial(chunk,fragment,part,b.position.slice(),b.ink.slice())
      expected.stitch(page,chunk,part,a.position.subarray(0,9*part[0]))
      assert.deepEqual(c,a,'Unexpected transformation, split, colour or source change '+page+'/'+chunk)
      const ids:number[]=[]
      for(let i=0;i<c.position.length;i+=9){
        const v=[0,3,6].map(k=>xyz(b,c.position,i+k))
        const hits=v.filter(p=>affected.has(xz(p)))
        if(!hits.length)continue
        assert(!ref.level&&i<part[0]*9,'Non-native or far neighbour')
        assert(!s.layers?.elevation?.component(page,fragment+i/9),'Building ownership')
        ids.push(i/9)
        corners+=hits.length
        faces++
        for(let j=0;j<3;j++){
          const u=v[j],w=v[(j+1)%3],k=i*4/3+4*j
          assert.equal(Buffer.from(c.ink.subarray(k,k+4)).toString('hex'),'797b7705')
          if(!affected.has(xz(u))&&!affected.has(xz(w)))continue
          if(affected.has(xz(u)))seen.add(xz(u))
          const key=xz(u)+'/'+xz(w)
          edges.set(key,[...edges.get(key)??[],u.join()+'/'+w.join()])
          for(const p of [u,w]){
            const [x,y,z]=p.map(k=>k/2000),levels=s.levels(x,z)
            assert(levels.length===1&&levels[0].id.startsWith('surface.ground.')&&
              Math.abs(levels[0].y-y)<=.006&&!s.isWet(x,z)&&!s.roads?.bridge(x,z)&&
              !s.roads?.crossingAt(x,z)&&!s.roads?.nearDeck(x,z),'Protected or unsupported surface')
            probes.set(xz(p),[p[0],p[2]])
          }
        }
      }
      if(ids.length){
        owners.push({page,chunk,fragment,faces:ids})
        tested.add(page)
      }
    }
  }
  assert.deepEqual(seen,affected)
  assert(closedEdges(edges),'Incomplete or ambiguous reverse edge')
  const scope:WeldScope={frames,owners,probes:[...probes.values()],pages:[...tested].sort()}
  const plan={...scope,stamp:weldStamp(s,scope,active)}
  return {plan,stats:{corners,faces,edges:edges.size/2,stations:affected.size,
    checked:[0,1,2].map(level=>[...refs].filter(r=>r.level===level).length)}}
}

/** A quantisation tie belongs to the source course. Both the independent
 * bed before relief and the assembled one must accept exactly the same
 * fan. Never compare a bare road to a welded road in a reserved district. */
export function bakeRoadStages(approved:Address[]=built.frames,root='.'){
  const file='content/campus/atlas.json',raw=JSON.parse(readFileSync(resolve(root,file),'utf8')) as Atlas
  const {meta,surface}=compileAtlas(file,root)
  const installed=bakeRoadWelds(meta,surface,approved,root)
  assert(surface.layers?.relief?.file)
  assert.deepEqual(raw.layers?.pop(),surface.layers.relief.file,'Expected a final survey layer')
  const temp=mkdtempSync(join(process.env.WUSHAN_SCRATCH??tmpdir(),'road-stages-'))
  try{
    const parent=join(temp,'source.json')
    writeFileSync(parent,JSON.stringify(raw),{flag:'wx'})
    const source=compileAtlas(parent,root)
    assert(!source.surface.layers?.relief)
    const bare=bakeRoadWelds(source.meta,source.surface,approved,root)
    const {stamp:sourceStamp,...a}=bare.plan,{stamp,...b}=installed.plan
    assert.deepEqual(a,b,'Source and fitted street do not own the same fan')
    assert.deepEqual(bare.stats,installed.stats)
    return {plan:{...b,stamp,sourceStamp},stats:installed.stats}
  }finally{
    rmSync(temp,{recursive:true,force:true})
  }
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [output,from]=process.argv.slice(2)
  if(from)assert(output)
  const proposal=from?JSON.parse(readFileSync(from,'utf8')):undefined
  if(proposal)assert(proposal.geometry===JSON.parse(readFileSync('content/campus/atlas.json','utf8')).geometry.sha256&&proposal.plans?.length,'Wrong source geometry')
  const {plan,stats}=bakeRoadStages(proposal?.plans)
  if(output)writeFileSync(output,JSON.stringify(plan)+'\n',{flag:'wx'})
  else assert.deepEqual(plan,built)
  console.log(stats,plan.frames.length,'frames,',plan.frames.reduce((n,r)=>n+r.ties.length,0),'axes, stamp',plan.stamp)
}
