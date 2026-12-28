// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {courtGrade,courtShoulder,courtTrim} from '../src/content/teachingCourt'
import {clamp,vadd} from '../src/kernel/math'
import {Physics,ready} from '../src/kernel/physics'
import {HZ,RADIUS,rest,type Vehicle} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {advanceChassis,parkingPose} from '../src/systems/chassis'

const def=compile(loadSources('campus'),'campus'),surface=surfaceFor(def)!,read=geometryReader(def)
const kind='relief-steps-205381523',prefix='surface.'+kind+'.'
const site=surface.layers?.relief?.entries?.sites.get(kind)
function bearing(x:number,z:number){
  const hit=surface.levels(x,z).find(h=>h.id.startsWith(prefix))
  assert(hit,'missing East Court support '+[x,z])
  return hit.y
}

// The historic source sets the design rise, not a surveyed altitude.
// Read a live stone on every course of each flight independently of that
// formula, then compare the walkable plane against the stone centre.
test('both East Court flights follow the original stone courses and flat landings',()=>{
  assert.equal(site?.host,'campus.plot.205381523')
  assert.equal(site?.source,'src/campus/terrain743/terrace743.py#bed_under')
  assert.deepEqual(site?.anchor,['595642edea0d8482',3,1862,234])
  for(const [page,chunks,faces] of [
    ['ecf1334e96941ead',[25,47,46],[2916,2936,2944,3012,2964,3028,772,724,660,744,684,692,923,933,1586,1492,1552,1618,1568]],
    ['13cbf0019aaa2b2e',[25,43,42],[1990,2002,2102,2024,2040,2056,779,791,735,755,759,827,1006,1018,1465,1469,1570,1487,1505]],
  ] as const){
    for(const [j,sourceFace] of faces.entries()){
      const chunk=chunks[j<6?0:j<14?1:2]
      const q=read({schema:1,face:{page,chunk,sourceFace},limit:1})
      assert(q.available&&q.selected)
      assert.notEqual(q.selected.placement?.status,'retired')
      const vertices=q.selected.structural?.triangle??q.selected.triangle
      const middle=(axis:number)=>{
        const a=vertices.map(t=>t[axis])
        return (Math.min(...a)+Math.max(...a))*.5
      }
      const x=middle(0),z=middle(2),y=middle(1)
      assert(Math.abs(y-(2.024-.143*(j<10?j:j+1)))<.0025,'unexpected step '+[page,sourceFace])
      assert(Math.abs(bearing(x,z)-y)<.012,'floating stone '+[x,y,z])
      assert(surface.height(x,z)<y,'soil above stone '+[x,y,z])
    }
  }
  for(const z of [551.74,561.22,570.7,605.6,613.36,621.3]){
    for(const x of [801.7,802.3,802.93])assert(Math.abs(bearing(x,z)-.594)<.006)
    assert(Math.abs(bearing(796.5,z)-bearing(818.6,z)-2.86)<.005)
  }
})

test('solid upper plinth, planted bank, R78 mouths and signed cuts remain distinct',()=>{
  const x=806.1,z=550.07
  assert(Math.abs(bearing(x,z)-2.02)<.01&&bearing(x,z)-surface.height(x,z)>1.76)
  assert(!surface.levels(x,z).some(h=>h.id.startsWith('surface.ground.')))
  for(const z of [578,588,598])for(let x=799;x<=806;x+=.25){
    const levels=surface.levels(x,z)
    assert(!levels.some(h=>h.id.startsWith(prefix)),'stone replacing grass '+[x,z])
    assert(Math.abs(surface.height(x,z)-(1.994-(x-798)/3))<.006)
  }
  for(const [x,z,y] of [[822.1,550.2,-.832],[821.6,551.33,-.810]]){
    const levels=surface.levels(x,z)
    assert(levels.some(h=>h.id==='surface.ascent-r78-d3west.25.17'&&Math.abs(h.y-y)<.012))
    assert(!levels.some(h=>h.id.startsWith(prefix)))
  }
  const row=3077*6
  assert.equal(surface.trees[row],789)
  assert.equal(surface.trees[row+2],556)
  assert(Math.abs(surface.trees[row+1]-bearing(789,556))<.015)
  const {shape,cols}=surface
  const k=(806-shape.x)/shape.step+(588-shape.z)/shape.step*cols
  assert(courtGrade(surface,k,139,-67))
  assert(!courtGrade(surface,k,139,-68))
  assert(!courtGrade(surface,k+cols*24,139,-67))
  const page='595642edea0d8482'
  assert(courtTrim(page,6,8113,111,0x99b76104,-1.23))
  assert(!courtTrim(page,6,8113,111,0x797b7705,-1.23))
  assert(!courtTrim(page,6,8113,117,0x99b76104,-1.23))
  assert(!courtTrim(page,6,8113,111,0x99b76104,-2.4))
})

test('East Court exterior uses the mounted bank and returns on both edges of the verge',()=>{
  const {shape,cols}=surface,page='595642edea0d8482'
  const k=(806-shape.x)/shape.step+(624-shape.z)/shape.step*cols
  assert(courtShoulder(surface))
  assert(courtGrade(surface,k,25,-81))
  assert(courtGrade(surface,k,25,-91)) // preceding bake
  assert(!courtGrade(surface,k,24,-81))
  assert(!courtGrade(surface,k,25,-82))
  const grass=0x99b76104,stone=0xb5ad9900,road=0x797b7705
  for(const [chunk,fragment,face] of [[9,16248,13],[10,16348,3]]){
    assert(courtTrim(page,chunk,fragment,face,grass,-1.046))
    assert(!courtTrim(page,chunk,fragment,face,stone,-1.046))
    assert(!courtTrim(page,chunk,fragment,face,grass,-1.047))
    assert(!courtTrim(page,chunk,fragment,face+1,grass,-1.046))
  }
  const layer=surface.layers!.relief!
  const edge=layer.entries!.at(page,9)!
  assert.equal(edge.anchor?.[0],30)
  assert.deepEqual(edge.extension.map(t=>[t[1],t[4],t[7]]),[[-1298,-1278,-1060],[-1329,-1312,-972]])
  // The opposite end of triangle 7 moved, but paver 59 still needs its old side.
  function returnAt(chunk:number,face:number){
    const sides=layer.groundEdges!.get(page,chunk)![7]
    for(let j=0,id=-1;j<sides.length;j+=3){
      id+=sides[j]
      if(id===face*3)return sides.slice(j+1,j+3)
    }
  }
  assert.deepEqual(returnAt(10,59),[-49,-61])
  assert.deepEqual(returnAt(3,90),[-13,-6])
  const scan=skins([797,547,817,632],-2,3)
  const skin=(x:number,z:number,ink:number)=>scan(x,z,c=>c===ink)
  // Check both physical faces of the original solid barrier at contact
  // resolution. The landing caps and the independent flight stay intact.
  function wall(x:number,z:number,y:number){
    let matched=0
    for(const row of surface.pages.get(surface.cell(x,z))??[]){
      if(!row.kind.startsWith('wall-urban')||row.support)continue
      const v=surface.triangles(row)
      for(let k=0;k<v.length;k+=9){
        if(Math.max(Math.abs(v[k+2]-z),Math.abs(v[k+5]-z),Math.abs(v[k+8]-z))>.0051)continue
        if(Math.abs(Math.min(v[k],v[k+3],v[k+6])-x+.19)<.0051&&
           Math.abs(Math.max(v[k],v[k+3],v[k+6])-x-.19)<.0051&&
           Math.abs(Math.max(v[k+1],v[k+4],v[k+7])-y)<.0051)matched++
      }
    }
    assert.equal(matched,2,'original retaining wall '+[x,z,y])
  }
  for(const [z,head,upper,landing] of [[572.4,2.606,2.676,1.246],[603.76,2.606,2.676,1.246],
    [623.005,2.360,2.414,.984]]){
    for(const [start,offset] of [[798.06,1],[803.16,11]])for(let j=0;j<9;j++){
      const x=start+.38*j+.19,y=head-.143*(offset+j)
      for(const side of [-1,1]){
        const edge=z+side*(z<620 ? .12 : .165)
        const lid=skin(x,edge-side*.003,0x80898200)
        assert(Math.abs(lid-y)<.001,'open stair wall '+[x,z])
        wall(x,edge,lid)
      }
      assert(!surface.levels(x,z).some(h=>h.id.startsWith(prefix)&&Math.abs(h.y-y)<.01))
    }
    assert(Math.abs(skin(797.87,z,0xc4c4bc00)-upper)<.001)
    assert(Math.abs(skin(802.2,z,0xc4c4bc00)-landing)<.001)
    if(z<620){
      assert(Math.abs(skin(806.2,z,0x80898200)+.0395)<.002)
      const out=z<600 ? 1 : -1
      for(const [x,d] of [[806.31,-.137],[806.32,.17],[806.6,0]])
        assert(Math.abs(skin(x,z+out*d,0x80898200)+.144)<.001)
      for(const end of z<600 ? [572.245,572.612] : [603.549,603.916])wall(806.45,end,-.144)
      assert(Math.abs(skin(806.65,z,0xc4c4bc00)+.234)<.001)
    }
  }
  for(const [id,chunk,ordinal] of [['ecf1334e96941ead',46,760],['13cbf0019aaa2b2e',40,1276],
    ['13cbf0019aaa2b2e',42,687]] as const)
    assert(layer.entries!.at(id,chunk)?.parents?.includes(ordinal))
  function sample(x:number,z:number,ink:number,limit:number){
    const gap=skin(x,z,ink)-surface.height(x,z)
    assert(Math.abs(gap)<limit,'exterior skin '+[x,z,gap])
  }
  for(let x=801;x<=802;x+=.5)for(let z=624;z<=625;z+=.5)sample(x,z,grass,.066)
  for(let x=801.5;x<=808.5;x+=.5)sample(x,623.5,grass,x<=806 ? .022 : .061)
  for(let x=815.5;x<=816;x+=.5)for(let z=625;z<=628;z+=.5)sample(x,z,stone,.055)
  // The long chord at the south wall, the upper north corner and the
  // slope at tree 3130. None of these should use a neighbouring slab.
  for(let x=808.75;x<=810.5;x+=.25)for(let z=631;z<632;z+=.25)sample(x,z,grass,.055)
  for(let x=811.25;x<=813.25;x+=.25)sample(x,548,grass,.055)
  for(const [x,z] of [[808.25,547.75],[812,547.75],[812.25,547.75]])sample(x,z,grass,.015)
  sample(802,624,grass,.02)
  sample(810,548.5,grass,.009)
  for(const [x,z] of [[810,548.75],[809.5,549],[809.75,549],[810,549],[809.5,549.25],
    [809.75,549.25],[810,549.25]])sample(x,z,grass,.04)
  // The original planting bed remains visible on the low side. A bare
  // soil-only probe there is below the actual brown planter by design.
  for(const [x,z] of [[809,549.25],[809.25,549.25],[808.75,549.5],[810.1,549.5]]){
    sample(x,z,0x51433600,.085)
    assert(skin(x,z,0x51433600)>skin(x,z,grass))
  }
  const root=3130*6
  assert(Math.abs(surface.trees[root]-812.2)<.001&&Math.abs(surface.trees[root+2]-548.8)<.001)
  assert(Math.abs(surface.trees[root+1]-skin(812.2,548.8,grass))<.025)
  sample(811.75,548.25,grass,.009)
  sample(816,626.5,stone,.015)
  for(const [a,b,c,d] of [[800.4,623.2,803.3,625],[803.3,625,806.2,624]]){
    for(let n=1;n<16;n++){
      const x=a+(c-a)*n/16,z=b+(d-b)*n/16
      assert(Math.abs(skin(x-.0005,z,grass)-skin(x+.0005,z,grass))<.002,'split lawn '+[x,z])
    }
  }
  for(let z=623;z<628.5;z+=.25)
    assert(Math.abs(skin(815.1995,z,grass)-skin(815.2005,z,stone))<.001,'open grass verge '+z)
  for(let z=626.75;z<631;z+=.25)
    assert(Math.abs(skin(816.2995,z,stone)-skin(816.3005,z,road))<.017,'open street verge '+z)
})

test('cross the exterior without a false steep face while keeping the tree and real wall',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    const at=(x:number,z:number):Vec=>[x,surface.height(x,z),z]
    for(const [x,z,u,v] of [[801,623.5,811,623.5],[800,624,812,624],[806,623.5,806,628],
      [808,623.5,808,628],[816,623.3,816,630],[810,546,810,549.45]]){
      const r=traverse(w,at(x,z),at(u,v))
      const label='exterior '+[x,z,u,v,r.error,...r.end.p]
      assert.equal(r.stage,'complete',label)
      assert.deepEqual(r.blockedBy,[],label)
      assert.equal(r.air,0,label)
      assert(r.rise<.021,label)
    }
    // At a rigid slope the round foot settles above a centre ray.
    // Use the mounted controller on both flanks of the meadow, the
    // north street lip and the strip between the tree and planter.
    for(const [x,z,u,v] of [[806.5,573,799,573],[806.5,602.5,799,602.5],[806.5,603,799,603],
      [807.5,551,807.5,548],[811,547,811,548.5],[811.5,547,811.5,548.5]]){
      const r=traverse(w,at(x,z),at(u,v))
      assert.equal(r.stage,'complete','bank '+[x,z,u,v,r.error,...r.end.p])
      assert.equal(r.air,0)
      assert.deepEqual(r.blockedBy,[])
    }
    // The two 24 cm cheeks actually rise from the turf at x=805.
    // Approach until the first contact on each, without crossing the wall.
    for(const [z,v,edge,cell] of [[574.5,572,572.52,17],[601.5,604,603.64,18]]){
      const block=traverse(w,at(805,z),at(805,v))
      assert.equal(block.error,'blocked')
      assert.equal(block.blockedBy[0]?.id,'surface.wall-urban_near.25.'+cell)
      assert(Math.abs((block.end.p[2]-edge)*Math.sign(z-v)-RADIUS)<.02)
    }
    const wall=traverse(w,at(802,623.5),at(802,628))
    assert.equal(wall.blockedBy[0]?.id,'surface.wall-urban.25.19')
    const trunk=traverse(w,at(807.5,548.5),at(812,548.5))
    assert.equal(trunk.blockedBy[0]?.id,'surface.trunk.25.17')
  }finally{w.dispose()}
})

test('walk from the lower street and back via both stairs and grass, keeping the real retaining wall',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    for(const z of [551.74,561.22,570.7,577.4,597.6,605.6,613.36,621.3]){
      const bank=z>572.28&&z<603.88
      const end=bank?796.5:788.5
      const walk=traverse(w,[818.6,-.84,z],[end,2.02,z],true)
      const id='crossing '+z+' '+walk.error+' '+walk.end.p
      assert.equal(walk.stage,'complete',id)
      assert.equal(walk.air,0,id)
      assert.deepEqual(walk.blockedBy,[],id)
      assert(walk.rise<.05&&walk.peak<.065,id)
      assert(walk.landing?.support?.startsWith(prefix)&&Math.abs(walk.landing.p[1]-2.02)<.03,id)
      const middle=walk.frames!.filter(f=>f.p[0]>798.7&&f.p[0]<805.9)
      assert(middle.length>200&&middle.every(f=>f.support?.startsWith(bank?'surface.ground.':prefix)),id)
      if(bank){
        const wall=w.physics.traceWalk([796.5,2.02,z],[794.8,2.02,z],['player'])
        assert.equal(wall?.id,'surface.wall-urban.24.18')
      }
    }
    const at=(z:number):Vec=>[818.2,surface.height(818.2,z),z]
    const street=traverse(w,at(544),at(630))
    assert.equal(street.stage,'complete',street.error)
    assert.equal(street.air,0)
    assert(street.rise<.025)
  }finally{w.dispose()}
})

test('two-wheel travel keeps both tyres on the street at the north and south lips',async()=>{
  await ready()
  const e=def.entities.find(q=>q.id==='fleet.blue')!
  for(const dir of [-1,1]){
    const x=818.2,z=dir===1?544:630,end=dir===1?630:544,yaw=dir===1?Math.PI:0
    const start:Vec=[x,surface.height(x,z),z]
    const p=new Physics(def,vadd(start,[6,0,6]))
    try{
      p.ensure(start)
      const pose=parkingPose(p,e,start,yaw)
      assert(pose)
      const v:Vehicle={yaw,speed:0,support:0,roll:pose.roll,pitch:pose.pitch,steer:0,steerRate:0,
        side:1,lastBell:-HZ,odometer:0,wheelTravel:0,frontTravel:0}
      let foot=pose.p
      for(let i=0;i<32*HZ&&(end-foot[2])*dir>.16;i++){
        p.ensure(foot)
        const move={...rest(),forward:clamp((4.2-v.speed)*.97),brake:v.speed>5.4}
        const q=advanceChassis(p,e,v,foot,move,0,true,()=>undefined)
        p.world.step()
        assert(!q.blocked,q.blocked?.id+' at '+foot)
        assert(!v.axles?.air,'tyre lost contact '+foot)
        assert(Math.abs(q.foot[1]-foot[1])<.006&&Math.abs(v.pitch)<.095,'impact at '+foot)
        foot=q.foot
      }
      assert(Math.abs(end-foot[2])<.17&&Math.abs(x-foot[0])<.03,'stalled at '+foot)
    }finally{p.dispose()}
  }
})

test('East Court / TS-004 north paving joins the timber seats without filling the old tree well',async()=>{
  if(!courtShoulder(surface))return
  const e=surface.layers!.relief!.entries!
  const {x:x0,z:z0,step}=surface.shape
  const key=(x:number,z:number)=>(x-x0)/step+(z-z0)/step*surface.cols
  for(const [x,z,old] of [[782,552,200],[782,554,191],[782,556,185],[784,554,187],[784,556,179]]){
    const k=key(x,z)
    assert.equal(surface.grid[k],201)
    assert.equal(e.heights.get(k),201-old)
    assert.equal(Math.round(surface.height(x,z,surface.grid,e.heights)*100),old)
  }
  for(const x of [778,780])for(const z of [554,556])assert(!e.heights.has(key(x,z)))
  const stone=read({schema:1,face:{page:'595642edea0d8482',chunk:4,sourceFace:3989}})
  assert(stone.available&&stone.selected)
  assert.deepEqual(stone.selected.material.rgb,[170,167,160])
  assert.deepEqual(stone.selected.triangle.map(p=>p.map(v=>Math.round(v*1000))),
    [[780680,2024,606000],[783840,2024,547000],[780680,2024,547000]])
  // The old pose is part of the simulation key. Both pairs of soles
  // should be on the measured stone approach with no new slot or offset.
  const seat=def.entities.find(e=>e.id==='street.east.3')!
  assert.deepEqual(seat.seat!.slots.map(s=>s.height),[.4848,.4893])
  const sampled:number[]=[]
  for(const slot of seat.seat!.slots)for(const side of [-1,1]){
    const x=seat.p[0]-slot.at[0]-side*.134,z=seat.p[2]-slot.at[2]+.437-side*.018
    const y=seat.p[1]+slot.at[1]-slot.height
    const h=surface.height(x,z)
    // The right pair shares the 780/554 corner with the tree well.
    // Raising it to match the slab would move the existing tree. Check
    // actual soles and the signed interpolation, not the nominal stone Y.
    assert(Math.abs(h-y)<.007,'seat '+[x,y,z,h])
    assert(Math.abs(h-2.024)<Math.abs(surface.height(x,z,surface.grid,e.heights)-2.024),'paving '+[x,z])
    sampled.push(Math.round(h*1e5))
  }
  assert.deepEqual(sampled,[200526,200794,200176,199104])
  await ready()
  const w=new World(def,true)
  try{
    const a:Vec=[781, surface.height(781,553.4),553.4],b:Vec=[786,2.02,553.4]
    for(const [start,end] of [[a,b],[b,a]]){
      const r=traverse(w,start,end,true)
      assert.equal(r.stage,'complete',JSON.stringify([r.end,r.error,r.blockedBy]))
      assert.equal(r.air,0)
      assert.deepEqual(r.blockedBy,[])
      assert(r.peak<.04&&r.rise<.011,JSON.stringify([r.peak,r.rise]))
    }
  }finally{w.dispose()}
})
