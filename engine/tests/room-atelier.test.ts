// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {once} from 'node:events'
import {Worker as NodeWorker} from 'node:worker_threads'
import {build} from 'esbuild'
import {Group,SkinnedMesh,type Mesh} from 'three'
import {readCage} from '../src/view/atelier/cage'
import {faceSurface,proportion} from '../src/view/atelier/surface'
import {attachNeck,neckRing} from '../src/view/atelier/join'
import {torso} from '../src/view/atelier/torso'
import {coiffure} from '../src/view/atelier/hair'
import {ShapeQueue} from '../src/view/atelier/shapeQueue'
import {packHead,unpackHead} from '../src/view/atelier/shapesWire'
import {makeHuman,studentCollar,warmStudentCollar} from '../src/view/avatar/human'
import {passengerPrograms,studentPrograms,wornProportion} from '../src/view/playerPortrait'
import {basePortrait,type Portrait} from '../src/content/portrait'

const read=(name:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+name+'.bin.gz'))).buffer
const body=read('player'),cage=readCage(read('atelier'))
const p=basePortrait('ning'),other=basePortrait('jun')
const sculpt=(portrait:Portrait,fine:boolean)=>packHead({
  face:faceSurface(cage,portrait),hair:coiffure(portrait,fine,cage)
})

test('room / worker output matches every local attribute, including expression deltas and hair flow',async()=>{
  const built=await build({entryPoints:['src/view/atelier/shapesWorker.ts'],bundle:true,write:false,
    minify:true,platform:'browser',format:'iife',target:'es2022',alias:{three:'three/src/Three.Core.js'}})
  const worker=new NodeWorker(`
    const {parentPort}=require('node:worker_threads')
    const self={postMessage:(data,{transfer})=>parentPort.postMessage(data,transfer)}
    parentPort.on('message',data=>self.onmessage({data}))
    ${built.outputFiles[0].text}
  `,{eval:true})
  try{
    worker.postMessage({cage:{...cage,brush:undefined}})
    for(const [who,fine] of [[p,true],[other,false],[{...p,style:'braid'},false],[{...other,style:'fade'},true]] as const){
      const message=once(worker,'message')
      worker.postMessage({portrait:who,fine})
      const [packet]=await message
      const original=sculpt(who,fine)
      assert.deepEqual(packHead(unpackHead(packet)).data,original.data)
      assert.equal(new Set(original.transfer).size,original.transfer.length)
      assert.ok(cage.forms[0].byteLength>0)
    }
    // A match uses a fixed collar shared by ten independent skeletons.
    // Verify final eyelid normals as well as the welded edge and weights.
    const player=makeHuman(body),cut=torso((player.rig.hip.parent as SkinnedMesh).geometry)
    try{
      const ring=neckRing(cut.geometry)
      for(const who of [p,other]){
        const message=once(worker,'message')
        worker.postMessage({portrait:who,fine:true,ring})
        const [packet]=await message
        const {ratio,vertical,lift}=proportion(who)
        const face=attachNeck(faceSurface(cage,who),cage,cut.geometry,ratio,vertical,lift)
        const expected=packHead({face,hair:coiffure(who,true,cage)})
        assert.deepEqual(packHead(unpackHead(packet)).data,expected.data)
        assert.ok(packet.face.normals.length&&packet.face.fields.skinIndex)
      }
      // A visiting student can ride, so the head uses the cockpit eye
      // height and a moving collar. Compare the entire welded face against
      // an independently fitted body, across both ends of the size range.
      assert.equal(studentCollar(body),undefined)
      player.setPortrait(cage,{...p,build:1.11},true)
      const shared=studentCollar(body)!
      assert.ok(shared)
      for(const [who,fine] of [
        [{...p,build:.84,height:145,neckLength:-1,headSize:.88},false],
        [{...other,build:1.14,height:205,neckLength:1,headSize:1.15},true],
        [{...p,height:176,neckLength:.7},true],[{...other,height:176,neckLength:-.7},false]
      ] as const){
        const source=body.slice(0),direct=makeHuman(source)
        try{
          const message=once(worker,'message')
          worker.postMessage({portrait:who,fine,ring:shared,placement:wornProportion(who)})
          direct.setPortrait(cage,who,fine)
          const [packet]=await message
          const face=(direct.root.getObjectByName('atelier-face') as Mesh).geometry
          assert.deepEqual(packet.face,packHead({face,hair:coiffure(who,fine,cage)}).data.face)
          assert.deepEqual(studentCollar(source),shared)
          assert.notEqual(studentCollar(source),shared)
        }finally{direct.dispose()}
        assert.equal(studentCollar(source),undefined)
      }
    }finally{cut.dispose();player.dispose()}
    assert.equal(studentCollar(body),undefined)
  }finally{await worker.terminate()}
})

test('room / skipping admission primes the same post-grip cut without fitting the local actor',()=>{
  const source=body.slice(0),host=makeHuman(source),guest=makeHuman(source),control=makeHuman(body.slice(0))
  const skin=(avatar:typeof host)=>avatar.rig.hip.parent as SkinnedMesh
  const uniform=skin(host).geometry
  try{
    warmStudentCollar(source,host.rig.hip)
    const ring=studentCollar(source)
    assert.ok(ring)
    assert.equal(skin(host).geometry,uniform)
    assert.equal(host.root.getObjectByName('atelier-face'),undefined)
    guest.setPortrait(cage,other,true)
    control.setPortrait(cage,other,true)
    const outfit=skin(guest).geometry
    for(const name of ['position','normal','skinIndex','skinWeight'])
      assert.deepEqual(outfit.getAttribute(name).array,skin(control).geometry.getAttribute(name).array)
    assert.deepEqual(neckRing(outfit),ring)
    warmStudentCollar(source,guest.rig.hip)
    assert.equal(studentCollar(source),ring)
  }finally{host.dispose();guest.dispose();control.dispose()}
  assert.equal(studentCollar(source),undefined)
})

test('room / pending changes cancel without crossing identities; an unavailable worker leaves a synchronous fit',()=>{
  const initial=Object.getOwnPropertyDescriptor(globalThis,'Worker')
  let instance:Mock,closed=0
  class Mock {
    sent:unknown[]=[]
    onmessage?:(e:{data:unknown})=>void
    onmessageerror?:()=>void
    constructor(){instance=this}
    postMessage(message:unknown){this.sent.push(message)}
    terminate(){closed++}
  }
  const queue=new ShapeQueue(cage,'// controlled queue')
  try{
    Object.defineProperty(globalThis,'Worker',{value:Mock,configurable:true})
    assert.equal(new ShapeQueue(cage,'').request(p,true),undefined)
    const retired=queue.request(p,true)!,change=queue.request(other,true)!,next=queue.request(p,false)!
    assert.equal(instance!.sent.length,2)
    assert.equal((instance!.sent[0] as {cage:typeof cage}).cage.brush,undefined)
    retired.cancel();change.cancel()
    instance!.onmessage!({data:null})
    assert.equal(instance!.sent.length,3)
    assert.equal(next.done,false)
    assert.equal(retired.parts,undefined)
    instance!.onmessage!({data:sculpt(p,false).data})
    assert.ok(next.done&&next.parts)
    const a=queue.request(p,true)!,b=queue.request(other,false)!
    instance!.onmessageerror!()
    assert.ok(a.done&&b.done&&!a.parts&&!b.parts)
    assert.equal(queue.request(p,false),undefined)
    queue.dispose()
    assert.equal(closed,1)
  }finally{
    queue.dispose()
    if(initial)Object.defineProperty(globalThis,'Worker',initial)
    else Reflect.deleteProperty(globalThis,'Worker')
  }
})

test('room / passenger prewarm matches both first poses without disturbing a live rider',()=>{
  for(const fitted of [false,true]){
    const rider=makeHuman(body)
    try{
      if(fitted)rider.setPortrait(cage,p,true)
      const {rig,root}=rider,skin=rig.hip.parent as SkinnedMesh
      const before=skin.geometry.morphAttributes.position?.length??0
      const worn=[...rig.helmet.children,root.getObjectByName('atelier-face'),root.getObjectByName('atelier-hair')]
      const parents=worn.map(node=>node?.parent)
      const layer=passengerPrograms(rider)!
      const shirt=layer.children[0] as SkinnedMesh
      assert.equal(layer.parent,null)
      assert.equal(shirt.material,skin.material)
      assert.equal(shirt.geometry.getAttribute('position').count,0)
      assert.equal(skin.geometry.morphAttributes.position?.length??0,before)
      assert.equal(layer.children.length,fitted?4:2)
      worn.forEach((node,i)=>{
        if(!node)return
        assert.equal(node.parent,parents[i])
        assert.ok(layer.children.some(part=>part!==node&&(part as Mesh).material===(node as Mesh).material
          &&(part as Mesh).geometry===(node as Mesh).geometry))
      })
      rider.strain.sample(rig.hip.quaternion,rig.thorax.quaternion,rig.shoulderL.quaternion,rig.shoulderR.quaternion)
      assert.ok(skin.geometry.morphAttributes.position!.length>before)
      for(const key of ['position','normal'] as const){
        assert.equal(shirt.geometry.morphAttributes[key]?.length,skin.geometry.morphAttributes[key]?.length)
      }
    }finally{rider.dispose()}
  }
})

test('room / only immutable fields are shared; builds and precompiled shirt and liner layouts stay independent',()=>{
  const a=makeHuman(body),b=makeHuman(body),copy=makeHuman(body.slice(0)),stage=new Group()
  try{
    a.setPortrait(cage,p,true)
    b.setPortrait(cage,other,true,'torso')
    b.setPortrait(cage,other,true,unpackHead(sculpt(other,true).data))
    copy.setPortrait(cage,other,true)
    const skin=(model:typeof a)=>model.rig.hip.parent as SkinnedMesh
    const left=skin(a),right=skin(b),own=skin(copy)
    const pos=right.geometry.getAttribute('position')
    const fields=right.geometry.morphAttributes.position!
    assert.notEqual(left.geometry,right.geometry)
    assert.notEqual(left.geometry.getAttribute('position').array,pos.array)
    assert.notEqual(left.morphTargetInfluences,right.morphTargetInfluences)
    assert.equal(left.geometry.morphAttributes.position![0],fields[0])
    assert.notEqual(own.geometry.morphAttributes.position![0],fields[0])
    assert.deepEqual(own.geometry.getAttribute('position').array,pos.array)
    for(const name of ['atelier-face','atelier-hair']){
      const one=(b.root.getObjectByName(name) as Mesh).geometry
      const two=(copy.root.getObjectByName(name) as Mesh).geometry
      assert.deepEqual(one.getAttribute('position').array,two.getAttribute('position').array)
      assert.deepEqual(one.index!.array,two.index!.array)
    }
    const alpha=pos.array.slice()
    const face=a.root.getObjectByName('atelier-face') as SkinnedMesh
    const sample=new SkinnedMesh(face.geometry,face.material)
    sample.name=face.name;stage.add(sample)
    const warm=studentPrograms(stage,a.rig)!
    for(const g of [warm.shirt,warm.hair]){
      assert.ok(g.hasAttribute('normal')&&g.hasAttribute('position'))
      assert.equal(g.getAttribute('position').count,0)
    }
    assert.equal(warm.shirt.morphAttributes.position!.length,fields.length)
    assert.equal(warm.shirt.morphAttributes.normal!.length,right.geometry.morphAttributes.normal!.length)
    const hair=b.root.getObjectByName('atelier-hair') as Mesh
    assert.equal(warm.hair.morphAttributes.position!.length,hair.geometry.morphAttributes.position!.length)
    a.setPortrait(cage,{...p,build:1.08},true)
    a.dispose()
    assert.deepEqual(pos.array,alpha)
    assert.ok(fields[0].array.length>0)
  }finally{stage.clear();a.dispose();b.dispose();copy.dispose()}
})

test('room / cached neck cuts are private even after the first owner changes shape and leaves',()=>{
  const source=body.slice(0),lead=makeHuman(source),next=makeHuman(source)
  const plain=makeHuman(body.slice(0))
  const skin=(model:typeof lead)=>model.rig.hip.parent as SkinnedMesh
  try{
    lead.setPortrait(cage,{...p,build:1.09},true)
    const field=skin(lead).geometry.morphAttributes.position![0]
    for(const attr of ['position','normal','skinIndex','skinWeight']){
      const owner=skin(lead).geometry.getAttribute(attr)
      owner.setX(0,37)
    }
    lead.dispose()
    next.setPortrait(cage,other,true);plain.setPortrait(cage,other,true)
    assert.equal(skin(next).geometry.morphAttributes.position![0],field)
    assert.notEqual(skin(plain).geometry.morphAttributes.position![0],field)
    for(const name of ['position','normal','skinIndex','skinWeight']){
      const fresh=skin(plain).geometry.getAttribute(name)
      assert.deepEqual(skin(next).geometry.getAttribute(name).array,fresh.array)
    }
  }finally{lead.dispose();next.dispose();plain.dispose()}
})
