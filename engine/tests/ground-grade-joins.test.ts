// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {groundProjection,originalFace} from '../src/adapters/mapGroundProjection'
import {settleFragment,settleGrade,gradeReserve} from '../src/view/grounds/gradeJoins'
import joins from '../src/view/grounds/gradeJoins.json'
import north from '../src/view/grounds/jiaosanTurf.json'

const d=compile(loadSources('campus'),'campus'),atlas=d.atlas!,s=surfaceFor(d)!
const pages=new SpatialPages(atlas,'.')

function stream(key:string,inspect=false){
  const info=pages.locate({page:key,chunk:0,sourceFace:0})
  const project=groundProjection(atlas,s,info.bounds)
  return pages.blocks(info).map(({position:p,ink,part,fragment},i)=>{
    if(!(ink instanceof Uint8Array))return
    let grade:Int16Array|undefined
    const v=project(i,fragment,part,p.slice(),ink.slice(),inspect?positions=>{grade=positions.slice()}:undefined)
    return {...v,part,grade,fragment,xyz:(corner:number,p:Int16Array=v.position)=>Array.from(p.subarray(3*corner,3*corner+3),
      (x,j)=>Math.round(2000*(part[j+1]+x*part[4])))}
  })
}

test('Fitted terrain / the lawn and path below the twin stairs stay welded under the Huashan kerb',()=>{
  const blocks=stream('3b1e156dbffcd536')
  const points=[...[0,162,252,286,834,856].map(i=>blocks[18]!.xyz(i)),
    ...[118,149,181].map(i=>blocks[22]!.xyz(i))]
  for(const p of points)assert.deepEqual(p,points[0])
  const [x,y,z]=points[0].map(q=>q/2000)
  assert.equal(x,-1169)
  assert.equal(z,-528.3)
  assert(y<s.roadHeight(x,z)-.05)
})

test('Fitted terrain / both sides of the west dining court share the final world lattice',()=>{
  const a=stream('71e29a91ebbbfa2b')[43]!,b=stream('eae1f3c59df19bc3')[19]!
  assert.deepEqual([a.part[4],b.part[4]],[.0005,.002])
  for(const [i,j] of [[315,314*3+2],[316,637*3],[317,314*3],[322,639*3],
    [324,314*3],[325,637*3],[328,639*3+1]])assert.deepEqual(a.xyz(i),b.xyz(j))
  assert(a.xyz(315)[1]<-6000)
})

test('Fitted terrain / veterinary asphalt and hall lawn keep one material per triangle and a welded rim',()=>{
  const vet=stream('3b1e156dbffcd536')[18]!,hall=stream('45b12c1284970227')[6]!
  function finish(block:typeof vet,face:number,colour:number){
    assert.equal(originalFace(face,block.part[0],block.parents),face)
    const pixels=new DataView(block.ink.buffer,block.ink.byteOffset+12*face,12)
    for(let i=0;i<12;i+=4)assert.equal(pixels.getUint32(i),colour)
  }
  finish(vet,418,0x797b7705)
  finish(hall,766,0x99b76104)
  finish(hall,770,0xaa947a00)
  // Shared corners in half-millimetres after the Hall 8 approach was
  // lowered. The lawn and paving must meet along the same buried edge.
  const a=hall.xyz(770*3),b=hall.xyz(770*3+2)
  assert.deepEqual(a,[-1933600,3976,-463000])
  assert.deepEqual(b,[-1933000,3872,-458400])
  assert.deepEqual(hall.xyz(766*3+1),a)
  assert.deepEqual(hall.xyz(766*3+2),b)
  for(let i=0;i<=16;i++){
    const [x,h,z]=a.map((v,k)=>(v+(b[k]-v)*i/16)/2000)
    assert(Math.abs(h-s.height(x,z))<.004)
    const y=s.roadHeight(x,z)
    assert(s.levels(x,z).some(q=>q.id.startsWith('surface.hs2-hall-deck-')&&
      q.y-h>.10&&q.y-h<.13&&Math.abs(q.y-y)<.004))
  }
})

test('Fitted terrain / the fine lawn follows the unsplit No. 3 path without XZ gaps',()=>{
  const block=stream('b3405fd77b75ca5d')[16]!
  const {position:p,ink,part}=block
  assert.equal(part[4],.001)
  // Read endpoints from the path itself. Each of its three long sides
  // has eight interior lawn samples on a 1 mm grid, with repeated corners.
  for(const [face,side] of [[83,0],[129,2],[128,0]]){
    const a=face*9+side*3,b=face*9+((side+1)%3)*3
    const x=p[a],z=p[a+2],dx=p[b]-x,dz=p[b+2]-z
    assert.ok(Math.abs(dx)>3000)
    const samples=new Set<number>()
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      if(ink[j+3]!==4||ink[j]!==153||ink[j+1]!==183||ink[j+2]!==97)continue
      const u=p[i]-x,v=p[i+2]-z
      if(u/dx<=0||u/dx>=1||Math.abs(v-dz*u/dx)>1)continue
      assert.equal(dx*v,dz*u,'path '+face+' at lawn corner '+i/3)
      samples.add(u)
    }
    assert.equal(samples.size,8,'path '+face)
  }
})

test('Fitted terrain / every mounted corner and odd fan maps to its original source and pigment',()=>{
  assert.equal(joins.geometry,atlas.geometry.sha256)
  assert.equal(joins.relief,s.layers!.relief!.file.sha256)
  assert.equal(joins.sitefit,s.layers!.fit!.file.sha256)
  let corners=0,extra=0
  for(const key of new Set(joins.rows.map(row=>row.page))){
    const blocks=stream(key,true),start=extra
    for(const row of joins.rows.filter(r=>r.page===key)){
      const {position:p,ink:c,part,parents,grade,fragment}=blocks[row.chunk]!
      assert(grade)
      const bed=[north,north.fan].find(b=>b.page===key&&b.chunk===row.chunk&&b.fragment===fragment&&
        b.frame.every((value,i)=>part[i]===value))
      const source=(id:number)=>originalFace(id,part[0],parents)
      for(const [i,id,x,,z,paint,v] of row.corners){
        assert.equal(source(Math.floor(i/3)),id)
        assert.deepEqual(Array.from(grade.subarray(i*3,i*3+3)),[x,v,z])
        const finish=paint===0x99b76104?bed?.limits.find(([a,b,d])=>a===x&&b===v&&d===z):undefined
        if(finish)assert.equal(new DataView(c.buffer,c.byteOffset+i*4,4).getUint32(0),paint)
        assert.deepEqual(Array.from(p.subarray(i*3,i*3+3)),[x,finish?.[3]??v,z])
        corners++
      }
      let next=p.length/9-row.fans.reduce((n,f)=>n+(f.length-21)/9,0)
      for(const [address,parent,paint,...data] of row.fans){
        for(let j=9;j<data.length;j+=9){
          const id=j===9?address:next++
          if(j!==9)extra++
          assert.equal(source(id),parent)
          assert.deepEqual(Array.from(p.subarray(id*9,id*9+9)),data.slice(j,j+9))
          const verge=(row as {rebates?:number[][]}).rebates?.find(r=>r[0]===address)
          const tones=verge?.slice(1)??(paint>0xffffffff?[paint>>>16&255,paint>>>8&255,paint&255]:undefined)
          for(let k=0;k<3;k++){
            let expected=paint
            if(tones){
              const u=data[3]-data[0],v=data[5]-data[2],w=data[6]-data[0],t=data[8]-data[2]
              const x=data[j+3*k]-data[0],z=data[j+3*k+2]-data[2],det=u*t-v*w
              const a=x*t-z*w,b=z*u-x*v
              assert(a/det>=0&&b/det>=0&&(a+b)/det<=1)
              const value=(tones[0]*(det-a-b)+tones[1]*a+tones[2]*b)/det
              expected=0xaeaa9900+Math.round(value)
            }
            assert.equal(new DataView(c.buffer,c.byteOffset+12*id+4*k,4).getUint32(0),expected)
          }
        }
      }
      assert.equal(next*9,p.length)
    }
    assert.equal(gradeReserve(atlas,s,key),extra-start)
    assert.equal(gradeReserve(atlas,s.west!.survey,key),0)
  }
  assert(corners>500&&extra>=74)
})

test('Fitted terrain / all ten copies of the Jiaosan join agree before and after bedding',()=>{
  // World coordinates in half millimetres. Pin both sides independently
  // of the bake tables so a stale or one-sided re-bake cannot pass.
  for(const [tile,count] of [[north,7],[north.fan,3]] as const){
    const {grade,ink,xyz}=stream(tile.page,true)[tile.chunk]!
    assert(grade)
    let copies=0
    const colors=new DataView(ink.buffer,ink.byteOffset,ink.byteLength)
    for(let i=0;i<grade.length/3;i++){
      if(colors.getUint32(i*4)!==0x99b76104)continue
      const [x,y,z]=xyz(i,grade)
      if(x!==-1369400||z!==-248600)continue
      assert.equal(y,3544)
      assert.deepEqual(xyz(i),[x,3536,z])
      copies++
    }
    assert.equal(copies,count,tile.page)
  }
})

test('Fitted terrain / the actual rear lawns and the track follow support, including between vertices',()=>{
  const doors=stream('7997b193e9d3e16b')[1]!,track=stream('63a978b7546dacd5')[14]!
  function check(block:typeof doors,parent:number,x:number,z:number,cover?:[string,number,number?,number?]){
    const hits:number[]=[],{part,position,parents,ink}=block
    const u=Math.round(x*2000),v=Math.round(z*2000)
    for(let face=0;face<position.length/9;face++){
      if(originalFace(face,part[0],parents)!==parent)continue
      const [a,b,c]=[0,1,2].map(i=>block.xyz(3*face+i))
      const bx=b[0]-a[0],bz=b[2]-a[2],cx=c[0]-a[0],cz=c[2]-a[2],den=bx*cz-cx*bz
      if(!den)continue
      const p=((u-a[0])*cz-(v-a[2])*cx)/den,q=((v-a[2])*bx-(u-a[0])*bz)/den
      if(p<0||q<0||p+q>1+1e-10)continue
      assert.deepEqual(Array.from(ink.subarray(12*face,12*face+4)),[153,183,97,4])
      hits.push((a[1]+p*(b[1]-a[1])+q*(c[1]-a[1]))/2000)
    }
    const label='parent '+parent+' at '+[x,z]
    assert(hits.length,'missing turf '+label)
    assert(Math.max(...hits)-Math.min(...hits)<.0005,'split turf '+label)
    // Where paving covers the old embankment, pin the top and backing
    // independently. The level street crosses the old cut at variable
    // depths. Parents 162 and 173 are now completely under the approach.
    if(cover){
      const [id,y,turf,soil]=cover,top=s.levels(x,z).at(-1)
      assert(top&&top.id===id&&Math.abs(top.y-y)<.001,label+' wrong deck')
      assert(hits[0]<s.height(x,z)&&top.y-hits[0]>.20,label+' exposed backing')
      if(turf===undefined||soil===undefined)assert(top.y-hits[0]<.34,label+' wrong backing')
      else{
        assert(Math.abs(hits[0]-turf)<.001,label+' retired turf changed')
        assert(Math.abs(s.height(x,z)-soil)<.001&&top.y>soil,label+' wrong subgrade')
      }
      return
    }
    const difference=s.height(x,z)-hits[0]
    assert(difference>=-.008&&difference<.03,label+' differs from support by '+difference+' m')
  }
  for(const [x,z] of [[-1151.5,-305.5],[-1151.5,-305],[-1151.5,-304.5],
    [-1151,-306],[-1151,-305.5],[-1151,-305]])check(doors,80,x,z)
  const walk='surface.hs2-inner-door2-deck.-35.-10'
  check(doors,162,-1105.5,-290.5,[walk,-.933011,-1.534,-1.455])
  check(doors,162,-1105,-289.5,['surface.hs2-inner-walk5-deck-3.-36.-10',-.918218,-1.486,-1.3125])
  check(track,285,-1342,-237,['surface.hs2-pool-1-deck-2.-43.-8',-3.656515])
  assert.equal(s.levels(-1343.25,-238.25).length,1)
  check(doors,173,-1104.5,-291,[walk,-.931525,-2.249124,-2.0175])
  check(doors,162,-1107,-292.5,[walk,-1.100136,-2.191,-2.0575])
  check(track,285,-1343.25,-238.25)
})

test('Fitted terrain / a stale parent, colour or corner never partially edits a page',()=>{
  const f=[1,0,0,0,.002,0] as [number,number,number,number,number,number]
  const p=new Int16Array([5,0,3, 5,0,8, 8,0,3])
  const c=new Uint8Array([1,2,3,4,1,2,3,4,1,2,3,4])
  const item={page:'test',chunk:0,fragment:18,frame:f.slice(0,5),fans:[] as number[][],
    corners:[[0,0,5,0,3,0x01020304,-1],[1,0,5,0,8,0x01020304,1]]}
  const intact=p.slice()
  for(const [index,value] of [[1,17],[2,6],[3,1],[5,0],[6,32768]]){
    const stale=structuredClone(item)
    stale.corners[1][index]=value
    assert.throws(()=>settleFragment(stale,18,f,p,c),/Stale fitted ground/)
    assert.deepEqual(p,intact)
  }
  assert.throws(()=>settleFragment({...item,fans:[[0,0,0x01020304,...p,...p,...p]]},18,f,p,c))
  const row=joins.rows[0]
  assert.equal(settleGrade(atlas,s.west!.survey,row.page,row.chunk,18,f,p,c),undefined)
  assert.equal(settleGrade({geometry:{...atlas.geometry,sha256:'old'}},s,row.page,row.chunk,18,f,p,c),undefined)
  assert.deepEqual(p,intact)
  settleFragment(item,18,f,p,c)
  assert.deepEqual([p[1],p[4]],[-1,1])
})

test('Fitted terrain / west of QB-020 the sloped lawn shares both edge controls and its native support',()=>{
  const block=stream('c28f3d1f4df3b90f')[10]!
  const {position:p,part,ink,parents}=block
  assert.equal(p.length,1063*9)
  const check=(z:number,y:number,count:number)=>{
    const corners=[]
    for(let k=0;k<p.length/3;k++){
      const [a,b,c]=block.xyz(k)
      if(a!==1276*2000||c!==Math.round(z*2000))continue
      assert.equal(b,Math.round(y*2000))
      assert.deepEqual(Array.from(ink.subarray(k*4,k*4+4)),[153,183,97,4])
      corners.push(k)
    }
    assert.equal(corners.length,count)
    assert(Math.abs(s.height(1276,z)-y)<.0085)
  }
  check(-352.2,-18.720,8)
  check(-357.8,-18.065,19)
  // Both sides meet at all three edge endpoints, with opposite winding.
  assert.deepEqual(block.xyz(176*3),block.xyz(940*3+1))
  assert.deepEqual(block.xyz(176*3+2),block.xyz(940*3+2))
  assert.deepEqual(block.xyz(2*3),block.xyz(943*3))
  assert.deepEqual(block.xyz(2*3+2),block.xyz(943*3+1))
  assert.equal(originalFace(1052,part[0],parents),938)
  assert.deepEqual(block.xyz(1052*3),block.xyz(1052*3+1))
  // The east side has two interleaved T junctions on one line. Each
  // station must be shared across the matching pair of opposite edges.
  for(const [i,j] of [[847*3,1060*3+1],[1058*3+1,942*3],[889*3+1,1059*3+1],[1057*3+1,946*3+1]]){
    const [a,b]=[i,j].map(k=>3*Math.floor(k/3)+(k+1)%3)
    assert.deepEqual(block.xyz(i),block.xyz(b))
    assert.deepEqual(block.xyz(a),block.xyz(j))
  }
  for(const [i,j] of [[1057,889],[1058,889],[1059,946],[1060,946]])
    assert.equal(originalFace(i,part[0],parents),j)
  // Side view: the same east-west seam passes under the bay of 951.
  for(const [i,j] of [[934*3+1,956*3+1],[1061*3+1,1056*3+1],[1062*3+1,1055*3+1]]){
    assert.deepEqual(block.xyz(i),block.xyz(j+1))
    assert.deepEqual(block.xyz(i+1),block.xyz(j))
  }
  assert.deepEqual(block.xyz(1053*3+1),block.xyz(935*3))
  const apron=stream('9c6cfb3af80027ca')[0]!
  assert.deepEqual(block.xyz(951*3+1),apron.xyz(991*3+1))
  assert.deepEqual(block.xyz(951*3),apron.xyz(991*3+2))
  for(const [i,j] of [[1061,934],[1062,934],[1053,951],[1054,951],[1055,951],[1056,951]])
    assert.equal(originalFace(i,part[0],parents),j)
})

test('Fitted terrain / the QB-020 west landing keeps its stone, turf parents and closed end',()=>{
  const block=stream('9c6cfb3af80027ca')[0]!
  const {position:p,part,ink,parents}=block
  assert.equal(p.length,1289*9)
  const xyz=block.xyz
  const a=xyz(52*3),b=xyz(52*3+1),u=xyz(1288*3+1)
  assert.deepEqual(a,[2563000,-34292,-714800])
  assert.deepEqual(b,[2563000,-34652,-703200])
  assert.deepEqual(a,xyz(57*3+1))
  assert.deepEqual(b,xyz(990*3))
  assert.deepEqual(Array.from(ink.subarray(52*12,53*12)),[174,170,153,100,174,170,153,102,174,170,153,100])
  for(let j=0;j<3;j++)assert.equal(10*(u[j]-b[j]),3*(a[j]-b[j]))
  for(const [i,j] of [[990*3+1,985*3+2],[990*3+2,983*3+2],[1285*3+2,986*3+1],
    [1287*3+2,990*3+1],[1288*3+2,1287*3+1]])assert.deepEqual(xyz(i),xyz(j))
  for(let i=1285;i<1289;i++){
    assert.equal(originalFace(i,part[0],parents),990)
    assert.deepEqual(Array.from(ink.subarray(i*12,i*12+4)),[153,183,97,4])
  }
  assert.deepEqual(xyz(947*3),[2564000,-34448,-708000])
  assert.deepEqual(xyz(654*3),[2563500,-34284,-715000])
})

test('Fitted terrain / QB-020 south slope keeps the old controls and follows the actual bed',()=>{
  const page='9c6cfb3af80027ca',block=stream(page)[10]!
  const row=joins.rows.find(r=>r.page===page&&r.chunk===10)!
  // The 10 additional controls are shared by 48 corners on the approach.
  // Keep the 1,503 earlier slope controls and their fitted neighbours intact.
  const asphalt=new Map([
    ['-5250,4000',3],['-5250,4250',4],['-5000,4250',3],['-4750,4250',15],['-5000,4500',1],
    ['-4250,4750',15],['-4500,5000',15],['-4250,5000',6],['-4125,4875',9],['-4000,4875',4]
  ])
  const added=row.corners.filter(([,,x,,z])=>asphalt.has(x+','+z))
  assert.equal(added.length,48)
  assert.equal(row.corners.length-added.length,1503)
  for(const [,,x,y,z,ink,level] of added){
    assert.equal(ink,0x99b76104)
    assert.equal(y-level,asphalt.get(x+','+z))
  }
  assert.equal(row.fans.length,42)
  assert.equal(block.position.length/9,2442+948+16)
  // Preserve every earlier surface. Append only the two adjacent turf
  // parents and the zero-footprint end returning to the original stone.
  assert.deepEqual(row.fans.slice(-2).map(f=>[f[0],f[1],f[2]]),[[1676,1676,0x99b76104],[1750,1750,0x99b76104]])
  const match=(a:number,b:number)=>assert.deepEqual(block.xyz(a),block.xyz(b))
  match(1750*3,3390*3+2)
  match(1750*3+1,1676*3+2)
  match(3392*3,1690*3)
  match(3393*3,1690*3+1)
  match(3399*3,2386*3+1)
  match(3403*3+2,2386*3)
  assert.deepEqual((row as {rebates?:number[][]}).rebates,[[323,103,103,102],[324,103,100,102]])
  for(const [x,z] of [[1307.91,-320.354],[1309.33,-321.079],[1298.018,-329.004],[1303.657,-324.132]]){
    const results:number[]=[]
    for(let i=0;i<block.position.length/9;i++){
      if(!row.fans.some(f=>f[1]===originalFace(i,block.part[0],block.parents)))continue
      const [a,b,c]=[0,1,2].map(k=>block.xyz(3*i+k))
      const u=b[0]-a[0],v=b[2]-a[2],w=c[0]-a[0],t=c[2]-a[2],det=u*t-v*w
      if(!det)continue
      const dx=x*2000-a[0],dz=z*2000-a[2],p=(dx*t-dz*w)/det,q=(u*dz-v*dx)/det
      if(p>=0&&q>=0&&p+q<=1)results.push((a[1]+p*(b[1]-a[1])+q*(c[1]-a[1]))/2000)
    }
    assert(results.length)
    for(const y of results)assert(Math.abs(y-s.height(x,z))<.05,'slab misses support at '+[x,z]+': '+y+' vs '+s.height(x,z))
  }
})

test('Fitted terrain / reject an altered verge colour or split before touching the source',()=>{
  const part:[number,number,number,number,number,number]=[1,0,0,0,.002,0]
  const p=new Int16Array([0,1,0,0,2,6,6,3,0])
  const c=new Uint8Array([174,170,153,103,174,170,153,100,174,170,153,102])
  const fan=[0,0,0xaeaa99676466,...p,...p]
  const item={page:'test',chunk:1,fragment:2,frame:part.slice(0,5),corners:[],fans:[fan]}
  assert.deepEqual(settleFragment(item,2,part,p,c)!.ink,c)
  for(const i of [3,7,11,8]){
    const ink=c.slice()
    ink[i]^=1
    assert.throws(()=>settleFragment(item,2,part,p,ink),/Stale fitted ground/)
  }
  const drift=structuredClone(item)
  drift.fans[0][18]++
  assert.throws(()=>settleFragment(drift,2,part,p,c),/Stale fitted ground/)
  const stale={...item,rebates:[[0,103,101,102]]}
  assert.throws(()=>settleFragment(stale,2,part,p,c),/Stale fitted ground/)
})

type GradeBlock = NonNullable<ReturnType<typeof stream>[number]>

function sampled(block:GradeBlock,source:number,x:number,z:number){
  const y:number[]=[]
  for(let i=0;i<block.position.length/9;i++){
    if(originalFace(i,block.part[0],block.parents)!==source)continue
    const [a,b,c]=[0,1,2].map(k=>block.xyz(3*i+k))
    const bx=b[0]-a[0],bz=b[2]-a[2],cx=c[0]-a[0],cz=c[2]-a[2],det=bx*cz-cx*bz
    if(!det)continue
    const dx=x*2000-a[0],dz=z*2000-a[2],p=(dx*cz-dz*cx)/det,q=(dz*bx-dx*bz)/det
    if(p>=-1e-8&&q>=-1e-8&&p+q<1+1e-8)y.push((a[1]+p*(b[1]-a[1])+q*(c[1]-a[1]))/2000)
  }
  return y
}

test('Fitted terrain / the withdrawn HS-031 stairs have one finished surface across both bands',()=>{
  const face=stream('468c68157665a5e9')[19]!,outer=stream('89c2b31d814371c9')[11]!
  const upper=Array.from({length:8},(_,i)=>417+i)
  for(const [x,z] of [[-809.023163,-178.750816],[-806.709122,-177.365658],
    [-807.430891,-177.80544],[-807.844483,-177.436997]]){
    const h=[...[348,350].flatMap(f=>sampled(face,f,x,z)),...upper.flatMap(f=>sampled(outer,f,x,z))]
    assert.equal(h.length,1,'backing gap or duplicate at '+[x,z])
  }
  const top=sampled(face,3418,-808.054778,-177.225341)
  const turf=sampled(face,1740,-808.054778,-177.225341)
  assert.equal(top.length,1)
  assert.equal(turf.length,1)
  assert(top[0]-turf[0]>.0079)
})

test('Fitted terrain / all four blocks of the YS-002 bend keep the same grade and edge',()=>{
  const keys=['6fac7ef8eb6ff2c6','13c42796240206e5','c06492f6aea42189','4333f524538c20ca']
  const levels=new Map<string,Set<number>>()
  let count=0
  for(const [i,key] of keys.entries()){
    const chunk=[21,6,22,2][i],block=stream(key)[chunk]!
    for(const [corner,,,,,ink] of joins.rows.find(r=>r.page===key&&r.chunk===chunk)!.corners){
      if(ink>>>8!==0xaeaa99)continue
      const [x,y,z]=block.xyz(corner),id=x+','+z
      if(!levels.has(id))levels.set(id,new Set())
      levels.get(id)!.add(y)
      assert(Math.abs(y/2000-s.height(x/2000,z/2000)-.004)<.00101)
      count++
    }
  }
  assert.equal(count,32)
  assert.equal(levels.size,6)
  for(const ys of levels.values())assert.equal(ys.size,1)
})

test('Fitted terrain / camera and surface survey agree on the exposed walk edges',()=>{
  const cache=new Map<string,ReturnType<typeof stream>>()
  const page=(key:string,chunk:number)=>{
    if(!cache.has(key))cache.set(key,stream(key))
    return cache.get(key)![chunk]!
  }
  const checks:[string,number,number,number,number,number,string?,number?][]=[
    ['468c68157665a5e9',1,642,352,-869.674366,-229.556738],
    ['1fa6dc21c4c90c4f',7,700,189,-74.677806,-669.144387],
    ['1fa6dc21c4c90c4f',7,704,190,-73.75,-669.140672],
    ['1fa6dc21c4c90c4f',7,768,149,-71.888068,-670.312503],
    ['6b238447cac1d1ff',11,617,80,-190.55258,-685.01913,'6b238447cac1d1ff',6],
    ['6fac7ef8eb6ff2c6',21,1512,93,211.249502,-384.903559],
    ['6fac7ef8eb6ff2c6',21,1131,1,210.161523,-386.951681,'c06492f6aea42189',22],
    ['13c42796240206e5',6,764,2,211.540308,-383.825645,'c06492f6aea42189',22],
    ['c20756150581e749',3,509,363,268.1638,-425.59319],
    ['6c6a39798a729aaa',8,1522,265,172.86291,-204.54499],
    ['6c6a39798a729aaa',15,934,178,211.97708,-193.95416],
    ['6c6a39798a729aaa',17,942,354,218.69052,-185.50694],
    ['9c6cfb3af80027ca',0,628,50,1281.72787,-358.10207],
    ['9c6cfb3af80027ca',10,1714,477,1305.506,-316.313],
    ['9c6cfb3af80027ca',10,1210,470,1304.394,-317.359],
    ['9c6cfb3af80027ca',10,1204,424,1304.765625,-317.765625]
  ]
  for(const [key,chunk,lawn,stone,x,z,to=key,other=chunk] of checks){
    const lower=sampled(page(key,chunk),lawn,x,z),upper=sampled(page(to,other),stone,x,z)
    const label=[key,chunk,lawn,stone,x,z].join('/')
    assert(lower.length&&upper.length,'missing surface '+label)
    assert(Math.min(...upper)-Math.max(...lower)>=.0079,'turf crossing '+label)
  }
})

test('Fitted terrain / exposed LS-013 and QN-006 lawns stay under the paving after the old shells retire',()=>{
  const vertices=new Map<string,number>()
  for(const [page,chunk,count] of [
    ['63af8dde86fdf726',3,190],['63af8dde86fdf726',5,625],
    ['73e8664357098cde',10,150],['ee361a7a7d8d44b5',7,6],
  ] as const){
    const block=stream(page,true)[chunk]!
    const row=joins.rows.find(r=>r.page===page&&r.chunk===chunk)!
    assert.equal(row.corners.length,count)
    for(const [i,,x,y,z,paint] of row.corners){
      // The inspection callback is after settleGrade. Recover the original
      // vertex from its signed address, not the already fitted stream.
      const before=[x,y,z].map((v,j)=>Math.round(2000*(block.part[j+1]+v*block.part[4])))
      const after=block.xyz(i)
      assert.equal(paint,0x99b76104)
      assert.equal(before[0],after[0])
      assert.equal(before[2],after[2])
      assert(before[1]>after[1]&&before[1]-after[1]<=360)
      const key=before.join(',')
      if(vertices.has(key))assert.equal(vertices.get(key),after[1])
      vertices.set(key,after[1])
    }
    if(page==='ee361a7a7d8d44b5'){
      for(const i of [1532*3+2,1533*3+1])
        assert.deepEqual(block.xyz(i),[1834572,-34872,-794000])
    }
  }
  assert.equal(vertices.size,176)
})
