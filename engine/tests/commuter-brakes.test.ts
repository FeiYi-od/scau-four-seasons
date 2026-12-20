// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {InstancedMesh,Mesh,Vector3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import type {TravelState} from '../src/kernel/protocol'
import {barShape} from '../src/view/avatar/bars'
import {bladePose,mergedBlades} from '../src/view/vehicle/blades'
import {chassis} from '../src/view/vehicle/models'
import {mountRig} from '../src/view/vehicle/rig'
import {assignVehicle} from '../src/view/vehicleLighting'

for(const name of ['cycle','moped'])test(name+' / one independent lever pair, no new geometry groups or writes to neighbours',async()=>{
  const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/'+name+'.glb.gz')))
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const {grip}=JSON.parse(readFileSync('content/vehicles/'+name+'.json','utf8'))
  const left=chassis(scene),right=chassis(scene)
  const a=left.getObjectByName('Steering') as Mesh,b=right.getObjectByName('Steering') as Mesh
  const g=a.geometry,source=g.getAttribute('position'),normals=g.getAttribute('normal')
  const count=left.children.length,ix=g.index,groups=g.groups.length,material=a.material
  const parked=new InstancedMesh(b.geometry,b.material,3)
  assert.equal(mergedBlades(parked,grip),undefined)
  const ride=mountRig(left,'a',grip)!,other=mountRig(right,'b',grip)!
  const state={actor:{riding:'a',motion:{brake:true,forward:0}},hour:12,tick:20,
    vehicles:{a:{speed:3.4,lastBell:-80},b:{speed:0,lastBell:-80}}} as unknown as TravelState
  const eye=new Vector3()
  const before=barShape(a,grip)!
  ride(state,eye);other(state,eye)
  assert.equal(parked.geometry.getAttribute('position'),source)
  assert.equal(b.geometry.getAttribute('position'),source)
  assert.equal(a.material,material)
  assert.equal(g.index,ix)
  assert.equal(g.groups.length,groups)
  assert.equal(left.children.length,count)
  assert.equal(barShape(a,grip),before,'an already pulled lever was used as the rest pose')
  const closed=g.getAttribute('position')
  const {pivot}=bladePose(closed)!
  let last=0
  const moved=[0,0],pins=[0,0]
  for(let i=0;i<source.count;i++){
    const p=new Vector3().fromBufferAttribute(source,i)
    const q=new Vector3().fromBufferAttribute(closed,i)
    if(Math.hypot(Math.abs(p.x)-pivot[0],p.z-pivot[1])<1e-7){
      pins[+(p.x>0)]++
      assert(p.equals(q),'hinge drift')
    }
    if(p.equals(q))continue
    moved[+(p.x>0)]++
    assert(Math.abs(Math.abs(p.x)-grip[0])<.08&&p.z+a.position.z<grip[2]-.03)
    assert.equal(g.getAttribute('_ws_cable').getX(i),0)
    assert.equal(p.y,q.y)
    assert(Math.abs(new Vector3().fromBufferAttribute(g.getAttribute('normal'),i).length()-1)<1e-5)
    last=Math.max(last,q.z-p.z)
  }
  assert.deepEqual(pins,[2,2])
  assert.deepEqual(moved,[33,33])
  assert(last>.011&&last<.016)
  // A presentation pool can give this slot to another vehicle without
  // remounting the rig. Its released geometry must be bit-for-bit original.
  assignVehicle(left,'b')
  ride(state,eye)
  assert.equal(g.getAttribute('position'),source)
  assert.equal(g.getAttribute('normal'),normals)
  assignVehicle(right,'a')
  other(state,eye)
  assert.equal(b.geometry.getAttribute('position'),closed,'closed buffers must be shared per source')
  state.actor.motion.brake=false
  other(state,eye)
  assert.equal(b.geometry.getAttribute('position'),source)
  parked.dispose()
})
