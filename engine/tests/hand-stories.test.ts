// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Scene,SkinnedMesh,Vector3,type Object3D} from 'three'
import people from '../content/packs/campus.people.json'
import type {Portrait} from '../src/content/portrait'
import {DT,HZ} from '../src/kernel/protocol'
import {look,plane} from '../src/kernel/math'
import {readCage} from '../src/view/atelier/cage'
import {createAvatar} from '../src/view/avatar'
import {ParticipantView,type Participant} from '../src/view/participants'
import {residentProp} from '../src/view/handStories'
import type {Resident,AsideTurn} from '../src/systems/community/state'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Neighbours} from '../src/view/community'
import {rackEntities} from './fixtures/rack'

const bytes=(name:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+name+'.bin.gz'))).buffer
const data=bytes('player'),cage=readCage(bytes('atelier'))
const sample=(id:string,overlay?:Partial<Portrait>):Participant=>{
  const e=people.entities.find(e=>e.id===id)! as Resident,r=e.resident,kind=residentProp(e)
  return {id,prop:kind&&{kind},appearance:r.appearance as Partial<Portrait>,overlay,face:r.face,
    outfit:r.outfit as Participant['outfit'],p:[0,0,0],team:'none',yaw:0,pitch:0,velocity:[0,0,0]}
}
function stage(){
  const scene=new Scene(),player=createAvatar(data)
  const view=new ParticipantView(scene,player,false,cage,undefined,rackEntities)
  let tick=0
  const step=(row:Participant,n=1)=>{
    for(let i=0;i<n;i++)view.update([0,0,-1.77],++tick,DT,[row])
  }
  const get=(name:string)=>scene.getObjectByName(name)!
  return {step,get,scene,seek:(t:number)=>{tick=t},dispose(){view.dispose();player.dispose()}}
}
const at=(o:Object3D)=>o.getWorldPosition(new Vector3())
function talking(row:Participant,speech:number,topic:string,step:AsideTurn['step'],choice?:string):Participant{
  return {...row,speech,prop:{...row.prop!,turn:{topic,step,choice}}}
}

for(const [name,overlay] of Object.entries({ning:undefined,short:{height:151,headSize:1.08,build:.86,bodyFrame:0},
  tall:{height:191,headSize:.96,build:1.09,bodyFrame:1,style:'crop' as const}})){
  test('handset / '+name+' keeps one grip through lift, choices, listening and a cut',t=>{
    const {get,step,dispose,scene,seek}=stage();t.after(dispose)
    const base=sample('town.ning',overlay)
    step(base)
    const phone=get('participant:phone'),hand=get('handL'),head=get('head')
    const original=hand.worldToLocal(at(phone))
    step(talking(base,.9,'gate','reply'),HZ)
    assert(head.rotation.x<-.39&&head.position.y-phone.position.y>.26)
    step(talking(base,4,'gate','reply'),HZ)
    assert(head.position.y-phone.position.y>.28)
    let last=at(phone)
    for(let i=0;i<2.8*HZ;i++){
      step(talking(base,i*DT,'gate','end','pin'))
      const next=at(phone)
      assert(next.distanceTo(last)<.031,'device teleported')
      assert(hand.worldToLocal(next.clone()).distanceTo(original)<.00001,'loose grip')
      last=next
      if(i===90)assert(head.rotation.x<-.39&&phone.position.z<-.32)
    }
    const ear=phone.localToWorld(new Vector3(0,.06,.005))
    const side=head.worldToLocal(ear.clone())
    assert(side.x<-.062&&side.x>-.149&&Math.abs(side.y-.052)<.03&&Math.abs(side.z-.037)<.048)
    assert(head.rotation.y<-.43)
    scene.updateMatrixWorld(true)
    const face=get('atelier-face') as SkinnedMesh
    const skin=face.geometry.attributes.position,v=new Vector3()
    let nearest=1
    for(let j=0;j<skin.count;j++){
      face.applyBoneTransform(j,v.fromBufferAttribute(skin,j)).applyMatrix4(face.matrixWorld)
      nearest=Math.min(nearest,v.distanceTo(ear))
      phone.worldToLocal(v)
      if(Math.abs(v.x)<.034&&Math.abs(v.y)<.073)assert(v.z>.004,'face crosses screen')
    }
    assert(nearest<.033,'too far from the ear')
    step(talking(base,2.85,'gate','end','pin'),2*HZ)
    assert(head.worldToLocal(phone.localToWorld(new Vector3(0,.06,.005))).distanceTo(side)<.0001)
    for(const choice of ['pin','photo']){
      step(talking(base,1.21,'gate','end',choice),HZ)
      assert(head.rotation.x<-.39&&phone.position.z<-.32)
      step(talking(base,2.53,'gate','end',choice),HZ)
      assert.equal(phone.position.y>head.position.y-.16,choice==='pin')
    }
    for(const row of [base,talking(base,2,'gate','open'),talking(base,2,'photo','end','name')]){
      step(row,HZ)
      assert(phone.position.y<head.position.y-.28)
    }
    seek(0);step(talking(base,2.7,'gate','end','pin'))
    assert.equal(phone,get('participant:phone'))
    assert(phone.position.y>head.position.y-.16)
    step({...base,returnBall:0})
    assert(!get('participant:phone'))
    step(base)
    assert(get('participant:phone'))
    step(sample('town.he'))
    assert(!get('participant:phone'))
  })
}
test('lake / the book stays open across the question and the pen follows the pad',t=>{
  const {get,step,dispose}=stage();t.after(dispose)
  const q=sample('town.qiao')
  step(q)
  const book=get('participant:spine'),head=get('head')
  assert(book&&head.rotation.x<-.35)
  const seat=get('participant:reading-stool')
  assert(seat&&get('hip').position.y<.54)
  for(const side of ['L','R']){
    const foot=get('foot'+side)
    assert(foot.position.y<.12&&foot.position.z<-.31)
  }
  const leaves=get('participant:hand-story').getObjectsByProperty('name','participant:vocabulary')
  assert.equal(leaves.length,2)
  for(const [i,o] of leaves.entries())assert(at(o).distanceTo(at(get(i?'handR':'handL')))<.19)
  step(talking(q,.03,'six','reply'),HZ)
  const open=at(book)
  assert(head.rotation.x>-.16)
  step(talking(q,1.73,'six','reply'),HZ)
  assert(at(book).y-open.y>.11&&leaves[1].getWorldDirection(new Vector3()).z>.8)
  step(talking(q,1.5,'six','open'),HZ)
  assert(get('spine').rotation.x>.02&&get('participant:spine')===book)
  const wen=sample('town.wen')
  step(wen)
  assert(!get('participant:spine')&&!get('participant:reading-stool'))
  const pencil=get('participant:pencil'),pad=get('participant:sketchpad')
  const point=pad.worldToLocal(at(pencil))
  assert(Math.abs(point.x)<.108&&Math.abs(point.y)<.136&&point.z>=.006&&point.z<.013)
  step(talking(wen,1.33,'sketch','end','keep'),HZ)
  assert(pad.getWorldDirection(new Vector3()).z<-.8)
  assert(pad.localToWorld(new Vector3(0,.13,0)).y>at(pad).y+.10)
  assert(at(pencil).distanceTo(at(get('handR')))<.2)
  step({...wen,prop:{kind:'artist',paused:true}},HZ)
  assert(pad.worldToLocal(at(pencil)).z>.025)
  step({...wen,velocity:[.8,0,0]},HZ)
  assert(pad.worldToLocal(at(pencil)).z>.025)
})

test('community / only the stationary lake reader owns a seat',()=>{
  const q=people.entities.find(e=>e.id==='town.qiao')! as Resident
  assert.equal(residentProp(q),'reader')
  for(const change of [{portrait:true},{walk:[q.p]},{asides:undefined}]){
    assert.equal(residentProp({...q,resident:{...q.resident,...change}}),undefined)
  }
  assert.equal(residentProp({...q,id:'another.reader'}),undefined)
})

test('community / silent gate turns survive a cancel, an exact resume and the lunch handoff',async t=>{
  await ready()
  const w=new World(compile(loadSources('campus'),'campus'))
  const scene=new Scene(),player=createAvatar(data)
  const view=new Neighbours(w,scene,player,true,readCage(bytes('atelier')))
  t.after(()=>{view.dispose();player.dispose();w.dispose()})
  enterWorld(w,'supper')
  const update=(n:number)=>{
    w.advance(n);view.update(w.state,DT)
    const body=scene.getObjectByName('participant:town.ning')!
    return body.getObjectByName('head')!.position.y-body.getObjectByName('participant:phone')!.position.y
  }
  assert(update(32)>.28)
  const say=(choice:string)=>w.run({type:'talk',id:'town.ning',choice})
  say(w.society.dialogue!.other!.choice)
  assert(update(2*HZ)>.24)
  say('pin')
  assert(update(5*HZ/2)<.16)
  assert.equal(w.society.dialogue!.voice,null)
  const saved=JSON.parse(JSON.stringify(w.save()))
  w.run({type:'cancel'})
  assert(update(HZ)>.28)
  assert.equal(w.resume(saved),'exact')
  assert(update(1)<.16)
  w.run({type:'use'})
  assert(update(HZ)>.28)
  assert.equal(w.actor.held,'errand.supper')
})

test('lake / the reader stands to yield, leaves the stool behind and sits again on return',async t=>{
  await ready()
  const w=new World(compile(loadSources('campus'),'campus'))
  const scene=new Scene(),player=createAvatar(data)
  const view=new Neighbours(w,scene,player,true,readCage(bytes('atelier')))
  t.after(()=>{view.dispose();player.dispose();w.dispose()})
  enterWorld(w,'portrait');w.advance(35);view.update(w.state,DT)
  const home=w.defs.get('town.qiao')!.p
  const body=scene.getObjectByName('participant:town.qiao')!
  const stool=body.getObjectByName('participant:reading-stool')!,start=at(stool)
  const hip=body.getObjectByName('hip')!
  let height=hip.position.y,stood=false
  w.run({type:'look',yaw:look(w.actor.p,home)-.16,pitch:0})
  w.run({type:'move',forward:1,right:0})
  for(let i=0;i<3*HZ;i++){
    if(i===148)w.request({type:'move',forward:0,right:0})
    w.step();view.update(w.state,DT)
    assert(at(stool).distanceTo(start)<.001)
    assert(Math.abs(hip.position.y-height)<.05)
    height=hip.position.y
    if(plane(w.position('town.qiao'),home)>.25&&height>.78)stood=true
  }
  assert(stood&&height<.55&&plane(w.position('town.qiao'),home)<.04)
})
