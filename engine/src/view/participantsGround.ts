// SPDX-License-Identifier: MIT
import {Mesh,Raycaster,Vector3,type Object3D,type Scene} from 'three'
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {clamp} from '../kernel/math'

/** Imported campus lawns retain their original sloping triangles near
 * buildings. Only the shoe IK uses this visual plane. Slabs, steps,
 * decks, the actor's body and all shot origins stay on physical contact. */
export function participantGround(w:World,scene:Scene){
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.69)
  let landscape:Object3D|undefined
  const tiles:Mesh[]=[]
  const recent:{x:number;y:number;z:number;dx:number;dz:number;at:number}[]=[]
  return (p:Vec)=>{
    const base=w.physics.support(p,.25,.31)
    if(!base?.id.startsWith('surface.ground.'))return base?.y
    const [x,,z]=p,tick=w.state.tick
    let patch=recent.find(a=>tick>=a.at&&tick-a.at<90&&(x-a.x)**2+(z-a.z)**2<.48**2)
    if(!patch){
      landscape??=scene.getObjectByName('五山 · 地形与分区')
      if(!landscape?.visible)return base.y
      tiles.length=0
      for(const o of landscape.children)if(o.visible&&o instanceof Mesh&&o.name.startsWith('campus.0.'))tiles.push(o)
      ray.ray.origin.set(x,base.y+.46,z)
      const hit=ray.intersectObjects<Mesh>(tiles,false)[0]
      tiles.length=0
      const face=hit?.face,ink=hit?.object.geometry.attributes.ink
      const soil=face&&ink&&Math.round(ink.getW(face.a)*255)
      const n=face?.normal
      // Tiled meshes have uniform scale and no rotation. Do not project
      // a wall or a building's sloping pavement over adjacent soil.
      patch=n&&Math.abs(n.y)>=.84&&(soil===4||soil===7)
        ?{x,y:hit.point.y,z,dx:-n.x/n.y,dz:-n.z/n.y,at:tick}
        :{x,y:NaN,z,dx:0,dz:0,at:tick}
      if(recent.length>=10)recent.shift()
      recent.push(patch)
    }
    if(!Number.isFinite(patch.y))return base.y
    const y=patch.y+patch.dx*(x-patch.x)+patch.dz*(z-patch.z)
    return base.y+clamp(y-base.y,-.085,.382)
  }
}
