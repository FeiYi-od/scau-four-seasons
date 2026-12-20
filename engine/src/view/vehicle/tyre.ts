// SPDX-License-Identifier: MIT
import * as T from 'three'
import {components} from './finish'

/** Measured profiles in millimetres and degrees about the wheel's local +X.
 * Keep each design as one section and one tread instead of downloading all
 * repeated faces. The original rim, brake drum, axle and motor stay intact. */
export type Tyre={
  casing:[axial:number,radius:number][]
  count:number
  stagger:number
  tread:[axial:number,radius:number,angle:number,width:number][]
  cast?:{pairs:number;curve:[radius:number,spread:number,thickness:number][]}
}
const rad=Math.PI/180

export function tyreSurface(spec:Tyre){
  const vertices:number[]=[],indices:number[]=[],colours:number[]=[],finish:number[]=[]
  const dark=new T.Color(0x191e24),pad=new T.Color(0x282e33),steel=new T.Color(0x38424d)
  function point(x:number,r:number,a:number,c:T.Color){
    const i=vertices.length/3
    vertices.push(x*.001,Math.sin(a)*r*.001,-Math.cos(a)*r*.001)
    colours.push(c.r,c.g,c.b,1)
    if(c===steel)finish.push(74,148,0)
    else finish.push(c===dark?186:164,0,4)
    return i
  }
  const face=(a:number,b:number,c:number,d:number)=>indices.push(a,b,c,a,c,d)
  // Moulded shoulder beads are part of the casing, including the inner lip.
  const profile=spec.casing
  const n=profile.length*2-1
  for(let i=0;i<spec.count;i++){
    const angle=i*2*Math.PI/spec.count
    for(let j=1-profile.length;j<profile.length;j++){
      const [x,r]=profile[Math.abs(j)]
      point(Math.sign(j)*x,r,angle,dark)
    }
    const a=i*n,b=(i+1)%spec.count*n
    for(let j=0;j<n-1;j++)face(a+j,b+j,b+j+1,a+j+1)
  }
  // One independent herringbone block per shoulder. Leave the base open
  // beneath the casing. Share no vertices between neighbouring blocks.
  for(let i=0;i<spec.count;i++)for(const side of [-1,1]){
    const at=360*i/spec.count+side*spec.stagger*.5
    const start=vertices.length/3
    for(const [x,r,angle,width] of spec.tread){
      const a=(at+angle)*rad,b=a+width*rad
      const r0=r-2.1
      point(side*x,r,a,pad);point(side*x,r,b,pad)
      point(side*x,r0,b,dark);point(side*x,r0,a,dark)
    }
    for(let j=0;j<spec.tread.length-1;j++){
      const a=start+j*4
      for(const k of [0,1,3]){
        const next=(k+1)%4
        face(a+k,a+next,a+4+next,a+4+k)
      }
    }
    const end=vertices.length/3
    face(start+3,start+2,start+1,start);face(end-4,end-3,end-2,end-1)
  }
  if(spec.cast){
    const {pairs,curve}=spec.cast
    const steps=9
    for(let i=0;i<pairs;i++)for(const side of [-1,1]){
      const start=vertices.length/3
      for(const [r,spread,rho] of curve){
        const angle=i*Math.PI*2/pairs+side*spread*rad
        for(let k=0;k<steps;k++){
          const a=2*Math.PI*k/steps
          point(Math.cos(a)*rho,r,angle+Math.sin(a)*rho/r,steel)
        }
      }
      for(let j=0;j<curve.length-1;j++)for(let k=0;k<steps;k++){
        const a=start+steps*j+k,b=start+steps*j+(k+1)%steps
        face(a,b,b+steps,a+steps)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Uint16BufferAttribute(Uint16Array.from(colours,v=>Math.round(v*65535)),4,true))
  g.setAttribute('finish',new T.Uint8BufferAttribute(finish,3,true))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}

function rebuild(source:T.BufferGeometry,index:T.BufferAttribute,shell:T.BufferGeometry,cast:boolean){
  const near=new T.BufferGeometry()
  const p=source.getAttribute('position'),labels=source.getAttribute('finish')
  const keep:number[]=[],remove=new Uint8Array(p.count)
  for(let i=0;i<p.count;i++)if(labels.array[i*3+2]===4)remove[i]=1
  if(cast){
    // Spokes are the disconnected radial links from the drum to the rim.
    const root=components(p.count,index)
    const mask=new Uint8Array(p.count)
    for(let i=0;i<p.count;i++){
      const r=Math.hypot(p.getY(i),p.getZ(i))
      mask[root(i)]|=(r<.06?1:r>.105?2:0)|(Math.abs(p.getX(i))>.015?4:0)
    }
    for(let i=0;i<p.count;i++)if(mask[root(i)]===3)remove[i]=1
  }
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    if(!remove[a]&&!remove[b]&&!remove[c])keep.push(a,b,c)
  }
  // Use one combined index so repeated tread blocks cost zero extra draws.
  for(const [key,b] of Object.entries(shell.attributes)){
    const a=source.getAttribute(key)
    const sum=new (a.array.constructor as typeof Float32Array)(a.array.length+b.array.length)
    sum.set(a.array);sum.set(b.array,a.array.length)
    near.setAttribute(key,new T.BufferAttribute(sum,a.itemSize,a.normalized))
  }
  const faces=new Uint16Array(keep.length+shell.index!.count)
  faces.set(keep)
  for(let j=keep.length;j<faces.length;j++)faces[j]=p.count+shell.index!.getX(j-keep.length)
  near.setIndex(new T.BufferAttribute(faces,1))
  return near
}

/** Capture the full index before detailDriver swaps its distance levels.
 * Only the mesh geometry pointer changes. Its parent, spin, steering,
 * material, LOD geometry and simulation transform all remain authoritative. */
export function nearTyres(mesh:T.Object3D,spec:Tyre,range:number){
  const wheels=['FrontWheel','RearWheel'].map(key=>{
    const wheel=mesh.getObjectByName(key) as T.Mesh<T.BufferGeometry>
    const source=wheel.geometry
    return {wheel,source,index:source.index!,near:null as T.BufferGeometry|null}
  })
  let active=false
  return (distance:number)=>{
    if((active?distance<range*1.24:distance<range)===active)return
    active=!active
    let shell:T.BufferGeometry|undefined
    for(const item of wheels){
      if(active&&!item.near){
        shell??=tyreSurface(spec)
        item.near=rebuild(item.source,item.index,shell,!!spec.cast)
      }
      item.wheel.geometry=active?item.near!:item.source
    }
  }
}
