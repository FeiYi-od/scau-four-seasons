// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {traverse} from '../scripts/inspection/entries/replay'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {lectureKind,lectureScale,lectureWall,validateLectures} from '../src/content/lectureSteps'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {dist} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {assembleEntrance} from '../src/view/grounds/entrance'
import {pick} from '../src/view/pick'
import type {View} from '../src/view/scene'

const def=compile(loadSources('campus'),'campus'),surface=surfaceFor(def)!
const entries=surface.layers!.relief!.entries!,read=geometryReader(def)
const page='c6161f8a926b3d01',host='campus.plot.205495146'
const pages=new SpatialPages(def.atlas!,'.'),prefix='surface.'+lectureKind+'.'
const c=Math.cos(1.026),s=Math.sin(1.026)
const halls=[
  [698.47,574.47,14.91,14.83,13,4.064],
  [732.4,579.2,15.93,17.81,17,4.749],
].map(([x,z,rx,rz,n,top])=>{
  const x0=x+(rx-1.185)*c+.5,z0=z-(rz-1.185)*s-.82
  function at(u:number,d:number,y?:number):Vec{
    const x=x0+d*c-u*s,z=z0-d*s-u*c
    return [x,y??surface.height(x,z),z]
  }
  return {n,top,at,length:n*.282}
})

function mounted(chunk:number){
  const ref=pages.locate({page,chunk,sourceFace:0}),b=pages.blocks(ref)[chunk]
  assert(b.ink instanceof Uint8Array)
  const fitted=assembleEntrance(surface,page,chunk,b.fragment,b.part,b.position,b.ink)
  assert(fitted)
  return {ref,b,fitted}
}

test('30 source steps meet the quartz walk once, without a second floor inside the solid oval',()=>{
  const site=entries.sites.get(lectureKind)
  assert.equal(site?.source,'src/campus/clocktower.py#room')
  assert.equal(site?.host,host)
  assert.deepEqual(site?.anchor,[page,10,5699,12])
  const counts=[0,0]
  for(const chunk of [5,10,36]){
    const {b,fitted}=mounted(chunk)
    const [,x,y,z,q]=b.part,index=chunk===36?1:0
    const {at,n,top}=halls[index]
    const p=fitted.position
    for(const [i,ink] of entries.at(page,chunk)!.edits){
      if(ink[0]!==185||ink[1]!==181||ink[2]!==166)continue
      const corners=[0,3,6].map(j=>new T.Vector3(x+p[i*9+j]*q,y+p[i*9+j+1]*q,z+p[i*9+j+2]*q))
      const [a,b1,c]=corners
      if(new T.Triangle(a,b1,c).getNormal(new T.Vector3()).y<.999)continue
      // The tread is rotated. Its diameter is the long diagonal,
      // not the centre of an axis-aligned half-rectangle.
      const [u,v]=[[a,b1],[b1,c],[a,c]].sort(([l,r],[p,q])=>p.distanceTo(q)-l.distanceTo(r))[0]
      const m=u.clone().lerp(v,.5)
      const rise=(top-1.971)/n,j=Math.round((top-.021-m.y)/rise)
      assert(j>=0&&j<n)
      assert(dist(m.toArray(),at(0,.152+j*.282,top-.021-rise*j))<.004,'tread '+[chunk,i,j,m.toArray()])
      const levels=surface.levels(m.x,m.z)
      assert.equal(levels.length,1)
      assert(levels[0].id.startsWith(prefix)&&Math.abs(levels[0].y-m.y)<.026)
      counts[index]++
    }
  }
  assert.deepEqual(counts,[26,34])
  for(const {at,top,length} of halls){
    for(const u of [-1.65,-.65,0,.65,1.65]){
      for(let d=-1.3;d<length+.08;d+=.024){
        const [x,,z]=at(u,d),levels=surface.levels(x,z)
        assert(levels.length===1&&levels[0].id.startsWith(prefix),'hole or overlap '+[x,z])
        if(d<-.2)assert(Math.abs(levels[0].y-top)<.006)
      }
    }
  }
})

test('flank routes follow the original paving without moving tree 3029 or its well',()=>{
  const mesh=skins([700,550,750,570],1.65,2.22)
  for(const {at,length} of halls){
    for(const u of [-2.72,-2.61,-2.4,-2.28,2.28,2.4,2.61,2.72]){
      for(let d=.9;d<=length+1.1;d+=.05){
        const [x,,z]=at(u,d)
        const stone=mesh(x,z,ink=>ink===0x9c978e00||ink===0xaaa7a000)
        assert(Math.abs(stone-2.024)<.003,'missing courtyard paving '+[x,z,stone])
        assert(Math.abs(surface.height(x,z)-stone)<.024,'sunken passage '+[x,z])
      }
    }
  }
  const root=3029*6
  assert.equal(surface.trees[root],707)
  assert.equal(surface.trees[root+2],554)
  assert(Math.abs(surface.trees[root+1]-1.94)<.001)
  assert(Math.abs(mesh(707,554,ink=>ink===0xa89c8b00)-2.123)<.005)
})

test('the game pick keeps each moved slab and post on the original rail or slab and its host',()=>{
  for(const [chunk,face] of [[10,12],[36,40],[5,-1],[10,-1],[36,-1]]){
    const {ref,b,fitted}=mounted(chunk)
    const [size,x,y,z,q]=b.part
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(fitted.position,3))
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide}))
    mesh.position.set(x,y,z);mesh.scale.setScalar(q)
    mesh.name=['campus',ref.level,ref.x,ref.z,b.fragment].join('.')
    mesh.userData={chunk,parents:fitted.parents,originalCount:size}
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.001,.14)
    scene.add(mesh);scene.updateMatrixWorld(true)
    const f=face<0?size:face
    const [a,b1,c]=[0,1,2].map(j=>new T.Vector3()
      .fromBufferAttribute(geometry.getAttribute('position'),f*3+j).applyMatrix4(mesh.matrixWorld))
    const t=new T.Triangle(a,b1,c),centre=t.getMidpoint(new T.Vector3())
    camera.up.set(0,0,-1)
    camera.position.copy(centre).addScaledVector(t.getNormal(new T.Vector3()),.04)
    camera.lookAt(centre);camera.updateMatrixWorld()
    const w={def,state:{tick:0},defs:new Map(def.entities.map(e=>[e.id,e])),physics:{stream:{data:surface}}}
    const view={scene,camera,bindings:new Map(),w,player:{root:new T.Group()}} as unknown as View
    const hit=pick(view,.5,.5).hits[0]
    mesh.material.dispose();geometry.dispose()
    assert.equal(hit.entity,host)
    assert.equal(hit.face,f)
    assert.equal(hit.tile?.sourceFace,face<0?fitted.parents![0]:face)
    const result=read({schema:1,hit,limit:1})
    assert(result.available&&result.selected)
    assert(result.selected.hosts.includes(host))
    assert.equal(result.selected.placement?.recipe,'src/campus/clocktower.py#room')
    assert.deepEqual(result.selected.rendered?.distanceToStructure,[0,0,0])
    assert(Math.max(...result.selected.rendered!.distanceToSource!)>.3)
  }
  // A coplanar, same-colour piece of the original concrete rim.
  assert.equal(entries.owner(page,10,209),undefined)
})

test('only the six registered fragments and five urban wall pages can move together',()=>{
  const plan={...entries.spec,blocks:entries.spec.blocks.filter(b=>b.edits.some(e=>e[3].length===9)),
    walls:entries.spec.walls!.filter(([id])=>lectureWall(id))}
  assert.equal(plan.blocks.length,6)
  assert.equal(plan.walls.length,5)
  assert.equal(plan.walls.reduce((sum,row)=>sum+row[2].length,0),208)
  validateLectures(plan)
  const changed=structuredClone(plan)
  changed.blocks[0].edits[0][3][2]++
  assert.throws(()=>validateLectures(changed),/lecture/)
  changed.blocks[0].edits[0][2][2]++
  assert.throws(()=>validateLectures(changed),/lecture/)
  const removed=structuredClone(plan)
  removed.walls[0][2].pop()
  assert.throws(()=>validateLectures(removed),/lecture/)
  const post=structuredClone(plan)
  post.blocks.find(b=>b.extension.length)!.extension[0][1]++
  assert.throws(()=>validateLectures(post),/lecture/)
  assert(lectureScale('d810aa6d7dcbda68',10,8709,.004))
  assert(!lectureScale('d810aa6d7dcbda68',11,8709,.004))
  for(const [id,,rows] of plan.walls){
    const [face,,old,target]=rows[0]
    const result=read({schema:1,contact:{id,activeFace:face},limit:1})
    assert(result.available&&result.contact?.activeTriangle)
    assert.deepEqual(result.contact.activeTriangle.flat().map(x=>Math.round(x*100)),target)
    assert.deepEqual(target.map((x,j)=>x-old[j]),[50,-2,-82,50,-2,-82,50,-2,-82])
  }
})

test('both landings, three ascent lanes, flanks, solid cheeks, glazing and exact save restore',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    for(const {at,top,length} of halls){
      for(const u of [-1.5,0,1.5]){
        const walk=traverse(w,at(u,length+1.1),at(u,-1.38,top))
        assert.equal(walk.stage,'complete')
        assert.equal(walk.air,0)
        assert.deepEqual(walk.blockedBy,[])
        assert(walk.rise<.05&&walk.peak<.065&&walk.landing?.support?.startsWith(prefix))
      }
      for(const [start,end] of [
        [at(3.2,length+.50),at(-3.2,length+.50)],
        [at(2.61,length+1.1),at(2.61,.94)],
        [at(-2.61,length+1.1),at(-2.61,.94)],
        [at(-2.7,-.91,top),at(2.7,-.91,top)],
      ]){
        const walk=traverse(w,start,end)
        assert.equal(walk.stage,'complete')
        assert.equal(walk.air,0)
        assert.deepEqual(walk.blockedBy,[])
      }
      for(const [start,end] of [
        [at(0,-1.4,top),at(0,-4,top)],
        [at(3.2,1.1),at(0,1.1)],
        [at(-3.2,1.1),at(0,1.1)],
      ]){
        const walk=traverse(w,start,end)
        assert.equal(walk.error,'blocked')
        assert(walk.blockedBy.some(b=>b.id.startsWith('surface.wall-urban.')))
      }
      for(const [u,d] of [[0,-1.31],[-1.12,.47],[1.1,length*.6],[0,length-.13],[0,length+.48]]){
        const p=at(u,d)
        p[1]=surface.levels(p[0],p[2])[0].y+.25
        w.request({type:'debug.pose',p,yaw:0,pitch:0},'debug')
        w.request({type:'move',forward:0,right:0})
        for(let i=0;i<72;i++)w.step()
        const snapshot=w.save()
        assert.equal(w.resume(snapshot),'exact')
        for(let i=0;i<36;i++)w.step()
        assert(w.actor.grounded&&dist(w.actor.p,snapshot.state.actor.p)<.01)
      }
    }
  }finally{w.dispose()}
})
