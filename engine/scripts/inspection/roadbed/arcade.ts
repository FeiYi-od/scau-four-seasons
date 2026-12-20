// SPDX-License-Identifier: MIT
// West arcade. The road clips right against a 10-bay building. Do not
// extend the road grid under the building, which has its own basement.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {hash} from '../../../src/content/compiler'
import type {SurfaceData} from '../../../src/content/surface'
import type {Vec,WorldDef} from '../../../src/content/schema'
import {floorKind,type ArcadeFace,type ArcadeSpec} from '../../../src/content/roadArcade'
import type {SpatialPages} from '../../../src/adapters/mapGeometryPages'
import {encode} from '../ascent/encode'

const models={
  'models/xiyuan/architecture.js':'f7568aaca7669e32bd025848043b69498862bd304a180ea59e61ee975b93d6e2',
  'models/xiyuan/plan.js':'45497a42c66ddcf7b47b2d40132b40ae6d0bf15e4d4d7bf7a58464f305643106'
}
type Site={id:string;placement:{translation:Vec;angle:number;scale:number};terrain:number[][][]}
type Part='slab'|'pier'|'window'|'spandrel'|'return'
type Face={part:Part;triangle:Vec[];address:ArcadeFace;kind:'arcade'|'facade'}
const close=(x:number,y:number)=>Math.abs(x-y)<.006
export function arcadeFrame(raw:string){
  const bytes=readFileSync(join(raw,'walk.json'))
  assert.equal(hash(bytes),'5f45aced741d6c643c75f92d4648754906a18eed51895ec2b653cdc39840fcdc')
  const site=(JSON.parse(bytes.toString()).sites as Site[]).find(s=>s.id==='xy')!
  const {translation:[x0,z0,h],angle,scale}=site.placement,c=Math.cos(angle),b=Math.sin(angle)
  assert.equal(scale,1)
  const [[x,z],[u,v]]=site.terrain[0].slice(2,4).map(([a,d])=>[x0+a*c-d*b,-z0-a*b-d*c])
  const length=Math.hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length
  const local=([a,y,d]:Vec):Vec=>[(a-x)*dx+(d-z)*dz,(d-z)*dx-(a-x)*dz,y-h+6.13]
  const world=(t:number,d:number,y:number):Vec=>[x+t*dx-d*dz,h-6.13+y,z+t*dz+d*dx]
  return {site:site.id,x,z,length,local,world}
}

// Match both the dimensions and positions in buildWestArcade. Use the
// shipped, placement-adjusted WSP face, never a reconstructed AABB.
export function arcade(def:WorldDef,s:SurfaceData,raw:string,pages:SpatialPages){
  const frame=arcadeFrame(raw),faces:Face[]=[],stats={slab:0,pier:0,window:0,spandrel:0,return:0}
  const {length,world,local}=frame,[cx,,cz]=world(length/2,0,0)
  const swatches=new Set([0xc2b7ac,0xe1edf2,0xf1ece3,0x9a9f99])
  for(const ref of pages.near(cx,cz,length/2+4)){
    for(const {part:[n,x,y,z,m,mat],position:p,ink,chunk,fragment} of pages.blocks(ref)){
      if(mat!==0)continue
      for(let face=0;face<n;face++){
        const i=12*face,u=9*face,rgb=ink[i]<<16|ink[i+1]<<8|ink[i+2]
        if(ink[i+3]||!swatches.has(rgb))continue
        const v=p.slice(u,u+9)
        s.layers?.elevation?.adjust(ref.page,fragment+face,v)
        const triangle=[0,3,6].map((k):Vec=>[x+m*v[k],y+m*v[k+1],z+m*v[k+2]])
        const coords=triangle.map(local)
        const [a,d,h]=[0,1,2].map(i=>Math.min(...coords.map(v=>v[i])))
        const [b,e,k]=[0,1,2].map(i=>Math.max(...coords.map(v=>v[i])))
        if(a<-.15||b>length||d<-.04||e>3.01)continue
        let part:Part
        if(rgb===0xc2b7ac&&close(d,-.03)&&close(e,2.99)&&close(h,.04)&&close(k,.04))part='slab'
        else if(rgb===0xe1edf2&&close(b-a,.66)&&close(h,-.65)&&close(k,4.09)&&close(d,e)&&(close(d,0)||close(d,.3)))part='pier'
        else if(rgb===0xf1ece3&&close(h,-.65)&&close(k,1.247)&&close(d,e)&&(close(d,0)||close(d,.3))&&b-a>4)part='spandrel'
        else if(rgb===0x9a9f99&&close(h,1.287)&&close(k,3.983)&&close(d,.199)&&close(e,.199)&&b-a>.6)part='window'
        else if(rgb===0xe1edf2&&close(h,-.57)&&close(k,4.22)&&close(a,b)&&close(d,-.01)&&close(e,2.99))part='return'
        else continue
        if(part==='slab'){
          const [p,q,t]=triangle
          if((q[2]-p[2])*(t[0]-p[0])<(q[0]-p[0])*(t[2]-p[2]))triangle.reverse()
        }
        stats[part]++
        faces.push({part,triangle,address:[0,ref.page,chunk,fragment,face],kind:part==='slab'?'arcade':'facade'})
      }
    }
  }
  assert.deepEqual(stats,{slab:20,pier:80,window:120,spandrel:40,return:8})
  const span=Math.max(...faces.filter(q=>q.part==='slab').flatMap(f=>f.triangle.map(v=>local(v)[0])))
  const width=span/10
  assert.ok(close(width,(73-3.513-12.55)/10))
  // Merge copies of the same seam that used slightly different WSP
  // quantization frames. Only the top faces use this rule.
  const seams=new Map<string,Vec>(),depths=[-.03,2.99]
  const bayCounts=Array.from({length:10},()=>({slab:0,pier:0,window:0,spandrel:0,return:0}))
  const occupied=new Map<string,ArcadeFace[]>()
  let maxShift=0
  for(const f of faces){
    const pts=f.triangle.map(local),t=pts.reduce((n,[a])=>n+a,0)/3
    const i=Math.min(9,Math.max(0,Math.floor(t/width)))
    f.address[0]=i+1;bayCounts[i][f.part]++
    if(f.part==='slab'){
      for(const [k,[a,d]] of pts.entries()){
        const m=Math.round(a/width),key=m+'/'+Number(d>0)
        assert.ok(close(a,m*width)&&close(d,depths[Number(d>0)]))
        if(!seams.has(key))seams.set(key,f.triangle[k])
        f.triangle[k]=seams.get(key)!
        maxShift=Math.max(maxShift,Math.hypot(...local(f.triangle[k]).slice(0,2).map((v,j)=>v-pts[k][j])))
      }
      const p=f.triangle.reduce((a,v)=>a.map((b,j)=>b+v[j]/3) as Vec,[0,0,0] as Vec)
      assert.ok(!s.levels(p[0],p[2]).some(q=>Math.abs(q.y-p[1])<.08),'Existing bay support')
    }
    const tile=s.shape.tile
    const cell=(k:number)=>Math.floor(f.triangle.reduce((n,v)=>n+v[k],0)/(3*tile))
    const key=f.kind+'/'+cell(0)+'/'+cell(2)
    if(!occupied.has(key))occupied.set(key,[])
    occupied.get(key)!.push(f.address)
  }
  assert.ok(maxShift<.006&&seams.size===22)
  for(const [i,n] of bayCounts.entries())assert.deepEqual(n,{slab:2,pier:8,window:12,spandrel:4,return:i===0||i===9?4:0})
  const {rows,parts}=encode('roadbed',s.shape.tile,faces)
  const spec:ArcadeSpec={host:'317102401',faces:[...occupied.values()]}
  const proof={source:def.atlas!.source,site:frame.site,models,span,width,stats,bayCounts,maxShift,faces,rows}
  return {rows,parts,spec,proof,support:floorKind}
}
