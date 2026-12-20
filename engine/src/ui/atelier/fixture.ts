// SPDX-License-Identifier: MIT
import {BoxGeometry,BufferGeometry,Float32BufferAttribute,Group,LineBasicMaterial,LineSegments,
  Mesh,MeshStandardMaterial,SphereGeometry,TorusGeometry,Vector3,type Object3D} from 'three'
import type {BodyRig} from '../../view/avatar/identity'
import type {Part} from '../../view/avatar/model'
import type {AvatarFrame} from '../../view/avatar'
import type {Motion} from './rehearsal'

// Contact fixtures, in the same coordinates as the controller. These do
// not participate in the character skin, its export or any campus scene.
export function fixtures(parent:Object3D,rig:BodyRig){
  const set=new Group(),seat=new Group(),bike=new Group(),car=new Group()
  const rubber=new MeshStandardMaterial({color:0x27383b,roughness:.78})
  const edge=new MeshStandardMaterial({color:0xb1b6aa,roughness:.5,metalness:.34})
  const court=new MeshStandardMaterial({color:0xd17137,roughness:.8})
  const cube=new BoxGeometry(1,1,1)
  const block=(p:Group,x:number,y:number,z:number,w:number,h:number,d:number,mat=rubber)=>{
    const o=new Mesh(cube,mat)
    o.scale.set(w,h,d);o.position.set(x,y,z);p.add(o)
    return o
  }
  const ring=new TorusGeometry(.169,.014,8,48)
  const wheel=new Mesh(ring,rubber)
  wheel.position.set(0,.794,-.483);wheel.rotation.x=.33
  car.add(wheel)
  block(car,0,.351,0,.458,.108,.412)
  block(car,0,.498,.195,.431,.363,.061).rotation.x=.13
  block(car,0,.228,-.515,.5,.031,.347,edge)
  block(seat,0,.419,0,.73,.072,.421)
  for(const s of [-1,1]){
    block(seat,.29*s,.193,0,.044,.386,.37,rubber)
    block(bike,.245*s,1.023,-.513,.125,.036,.036)
  }
  block(bike,0,1.023,-.513,.43,.022,.022,edge)
  block(bike,0,.618,-.547,.036,.818,.036,edge).rotation.x=.084
  block(bike,0,.739,.02,.204,.074,.329)
  block(bike,0,.46,.04,.059,.49,.059,edge)
  block(bike,0,.193,-.245,.312,.043,.658)
  const sphere=new SphereGeometry(.122,28,18),ball=new Mesh(sphere,court)
  for(const a of [0,Math.PI/2]){
    const seam=new Mesh(ring,rubber)
    seam.rotation.y=a;seam.scale.set(.673,.673,.16);ball.add(seam)
  }
  const links:[Part,Part][]=[['hip','thorax'],['thorax','neck'],['neck','head']]
  for(const k of ['L','R'] as const)links.push(['thorax',`arm${k}`],[`arm${k}`,`sleeve${k}`],
    [`sleeve${k}`,`hand${k}`],[`hand${k}`,`tips${k}`],['hip',`thigh${k}`],
    [`thigh${k}`,`shin${k}`],[`shin${k}`,`foot${k}`])
  const wire=new BufferGeometry(),vertices=new Float32BufferAttribute(new Float32Array(links.length*6),3)
  wire.setAttribute('position',vertices)
  const ink=new LineBasicMaterial({color:0xffdc76,depthTest:false,depthWrite:false,transparent:true})
  const bones=new LineSegments(wire,ink)
  bones.renderOrder=18;bones.frustumCulled=false
  set.add(seat,bike,car,ball,bones)
  parent.add(set)
  const pt=new Vector3()
  return {
    root:set,
    pose(key:Motion,f:AvatarFrame,lines:boolean){
      seat.visible=key==='bench'
      bike.visible=key==='bike'
      car.visible=key==='driver'
      ball.visible=!!f.carry
      if(f.carry)ball.position.set(...f.carry)
      if(f.transfer){
        const [x,y,z]=f.transfer.dock
        seat.position.set(x,y,z);bike.position.set(x,y,z)
        car.rotation.y=-(f.yaw??0)
        car.position.set(x,y,z)
      }
      bones.visible=lines
      if(lines){
        let i=0
        for(const pair of links)for(const part of pair){
          const bone=rig[part]
          if(bone.matrixAutoUpdate)bone.updateMatrix()
          pt.setFromMatrixPosition(bone.matrix)
          vertices.setXYZ(i++,pt.x,pt.y,pt.z)
        }
        vertices.needsUpdate=true
      }
    },
    dispose(){
      set.removeFromParent()
      for(const resource of [cube,ring,sphere,wire,ink,rubber,edge,court])resource.dispose()
    }
  }
}
