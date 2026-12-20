// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {SkinnedMesh,Vector3} from 'three'
import {createAvatar} from '../src/view/avatar'
import {lookbook} from '../src/content/portraitPresets'
import {readCage} from '../src/view/atelier/cage'
import {neckline} from '../src/view/atelier/join'
import type {Portrait} from '../src/content/portrait'

const bytes=(name:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+name+'.bin.gz'))).buffer
const model=bytes('player'),cage=readCage(bytes('atelier'))
function look(id:string){
  return {...lookbook.find(l=>l.id===id)!.model,height:176}
}

// Measure the dressed pattern in bind coordinates, without GPU folds.
// Exclude the elbows. A sleeve can project in front of the chest.
function section(skin:SkinnedMesh,y:number){
  const g=skin.geometry,p=g.getAttribute('position')
  let front=Infinity,back=-Infinity
  for(let i=0;i<p.count;i++){
    if(Math.abs(p.getX(i))>=.12||Math.abs(p.getY(i)-y)>.015)continue
    let z=p.getZ(i)
    g.morphAttributes.position!.forEach((a,k)=>{z+=skin.morphTargetInfluences![k]*a.getZ(i)})
    front=Math.min(z,front);back=Math.max(z,back)
  }
  assert(back>front)
  return {front,back,depth:back-front}
}

test('atelier / the shirt has a waist, the chest spans the ribs and build changes never restore the old scan',t=>{
  const a=createAvatar(model)
  t.after(()=>a.dispose())
  const skin=a.rig.hip.parent as SkinnedMesh
  const fit=(p:Portrait)=>{
    a.setPortrait(cage,p)
    return {waist:section(skin,1.05),chest:section(skin,1.27),thigh:section(skin,.64)}
  }
  for(const id of ['oak','pear']){
    const p=look(id),rest=fit(p)
    assert(rest.waist.depth>.16&&rest.waist.depth<.232)
    assert(rest.chest.depth>.207&&rest.chest.depth<.257)
    assert(rest.chest.depth>rest.waist.depth+.015)
    for(const delta of [-1,1]){
      const chest=fit({...p,chestDepth:delta})
      assert.deepEqual(chest.waist,rest.waist)
      assert.equal(chest.chest.back,rest.chest.back)
      assert((rest.chest.front-chest.chest.front)*delta>.012)
      const waist=fit({...p,waist:delta})
      assert.deepEqual(waist.chest,rest.chest)
      assert((waist.waist.depth-rest.waist.depth)*delta>.019)
      const strong=fit({...p,strength:delta})
      assert((strong.thigh.depth-rest.thigh.depth)*delta>.005)
    }
    fit({...p,build:.84});fit({...p,build:1.14})
    assert.deepEqual(fit(p),rest)
  }
})

test('atelier / short and long necks move the fitted collar and its trim, including a late wardrobe switch',t=>{
  const a=createAvatar(model)
  t.after(()=>a.dispose())
  const skin=a.rig.hip.parent as SkinnedMesh
  const x=new Vector3(),y=new Vector3()
  function wear(p:Portrait){
    a.setPortrait(cage,p)
    a.setOutfit('mist')
    const head=a.root.getObjectByName('atelier-face') as SkinnedMesh
    const hood=a.root.getObjectByName('fleece-hood')!
    skin.skeleton.pose()
    a.root.updateMatrixWorld(true)
    const rim=neckline(skin.geometry).indices
    let high=0
    for(const [j,i] of rim.entries()){
      skin.getVertexPosition(i,x)
      head.getVertexPosition(cage.tag.length+j,y)
      assert(x.distanceTo(y)<1e-6)
      high+=x.y
    }
    return {collar:high/rim.length,hood:hood.position.y}
  }
  for(const id of ['pear','oak']){
    const p=look(id)
    const short=wear({...p,neckLength:-1}),long=wear({...p,neckLength:1})
    assert(short.collar-long.collar>.015)
    assert(short.hood-long.hood>.012)
    const neutral=wear(p)
    assert(neutral.collar>long.collar&&short.collar>neutral.collar)
  }
  a.setPortrait(cage,undefined)
  const hood=a.root.getObjectByName('fleece-hood')!
  assert.deepEqual(hood.scale.toArray(),[1,1,1])
  assert.equal(hood.position.length(),0)
})
