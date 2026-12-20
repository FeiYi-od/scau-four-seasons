// SPDX-License-Identifier: MIT
import {BufferGeometry,Float32BufferAttribute,Mesh,Sphere,Vector3} from 'three'
import type {Vehicle} from '../../kernel/protocol'

/** A single transparent pass for the four tyre contacts, sharing the
 * existing foot shadow texture. Use the moving axle, not the fixed kingpin. */
export function cartShadows(shade:Mesh){
  const geometry=new BufferGeometry(),position=new Float32BufferAttribute(new Float32Array(48),3)
  const faces:number[]=[],uv:number[]=[]
  for(let i=0;i<16;i+=4){
    faces.push(i,i+1,i+2,i+2,i+1,i+3)
    uv.push(0,0,1,0,0,1,1,1)
  }
  geometry.setIndex(faces)
  geometry.setAttribute('position',position)
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geometry.boundingSphere=new Sphere(new Vector3(),.55)
  shade.geometry.dispose();shade.geometry=geometry
  shade.rotation.set(0,0,0)
  shade.name='Caster.contacts'
  if(!Array.isArray(shade.material))shade.material.opacity=.83
  return (index:number,at:Vector3,angle:number,trail:number,v:Vehicle)=>{
    const flying=!!((v.axles?.air??0)&(index<2?1:2))||!!v.axles?.falling?.[index]
    const sin=Math.sin(angle),cos=Math.cos(angle)
    for(let j=0;j<4;j++){
      const x=flying?0:j%2?.054:-.054,z=trail+(j<2?.076:-.076)
      position.setXYZ(4*index+j,at.x+x*cos+z*sin,at.y+.002,at.z+z*cos-x*sin)
    }
    if(index===3)position.needsUpdate=true
  }
}
