// SPDX-License-Identifier: MIT
import {BackSide,DoubleSide,Matrix4,Raycaster,SkinnedMesh,Vector3,type BufferGeometry} from 'three'

/** A single short horizontal ray, evaluated only on confirmed contacts.
 * Three's general mesh raycast skins all three vertices of every triangle
 * and builds full Intersection records. The combat view needs just the
 * nearest distance. Transform each bone once, each vertex once, and test
 * only triangles whose projected bounds contain the ray. */
export class ContactSurface{
  private basis=new Matrix4()
  private transform=new Matrix4()
  private columns=new Float64Array(0)
  private vertices=new Float32Array(0)
  private shaped?:{geometry:BufferGeometry;weights:number[];positions:Float32Array}
  private fallback=new Raycaster()

  // Wardrobe, build and height are morph targets on the resident's skin.
  // They normally stay unchanged throughout an exchange, unlike the bones.
  private restPositions(mesh:SkinnedMesh){
    const g=mesh.geometry,shapes=g.morphAttributes.position,weights=mesh.morphTargetInfluences
    if(!shapes?.length||!weights||!weights.some(w=>w!==0))return
    const cached=this.shaped
    if(cached?.geometry===g&&cached.weights.length===weights.length&&weights.every((w,i)=>w===cached.weights[i]))
      return cached.positions
    const base=g.getAttribute('position'),out=new Float32Array(base.count*3)
    for(let i=0,j=0;i<base.count;i++,j+=3){
      out[j]=base.getX(i);out[j+1]=base.getY(i);out[j+2]=base.getZ(i)
    }
    for(let k=0;k<shapes.length;k++){
      const w=weights[k],delta=shapes[k]
      if(!w)continue
      const relative=g.morphTargetsRelative
      for(let i=0,j=0;i<base.count;i++,j+=3){
        out[j]+=w*(delta.getX(i)-(relative?0:base.getX(i)))
        out[j+1]+=w*(delta.getY(i)-(relative?0:base.getY(i)))
        out[j+2]+=w*(delta.getZ(i)-(relative?0:base.getZ(i)))
      }
    }
    this.shaped={geometry:g,weights:weights.slice(),positions:out}
    return out
  }

  distance(mesh:SkinnedMesh,origin:Vector3,direction:Vector3,far:number){
    const g=mesh.geometry,material=mesh.material
    const pos=g.getAttribute('position'),index=g.getAttribute('skinIndex'),weights=g.getAttribute('skinWeight')
    if(!pos||!index||!weights)return
    if(Array.isArray(material)||Math.abs(direction.y)>1e-7){
      this.fallback.set(origin,direction)
      this.fallback.far=far
      return this.fallback.intersectObject(mesh,false)[0]?.distance
    }
    const {bones,boneInverses}=mesh.skeleton
    if(this.columns.length<bones.length*16)this.columns=new Float64Array(bones.length*16)
    if(this.vertices.length<pos.count*3)this.vertices=new Float32Array(pos.count*3)
    const x=direction.x,z=direction.z,c=this.columns,v=this.vertices
    // Ray coordinates: X and Y span the image plane, Z increases towards
    // the receiver. Translation stays precise even on far campus tiles.
    const view=this.basis.set(
      -z,0,x,z*origin.x-x*origin.z,
      0,1,0,-origin.y,
      x,0,z,-x*origin.x-z*origin.z,
      0,0,0,1
    ).multiply(mesh.matrixWorld).multiply(mesh.bindMatrixInverse)
    for(let i=0;i<bones.length;i++){
      this.transform.multiplyMatrices(view,bones[i].matrixWorld)
        .multiply(boneInverses[i]).multiply(mesh.bindMatrix).toArray(c,i*16)
    }
    const rest=this.restPositions(mesh)
    for(let i=0,j=0;i<pos.count;i++,j+=3){
      const u=rest?rest[j]:pos.getX(i),h=rest?rest[j+1]:pos.getY(i),f=rest?rest[j+2]:pos.getZ(i)
      let a=0,b=0,d=0
      for(let k=0;k<4;k++){
        const w=weights.getComponent(i,k)
        if(!w)continue
        const o=index.getComponent(i,k)*16
        a+=w*(u*c[o]+h*c[o+4]+f*c[o+8]+c[o+12])
        b+=w*(u*c[o+1]+h*c[o+5]+f*c[o+9]+c[o+13])
        d+=w*(u*c[o+2]+h*c[o+6]+f*c[o+10]+c[o+14])
      }
      v[j]=a;v[j+1]=b;v[j+2]=d
    }
    const array=g.index?.array,range=g.drawRange
    const end=Math.min(array?.length??pos.count,range.start+range.count)
    const back=material.side===BackSide,dual=material.side===DoubleSide
    const mirrored=mesh.matrixWorld.determinant()<0
    let best=Infinity
    for(let i=range.start;i+2<end;i+=3){
      const ia=(array?array[i]:i)*3,ib=(array?array[i+1]:i+1)*3,ic=(array?array[i+2]:i+2)*3
      const ax=v[ia],bx=v[ib],cx=v[ic]
      if(ax>0&&bx>0&&cx>0||ax<0&&bx<0&&cx<0)continue
      const ay=v[ia+1],by=v[ib+1],cy=v[ic+1]
      if(ay>0&&by>0&&cy>0||ay<0&&by<0&&cy<0)continue
      const wa=bx*cy-by*cx,wb=cx*ay-cy*ax,wc=ax*by-ay*bx
      if((wa<0||wb<0||wc<0)&&(wa>0||wb>0||wc>0))continue
      const det=wa+wb+wc
      if(Math.abs(det)<1e-13||!dual&&(det<0)!==(back!==mirrored))continue
      const distance=(wa*v[ia+2]+wb*v[ib+2]+wc*v[ic+2])/det
      if(distance>=0&&distance<=far&&distance<best)best=distance
    }
    return Number.isFinite(best)?best:undefined
  }
}
