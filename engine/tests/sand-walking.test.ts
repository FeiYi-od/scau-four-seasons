// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {enterWorld} from '../src/app/entry'
import {replay} from '../src/kernel/replay'
import {SandBed,SAND_PIT,sandFor} from '../src/systems/sand'
import {sandRim,sandRimHeight} from '../src/systems/sandRim'
import {Ground,off,drivingQuery} from '../next/src/ground'
import {Game,blank} from '../next/src/sim'
import {pace} from '../next/src/locomotion'

await ready()
const def=compile(loadSources('campus'),'campus')
const {cx,cz,baseY}=SAND_PIT
const near=(v:number,expected:number,tol=.001)=>assert(Math.abs(v-expected)<tol,[v,expected].join(' vs '))
function fitted(z:number,yaw=0){
  const g=new Ground(surfaceFor(def)!,[],[],false),bed=new SandBed()
  g.useSand(bed)
  const s=new Game(g,undefined,undefined,false),p=s.p
  p.place({x:cx,y:baseY,z});p.yaw=yaw;p.last=p.point();s.refresh()
  return {g,s,p,bed}
}

test('campus / the signed field supports the full runway up to the painted perimeter',()=>{
  const {g}=fitted(cz)
  const {left,right,start,end}=sandRim
  try{
    for(let i=0;i<=12;i++)for(let j=0;j<=54;j++){
      const {x,z}=off({x:cx,z:cz},SAND_PIT.yaw,left+(right-left)*i/12,start+(end-start)*j/54)
      const y=g.data.height(x,z)
      near(y,baseY-.068)
      const surface=g.sand!.probe(x,z,y)
      assert(surface,'missing footing at '+[x,z])
      if(!i||i===12||!j||j===54)near(surface.height,baseY+sandRim.deck)
    }
    assert.equal(g.sand!.bed.revision,0)
  }finally{g.world.free()}
})

test('campus / the shared approach link walks both ways and replays without a debug pose',()=>{
  const w=new World(def)
  try{
    enterWorld(w,'here_11272_1160_180_0_840')
    w.advance(24)
    const a=w.actor,bed=w.sand!.bed
    near(a.p[0],cx);near(a.p[2],-116);near(a.p[1],baseY+sandRim.deck)
    for(const direction of [1,-1]){
      const end=direction===1?cz+6:-116,revision=bed.revision
      if(direction===-1)w.run({type:'look',yaw:0,pitch:-.12})
      w.request({type:'move',forward:1,right:0})
      for(let i=0;i<900&&(a.p[2]-end)*direction<0;i++){
        const y=a.p[1]
        w.step()
        assert(a.grounded&&Math.abs(a.p[1]-y)<.09)
      }
      w.run({type:'move',forward:0,right:0})
      w.advance(15)
      assert((a.p[2]-end)*direction>=0&&bed.revision>=revision+4)
    }
    assert.deepEqual(replay(def,w.recording).snapshot.state.actor,a)
  }finally{w.dispose()}
})

test('campus / crossing the actual sand strip in both directions loads alternating pins and restores pace',()=>{
  const pressure:number[]=[]
  for(const run of [false,true]){
    const sign=run?-1:1,yaw=run?Math.PI:0
    const {g,s,p,bed}=fitted(cz-6*sign,yaw)
    try{
      const steps:number[]=[],load:number[]=[]
      s.onFootfall=(a,i)=>{
        const pin=a.stride.feet[i],shoe=off(pin,pin.yaw,0,.058)
        const patch=bed.contact(shoe.x,shoe.z)
        if(!patch||Math.abs(p.z-cz)>4)return
        near(p.y,patch.height)
        assert(patch.height<baseY-.005&&patch.pressure>.1)
        if(steps.length)assert.notEqual(i,steps.at(-1))
        steps.push(i);load.push(patch.pressure)
      }
      const target=run?pace.run:pace.walk
      let slow=0
      for(let i=0;i<700&&(p.z-cz)*sign<6;i++){
        const before=p.y
        s.step({...blank(),run,yaw,move:1})
        assert(p.grounded&&Math.abs(p.y-before)<.09)
        if(Math.abs(p.z-cz)<3&&p.speed<target*.9)slow++
      }
      assert((p.z-cz)*sign>=6&&steps.length>=4&&slow>30)
      near(p.speed,target)
      near(p.y,baseY+(sign>0?-.068:sandRim.deck))
      pressure.push(load.reduce((a,b)=>a+b)/load.length)
    }finally{g.world.free()}
  }
  assert(pressure[1]>pressure[0])
})

test('campus / all four rubber slopes, corner seams and the runway support feet without stamping',()=>{
  const {g,s,p,bed}=fitted(cz-6)
  const {width,length,yaw}=SAND_PIT
  const {rimX,rimZ,lipY,capY,deck,capAt,slopeAt}=sandRim
  try{
    for(const [r,y] of [[capAt/2,(lipY+capY)/2],[.16,capY],[(slopeAt+1)/2,(capY+deck)/2],[1,deck]]){
      for(const i of [-1,0,1])for(const j of [-1,0,1]){
        if(!i&&!j)continue
        const q=off({x:cx,z:cz},yaw,i*(width/2+rimX*r),j*(length/2+rimZ*r))
        p.place({...q,y:baseY})
        s.step(blank())
        near(p.y,baseY+y)
        assert(p.grounded)
      }
    }
    assert.equal(bed.revision,0)
  }finally{g.world.free()}
  const w=new World(def,true)
  try{
    w.run({type:'debug.pose',p:[cx,baseY,cz-7],yaw:Math.PI,pitch:0},'debug')
    w.request({type:'move',forward:.5,right:0})
    let uphill=0
    for(let i=0;i<180&&w.actor.p[2]<cz-4.6;i++){
      w.step()
      const [x,y,z]=w.actor.p,height=sandRimHeight(x,z)
      if(height===undefined)break
      near(y,height)
      if(height>baseY+deck+.01)uphill++
      assert.equal(sandFor(w)!.revision,0)
      assert(w.actor.grounded)
    }
    assert(uphill>=4)
  }finally{w.dispose()}
})

test('campus / one standing load, no airborne contacts, a deeper two-foot touchdown and an unchanged tyre plane',()=>{
  const {g,s,p,bed}=fitted(cz)
  try{
    for(let i=0;i<90;i++)s.step(blank())
    const first=p.y,standing=bed.revision
    assert.equal(standing,2)
    assert(first<baseY-.002)
    s.step({...blank(),actions:['jump']})
    for(let i=0;i<40&&p.grounded;i++)s.step(blank())
    assert(!p.grounded)
    let frames=0
    while(!p.grounded&&frames++<90){
      assert.equal(bed.revision,standing)
      s.step(blank())
    }
    assert(p.grounded&&frames>25&&p.y<first-.01)
    assert.equal(bed.revision,standing+2)
    const heights=[-.085,.085].map(dx=>g.floor(cx+dx,cz,baseY+.2))
    near(p.y,(heights[0]+heights[1])*.5)
    near(g.floor(cx+.085,cz,baseY+.2,1,R.QueryFilterFlags.EXCLUDE_SENSORS,drivingQuery),baseY-.068)
    for(let i=0;i<90;i++)s.step(blank())
    assert.equal(bed.revision,standing+2)
  }finally{g.world.free()}
})

test('campus / sprinting from the north runway loads sand only at touchdown',()=>{
  const {g,s,p,bed}=fitted(cz-13)
  try{
    const run={...blank(),run:true,move:1}
    for(let i=0;i<65;i++)s.step(run)
    near(p.speed,pace.run)
    s.step({...run,actions:['jump']})
    for(let i=0;i<30&&p.grounded;i++)s.step(run)
    assert(!p.grounded&&p.z<cz-SAND_PIT.length/2)
    let airborneOverSand=false
    for(let i=0;i<60&&!p.grounded;i++){
      if(bed.contact(p.x,p.z))airborneOverSand=true
      assert.equal(bed.revision,0)
      near(p.speed,pace.run)
      s.step(run)
    }
    assert(airborneOverSand&&p.grounded&&p.y<baseY-.02)
    assert.equal(bed.revision,2)
    for(let i=0;i<8;i++)s.step(run)
    assert(p.speed<pace.run*.85)
  }finally{g.world.free()}
})

test('campus / a deck or inclined support over the sand keeps its own height and speed',()=>{
  for(const slope of [false,true]){
    const {g,s,p,bed}=fitted(cz)
    try{
      const angle=slope?.12:0,y=slope?baseY-.046:baseY+.024
      const c=g.world.createCollider(R.ColliderDesc.cuboid(1,.02,2)
        .setRotation({x:0,y:0,z:Math.sin(angle/2),w:Math.cos(angle/2)})
        .setTranslation(cx,y-.02/Math.cos(angle),cz))
      g.names.set(c.handle,slope?'surface.ground.test':'deck.test')
      s.refresh()
      for(let i=0;i<36;i++)s.step({...blank(),move:1})
      near(p.speed,pace.walk);near(p.y,y)
      assert.equal(bed.revision,0)
    }finally{g.world.free()}
  }
})

test('campus / world footsteps, landing, a validated reload and the step back onto hard ground',()=>{
  const w=new World(def,true),bed=sandFor(w)!
  try{
    w.run({type:'debug.pose',p:[cx,baseY,cz],yaw:Math.PI,pitch:0},'debug')
    w.advance(20)
    const first=w.actor.p[1],standing=bed.revision
    assert.equal(standing,2)
    w.run({type:'jump'})
    assert(!w.actor.grounded)
    for(let i=0;i<100&&!w.actor.grounded;i++){
      assert.equal(bed.revision,standing)
      w.step()
    }
    const land=w.events.since(0,{type:'actor.landed'}).events.at(-1)
    assert(land?.data?.surface==='soil'&&w.actor.grounded&&w.actor.p[1]<first-.01)
    const save=w.save(),afterLanding=bed.revision
    assert(!('sand' in save.state)&&!('sand' in save.state.actor))
    const invalid=structuredClone(save)
    invalid.state.actor.stride=2
    assert.throws(()=>w.load(invalid),/invalid-stride/)
    assert.equal(bed.revision,afterLanding)
    w.load(save)
    assert(!bed.pressure.some(Boolean))
    w.advance(15)
    near(w.actor.p[1],first)
    w.request({type:'move',forward:1,right:0})
    const steps:string[]=[]
    for(let i=0;i<300&&w.actor.p[2]<cz+5.7;i++){
      for(const e of w.step())if(e.type==='actor.footstep'&&e.data?.surface==='soil'){
        const foot=String(e.data.foot)
        assert.notEqual(steps.at(-1),foot);steps.push(foot)
        const [x,y,z]=e.data.at as number[]
        near(y,bed.contact(x,z)!.height)
      }
      assert(w.actor.grounded)
    }
    assert(steps.length>=3&&w.actor.p[2]>=cz+5.7)
    near(w.actor.v[2],2.92);near(w.actor.p[1],baseY-.068+.012,.004)
  }finally{w.dispose()}
})
