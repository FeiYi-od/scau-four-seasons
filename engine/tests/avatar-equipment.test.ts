// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh,Quaternion,Vector3} from 'three'
import {makeHuman} from '../src/view/avatar/human'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer

test('wardrobe / every combination preserves the rig and both independent line sockets',()=>{
  const p=makeHuman(data)
  const bones=Object.values(p.rig)
  const mesh=(name:string)=>p.root.getObjectByName(name) as Mesh
  const active=(name:string)=>!!mesh(name)?.visible&&mesh(name).geometry.drawRange.count>0
  const outlet=p.rig.sleeveR.getObjectByName('line-outlet')!
  const left=p.rig.sleeveL.getObjectByName('line-outlet')!
  const point=new Vector3(.059,-.23,-.006)
  const mirror=new Vector3(-.059,-.23,-.006)
  try{
    p.rig.helmet.visible=false
    assert.equal(outlet.parent,p.rig.sleeveR)
    assert(outlet.position.distanceTo(point)<1e-8)
    assert.equal(left.parent,p.rig.sleeveL)
    assert(left.position.distanceTo(mirror)<1e-8)
    for(let i=0;i<96;i++){
      const kite=!!(i%2),line=!!(i&4)
      const style=(['home','court','trail'] as const)[i%3]
      const near=!!(i&8)
      p.firstPerson(near)
      p.setLine(line)
      p.setModel(kite?'kite':'human')
      p.setOutfit(style)
      p.rig.sleeveR.quaternion.setFromAxisAngle(new Vector3(1,0,0),.102*i)
      p.rig.sleeveL.quaternion.setFromAxisAngle(new Vector3(0,0,1),-.074*i)
      p.root.rotation.y=.4*i
      p.root.position.set(1+Math.sin(i),Math.cos(i),-i*.3)
      p.root.updateMatrixWorld(true)
      assert.equal(p.personalHelmet(),kite)
      assert.equal(active('shell'),kite&&!near)
      assert.equal(active('visor'),kite&&!near)
      assert.equal(active('wrist-launcher'),kite||line)
      assert.equal(active('wrist-launcher-left'),kite||line)
      assert.equal(left.visible,kite||line)
      assert.equal(outlet.visible,kite||line)
      assert.equal(active('court-wrap'),style==='court'&&!kite&&!line)
      assert.equal(active('court-band'),!kite&&style==='court'&&!near)
      assert.equal(active('travel'),style==='trail')
      assert.equal(active('court-right'),style==='court'&&!kite&&!line)
      assert.equal(active('storm-hood'),style==='trail'&&!kite&&!near)
      assert.equal(active('flight-hood'),style==='trail'&&kite&&!near)
      assert.equal(p.root.getObjectsByProperty('name','wrist-launcher').length,kite||i>0?1:0)
      assert.equal(p.root.getObjectsByProperty('name','wrist-launcher-left').length,kite||i>0?1:0)
      assert.equal(p.root.getObjectsByProperty('name','line-outlet').length,2)
      assert(outlet.getWorldPosition(new Vector3()).distanceTo(p.rig.sleeveR.localToWorld(point.clone()))<1e-6)
      assert(left.getWorldPosition(new Vector3()).distanceTo(p.rig.sleeveL.localToWorld(mirror.clone()))<1e-6)
      assert(bones.every(b=>p.root.getObjectByName(b.name)===b))
    }
    p.setLine(false);p.setModel('human');p.firstPerson(false)
    p.setOutfit('campus');assert(!active('court-band'))
    p.setOutfit('sport');assert(active('court-band'))
    let released=0,spools=0
    mesh('belay').geometry.addEventListener('dispose',()=>released++)
    const hardware=mesh('wrist-launcher').geometry
    assert.equal(mesh('wrist-launcher-left').geometry,hardware)
    hardware.addEventListener('dispose',()=>spools++)
    p.dispose()
    assert.equal(released,1)
    assert.equal(spools,1)
    assert.equal(outlet.parent,null)
    assert.equal(left.parent,null)
  }catch(error){p.dispose();throw error}
})

test('wardrobe / a single hard shell survives seating, rolling exit and model changes',()=>{
  const p=makeHuman(data)
  const q=new Quaternion()
  const motor=p.rig.helmet.children[0] as Mesh
  try{
    p.setOutfit('court');p.setModel('kite')
    const lid=p.root.getObjectByName('shell') as Mesh
    for(let i=0;i<96;i++){
      const near=!!(i%2),kite=i<48||i>76,grabbing=i>25&&i<40
      p.rig.helmet.visible=i<68
      p.rig.helmet.userData.inHand=grabbing
      p.setModel(kite?'kite':'human')
      p.strain.sample(q,q,q,q)
      // A rolling exit retains the helmet after the ride pose has ended.
      if(i>=68)p.rig.helmet.visible=true
      p.firstPerson(near)
      const personal=lid.visible&&lid.geometry.drawRange.count>0
      assert.equal(personal,kite&&!near)
      assert.equal(motor.visible,!kite&&(!near||grabbing))
      assert(!(personal&&motor.visible))
      assert(!(p.root.getObjectByName('court-band')?.visible&&motor.visible))
    }
  }finally{p.dispose()}
})
