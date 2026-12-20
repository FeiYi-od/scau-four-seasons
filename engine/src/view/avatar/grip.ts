// SPDX-License-Identifier: MIT
import {Bone,Quaternion,Vector3,type BufferGeometry,type Matrix4,type SkinnedMesh} from 'three'
import {parts,type Part,type Side} from './model'
import type {BarShape} from './bars'
import type {Fingertip} from './palms'

const clamp=(n:number)=>Math.max(0,Math.min(n,1))
const smooth=(n:number)=>{const t=clamp(n);return t*t*(3-2*t)}
const zAxis=new Vector3(0,0,1)

/** Private phalanges in the existing skin. Keep the public driver sockets
 * unchanged for props, imported models and the wardrobe. Each extra joint
 * follows its source exactly until its own palm takes load. */
export function fitHands(mesh:SkinnedMesh<BufferGeometry>,base:Bone[],inverse:Matrix4[]){
  const bones=[...base],bind=[...inverse]
  const {position:p,sleeve,skinIndex:j,skinWeight:w}=mesh.geometry.attributes
  const rot=new Quaternion(),local=new Vector3()
  function row(s:-1|1,side:Side){
    const id=(name:Part)=>parts.indexOf(name)
    const palm=id(`hand${side}`),finger=id(`fingers${side}`),tip=id(`tips${side}`)
    const hand=base[palm]
    const copy=(i:number,name:string)=>{
      const b=new Bone()
      b.name=name+side
      mesh.add(b)
      bind.push(inverse[i])
      return bones.push(b)-1
    }
    const pull=[copy(finger,'pull'),copy(tip,'hook')]
    const thumb=[copy(palm,'thumb'),copy(finger,'thumbBase'),copy(tip,'thumbPad')]
    // Both little fingers can curl independently of the pointing pads.
    const middle=[copy(finger,'middle'),copy(tip,'middleTip')]
    const little=[copy(finger,'little'),copy(tip,'littleTip')]
    const padIndex=copy(tip,'indexPad')
    const centre=new Vector3(s*-.028063,-.173652,-.026082),end=centre.clone()
    let nearest=.01**2
    for(let i=0;i<p.count;i++){
      if(p.getX(i)*s<.22||p.getY(i)>.87||sleeve.getX(i)<.95)continue
      const x=p.getX(i)*s-.293,z=p.getZ(i)-.028,d=.905-p.getY(i)
      // Trace the middle/ring web in the sealed scan. Separate the two
      // pads completely below the web, feather across the metacarpals.
      const ray=p.getZ(i)+.069*(p.getY(i)-.752)
      const pair=smooth(.5+(.03317-ray)/Math.max(.0001,(.11-d)*.32))*smooth((d-.077)/.052)
      const pad=smooth((d-.066)/.036)
      const oppose=smooth((-x-.005-.01*pad)/(.014-.009*pad))*smooth((-z-.016)/.016)*
        smooth((d-.039)/.021)*smooth((.12-d)/.012)
      for(let k=0;k<2;k++){
        const weight=w.getComponent(i,k)
        if(!weight)continue
        const source=j.getComponent(i,k)
        if(source!==palm&&source!==finger&&source!==tip)continue
        const a=source===palm?0:source===finger?1:2
        const value=oppose||pair
        if(a&&!oppose&&ray>=.0563)j.setComponent(i,k,little[a-1])
        if(!value||(!a&&!oppose))continue
        const next=oppose?thumb[a]:ray>.0055?middle[a-1]:pull[a-1]
        if(value===1&&next===pull[1]&&d>.143){
          const f=smooth((d-.143)/.018)
          j.setComponent(i,k,next)
          j.setComponent(i,k+2,padIndex)
          w.setComponent(i,k,weight*(1-f))
          w.setComponent(i,k+2,weight*f)
          // The sealed scan isn't symmetric. Bind the end to an actual
          // vertex on this pad, not the reflected point on the other hand.
          if(f===1&&weight>.999){
            local.fromBufferAttribute(p,i).applyMatrix4(inverse[palm])
            const d=local.distanceToSquared(centre)
            if(d<nearest){nearest=d;end.copy(local)}
          }
        }else if(value===1)j.setComponent(i,k,next)
        else{
          j.setComponent(i,k+2,next)
          w.setComponent(i,k,weight*(1-value))
          w.setComponent(i,k+2,weight*value)
        }
      }
    }
    const sources=[base[finger],base[tip],hand,base[finger],base[tip]]
    const joints=[...pull,...thumb].map(i=>bones[i])
    const pad=bones[padIndex]
    const pads=middle.concat(little).map(i=>bones[i])
    const reference=[joints[0],joints[1],base[finger],base[tip]]
    function fold(u:number,first:Bone,last:Bone,a:number,b:number){
      first.quaternion.slerp(rot.setFromAxisAngle(zAxis,-a).premultiply(hand.quaternion),u)
      last.position.set(0,-.033,0).applyQuaternion(first.quaternion).add(first.position)
      last.quaternion.slerp(rot.setFromAxisAngle(zAxis,-a-b).premultiply(hand.quaternion),u)
    }
    // A relaxed hand has a cascade from the index to the little finger.
    // Offset each pair about its own knuckle, so the pads do not translate
    // together like a scoop. Fade out before any authored grip or gesture.
    const spreadAxis=new Vector3(1,0,0),twist=new Quaternion()
    function flex(first:Bone,last:Bone,bend:number,open:number){
      rot.setFromAxisAngle(spreadAxis,open).multiply(twist.setFromAxisAngle(zAxis,-s*bend))
      first.quaternion.multiply(rot)
      last.position.set(0,-.033,0).applyQuaternion(first.quaternion).add(first.position)
      last.quaternion.multiply(rot).multiply(twist.setFromAxisAngle(zAxis,-s*bend*.71))
    }
    function finish(pointing:number,relax=0){
      pad.position.copy(joints[1].position)
      pad.quaternion.copy(joints[1].quaternion)
      for(let i=0;i<pads.length;i++){
        pads[i].position.copy(reference[i].position)
        pads[i].quaternion.copy(reference[i].quaternion)
      }
      if(relax){
        flex(joints[0],joints[1],-.036*relax,.029*relax)
        flex(pads[0],pads[1],.053*relax,.005*relax)
        flex(base[finger],base[tip],.109*relax,-.012*relax)
        flex(pads[2],pads[3],.164*relax,-.042*relax)
        pad.position.copy(joints[1].position)
        pad.quaternion.copy(joints[1].quaternion)
      }
      if(!pointing||s<0)return
      fold(pointing,pads[0],pads[1],.27,1.37)
      fold(pointing,base[finger],base[tip],.48,1.34)
      fold(pointing,pads[2],pads[3],.54,.89)
    }
    // Index centre line sampled at the knuckle, both natural creases and
    // the fully weighted outer pad. The rest scan already has a slight arc.
    const chain=[new Vector3(s*.009,-.088,-.037),new Vector3(s*-.002,-.124,-.037),
      new Vector3(s*-.016,-.154,-.031),end]
    const links=chain.slice(1).map((p,i)=>p.clone().sub(chain[i]))
    const lengths=links.map(v=>v.length())
    const bindAt=chain.map((v,i)=>v.clone().add(new Vector3(0,i===0?.081:.114,0)))
    links.forEach(v=>v.normalize())
    const nodes=[joints[0],joints[1],pad]
    const target=new Vector3(),bent=new Vector3(),axis=new Vector3(),to=new Vector3()
    const point=new Vector3()
    const frame=new Quaternion()
    function index(button:Fingertip,from:Vector3,q:Quaternion,contact:number){
      // Solve just the index, around its own socket. Leaving the middle
      // finger on the grip avoids dragging two fingertips over the button.
      const turn=frame.copy(q).invert()
      target.subVectors(button.p,from).applyQuaternion(turn)
      axis.subVectors(target,chain[0])
      const d=Math.max(.0001,axis.length())
      axis.multiplyScalar(1/d)
      // A top plate calls for a lifted knuckle. On a vertical squeeze
      // pad the same arch would push the index up through the casing.
      bent.copy(button.normal).applyQuaternion(turn)
      bent.set(s*.27,-.92,.064+.676*Math.min(0,bent.z)).projectOnPlane(axis).normalize()
      // Couple the distal crease to the middle one. Solve total chord
      // length on the monotone branch, then aim it at the actual button.
      const [a,b,c]=lengths
      let lo=0,hi=1.952,u=0,x=0,y=0
      for(let i=0;i<11;i++){
        u=(hi+lo)*.5
        x=a+b*Math.cos(u)+c*Math.cos(1.72*u)
        y=b*Math.sin(u)+c*Math.sin(1.72*u)
        if(x*x+y*y>d*d)lo=u
        else hi=u
      }
      const theta=Math.atan2(y,x)
      point.copy(chain[0])
      for(let i=0;i<3;i++){
        const angle=theta-u*(i===2?1.72:i)
        to.copy(axis).multiplyScalar(Math.cos(angle)).addScaledVector(bent,Math.sin(angle))
        rot.setFromUnitVectors(links[i],to).premultiply(q)
        nodes[i].position.lerp(local.copy(point).applyQuaternion(q).add(from)
          .sub(target.copy(bindAt[i]).applyQuaternion(rot)),contact)
        nodes[i].quaternion.slerp(rot,contact)
        point.addScaledVector(to,lengths[i])
      }
    }
    let brake=0
    return (contact:number,held:boolean,dt:number,from:Vector3,q:Quaternion,bar?:BarShape,unhook?:Vector3,
      pointing=0,button?:Fingertip,thin=0,relax=0)=>{
      brake+=((held?1:0)-brake)*(1-Math.exp(-dt*(held?24:18)))
      for(let i=0;i<joints.length;i++){
        joints[i].position.copy(sources[i].position)
        joints[i].quaternion.copy(sources[i].quaternion)
      }
      if(!contact)return finish(pointing,relax)
      const radius=clamp(((bar?.radius??.019)-.019)/.003)
      // Opposition turns the thumb around its own base behind the grip.
      // The palm joints otherwise drag it through the shaft with the pads.
      const pivot=.047
      rot.setFromAxisAngle(zAxis,-s*(.79+.163*radius-.14*thin))
      for(let i=2;i<5;i++){
        const d=i===2?0:i===3?.081:.114
        local.set(0,pivot-d,0).applyQuaternion(rot)
        local.y-=pivot-.002
        joints[i].position.lerp(local.applyQuaternion(q).add(from),contact)
        if(unhook)joints[i].position.addScaledVector(unhook,i===2?.4:i===3?.88:1)
      }
      rot.premultiply(q)
      for(let i=2;i<5;i++)joints[i].quaternion.slerp(rot,contact)
      // The two outer fingers keep their wrap. The inner pair reach over
      // the brake blade and close on it, leaving room between both rows.
      const blade=bar?.lever
      const high=clamp(((blade?.height??-.022)+.03)/.042)
      const reach=blade?blade.reach-blade.travel:.056
      const u=contact*smooth(brake)
      const a=.134-.208*high,b=.353+.068*high+Math.max(-.18,Math.min(.18,(.055-reach)*13))
      rot.setFromAxisAngle(zAxis,-s*a).premultiply(q)
      const rise=local.set(s*(.0007+.002*high),-.081,0).applyQuaternion(q).add(from)
      joints[0].position.lerp(rise,u)
      joints[0].quaternion.slerp(rot,u)
      local.set(0,-.033,0).applyQuaternion(rot).add(joints[0].position)
      joints[1].position.lerp(local,u)
      rot.setFromAxisAngle(zAxis,-s*(a+b)).premultiply(q)
      joints[1].quaternion.slerp(rot,u)
      finish(0)
      if(button)index(button,from,q,contact)
    }
  }
  return {bones,bind,grip:[row(-1,'L'),row(1,'R')] as const}
}
