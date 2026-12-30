// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3, PerspectiveCamera, type SkinnedMesh} from 'three'
import {createAvatar} from '../src/view/avatar'
import {witnessAtHead} from '../src/view/projection'

test('No. 5 arrival / a fixed lens at the crown uses the eye cut without moving the player or camera',()=>{
  const avatar=createAvatar(Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer)
  try{
    const {root,rig:{head}}=avatar
    const skin=root.getObjectByName('player-skin') as SkinnedMesh
    const camera=new PerspectiveCamera(62,1344/840,.055,330)
    const eye=camera.position.set(-953,2.12,22)
    root.position.set(-953,.337133,22)
    head.position.set(.027587,1.572243,.006674)
    avatar.firstPerson(false)
    const full=skin.geometry.drawRange.count
    // The old render exposed the same hair triangle in front of paving
    // (955,506) and lawn (990,507) at 1344 by 840.
    const face=17335
    assert.ok(full>face*3)
    avatar.firstPerson(witnessAtHead(head,camera))
    const count=skin.geometry.drawRange.count
    assert.ok(count>0&&count<=face*3)
    assert.deepEqual(eye.toArray(),[-953,2.12,22])
    assert.deepEqual(root.position.toArray(),[-953,.337133,22])
    for(const offset of [[0,.13,-.45],[0,.59,0],[.25,.04,0],[0,-1.45,0]]){
      const lens=head.localToWorld(new Vector3(...offset))
      camera.position.copy(lens)
      avatar.firstPerson(witnessAtHead(head,camera))
      assert.equal(skin.geometry.drawRange.count,full)
    }
    camera.position.set(-953,2.12,22)
    root.rotation.y=1.72
    head.rotation.set(.42,.23,-.31)
    head.position.y-=.64
    assert.equal(witnessAtHead(head,camera),false)
    const moved=head.localToWorld(new Vector3(-.0055,.20981,.0334))
    camera.position.copy(moved)
    assert.equal(witnessAtHead(head,camera),true)
  }finally{avatar.dispose()}
})
