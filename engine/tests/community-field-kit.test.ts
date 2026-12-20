// SPDX-License-Identifier: MIT
import {rackEntities} from './fixtures/rack'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Group,Mesh,Scene,type Object3D} from 'three'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {resolvePortrait} from '../src/content/portrait'
import {ready} from '../src/kernel/physics'
import {DT} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {readCage} from '../src/view/atelier/cage'
import {createAvatar} from '../src/view/avatar'
import {Neighbours} from '../src/view/community'
import {equipmentOffer} from '../src/view/equipmentOffer'
import {ParticipantView,type Participant} from '../src/view/participants'

const bytes=(name:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+name+'.bin.gz'))).buffer
const playerData=bytes('player'),host='town.lin'
const child=(root:Object3D,key:string)=>root.getObjectByName(key)!
function finish(root:Object3D,key:string){
  const m=child(root,key)
  assert(m instanceof Mesh&&m.visible,key)
  return m.material.customProgramCacheKey()
}

test('host / the cold dorm entrance, invitation and physical handoff use one dressed actor',async t=>{
  await ready()
  const w=new World(compile(loadSources('campus'),'campus'))
  enterWorld(w,'dorm')
  const scene=new Scene(),player=createAvatar(playerData)
  const view=new Neighbours(w,scene,player,true,readCage(bytes('atelier')))
  t.after(()=>{view.dispose();player.dispose();w.dispose()})
  const action=w.society.games.get('town.round')!
  const id=action.item!,mesh=new Group(),bindings=new Map([[id,{e:w.defs.get(id)!,mesh}]])
  const frame=()=>{
    mesh.position.fromArray(w.physics.p(id));mesh.quaternion.fromArray(w.physics.q(id))
    const offer=equipmentOffer(w.state,bindings)
    view.update(w.state,DT,offer)
    const root=child(scene,'participant:'+host)
    assert.equal(finish(root,'participant-skin'),'wushan-field-jacket')
    assert.equal(finish(root,'knit-collar'),'wushan-field-cap')
    assert(!child(root,'relay-collar')?.visible)
    const face=child(root,'atelier-face'),hair=child(root,'atelier-hair')
    assert(face.visible&&hair.visible)
    return {identity:[root.id,face.id,hair.id,...root.scale.toArray()],offer}
  }
  const first=frame()
  assert(!first.offer)
  view.warm(()=>{})
  w.advance(30)
  assert.equal(w.society.dialogue?.page,'invite')
  assert.deepEqual(frame().identity,first.identity)
  w.run({type:'use'});w.run({type:'use'})
  let received=false
  for(let i=0;i<460&&!received;i++){
    w.step()
    if(i%5)continue
    const current=frame()
    assert.deepEqual(current.identity,first.identity)
    received=!!current.offer?.received
  }
  assert(received&&w.actor.held===id)
})

test('host / an edited appearance and a chosen kit survive both substitute roles without dressing a second official',t=>{
  const scene=new Scene(),player=createAvatar(playerData)
  const view=new ParticipantView(scene,player,true,readCage(bytes('atelier')),undefined,rackEntities)
  t.after(()=>{view.dispose();player.dispose()})
  const row:Participant={id:host,face:'lin',outfit:'varsity',camo:true,
    appearance:{look:'lin',attire:'relay'},team:'none',yaw:0,pitch:0,velocity:[0,0,0],p:[0,0,0]}
  const other:Participant={...row,id:'another',face:'other',p:[2,0,0],overlay:{attire:'scholar'}}
  // A workshop save contains a complete portrait even when only hair changed.
  const edit={...resolvePortrait(row.appearance),style:'crop' as const}
  let tick=0
  for(const attire of ['relay','scholar','varsity','trail','authored'] as const){
    const overlay={...edit,attire}
    let hair:Object3D|undefined
    for(const toy of [undefined,'kit.toy','kit.wave',undefined] as const){
      view.update([0,0,1],tick++,DT,[{...row,overlay,toy,team:toy?'jade':'none'},other])
      const actor=child(scene,'participant:'+host)
      const fitted=attire==='scholar'||attire==='varsity'||attire==='trail'
      assert.equal(finish(actor,'participant-skin'),fitted?'wushan-participant':'wushan-field-jacket')
      if(attire==='scholar')assert(child(actor,'oxford-collar').visible)
      if(attire==='trail')assert(child(actor,'travel').visible)
      if(attire==='varsity')assert(child(actor,'knit-left').visible)
      hair??=child(actor,'atelier-hair')
      assert.equal(child(actor,'atelier-hair'),hair)
      assert.equal(finish(child(scene,'participant:another'),'participant-skin'),'wushan-field-jacket')
    }
  }
})
