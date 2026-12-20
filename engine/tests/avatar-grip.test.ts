// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {Group,Mesh,Quaternion,SkinnedMesh,Vector3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {campusMotor} from '../src/adapters/campusFleet'
import {createAvatar} from '../src/view/avatar'
import {barShape} from '../src/view/avatar/bars'
import {mountRig} from '../src/view/vehicle/rig'
import type {Point} from '../src/view/avatar/geometry'

const raw=(file:Buffer)=>Uint8Array.from(gunzipSync(file)).buffer
const player=raw(readFileSync('public/models/player.bin.gz'))
const vehicles:{asset:string;foot:Point;grip:Point}[]=JSON.parse(readFileSync('content/vehicles/parking.json','utf8')).vehicles

test('bars / a missing, grouped or empty fork needs no surface fit',()=>{
  for(const fork of [undefined,new Group(),new Mesh()])assert.equal(barShape(fork,[.2,1,-.2]),undefined)
})

for(const {asset,foot,grip} of vehicles)test('bars / '+asset+' grips, brakes and releases on the actual steered fork',async()=>{
  const packed=readFileSync('public/models/'+asset+'.glb.gz')
  const {scene}=await new GLTFLoader().parseAsync(raw(packed),'')
  campusMotor(scene,createHash('sha256').update(packed).digest('hex'),'test',0,true)
  const fork=scene.getObjectByName('Steering') as Mesh
  if(fork.geometry.hasAttribute('_ws_cable'))mountRig(scene,'test',grip)
  const delayed=new Mesh()
  delayed.position.copy(fork.position)
  assert.equal(barShape(delayed,grip),undefined)
  delayed.geometry=fork.geometry
  const bar=barShape(fork,grip)
  assert(bar?.lever&&bar.radius>.018&&bar.radius<.023&&bar.sweep>.15&&bar.sweep<.76)
  assert(bar.lever.travel>.006)
  assert.equal(barShape(fork,grip),bar)
  assert.equal(barShape(delayed,grip)?.sweep,bar.sweep)
  assert.equal(barShape(delayed,[.089,1.81,-.52]),undefined)
  const {seat,steeringAxis}=JSON.parse(readFileSync('content/vehicles/'+asset+'.json','utf8'))
  const a=createAvatar(player)
  try{
    const skin=a.root.getObjectByName('player-skin') as SkinnedMesh
    const {position:p,sleeve}=skin.geometry.attributes
    const hand:[number,number,number][]=[]
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),ray=z+.069*(y-.752)
      if(y>.88||sleeve.getX(i)<.95)continue
      const pad=y>.825?5:y>.79&&Math.abs(x)<.276&&z<-.004?0:ray<.0055?1:ray<.03317?2:ray<.0563?3:4
      hand.push([i,x<0?-1:1,pad])
    }
    const v=new Vector3()
    let tick=0
    for(const steer of [-.58,0,.58]){
      const q=new Quaternion().setFromAxisAngle(new Vector3(...steeringAxis).normalize(),steer)
      const point=(sign:number)=>new Vector3(grip[0]*sign,grip[1],grip[2]).sub(fork.position).applyQuaternion(q).add(fork.position)
      const step=(brake:boolean,n:number,dt=1/90)=>{
        for(let j=0;j<n;j++){
          if(dt)tick++
          a.update({action:'ride',time:tick/90,dt,speed:3.9,strafe:0,grounded:true,vertical:0,pitch:-1.25,
            charge:0,release:0,steer,carry:null,held:null,ride:{seat,bar,brake,
              leftGrip:point(-1).toArray(),rightGrip:point(1).toArray(),leftRest:[-foot[0],foot[1],foot[2]],rightRest:foot}})
        }
        a.root.updateMatrixWorld(true)
      }
      a.firstPerson(steer===0)
      for(const brake of [false,true,false]){
        step(brake,40)
        for(const s of [-1,1] as const){
          const k=s<0?'L':'R',wrist=a.rig[`hand${k}`]
          const line=wrist.position.clone().sub(a.rig[`elbow${k}`].position)
          assert(line.angleTo(new Vector3(0,-1,0).applyQuaternion(wrist.quaternion))<.62,'folded wrist')
          const centre=new Vector3(0,bar.y,bar.z).applyQuaternion(q).add(point(s))
          const tangent=new Vector3(s,bar.rise,bar.sweep).normalize().applyQuaternion(q)
          const front=new Vector3(s*bar.sweep,0,-1).normalize().applyQuaternion(q)
          const up=tangent.clone().cross(front).multiplyScalar(s)
          const shaft=new Float32Array(6).fill(Infinity),lever=new Float32Array(6).fill(Infinity)
          for(const [i,side,pad] of hand){
            if(side!==s)continue
            skin.applyBoneTransform(i,v.fromBufferAttribute(p,i)).sub(centre)
            const y=v.dot(up),d=v.dot(front)
            shaft[pad]=Math.min(shaft[pad],Math.hypot(y,d)-bar.radius)
            lever[pad]=Math.min(lever[pad],Math.hypot(y-bar.lever.height,d-bar.lever.reach+(brake?bar.lever.travel:0)))
          }
          for(const [pad,gap] of shaft.entries()){
            if(brake&&(pad===1||pad===2)){
              assert(lever[pad]<.009&&gap>.002,'pulling finger missed the blade')
            }else assert(Math.abs(gap)<.005,'unloaded thumb, palm or wrapping finger '+pad+' gap '+gap)
          }
          const hook=a.root.getObjectByName('hook'+k)!
          const before=hook.position.clone()
          step(!brake,1,0)
          assert(before.distanceTo(hook.position)<1e-6,'paused render moved a finger')
        }
      }
    }
  }finally{a.dispose()}
})
