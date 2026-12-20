// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {SkinnedMesh,Vector3} from 'three'
import {createAvatar} from '../src/view/avatar'
import {stride} from '../src/systems/stride'
import {DT} from '../src/kernel/protocol'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const dt=DT*3

function actor(){
  const a=createAvatar(data)
  let time=0,phase=.22
  function step(speed:number,strafe:number){
    time+=dt
    for(let i=0;i<3;i++)phase=stride(phase,Math.hypot(speed,strafe),[strafe*DT,0,-speed*DT],0).phase
    a.update({dt,time,action:'free',grounded:true,vertical:0,speed,strafe,charge:0,release:0,
      pitch:-.052,steer:0,ride:null,held:null,carry:null,stridePhase:phase,ground:{height:()=>0,rise:0}})
  }
  return {...a,step}
}

// Project real skinned vertices towards the body along the lateral axis.
// Use the outermost deformed triangle at *that height and depth*. Comparing
// the wrist with the thigh bone misses the little finger by several cm.
function separation(mesh:SkinnedMesh){
  const {position,sleeve}=mesh.geometry.attributes,ix=mesh.geometry.index!.array
  const all=Array.from({length:position.count},(_,i)=>i)
  const points=all.map(()=>new Vector3())
  const selected=all.filter(i=>position.getY(i)>.36&&position.getY(i)<1.29)
  const hands=selected.filter(i=>sleeve.getX(i)>.95&&position.getY(i)<1.09)
  const cloth=new Set(selected.filter(i=>sleeve.getX(i)<.18))
  const faces:number[]=[]
  for(let i=0;i<ix.length;i+=3)
    if(cloth.has(ix[i])&&cloth.has(ix[i+1])&&cloth.has(ix[i+2]))faces.push(i)
  const cell=(v:number)=>Math.floor(v*20)
  const buckets=Array.from({length:50*50},()=>[] as number[])
  return ()=>{
    mesh.updateMatrixWorld(true)
    for(const i of selected)mesh.applyBoneTransform(i,points[i].fromBufferAttribute(position,i))
    for(const b of buckets)b.length=0
    for(const i of hands){
      const {y,z}=points[i]
      buckets[cell(y)*50+cell(z)+25].push(i)
    }
    let gap=Infinity
    for(const i of faces){
      const a=points[ix[i]],b=points[ix[i+1]],c=points[ix[i+2]]
      const by=b.y-a.y,bz=b.z-a.z,cy=c.y-a.y,cz=c.z-a.z,det=by*cz-bz*cy
      if(Math.abs(det)<1e-9)continue
      const y0=cell(Math.min(a.y,b.y,c.y)),y1=cell(Math.max(a.y,b.y,c.y))
      const z0=cell(Math.min(a.z,b.z,c.z)),z1=cell(Math.max(a.z,b.z,c.z))
      for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++){
        for(const id of buckets[y*50+z+25]){
          const p=points[id],dy=p.y-a.y,dz=p.z-a.z
          const w=(by*dz-bz*dy)/det,u=(cz*dy-cy*dz)/det
          if(w<0||u<0||u+w>1)continue
          gap=Math.min(gap,Math.sign(position.getX(id))*(p.x-a.x-u*(b.x-a.x)-w*(c.x-a.x)))
        }
      }
    }
    return gap
  }
}

test('swing / relaxed fingers clear the actual moving trouser leg in all eight directions',()=>{
  const a=actor()
  try{
    const probe=separation(a.root.getObjectByName('player-skin') as SkinnedMesh)
    let closest=Infinity
    for(const pace of [.72,1.46,2.92,5.7])for(let i=0;i<8;i++){
      const theta=i*Math.PI/4
      for(let j=0;j<57;j++){
        a.step(pace*Math.cos(theta),pace*Math.sin(theta))
        if(j%4)continue
        const gap=probe()
        assert(gap>0,JSON.stringify({pace,i,j,gap}))
        closest=Math.min(closest,gap)
      }
    }
    assert(closest<.018,'hands should pass near the legs without splaying')
  }finally{a.dispose()}
})

test('swing / cross-steps involve the shoulders, alternate relaxed arms and keep the gaze forward',()=>{
  const a=actor()
  try{
    for(const side of [1,-1]){
      const hand:number[]=[],turn:number[]=[],gaze:number[]=[],width:number[]=[]
      for(let i=0;i<80;i++){
        a.step(0,side*1.46)
        if(i<22)continue
        const {hip,thorax,head,handL,handR}=a.rig
        hand.push(handL.position.z-hip.position.z)
        turn.push(-side*thorax.rotation.y)
        gaze.push(head.rotation.y)
        width.push(handR.position.x-handL.position.x)
      }
      assert(Math.min(...turn)>.28&&Math.max(...turn)<.59)
      assert(Math.max(...hand)-Math.min(...hand)>.23)
      assert(Math.max(...width)<.57)
      assert(Math.max(...gaze)<.16&&Math.min(...gaze)>-.16)
      assert(Math.max(...gaze)-Math.min(...gaze)>.035)
    }
  }finally{a.dispose()}
})
