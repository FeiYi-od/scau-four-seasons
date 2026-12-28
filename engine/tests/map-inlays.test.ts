// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {buildPlan,survey} from '../scripts/inspection/ground-survey/inlays'
import {seatInlays} from '../src/view/grounds/inlays'
import plan from '../src/view/grounds/inlays.json'

const sample=survey()
const {atlas,block}=sample
const current=buildPlan(sample)
test('inlays / compile from the installed surfaces, retain page, face, ink and unrelated geometry',()=>{
  assert.deepEqual(current,plan)
  const counts=[0,0,0,0]
  let lip=0,stripes=0,ends=0
  for(const [page,chunks] of Object.entries(current.pieces))for(const [part,item] of Object.entries(chunks)){
    const b=block(page,+part),raw=b.p.slice(),swatch=b.ink.slice()
    const apply=(source:Pick<typeof atlas,'geometry'|'layers'>)=>seatInlays(source,page,b.chunk,b.fragment,b.part,b.p,b.ink)
    apply({...atlas,layers:[]})
    apply({...atlas,geometry:{...atlas.geometry,sha256:'0'.repeat(64)}})
    assert.deepEqual(b.p,raw)
    assert.throws(()=>seatInlays(atlas,page,b.chunk,b.fragment+1,b.part,b.p,b.ink),/Stale/)
    const selected=new Set<number>()
    const runs=item.joints??[]
    for(let k=0;k<runs.length;k+=2)for(let i=runs[k];i<runs[k+1];i++)selected.add(i)
    for(const [i] of [...item.returns??[],...item.lines??[]])selected.add(Math.abs(i))
    if(item.cheek)for(const i of [item.cheek[0],item.cheek[0]+1])selected.add(i)
    apply(atlas)
    assert.deepEqual(b.ink,swatch)
    for(let i=0;i<b.count;i++){
      const a=9*i
      if(!selected.has(i)){
        for(let j=a;j<a+9;j++)assert.equal(b.p[j],raw[j])
        continue
      }
      const {rgb,code,points}=b.face(i)
      const ys=points.map(p=>p[1])
      if(item.returns){
        assert.equal(code,86)
        assert.ok(Math.abs(Math.min(...ys)-6.62)<1e-6&&Math.abs(Math.max(...ys)-6.642)<1e-6)
        const width=Math.max(...points.map(([x,,z])=>Math.hypot(x-points[0][0],z-points[0][2])))
        assert.ok(width>.09&&width<.103)
        lip++
      }else if(item.lines){
        for(let j=a;j<a+9;j+=3)assert.ok(b.p[j]===raw[j]&&b.p[j+2]===raw[j+2])
        stripes++
      }else if(item.cheek){
        assert.equal(rgb,0xa19f97)
        assert.equal(code,40)
        for(let j=a+1;j<a+9;j+=3)assert.equal(b.p[j],raw[j])
        ends++
      }else{
        assert.equal(code,0)
        const style=[0x918779,0x8c8679,0x675f52,0x837c6f].indexOf(rgb)
        counts[style]++
        const top=Math.max(...ys)*1000
        const [h,x,z,u,v]=plan.fronts.reduce((r,s)=>Math.abs(r[0]-top)<Math.abs(s[0]-top)?r:s)
        const offsets=points.map(([px,,pz])=>((px*1000-x)*(z-v)+(pz*1000-z)*(u-x))/Math.hypot(u-x,v-z))
        if(style===3){
          for(const d of offsets)assert.ok(d< -15||d>1.6&&d<=2)
          for(const y of ys)assert.ok(Math.min(Math.abs(y*1000-h-2),Math.abs(y*1000-h+22))<.001)
        }else if(style===2){
          for(const d of offsets)assert.ok(d>.64&&d<1.36)
        }else{
          assert.ok(top-h>.99&&top-h<2.01)
          for(let j=a;j<a+9;j+=3)assert.ok(b.p[j]===raw[j]&&b.p[j+2]===raw[j+2])
        }
      }
    }
  }
  assert.deepEqual(counts,[198,5214,5214,396])
  assert.equal(lip,160)
  assert.equal(stripes,22)
  assert.equal(ends,2)
})

test('inlays / faculty east granite meets the landing corner without crossing the wall or losing the nose',()=>{
  const b=block('70333494854c8a61',0),wall=block('9b6281fdb8939ffd',11)
  const [a,inner]=b.face(199).points,[c,d]=wall.face(2029).points
  const front=block('6ea8d6606e62b5c0',29).face(241).points
  const length=Math.hypot(d[0]-c[0],d[2]-c[2])
  const span=([x,,z]:number[])=>((x-c[0])*(d[0]-c[0])+(z-c[2])*(d[2]-c[2]))/length
  assert.ok(span(inner)>.29&&span(a)<-.028)
  const apply=()=>seatInlays(atlas,b.page,b.chunk,b.fragment,b.part,b.p,b.ink)
  const raw=b.p.slice()
  b.ink[200*12+11]++
  assert.throws(apply,/Stale granite/)
  b.ink[200*12+11]--
  assert.deepEqual(b.p,raw)
  b.p[200*9+8]++
  assert.throws(apply,/Stale granite/)
  b.p[200*9+8]--
  assert.deepEqual(b.p,raw)
  apply()
  const proj=(p:number[])=>p.map(v=>Math.round(v*1000))
  const bottom=[c[0],a[1],c[2]],top=[c[0],front[2][1],c[2]]
  const pair=[...b.face(199).points,...b.face(200).points]
  assert.deepEqual(pair.map(proj),[front[1],bottom,top,front[1],top,front[2]].map(proj))
  assert.ok(pair.every(p=>span(p)<=1e-9))
  assert.ok(Math.abs(Math.hypot(a[0]-c[0],a[2]-c[2])-.029)<1e-6)
})

test('inlays / all southwest crossing stripes clear both asphalt panels along their whole length',()=>{
  const page='0a59eb1b7d8a6df2',b=block(page,9),road=block('1b6cd0250ce9248a',8)
  seatInlays(atlas,page,b.chunk,b.fragment,b.part,b.p,b.ink)
  const hosts=[1090,1091].map(i=>road.face(i).points)
  const visited=new Set<number>()
  for(let i=1757;i<=1778;i++){
    const tri=b.face(i).points
    for(let j=0;j<3;j++){
      const a=tri[j],c=tri[(j+1)%3]
      for(let k=0;k<=32;k++){
        const [x,y,z]=a.map((p,h)=>p+(c[h]-p)*k/32)
        const panel=hosts.findIndex(([[px,py,pz],[qx,qy,qz],[rx,ry,rz]])=>{
          const det=(qx-px)*(rz-pz)-(rx-px)*(qz-pz)
          const s=((x-px)*(rz-pz)-(rx-px)*(z-pz))/det
          const t=((qx-px)*(z-pz)-(x-px)*(qz-pz))/det
          if(s<0||t<0||s+t>1)return false
          const gap=y-(py+s*(qy-py)+t*(ry-py))
          assert.ok(gap>.005&&gap<.007)
          return true
        })
        assert.ok(panel>=0)
        visited.add(panel)
      }
    }
  }
  assert.equal(visited.size,2)
})
