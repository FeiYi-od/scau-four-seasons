// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {Object3D,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {vehicleLamp,vehicleLens} from '../src/view/vehicleLighting'
import {mountFleet} from '../src/adapters/campusFleet'

test('semantic headlamp follows a fork and shares day/night fade with the emitter',()=>{
  const mesh=new Object3D(),lens=new Object3D()
  lens.userData.ws_part='headlamp'
  mesh.add(lens)
  assert.equal(vehicleLens(mesh),lens)
  assert.equal(vehicleLamp(1,false),0)
  assert.equal(vehicleLamp(1,true),1)
  assert(vehicleLamp(12,true)>0&&vehicleLamp(12,true)<vehicleLamp(18,true))
  assert.equal(vehicleLamp(24,true),vehicleLamp(0,true))
})
for(const [name,y,z] of [['blue',.445,-.456],['yellow',.579,-.439]] as const){
  test(name+' headlamp binds only to its original GLB and tracks real steering',async()=>{
    const bytes=readFileSync('public/models/'+name+'.glb.gz')
    const mesh=(await new GLTFLoader().parseAsync(Uint8Array.from(gunzipSync(bytes)).buffer,'')).scene
    const digest=createHash('sha256').update(bytes).digest('hex')
    assert.equal(mountFleet(mesh,'changed'),undefined)
    assert.equal(vehicleLens(mesh),undefined)
    mountFleet(mesh,digest)
    const lens=vehicleLens(mesh)!
    const fork=mesh.getObjectByName('Steering')!
    assert.equal(lens.parent,fork)
    assert(lens.getWorldPosition(new Vector3()).distanceTo(new Vector3(0,y,z))<1e-5)
    fork.rotation.y=.4
    assert(lens.getWorldPosition(new Vector3()).x<-.015)
    assert(lens.getWorldDirection(new Vector3()).x>.38)
  })
}
