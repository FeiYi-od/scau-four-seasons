// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {roadJoints} from '../scripts/inspection/sitefit/roadJoints'
import {groundProjection} from '../src/adapters/mapGroundProjection'
import {SpatialPages,type Block} from '../src/adapters/mapGeometryPages'
import {compileAtlas} from '../src/content/compileAtlas'
import {eastRoadJoints} from '../src/view/grounds/eastRoadJoints'
import {roadParcels,roadSurfaces} from '../src/view/roads'
import {RoadOverlay} from '../src/view/roadOverlay'

const {meta,surface}=compileAtlas('content/campus/atlas.json'),pages=new SpatialPages(meta,'.')
const parcel=roadParcels.find(r=>r.id==='eastapproach')!
const frame=parcel.chunks.find(r=>r.page==='48a86ba74b82e287'&&r.chunk===4)!
const {page,chunk}=frame
const blocks=pages.near(790,495,33).filter(r=>r.level===0).flatMap(r=>pages.blocks(r))
const fine=blocks.find(b=>b.ref.page===page&&b.chunk===chunk)!
const coarse=blocks.find(b=>b.ref.page===page&&b.chunk===2)!
const compiled=eastRoadJoints(frame)
const ties=compiled.ties!

test('Road joints / recover both lips from complete, differently quantised native fans',()=>{
  assert.deepEqual(roadJoints(surface,blocks,frame),ties)
  assert.deepEqual(roadJoints(surface,blocks.slice().reverse(),frame),ties)
  assert.equal(frame.ties,undefined)
  assert.equal(ties.length,12)
  assert.equal(new Set(ties.map(([i])=>Math.floor(i/9))).size,10)
  const pos=fine.position.slice()
  const overlay=new RoadOverlay(parcel.geometry,{geometry:parcel.geometry,chunks:[compiled]})
  overlay.stitch(page,chunk,fine.part,pos)
  const xyz=(b:Block,i:number,p=b.position)=>[0,1,2].map(k=>Math.round((b.part[1+k]+p[i+k]*b.part[4])*2000))
  const other=new Set(Array.from({length:coarse.part[0]*3},(_,j)=>xyz(coarse,3*j).join()))
  const stations=new Set<string>()
  for(const [i,old,next] of ties){
    assert.equal(i%3,1)
    assert.equal(Math.abs(next-old),1)
    const point=xyz(fine,i-1,pos).join()
    assert(other.has(point))
    stations.add(point)
  }
  assert.equal(stations.size,4)
  assert.equal(overlay.reserve(page),new RoadOverlay(parcel.geometry,{geometry:parcel.geometry,chunks:[frame]}).reserve(page))
  const stale=fine.position.slice()
  stale[ties.at(-1)![0]]++
  const before=stale.slice()
  assert.throws(()=>overlay.stitch(page,chunk,fine.part,stale),/Stale road seam/)
  assert.deepEqual(stale,before)
})

test('Road joints / leave a connected chain alone when any ring lacks a unique level or owner',()=>{
  const testRing=(edit:(b:Block)=>void)=>{
    const b={...coarse,position:coarse.position.slice(),ink:coarse.ink.slice()}
    edit(b)
    const rows=roadJoints(surface,blocks.map(q=>q===coarse?b:q),frame)
    assert.deepEqual(rows,ties.slice(0,2)) // isolated west pair survives
  }
  testRing(b=>{b.position[490*9]++}) // no longer an exact reverse edge
  testRing(b=>{b.position[490*9+1]+=8;b.position[579*9+4]+=8}) // genuine different height
  testRing(b=>{b.ink[490*12]++})
  assert.deepEqual(roadJoints(surface,blocks,{...frame,marks:[[172]]}),ties.slice(0,2))
  assert.deepEqual(roadJoints(surface,[...blocks,coarse],frame),[])
  assert.deepEqual(roadJoints(surface,blocks.map(b=>b===coarse?
    {...b,part:[b.part[0],b.part[1]+.0001,...b.part.slice(2)] as Block['part']}:b),frame),[])
  for(const method of ['bridge','nearDeck']){
    const roads=Object.assign(Object.create(surface.roads!),{[method]:()=>true})
    assert.deepEqual(roadJoints({height:surface.height.bind(surface),isWet:()=>false,roads},blocks,frame),[])
  }
  assert.deepEqual(roadJoints({height:()=>0,isWet:()=>false},blocks,frame),[])
  assert.deepEqual(roadJoints({height:surface.height.bind(surface),isWet:()=>true},blocks,frame),[])
})

test('Road joints / the installed mesh closes six edges and preserves every touched face address',()=>{
  const project=groundProjection(meta,surface,fine.ref.bounds)
  const keys=new Map<number,Set<number>>([[2,new Set([442,446,490,570,578,579])],
    [4,new Set(ties.map(([i])=>Math.floor(i/9)))]])
  const edges=new Map<string,number[][]>()
  for(const b of pages.blocks(fine.ref)){
    if(b.part[5]!==0||!(b.ink instanceof Uint8Array))continue
    const installed=project(b.chunk,b.fragment,b.part,b.position.slice(),b.ink.slice())
    const [n,x,y,z,q]=b.part
    const expected=b.position.slice()
    if(b===fine)for(const [i,,next] of ties)expected[i]=next
    for(const i of keys.get(b.chunk)??[]){
      assert(i<n&&!installed.parents?.includes(i))
      assert.deepEqual(installed.position.slice(i*9,i*9+9),expected.slice(i*9,i*9+9))
      assert.deepEqual(installed.ink.slice(i*12,i*12+12),b.ink.slice(i*12,i*12+12))
      for(let j=0;j<3;j++){
        const a=i*9+j*3,d=i*9+(j+1)%3*3
        const xz=(k:number)=>[Math.round((x+expected[k]*q)*2000),Math.round((z+expected[k+2]*q)*2000)].join()
        const h=(k:number,p:Int16Array)=>Math.round((y+p[k+1]*q)*2000)
        const key=b===fine?xz(d)+'/'+xz(a):xz(a)+'/'+xz(d)
        const [u,v]=b===fine?[d,a]:[a,d]
        const row=[h(u,b.position),h(v,b.position),h(u,installed.position),h(v,installed.position)]
        edges.set(key,[...edges.get(key)??[],row])
      }
    }
  }
  const seams=[...edges.values()].filter(rows=>rows.length===2)
  assert.equal(seams.length,6)
  for(const [a,b] of seams){
    assert.notDeepEqual(a.slice(0,2),b.slice(0,2))
    assert.deepEqual(a.slice(2),b.slice(2))
  }
  for(const path of Object.keys(parcel.layers)){
    const off=roadSurfaces({...meta,layers:meta.layers!.filter(l=>l.path!==path)})
    const p=fine.position.slice()
    off.stitch(page,chunk,fine.part,p)
    assert.deepEqual(p,fine.position)
  }
  assert.equal(frame.ties,undefined)
})
