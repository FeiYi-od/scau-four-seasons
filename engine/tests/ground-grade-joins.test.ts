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

const d=compile(loadSources('campus'),'campus'),atlas=d.atlas!,s=surfaceFor(d)!
const pages=new SpatialPages(atlas,'.')

function stream(key:string){
  const info=pages.locate({page:key,chunk:0,sourceFace:0})
  const project=groundProjection(atlas,s,info.bounds)
  return pages.blocks(info).map(({position:p,ink,part,fragment},i)=>{
    if(!(ink instanceof Uint8Array))return
    const v=project(i,fragment,part,p.slice(),ink.slice())
    return {...v,part,xyz:(corner:number)=>Array.from(v.position.subarray(3*corner,3*corner+3),
      (x,j)=>Math.round(2000*(part[j+1]+x*part[4])))}
  })
}

test('Fitted terrain / both sides of the west dining court share the final world lattice',()=>{
  const a=stream('71e29a91ebbbfa2b')[43]!,b=stream('eae1f3c59df19bc3')[19]!
  assert.deepEqual([a.part[4],b.part[4]],[.0005,.002])
  for(const [i,j] of [[315,314*3+2],[316,637*3],[317,314*3],[322,639*3],
    [324,314*3],[325,637*3],[328,639*3+1]])assert.deepEqual(a.xyz(i),b.xyz(j))
  assert(a.xyz(315)[1]<-6000)
})

test('Fitted terrain / every mounted corner and odd fan maps to its original source and pigment',()=>{
  assert.equal(joins.geometry,atlas.geometry.sha256)
  assert.equal(joins.relief,s.layers!.relief!.file.sha256)
  assert.equal(joins.sitefit,s.layers!.fit!.file.sha256)
  let corners=0,extra=0
  for(const key of new Set(joins.rows.map(row=>row.page))){
    const blocks=stream(key),start=extra
    for(const row of joins.rows.filter(r=>r.page===key)){
      const {position:p,ink:c,part,parents}=blocks[row.chunk]!
      const source=(id:number)=>originalFace(id,part[0],parents)
      for(const [i,id,x,,z,,v] of row.corners){
        assert.equal(source(Math.floor(i/3)),id)
        assert.deepEqual(Array.from(p.subarray(i*3,i*3+3)),[x,v,z])
        corners++
      }
      let next=p.length/9-row.fans.reduce((n,f)=>n+(f.length-21)/9,0)
      for(const [address,parent,paint,...data] of row.fans){
        for(let j=9;j<data.length;j+=9){
          const id=j===9?address:next++
          if(j!==9)extra++
          assert.equal(source(id),parent)
          assert.deepEqual(Array.from(p.subarray(id*9,id*9+9)),data.slice(j,j+9))
          for(let k=0;k<3;k++)assert.equal(new DataView(c.buffer,c.byteOffset+12*id+4*k,4).getUint32(0),paint)
        }
      }
      assert.equal(next*9,p.length)
    }
    assert.equal(gradeReserve(atlas,s,key),extra-start)
    assert.equal(gradeReserve(atlas,s.west!.survey,key),0)
  }
  assert(corners>500&&extra>=74)
})

test('Fitted terrain / the actual rear lawns and the track follow support, including between vertices',()=>{
  const doors=stream('7997b193e9d3e16b')[1]!,track=stream('63a978b7546dacd5')[14]!
  function check(block:typeof doors,parent:number,x:number,z:number){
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
    const difference=s.height(x,z)-hits[0]
    assert(difference>=-.008&&difference<.03,label+' differs from support by '+difference+' m')
  }
  for(const [x,z] of [[-1151.5,-305.5],[-1151.5,-305],[-1151.5,-304.5],
    [-1151,-306],[-1151,-305.5],[-1151,-305]])check(doors,80,x,z)
  check(doors,173,-1104.5,-291)
  check(doors,162,-1105.5,-290.5)
  check(doors,162,-1105,-289.5)
  check(track,285,-1342,-237)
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
  assert.equal(p.length,1061*9)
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
})
