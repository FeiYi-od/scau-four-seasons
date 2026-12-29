// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {onRoad,roadPoint} from '../src/content/huashanAvenue'
import {approach,atEntry,entryY,entryT,eastBase,gateT,gateY,roadLevel} from '../src/content/hs2Survey'
import {build,drape} from '../src/content/hs2Origin'
import {build as checkpoint,drape as dressGate} from '../src/content/hs2Checkpoint'
import {gradeFurnishings,Lot} from '../src/view/xiyuanWest'
import type {Vec} from '../src/content/schema'
import {look,plane} from '../src/kernel/math'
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

test('Huashan Road / both approach lamps and their collision boxes stand on the right walk',async()=>{
  const bytes=gunzipSync(readFileSync('public/models/hsnorth.glb.gz'))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')
  gradeFurnishings(scene,s.west!)
  const lamps=scene.getObjectByName('hsnorth-lamp-0')
  assert(lamps instanceof Mesh)
  const p=lamps.geometry.getAttribute('position')
  for(const [station,side] of [[26.63,3.26],[51.53,3.21]]){
    const [x,y,z]=atEntry(station,side,.135)
    const row=s.pages.get(s.cell(x,z))?.find(row=>{
      if(row.kind!=='hsreal-lamp')return false
      const [a,,b]=s.triangles(row)
      return Math.hypot(a-x,b-z)<.25
    })
    assert(row,'lamp contact not indexed at '+station)
    const faces=s.triangles(row)
    for(let i=0;i<faces.length;i+=3){
      assert(Math.hypot(faces[i]-x,faces[i+2]-z)<.19)
      const [u,t]=approach(faces[i],faces[i+2])
      assert(t>entryT(u,1))
    }
    let foot=0,head=0
    for(let i=0;i<p.count;i++){
      const [u,t]=approach(p.getX(i),p.getZ(i))
      if(Math.abs(u-station)>2||t<entryT(u,-1))continue
      if(p.getY(i)<y+4.5){
        assert(t>entryT(u,1),'lamp intrudes into the road at '+[u,t])
        if(Math.hypot(p.getX(i)-x,p.getZ(i)-z)<.35&&Math.abs(p.getY(i)-y)<.01)foot++
      }else if(p.getY(i)>y+5.5)head++
    }
    assert(foot>0&&head>0,'incomplete approach lamp at '+station)
  }
})

test('Huashan Road / the fence return and street furniture leave the surveyed fork open',()=>{
  let corner=0,pole=0
  build(s,()=>undefined,(_key,points,deck)=>{
    if(deck)return
    for(let i=0;i<points.length;i+=3){
      const [x,y,z]=points.slice(i,i+3)
      if(x< -1192||x> -1170||z< -555||z> -543)continue
      const road=roadLevel(x,z)
      assert(road===undefined||y<=road+.18,'obstruction in the turn at '+[x,y,z])
      if(Math.hypot(x+1183.92,z+545.76)<.24&&y>3.8)corner++
      if(Math.hypot(x+1183.68,z+543.34)<.13&&y>5.1)pole++
    }
  })
  assert(corner>0&&pole>0,'missing wall return or camera pole')
})

test('West entrance / the white pole clears the centre line and sits on the right pavement',()=>{
  const [x,y,z]=atEntry(58.8,3.75,.135)
  assert(s.levels(x,z).some(hit=>hit.id.includes('hs2-origin-deck')&&Math.abs(hit.y-y)<.003))
  const page=s.pages.get(s.cell(x,z))?.find(r=>r.key==='surface.wall-urban_near.-37.-17')
  assert(page)
  const post=s.triangles(page)
  let count=0
  for(let j=0;j<post.length;j+=3){
    assert(Math.hypot(post[j]+1179.13,post[j+2]+530.13)>.16)
    if(Math.hypot(post[j]-x,post[j+2]-z)<.14)count++
  }
  assert.equal(count,24)
})

test('Ziwei West / the old fork lamp and its collision faces share a seat behind the kerb',()=>{
  const x=-1184.819,z=-549.704
  const row=s.pages.get(s.cell(x,z))?.find(page=>page.key==='surface.wall-urban_near.-38.-18')
  assert(row)
  const p=s.triangles(row)
  let count=0
  for(let i=0;i<p.length;i+=3){
    assert(Math.hypot(p[i]+1191.187,p[i+2]+550.497)>.13)
    if(Math.hypot(p[i]-x,p[i+2]-z)<.13)count++
  }
  assert.equal(count,24)
  const post=Int16Array.of(0,1741,0,0,7721,0,-870,7750,360)
  const ink=Uint8Array.of(86,94,95,0,86,94,95,0,169,175,173,0)
  dressGate(s,post,ink,-1191.187,0,-550.497,.001,1)
  assert.deepEqual([...post],[6368,1925,793,6368,7905,793,5498,7934,1153])
  assert.equal(roadLevel(x,z),undefined)
})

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

test('Ziwei West / the fork has one low rubber strip across both wheel paths',()=>{
  for(const t of [-3.18,-1.62,.14,1.48,3.25]){
    for(const offset of [-.46,0,.46]){
      const [x,y,z]=surface(hill.at(21.55+offset,t))
      const base=roadLevel(x,z)!
      assert(Math.abs(y-base-(offset===0?.024:0))<.002)
      if(offset===0)assert(s.levels(x,z).some(p=>p.id.startsWith('surface.hs2-origin-hump')&&Math.abs(y-p.y)<.001))
    }
  }
})

test('Huashan 17 / retain both lane crossings and walk the live directions through the court and scooter row',async()=>{
  const axis=(id:string)=>s.roads!.meta.roads.find(q=>q[0]===id)![4]
  const court=axis('hs.path.d17-court'),south=axis('hs.path.d17-s')
  // Both entrances need room for a standing start on the return leg.
  assert.deepEqual(court.at(-1),[-1153.787,-528.999])
  assert.deepEqual(south.at(-1),[-1118.122,-509.24])
  assert.deepEqual(south.at(-1),axis('hs.walk.d17-18.3')[0])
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
      const [x,y,z]=b,start:Vec=[x,y+.018,z]
      w.physics.refresh(start)
      w.physics.ensure(start)
      assert(!w.physics.standBlocker(start,['player']),'blocked return at '+start)
      const events=w.run({type:'visit',p:start,yaw:look(b,a)})
      assert(!events.some(e=>e.type==='command.rejected'),'rejected return at '+start)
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
        assert(trip.landing&&plane(trip.landing.p,to)<.17&&Math.abs(trip.landing.p[1]-to[1])<.07)
        assert(plane(trip.end.p,from)<.17&&Math.abs(trip.end.p[1]-from[1])<.07)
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
  for(const [k,side] of [[26.63,3.26],[51.53,3.21],[58.8,3.75]]){
    const [x,,z]=atEntry(k,side)
    const rows=s.pages.get(s.cell(x,z))!
    const heads=rows.filter(r=>r.kind===(k>55?'wall-urban_near':'hsreal-lamp'))
    let count=0
    for(const row of heads){
      const p=s.triangles(row)
      for(let j=0;j<p.length;j+=3){
        const [u,t]=approach(p[j],p[j+2])
        if(Math.abs(u-k)>.23||Math.abs(t)>9)continue
        assert(t>entryT(u,1)+.28,'pole intrudes on the lane at '+k)
        // The 250 mm square base reaches 177 mm at its corners.
        assert(Math.hypot(p[j]-x,p[j+2]-z)<(k>55 ? .1 : .18),'off-centre contact at '+k)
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

// F0032–0041 and F0066–0074. The stone side draws in, then
// sweeps out towards the junction. The iron fence stays put.
test('West gate / the stone kerb, walk and asphalt share the surveyed bend',()=>{
  const gate=onRoad(s,'871201136.0')
  for(const [u,t] of [[15,-3.73],[20,-3.72],[30,-3.55],[40,-3.68],[45,-3.82],[50,-3.92],[55.5,-3.60]])
    assert(Math.abs(gateT(u,-1)-t)<.035,'lost stone-side bend at '+u)
  for(let j=80;j<=555;j++){
    const u=j*.1,edge=gateT(u,-1),other=gateT(u,1)
    assert(Math.abs(other-3.6)<.002,'moved fence side at '+u)
    assert(edge-eastBase(u)>1.98,'pinched pavement at '+u)
    for(const t of [edge+.01,other-.01]){
      const [x,,z]=gate.at(u,t),h=roadLevel(x,z)
      assert(h!==undefined&&Math.abs(s.roadHeight(x,z)-h)<.003,'missing asphalt at '+[u,t])
    }
    for(const t of [edge-.01,edge-1.45,other+.01]){
      const [x,,z]=gate.at(u,t),h=s.roadHeight(x,z)
      assert(Math.abs(h-gateY(u)-.11)<.003,'missing walk at '+[u,t])
      assert(s.levels(x,z).some(q=>q.id.includes('hs2-checkpoint-deck')&&Math.abs(q.y-h)<.003))
    }
  }
})

test('West gate / the inbound edge stripe leaves the stone-side shoulder clear',()=>{
  const gate=onRoad(s,'871201136.0')
  let stripes=0
  class Paint extends Lot{
    override quad(a:Vec,b:Vec,c:Vec,d:Vec,ink:number){
      // The adjacent lamp shafts use the same white as this 109 mm line.
      if(ink!==0xecece5||Math.abs(Math.hypot(b[0]-a[0],b[2]-a[2])-.109)>.001)return
      const x=(a[0]+b[0]+c[0]+d[0])*.25,z=(a[2]+b[2]+c[2]+d[2])*.25
      const {s:u,t}=gate.project(x,z)
      if(u<14||u>50||t>0||a[1]>2)return
      const gap=t-gateT(u,-1)
      assert(gap>.82&&gap<.99,'paint clearance at '+[u,t,gap])
      const h=roadLevel(x,z)
      assert(h!==undefined&&Math.abs((a[1]+b[1]+c[1]+d[1])*.25-h-.0025)<.001)
      stripes++
    }
  }
  checkpoint(s,(p,label)=>label.includes('红砖花栏')||label.includes('外接人行')?new Paint(s.west!,p,0):undefined)
  assert(stripes>=72)
})

// Shared corners of WSP triangles 418, 457, 476 and 478. Their
// opposite ends extend beyond the last surveyed face at 28 m.
test('Ziwei West / asphalt emerges flush with the end of the fork',()=>{
  const posts=[[-1173.4,-558.7],[-1170.7,-557.4],[-1171.4,-556.3],[-1171,-555.5],[-1172.3,-556]]
  for(const [x,z] of posts){
    const plane=roadLevel(x,z)
    assert(plane!==undefined)
    const delta=s.west!.delta(x,z)
    for(const depth of [.091,.55]){
      const y=plane-depth-delta
      const raw=Int16Array.of(0,0,0)
      drape(s,raw,Uint8Array.of(121,123,119,5),x,y,z,.001,0)
      const gap=plane-(y+.001*raw[1]+delta)
      if(depth>.38)assert.equal(raw[1],0,'raised a buried face')
      else assert(gap>.005&&gap<.013,'low asphalt at '+[x,z,gap])
    }
  }
})
