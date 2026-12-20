// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {tyreSurface} from '../src/view/vehicle/tyre'
import {blueTyre,yellowTyre} from '../src/adapters/campusTyres'
import {campusMotor} from '../src/adapters/campusFleet'
import {rest,type TravelState} from '../src/kernel/protocol'

for(const [name,spec] of [['blue',blueTyre],['yellow',yellowTyre]] as const){
  test(name+' / restored tread touches the same radius through one revolution',()=>{
    const shell=tyreSurface(spec)
    const metadata=JSON.parse(readFileSync('content/vehicles/'+name+'.json','utf8'))
    const p=shell.getAttribute('position')
    const radius=metadata.wheelRadius
    let outer=0
    for(let i=0;i<p.count;i++)outer=Math.max(outer,Math.hypot(p.getY(i),p.getZ(i)))
    assert(Math.abs(radius-outer)<1e-6)
    for(let j=0;j<30;j++){
      const theta=2*Math.PI*j/30
      let ground=radius
      for(let i=0;i<p.count;i++)ground=Math.min(ground,radius+p.getY(i)*Math.cos(theta)-p.getZ(i)*Math.sin(theta))
      assert(ground>-.0001&&ground<.0004)
    }
  })
  test(name+' / a single spinning mesh swaps cleanly between detailed and distance indices',async()=>{
    const data=readFileSync('public/models/'+name+'.glb.gz')
    const mesh=(await new GLTFLoader().parseAsync(Uint8Array.from(gunzipSync(data)).buffer,'')).scene
    const update=campusMotor(mesh,createHash('sha256').update(data).digest('hex'),'v')!
    const state={actor:{riding:'v',motion:rest()},vehicles:{v:{speed:0,odometer:0}},hour:12,weather:{wet:0}} as unknown as TravelState
    const distance=(n:number)=>update(state,new T.Vector3(0,0,n))
    for(const id of ['FrontWheel','RearWheel']){
      const wheel=mesh.getObjectByName(id) as T.Mesh<T.BufferGeometry>
      const parent=wheel.parent,far=wheel.geometry
      // Simulate a distance index already mounted by detailDriver at the
      // moment the camera first moves to a parked vehicle.
      const reduced=new T.Uint16BufferAttribute(far.index!.array.slice(0,60),1)
      far.setIndex(reduced)
      wheel.rotation.x=1.9
      distance(2)
      const near=wheel.geometry
      assert.notEqual(near,far)
      assert.equal(wheel.children.length,0)
      assert.equal(wheel.parent,parent)
      assert.equal(wheel.rotation.x,1.9)
      const p=near.getAttribute('position')
      assert(near.index!.count/3<12000)
      const start=far.getAttribute('position').count
      const material=near.getAttribute('finish')
      let original=0
      for(const i of near.index!.array){
        assert(i<p.count)
        if(i<start){assert.notEqual(material.array[i*3+2],4);original++}
      }
      assert(original>300)
      distance(3.65);assert.equal(wheel.geometry,near)
      distance(5);assert.equal(wheel.geometry,far)
      assert.equal(far.index,reduced)
      distance(1);assert.equal(wheel.geometry,near)
      distance(8)
    }
  })
}
