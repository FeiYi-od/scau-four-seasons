// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BoxGeometry,Mesh,SkinnedMesh,Matrix4,Quaternion,Vector3} from 'three'
import {createAvatar} from '../src/view/avatar'
import {fitBiped} from '../src/view/avatar/autoRig'
import {importModel} from '../src/view/avatar/import'
import {sample} from '../scripts/avatar/sample'
import {motionFrame,duration} from '../src/ui/atelier/rehearsal'
import {SkinCycle,nextSkin} from '../src/systems/skinCycle'
import {wearing} from '../src/systems/persona'

const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const deg=180/Math.PI
const x=(q:Quaternion)=>new Vector3(1,0,0).applyQuaternion(q)

test('rehearsal / lateral knee axes, free ankles and continuity across both mounts, release and recovery',()=>{
  for(const mode of ['bike','driver','bench','flight','crouch','run','walk'] as const)
    for(const side of [-1,1] as const){
      const a=createAvatar(bytes),last=new Map<string,Quaternion>()
      try{
        for(let i=0;i<duration;i++){
          const f=motionFrame(mode,i,side)
          a.root.rotation.y=f.yaw??0
          a.update(f)
          for(const k of ['L','R'] as const){
            const ctx=mode+' '+side+' '+k+' @ '+i
            const thigh=a.rig[`thigh${k}`],shin=a.rig[`shin${k}`],foot=a.rig[`foot${k}`]
            const hinge=deg*x(thigh.quaternion).angleTo(x(shin.quaternion))
            const ankle=deg*shin.quaternion.angleTo(foot.quaternion)
            assert(hinge<15,ctx+' hinge '+hinge)
            assert(ankle<60,ctx+' ankle '+ankle)
            assert(thigh.quaternion.angleTo(shin.quaternion)*deg<145,ctx+' knee fold')
            assert(shin.position.distanceTo(foot.position)>.32,ctx+' shin collapse')
            for(const b of [thigh,shin,foot]){
              const q=b.quaternion.clone().premultiply(a.root.quaternion)
              if(last.has(b.name))assert(q.angleTo(last.get(b.name)!)*deg<28,ctx+' snap '+b.name)
              last.set(b.name,q)
            }
          }
        }
      }finally{a.dispose()}
    }
})

test('workshop / original palettes keep bone names, rest hierarchy and weights, a bare biped gets a shared rig',async()=>{
  for(const layout of ['mixamo','blender','standard','vrm','rigid'] as const){
    const source=sample(layout),view=new DataView(source)
    const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(source,20,view.getUint32(12,true))))
    const model=await importModel(source,'automatic'),a=createAvatar(bytes)
    try{
      const mesh=model.root.children[0]
      assert(mesh instanceof SkinnedMesh)
      assert.equal(model.kind,'skinned')
      a.root.add(model.root);model.update!(a.rig)
      const {position:p,skinIndex,skinWeight}=mesh.geometry.attributes
      const bones=mesh.skeleton.bones
      if(layout==='rigid'){
        assert.match(model.title,/通用骨架/)
        assert.equal(bones.length,31)
        assert.equal(bones.find(b=>b.name==='footL'),a.rig.footL)
      }else{
        assert.match(model.title,/原生骨架/)
        const joints:number[]=doc.skins[0].joints
        assert.equal(bones.length,joints.length)
        for(const [i,n] of joints.entries()){
          const joint=doc.nodes[n]
          assert.equal(bones[i].name,joint.name.replace(/[:\[\]./]/g,''))
          for(const child of joint.children??[])if(joints.includes(child))
            assert.equal(bones[joints.indexOf(child)].parent,bones[i])
        }
        const attr=doc.meshes[0].primitives[0].attributes
        const offset=(field:string)=>{
          const ac=doc.accessors[attr[field]]
          return 28+view.getUint32(12,true)+(doc.bufferViews[ac.bufferView].byteOffset??0)+(ac.byteOffset??0)
        }
        const J=offset('JOINTS_0'),W=offset('WEIGHTS_0')
        for(let i=0;i<p.count;i+=37)for(let j=0;j<4;j++){
          assert.equal(skinIndex.getComponent(i,j),view.getUint8(J+4*i+j))
          assert.equal(skinWeight.getComponent(i,j),view.getUint8(W+4*i+j)/255)
        }
      }
      let stride=0
      const start:Vector3[]=[]
      for(const [i,key] of (['walk','driver','flight','carry'] as const).entries()){
        const f=motionFrame(key,87)
        a.root.rotation.y=f.yaw??0
        for(let j=0;j<12;j++)a.update({...f,time:i+j/60})
        a.root.updateMatrixWorld(true)
        for(let n=0;n<p.count;n+=11){
          let sum=0
          for(let k=0;k<4;k++)sum+=skinWeight.getComponent(n,k)
          assert(Math.abs(sum-1)<1e-5)
          const v=mesh.getVertexPosition(n,new Vector3())
          assert(Number.isFinite(v.length())&&v.length()<3,layout+' joint outlier')
          if(i===0)start[n]=v
          else if(p.getY(n)<.16)stride=Math.max(stride,start[n].distanceTo(v))
        }
      }
      assert(stride>.22,layout+' should move the actual shoe vertices')
      model.firstPerson?.(true)
      assert(mesh.geometry.drawRange.count>0&&mesh.geometry.drawRange.count<mesh.geometry.index!.count)
      model.firstPerson?.(false)
    }finally{model.root.removeFromParent();model.dispose?.();a.dispose()}
  }
})

test('workshop / a prop does not acquire arms and legs',()=>{
  const box=new BoxGeometry(.52,1.76,.44,4,12,4)
  try{
    box.translate(0,.88,0)
    assert.equal(fitBiped([new Mesh(box)],new Matrix4()),undefined)
  }finally{box.dispose()}
})

test('skin cycle / retain gear and identity between local models and restore the previous costume',()=>{
  const entries=['a','b'].map(c=>({id:c.repeat(64)})),cycle=new SkinCycle()
  const human=wearing(undefined,{model:'human',outfit:'weave',reel:true,maskStyle:'visor',mask:true})
  const first=cycle.step(human,entries)
  assert.equal(first.asset,entries[0].id)
  assert.equal(first.reel,true)
  assert.equal(first.outfit,human.outfit)
  const second=cycle.step(first,entries)
  assert.equal(second.asset,entries[1].id)
  assert.deepEqual(cycle.step(second,entries),human)
  assert.deepEqual(cycle.step(human,entries,true),second)
  assert.equal(nextSkin(first.asset!,[]),'atelier')
  assert.equal(cycle.step(wearing(undefined,{outfit:'mist'}),[]).outfit,'sprig')
})
