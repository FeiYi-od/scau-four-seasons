// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {northBasin,northCourt,retiredCourt} from '../src/content/zhuyuanCourt'
import source from '../src/content/zhuyuanCourt.json'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const campus=compile(loadSources('campus'),'campus'),s=surfaceFor(campus)!
const relief=s.layers!.relief!,entries=relief.entries!,pages=new SpatialPages(campus.atlas!,'.')
const blocks=source.blocks.map(([page,chunk,fragment])=>{
  assert(typeof page==='string'&&typeof chunk==='number')
  const b=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
  assert.equal(b.fragment,fragment)
  return b
})

// Reproject both the removed and retained triangles from the original
// WSP. Reading the draped mesh would simply sample our own output.
function projection(slot:number,face:number,x:number,z:number){
  const b=blocks[slot],[n,ox,oy,oz,q]=b.part
  assert(face>=0&&face<n)
  const p=Array.from(b.position.subarray(face*9,face*9+9),(v,j)=>[ox,oy,oz][j%3]+v*q)
  const [ax,ay,az,bx,by,bz,cx,cy,cz]=p
  const d=(bz-az)*(cx-ax)-(bx-ax)*(cz-az)
  assert(d>1e-7)
  const u=((z-az)*(cx-ax)-(x-ax)*(cz-az))/d,v=((bz-az)*(x-ax)-(bx-ax)*(z-az))/d
  assert(Math.min(u,v,1-u-v)>-1e-7)
  return ay+(by-ay)*u+(cy-ay)*v
}

test('Zhuyuan / replace only dry columns between a retired upper and its surviving bed',()=>{
  const approved=retiredCourt(s,entries.spec)!
  assert.equal(approved.size,69)
  for(const [x,z,prior,value,top,retired,ground,bed]of source.nodes){
    const k=(z-s.shape.z)/2*s.cols+(x-s.shape.x)/2
    assert(approved.has(k)&&!s.isWet(x,z))
    assert(Math.abs(projection(top,retired,x,z)-prior/100)<.0066)
    assert(Math.abs(projection(ground,bed,x,z)-value/100)<.00501)
    const block=blocks[ground],ink=block.ink.subarray(bed*12,bed*12+4).join()
    assert(ink==='153,183,97,4'||ink==='174,170,153,0')
    assert.equal(Math.round(s.height(x,z,s.grid,entries.heights)*100),prior)
    assert.equal(Math.round(s.height(x,z)*100),value)
  }
  const plan=entries.spec
  assert.equal(retiredCourt(s,{...plan,recipes:plan.recipes!.filter(r=>r!==northCourt&&r!==northBasin)}),undefined)
  for(const j of [0,1,2]){
    const coarse=plan.coarse.map(row=>row.slice() as typeof row)
    coarse.find(r=>approved.has(r[0]))![j]++
    assert.throws(()=>retiredCourt(s,{...plan,coarse}),/Stale Zhuyuan courtyard/)
  }
})

test('Zhuyuan / the eight low cells follow the lawn under the retired planting',()=>{
  const plan=entries.spec,approved=retiredCourt(s,plan)!
  const keys=new Set<number>()
  for(const [x,z,prior,value,top,retired,ground,bed]of source.basin){
    const k=(z-s.shape.z)/2*s.cols+(x-s.shape.x)/2
    keys.add(k)
    assert(value>prior&&value-prior<=70&&!approved.has(k)&&!s.isWet(x,z))
    assert.equal(blocks[top].ink.subarray(retired*12,retired*12+4).join(),'98,114,64,0')
    assert.equal(blocks[ground].ink.subarray(bed*12,bed*12+4).join(),'153,183,97,4')
    assert(projection(top,retired,x,z)>value/100)
    assert(Math.abs(projection(ground,bed,x,z)-value/100)<.00501)
    assert.equal(Math.round(s.height(x,z,s.grid,entries.heights)*100),prior)
    assert.equal(Math.round(s.height(x,z)*100),value)
  }
  assert.equal(keys.size,8)
  assert.equal(s.height(-196,266),-.16)
  assert(Math.abs(projection(5,1,-196,266)-projection(5,59,-196,266))<1e-6)
  const coarse=plan.coarse.filter(row=>!keys.has(row[0]))
  assert.throws(()=>retiredCourt(s,{...plan,coarse}),/Stale Zhuyuan courtyard/)
  const recipes=plan.recipes!.filter(r=>r!==northBasin)
  assert.deepEqual(retiredCourt(s,{...plan,coarse,recipes}),approved)
})

test('Zhuyuan / close only the exposed end of 208 down to the original shared turf edge',()=>{
  const page='cbf5a1c7cd3205a9',edge=relief.groundEdges!.get(page,17)!
  let corner=-1
  const sides=new Map<number,number[]>()
  for(let i=0;i<edge[7].length;i+=3){
    corner+=edge[7][i]
    sides.set(corner,edge[7].slice(i+1,i+3))
  }
  assert.deepEqual(sides.get(3*207),[-19,-19])
  assert.deepEqual(sides.get(3*208),[-19,0])
  const block=blocks.find(b=>b.fragment===11673&&b.ref.page===page)!
  assert.deepEqual([...block.position.subarray(208*9,208*9+6)],[-4000,-6016,-3700,-7400,-5986,-3700])
  const raw=relief.fan(page,16)![7].find(r=>r[0]===40)![2]
  assert(raw.some((v,i)=>i%3===0&&v===1000&&raw[i+1]===-35&&raw[i+2]===-700))
  assert(raw.some((v,i)=>i%3===0&&v===-2400&&raw[i+1]===14&&raw[i+2]===-700))
})

test('Zhuyuan / feet settle on the two galleries and old stairs while the lobby remains above',async()=>{
  await ready()
  const world=new World(campus,true)
  try{
    for(const [x,z,grade]of [[-182,268,-.05],[-244,268,.24],[-212,266,.23],[-212,256,-.22]]){
      const p:[number,number,number]=[x,grade+.015,z]
      world.physics.refresh(p)
      world.physics.ensure(p)
      const events=world.run({type:'debug.pose',p,yaw:0,pitch:0},'debug')
      assert(!events.some(e=>e.type==='command.rejected'))
      world.advance(36)
      const a=world.actor
      assert(a.grounded&&Math.abs(a.p[1]-grade)<.02&&Math.hypot(a.p[0]-x,a.p[2]-z)<.01)
      assert(world.physics.support(a.p,.15,.32,['player'])?.id.startsWith('surface.ground.'))
    }
    assert.equal(s.height(-182,278),1.79)
    const levels=s.levels(-212,278)
    for(const [kind,y]of [['floor',3.1],['roof',7.71]]as const)
      assert(levels.some(r=>r.id.startsWith('surface.central-zhuyuan-'+kind+'.')&&Math.abs(r.y-y)<.001))
  }finally{world.dispose()}
})
