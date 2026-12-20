// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readSpatialAsset} from '../src/content/compileAtlas'
import {unpack,type Atlas,type Page} from '../src/content/surface'
import {decodeFragment,type Fragment} from '../src/view/pageGeometry'
import {RoadOverlay} from '../src/view/roadOverlay'
import index from '../src/view/gateApron.json'

test('road overlay rejects overlapping or stale spans and preserves earlier split addresses',()=>{
  const q={page:'one',chunk:1,frame:[2,0,0,0,.001],covers:[],marks:[[1,0,0,1,1,2,2]]}
  const data={geometry:'abc',chunks:[q]}
  const fixture=new RoadOverlay('abc',data)
  const p=new Int16Array(36),ink=new Uint8Array(48),parents=Uint32Array.of(0)
  p.set([-5,10,-5,0,10,-5,-5,10,0],9)
  ink.fill(222,12,24)
  const part:Fragment=[2,0,0,0,.001,0]
  assert.equal(new RoadOverlay('other',data).fit('one',1,part,p,ink,parents),undefined)
  assert.throws(()=>new RoadOverlay('abc',{...data,chunks:[{...q,covers:[[1,1,-1]]}]}),/Overlapping/)
  assert.throws(()=>fixture.fit('one',1,[2,0,0,1,.001,0],p,ink,parents),/Stale/)
  const out=fixture.fit('one',1,part,p,ink,parents)!
  assert.deepEqual([...out.parents!],[0,1])
  assert.equal(out.extra,fixture.reserve('one'))
  assert.deepEqual([...out.position.slice(9,18)],[-5,0,-5,-2,1,-5,-5,1,-2])
  assert.deepEqual([...out.position.slice(18,36)],[...p.slice(18)])
  assert(out.ink.slice(48).every(v=>v===222))
})

type Triangle=number[]
function height(x:number,z:number,roads:Triangle[]){
  for(const [ax,ay,az,bx,by,bz,cx,cy,cz] of roads){
    const d=(bx-ax)*(cz-az)-(cx-ax)*(bz-az)
    if(Math.abs(d)<1e-10)continue
    const u=((x-ax)*(cz-az)-(cx-ax)*(z-az))/d
    const v=((bx-ax)*(z-az)-(x-ax)*(bz-az))/d
    if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)return ay+u*(by-ay)+v*(cy-ay)
  }
  assert.fail('No supporting asphalt at '+x+' '+z)
}

test('verified approach and crossing stay over the rendered road, keep all casting relief, move no foreign faces',()=>{
  const atlas:Atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
  const {header,data:src}=unpack<{pages:Page[]}>(readSpatialAsset(atlas.geometry))
  assert.equal(index.geometry,atlas.geometry.sha256)
  const overlay=new RoadOverlay(index.geometry,index)
  const paint:Triangle[]=[],roads:Triangle[]=[],lids=new Map<number,Triangle[]>()
  // Two independent castings share the same correction. Identify by
  // original envelope so a missing disc cannot borrow another one's top.
  const discs=[[-132.43,548,.327],[-129.348,552.17,.342],[-141.72,550.03,.306],[-123.05,523.01,.311]]
  const tops:Triangle[]=[]
  let at=0,extra=0,marked=0
  for(const row of header.pages){
    const begin=at,id=row[11]
    at+=row[10]
    if(row[4]>-120||row[7]<-149||row[6]>557||row[9]<522)continue
    const {header:chunks,data}=unpack<Fragment[]>(gunzipSync(src.subarray(begin,at)))
    let cursor=0
    for(const [chunk,part] of chunks.entries()){
      const [count,x,y,z,step,mat]=part
      const unpacked=decodeFragment(data,cursor,part)
      let r=unpacked.next()
      while(!r.done)r=unpacked.next()
      const {position,ink}=r.value
      cursor=r.value.at
      if(mat!==0||!(ink instanceof Uint8Array))continue
      const frame=index.chunks.find(q=>q.page===id&&q.chunk===chunk)
      const original=frame&&position.slice()
      const out=overlay.fit(id,chunk,part,position,ink)
      const p=out?.position??position
      const tri=(i:number)=>Array.from(p.subarray(9*i,9*i+9),(n,k)=>[x,y,z][k%3]+n*step)
      for(let i=0;i<count;i++)if(ink[12*i+3]===5&&ink[12*i]===114&&ink[12*i+1]===117){
        const t=tri(i)
        if(Math.max(t[0],t[3],t[6])>=-149&&Math.min(t[0],t[3],t[6])<=-120&&
           Math.max(t[2],t[5],t[8])>=522&&Math.min(t[2],t[5],t[8])<=557)roads.push(t)
      }
      if(!frame||!out||!original)continue
      extra+=out.extra
      const changed=new Set<number>()
      for(const [face] of frame.marks){paint.push(tri(face));changed.add(face);marked++}
      for(const [first,n,dy] of frame.covers){
        for(let i=first;i<first+n;i++){
          const start=i*9
          for(let j=start;j<start+9;j++)assert.equal(p[j]-original[j],j%3===1?dy:0)
          const q=tri(i)
          const id=discs.findIndex(([x,z,r])=>[0,3,6].every(k=>Math.hypot(q[k]-x,q[k+2]-z)<r+.011))
          assert(id>=0)
          if(!lids.has(id))lids.set(id,[])
          lids.get(id)!.push(q);changed.add(i)
          if(ink[12*i]!==0x27)tops.push(q)
        }
      }
      for(let j=0;j<count*9;j++)if(!changed.has(Math.floor(j/9)))assert.equal(p[j],original[j])
      assert.deepEqual(out.ink.subarray(0,ink.length),ink)
      for(let j=count;j<count+out.extra;j++){
        const k:number=out.parents![Math.floor((j-count)/2)]
        assert(frame.marks.some(a=>a[0]===k))
        paint.push(tri(j))
        assert.deepEqual(out.ink.subarray(12*j,12*j+12),ink.subarray(12*k,12*k+12))
      }
    }
  }
  assert.equal(marked,114)
  assert.equal(extra,140)
  assert.equal(extra,header.pages.reduce((n,r)=>n+overlay.reserve(r[11]),0))
  assert.deepEqual([...lids.values()].map(v=>v.length).sort(),[84,84,88,88])
  const distance=(t:Triangle[])=>t.flatMap(v=>[0,3,6].map(i=>v[i+1]-height(v[i],v[i+2],roads)))
  assert.equal(tops.length,210)
  assert(Math.min(...distance(tops))>.0002)
  const d=distance(paint)
  assert(Math.min(...d)>.0008&&Math.max(...d)<.009)
  for(const lid of lids.values()){
    const samples=distance(lid)
    assert(Math.min(...samples)<0&&Math.max(...samples)>.002&&Math.max(...samples)<.006)
  }
})
