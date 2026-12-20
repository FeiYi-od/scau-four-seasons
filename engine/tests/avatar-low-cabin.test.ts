// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {DoubleSide,Mesh,Raycaster,Vector3 as V,type SkinnedMesh} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {createAvatar} from '../src/view/avatar'
import {entryFrame} from '../src/view/avatar/boarding'
import {cabinRim} from '../src/view/avatar/rim'
import {rimHandoff} from '../src/systems/cabin'
import type {Point} from '../src/view/avatar/geometry'

const bytes=(file:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+file+'.gz'))).buffer
const player=bytes('player.bin')
const up=new V(0,1,0)
const ease=(x:number)=>{const u=Math.min(1,Math.max(0,x));return u*u*(3-2*u)}
type Cabin={seat:Point;entry:Point[];grip:Point;foot:Point;eye:Point;steps:Point[]
  steeringAxis:Point;steeringPivot:Point;door:{hinge:Point;tip:Point;yaw:number}}

for(const name of ['wagon','sedan','hatch','fastback','so7','cove']){
  test('side entry / '+name+' passes under the real roof from either side and clears sill, seat, hub and tunnel',async()=>{
    const {seat,foot,entry,grip,eye,steps,steeringAxis,steeringPivot,door:gate}:Cabin=
      JSON.parse(readFileSync('content/vehicles/'+name+'.json','utf8'))
    const {scene}=await new GLTFLoader().parseAsync(bytes(name+'.glb'),'')
    scene.updateMatrixWorld(true)
    const shell=scene.getObjectByName('body') as Mesh
    const overhead=[shell,...scene.children.filter(o=>['glassRoof','glassFront'].includes(o.name))]
    assert(!Array.isArray(shell.material))
    shell.material.side=DoubleSide
    const ray=new Raycaster(),axis=new V(...steeringAxis).normalize(),hub=new V(...steeringPivot)
    for(const via of entry.slice(0,2)){
      const side=Math.sign(via[0]),a=createAvatar(player)
      const doorAngle=gate.yaw*(side<0?1:.65)
      for(const part of ['door','glassDoor']){
        const leaf=scene.getObjectByName(part+(side<0?'L':'R'))!
        leaf.rotation.y=side*doorAngle
      }
      try{
        const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
        const {position:p,sleeve}=mesh.geometry.attributes
        const legs:number[]=[],hands:number[]=[]
        for(let i=0;i<p.count;i++){
          if(p.getY(i)<.814&&sleeve.getX(i)<.85)legs.push(i)
          if(p.getY(i)<1.03&&sleeve.getX(i)>.95)hands.push(i)
        }
        const v=new V(),r=new V()
        const sample=(i:number)=>mesh.applyBoneTransform(i,v.fromBufferAttribute(p,i))
          .applyQuaternion(a.root.quaternion).add(a.root.position)
        let under=0,seatGap=1,tunnelGap=1,minHead=1,hubGap=1,sillGap=1,legGap=1,doorGap=1
        for(let j=0;j<=107;j++){
          const stage=j/107,contact=ease(stage),f=stage*.65+.19
          const turn=ease((f+.14)/.42)*(1-ease((f-.54)/.38))
          const yaw=side*(1.31*(1-ease(1.65*f))+Math.PI*.5*turn)
          const deck:Point=[seat[0],0,seat[2]]
          a.root.position.set(...via).lerp(new V(...deck),contact)
          a.root.rotation.y=yaw
          const inverse=a.root.quaternion.clone().invert()
          const point=(v:V):Point=>v.sub(a.root.position).applyQuaternion(inverse).toArray()
          const local=(p:Point)=>point(new V(...p))
          const door=entryFrame(scene,inverse,seat,steps,side,point,gate)
          assert(door.opening?.pull)
          const rim=cabinRim(scene,inverse,axis,local(steeringPivot),grip[0]-seat[0],0)
          const handle=(s:number)=>point(new V(s*rim.radius,0,0).applyAxisAngle(axis,rimHandoff(0,s).turn).add(hub))
          a.update({action:'ride',dt:1/90,time:j/90,speed:0,strafe:0,charge:0,release:0,still:0,
            side,yaw,grounded:true,vertical:0,steer:0,pitch:0,carry:null,held:null,contact,
            transfer:{via:local(via),dock:local(deck),stage,gear:0},
            ride:{seat:[0,seat[1],0],leftGrip:handle(-1),rightGrip:handle(1),
              leftRest:local([2*seat[0]-foot[0],foot[1],foot[2]]),rightRest:local(foot),
              cabin:{rim,door,lowSeat:true,steps:steps.map(([x,y,z])=>local([side*x,y,z]))}}})
          a.root.updateMatrixWorld(true)
          const crown=a.rig.head.localToWorld(v.set(0,.21,-.044))
          ray.set(r.set(crown.x,eye[1]-.08,crown.z),up)
          const roof=ray.intersectObjects(overhead).find(hit=>Math.abs(hit.face!.normal.y)>.22)
          if(roof){under++;minHead=Math.min(minHead,roof.point.y-crown.y)}
          assert(a.rig.kneeL.position.distanceTo(a.rig.kneeR.position)>.119,'knee clearance '+j)
          for(const k of ['L','R'] as const){
            const hand=a.rig[`hand${k}`]
            const forearm=v.subVectors(hand.position,a.rig[`elbow${k}`].position)
            assert(forearm.angleTo(r.set(0,-1,0).applyQuaternion(hand.quaternion))<.975,'folded wrist '+k+' '+j)
          }
          // Test vertices against the actual cockpit dimensions generated
          // in scripts/inspection/street_{cabin,cockpit}.py. A clear joint
          // does not imply that the shins or toes cleared an obstacle.
          if(j%2)continue
          for(const i of legs){
            const {x,y,z}=sample(i),X=Math.abs(x)
            const lip=steps[0][1],edge=steps[0][0]+.035
            sillGap=Math.min(sillGap,Math.max(Math.abs(X-edge)-.092,y-lip))
            seatGap=Math.min(seatGap,Math.max(Math.abs(X+seat[0])-.25,Math.abs(z-seat[2])-.236,y-seat[1],lip-y))
            const lid=seat[1]+(z<-.366?.123:.064)
            tunnelGap=Math.min(tunnelGap,Math.max(X-.12,Math.abs(z+.354)-.369,lip-y,y-lid))
            if(y<steeringPivot[1]-.26)continue
            r.copy(v).sub(hub)
            const h=r.dot(axis),d=Math.sqrt(Math.max(0,r.lengthSq()-h*h))
            legGap=Math.min(legGap,Math.hypot(d-rim.radius,h)-rim.tube)
            hubGap=Math.min(hubGap,Math.max(d-.114,Math.abs(h)-.034))
          }
          for(const i of hands){
            const {x,y,z}=sample(i)
            r.copy(v).sub(hub)
            const h=r.dot(axis),d=Math.sqrt(Math.max(0,r.lengthSq()-h*h))
            hubGap=Math.min(hubGap,Math.max(d-.114,Math.abs(h)-.034))
            const X=side*x-gate.hinge[0],Z=z-gate.hinge[2]
            const depth=X*Math.cos(doorAngle)-Z*Math.sin(doorAngle)
            const length=X*Math.sin(doorAngle)+Z*Math.cos(doorAngle)
            doorGap=Math.min(doorGap,Math.max(Math.abs(depth+.016)-.091,-length,
              length-gate.tip[2]+gate.hinge[2],steps[0][1]-y,y-.954))
          }
        }
        const gaps={side,minHead,sillGap,seatGap,tunnelGap,hubGap,legGap,doorGap}
        assert(under>10&&minHead>.005,JSON.stringify(gaps))
        assert(Math.min(sillGap,seatGap,tunnelGap,hubGap,legGap)>-.002,JSON.stringify(gaps))
        assert(doorGap>-.006,JSON.stringify(gaps))
      }finally{a.dispose()}
    }
  })
}
