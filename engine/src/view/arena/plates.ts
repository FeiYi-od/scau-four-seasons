// SPDX-License-Identifier: MIT
import * as T from 'three'

/** Recover the edges of the actual folded cladding and curtain-wall panels.
 * In this export each sheet is a pair of triangles with two vertical sides.
 * Adjacent panels can share vertices. Alternate the direction of V across a
 * shared joint, leaving its position fixed even when panels have unequal pitch.
 * One byte per component, no vertex splits, draw groups or index changes. */
export function plateEdges(mesh:T.Mesh,kind:T.BufferAttribute){
  const g=mesh.geometry,p=g.getAttribute('position'),normal=g.getAttribute('normal'),idx=g.index
  const result=new T.BufferAttribute(new Uint8Array(4*p.count),4,true)
  if(!idx||!normal)return result
  const data=result.array
  const scale=new T.Vector3().setFromMatrixScale(mesh.matrixWorld)
  const column=(a:number,b:number)=>p.getX(a)===p.getX(b)&&p.getZ(a)===p.getZ(b)
  const encode=(m:number)=>Math.max(1,Math.min(255,Math.round(m*255/8)))
  const seen=(i:number)=>data[i*4+2]!==0
  for(let t=0;t+5<idx.count;t+=3){
    const a=idx.getX(t),k=kind.getX(a)
    if((k!==1&&k!==2)||Math.abs(normal.getY(a))>.04)continue
    const b=idx.getX(t+1),c=idx.getX(t+2)
    let d=-1,common=0
    for(let j=3;j<6;j++){
      const i=idx.getX(t+j)
      if(i===a||i===b||i===c)common++
      else d=i
    }
    if(common!==2||d<0||kind.getX(b)!==k||kind.getX(c)!==k||kind.getX(d)!==k)continue
    let lo=a,hi=b,left=c,right=d
    if(column(a,c)){hi=c;left=b}
    else if(column(a,d)){hi=d;right=b}
    if(!column(lo,hi)||!column(left,right))continue
    if(p.getY(lo)>p.getY(hi))[lo,hi]=[hi,lo]
    if(p.getY(left)>p.getY(right))[left,right]=[right,left]
    const dx=(p.getX(left)-p.getX(lo))*scale.x,dz=(p.getZ(left)-p.getZ(lo))*scale.z
    const h=(p.getY(hi)-p.getY(lo))*scale.y,h2=(p.getY(right)-p.getY(left))*scale.y,w=Math.hypot(dx,dz)
    if(Math.min(h,h2,w)<.06)continue
    // U runs from the valley to the ridge, independent of which side faces
    // the camera. Glass uses distance to either edge and can run either way.
    const run=Math.abs(normal.getZ(lo))>.63?dz*normal.getZ(lo):dx*normal.getX(lo)
    const u=k===1&&seen(lo)?data[4*lo]:k===1&&seen(hi)?data[4*hi]:
      k===1&&seen(left)?255-data[4*left]:k===1&&seen(right)?255-data[4*right]:run>0?0:255
    const v=seen(lo)?data[4*lo+1]:seen(left)?data[4*left+1]:
      seen(hi)?255-data[4*hi+1]:seen(right)?255-data[4*right+1]:0
    for(const i of [lo,hi,left,right]){
      const j=i*4
      data[j]=i===lo||i===hi?u:255-u
      data[j+1]=i===lo||i===left?v:255-v
      data[j+2]=encode(w);data[j+3]=encode(i===lo||i===hi?h:h2)
    }
    t+=3
  }
  return result
}

/** Reconstruct the twenty steel parasols' axes from their actual foundation
 * rings. A single byte of radial distance per vertex softens the shadow at
 * the post, rather than painting a fixed direction of sunlight on the fins. */
export function canopyRadii(mesh:T.Mesh){
  const p=mesh.geometry.getAttribute('position'),c=mesh.geometry.getAttribute('color')
  const result=new T.BufferAttribute(new Uint8Array(p.count).fill(255),1,true)
  if(!c)return result
  const posts:{x:number;z:number;n:number}[]=[],at=new T.Vector3()
  for(let i=0;i<p.count;i++){
    at.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
    if(at.y>-.07||c.getZ(i)<.67)continue
    const {x,z}=at
    const base=posts.find(b=>Math.abs(x-b.x)<.8&&Math.abs(z-b.z)<.8)
    if(!base){posts.push({x,z,n:1});continue}
    base.n++
    base.x+=(x-base.x)/base.n
    base.z+=(z-base.z)/base.n
  }
  for(let i=0;i<p.count;i++){
    if(c.getZ(i)<.61)continue
    at.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
    let nearest=36
    for(const b of posts){
      const dx=at.x-b.x,dz=at.z-b.z
      nearest=Math.min(nearest,dx*dx+dz*dz)
    }
    result.array[i]=Math.round(Math.sqrt(nearest)*255/6)
  }
  return result
}
