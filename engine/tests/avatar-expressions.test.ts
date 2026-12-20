// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Box3,Mesh,SkinnedMesh,Vector3} from 'three'
import {createAvatar} from '../src/view/avatar'
import {importModel} from '../src/view/avatar/import'
import {shapeFixture} from './fixtures/avatar-shapes'

test('expression / preserve GLB names, node defaults and non-facial targets through partial controls',async()=>{
  const names=['Wolf3D_Head.eyeBlinkLeft','Blink_R','mouthSmileLeft','mouthSmileRight',
    'eyeLookInLeft','eyeLookOutRight','eyeLookUp_L','eyeLookDownRight','collarWidth']
  const {bytes}=shapeFixture(names,d=>{
    d.meshes[0].weights=names.map(()=>0)
    d.nodes.at(-1).weights=[0,0,.2,0,0,0,0,0,.37]
  })
  const model=await importModel(bytes)
  try{
    const mesh=model.root.children[0] as Mesh,w=mesh.morphTargetInfluences!
    assert.deepEqual(model.warnings,[])
    assert.equal(mesh.morphTargetDictionary!.collarWidth,8)
    assert.deepEqual(w,[0,0,.2,0,0,0,0,0,.37])
    model.setExpression!({blinkLeft:.8,smile:.5,lookX:.4,lookY:-.3})
    assert.deepEqual(w,[.8,0,.2+.8*.5,.5,.4,.4,0,.3,.37])
    model.setExpression!({blink:2,blinkRight:-1,lookX:NaN,lookY:1})
    assert.deepEqual(w,[1,0,.2+.8*.5,.5,0,0,1,0,.37])
    model.setExpression!({smile:0,blink:0,lookY:0})
    assert.deepEqual(w,[0,0,.2,0,0,0,0,0,.37])
  }finally{model.dispose?.()}
})

test('expression / eyelids close on the live player rig after head turn, wardrobe and camera changes',async()=>{
  const {bytes,eye,delta}=shapeFixture(['Fcl_EYE_Close_L','Fcl_EYE_Close_R','smile'],undefined,'mixamo')
  const player=createAvatar(Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer)
  const model=await importModel(bytes)
  try{
    player.mountModel(model);player.setModel('custom')
    const mesh=model.root.children[0] as SkinnedMesh
    assert(mesh.isSkinnedMesh&&eye>=0&&delta<-.025)
    model.setExpression!({smile:.5})
    function step(time:number,speed=2.6){
      player.update({time,dt:1/60,speed,strafe:0,grounded:true,vertical:0,looking:.7,
        action:'free',charge:0,release:0,steer:0,pitch:.12,carry:null,ride:null,held:null})
      player.root.updateMatrixWorld(true)
      return player.rig.head.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(eye,new Vector3())))
    }
    const open=step(2.32),squint=mesh.morphTargetInfluences![0]
    assert(squint>0&&squint<.1)
    player.setOutfit('court');player.firstPerson(true)
    const shut=step(2.408)
    assert(Math.abs(shut.y-open.y-delta*(1-squint))<1e-5)
    assert(mesh.morphTargetInfluences![1]>.999)
    assert.equal(mesh.morphTargetInfluences![2],.5)
    const g=mesh.geometry
    assert(g.drawRange.count>0&&!g.index!.array.slice(0,g.drawRange.count).includes(eye))
    player.firstPerson(false)
    assert.equal(g.index!.count,g.drawRange.count)
    player.setModel('kite');step(2.7,0)
    assert(!model.root.visible)
    player.setModel('custom')
    const [left,right,smile]=mesh.morphTargetInfluences!
    assert(left<.1&&left===right&&smile===.5)
    const reopened=step(2.8)
    assert(Math.abs(reopened.y-open.y-delta*(mesh.morphTargetInfluences![0]-squint))<1e-5)
    assert(reopened.distanceTo(shut)>.02)
  }finally{player.dispose()}
})

test('expression / VRM 0 mesh groups use percent weights and binary blink without doubling side presets',async()=>{
  const {bytes}=shapeFixture(['lidA','lidB','happy','other'],d=>{
    d.extensions={VRM:{blendShapeMaster:{blendShapeGroups:[
      {presetName:'blink',isBinary:true,binds:[{mesh:0,index:0,weight:80},{mesh:0,index:1,weight:90}]},
      {presetName:'blink_l',binds:[{mesh:0,index:0,weight:100}]},
      {presetName:'blink_r',binds:[{mesh:0,index:1,weight:100}]},
      {presetName:'joy',binds:[{mesh:0,index:2,weight:65}]},
      {presetName:'lookdown',binds:[{mesh:0,index:3,weight:40}]}
    ]}}}
  })
  const model=await importModel(bytes)
  try{
    const w=(model.root.children[0] as Mesh).morphTargetInfluences!
    model.setExpression!({blink:.4,smile:1,lookY:-.5})
    assert.deepEqual(w,[0,0,.65,.2])
    model.setExpression!({blink:.8})
    assert.deepEqual(w,[.8,.9,.65,.2])
    model.setExpression!({blinkLeft:.7,blinkRight:0})
    assert.deepEqual(w,[.7,0,.65,.2])
  }finally{model.dispose?.()}
})

test('expression / VRM 1 binds follow a particular node across primitives sharing the same mesh',async()=>{
  const {bytes}=shapeFixture(['eyeBlinkLeft','lookLeft','smile'],d=>{
    const node=d.nodes.length
    d.nodes.push({...d.nodes.at(-1),name:'second'})
    d.scenes[0].nodes.push(node)
    d.meshes[0].primitives.push({...d.meshes[0].primitives[0]})
    d.extensions.VRMC_vrm.expressions={preset:{
      blinkLeft:{morphTargetBinds:[{node,index:0,weight:.75}]},
      lookLeft:{morphTargetBinds:[{node,index:1,weight:.5}]},
      happy:{morphTargetBinds:[{node,index:2,weight:1}]}
    }}
  },'vrm')
  const model=await importModel(bytes)
  try{
    assert.equal(model.kind,'skinned')
    model.setExpression!({blink:.4,smile:.8,lookX:-.7})
    const w=model.root.children.map(m=>(m as Mesh).morphTargetInfluences)
    assert.deepEqual(w,[[0,0,0],[0,0,0],[.4*.75,.35,.8],[.4*.75,.35,.8]])
  }finally{model.dispose?.()}
})

test('expression / normalize translated, non-uniformly scaled and rotated relative deltas, zero omitted slots',async()=>{
  const {bytes,eye,delta}=shapeFixture(['blink','lookUp'],d=>{
    const a=Math.PI/4
    Object.assign(d.nodes[0],{translation:[3,-7,5],scale:[1,2,3],rotation:[0,0,Math.sin(a),Math.cos(a)]})
    const targets=d.meshes[0].primitives[0].targets
    targets[1]={NORMAL:targets[0].POSITION}
  },'rigid')
  const model=await importModel(bytes)
  try{
    const mesh=model.root.children[0] as Mesh
    const g=mesh.geometry,m=g.morphAttributes
    const before=mesh.getVertexPosition(eye,new Vector3())
    model.setExpression!({blink:1,lookY:1})
    const change=mesh.getVertexPosition(eye,new Vector3()).sub(before)
    // Geometry bounds also include conservative morph expansion.
    const bounds=new Box3()
    for(let i=0;i<g.attributes.position.count;i++)bounds.expandByPoint(new Vector3().fromBufferAttribute(g.attributes.position,i))
    const {x:width,y:height}=bounds.getSize(new Vector3())
    assert(Math.abs(height-1.76)<1e-5)
    assert(Math.abs(change.x+delta*width/1.76)<1e-5)
    assert(Math.abs(change.y)+Math.abs(change.z)<1e-5)
    assert.equal(new Vector3().fromBufferAttribute(m.position![1],eye).length(),0)
    assert.equal(new Vector3().fromBufferAttribute(m.normal![0],eye).length(),0)
    const normal=new Vector3().fromBufferAttribute(m.normal![1],eye)
    assert(normal.x>.01&&normal.x<.05&&Math.abs(normal.y)<1e-6)
  }finally{model.dispose?.()}
})

test('expression / bounded targets prioritize late VRM binds and keep matching names, defaults and input bytes',async()=>{
  const names=Array.from({length:68},(_,i)=>'形态'+i)
  const {bytes}=shapeFixture(names,d=>{
    const node=d.nodes.length-1
    d.nodes[node].weights=names.map((_,i)=>i===67?.2:0)
    d.extensions.VRMC_vrm.expressions={preset:{blink:{morphTargetBinds:[{node,index:67,weight:.5}]}}}
  },'vrm')
  const original=bytes.slice(0),model=await importModel(bytes)
  try{
    assert.deepEqual(bytes,original)
    assert.match(model.title,/表情超限/)
    assert.match(model.warnings![0],/4 个形态键/)
    const mesh=model.root.children[0] as Mesh,w=mesh.morphTargetInfluences!
    assert.equal(w.length,64)
    assert.equal(mesh.morphTargetDictionary!['形态67'],63)
    assert.equal(w[63],.2)
    model.setExpression!({blink:1})
    assert.equal(w[63],.2+.8*.5)
    assert.equal(w[62],0)
  }finally{model.dispose?.()}
})

test('expression / count per-instance texture layers, drop malformed targets without dropping the rig',async()=>{
  const names=Array.from({length:48},(_,i)=>i===47?'eyeBlinkLeft':'slider'+i)
  const large=shapeFixture(names,d=>{
    for(let i=1;i<10;i++)d.scenes[0].nodes.push(d.nodes.push({...d.nodes.at(-1)})-1)
  })
  const model=await importModel(large.bytes)
  try{
    const mesh=model.root.children[0] as Mesh
    const count=mesh.morphTargetInfluences!.length
    assert(count>0&&count<48)
    assert(count*mesh.geometry.attributes.position.count*10<=1_500_000)
    assert.equal(mesh.morphTargetDictionary!.eyeBlinkLeft,count-1)
    assert.match(model.title,/表情超限/)
  }finally{model.dispose?.()}
  const bad=shapeFixture(['blink'],d=>{
    d.nodes.at(-1).weights=[1]
    d.meshes[0].primitives[0].targets[0].POSITION=999
  })
  const fallback=await importModel(bad.bytes)
  try{
    assert.equal(fallback.kind,'skinned')
    assert.match(fallback.title,/异常表情/)
    assert.equal((fallback.root.children[0] as Mesh).morphTargetInfluences,undefined)
    fallback.setExpression?.({blink:1})
  }finally{fallback.dispose?.()}
})

test('expression / VRM 1 smile attenuates blink and suppresses binary gaze until it releases',async()=>{
  const {bytes}=shapeFixture(['a','b','c'],d=>{
    const bind=(index:number)=>[{node:d.nodes.length-1,index,weight:1}]
    d.extensions.VRMC_vrm.expressions={preset:{
      happy:{morphTargetBinds:bind(0),overrideBlink:'blend',overrideLookAt:'blend'},
      blink:{morphTargetBinds:bind(1)},
      lookUp:{morphTargetBinds:bind(2),isBinary:true}
    }}
  },'vrm')
  const model=await importModel(bytes)
  try{
    const w=(model.root.children[0] as Mesh).morphTargetInfluences!
    model.setExpression!({blink:1,smile:.25,lookY:.95})
    assert.deepEqual(w,[.25,.75,0])
    model.setExpression!({smile:0})
    assert.deepEqual(w,[0,1,1])
  }finally{model.dispose?.()}
})
