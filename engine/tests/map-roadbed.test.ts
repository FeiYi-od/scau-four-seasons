// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {ContactLayers} from '../src/content/contactLayers'
import {Roadbed,type RoadbedSpec} from '../src/content/roadbed'
import {SiteCuts} from '../src/content/siteCuts'
import {SurfaceData} from '../src/content/surface'
import {RoadRefinement} from '../src/content/roadRefinement'
const sha='a'.repeat(64)
const sample=():RoadbedSpec=>({schema:1,navigation:sha,grid:[[1,-31,15],[4,27,16]],roots:[[0,18,64]]})
test('roadbed / validate complete authored state before changing either grid or trunks',()=>{
  const grid=new Int16Array([0,-31,-23,11,27,21]),trees=new Float32Array([50,.18,99,3,8,7])
  const s=sample(),before=grid.slice(),roots=trees.slice()
  assert.throws(()=>new Roadbed(s,'unrelated'),/stale/)
  for(const bad of [
    {...s,grid:[s.grid[0],[4,28,9]]},
    {...s,grid:[s.grid[0],[1,15,9]]},
    {...s,grid:[s.grid[0],[6,0,9]]},
    {...s,roots:[[0,19,32]]},
    {...s,roots:[[0,18,32768]]}
  ]){
    assert.throws(()=>new Roadbed(bad as RoadbedSpec,sha).mount(grid,trees),/roadbed/)
    assert.deepEqual(grid,before);assert.deepEqual(trees,roots)
  }
  const layer=new Roadbed(s,sha)
  layer.mount(grid,trees)
  assert.deepEqual([...grid],[0,15,-23,11,16,21])
  assert.deepEqual(trees,new Float32Array([50,.64,99,3,8,7]))
  assert.throws(()=>layer.mount(grid,trees),/Conflicting roadbed grid row 1/)
})
test('roadbed / reject a stale layer or a second owner instead of relying on file order',()=>{
  const ref={path:'campus/roadbed.bin.gz',sha256:sha,bytes:100}
  const source={contact:{...ref,path:'contact'},geometry:{...ref,path:'geometry'},textures:[],
    navigation:{...ref,path:'roads'},layers:[ref]}
  const data=Buffer.from(JSON.stringify({schema:1,name:'roadbed',geometry:sha,contact:sha,supports:[],pages:[],roadbed:sample()}))
  const packet=Buffer.concat([Buffer.alloc(4),data]);packet.writeUInt32LE(data.length)
  assert.ok(new ContactLayers(source,[packet]).roadbed)
  assert.throws(()=>new ContactLayers({...source,navigation:undefined},[packet]),/stale/)
  assert.throws(()=>new ContactLayers({...source,layers:[ref,{...ref,path:'campus/second.gz'}]},[packet,packet]),/roadbed/)
})
test('roadbed / limit render edits to signed vertices, preserving face identity',()=>{
  const ref={path:'campus/roadbed.bin.gz',sha256:sha,bytes:100}
  const address={page:'test-page',chunk:2,faces:1,fragment:3}
  function layer(lower:NonNullable<RoadbedSpec['render']>[number]['lower']){
    return new Roadbed({...sample(),render:[{...address,lower}]},sha,ref,[[0,0,0,4,0,0,0,0,0,0,0,'test-page']])
  }
  assert.throws(()=>layer([[0,2,3]]),/lowering/)
  assert.throws(()=>layer([[3,2,1]]),/vertex/)
  assert.throws(()=>layer([[1,2,1],[1,1,0]]),/vertex/)
  const y=layer([[0,3,1],[2,12,10]])
  const p=new Int16Array([1,3,5,6,9,3,4,8,1]),copy=p.slice()
  y.render('test-page',1,3,p)
  assert.throws(()=>y.render('test-page',2,2,p),/Stale/)
  assert.throws(()=>y.render('test-page',2,3,p),/Conflicting/)
  assert.deepEqual(copy,p)
  p[7]=12
  y.render('test-page',2,3,p)
  assert.deepEqual([...p],[1,1,5,6,9,3,4,10,1])
})

test('roadbed / shared street and building block has distinct face owners before and after streaming',()=>{
  const address={page:'street',chunk:1,fragment:2,faces:4}
  const pages:import('../src/content/surface').Page[]=[[0,0,0,6,0,0,0,0,0,0,0,'street']]
  const cuts=new SiteCuts([{site:'classroom',asset:'hall',sha256:sha,grid:[],physical:[],
    render:[{...address,drop:[[1,1]],lower:[[6,19,13]]}]}],pages)
  const row:import('../src/content/roadbed').RoadCorrection={...address,lower:[[2,7,5]],protect:[3]}
  const road=new Roadbed({...sample(),render:[row]},sha,{path:'campus/roadbed.bin.gz',bytes:100,sha256:sha},pages)
  cuts.verifyRoadbed([row])
  for(const keep of [true,false]){
    const p=Int16Array.from({length:36},(_,i)=>i)
    cuts.render('street',1,2,p,keep)
    road.render('street',1,2,p)
    assert.equal(p[7],5)
    assert.equal(p[19],13)
    assert.equal(p[13],keep?13:10)
    assert.deepEqual([...p.slice(27)],[27,28,29,30,31,32,33,34,35])
  }
  // Even a different vertex on the same face conflicts. Protect-only
  // spans and stale source geometry must fail before the first frame.
  for(const v of [3,4,5,6,7,8])
    assert.throws(()=>cuts.verifyRoadbed([{...row,lower:[[v,7,2]]}]),/Conflicting roadbed/)
  for(const protect of [[1],[2]])assert.throws(()=>cuts.verifyRoadbed([{...row,protect}]),/Conflicting roadbed/)
  for(const stale of [{fragment:1},{faces:5}])
    assert.throws(()=>cuts.verifyRoadbed([{...row,...stale}]),/Conflicting roadbed/)
})

function land(){
  const h=Buffer.from(JSON.stringify({schema:1,x:0,z:0,width:6,height:2,tile:2,step:2,trees:0,pages:[]}))
  const b=Buffer.concat([Buffer.alloc(4),h,Buffer.alloc(18)])
  b.writeUInt32LE(h.length)
  const t=new SurfaceData(b)
  t.grid.set([13,34,21,60,17,42,14,65])
  return t
}
test('roadbed / unload and remount either side of a non-planar tile seam without a crack',()=>{
  const s=land(),r=new RoadRefinement(s,[[16,7],[17,17],[30,10],[44,-4]])
  function mesh(i:number){
    const positions=new Float32Array([2*i,s.grid[i]/100,0,2*i+2,s.grid[i+1]/100,0,
      2*i,s.grid[i+4]/100,2,2*i+2,s.grid[i+5]/100,2])
    const {v,indices}=r.refine(i,0,positions,new Uint32Array([0,2,1,1,2,3]))
    let area=0
    // A centroid inside every contact face must agree with the lookup
    // on both parent diagonals. No missing or double-covered floor.
    for(let k=0;k<indices.length;k+=3){
      const [a,b,c]=[0,1,2].map(n=>indices[k+n]*3)
      const coord=(d:number)=>(v[a+d]+v[b+d]+v[c+d])/3
      const x=coord(0),z=coord(2),y=s.height(x,z)+.01*r.offset(i,x/2-i,z/2)
      assert.ok(Math.abs(coord(1)-y)<1e-6)
      const size=((v[b+2]-v[a+2])*(v[c]-v[a])-(v[b]-v[a])*(v[c+2]-v[a+2]))*.5
      assert.ok(size>0);area+=size
    }
    assert.equal(area,4)
    return Array.from({length:v.length/3},(_,k)=>Array.from(v.slice(3*k,3*k+3)))
  }
  const seam=(i:number)=>mesh(i).filter(([x])=>x===2).sort((a,b)=>a[2]-b[2])
  const right=seam(1)
  assert.equal(right.length,5)
  assert.deepEqual(seam(0),right)
  assert.equal(mesh(2).length,4)
  assert.deepEqual(seam(1),right)
})
test('roadbed / reject corners, overlaps, omitted floors and wet samples',()=>{
  const s=land()
  assert.throws(()=>new RoadRefinement(s,[[17,4],[17,5]]),/sample/)
  assert.throws(()=>new RoadRefinement(s,[[4,8]]),/survey/)
  assert.throws(()=>new RoadRefinement(s,[[13,8]]),/cell/)
  s.gaps[0]=2
  assert.throws(()=>new RoadRefinement(s,[[17,8]]),/cell/)
  s.gaps[0]=0;s.wet[0]=2
  assert.throws(()=>new RoadRefinement(s,[[17,8]]),/Conflicting/)
})
test('roadbed / local paving guards extend the existing cover index and reject stale faces',()=>{
  const ref={path:'campus/roadbed.bin.gz',sha256:sha,bytes:100}
  const layer=(protect:number[])=>new Roadbed({...sample(),render:[{
    page:'street',chunk:2,faces:4,fragment:2,lower:[[0,3,1]],protect
  }]},sha,ref,[[0,0,0,6,0,0,0,0,0,0,0,'street']])
  const r=layer([0,3]),existing=[1]
  assert.deepEqual(r.protect('street',2,existing),[1,0,3])
  assert.deepEqual(existing,[1])
  assert.equal(r.protect('street',1,existing),existing)
  assert.throws(()=>layer([4]),/paving/)
  assert.throws(()=>layer([1,1]),/paving/)
  assert.throws(()=>layer([2,1]),/paving/)
})
