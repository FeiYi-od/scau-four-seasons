// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh,Ray,Vector3} from 'three'
import {Lot} from '../src/view/xiyuanWest'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {onRoad} from '../src/content/huashanAvenue'
import {build,meshes,parking} from '../src/content/hs2Vet'

const world=compile(loadSources('campus'),'campus')
const s=surfaceFor(world)!
const road=onRoad(s,'871350035.0')

test('Animal hospital / the near tiled pier hides the canopy return and reveals the first letter in passing',()=>{
  type Point=[number,number,number]
  const faces:Vector3[][]=[],signs=new Map<string,(u:number,v:number)=>Point>()
  class Lobby extends Lot{
    override tri(a:Point,b:Point,c:Point){
      faces.push([new Vector3(...a),new Vector3(...b),new Vector3(...c)])
    }
  }
  build(s,(p,label)=>label.includes('门厅与东翼')?new Lobby(s.west!,p,0):undefined,undefined,
    (_,text,at)=>{if(text.startsWith('华南农业大学')||text.startsWith('SOUTH CHINA'))signs.set(text,at)})
  const title=signs.get('华南农业大学动物医院'),english=signs.get('SOUTH CHINA AGRICULTURAL UNIVERSITY VETERINARY HOSPITAL')
  assert(title&&english&&faces.length)
  function hidden(eye:Point,p:Point){
    const a=new Vector3(...eye),b=new Vector3(...p),q=new Vector3()
    const ray=new Ray(a,b.clone().sub(a).normalize())
    return faces.some(([u,v,w])=>ray.intersectTriangle(u,v,w,false,q)&&a.distanceTo(q)<a.distanceTo(b)-.01)
  }
  // Adjacent right-lane cameras f0126 / f0127. Sample the actual sign
  // plane, independently of font availability in a headless test.
  const before:Point=[-1100.6521,9.5993,-569.7489],after:Point=[-1098.3259,9.7063,-570.3273]
  assert(hidden(before,title(0,.5)))
  assert(hidden(before,title(.39,.5)))
  assert(!hidden(after,title(.39,.5)))
  assert(!hidden(before,title(1,.5)))
  assert(hidden(before,english(0,.5)))
  assert(!hidden(before,english(6,.5)))
})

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

test('Ziwei West / 47 west brick return clears both recessed glass faces',async()=>{
  const raw=gunzipSync(readFileSync('public/models/hsscience.glb.gz'))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const block=scene.getObjectByName('hsscience-8503653-0')
  assert(block instanceof Mesh)
  meshes(scene,s.west!)
  const pos=block.geometry.getAttribute('position')
  let brick=false,core=false
  for(let i=0;i<pos.count;i++){
    if(Math.abs(pos.getY(i)-9.873)>.005)continue
    const x=pos.getX(i),z=pos.getZ(i)
    assert(Math.hypot(x+1044.931,z+562.555)>.01,'former wall in west parking court')
    if(Math.hypot(x+1038.449,z+558.81)<.015)brick=true
    if(Math.hypot(x+989.65,z+570.59)<.015)core=true
  }
  assert(brick&&core)
  const corners=[[-1037.957,-555.24],[-1039.701,-554.773],[-1038.619,-550.877]]
  build(s,()=>undefined,(_,p,deck)=>{
    if(deck)return
    for(let i=0;i<p.length;i+=3){
      const k=corners.findIndex(([x,z])=>Math.hypot(x-p[i],z-p[i+2])<.01)
      if(k>=0)corners.splice(k,1)
    }
  })
  assert.deepEqual(corners,[])
})

test('Ziwei West / low parking kerb meets the original seven 47 entrance treads',()=>{
  for(const u of [181,181.7,182.4]){
    const top=(t:number)=>{
      const [x,,z]=road.at(u,t)
      return Math.max(...s.levels(x,z).map(row=>row.y).filter(y=>y<12))
    }
    let y=top(15.88)
    const treads=new Set<number>()
    for(let j=159;j<=187;j++){
      const h=top(j/10)
      assert(h>=y-.008&&h<=y+.191,'unreachable entrance step at '+u+', '+j/10)
      if(h-y>.1)treads.add(Math.round(h*100))
      y=h
    }
    assert.equal(treads.size,7)
    assert(Math.abs(y-11.19)<.01)
  }
  // The old seven-step footprint is now clear, and the walk behind
  // the row of cars continues to the new foot without dropping away.
  for(const u of [179,180,181,182]){
    for(const t of [13.9,14.4,14.9,15.4,15.9]){
      const [x,,z]=road.at(u,t),rows=s.levels(x,z)
      assert(!rows.some(p=>p.id.includes('architecture-entry-1-8503653')))
      assert(rows.some(p=>p.id.includes('hs2-vet-garage-deck')&&p.y>10&&p.y<10.2))
    }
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
  // Retain the independent parking slab sections. The green west
  // wing ends at 112.02. Check both sides of the stair beyond it.
  for(const u of [109.56,111.09,112.69,123.61])
    profile(-12.41,-15.89,hospital(u),10.56,0)
  for(const u of [113.04,114.57,116.17]){
    profile(-12.41,-15.89,hospital(u),10.56,0)
    profile(-15.89,-24.33,hospital(u),10.56,0)
    profile(-24.33,-26.44,hospital(u),11.184,4)
  }
})

test('Ziwei West / the banyan planter and the right footway meet the tree bases',()=>{
  for(const [id,u,t] of [[427,112.81,-7.13],[4565,120.56,4.95],[12091,100.87,-8.64]]){
    const [x,y,z]=s.trees.slice(id*6,id*6+3)
    const q=road.project(x,z),h=s.roadHeight(x,z)
    assert(Math.abs(q.s-u)<.03&&Math.abs(q.t-t)<.03)
    assert(h>=y&&h-y<.065)
  }
  for(const u of [118,120,122,126]){
    const [x,,z]=road.at(u,3.83)
    for(const t of [4.1,4.6,5.2,6.1]){
      const [a,,b]=road.at(u,t)
      const h=s.roadHeight(a,b)
      assert(Math.abs(h-s.height(x,z)-.074)<.025)
    }
  }
})

test('Ziwei West / the west reader and service drive clear the three lamp sockets',()=>{
  const pages=new Set([...s.pages.values()].flat().filter(row=>row.key==='surface.wall-urban_near.-37.-18'||row.key==='surface.wall-urban_near.-36.-18'))
  const seats=[[38.67,-5.22],[56.22,-4.26],[73.25,-4.26]]
  const counts=[0,0,0]
  for(const row of pages){
    const p=s.triangles(row)
    for(let j=0;j<p.length;j+=3){
      const x=p[j],z=p[j+2]
      if(x< -1170||x> -1121||z< -574||z> -560)continue
      const q=road.project(x,z)
      assert(!(q.s>59.57&&q.s<70.95&&q.t< -3.6&&q.t> -9),'post inside service drive')
      for(const [i,[u,t]] of seats.entries()){
        if(Math.abs(q.s-u)<.19&&Math.abs(q.t-t)<.19)counts[i]++
      }
    }
  }
  assert.deepEqual(counts,[24,24,24])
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

test('Ziwei West / court entry stays clear and the rear gable has its own roof contacts',()=>{
  const row=s.pages.get(s.cell(-982.285,-583.965))?.find(p=>p.key==='surface.wall-urban_near.-31.-19')
  assert(row)
  const points=s.triangles(row)
  let remaining=0
  for(let i=0;i<points.length;i+=3){
    if(Math.hypot(points[i]+982.285,points[i+2]+583.965)<.25)
      assert(points[i+1]<7,'ghost lamp in the college drive')
    if(Math.hypot(points[i]+964.025,points[i+2]+595.38)<.25&&points[i+1]>10)remaining++
  }
  assert(remaining>0,'the opposite lamp is independent')
  for(const [x,z] of [[-960.219,-631.042],[-965.1725,-636.0935],[-970.13,-641.08]]){
    const q=s.levels(x,z).find(p=>p.id.startsWith('surface.hs2-vet-canopy-deck'))
    assert(q&&Math.abs(q.y-8.165)<.06,'rear roof missing at '+x+', '+z)
  }
})

test('Ziwei West / first lab drive clears the pole, hydrant and two flared trunks',()=>{
  const edge=(u:number,t:number)=>[-901.65+.638736456*u-.76942559*t,-600.31+.76942559*u+.638736456*t] as const
  for(const u of [5.57,6.51,7.69]){
    let last=0
    // f0210–0216: the utility cover and hydrant are on the rising
    // apron. The former t=12.4 court plane cut across that slope.
    for(let j=37;j<=169;j++){
      const [x,z]=edge(u,j/10)
      const layers=s.levels(x,z).filter(p=>p.id.startsWith('surface.hs2-east-animal-deck'))
      assert.equal(layers.length,1,'missing or stacked pavement at '+u+', '+j)
      const h=layers[0].y
      if(last)assert(h>=last-.001&&h-last<.0182,'step in lab drive at '+u+', '+j)
      if(j===74)assert(h>3.62&&h<3.74)
      if(j===103)assert(h>4.09&&h<4.22)
      if(j===124)assert(h>4.46&&h<4.55)
      if(j>=163)assert(Math.abs(h-5.137)<.002)
      last=h
    }
  }
  for(const [u,t] of [[8.506,4.736],[13.08,4.309]]){
    const [x,z]=edge(u,t)
    let rooted=false
    for(let i=0;i<s.trees.length;i+=6)
      if(Math.hypot(x-s.trees[i],z-s.trees[i+2])<.05)rooted=true
    assert(rooted,'missing trunk at lab station '+u)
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

// F0192–0218. W01Q and W01J put the steeper descent before the
// low courtyard. Compare two secants on each wheel track, removing
// the rubber speed hump from the roadway datum.
test('Ziwei West / the yard descent eases before the laboratory turn',()=>{
  for(const d of [-3.4,-.58,0,.58,3.4]){
    const height=(u:number)=>road.at(u,d)[1]
    const upper=(height(232)-height(255))/23
    const lower=(height(260)-height(280))/20
    assert(upper>.063&&upper<.074,'shallow upper approach at '+d)
    assert(lower>.041&&lower<.057,'steep approach to the junction at '+d)
    assert(upper-lower>.01,'missing grade change at '+d)
  }
  // The retained footway has a separate crossfall. Inspect both
  // edges and the centre all the way to the sloping approach.
  for(const d of [-3.73,-5.61,-8.35]){
    let last:number|undefined
    for(let u=238;u<=280;u+=.25){
      const [x,base,z]=road.at(u,d)
      const slab=s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-vet-rail-deck.'))
      assert(slab&&slab.y>base+.067,'buried footway at '+[u,d])
      if(last!==undefined)assert(Math.abs(last-slab.y)<.022,'step at '+[u,d])
      last=slab.y
    }
  }
})

test('Ziwei West / the last yellow dash sits on the installed pavement',async()=>{
  const raw=gunzipSync(readFileSync('public/models/hsanimal.glb.gz'))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  const lane=scene.getObjectByName('hsanimal-road_mesh-0')
  assert(lane instanceof Mesh)
  const pos=lane.geometry.getAttribute('position'),ink=lane.geometry.getAttribute('color')
  const dash:number[]=[]
  for(let i=0;i<pos.count;i++){
    const {s:u,d}=road.project(pos.getX(i),pos.getZ(i))
    if(u<290.7||u>293.2||d>.065)continue
    const rgb=Math.round(ink.getX(i)*255)<<16|Math.round(ink.getY(i)*255)<<8|Math.round(ink.getZ(i)*255)
    if(rgb===0xd99732)dash.push(i)
  }
  assert(dash.length>=4)
  meshes(scene,s.west!)
  for(const i of dash){
    const gap=pos.getY(i)-s.roadHeight(pos.getX(i),pos.getZ(i))
    assert(gap>.005&&gap<.023,'detached yellow dash '+gap)
  }
})

// F0113–0115. Check the real finish vertices against the tyre plane.
// Both ends and both outside edges must enter the underlying asphalt.
test('Ziwei West / the diagonal panels follow the climbing asphalt',()=>{
  type Point=[number,number,number]
  let low=0,top=0
  class Panels extends Lot{
    override quad(a:Point,b:Point,c:Point,d:Point,ink:number){
      if(![0xb79552,0xd8b769,0x363531,0x484640].includes(ink))return
      for(const [x,y,z] of [a,b,c,d]){
        const {s:u,t}=road.project(x,z)
        if(u<76||u>78.2||Math.abs(t)>3.53)continue
        const f=(u-.099*t-76.523)/1.217,rise=y-s.roadHeight(x,z)
        assert(rise<.014&&rise>-.008,'unseated stripe '+[u,t,rise])
        if(f<.02||f>.98||Math.abs(t)>3.51){
          assert(rise<-.004,'exposed lip at '+[u,t])
          low++
        }else if(Math.abs(f-.5)<.02&&Math.abs(t)<3){
          assert(rise>.01,'missing crown at '+[u,t])
          top++
        }
      }
    }
  }
  build(s,(p,label)=>label.includes('花岗岩步道')?new Panels(s.west!,p,0):undefined)
  assert(low>=60&&top>=30)
})
