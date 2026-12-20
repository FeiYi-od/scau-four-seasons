// SPDX-License-Identifier: MIT
import {rackEntities} from './fixtures/rack'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Scene,SkinnedMesh,Vector3,type BufferGeometry} from 'three'
import {neckline,prepareBody} from '../src/view/atelier/join'
import {bakeTorso,torso} from '../src/view/atelier/torso'
import {makeHuman} from '../src/view/avatar/human'
import {ParticipantView,type Participant} from '../src/view/participants'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const keys=['shoulders','scapula','shoulderSlope'] as const
const extra=['strength','waist','posture','chestDepth'] as const
const ends=[-1,1]
const corners=ends.flatMap(shoulders=>ends.flatMap(scapula=>ends.map(shoulderSlope=>({shoulders,scapula,shoulderSlope}))))

test('atelier / independent shoulder and blade fields pin the neckline, hands and chest',()=>{
  const human=makeHuman(data),skin=human.rig.hip.parent as SkinnedMesh
  const source=skin.geometry,owner=torso(source),g=owner.geometry
  try{
    assert.equal(g.morphTargetsRelative,true)
    const {indices,count}=neckline(g),pos=g.attributes.position
    assert.equal(g.drawRange.count,count)
    assert.deepEqual(g.morphAttributes.position!.map(a=>a.name),[...keys,...extra,'bodyFrame'])
    assert.deepEqual(g.morphAttributes.normal!.map(a=>a.name),[...keys,...extra,'bodyFrame'])
    for(const [j,d] of g.morphAttributes.position!.slice(0,keys.length).entries()){
      const dn=g.morphAttributes.normal![j],axis=[0,2,1][j]
      let peak=0,left=0,right=0,normal=0
      const v=new Vector3()
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
        const shift=d.getComponent(i,axis)
        const tilt=v.fromBufferAttribute(dn,i).length()
        assert.equal(v.fromBufferAttribute(d,i).lengthSq(),shift*shift)
        if(y<=1.11||y>=1.48||indices.includes(i)||j===1&&z<=.055){
          assert.equal(shift,0)
          assert.equal(tilt,0)
        }
        if(!shift)continue
        assert.ok(j===0?x*shift>0:j===1?shift>0:shift<0)
        assert.ok(Number.isFinite(tilt)&&tilt<.65)
        peak=Math.max(peak,Math.abs(shift))
        normal=Math.max(normal,tilt)
        if(x<0)left++
        if(x>0)right++
      }
      assert.ok(left>150&&right>150&&peak>.017&&peak<.03&&normal>.1,keys[j])
    }
  }finally{owner.dispose();human.dispose()}
})

test('atelier / shared crop, per-person weights, legacy reset and one disposal',()=>{
  const human=makeHuman(data),player=human.rig.hip.parent as SkinnedMesh,source=player.geometry
  const owner=torso(source),people=Array.from({length:12},()=>new SkinnedMesh(source,player.material))
  const original=source.getAttribute('position').array.slice()
  let freed=0
  owner.geometry.addEventListener('dispose',()=>freed++)
  try{
    for(const [i,s] of people.entries())owner.fit(s,corners[i%corners.length])
    assert.equal(new Set(people.map(s=>s.geometry)).size,1)
    assert.equal(new Set(people.map(s=>s.morphTargetInfluences)).size,people.length)
    const edited=people[2],previous=edited.morphTargetInfluences
    for(let i=0;i<50;i++)owner.fit(edited,{shoulders:(i-24)/25})
    assert.equal(edited.morphTargetInfluences,previous)
    assert.deepEqual(previous,[1,0,0,0,0,0,0,0])
    for(const [i,s] of people.entries()){
      const p=corners[i%corners.length]
      if(s!==edited)assert.deepEqual(s.morphTargetInfluences,[...keys.map(k=>p[k]),0,0,0,0,0])
    }
    owner.fit(edited)
    assert.equal(edited.geometry,source)
    assert.equal(edited.morphTargetInfluences,undefined)
    assert.equal(edited.morphTargetDictionary,undefined)
    owner.fit(edited,{})
    assert.deepEqual(edited.morphTargetInfluences,[0,0,0,0,0,0,0,0])
    assert.deepEqual(source.getAttribute('position').array,original)
    assert.equal(source.morphAttributes.position,undefined)
    assert.equal(freed,0)
  }finally{
    owner.dispose();owner.dispose()
    human.dispose()
  }
  assert.equal(freed,1)
})

test('atelier / a tailored export reproduces live offsets without changing RGBA metadata or padding',()=>{
  const human=makeHuman(data),source=(human.rig.hip.parent as SkinnedMesh).geometry
  const owner=torso(source),g=owner.geometry,plain=prepareBody(source)
  try{
    const p={shoulders:-.8,scapula:.61,shoulderSlope:-.31}
    const pos=g.attributes.position,delta=g.morphAttributes.position!
    const base=new Float32Array((pos.count+7)*4).fill(-9)
    for(let i=0;i<pos.count;i++)base.set([pos.getX(i)+.012,pos.getY(i),pos.getZ(i)+.021,i%13],i*4)
    const cut=base.slice(),fallback=base.slice()
    bakeTorso(g,p,cut)
    bakeTorso(plain,p,fallback)
    assert.deepEqual(cut,fallback)
    for(let i=0;i<pos.count;i++){
      for(let j=0;j<3;j++){
        const a=i*4+j
        const expected=delta.slice(0,keys.length).reduce((sum,d,k)=>sum+p[keys[k]]*d.getComponent(i,j),base[a])
        assert.equal(cut[a],Math.fround(expected))
      }
      assert.equal(cut[i*4+3],base[i*4+3])
    }
    assert.deepEqual(cut.slice(pos.count*4),base.slice(pos.count*4))
    assert.throws(()=>bakeTorso(g,p,new Float32Array(pos.count*3)),/裁片/)
  }finally{owner.dispose();plain.dispose();human.dispose()}
})

function changed(g:BufferGeometry){
  const affected=g.morphAttributes.position!
  const ids=new Set<number>(),triangles:number[][]=[],index=g.index!
  const delta=new Vector3()
  for(let i=0;i<g.drawRange.count;i+=3){
    const tri=[index.getX(i),index.getX(i+1),index.getX(i+2)]
    if(!tri.some(j=>affected.some(a=>delta.fromBufferAttribute(a,j).lengthSq()>0)))continue
    triangles.push(tri)
    for(const j of tri)ids.add(j)
  }
  return {ids,triangles}
}

test('atelier / a raised two-handed grip stays fixed without folding the deformed sleeve through the chest',()=>{
  const human=makeHuman(data),scene=new Scene(),view=new ParticipantView(scene,human,true,undefined,undefined,rackEntities)
  const row:Participant={id:'check',p:[0,0,0],yaw:0,pitch:-.16,team:'amber',outfit:'varsity',
    toy:'kit.wave',focus:1,velocity:[0,0,0]}
  let owner:ReturnType<typeof torso>|undefined
  try{
    view.update([0,1,-2],10,1/60,[row])
    const skin=scene.getObjectByName('participant-skin') as SkinnedMesh
    const held=scene.getObjectByName('participant:kit.wave')!
    owner=torso(skin.geometry)
    const {ids,triangles}=changed(owner.geometry),pos=owner.geometry.attributes.position
    const hands:number[]=[]
    for(let i=0;i<pos.count;i++)if(Math.abs(pos.getX(i))>.246&&pos.getY(i)<.866)hands.push(i)
    assert.ok(hands.length>100&&triangles.length>1100)
    const a=new Vector3(),b=new Vector3(),v=new Vector3()
    const sample=()=>{
      const points:Vector3[]=[]
      for(const i of ids)points[i]=skin.getVertexPosition(i,new Vector3())
      return triangles.map(([i,j,k])=>a.subVectors(points[j],points[i]).cross(b.subVectors(points[k],points[i])).clone())
    }
    for(const [i,crouch] of [0,.45,1].entries()){
      view.update([0,1,-2],11+i,1/60,[{...row,crouch}])
      owner.fit(skin,{})
      scene.updateMatrixWorld(true)
      const reference=sample(),grip=hands.map(j=>skin.getVertexPosition(j,new Vector3()))
      const world=held.matrixWorld.clone()
      for(const p of corners){
        owner.fit(skin,p)
        scene.updateMatrixWorld(true)
        assert.deepEqual(held.matrixWorld,world)
        for(const [k,j] of hands.entries())assert.ok(skin.getVertexPosition(j,v).equals(grip[k]))
        const shape=sample()
        for(let k=0;k<shape.length;k++)assert.ok(shape[k].dot(reference[k])>=0,'sleeve reversed at '+triangles[k])
      }
    }
    owner.fit(skin)
  }finally{owner?.dispose();view.dispose();human.dispose()}
})
