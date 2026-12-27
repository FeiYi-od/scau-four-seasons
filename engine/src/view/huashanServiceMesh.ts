// SPDX-License-Identifier: MIT
import {BufferAttribute,type BufferGeometry,type Mesh,type Group} from 'three'
import {insideReturn,turn,taper,turnFace} from '../content/huashanServiceReturn'

// Registration of the existing hs17 geometry in the working survey.
const co=Math.cos(.003),si=Math.sin(.003)
const ox=-1106+.935*(71*co-8*si),oz=-377.1-.935*(71*si+8*co)
const touched=new WeakSet<BufferGeometry>()

function shape(g:BufferGeometry,local:boolean){
  if(touched.has(g))return
  touched.add(g)
  const p=g.getAttribute('position'),index=g.index
  if(!index||!p||g.groups.length)return
  const offset=new Float32Array(p.count)
  let selected=0
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)
    const u=local?ox+x*co+z*si:x,v=local?oz-x*si+z*co:z
    if(!insideReturn(u,v))continue
    const k=turn(u,v)
    if(k>0){offset[i]=k;selected++}
  }
  if(!selected)return
  const side=(i:number)=>{
    if(offset[i]>0)return offset[i]
    const x=p.getX(i),z=p.getZ(i)
    return local?turn(ox+x*co+z*si,oz-x*si+z*co):turn(x,z)
  }
  const additional:number[]=[],append:[number,number,number][]=[]
  const cuts=new Map<number,number>()
  const mix=(a:number,b:number,r:number)=>{
    const k=Math.min(a,b)*p.count+Math.max(a,b)
    const seen=cuts.get(k)
    if(seen!==undefined)return seen
    const v=p.count+append.length
    cuts.set(k,v)
    append.push([a,b,r])
    return v
  }
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    if(!offset[a]&&!offset[b]&&!offset[c])continue
    let first=true
    turnFace(a,b,c,side,mix,(u,v,w)=>{
      if(first){index.setX(i,u);index.setX(i+1,v);index.setX(i+2,w)}
      else additional.push(u,v,w)
      first=false
    })
  }
  // Append attribute values on the cut. Preserve the primitive, source
  // index order, normals, vertex colours and UVs of each unaffected face.
  for(const [k,src]of Object.entries(g.attributes)){
    // The hsreturns GLB stores each signed 3-byte normal in a
    // 4-byte record. Preserve the raw component type and normalization.
    const n=src.itemSize,packed=src instanceof BufferAttribute
    const stride=packed?n:src.data.stride,base=packed?0:src.offset
    const A=src.array.constructor as {new(n:number):typeof src.array}
    const data=new A((p.count+append.length)*n)
    if(packed)data.set(src.array)
    else for(let i=0;i<p.count;i++)for(let d=0;d<n;d++)
      data[i*n+d]=src.array[i*stride+base+d]
    let j=p.count*n
    for(const [u,v,r]of append)for(let d=0;d<n;d++){
      const a=data[n*u+d]
      data[j++]=a+(data[n*v+d]-a)*r
    }
    g.setAttribute(k,new BufferAttribute(data,n,src.normalized))
  }
  const Index=index.array instanceof Uint32Array||p.count+append.length>65535?Uint32Array:Uint16Array
  const ids=new Index(index.count+additional.length)
  ids.set(index.array)
  ids.set(additional,index.count)
  g.setIndex(new BufferAttribute(ids,1))
  const q=g.getAttribute('position'),n=g.getAttribute('normal')
  for(let i=0;i<offset.length;i++){
    const v=offset[i]*taper
    if(!v)continue
    q.setXYZ(i,q.getX(i)+(local?si*v:0),q.getY(i),q.getZ(i)-(local?co*v:v))
    if(n){
      const u=n.getX(i),y=n.getY(i),w=n.getZ(i)
      const z=(local?-si*u+co*w:w)/(1-taper),x=(local?co*u+si*w:u)-.535*taper*z
      const h=1/Math.hypot(x,y,z)
      if(Number.isFinite(h))n.setXYZ(i,(local?co*x-si*z:x)*h,y*h,(local?si*x+co*z:z)*h)
    }
  }
  g.computeBoundingBox()
  g.computeBoundingSphere()
}
export function serviceMeshes(root:Group){
  root.traverse(o=>{
    const mesh=o as Mesh
    if(!mesh.isMesh)return
    if(/^hs17-part-(2|3|4|5|7|8|10)-/.test(o.name))shape(mesh.geometry,true)
    else if(o.name==='hsreturns-south_gallery-16'||o.name==='hsreturns-hs1113-gallery-0')shape(mesh.geometry,false)
  })
}
