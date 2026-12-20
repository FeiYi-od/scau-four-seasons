// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Entity,Vec} from '../../../src/content/schema'
import {prop} from '../../../src/view/props'
import type {Assembly} from './fixture'

export function dispose(g:T.Group){
  g.removeFromParent()
  g.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}})
}
function part(g:T.Group,geometry:T.BufferGeometry,p:Vec,color:string){
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color}))
  mesh.castShadow=mesh.receiveShadow=true
  mesh.position.fromArray(p);g.add(mesh)
  return mesh
}

/** The cut only affects the exhibition model. The two inspection rays and
 * every measured route use the complete authored solid. */
export function section(a:Assembly){
  const g=new T.Group(),cut=1
  for(const item of a.pack.entities){
    if(item.body?.shape!=='box'||item.body.mode!=='fixed')continue
    const e=structuredClone(item),b=e.body!
    if(b.shape!=='box')continue
    const left=e.p[0]-.5*b.size[0]
    if(left>=cut)continue
    b.size[0]=Math.min(b.size[0],cut-left)
    e.p[0]=left+.5*b.size[0]
    const m=prop(e)
    m.position.fromArray(e.p);m.rotation.set(...b.rotation!)
    m.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true})
    g.add(m)
    if(e.id.startsWith('lane.')){
      // Centreline dashes and the exposed survey edge follow this slab.
      const l=b.size[2]
      for(let i=-Math.floor(l/4);i<=Math.floor(l/4);i++)
        part(m,new T.BoxGeometry(.074,.004,.78),[-e.p[0]-.47,b.size[1]/2+.003,i*2],'#f0edcf')
      part(m,new T.BoxGeometry(.06,.004,l),[-e.p[0]-2.23,b.size[1]/2+.003,0],'#e6d799')
    }
  }
  return g
}

/** A scale proxy for the synthetic test vehicle, anchored exclusively to
 * its authored hubs, foot rests, steering pivot, grips and saddle. */
export function vehicle(spec:NonNullable<Entity['ride']>){
  const g=new T.Group(),dark='#1f3438',metal='#8a9391',paint='#f0ad37'
  const tube=(a:Vec,b:Vec,r:number,color:string)=>{
    const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A)
    const m=part(g,new T.CylinderGeometry(r,r,d.length(),12),A.lerp(B,.5).toArray(),color)
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize())
  }
  const {seat,frontHub,rearHub,grip,foot,steeringPivot,wheelRadius:r}=spec
  if(!frontHub||!rearHub||!steeringPivot)throw Error('Missing trial vehicle anchors')
  const wheels=[frontHub,rearHub].map(hub=>{
    const wheel=new T.Group()
    wheel.position.fromArray(hub);g.add(wheel)
    part(wheel,new T.TorusGeometry(r-.035,.035,10,36),[0,0,0],dark).rotation.y=Math.PI/2
    part(wheel,new T.CylinderGeometry(r*.34,r*.34,.082,20),[0,0,0],dark).rotation.z=Math.PI/2
    for(let i=0;i<3;i++)part(wheel,new T.BoxGeometry(.036,.025,(r-.033)*2),[0,0,0],metal).rotation.x=i*Math.PI/3
    return wheel
  })
  const rest:Vec=[0,foot[1]-.045,foot[2]],neck:Vec=[0,grip[1],grip[2]]
  tube(frontHub,steeringPivot,.037,metal)
  tube(steeringPivot,neck,.041,dark)
  tube([ -grip[0],grip[1],grip[2]],grip,.023,dark)
  tube(rearHub,rest,.059,dark);tube(rest,steeringPivot,.065,paint)
  tube(rest,seat,.071,paint)
  part(g,new T.BoxGeometry(.28,.07,.46),rest,dark)
  part(g,new T.BoxGeometry(.3,.19,.39),[0,seat[1]-.175,seat[2]],paint)
  part(g,new T.BoxGeometry(.29,.08,.45),[0,seat[1]-.04,seat[2]],dark)
  return {g,wheels}
}
