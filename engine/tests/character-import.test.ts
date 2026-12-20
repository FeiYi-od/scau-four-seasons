// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {gunzipSync} from 'node:zlib'
import {Scene,Mesh,SkinnedMesh,Group} from 'three'
import {sample} from '../scripts/avatar/sample'
import {registerModel,shipCharacterFiles} from '../scripts/avatar/registry'
import {isPortraitPatch} from '../src/content/portrait'
import {PortraitPatchSchema,type WorldDef} from '../src/content/schema'
import {BodyLibrary,type ModelSource} from '../src/app/bodyLibrary'
import {createAvatar} from '../src/view/avatar'
import {GuestSkin} from '../src/view/avatar/guest'
import type {ModelAdapter} from '../src/view/avatar/identity'
import {readCage} from '../src/view/atelier/cage'
import {ResidentView} from '../src/view/residents'
import {ParticipantView,type Participant} from '../src/view/participants'

const digest=(buf:ArrayBuffer)=>createHash('sha256').update(new Uint8Array(buf)).digest('hex')
const source=sample('blender'),id=digest(source)
const read=(n:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+n+'.bin.gz'))).buffer
const base=read('player'),cage=readCage(read('atelier'))
const tick=()=>new Promise<void>(r=>setImmediate(r))

test('guest / a pack ships referenced bytes once, validates identities and never copies the local library',()=>{
  for(const model of ['atelier',id]){
    assert(isPortraitPatch({model}));assert(PortraitPatchSchema.safeParse({model}).success)
  }
  for(const model of [false,null,'','./model.glb','https://foo.org/','a'.repeat(63),'A'.repeat(64)]){
    assert(!isPortraitPatch({model}));assert(!PortraitPatchSchema.safeParse({model}).success)
  }
  const wd=process.cwd(),folder=mkdtempSync(join(tmpdir(),'wushan-model-'))
  try{
    process.chdir(folder)
    const cast=(...ids:string[])=>({entities:ids.map((model,i)=>({id:'guest.'+i,resident:{appearance:{model}}}))}) as Pick<WorldDef,'entities'>
    const files:Buffer[]=[]
    const put=(k:string,data:Buffer)=>{files.push(data);return k}
    assert.equal(shipCharacterFiles(cast('atelier'),put),undefined)
    assert.throws(()=>shipCharacterFiles(cast(id),put),/guest.0/)
    writeFileSync('one.glb',new Uint8Array(source))
    const doc=registerModel('one.glb')
    assert.equal(doc.id,id)
    assert.deepEqual(registerModel('one.glb'),doc)
    assert.deepEqual(readFileSync(doc.path),Buffer.from(source))
    const refs=shipCharacterFiles(cast(id,id,'atelier'),put)!
    assert.equal(files.length,1)
    assert.deepEqual(Object.keys(refs),[id])
    assert.deepEqual(gunzipSync(files[0]),Buffer.from(source))
    assert.throws(()=>shipCharacterFiles(cast(id),put,true),/guest.0/)
    writeFileSync(doc.path,new Uint8Array(sample('rigid')))
    assert.throws(()=>shipCharacterFiles(cast(id),put),/已改变/)
    assert.throws(()=>registerModel('one.glb'),/不一致/)
  }finally{process.chdir(wd);rmSync(folder,{force:true,recursive:true})}
})

test('guest / the same file on stationary and walking actors keeps separate live skeletons and restores both fallback heads',async t=>{
  const scene=new Scene(),player=createAvatar(base)
  let reads=0
  const lib=new BodyLibrary(key=>{assert.equal(key,id);reads++;return Promise.resolve(source)})
  const loaded:Promise<ModelAdapter>[]=[]
  const shelf={revision:0,load(key:string){const body=lib.load(key);loaded.push(body);return body}}
  const q:Participant={id:'town.qiao',face:'qiao',outfit:'trail',appearance:{look:'qiao',height:166,model:id},
    p:[0,0,0],team:'none',yaw:0,pitch:0,velocity:[0,0,0]}
  const b:Participant={...q,id:'town.lin',velocity:[.8,0,0]}
  const locals=new ResidentView(scene,player,false,[q],cage,shelf)
  const walkers=new ParticipantView(scene,player,true,cage,shelf)
  t.after(()=>{locals.dispose();walkers.dispose();player.dispose()})
  const near=[0,0,-2] as const
  function act(n:number,row:Participant){
    locals.update(near,n,1/60)
    walkers.update(near,n,1/60,[row])
    scene.updateMatrixWorld(true)
  }
  act(0,b)
  await Promise.all(loaded);await tick()
  act(1,b)
  const one=scene.getObjectByName('resident:'+q.id)!,two=scene.getObjectByName('participant:'+b.id)!
  const guest='guest:'+id
  // The imported skin retains the author's joints. Its right wrist
  // follows the local controller with a constant bind-space offset.
  function offset(n:typeof one,body:SkinnedMesh){
    const hand=n.getObjectByName('handR')!
    const driven=body.skeleton.bones.find(b=>b.userData.driver==='handR')
    assert(driven&&hand&&driven!==hand)
    assert.equal(driven.name,'handR')
    return hand.matrixWorld.clone().invert().multiply(driven.matrixWorld)
  }
  const a=one.getObjectByName(guest)!.children[0] as SkinnedMesh
  const c=two.getObjectByName(guest)!.children[0] as SkinnedMesh
  assert(a!==c&&a.skeleton!==c.skeleton)
  const pairs=[[one,a],[two,c]] as const
  const rest=pairs.map(([obj,skin])=>offset(obj,skin))
  for(const [obj,body] of pairs){
    assert.equal(obj.getObjectByName('atelier-face')!.layers.mask,0)
    assert(body.layers.mask)
  }
  for(let n=2;n<49;n++)act(n,b)
  for(const [i,[obj,skin]] of pairs.entries()){
    const now=offset(obj,skin)
    assert(now.elements.every((v,k)=>Math.abs(v-rest[i].elements[k])<1e-6))
  }
  assert.equal(reads,2)
  assert.notDeepEqual(a.skeleton.bones[12].matrixWorld.elements,c.skeleton.bones[12].matrixWorld.elements)
  act(50,{...b,appearance:{look:'lin',model:'atelier'}})
  assert(!two.getObjectByName(guest))
  assert(two.getObjectByName('atelier-face')!.layers.mask)
  assert(two.getObjectByName('participant-skin')!.layers.mask)
  assert(one.getObjectByName(guest))
  locals.dispose();assert(!one.getObjectByName(guest))
})

test('guest / new selection, missing file, retry and disposal cannot resurrect a former occupant',async t=>{
  const player=createAvatar(base),parent=new Group(),skin=new Mesh(),prop=new Mesh()
  parent.add(skin,prop)
  t.after(()=>{player.dispose();skin.geometry.dispose();prop.geometry.dispose()})
  type Done={resolve:(body:ModelAdapter)=>void,reject:(reason:Error)=>void}
  const pending:Done[]=[]
  const library:ModelSource&{revision:number}={revision:0,load:()=>new Promise((resolve,reject)=>pending.push({resolve,reject}))}
  let retired=0
  function part():ModelAdapter{return {root:new Group(),kind:'rigid',title:'only',dispose(){retired++}}}
  const guest=new GuestSkin(library,parent,player.rig)
  guest.cover([skin])
  guest.select('one');guest.select('two')
  const stale=part(),current=part()
  pending[1].resolve(current);await tick();pending[0].resolve(stale);await tick()
  assert.equal(retired,1)
  assert.equal(stale.root.parent,null)
  assert(guest.mounted&&current.root.parent===parent)
  assert.equal(skin.layers.mask,0);assert(prop.layers.mask)
  guest.select('three')
  pending[2].reject(Error('unavailable'));await tick()
  guest.select('three')
  assert(!guest.mounted&&skin.layers.mask)
  assert.equal(pending.length,3)
  library.revision++;guest.select('three')
  assert.equal(pending.length,4)
  guest.dispose();guest.dispose()
  pending[3].resolve(part());await tick()
  assert.equal(retired,3)
  assert.deepEqual(parent.children,[skin,prop])
})
