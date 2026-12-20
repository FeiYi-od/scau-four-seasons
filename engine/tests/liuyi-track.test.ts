// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {isField,worldPoint,localPoint} from '../src/content/pitch'
import {curbReserve,trackCurb} from '../src/view/grounds/curb'
import {trackBed,bendReserve} from '../src/view/botany/trackBed'
import {courseDetail,laneBatch} from '../src/view/grounds/lanes'
import {Rays,type Observation} from '../scripts/qa/support-pages'

const d=compile(loadSources('campus'),'campus'),field=d.entities.find(isField)!
const atlas=d.atlas!,pages=new SpatialPages(atlas,'.')
const keys:[string,number][]=[['164dd999e6908eee',8],['6b238447cac1d1ff',1]]

test('Liuyi / north bend preserves the natural vertices, shared joints and address of each added face',()=>{
  const changed=new Set<string>(),joints=new Map<string,number>()
  for(const [key,chunk] of keys){
    const {part,position,ink}=pages.blocks(pages.locate({page:key,chunk,sourceFace:0}))[chunk]
    assert(ink instanceof Uint8Array)
    const src={position:position.slice(),ink,added:0}
    assert.equal(trackBed('other',chunk,part,src),src)
    const fit=trackBed(key,chunk,part,src)
    assert.equal(fit.added,bendReserve(key))
    assert.equal(fit.added,2*fit.parents!.length)
    const [n,x,y,z,h]=part
    const area=(p:Int16Array,k:number)=>(p[k+3]-p[k])*(p[k+8]-p[k+2])-(p[k+6]-p[k])*(p[k+5]-p[k+2])
    for(let i=0;i<n;i++){
      const a=i*9
      if(fit.position.subarray(a,a+9).every((v,j)=>v===position[a+j]))continue
      assert.equal(ink[12*i+3],4)
      const ids=[i],extra=fit.parents!.indexOf(i)
      if(extra>=0)ids.push(n+2*extra,n+2*extra+1)
      let sum=0
      for(let k=a;k<a+9;k+=3){
        const X=x+h*position[k],Z=z+h*position[k+2]
        const inside=Math.hypot(X+284.611,Z+668.852)<47.76
        const Y=inside?Math.min(position[k+1],Math.round((-2.994-y)/h)):position[k+1]
        assert(ids.some(j=>[9*j,9*j+3,9*j+6].some(b=>fit.position[b]===position[k]&&fit.position[b+1]===Y&&fit.position[b+2]===position[k+2])))
        if(position[k+1]!==Y)changed.add(X+','+Z)
      }
      for(const j of ids){
        const det=area(fit.position,9*j)
        sum+=det
        assert(det*area(position,a)>0)
        assert.deepEqual(fit.ink.subarray(12*j,12*j+12),ink.subarray(12*i,12*i+12))
        for(let b=9*j;b<9*j+9;b+=3){
          const X=Math.round(x*1000)+fit.position[b],Z=Math.round(z*1000)+fit.position[b+2]
          const id=X+','+Z,Y=Math.round(y*1000)+fit.position[b+1]
          assert.equal(joints.get(id)??Y,Y)
          joints.set(id,Y)
        }
      }
      assert(Math.abs(sum-area(position,a))*h*h<.007)
    }
  }
  assert.equal(changed.size,26)
})

test('Liuyi / both bend approaches and all eight lanes cover the original grass in the shipped decoder',()=>{
  const rows:Observation[]=[],radii:number[]=[]
  for(const sign of [-1,1])for(let i=0;i<129;i++){
    const angle=Math.PI*(i+.19)/129
    for(const r of [32,34,35.9,37.11,38.33,39.55,40.77,41.99,43.21,44.43,45.65,46.9,49.1]){
      const p=worldPoint(field,[r*Math.cos(angle),0,sign*(42.195+r*Math.sin(angle))])
      rows.push({p,tick:rows.length,part:'feet',faces:[]})
      radii.push(r)
    }
  }
  new Rays(d,rows,false).read()
  for(const {faces,tick}of rows){
    const r=radii[tick]
    const soil=faces.filter(f=>f.kind===4||f.kind===7)
    const top=faces.filter(f=>f.kind===0&&(r<36.5?f.rgb===0xab5746:r<=46.26?
      [0xbb5842,0xc6634b,0xaf4937].includes(f.rgb):f.rgb===0xaba799))
    assert(soil.length)
    if(r>47.5){assert.equal(top.length,0);continue}
    assert(top.length,String(tick))
    assert(Math.max(...soil.map(f=>f.y))+.012<Math.min(...top.map(f=>f.y)),String(tick))
  }
})

test('Liuyi / filtered footprint agrees with the complete original line area, excluding transverse marks',()=>{
  let count=0,area=0,marks=0
  for(const ref of pages.near(field.p[0],field.p[2],93))for(const {part,position:p,ink,chunk} of pages.blocks(ref)){
    const [n,x,y,z,h,m]=part
    if(m!==0)continue
    for(let i=0;i<n;i++){
      const j=12*i,k=9*i
      if(ink[j]!==236||ink[j+1]!==233||ink[j+2]!==217||ink[j+3]!==0)continue
      const r=[0,3,6].map(a=>{
        const [u,,v]=localPoint(field,[x+p[k+a]*h,0,z+p[k+a+2]*h])
        return Math.hypot(u,Math.max(0,Math.abs(v)-42.195))
      })
      if(Math.min(...r)<36.17||Math.max(...r)>46.60)continue
      if(Math.abs(y+p[k+1]*h+2.73)<.002){marks++;continue}
      assert(Math.abs(y+p[k+1]*h+2.857)<.002)
      assert(laneBatch(ref.page,chunk),ref.page+'/'+chunk)
      count++
      area+=Math.abs((p[k+3]-p[k])*(p[k+8]-p[k+2])-(p[k+6]-p[k])*(p[k+5]-p[k+2]))*h*h/2
    }
  }
  assert.equal(count,2023)
  assert.equal(marks,20)
  assert(Math.abs(area-712.57)<.001)
  assert(Math.abs(area/(9*(4*42.195+2*Math.PI*41.38))-.18465)<.00001)
  assert(!laneBatch('other',0))
})

test('Liuyi / all original solid paving fragments survive the optional trim distance',()=>{
  const pigment=new Set([0xbb5842,0xaf4937,0xc6634b,0xab5746,0xaba799,0x4c8158,
    0xc6c3af,0xc4a071,0x538575,0x73a54d,0x6e9d4b,0x689747])
  const sources=new Set<string>()
  let faces=0
  for(const ref of pages.near(field.p[0],field.p[2],93)){
    if(ref.level!==1)continue
    for(const {part,position:p,ink,chunk}of pages.blocks(ref)){
      const [n,x,y,z,h,m]=part
      if(m!==0)continue
      for(let i=0;i<n;i++){
        const j=12*i,k=9*i
        if(ink[j+3]!==0||!pigment.has(ink[j]*65536+ink[j+1]*256+ink[j+2]))continue
        const within=[0,3,6].every(a=>{
          const [u,v,w]=localPoint(field,[x+p[k+a]*h,y+p[k+a+1]*h,z+p[k+a+2]*h])
          return Math.hypot(u,Math.max(0,Math.abs(w)-42.195))<48.2&&Math.abs(v)<.2
        })
        if(!within)continue
        faces++
        assert(courseDetail(ref.page)?.includes(chunk),ref.page+'/'+chunk)
        sources.add(ref.page+'/'+chunk)
      }
    }
  }
  assert.equal(sources.size,61)
  assert.equal(faces,4407)
  assert.equal(courseDetail('other'),undefined)
})

test('Liuyi / calibrated support follows both bends and straights and leaves the pitch and goals alone',()=>{
  const s=surfaceFor(d)!,site=s.layers!.cuts!.sites.find(v=>v.asset==='liuyi')!
  assert.equal(site.grid.length,718)
  for(const [i,before,after] of site.grid){
    const x=s.shape.x+(i%s.cols)*s.shape.step,z=s.shape.z+Math.floor(i/s.cols)*s.shape.step
    const [u,,w]=localPoint(field,[x,0,z])
    assert(Math.abs(u)>field.pitch.width/2+2||Math.abs(w)>field.pitch.length/2+field.pitch.goal[2]+2)
    assert.equal(s.grid[i],after)
    assert(Math.abs(before-after)<=19)
  }
  // 700 samples on each of the eight centre lines. Heights between
  // native 2 m vertices use the engine's triangle interpolation.
  for(let lane=0;lane<8;lane++){
    const r=37.11+1.22*lane
    const check=(u:number,w:number)=>{
      const [x,y,z]=worldPoint(field,[u,0,w])
      const error=s.height(x,z)-y
      assert(error<.001&&error>-(lane===7?.056:lane===0?.028:.014),String([lane,u,w,error]))
    }
    for(const side of [-1,1]){
      for(let i=-90;i<=90;i++){
        const a=i*Math.PI/180
        check(r*Math.sin(a),side*(42.195+r*Math.cos(a)))
      }
      for(let i=-84;i<=84;i++)check(side*r,i/2)
    }
  }
})

test('Liuyi / two closed risers match the original edges and keep the signed face for both new triangles',()=>{
  const rings=[new Map<string,string>(),new Map<string,string>()]
  for(const ref of pages.near(field.p[0],field.p[2],93)){
    let added=0
    for(const {part,position:p,ink,chunk}of pages.blocks(ref)){
      if(!(ink instanceof Uint8Array))continue
      const rim=trackCurb(ref.page,chunk,part,p,ink)
      if(!rim)continue
      assert.deepEqual(rim.position.subarray(0,p.length),p)
      assert.deepEqual(rim.ink.subarray(0,ink.length),ink)
      assert.equal(rim.extra,2*rim.parents.length)
      added+=rim.extra
      const [,x,y,z,h]=part
      const key=(i:number)=>[Math.round(1000*(x+h*rim.position[i])),Math.round(1000*(z+h*rim.position[i+2]))].join(',')
      for(const [i,parent] of rim.parents.entries()){
        const n=p.length+18*i
        const a=key(n),b=key(n+3),outer=ink[parent*12]===175
        const ring=rings[+outer]
        const edge=[0,3,6].map(k=>key(parent*9+k))
        assert(edge.includes(a)&&edge.includes(b)&&a!==b)
        assert.equal(key(n+6),b);assert.equal(key(n+9),a)
        assert.equal(key(n+12),b);assert.equal(key(n+15),a)
        assert(!ring.has(a))
        ring.set(a,b)
        for(const j of [1,4,10])assert(Math.abs(y+h*rim.position[n+j]+2.87)<.001)
        for(const j of [7,13,16])assert(Math.abs(y+h*rim.position[n+j]+(outer?2.97:2.94))<.001)
      }
    }
    assert.equal(added,curbReserve(ref.page))
  }
  for(const [index,ring]of rings.entries()){
    assert.equal(ring.size,index?123:80)
    const start=ring.keys().next().value!
    let at=start
    do{
      const next=ring.get(at)!
      assert(ring.delete(at))
      at=next
    }while(at!==start)
    assert.equal(ring.size,0)
  }
})

test('Liuyi / the pitch filter covers each original paint and grass batch, including the smallest detail band',()=>{
  assert.deepEqual(field.p,[-284.728,-2.87,-626.657])
  assert.equal(field.yaw,-.0027766)
  assert.equal(field.pitch.width,67.3438)
  assert.equal(field.pitch.length,101.3814)
  const whites=[0,0,0],turf=[0,0,0]
  let area=0
  for(const ref of pages.near(field.p[0],field.p[2],93)){
    for(const {part,position:p,ink,chunk} of pages.blocks(ref)){
      const [n,x,y,z,h,m]=part
      if(m!==0)continue
      for(let i=0;i<n;i++){
        const j=12*i,k=9*i,rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
        const stroke=rgb===0xece9d9
        if(ink[j+3]!==0||!stroke&&![0x689747,0x73a54d,0x6e9d4b].includes(rgb))continue
        if(![0,3,6].every(a=>{
          const [u,,w]=localPoint(field,[x+p[k+a]*h,0,z+p[k+a+2]*h])
          return Math.abs(u)<34&&Math.abs(w)<51&&Math.abs(y+h*p[k+a+1]+(stroke?2.857:2.87))<.002
        }))continue
        assert(laneBatch(ref.page,chunk),ref.page+'/'+chunk)
        if(stroke){
          whites[ref.level]++
          area+=Math.abs((p[k+3]-p[k])*(p[k+8]-p[k+2])-(p[k+6]-p[k])*(p[k+5]-p[k+2]))*h*h/2
        }else turf[ref.level]++
      }
    }
  }
  assert.deepEqual(whites,[0,596,46])
  assert.deepEqual(turf,[2686,2,0])
  assert(Math.abs(area-113.49)<.001)
})
