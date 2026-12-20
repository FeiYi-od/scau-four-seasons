// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,Ray,SkinnedMesh,Vector3} from 'three'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {DT} from '../src/kernel/protocol'
import {beginReach} from '../src/systems/reach'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer

test('handoff / mirrored reaches over two different rims clear the lip and share the weight at the fingertips',()=>{
  // Reconstruct the measured separation and 20° body-to-view offset.
  // Check the padded rim envelope, not just the centre of each wrist.
  for(const [distance,y,rim,halfWidth,halfDepth] of [[.697,.598,.616,.162,.163],[.606,.85,.788,.121,.151]]){
    for(const crouch of [0,1])for(const sign of [-1,1]){
      const a=createAvatar(data),{rig}=a
      try{
        const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
        const {position:p,sleeve}=mesh.geometry.attributes
        const hands:number[][]=[[],[]]
        for(let i=0;i<p.count;i++)if(p.getY(i)<.885&&sleeve.getX(i)>.9)hands[p.getX(i)<0?0:1].push(i)
        const yaw=sign*.35,s=Math.sin(yaw),c=Math.cos(yaw)
        const centre=new Vector3(-s*distance,y,-c*distance),point=new Vector3()
        const reach=beginReach({p:[0,0,0],v:[0,0,0],grounded:true,stance:{low:!!crouch,phase:crouch}},
          {body:{mode:'dynamic',shape:'ball',radius:.122,mass:.61}},centre.toArray(),[0,0,0],yaw*.38)!
        assert(reach&&!reach.roll)
        const handsAt=[rig.handL,rig.handR],elbows=[rig.sleeveL,rig.sleeveR]
        for(let k=-35;k<92;k++){
          const f:AvatarFrame={dt:DT,time:(k+35)*DT,action:'free',grounded:true,vertical:0,speed:0,strafe:0,
            pitch:-.48,looking:yaw,crouch,charge:0,release:0,steer:0,ride:null,held:null,carry:null}
          if(k>=0){
            const u=Math.max(0,Math.min(1,(k-reach.contact)/24))
            centre.y=y+u*u*(3-2*u)*(rim+.174-y)
            f.action='carry';f.held={id:'parcel',halfWidth:.122,mass:.61,round:true};f.carry=centre.toArray()
            if(k<reach.contact+38)f.pickup=Math.min(1,(k+1)/reach.contact)
          }
          const prev=handsAt.map(b=>b.position.clone())
          a.update(f);a.root.updateMatrixWorld(true)
          if(k<0)continue
          for(let j=0;j<2;j++){
            const wrist=handsAt[j]
            let gap=Infinity,lip=Infinity
            for(const index of hands[j]){
              mesh.applyBoneTransform(index,point.fromBufferAttribute(p,index))
              gap=Math.min(gap,point.distanceTo(centre)-.122)
              const dx=point.x-centre.x,dz=point.z-centre.z
              lip=Math.min(lip,Math.max(Math.abs(dx*c-dz*s)-halfWidth,Math.abs(dx*s+dz*c)-halfDepth,point.y-rim))
            }
            const where=JSON.stringify({y,sign,crouch,k,j,gap,lip})
            assert(lip>0&&gap>-.012&&prev[j].distanceTo(wrist.position)<.083,where)
            if(k<reach.contact)continue
            assert(Math.abs(gap)<.006,where)
            const forearm=wrist.position.clone().sub(elbows[j].position)
            assert(point.set(0,-1,0).applyQuaternion(wrist.quaternion).angleTo(forearm)<.70,where)
          }
        }
      }finally{a.dispose()}
    }
  }
})

test('phone / each digit bends clear of its neighbour through the full reach',()=>{
  const actor=createAvatar(data)
  try{
    const mesh=actor.root.getObjectByName('player-skin') as SkinnedMesh
    const {position:p,sleeve}=mesh.geometry.attributes,ix=mesh.geometry.index!
    const ids=new Map<string,number>(),slots=new Map<number,Vector3>()
    const skin=[...Array(p.count)].map((_,i)=>{
      if(p.getX(i)<.222||p.getY(i)>.875||sleeve.getX(i)<.92)return
      const key=new Vector3().fromBufferAttribute(p,i).toArray().join(',')
      if(!ids.has(key)){ids.set(key,i);slots.set(i,new Vector3())}
      return slots.get(ids.get(key)!)
    })
    const faces:{a:Vector3;b:Vector3;c:Vector3;bounds:Box3}[]=[]
    const edges:[Vector3,Vector3][]=[]
    for(let i=0;i<ix.count;i+=3){
      const a=skin[ix.getX(i)],b=skin[ix.getX(i+1)],c=skin[ix.getX(i+2)]
      if(!a||!b||!c)continue
      faces.push({a,b,c,bounds:new Box3()})
      for(let k=0;k<3;k++){
        const j=ix.getX(i+k),m=ix.getX(i+(k+1)%3)
        if(j<m)edges.push([skin[j]!,skin[m]!])
      }
    }
    assert.ok(faces.length>350)
    const f:AvatarFrame={dt:DT,time:0,action:'free',grounded:true,speed:0,strafe:0,vertical:0,
      pitch:0,charge:0,release:0,steer:0,carry:null,held:null,ride:null,handset:1}
    for(let k=0;k<60;k++)actor.update({...f,time:k*DT})
    const ray=new Ray(),bounds=new Box3(),v=new Vector3()
    for(let i=0;i<=24;i++){
      actor.update({...f,dt:0,time:60*DT,handsetTap:{x:.5,y:.5,phase:i/48}})
      actor.root.updateMatrixWorld(true)
      for(const [j,at] of slots)mesh.applyBoneTransform(j,at.fromBufferAttribute(p,j))
      for(const {a,b,c,bounds} of faces)bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c)
      // In particular, the long closing edge on the middle finger used
      // to cut across its own distal joint at full flexion.
      for(const [u,w] of edges){
        bounds.min.copy(u).min(w);bounds.max.copy(u).max(w)
        ray.origin.copy(u)
        const span=ray.direction.subVectors(w,u).length()
        ray.direction.normalize()
        for(const {a,b,c,bounds:box} of faces){
          if(!bounds.intersectsBox(box)||u===a||u===b||u===c||w===a||w===b||w===c)continue
          if(!ray.intersectTriangle(a,b,c,false,v))continue
          const d=v.distanceTo(u)
          assert.ok(d<.000035||d>span-.000035,'finger self-intersection at '+i)
        }
      }
    }
    const gap=[1,1,1,1],phone=actor.rig.phone,inv=phone.quaternion.clone().invert()
    for(const [j,at] of slots){
      if(p.getY(j)>.783)continue
      const r=p.getZ(j)+.069*(p.getY(j)-.752)
      const pad=r<.0055?0:r<.03317?1:r<.0563?2:3
      gap[pad]=Math.min(gap[pad],v.copy(at).sub(phone.position).applyQuaternion(inv).z-.0051)
    }
    assert.ok(gap[0]>=0&&gap[0]<.001&&gap[1]>.009&&gap[2]>gap[1]+.01&&gap[3]>gap[2]+.01)
  }finally{actor.dispose()}
})

test('each palm has four separate distal fingers and no open or reversed seam after welding UVs',()=>{
  const a=createAvatar(data)
  try{
    const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
    const {position,sleeve}=mesh.geometry.attributes
    const ids=new Map<string,number>()
    const weld=Array.from({length:position.count},(_,i)=>{
      const key=new Vector3().fromBufferAttribute(position,i).toArray().join()
      if(!ids.has(key))ids.set(key,i)
      return ids.get(key)!
    })
    const ix=mesh.geometry.index!
    const halfEdges=new Set<number>(),width=position.count
    const face=[0,0,0]
    for(let i=0;i<ix.count;i+=3){
      for(let k=0;k<3;k++)face[k]=weld[ix.getX(i+k)]
      for(let k=0;k<3;k++){
        const u=face[k],v=face[(k+1)%3]
        assert.notEqual(u,v)
        const key=u*width+v
        assert(!halfEdges.has(key),'duplicate directed edge')
        halfEdges.add(key)
      }
    }
    for(const key of halfEdges)assert(halfEdges.has((key%width)*width+Math.floor(key/width)),'open edge')
    // Section across the four distal pads below the thumb. The old mesh
    // passed the contact test with the pads joined in a single mitten.
    for(const side of [-1,1]){
      const links=new Map<number,Set<number>>()
      const below=(i:number)=>position.getY(i)<.784&&position.getX(i)*side>.224&&sleeve.getX(i)>.95
      for(let i=0;i<ix.count;i+=3){
        for(let k=0;k<3;k++)face[k]=weld[ix.getX(i+k)]
        if(!face.every(below))continue
        for(const j of face){
          if(!links.has(j))links.set(j,new Set())
          for(const k of face)links.get(j)!.add(k)
        }
      }
      let digits=0
      for(const root of links.keys()){
        const open=new Set([root])
        for(const j of open){
          for(const k of links.get(j)!)open.add(k)
          links.delete(j)
        }
        assert(open.size>20,'substantial finger pad')
        digits++
      }
      assert.equal(digits,4)
    }
  }finally{a.dispose()}
})

test('UV splits stay lit continuously on the hand while finger gaps retain opposing normals',()=>{
  const a=createAvatar(data)
  try{
    const {position,sleeve,normal}=(a.root.getObjectByName('player-skin') as SkinnedMesh).geometry.attributes
    for(const side of [-1,1]){
      const open=new Map<string,Vector3>()
      let smooth=0,opposing=0
      for(let i=0;i<position.count;i++){
        const p=new Vector3().fromBufferAttribute(position,i)
        if(p.y>.91||p.x*side<.223||sleeve.getX(i)<.95)continue
        const n=new Vector3().fromBufferAttribute(normal,i)
        assert(Math.abs(n.length()-1)<.016)
        const key=p.toArray().join(),previous=open.get(key)
        if(!previous)open.set(key,n)
        else if(n.equals(previous))smooth++
        else if(n.dot(previous)<0)opposing++
      }
      assert(smooth>260&&opposing>=1)
    }
  }finally{a.dispose()}
})

test('a round prop rests on both palms, thumbs and each distal pad at low and raised grips',()=>{
  const a=createAvatar(data)
  try{
    const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
    const {position,sleeve}=mesh.geometry.attributes
    // Group in bind space first. A closest-point test on the entire hand
    // will pass when only the thumb touches and the other fingers hover.
    const samples:[number,number][]=[]
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
      if(sleeve.getX(i)<.95||y>.887)continue
      const pad=y>.815?5:y>.783&&Math.abs(x)<.276&&z<-.006?0:z<.006?1:z<.034?2:z<.056?3:4
      samples.push([i,pad+(x<0?0:6)])
    }
    let step=0
    const point=new Vector3()
    for(const radius of [.045,.055,.06,.065,.075,.09,.11,.122,.135,.16,.2,.24]){
      for(const raised of [false,true]){
        const centre=raised?new Vector3(.11,1.83,-.34):new Vector3(.235,1.05,-.38)
        for(let tick=0;tick<60;tick++)a.update({dt:DT,time:step++*DT,action:'carry',
          grounded:true,vertical:0,speed:raised?0:1.46,strafe:0,pitch:raised?.24:-.12,ride:null,
          charge:raised?1:0,release:0,steer:0,carry:centre.toArray(),
          held:{id:'round',round:true,mass:.61,halfWidth:radius}})
        a.root.updateMatrixWorld(true)
        const gaps=new Float32Array(12).fill(Infinity)
        for(const [i,k] of samples){
          mesh.applyBoneTransform(i,point.fromBufferAttribute(position,i))
          gaps[k]=Math.min(gaps[k],point.distanceTo(centre)-radius)
        }
        for(const [i,gap] of gaps.entries()){
          assert(Math.abs(gap)<.005,'radius '+radius+' pad '+i+' gap '+gap)
        }
      }
    }
  }finally{a.dispose()}
})

test('a held ball leaves room at both elbows through a low sweep and a glance over either shoulder',()=>{
  const a=createAvatar(data),{rig}=a
  try{
    const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
    const {position,sleeve}=mesh.geometry.attributes
    const hands:number[][]=[[],[]]
    for(let i=0;i<position.count;i++)if(position.getY(i)<.885&&sleeve.getX(i)>.95)
      hands[Number(position.getX(i)>0)].push(i)
    const point=new Vector3(),up=new Vector3(0,1,0)
    let tick=0
    for(const looking of [0,.349,-.349])for(const pitch of [.18,-.05,-.33,-.57,-.75,-.98]){
      const centre=new Vector3(.235,1.07+Math.sin(pitch)*.5,-.46).applyAxisAngle(up,looking)
      for(let i=0;i<90;i++)a.update({dt:DT,time:tick++*DT,action:'carry',speed:0,strafe:0,grounded:true,
        vertical:0,charge:0,release:0,steer:0,pitch,looking,carry:centre.toArray(),ride:null,
        held:{id:'ball',round:true,halfWidth:.122,mass:.61}})
      a.root.updateMatrixWorld(true)
      if(pitch<-.95)assert(rig.hip.position.z>.04,'the pelvis should sit back under a low grip')
      if(pitch>0)assert(Math.abs(rig.hip.position.z)<.005,'return to a balanced upright stance')
      for(const side of ['L','R'] as const){
        const shoulder=rig[`arm${side}`],elbow=rig[`elbow${side}`],wrist=rig[`hand${side}`]
        const upper=elbow.position.clone().sub(shoulder.position),lower=wrist.position.clone().sub(elbow.position)
        const bend=upper.angleTo(lower),angle=point.set(0,-1,0).applyQuaternion(wrist.quaternion).angleTo(lower)
        let gap=Infinity
        for(const index of hands[Number(side==='R')]){
          mesh.applyBoneTransform(index,point.fromBufferAttribute(position,index))
          gap=Math.min(gap,point.distanceTo(centre)-.122)
        }
        const where=JSON.stringify({side,looking,pitch,bend,angle,gap})
        assert(bend>.35&&bend<1.42&&angle<.8,where)
        assert(Math.abs(shoulder.scale.y-1)<.001&&Math.abs(gap)<.005,where)
      }
    }
  }finally{a.dispose()}
})
