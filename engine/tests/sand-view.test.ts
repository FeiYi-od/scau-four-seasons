// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import type {SurfaceData} from '../src/content/surface'
import {SandBed} from '../src/systems/sand'
import {onJumpStrip,sandRim,sandRimHeight} from '../src/systems/sandRim'
import {GrassGrid,rootInset} from '../src/view/botany/grass'
import {jumpStrip} from '../src/view/grounds/jumpStrip'
import {SandView,sandSurface} from '../src/view/grounds/sand'

test('sand / two lanes run over the front lip, two near boards and only one far board',()=>{
  const geometry=jumpStrip(),mesh=new T.Mesh(geometry)
  const color=geometry.getAttribute('color'),ray=new T.Raycaster()
  const red=0xbc493c,line=0xe6e4d9,board=0xf6f3e8,dark=0x414748
  const {cx,cz,baseY,yaw}=new SandBed(),c=Math.cos(yaw),s=Math.sin(yaw)
  function paint(x:number,d:number){
    const z=sandRim.front-d,y=sandRimHeight(cx+c*x+s*z,cz+c*z-s*x)!
    ray.set(new T.Vector3(x,1,z),new T.Vector3(0,-1,0))
    // Ignore loose grains and check the painted surface against shoe support.
    const hit=ray.intersectObject(mesh).find(h=>Math.abs(h.point.y+baseY-y)<1e-5)
    assert(hit?.face,'missing strip at '+[x,d])
    return new T.Color().fromBufferAttribute(color,hit.face.a).getHex()
  }
  for(const d of [15,4,.01,-.04,-.12,-.137]){
    for(const x of [-1.22,0,1.22])for(const side of [-1,1]){
      assert.equal(paint(x+side*.022,d),line)
      if(d>0||Math.abs(x+side*.023)<1.22)assert.equal(paint(x+side*.023,d),red)
    }
    for(const x of [-.915,.305,.61,-.61])assert.equal(paint(x,d),red)
  }
  for(const x of [-1.55,1.55]){
    assert.equal(paint(x,-.04),0x363b3c)
    assert.equal(paint(x,-.12),dark)
    for(const d of [2,8,3])assert.equal(paint(x,d),red)
  }
  for(const [x,d] of [[-.61,2],[.61,2],[.61,8]]){
    assert.equal(paint(x,d-.101),red)
    for(const shift of [-.099,0,.099])assert.equal(paint(x,d+shift),board)
    for(const shift of [.101,.134])assert.equal(paint(x,d+shift),dark)
    assert.equal(paint(x,d+.136),red)
    assert.equal(paint(0,d),line)
  }
  assert.equal(paint(-.61,8),red)
  for(const d of [2.27,5.95])for(const x of [-.61,.61])assert.equal(paint(x,d),red)
})

test('sand / a footprint updates geometry, normals and colour once, including the rim',()=>{
  const bed=new SandBed(),{cx,cz,nx,nz}=bed
  const {geometry,update}=sandSurface(bed)
  const p=geometry.getAttribute('position') as T.BufferAttribute
  const n=geometry.getAttribute('normal') as T.BufferAttribute
  const color=geometry.getAttribute('color') as T.BufferAttribute
  const centre=(nx*nz-1)/2,y=p.getY(centre),brightness=color.getX(centre)
  const initial=p.array.slice(),before=n.array.slice()
  assert.equal(geometry.index!.count,6*(nx-1)*(nz-1))
  bed.stamp(cx,cz,0,70,3)
  update()
  assert(p.getY(centre)<y-.005&&color.getX(centre)<brightness)
  assert(n.array.some((v,i)=>Math.abs(v-before[i])>.03))
  assert(p.array.some((v,i)=>i%3===1&&v>initial[i]+.001))
  for(const attr of [p,n,color]){
    assert.equal(attr.version,1)
    assert(attr.updateRanges[0].count<attr.array.length/10)
  }
  update()
  assert.equal(p.version,1)
  // The last dirty rectangle alone would miss the first of these feet.
  bed.stamp(cx-1,cz-2,.4,68,1)
  bed.stamp(cx+1,cz+2,-.4,68,1)
  update()
  assert(bed.heights.every((h,i)=>h===p.getY(i)))
  bed.reset()
  update()
  assert.deepEqual(p.array,initial)
})

test('sand / both shoes update a local span while a returning view recovers all older prints',()=>{
  const bed=new SandBed(),{cx,cz}=bed
  const close=sandSurface(bed),away=sandSurface(bed)
  bed.stamp(cx-1,cz-3,0,68,2)
  close.update()
  const names=['position','normal','color']
  const attributes=names.map(name=>close.geometry.getAttribute(name) as T.BufferAttribute)
  for(const attr of attributes)attr.clearUpdateRanges()
  for(const side of [-1,1])bed.stamp(cx+side*.085,cz,.6,34,3)
  close.update()
  away.update()
  const fresh=sandSurface(bed)
  for(const [i,name] of names.entries()){
    const attr=attributes[i],full=fresh.geometry.getAttribute(name).array
    assert.equal(attr.updateRanges.length,1)
    assert(attr.updateRanges[0].count<attr.array.length/10)
    assert.deepEqual(attr.array,full)
    assert.deepEqual(away.geometry.getAttribute(name).array,full)
  }
  bed.reset()
  bed.stamp(cx+1,cz+2,.4,70,.8)
  close.update()
  assert(bed.heights.every((h,i)=>h===attributes[0].getY(i)))
})

test('sand / distant proxy, lit approach, sloping rubber and live support agree in world space',()=>{
  const bed=new SandBed(),{cx,cz,yaw,baseY,width,length}=bed
  let binds=0
  const view=new SandView(bed,true,143,()=>binds++)
  view.update(new T.Vector3())
  assert.equal(view.root.children.length,0)
  const eye=new T.Vector3(cx,baseY+2,cz-30)
  view.update(eye)
  const mesh=view.root.getObjectByName('跳远砂床') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  assert.equal(mesh.geometry.index!.count,6)
  assert(mesh.material.normalMap?.generateMipmaps&&mesh.material.map!==mesh.material.normalMap)
  view.update(eye.set(cx,baseY+2,cz))
  assert.equal(binds,1)
  assert.equal(mesh.geometry.getAttribute('position').count,bed.nx*bed.nz)
  view.root.updateMatrixWorld(true)
  const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0)
  function sample(u:number,v:number){
    const x=cx+u*Math.cos(yaw)+v*Math.sin(yaw),z=cz+v*Math.cos(yaw)-u*Math.sin(yaw)
    assert(onJumpStrip(x,z,0))
    ray.set(new T.Vector3(x,baseY+1,z),down)
    // A loose grain on the lip can also be hit. Test the substrate.
    const y=ray.intersectObject(view.root,true).at(-1)!.point.y
    const hard=sandRimHeight(x,z)
    if(hard!==undefined)assert(Math.abs(y-hard)<1e-5)
    return y
  }
  assert(Math.abs(sample(.1,-length/2-15)-(baseY+sandRim.deck))<1e-5)
  assert(sample(width/2+.025,0)>baseY&&sample(width/2+.15,0)<baseY-.035)
  for(const r of [.025,.2,.55,.98])for(const side of [-1,1]){
    sample(side*(width/2+sandRim.rimX*r),-2)
    sample(-1,side*(length/2+sandRim.rimZ*r))
    sample(side*(width/2+sandRim.rimX*r),-length/2-sandRim.rimZ*r*.83)
  }
  assert(!onJumpStrip(cx,cz+length/2+1,.182))
  bed.stamp(cx,cz,yaw,80,4)
  view.update(eye)
  assert(Math.abs(sample(0,0)-bed.contact(cx,cz)!.height)<1e-5)
})

test('sand / grass does not grow through the approach or landing surface',()=>{
  const {cx,cz,baseY}=new SandBed()
  const y=baseY-.068
  const data={shape:{tile:32,x:-1600,z:-1152,step:2},cols:1601,pages:new Map(),
    cell:()=>0,inBounds:()=>true,omitted:()=>false,isWet:()=>false,height:()=>y} as unknown as SurfaceData
  const grid=new GrassGrid(data,48,.23)
  const soil=new T.BufferGeometry()
  soil.setAttribute('position',new T.BufferAttribute(Int16Array.of(-800,0,-800,800,0,-800,-800,0,800,
    800,0,-800,800,0,800,-800,0,800),3))
  soil.setAttribute('ink',new T.BufferAttribute(new Uint8Array(24).fill(4),4))
  const lawn=new T.Mesh(soil),roots=new T.InstancedBufferAttribute(new Float32Array(48*48*4),4)
  lawn.scale.setScalar(.01)
  const view=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeScale(.0001,.0001,.0001))
  for(const z of [cz,cz-12]){
    const eye=new T.Vector3(cx,y+1.5,z)
    lawn.position.set(cx,y,z)
    grid.reset(eye)
    grid.sample(lawn)
    grid.finish()
    const count=grid.collect(roots,view,eye)
    assert(count>100)
    for(let i=0;i<count;i++)assert(!onJumpStrip(roots.getX(i),roots.getZ(i),rootInset))
  }
})
