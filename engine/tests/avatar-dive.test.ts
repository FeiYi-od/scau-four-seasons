// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3,SkinnedMesh,Quaternion} from 'three'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {DT} from '../src/kernel/protocol'
import {delta} from '../src/kernel/math'
import {actorSample} from '../src/systems/actor'
import {createAvatar} from '../src/view/avatar'
import {pool,move} from './pool'

await ready()
const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer

for(const mode of ['free','light','heavy']){
  test('underwater push, glide and return with '+mode+' arms',()=>{
    const round=mode==='light',loaded=mode!=='free'
    const w=new World(pool(round)),player=createAvatar(data)
    const mesh=player.root.getObjectByName('player-skin') as SkinnedMesh
    const {position:p,sleeve}=mesh.geometry.attributes
    const pts=Array.from({length:p.count},(_,i)=>i)
    const crown=pts.filter(i=>p.getY(i)>1.455)
    const [left,right]=[-1,1].map(s=>pts.filter(i=>p.getX(i)*s>0&&p.getY(i)<.871&&sleeve.getX(i)>.8))
    const r=player.rig,joints=[r.head,r.hip,r.handL,r.handR,r.footL,r.footR,r.kneeL,r.elbowL]
    const prev=joints.map(()=>new Vector3()),peaks=joints.map(()=>0)
    const centre=new Vector3(),axis=new Vector3(0,1,0),inverse=new Quaternion(),v=new Vector3()
    const body=w.defs.get('load')!.body!
    assert(body.shape==='ball'||body.shape==='box')
    const [x,y,z]=body.shape==='ball'?[body.radius,body.radius,body.radius]:body.size.map(n=>n/2)
    const held={id:'load',round,halfWidth:x,halfHeight:y,halfDepth:z,mass:body.mass}
    function clearance(indices:number[]){
      let nearest=Infinity
      for(const k of indices){
        mesh.applyBoneTransform(k,v.fromBufferAttribute(p,k)).sub(centre)
        v.applyQuaternion(inverse)
        nearest=Math.min(nearest,round?v.length()-x:Math.max(Math.abs(v.x)-x,Math.abs(v.y)-y,Math.abs(v.z)-z))
      }
      return nearest
    }
    try{
      w.advance(18)
      if(loaded){w.run({type:'grab',id:'load'});w.advance(80)}
      w.run(move(1));w.advance(228);w.run(move(0));w.advance(195)
      const a=w.actor
      assert(a.water?.swimming&&!a.water.submerged)
      let face=Infinity,grip=0,stroke=0,extended=0,folded=1,dip=1,lift=0,front=0,under=0
      for(let i=0;i<554;i++){
        if(i===22)w.request(move(0,-1))
        if(i===165)w.request(move(1,-1))
        if(i===298)w.request(move(0,-1))
        if(i===313)w.request({type:'look',yaw:0,pitch:.25})
        if(round&&i>=321&&i<390)w.request({type:'charge',value:(i-320)/90})
        if(loaded&&i===390)w.request(round?{type:'throw',charge:.73}:{type:'drop'})
        if(i===442)w.request(move(0,1))
        if(i===510)w.request(move(0))
        w.step()
        const sample=actorSample(w.state)
        assert.equal(!!a.held,loaded&&i<390)
        if(a.held){
          centre.fromArray(delta(w.position('load'),a.p)).applyAxisAngle(axis,-sample.bodyYaw)
          inverse.fromArray(w.physics.q('load')).invert()
        }
        player.update({...sample,time:w.state.tick*DT,dt:DT,yaw:sample.bodyYaw,water:a.water,ride:null,
          held:a.held?held:null,carry:a.held?centre.toArray():null})
        player.root.updateMatrixWorld(true)
        for(const [j,bone] of joints.entries()){
          if(i)peaks[j]=Math.max(peaks[j],bone.position.distanceTo(prev[j]))
          prev[j].copy(bone.position)
        }
        if(a.held&&!(i%3)){
          face=Math.min(face,clearance(crown))
          grip=Math.max(grip,Math.abs(clearance(right)))
          if(!round||i<20||i>369)grip=Math.max(grip,Math.abs(clearance(left)))
        }
        const slope=r.head.position.y-r.hip.position.y
        if(i>66&&i<105)dip=Math.min(dip,slope)
        if(i>188&&i<295){
          under=Math.max(under,player.diving)
          const leg=r.footL.position.distanceTo(r.thighL.position)
          extended=Math.max(extended,leg)
          folded=Math.min(folded,leg)
          stroke=Math.max(stroke,-r.handL.position.x)
          front=Math.max(front,r.hip.position.z-r.head.position.z)
        }
        if(i>454&&i<486)lift=Math.max(lift,slope)
      }
      const report=JSON.stringify({face,grip,stroke,extended,folded,dip,lift,front,peaks})
      assert(under>.99&&player.diving<.01,report)
      assert(face>.012&&grip<.022,report)
      assert(dip<-.036&&lift>.38&&front>.53,report)
      assert(extended>.77&&(loaded||folded<.596),report)
      assert(round?stroke>.48:loaded?stroke<.362:stroke>.39,report)
      assert(peaks[0]<.052&&Math.max(...peaks.slice(1))<.084,report)
    }finally{player.dispose();w.dispose()}
  })
}
