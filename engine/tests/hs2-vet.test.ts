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
import {onRoad} from '../src/content/huashanAvenue'
import {build,meshes,parking} from '../src/content/hs2Vet'

const world=compile(loadSources('campus'),'campus')
const s=surfaceFor(world)!
const road=onRoad(s,'871350035.0')

test('Ziwei West / both banks leave the 7.2 m carriageway open',()=>{
  let supports=0,edges=0
  build(s,()=>undefined,(name,points,deck)=>{
    assert.equal(points.length%9,0)
    for(let i=0;i<points.length;i+=9){
      const [x,y,z,a,b,c,u,v,w]=points.slice(i,i+9)
      assert([x,y,z,a,b,c,u,v,w].every(Number.isFinite))
      const q=road.project((x+a+u)/3,(z+c+w)/3)
      assert(q.d>=3.595,name+' crosses the traffic lane at '+q.s)
      if(deck){
        assert((c-z)*(u-x)-(a-x)*(w-z)>1e-7,'folded floor in '+name)
        supports++
      }else{
        assert(!(q.s>126.25&&q.s<133.46&&q.t<0&&q.t> -12),'blocked clinic entrance')
        assert(!(q.s>143&&q.s<146&&q.t>0&&q.t<17),'blocked veterinary garage')
        edges++
      }
    }
  })
  assert(supports>0&&edges>0)
})

test('Ziwei West / hospital, garage and shared court ramps reach the street',()=>{
  for(const [u,end] of [[33,-12],[67,-18],[126.75,-12],[128,-12],[130,-12],[131.5,-12],[133,-12],[144,17.9],[146,17.9],[220.76,38.6]]){
    let last=0
    for(let i=34;i<=Math.round(Math.abs(end)*10);i++){
      const [x,,z]=road.at(u,Math.sign(end)*i*.1)
      const y=s.roadHeight(x,z)
      if(i>34)assert(Math.abs(y-last)<.055,'step at '+u+', offset '+i/10)
      last=y
    }
    if(u>=126.75&&u<=133)assert(Math.abs(last-10.56)<.006)
  }
})

test('Ziwei West / all four tyres use their own installed slab',()=>{
  const cars=parking(s)
  assert(cars.length>0)
  for(const {x,y,z,yaw,tilt,roll,w,axle} of cars){
    const dx=-Math.sin(yaw),dz=-Math.cos(yaw)
    for(const a of [-axle,axle])for(const b of [-w,w]){
      const tx=x+dx*a-dz*b,tz=z+dz*a+dx*b
      const tyre=y+Math.tan(tilt)*a+Math.tan(roll)*b
      const installed=s.roadHeight(tx,tz)
      assert(Math.abs(tyre-installed)<.021,'wheel off slab at '+tx+', '+tz)
      assert(s.levels(tx,tz).some(q=>q.id.startsWith('surface.hs2-vet-')&&Math.abs(q.y-installed)<.006))
    }
  }
})

test('Ziwei West / the 17–18 brick path stops at the kerb',async()=>{
  const raw=gunzipSync(readFileSync('public/models/hsnorth.glb.gz'))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const entry=scene.getObjectByName('hsnorth-entries-mesh')
  assert(entry instanceof Mesh)
  meshes(scene,s.west!)
  const attr=entry.geometry.getAttribute('position')
  let toe=0
  for(let i=0;i<attr.count;i++){
    const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i)
    const {s:u,t}=road.project(x,z)
    if(u<47.26||u>49.36||t<0||t>4.4)continue
    assert(t>3.6,'brick path extends past the street edge')
    if(t<3.68&&y>4.33){
      assert(Math.abs(y-s.roadHeight(x,z))<.04)
      toe++
    }
  }
  assert(toe>0)
})

test('Ziwei West / low parking kerb meets the original seven 47 entrance treads',()=>{
  for(const u of [179,180]){
    const top=(t:number)=>{
      const [x,,z]=road.at(u,t)
      return Math.max(...s.levels(x,z).map(row=>row.y).filter(y=>y<12))
    }
    let y=top(13.07)
    const treads=new Set<number>()
    for(let j=132;j<=156;j++){
      const h=top(j/10)
      assert(h>=y-.008&&h<=y+.191,'unreachable entrance step at '+u+', '+j/10)
      if(h-y>.1)treads.add(Math.round(h*100))
      y=h
    }
    assert.equal(treads.size,7)
    assert(Math.abs(y-11.19)<.01)
  }
  const level=(u:number,t:number)=>{
    const [x,,z]=road.at(u,t)
    return s.roadHeight(x,z)
  }
  assert(Math.abs(level(202,13.69)-level(202,13.61))<.17)
  assert(Math.abs(level(215.01,10.24)-level(214.99,10.24))<.018)
})

test('Ziwei West / front doors have four risers, and the college ramp meets their landing',()=>{
  // Use short cross-sections at the centres of the doors, not the roof
  // or the terrain below the raised court. Sample both edges of each riser.
  function profile(start:number,end:number,at:(t:number)=>[number,number],expected:number,count:number){
    let before:number|undefined,n=0
    for(let i=0;i<=90;i++){
      const [x,z]=at(start+(end-start)*i/90)
      const level=s.roadHeight(x,z)
      assert(Number.isFinite(level)&&level<12,'selected the rooftop at '+x+', '+z)
      if(before!==undefined){
        const rise=level-before
        assert(rise>=-.009&&rise<.171,'unreachable door at '+x+', '+z)
        if(rise>.09)n++
      }
      before=level
    }
    assert.equal(n,count)
    assert(before!==undefined&&Math.abs(before-expected)<.006)
  }
  const college=(u:number)=>(d:number):[number,number]=>
    [-953.999+.16948*u-.98553*d,-575.944+.98553*u+.16948*d]
  profile(6.25,1.22,college(3.64),10.983,4)
  profile(6.25,1.22,college(6.286),10.983,0)
  const hospital=(u:number)=>(t:number):[number,number]=>{
    const [x,,z]=road.at(u,t)
    return [x,z]
  }
  // Keep the previous centre line as an independent check of the
  // continuous parking slab. Check both sides of the moved stair too.
  profile(-12.41,-15.89,hospital(123.61),10.56,0)
  for(const u of [109.56,111.09,112.69]){
    profile(-12.41,-15.89,hospital(u),10.56,0)
    profile(-15.89,-24.33,hospital(u),10.56,0)
    profile(-24.33,-26.44,hospital(u),11.184,4)
  }
})

test('Ziwei West / the low yard has a continuous gable, a free footway and a reachable south door',()=>{
  const roof=(x:number,z:number)=>s.levels(x,z).filter(q=>q.id.includes('architecture-roof-45b2af78'))
  for(const x of [-962.3,-959,-953.7,-947.4]){
    assert.equal(roof(x,-600).length,0)
    for(const z of [-605.04,-607.89,-608.11,-610.3,-614.44]){
      const levels=roof(x,z)
      assert(levels.length&&levels.every(l=>l.y>6&&l.y<7.3),'missing or displaced shed roof')
    }
  }
  for(let u=238;u<290;u++){
    const [x,,z]=road.at(u,-7.1)
    assert(s.levels(x,z).some(q=>q.id.startsWith('surface.hs2-vet-rail-deck')))
  }
  const start=road.at(257,-8.38)[0]
  let h=s.roadHeight(start+.31,-603.96),steps=0
  for(let i=0;i<17;i++){
    const y=s.roadHeight(start-.296*(i+.5),-603.96)
    assert(y<=h+.002&&h-y<.183,'step down to the low yard at '+i)
    if(h-y>.1)steps++
    h=y
  }
  assert.equal(steps,16)
  assert(Math.abs(h-s.roadHeight(-953.7,-603.96))<.006)
  for(const x of [-945.7,-932.906]){
    const z=-619.088
    const eave=s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-vet-canopy-deck'))
    assert(eave&&eave.y>s.roadHeight(x,z)+2.5,'roof selected as a driving surface')
  }
})

test('Ziwei West / only the retreated shed moves on the campus map',()=>{
  const shell=world.entities.find(e=>e.plot?.key==='45b2af78-9ace-4946-b5af-07f898801d71')
  assert(shell?.plot)
  assert.equal(shell.plot.base,2.94)
  assert.equal(shell.p[1],shell.plot.base)
  assert(Math.abs(shell.p[2]+610.308)<.001)
  assert.equal(shell.plot.floorsHint,'1')
  const outline=shell.plot.shape[0][0]
  for(const [x,z] of outline)
    assert(s.levels(x,z).some(q=>q.id.includes('architecture-roof-45b2af78')))
  const adjacent=world.entities.find(e=>e.plot?.key==='b18660cd-9eef-44ca-9dad-bb3233ec88f4')
  assert(adjacent?.plot)
  assert.deepEqual(adjacent.p,[-958.174,2.02,-629.005])
})
