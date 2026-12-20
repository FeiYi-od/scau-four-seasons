// SPDX-License-Identifier: MIT
import * as T from 'three'

export type XYZ = [number, number, number]
export type Paint = T.Color | number
export interface GroundsBox { id:string; center:number[]; size:number[] }

export function random(seed:number){
  let v=seed>>>0
  return ()=>{
    v^=v<<13
    v^=v>>>17
    v^=v<<5
    return (v>>>0)/4294967296
  }
}

const palette=new Map<number,T.Color>()
export function color(c:Paint):T.Color {
  if(typeof c!=='number')return c
  if(!palette.has(c))palette.set(c,new T.Color(c))
  return palette.get(c)!
}

/** Static geometry is batched by material, never one Mesh per plank / leaf. */
export class Shape {
  private positions:number[]=[]
  private colors:number[]=[]
  private tris:number[]=[]
  private texcoords:number[]=[]

  get count(){return this.positions.length/3}

  point(x:number,y:number,z:number,paint:Paint,gain=1){
    const c=color(paint)
    this.positions.push(x,y,z)
    this.colors.push(c.r*gain,c.g*gain,c.b*gain)
  }

  quad(a:number,b:number,c:number,d:number){
    this.tris.push(a,b,c,a,c,d)
  }

  face(a:XYZ,b:XYZ,c:XYZ,tint:Paint){
    const n=this.count
    for(const p of [a,b,c])this.point(...p,tint)
    this.tris.push(n,n+1,n+2)
  }

  /** A folded spray of leaves. Two planes share the midrib, with raised tips. */
  frond(origin:XYZ, width:number,height:number,angle:number,lean:number,tint:T.Color,frame:number){
    const n=this.count
    const [x,y,z]=origin
    const dx=Math.cos(angle), dz=Math.sin(angle)
    const lift=Math.cos(lean), reach=Math.sin(lean)
    const ox=(frame&1)*.5, oy=(frame>>1)*.5
    for(const k of [-1,1]){
      for(const u of [-1,0,1]){
        const w=u*width*.5, h=k*height*.5, r=h*reach-Math.abs(w)*.19
        this.point(x+w*dx-r*dz, y+h*lift-.09*Math.abs(w), z+w*dz+r*dx, tint, k===1?1:.79)
        this.texcoords.push(ox+.25+.246*u,oy+.25+.246*k)
      }
    }
    this.quad(n,n+1,n+4,n+3)
    this.quad(n+1,n+2,n+5,n+4)
  }

  block(x:number,y:number,z:number,w:number,h:number,d:number,paint:Paint){
    const n=this.count
    for(const a of [-1,1])for(const [b,c] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      this.point(x+b*w*.5,y+a*h*.5,z+c*d*.5,paint,a===1?1:.81)
    }
    this.quad(n,n+1,n+2,n+3)
    this.quad(n+4,n+7,n+6,n+5)
    for(let i=n;i<n+4;i++){
      const k=i===n+3?n:i+1
      this.quad(i,i+4,k+4,k)
    }
  }

  /** Open-ended cylinders are useful for branching meshes. */
  rod(from:XYZ,to:XYZ,r0:number,r1:number,paint:Paint,sides=6){
    const n=this.count
    const axis=new T.Vector3().fromArray(to).sub(new T.Vector3().fromArray(from)).normalize()
    const b=new T.Vector3(Math.abs(axis.x)>.8?0:1,Math.abs(axis.x)>.8?1:0,0).cross(axis).normalize()
    const a=new T.Vector3().crossVectors(axis,b)
    for(let i=0;i<sides;i++){
      const u=i*Math.PI*2/sides
      const c=Math.cos(u),s=Math.sin(u)
      const dx=c*b.x+s*a.x, dy=c*b.y+s*a.y, dz=c*b.z+s*a.z
      const tint=.88+.12*Math.sin(i*7.356)
      this.point(from[0]+r0*dx,from[1]+r0*dy,from[2]+r0*dz,paint,tint*.9)
      this.point(to[0]+r1*dx,to[1]+r1*dy,to[2]+r1*dz,paint,tint)
    }
    for(let i=0;i<sides;i++){
      const l=n+2*i,r=n+2*((i+1)%sides)
      this.quad(l,r,r+1,l+1)
    }
  }

  geometry(flat=false){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    if(this.texcoords.length>0)g.setAttribute('uv',new T.Float32BufferAttribute(this.texcoords,2))
    g.setIndex(this.tris)
    if(!flat)g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}
