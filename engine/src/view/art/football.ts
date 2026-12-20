// SPDX-License-Identifier: MIT
import {BufferGeometry,Color,Float32BufferAttribute,Mesh,MeshStandardMaterial,Vector3} from 'three'

/** Cut the twelve corners off an icosahedron. Each of the twenty original
 * triangles leaves a hexagon. Project each panel separately onto a sphere
 * to keep the recessed stitches off the UV seam, including at the poles. */
export function football(radius:number,ink='#142237'){
  const points:Vector3[]=[],phi=(1+Math.sqrt(5))/2
  for(const a of [-1,1])for(const b of [-phi,phi])points.push(
    new Vector3(0,a,b),new Vector3(a,b,0),new Vector3(b,0,a))
  const verts:number[]=[],colors:number[]=[],normals:number[]=[]
  const cut=(a:Vector3,b:Vector3)=>a.clone().lerp(b,1/3).normalize()
  const white=new Color('#fbf7e9'),blue=new Color(ink),teal=new Color('#21b3a2'),seam=new Color('#506272')
  const fan=(polygon:Vector3[])=>{
    const pentagon=polygon.length===5
    const center=polygon.reduce((a,b)=>a.add(b),new Vector3()).normalize()
    const x=polygon[0].clone().projectOnPlane(center).normalize(),y=center.clone().cross(x)
    const angle=(v:Vector3)=>Math.atan2(v.dot(y),v.dot(x))
    polygon.sort((a,b)=>angle(a)-angle(b))
    const rings=[0,.024,.16,.37,.65,1]
    for(let k=0;k<polygon.length;k++){
      const u=polygon[k],v=polygon[(k+1)%polygon.length]
      const put=(i:number,j:number)=>{
        const d=rings[i],a=u.clone().lerp(v,j/4).lerp(center,d).normalize()
        const base=pentagon?blue:white
        const c=i===0?seam:i===1?base.clone().multiplyScalar(.83):
          pentagon&&i===2&&j===2?teal:base
        colors.push(c.r,c.g,c.b)
        normals.push(a.x,a.y,a.z)
        a.multiplyScalar(radius*(i===0?.99:i===1?.996:1))
        verts.push(a.x,a.y,a.z)
      }
      for(let i=0;i<rings.length-1;i++)for(let j=0;j<4;j++){
        put(i,j);put(i,j+1);put(i+1,j)
        if(i+2<rings.length){put(i+1,j);put(i,j+1);put(i+1,j+1)}
      }
    }
  }
  const neighbours=(a:Vector3,b:Vector3)=>Math.abs(a.distanceToSquared(b)-4)<1e-6
  for(let i=0;i<points.length;i++){
    const a=points[i]
    fan(points.filter(b=>neighbours(a,b)).map(b=>cut(a,b)))
    for(let j=i+1;j<points.length;j++){
      const b=points[j]
      if(!neighbours(a,b))continue
      for(let k=j+1;k<points.length;k++){
        const c=points[k]
        if(neighbours(b,c)&&neighbours(a,c))fan([cut(a,b),cut(a,c),cut(b,a),cut(b,c),cut(c,a),cut(c,b)])
      }
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(verts,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  geometry.setAttribute('normal',new Float32BufferAttribute(normals,3))
  const mesh=new Mesh(geometry,new MeshStandardMaterial({vertexColors:true,roughness:.61}))
  mesh.name='football:panels'
  return mesh
}
