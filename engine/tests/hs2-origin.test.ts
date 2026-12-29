// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {onRoad,roadPoint} from '../src/content/huashanAvenue'
import {approach,atEntry,entryY,entryT} from '../src/content/hs2Survey'
import type {Vec} from '../src/content/schema'
import {look} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {parkingPose} from '../src/systems/chassis'
import {traverse} from '../scripts/inspection/entries/replay'

const def=compile(loadSources('campus'),'campus')
const s=surfaceFor(def)!
const west=onRoad(s,'871201137.0'),east=onRoad(s,'1062376769.0'),hill=onRoad(s,'871350035.0')
function surface([x,,z]:Vec):Vec{
  return [x,s.roadHeight(x,z),z]
}

test('Huashan Road / both carriageways stay on the joined paving across the bank pages',()=>{
  // At m=37.002 the old height query switched from the buried roadbed
  // to page 204, reporting a false 61 mm kink over a 530 mm chord.
  for(const line of [west,east])for(const t of [-1.05,0,1.05]){
    const height=(a:number)=>surface(line.at(a,t))[1]
    for(let i=0;i<=210;i++){
      const a=37.002+(i-44)*.5
      const [x,y,z]=surface(line.at(a,t))
      assert(s.levels(x,z).some(hit=>hit.id.startsWith('surface.hs-avenue-')&&
        Math.abs(hit.y-y)<.001),'lost the pavement at '+[a,t,x,z])
      assert(Math.abs(y-(height(a-.265)+height(a+.265))*.5)<.012,'vertical seam at '+[a,t,x,z])
    }
  }
})

test('Huashan 17 / retain both lane crossings and walk the live directions through the court and scooter row',async()=>{
  const axis=(id:string)=>s.roads!.meta.roads.find(q=>q[0]===id)![4]
  const court=axis('hs.path.d17-court'),south=axis('hs.path.d17-s')
  for(const line of [court,south])for(const lane of ['1062376769.0','871201137.0']){
    const street=axis(lane)
    const hits=line.filter(([a,b])=>street.some(([x,z])=>a===x&&b===z))
    assert.equal(hits.length,1,'missing or duplicate crossing on '+lane)
  }
  await ready()
  const w=new World(def,true)
  const foot=([x,z]:number[]):Vec=>[x,s.roadHeight(x,z),z]
  try{
    for(const line of [court,south]){
      const a=foot(line[0]),b=foot(line.at(-1)!)
      for(const [from,to] of [[a,b],[b,a]]){
        w.physics.refresh(from)
        w.physics.ensure(from)
        w.physics.ensure(to)
        const plan=w.space.route({point:to},'walk',from)
        assert(plan.reachable)
        // A reachable grid plan alone could cut across the glazed wall
        // or a parked bike. Walk its actual turns, then retrace them.
        const trip=traverse(w,from,to,false,plan.points.slice(1,-1))
        assert.equal(trip.stage,'complete',trip.error)
        assert.equal(trip.air,0)
      }
    }
  }finally{w.dispose()}
})

test('Huashan 17 / the lowered pavement continues under the bike ramp without a hanging lip',()=>{
  for(const k of [-11,-8,-4,-2.6,0,4,8]){
    let last=entryY(k)
    for(let i=0;i<=65;i++){
      const [x,,z]=atEntry(k,entryT(k,1)+.03+.1*i)
      const y=s.roadHeight(x,z)
      assert(y>s.height(x,z)+.012,'exposed soil at '+k+'/'+i)
      assert(Math.abs(y-last)<.06,'step at '+k+'/'+i)
      last=y
    }
    assert(last>entryY(k)+.4)
  }
})

test('Huashan 17 / relocated lamps and the forecourt palm keep their contacts outside the lane',()=>{
  for(const k of [25.828,50.785,58.824]){
    const [x,,z]=atEntry(k,entryT(k,1)+.54)
    const rows=s.pages.get(s.cell(x,z))!
    const heads=rows.filter(r=>r.kind===(k>55?'wall-urban_near':'hsreal-lamp'))
    let count=0
    for(const row of heads){
      const p=s.triangles(row)
      for(let j=0;j<p.length;j+=3){
        const [u,t]=approach(p[j],p[j+2])
        if(Math.abs(u-k)>.23||Math.abs(t)>9)continue
        assert(t>entryT(u,1)+.28,'pole intrudes on the lane at '+k)
        count++
      }
    }
    assert(count>=24,'missing lamp contacts at '+k)
  }
  const [x,,z]=s.trees.subarray(4492*6,4492*6+3)
  const [u,t]=approach(x,z)
  assert(t>entryT(u,1)+.5)
  assert(s.forest.get(s.cell(x,z))?.includes(4492*6))
})

test('Xiyuan and Ziwei West / remove the old flared entrances from the wheel paths',()=>{
  // The left kerb ends at a stone bollard and descends to the service
  // opening over 1.11 m. Retain the first survey's sample positions,
  // distinguishing the raised walk, exterior soil and wheel paths.
  const absolute=(k:number,t:number)=>surface(atEntry(k,t))[1]
  for(let a=12;a<=20;a+=.125){
    for(const t of [-2.09,-1.05,.68,1.92,3.16,4.74]){
      const [x,y,z]=surface(roadPoint(s,a,t))
      const [k,v]=approach(x,z),h=entryY(k)
      if(v< -10.35&&k<51.49){
        assert(y<=h+.135&&h-y<.42,'rear foot of kerb at '+[a,t,k,v])
        assert(s.levels(x,z).some(hit=>Math.abs(hit.y-y)<.001))
      }else{
        const rise=v>=entryT(k,-1)||v< -10.35?0:.135*Math.min(1,Math.max(0,(52.6-k)/1.11))
        assert(Math.abs(y-h-rise)<.003,'misplaced walk at '+[a,t,k,v,y,h,rise])
      }
    }
    const k=64.64-a,y=absolute(k,-1.8)
    for(const t of [-5.76,-4.15,-2.8,.71,1.98]){
      assert(Math.abs(absolute(k,t)-y)<.036,'stair apron in the lane at '+[k,t])
    }
  }
  for(let k=52.6;k<=57.5;k+=.125){
    const y=absolute(k,-3)
    for(const t of [-12,-10.35,-8.6,-6.26,-5.2,-2.8,1.7])
      assert(Math.abs(absolute(k,t)-y)<.012,'vertical step in service opening at '+[k,t])
  }
  for(let a=53.75;a<=55.75;a+=.125){
    const [x,,z]=roadPoint(s,a,-1.65),[k]=approach(x,z)
    const oldWheel=surface(roadPoint(s,a,-1.65))
    assert(Math.abs(oldWheel[1]-entryY(k))<.003,'retained wheel sample at '+a)
    assert(Math.abs(absolute(k,-3.94)-absolute(k,.95))<.03,'raised survey corner at '+a)
    assert(Math.abs(surface(roadPoint(s,a,.95))[1]-entryY(k)-.135)<.003,'lost raised walk at '+a)
  }
  const right=(a:number,t:number)=>surface(hill.at(a,t))[1]
  for(let a=42;a<=52;a+=.125){
    const y=right(a,0)
    for(const t of [-3.45,-2.52,-.79,.79,2.52,3.45]){
      const h=right(a,t)
      assert(Math.abs(h-y)<.029,'old brick walk in the road at '+[a,t])
      assert(Math.abs(h-(right(a-.25,t)+right(a+.25,t))*.5)<.011,'kink at '+[a,t])
    }
    // The independent upper walk keeps its original grade and identity.
    const [x,h,z]=hill.at(a,7.6)
    assert(Math.abs(h-s.west!.survey.height(x,z))<.001)
  }
  assert(right(52,0)-right(42,0)>.64)
})

test('Huashan west entrance / live wheel fits agree with the pavement and the booth remains solid',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    const bike=w.defs.get('fleet.blue')!,car=w.defs.get('fleet.street.teaching-hatch')!
    const angle=-150.35673204252282*Math.PI/180,c=Math.cos(angle),d=Math.sin(angle)
    const gate=(a:number,t:number):Vec=>[-1258.885+c*t-d*a,0,-664.865-d*t-c*a]
    const routes:[(a:number,t:number)=>Vec,number,number,number][]=[
      [west.at,34,39,0],[west.at,119,130,0],[hill.at,42,52,1.83],[gate,18,46,-.92],
      [east.at,14,38,0],[west.at,85,114,0],[gate,30,58,-4.75],[gate,46,58,.1]
    ]
    for(const [at,lo,hi,t] of routes){
      w.physics.refresh(surface(at((lo+hi)*.5,t)))
      for(let a=lo;a<=hi;a+=.5){
        const p=surface(at(a,t))
        w.physics.ensure(p)
        const support=w.physics.support(p,.25,.27)
        assert(support&&Math.abs(support.y-p[1])<.012,'contact differs at '+p)
        for(const sign of [-1,1])for(const vehicle of [bike,car]){
          const pose=parkingPose(w.physics,vehicle,p,look(p,at(a+sign*.4,t)))
          assert(pose&&Math.abs(pose.p[1]-p[1])<.031,'lost a wheel at '+[vehicle.id,a,t,sign])
        }
      }
    }
    // Walk across the old island inside the relocated western guardrail.
    // The actual desk stands between the two lane centrelines farther south.
    const oldA=surface(gate(28.3,.55)),oldB=surface(gate(28.3,2.72))
    w.physics.refresh(oldA)
    w.physics.ensure(oldB)
    assert.equal(w.space.trace(oldA,oldB,'walk').status,'clear')
    const a=surface(gate(65.031-12.22,-.55)),b=surface(gate(65.031-12.22,-4.23))
    w.physics.refresh(a)
    w.physics.ensure(b)
    const booth=w.space.trace(a,b,'walk')
    assert.equal(booth.status,'blocked')
    assert.match(booth.reason?.id??'',/^surface\.hs2-checkpoint-wall/)
  }finally{w.dispose()}
})
