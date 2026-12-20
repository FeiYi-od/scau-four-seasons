// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,Mesh,SkinnedMesh,Vector3} from 'three'
import {sample} from '../scripts/avatar/sample'
import {importModel} from '../src/view/avatar/import'
import {makeHuman} from '../src/view/avatar/human'
import {createAvatar} from '../src/view/avatar'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer

test('adapter / standard, Blender, Mixamo and VRM T poses reach the same moving palm and sole sockets',async()=>{
  const player=createAvatar(data)
  try{
    for(const layout of ['mixamo','standard','vrm','blender'] as const){
      const model=await importModel(sample(layout))
      try{
        assert.equal(model.kind,'skinned')
        player.root.add(model.root)
        const mesh=model.root.children[0] as SkinnedMesh
        const {position,skinIndex}=mesh.geometry.attributes
        model.update?.(player.rig)
        assert.equal(mesh.skeleton.bones.length,31)
        let hand=-1,foot=-1,head=-1
        for(let i=0;i<position.count;i++){
          const id=mesh.skeleton.bones[skinIndex.getX(i)].name
          if(id==='handR'&&(hand<0||position.getX(i)>position.getX(hand)))hand=i
          if(id==='head'&&(head<0||position.getY(i)>position.getY(head)))head=i
          if(id==='footL'&&(foot<0||position.getY(i)<position.getY(foot)))foot=i
        }
        assert(hand>=0&&head>=0&&foot>=0)
        const active=new Set(Array.from({length:position.count},(_,i)=>mesh.skeleton.bones[skinIndex.getX(i)].name))
        for(const limb of ['armL','armR','sleeveL','sleeveR','handL','handR'])assert.ok(active.has(limb),layout+' dropped '+limb)
        assert(position.getX(hand)>.84)
        for(let tick=0;tick<64;tick++){
          const carry=tick>32
          player.update({dt:1/60,time:tick/60,speed:carry?0:3.1,strafe:0,grounded:true,vertical:0,
            action:carry?'carry':'free',charge:carry?1:0,looking:.56,release:0,steer:0,pitch:.05,
            carry:carry?[.184,1.78,-.34]:null,ride:null,held:carry?{round:true,halfWidth:.122}:null})
          player.root.updateMatrixWorld(true)
          const bone=(i:number)=>mesh.skeleton.bones[skinIndex.getX(i)]
          const local=(i:number)=>bone(i).worldToLocal(mesh.applyBoneTransform(i,new Vector3().fromBufferAttribute(position,i)))
          assert(Math.abs(local(hand).y+.156)<.002)
          assert(Math.abs(local(foot).y+.105)<.001)
          assert(Math.abs(local(head).y-.21)<.002)
        }
        model.firstPerson?.(true)
        const near=mesh.geometry.drawRange.count
        assert(near>0&&near<mesh.geometry.index!.count)
        assert(!mesh.geometry.index!.array.slice(0,near).includes(head))
        assert(mesh.geometry.index!.array.slice(0,near).includes(hand))
        model.firstPerson?.(false)
        assert.equal(mesh.geometry.drawRange.count,mesh.geometry.index!.count)
      }finally{player.root.remove(model.root);model.dispose?.()}
    }
  }finally{player.dispose()}
})

test('adapter / unrigged models sit on ground, replacement and view changes never duplicate the player',async()=>{
  const human=makeHuman(data)
  try{
    const model=await importModel(sample('rigid'))
    const g=new Box3().setFromObject(model.root)
    assert.equal(model.kind,'rigid')
    assert.match(model.title,/仅整体跟随/)
    assert(Math.abs(g.min.y)<1e-5&&Math.abs(g.max.y-1.76)<1e-5)
    const skin=human.root.children[0] as SkinnedMesh
    assert(!Array.isArray(skin.material))
    const rigid=model.root.children[0] as Mesh
    let released=0
    rigid.geometry.addEventListener('dispose',()=>{released++})
    human.setModel('custom')
    assert(skin.material.visible)
    human.mountModel(model)
    assert.equal(skin.material.visible,false)
    assert(!!model.root.visible)
    human.firstPerson(true)
    assert.equal(rigid.geometry.drawRange.count,0)
    human.setModel('human')
    assert(!model.root.visible&&skin.material.visible)
    assert.equal(released,0)
    human.firstPerson(false);human.setModel('custom')
    assert(rigid.geometry.drawRange.count>0)
    human.mountModel(null)
    assert(skin.material.visible)
    assert.equal(released,1)
    assert.equal(model.root.parent,null)
  }finally{human.dispose()}
})

test('adapter / reject malformed bytes, external references and cyclic skeletons before loading',async()=>{
  function modify(fn:(doc:any)=>void){
    const source=sample(),view=new DataView(source)
    const len=view.getUint32(12,true)
    const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(source,20,len)))
    fn(doc)
    const json=JSON.stringify(doc),size=(json.length+3)&~3
    const result=new Uint8Array(source.byteLength-len+size)
    result.set(new Uint8Array(source,0,20))
    result.set(new TextEncoder().encode(json.padEnd(size,' ')),20)
    result.set(new Uint8Array(source,20+len),20+size)
    const out=new DataView(result.buffer)
    out.setUint32(8,result.byteLength,true);out.setUint32(12,size,true)
    return result.buffer
  }
  await assert.rejects(importModel(new ArrayBuffer(0)),/GLB/)
  await assert.rejects(importModel(modify(d=>d.images=[{uri:'https://example.invalid/test.png'}])),/外部/)
  await assert.rejects(importModel(modify(d=>d.buffers[0].uri='file:abc.bin')),/外部/)
  await assert.rejects(importModel(modify(d=>d.nodes[0].children.push(0))),/循环/)
  await assert.rejects(importModel(modify(d=>d.accessors[0].count=1e9)),/精简/)
})
