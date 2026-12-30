// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {walkSurface} from '../scripts/inspection/hs48/walkSurface'
import {roadWindows} from '../scripts/inspection/sitefit/roadWindows'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {stairPoints} from '../src/content/roadStairs'
import type {Entity,Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {AutoDrive} from '../src/systems/autodrive'
import {RoadPlanner} from '../src/systems/roadPlanner'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,g=s.roads!
const planner=new RoadPlanner(s,def.entities),walk={walkClearance:true,startRadius:1,radius:1}
const formerCourt:[number,number][]=[[-1027.35,-320.6],[-1011.6,-320.6],[-1008.75,-320.6]]
const routes=[
  {id:'hs.link.d10-11.2',z:-355.499,limit:49},
  {id:'hs.walk.d10-11.court',z:-320.6,limit:22}
]
for(const {id,z,limit} of routes){
  test(id+' / both planner directions follow the signed treads on foot',async()=>{
    await ready()
    const row=g.meta.roads.findIndex(r=>r[0]===id),line=g.meta.roads[row][4]
    const garden=!!s.west&&id==='hs.walk.d10-11.court'
    const sample=roadWindows(planner,row).windows[0]
    assert.equal(sample.walk.kind,'local')
    const a=walkSurface(s,...line[0]),b=walkSurface(s,...line.at(-1)!)
    const w=new World(def,true)
    try{
      for(const [start,end] of [[a,b],[b,a]]){
        const plan=w.space.route({point:end},'walk',start)
        assert(plan.reachable&&plan.distance<limit)
        // Bypass authored anchor shortcuts. Replay the actual unassisted
        // grid turns, including the lateral offset from the old rail cell.
        const r=planner.route(start,end,walk)
        assert(r&&r.distance<limit&&r.startGap<1&&r.endGap<1)
        if(garden){
          assert.equal(r.startGap,0)
          assert.equal(r.endGap,0)
          assert.equal(r.points.length,19)
          assert.equal(r.distance.toFixed(3),'17.588')
          assert.deepEqual(r.points[0],start)
          assert.deepEqual(r.points.at(-1),end)
        }else assert(r.points.some(p=>p[0]===-1016&&p[2]===z))
        for(const [i,q] of r.points.entries()){
          const prev=r.points[i-1]
          if(prev)assert(Math.abs(q[1]-prev[1])<=.61*plane(prev,q))
          if(garden){
            const x=start===a?-1030+i:-1012-i
            assert.equal(g.cell(q[0],q[2]),g.cell(x,-321))
            assert.equal(q[0],Math.min(-1012.032,Math.max(-1029.62,x)))
            assert(line.slice(1).some(([u,v],j)=>{
              const [l,h]=line[j]
              return q[0]>=l&&q[0]<=u&&Math.abs((q[0]-l)*(v-h)-(q[2]-h)*(u-l))<1e-8
            }))
            assert(Math.abs(q[1]+.15)<.00001)
            assert.deepEqual(q,walkSurface(s,q[0],q[2]))
          }else if(q[2]===z)assert.deepEqual(q,walkSurface(s,q[0],q[2]))
        }
        const t=traverse(w,r.points[0],r.points.at(-1)!,true,r.points.slice(1,-1))
        const note=JSON.stringify([start,t.error,t.blockedBy,t.end])
        assert.equal(t.stage,'complete',note)
        assert(t.air===0&&t.peak<.08&&t.rise<.07,note)
        if(garden){
          assert.deepEqual(t.supports,['surface.huashan-east-walk.-34.-11'])
          assert.deepEqual(t.blockedBy,[])
          w.physics.refresh(b)
          const hit=w.space.trace(b,[-1010.5,b[1],b[2]],'walk')
          assert.equal(hit.status,'blocked')
          assert.equal(hit.reason?.id,'surface.huashan-east-pier.-33.-11')
        }else assert(t.supports.some(id=>id.startsWith('surface.hsreal-east-steps.')))
        // The walker can briefly contact a riser before stepping up.
        for(const hit of t.blockedBy)assert.match(hit.id,/^surface\.hsreal-(east-steps|lower-paving)\./)
      }
    }finally{w.dispose()}
  })
}

test('Huashan / the original stair survey stays verifiable below the new garden',()=>{
  if(!s.west)return
  const survey=s.west.survey
  // The installed line replaces the old polyline in place. Give only the
  // original ground this copy of its own centre line for the source check.
  const roads=Object.create(g,{meta:{value:{...g.meta,roads:g.meta.roads.map(row=>
    row[0]==='hs.walk.d10-11.court'?[...row.slice(0,4),formerCourt]:row)}}})
  const raw=stairPoints(Object.create(survey,{roads:{value:roads}}))!
  assert.equal(raw.size,59)
  const court=stairPoints(s)!,installed=g.walk!.stairs!
  assert.equal(court.size,59)
  for(const [k,p] of court)assert.deepEqual(installed.get(k),p)
  for(const [k,[x,y,z]] of raw){
    assert.deepEqual([x,y,z],walkSurface(survey,x,z))
    if(z!==-320.6)assert.deepEqual(installed.get(k),[x,y,z])
  }
})

test('Huashan / the additional walking cells at Three and Seven sit on their own landings',async()=>{
  if(!s.west?.court)return
  const court=stairPoints(s)!,installed=g.walk!.stairs!
  // At Three the covered west return shares a cell with a higher
  // parking edge. The two east samples sit between successive risers.
  const three=new Map([
    [g.cell(-1168,-311),'link8'],[g.cell(-1167,-311),'door1'],
    [g.cell(-1151,-307),'door1'],[g.cell(-1151,-306),'door1'],
    [g.cell(-1104,-292),'door2'],[g.cell(-1103,-293),'door2']
  ])
  const seven=g.meta.roads.find(r=>r[0]==='hs.link.d07.2')![4].slice(1)
  const additions=[...installed].filter(([k])=>!court.has(k))
  assert.equal(additions.filter(([k])=>three.has(k)).length,6)
  assert.equal(additions.filter(([k])=>!three.has(k)).length,33)
  await ready()
  const w=new World(def,true)
  try{
    for(const [k,p] of additions){
      const [x,y,z]=p,door=three.get(k)
      assert.equal(k,g.cell(x,z))
      assert.deepEqual(planner.point(k,walk),p)
      assert(planner.allowed(k,walk)&&!planner.allowed(k,{riding:true}),p.join())
      assert(!s.isWet(x,z)&&Math.abs(s.roadHeight(x,z)-y)<.001,p.join())
      if(!door){
        // The west flight doubles back along the handrail. Every
        // sample must still lie on the measured centre line.
        assert(seven.slice(1).some(([b,d],i)=>{
          const [a,c]=seven[i],t=((x-a)*(b-a)+(z-c)*(d-c))/((b-a)**2+(d-c)**2)
          return t>=0&&t<=1&&Math.hypot(a+t*(b-a)-x,c+t*(d-c)-z)<.001
        }),p.join())
      }
      const entry=k===g.cell(-1094,-260)||k===g.cell(-1093,-260)
      const deck=door?'surface.hs2-inner-'+door+'-deck':
        entry?'surface.architecture-entry-2-693341424.':'surface.hs2-outer-5-deck-'
      assert(s.levels(x,z).some(h=>h.id.startsWith(deck)&&Math.abs(h.y-y)<.001),p.join())
      w.physics.refresh(p)
      const hit=w.physics.support(p,.16,.16,['player'])
      assert(hit&&Math.abs(hit.y-y)<.01,p.join())
    }
  }finally{w.dispose()}
})

test('Huashan / retain the original driving samples, closures and two-sided rail',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    for(const x of [-1024,-1016,-1008]){
      const q=walkSurface(s,x,-355.499),k=g.cell(x,q[2])
      assert(planner.allowed(k,walk))
      assert(!planner.allowed(k,{riding:true}))
      assert(!planner.allowed(k,{...walk,avoid:new Set([k])}))
      w.physics.refresh(q)
      for(const dz of [-1.75,1.75]){
        const other:Vec=[x,q[1],q[2]+dz]
        assert(!planner.clear(q,other,walk))
        const hit=w.space.trace(q,other,'walk')
        assert.equal(hit.status,'blocked')
        assert.match(hit.reason?.id??'',/^surface\.hsreal-east-rail\./)
      }
    }
  }finally{w.dispose()}
  for(const x of [-1025,-1007])assert(!planner.parking(planner.point(g.cell(x,-355))))
  for(const [i,{id}] of routes.entries()){
    const line=g.meta.roads.find(r=>r[0]===id)![4]
    const drive=(p:RoadPlanner,axis:[number,number][],flat:boolean)=>{
      const a=p.point(g.cell(...axis[0])),b=p.point(g.cell(...axis.at(-1)!))
      for(const wide of [false,true])for(const [start,end] of [[a,b],[b,a]]){
        const path=p.route(start,end,{riding:true,wide})
        assert.equal(path?.distance.toFixed(3),i===0?undefined:flat?'18.000':start===a?'19.440':'19.435')
        if(flat)assert.deepEqual(path?.points,[start,end])
      }
    }
    // The pre-grade survey shares the live road metadata. Use the signed
    // original endpoints there and the shorter, level court on the live map.
    if(i===1&&s.west)drive(new RoadPlanner(s.west.survey,def.entities),formerCourt,false)
    drive(planner,line,i===1&&!!s.west)
  }
})

test('Huashan / ride guidance to the upper entry clears the garden wall and parked cars',async()=>{
  if(!s.west)return
  await ready()
  const registered=[...s.west.edges].filter(([row])=>s.west!.streetWalls.has(row))
  for(const [row,faces] of registered){
    const body:Float32Array=s.west.streetWalls.get(row)!
    assert.equal(body.buffer,faces.buffer)
    assert(body.length>0&&body.length%9===0&&!row.support)
    if(row.kind==='huashan-east-pier')assert(body.length<faces.length)
    else assert.equal(body.length,faces.length)
  }
  const service=registered.map(([r])=>r.kind).filter(id=>/^xiyuan-(wall-|rail-|kitchen-)/.test(id))
  assert.deepEqual(service,[
    'xiyuan-wall-4','xiyuan-wall-26','xiyuan-wall-48','xiyuan-wall-70','xiyuan-wall-92','xiyuan-wall-114',
    'xiyuan-rail-6','xiyuan-rail-28','xiyuan-rail-50','xiyuan-rail-72','xiyuan-rail-94','xiyuan-kitchen-projection'
  ])
  // The parked hulls at the garden and its pier remain distinct from
  // the inner lane's two-wheeler rows and shelter posts.
  const obstacles=registered.map(([r])=>r.kind).filter(id=>!service.includes(id))
  const parked=s.west.parking.flatMap((v,i)=>v.atCourt||v.inLane?['xiyuan-parked-'+i]:[])
  assert.equal(s.west.parking.filter(v=>v.inLane).length,3)
  const walls=(block:string,count:number)=>count===1?[block+'-wall']:
    Array.from({length:count},(_,i)=>block+'-wall-'+i)
  const inner=[...walls('hs2-inner-walk1',2),...walls('hs2-inner-walk2',5),...walls('hs2-inner-walk4',1),
    ...walls('hs2-inner-walk5',4),...walls('hs2-inner-shelter',4)]
  const outer=[5,1,4,6,1].flatMap((n,i)=>walls('hs2-outer-'+(i+1),n))
  assert.deepEqual(obstacles.sort(),['huashan-east-pier','hs2-east-labcorner-wall',...parked,...inner,...outer].sort())
  const at=(x:number):Vec=>[x,s.roadHeight(x,-321),-321]
  const start=at(-1027),upper=at(-1009),foot=at(-1012)
  for(const id of ['fleet.blue','fleet.so7']){
    const w=new World(def,true)
    try{
      w.run({type:'visit',p:start,yaw:look(start,upper)},'agent');w.advance(19)
      w.run({type:'summon',id},'agent');w.advance(11)
      w.run({type:'ride',id},'agent')
      if(w.actor.transition)w.advance(w.actor.transition.duration+11)
      assert.equal(w.actor.riding,id)
      w.run({type:'pin',p:upper},'agent')
      const lift=([x,y,z]:Vec):Vec=>[x,y+.66,z]
      const scan=(a:Vec,b:Vec)=>{
        w.physics.ensure(a);w.physics.ensure(b)
        return w.physics.cast(lift(a),lift(b),.16,['player',id])?.id
      }
      assert.equal(scan(foot,at(-1011)),'surface.huashan-east-pier.-33.-11')
      assert.match(scan([-1033.57,-.73,-320.43],[-1040,-.68,-320])??'',/^surface\.xiyuan-parked-/)
      for(const plan of [w.space.route({id:'navigation.pin'},'ride'),
        w.space.route({point:start},'ride',upper)]){
        assert(plan.reachable&&plan.points.length>1)
        for(let i=1;i<plan.points.length;i++){
          const a=plan.points[i-1],b=plan.points[i]
          assert.doesNotMatch(scan(a,b)??'',/^surface\.(huashan-east-pier|xiyuan-parked-)/,JSON.stringify([id,a,b]))
        }
      }
    }finally{w.dispose()}
  }
})

test('Huashan / both vehicles drive forward to the steps, then the live footway clears the parked body',async()=>{
  if(!s.west)return
  await ready()
  const at=(x:number):Vec=>[x,s.roadHeight(x,-321),-321]
  const start=at(-1020),upper=at(-1009)
  for(const id of ['fleet.blue','fleet.so7']){
    const w=new World(def,true),a=w.actor
    try{
      w.run({type:'visit',p:start,yaw:look(start,at(-1040))},'agent');w.advance(19)
      w.run({type:'summon',id},'agent');w.advance(11)
      w.run({type:'ride',id},'agent')
      if(a.transition)w.advance(a.transition.duration+11)
      assert.equal(a.riding,id)
      w.run({type:'pin',p:upper},'agent')
      const plan=w.space.route({id:'navigation.pin'},'ride')
      assert(plan.allowed&&plan.reachable&&plan.parking&&plan.reasons.some(r=>r.code==='route.clearance'))
      const drive=new AutoDrive(),origin:Vec=[...a.p],message=drive.start(w,a.destination)
      assert.equal(message,undefined)
      for(let i=0;drive.active&&i<360;i++){
        const input=drive.sample(w,a.destination,false)
        assert(input)
        const events=w.run({type:'move',...input},'agent')
        assert(!events.some(e=>['vehicle.impact','vehicle.scraped','actor.recovered'].includes(e.type)))
      }
      assert(!drive.active&&plane(origin,a.p)>1&&plane(a.p,plan.parking)<1.2)
      // Keep the real, just-parked vehicle in the way. Follow the live
      // replan past the tree and all five steps without another visit.
      w.run({type:'dismount'},'agent')
      if(a.transition)w.advance(a.transition.duration+11)
      assert(!a.riding)
      const walk=w.space.route({point:upper},'walk')
      assert(walk.reachable)
      let frames=0
      for(const q of walk.points.slice(1)){
        while(a.p[0]>-1037&&plane(a.p,q)>.26){
          assert(frames<1020,JSON.stringify([id,a.p,q]))
          w.request({type:'look',yaw:look(a.p,q),pitch:-.12})
          w.request({type:'move',forward:1,right:0})
          for(let i=0;i<3;i++){
            const events=w.step()
            assert(a.grounded&&!events.some(e=>['actor.blocked','actor.recovered','actor.travelled','command.rejected'].includes(e.type)))
            frames++
          }
        }
        if(a.p[0]<=-1037)break
      }
      assert(a.p[0]<=-1037&&a.p[1]<-.6)
    }finally{w.dispose()}
  }
})

test('Huashan / new furniture still blocks the raised path and missing treads fail closed',()=>{
  const [x,y,z]=walkSurface(s,-1016,-355.499)
  const rail={p:[x,y+.7,z-.3],body:{shape:'box',mode:'fixed',size:[.2,1.4,.2]}} as Entity
  assert(!new RoadPlanner(s,[rail]).allowed(g.cell(x,z),walk))
  const missing=Object.assign(Object.create(s),{levels:(u:number,v:number)=>
    s.levels(u,v).filter(q=>u!==x||!q.id.startsWith('surface.hsreal-east-steps.'))})
  assert.throws(()=>stairPoints(missing),/Stale Huashan stair/)
  if(s.west){
    const noGarden=Object.assign(Object.create(s),{levels:(u:number,v:number)=>
      s.levels(u,v).filter(q=>u!==x||!q.id.startsWith('surface.huashan-east-walk.'))})
    assert.throws(()=>stairPoints(noGarden),/Stale Huashan stair landing/)
    for(const i of [-1011,-1010,-1009])assert(!g.walk!.stairs!.has(g.cell(i,-320.6)))
  }
})
