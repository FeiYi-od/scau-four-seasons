// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {SkinnedMesh,Vector3} from 'three'
import {convertMmd} from '../scripts/avatar/mmd/convert'
import {sampleMmd} from '../scripts/avatar/mmd/sample'
import {skeleton} from '../scripts/avatar/mmd/rig'
import {createAvatar} from '../src/view/avatar'
import {importModel} from '../src/view/avatar/import'

const base=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.0001,a+' vs '+b)
function chunks(glb:Uint8Array<ArrayBuffer>){
  const dv=new DataView(glb.buffer,glb.byteOffset,glb.byteLength)
  const n=dv.getUint32(12,true)
  assert.equal(dv.getUint32(8,true),glb.byteLength)
  const doc=JSON.parse(new TextDecoder().decode(glb.subarray(20,20+n)))
  const bin=glb.subarray(n+28)
  assert.equal(doc.buffers[0].byteLength,bin.length)
  function entry(id:number){
    const a=doc.accessors[id],view=doc.bufferViews[a.bufferView]
    assert.ok(view.byteOffset%4===0&&view.byteOffset+view.byteLength<=bin.length)
    const bytes=bin.subarray(view.byteOffset,view.byteOffset+view.byteLength)
    const T=a.componentType===5126?Float32Array:a.componentType===5123?Uint16Array:Uint32Array
    return new T(bytes.buffer,bytes.byteOffset,bytes.length/T.BYTES_PER_ELEMENT)
  }
  return {doc,entry}
}

for(const f of ['pmx20','pmx21','pmd'] as const)test('MMD / '+f+' links a real joint hierarchy, skin, blink and smile to the live avatar',async()=>{
  const source=sampleMmd(f)
  const padded=new Uint8Array(source.length+7)
  padded.set(source,3)
  const {glb,report}=await convertMmd(padded.subarray(3,-4))
  assert.deepEqual(padded.subarray(3,-4),source)
  assert.equal(report.version,f==='pmd'?1:f==='pmx20'?2:2.1)
  assert.deepEqual(report.morphs,['Blink','Smile','Speak'])
  assert.equal(report.mapped.length,19)
  assert.deepEqual(report.warnings,[])
  assert.equal(report.skinned,true)
  const model=await importModel(glb.buffer),player=createAvatar(base)
  try{
    assert.equal(model.kind,'skinned')
    player.mountModel(model)
    player.setModel('custom')
    const meshes=model.root.children as SkinnedMesh[]
    assert.ok(meshes.every(m=>m instanceof SkinnedMesh))
    assert.ok(meshes.every(m=>m.skeleton.bones.length===31))
    assert.equal(meshes.filter(m=>m.morphTargetInfluences).length,1)
    const screen=meshes.find(m=>m.morphTargetInfluences)!
    model.setExpression!({blink:.8,smile:.42})
    assert.deepEqual(screen.morphTargetInfluences,[.8,.42,0])
    const g=screen.geometry,shapes=g.morphAttributes.position!
    for(let i=0;i<g.attributes.position.count;i++){
      const eye=g.attributes.position.getY(i)>1.58
      // The PMD sample stores its base table in reverse order.
      if(eye)assert.equal(shapes[1].getY(i),0)
      else assert.equal(shapes[0].getY(i),0)
    }
    assert.ok(shapes.every(t=>t.array.some(x=>Math.abs(x)>.005)))
    const body=meshes[0],pos=body.geometry.attributes.position,ids=body.geometry.attributes.skinIndex
    const ix=(name:string)=>Array.from({length:pos.count},(_,i)=>i).find(i=>body.skeleton.bones[ids.getX(i)].name===name)!
    const hand=ix('handR'),foot=ix('footL'),head=ix('head')
    assert.ok(pos.getX(hand)>.65&&pos.getX(foot)<0&&pos.getZ(head)<0)
    const point=(i:number)=>body.applyBoneTransform(i,new Vector3().fromBufferAttribute(pos,i))
    const local=(i:number)=>body.skeleton.bones[ids.getX(i)].worldToLocal(point(i))
    let origin:Vector3[]=[]
    for(let tick=0;tick<54;tick++){
      const carry=tick>25
      player.update({dt:1/60,time:tick/60,speed:carry?0:3.3,strafe:0,grounded:true,vertical:0,looking:.38,
        action:carry?'carry':'free',charge:carry?1:0,release:0,steer:0,pitch:.21,
        carry:carry?[.184,1.78,-.34]:null,ride:null,held:carry?{round:true,halfWidth:.122}:null})
      player.root.updateMatrixWorld(true)
      if(!tick)origin=[point(hand),local(hand),local(foot),local(head)]
      for(const [j,index] of [hand,foot,head].entries())near(local(index).distanceTo(origin[j+1]),0)
    }
    assert.ok(point(hand).distanceTo(origin[0])>.35)
    model.firstPerson!(true)
    assert.equal(screen.geometry.drawRange.count,0)
    assert.ok(body.geometry.drawRange.count>0&&body.geometry.drawRange.count<body.geometry.index!.count)
    model.firstPerson!(false)
    assert.equal(screen.geometry.drawRange.count,screen.geometry.index!.count)
  }finally{player.dispose()}
})

test('MMD / winding, normal, UV, absolute bind pivots and metric scale agree across formats',async()=>{
  for(const format of ['pmx21','pmd'] as const){
    const {glb}=await convertMmd(sampleMmd(format),{scale:.16})
    const {doc,entry}=chunks(glb)
    assert.doesNotMatch(JSON.stringify(doc),/"uri":/)
    const joints=doc.skins[0].joints,ibm=entry(doc.skins[0].inverseBindMatrices)
    const i=joints.findIndex((node:number)=>doc.nodes[node].name==='armL')
    near(ibm[16*i+12],-.384);near(ibm[16*i+13],-2.734)
    const p=doc.meshes[4].primitives[0],xyz=entry(p.attributes.POSITION),uv=entry(p.attributes.TEXCOORD_0)
    const tri=entry(p.indices),normal=entry(p.attributes.NORMAL)
    const [a,b,c]=Array.from(tri.slice(-3))
    const v=(id:number)=>new Vector3().fromArray(xyz,id*3)
    const n=v(b).sub(v(a)).cross(v(c).sub(v(a))).normalize()
    assert.ok(n.z>.99&&normal[a*3+2]>.99)
    near(xyz[a*3+1],1.544*2);near(xyz[a*3+2],.3)
    near(uv[a*2+1],1);near(uv[b*2+1],0)
  }
})

test('MMD / additional UVs, IK, SDEF, QDEF and groups are consumed without shifting vertex data',async()=>{
  for(const f of ['pmx20','pmx21'] as const){
    const {glb,report}=await convertMmd(sampleMmd(f,'',{extra:true}))
    const {doc,entry}=chunks(glb)
    const weights=entry(doc.meshes[0].primitives[0].attributes.WEIGHTS_0)
    for(let j=0;j<weights.length;j+=4)near(weights[j]+weights[j+1]+weights[j+2]+weights[j+3],1)
    near(weights[4],.97)
    near(weights[8],.95)
    assert.match(report.warnings.join(' '),/SDEF/)
    assert.match(report.warnings.join(' '),/IK/)
    assert.deepEqual(report.morphs,['Blink','Smile','Speak'])
  }
})

test('MMD / English pivots are supported without treating IK controls as limbs',()=>{
  const names=['Hips','Head','LeftUpperArm','RightUpperArm','elbow_L','右ひじ','LeftShoulder','ankle.R','left_leg_IK','左腕捩']
  const rig=skeleton(names.map(name=>({name,english:'',position:[0,1,0],parent:-1})))
  assert.deepEqual(rig.mapped,['hip','head','armL','armR','sleeveL','sleeveR','shoulderL','footR'])
  assert.equal(rig.skinned,true)
  const local=['骨盆','头部','左上臂','右上臂','右前臂','右手腕','左大腿','左小腿','左脚']
  const cn=skeleton(local.map(name=>({name,english:'',position:[0,1,0],parent:-1})))
  assert.deepEqual(cn.mapped,['hip','head','armL','armR','sleeveR','handR','thighL','shinL','footL'])
})

test('MMD / an unknown rig remains usable as a rigid costume and the report says so',async()=>{
  const {glb,report}=await convertMmd(sampleMmd('pmx21','',{static:true}))
  assert.equal(report.skinned,false)
  assert.match(report.warnings.join(' '),/静态/)
  const model=await importModel(glb.buffer)
  try{assert.equal(model.kind,'rigid')}finally{model.dispose?.()}
})
