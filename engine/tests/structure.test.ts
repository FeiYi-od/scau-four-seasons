// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {type Page,type Atlas,unpack} from '../src/content/surface'
import {readSpatialAsset} from '../src/content/compileAtlas'
import {decodeFragment,type Fragment} from '../src/view/pageGeometry'
import {Structures,type StructurePlan} from '../src/view/structure'
import plan from '../src/view/gateStructure.json'
import apron from '../src/view/gateApron.json'

function scene():StructurePlan{
  return {geometry:'demo',groups:[{id:'arch',source:'test',bounds:[-2,-1,-1,2,1,1],minPixels:10,
    base:{support:[[0,3,0,2]]},pages:{left:[[0,6,1,4]],right:[[0,3,0,3]]}}]}
}
function part(count:number,level=1){
  const mesh=new T.Mesh(new T.BufferGeometry())
  mesh.geometry.setAttribute('position',new T.BufferAttribute(new Int16Array(9*count),3))
  mesh.visible=level===0
  const box=new T.Box3(new T.Vector3(-1,-1,-1),new T.Vector3(1,1,1))
  return {mesh,level,box,count,bytes:30*count,material:0,uploaded:false}
}

test('missing support, upload pressure or partial residency never create a floating roof',()=>{
  const view=new Structures('demo',scene(),150)
  const eye=new T.Vector3(0,0,90),frustum=new T.Frustum()
  const base=part(3,0),a=part(8),b=part(3)
  const pos=a.mesh.geometry.getAttribute('position')
  a.mesh.userData.originalCount=6
  const render=(faces=7,bytes=330)=>view.draw(eye,frustum,500,faces,bytes)
  view.attach('left',[a]);view.attach('right',[b])
  assert.equal(render().groups,0)
  view.attach('support',[base])
  assert.equal(render(6).blocked,1)
  assert.equal(render(7,329).deferred,1)
  base.mesh.visible=false
  assert.equal(render().blocked,1)
  assert(!a.mesh.visible&&!b.mesh.visible)
  base.mesh.visible=true
  assert.equal(render().triangles,7)
  assert(a.mesh.visible&&b.mesh.visible)
  assert.deepEqual(a.mesh.geometry.drawRange,{start:3,count:12})
  assert.deepEqual(b.mesh.geometry.drawRange,{start:0,count:9})
  assert.equal(a.mesh.geometry.getAttribute('position'),pos)
  assert.equal(a.mesh.geometry.index,null)
  // The normal near pass owns the left-hand chunk on the next frame.
  a.mesh.visible=true;b.mesh.visible=false;b.uploaded=true
  const next=render(3,0)
  assert.equal(next.upload,0)
  assert.equal(next.draws,1)
  assert.equal(next.triangles,3)
  assert.deepEqual(a.mesh.geometry.drawRange,{start:0,count:Infinity})
  view.detach('right')
  assert.deepEqual(b.mesh.geometry.drawRange,{start:0,count:Infinity})
  assert.equal(render().groups,0)
  view.attach('right',[part(3)])
  assert.equal(render().draws,1)
})

test('structure demand follows lens size, support distance and view with a hysteresis band',()=>{
  const view=new Structures('demo',scene(),150)
  const group=view.pages.get('right')![0].root
  const at=new T.Vector3(0,0,100),frame=new T.Frustum()
  assert(group.visible(at,frame,500))
  assert(!group.visible(at,frame,490))
  assert(group.visible(at,frame,490,true))
  group.shown=true
  assert(group.visible(at,frame,440))
  assert(!group.visible(at,frame,410))
  assert(!group.visible(at.setZ(149),frame,5000))
  frame.planes[0].set(new T.Vector3(0,1,0),-3)
  assert(!group.visible(at.setZ(50),frame,5000))
  assert.equal(new Structures('other',scene(),150).pages.size,0)
  const corrupt=scene()
  corrupt.groups[0].pages.right.push([0,3,2,1])
  assert.throws(()=>new Structures('demo',corrupt,150),/range/)
  assert.throws(()=>view.attach('left',[part(7)]),/Stale/)
  assert.throws(()=>view.attach('left',[part(6,0)]),/Stale/)
  view.attach('left',[part(6)])
  assert.throws(()=>view.attach('left',[part(6)]),/Stale/)
})

test('all gate spans are original, disjoint from projected road markings, with matching base and bounds',()=>{
  const atlas:Atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
  const gate=plan.groups[0]
  assert.equal(gate.source.split(':')[0],atlas.source)
  const view=new Structures(atlas.geometry.sha256,plan,170)
  const {header,data:src}=unpack<{pages:Page[]}>(readSpatialAsset(atlas.geometry))
  const bounds=new T.Box3()
  const sums=[0,0],cuts=[0,0]
  let offset=0
  for(const row of header.pages){
    const at=offset
    offset+=row[10]
    const key=row[11]
    const group=view.pages.get(key)?.[0]
    if(!group)continue
    assert.equal(group.level,row[0])
    const {header:parts,data:raw}=unpack<Fragment[]>(gunzipSync(src.subarray(at,offset)))
    let cursor=0
    for(const [chunk,part] of parts.entries()){
      const pass=decodeFragment(raw,cursor,part)
      let t=pass.next()
      while(!t.done)t=pass.next()
      cursor=t.value.at
      const range:number[]|undefined=group.spans.find(s=>s[0]===chunk)
      if(!range)continue
      const original:number=range[1],first:number=range[2],count:number=range[3]
      const [m,x,y,z,h,material]=part
      assert.equal(original,m)
      assert.equal(material,0)
      sums[row[0]]+=count
      cuts[row[0]]++
      const overlay=apron.chunks.find(s=>s.page===key&&s.chunk===chunk)
      assert(!overlay?.marks.some(([i])=>i>=first&&i<first+count))
      assert(!overlay?.covers.some(([a,n])=>a<first+count&&a+n>first))
      if(row[0]===0)continue
      const p=t.value.position
      for(let j=9*first;j<9*(first+count);j+=3)
        bounds.expandByPoint(new T.Vector3(x+p[j]*h,y+p[j+1]*h,z+p[j+2]*h))
    }
  }
  assert.deepEqual(sums,[1702,8224])
  assert.deepEqual(cuts,[6,12])
  assert.deepEqual([...bounds.min.toArray(),...bounds.max.toArray()].map(x=>+x.toFixed(4)),gate.bounds)
})
