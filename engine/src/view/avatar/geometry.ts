// SPDX-License-Identifier: MIT
import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three'

export type Point = [number,number,number]
export type Seam = [height:number, halfWidth:number, depth:number, forwardOffset?:number, xOffset?:number]
type Tint = number | ((index:number, angle:number, point:Vector3)=>number)
const tau = Math.PI * 2
const shape=(u:number,p:number)=>Math.sign(u)*Math.pow(Math.abs(u),p)

/** One indexed, vertex-coloured mesh in the accessory joint’s local frame. */
export class Tailor {
  private positions:number[]=[]
  private colors:number[]=[]
  private faces:number[]=[]
  private dyes=new Map<number,Color>()
  private pin(p: Vector3,hex:number){
    let color=this.dyes.get(hex)
    if(!color){color=new Color(hex);this.dyes.set(hex,color)}
    this.positions.push(p.x,p.y,p.z)
    this.colors.push(color.r,color.g,color.b)
  }
  /** Sweep rings along their axes. Splitting the end caps keeps the silhouettes clean. */
  private stitch(rows:number,cols:number,get:(i:number,t:number)=>Vector3,color:Tint){
    const offset=this.positions.length/3
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      const t=tau*j/cols, p=get(i,t)
      this.pin(p,typeof color==='number'?color:color(i,t,p))
      if(i===0)continue
      const a=offset+cols*(i-1)+j,b=offset+cols*(i-1)+(j+1)%cols
      this.faces.push(a,a+cols,b, b,a+cols,b+cols)
    }
    for(const i of [0,rows-1]){
      const start=this.positions.length/3
      for(let j=0;j<cols;j++){
        const t=tau*j/cols,p=get(i,t)
        this.pin(p,typeof color==='number'?color:color(i,t,p))
      }
      for(let j=1;j<cols-1;j++){
        if(i===0)this.faces.push(start,start+j,start+j+1)
        else this.faces.push(start,start+j+1,start+j)
      }
    }
  }
  loft(rows:Seam[],color:Tint,n=12,roundness=1,warp?:(p:Vector3,i:number,a:number)=>void){
    this.stitch(rows.length,n,(i,t)=>{
      const [y,w,d,z=0,x=0]=rows[i]
      const p=new Vector3(x+w*shape(Math.sin(t),roundness),y,z-d*shape(Math.cos(t),roundness))
      warp?.(p,i,t)
      return p
    },color)
  }
  oval([x,y,z]:Point,[w,h,d]:Point,tint:number,n=8,m=6){
    const rows:Seam[]=[]
    for(let i=0;i<m;i++){
      const t=1.54*(2*i/(m-1)-1)
      rows.push([y+h*Math.sin(t),w*Math.cos(t),d*Math.cos(t),z,x])
    }
    this.loft(rows,tint,n)
  }
  // Bevelled fabric patches, pockets and hard fittings.
  block([x,y,z]:Point,[w,h,d]:Point,tint:number,r=.002){
    const a=Math.min(r,w*.4,h*.4,d*.4)
    this.loft([
      [y-h/2,w/2-a,d/2-a,z,x],[y-h/2+a,w/2,d/2,z,x],
      [y+h/2-a,w/2,d/2,z,x],[y+h/2,w/2-a,d/2-a,z,x],
    ],tint,12,.36)
  }
  /** Parallel transport prevents stripes and cords twisting on tight bends. */
  cord(points:Point[],r:number|number[],color:Tint,n=6){
    const path=points.map(p=>new Vector3(...p))
    const forward=path[1].clone().sub(path[0]).normalize()
    let ref=Math.abs(forward.x)<.9?new Vector3(1,0,0):new Vector3(0,1,0)
    const axes=path.map((_,i)=>{
      const axis=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(0,i-1)]).normalize()
      const v=axis.clone().cross(ref).normalize()
      ref=v.clone().cross(axis).normalize()
      return [ref,v]
    })
    this.stitch(path.length,n,(i,t)=>{
      const radius=typeof r==='number'?r:r[i]
      return path[i].clone().addScaledVector(axes[i][0],Math.sin(t)*radius).addScaledVector(axes[i][1],Math.cos(t)*radius)
    },color)
  }
  build(){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new Float32BufferAttribute(this.colors,3))
    g.setIndex(this.faces)
    g.computeVertexNormals()
    return g
  }
}
