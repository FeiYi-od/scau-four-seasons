// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {SandBed} from '../../systems/sand'
import {upload} from '../attributeUpload'
import {jumpStrip} from './jumpStrip'
import {random} from './shape'

/** A half-metre tile of loose sand. The same periodic relief supplies
 * both mineral colour and tangent-space normals. Mips average out subpixel
 * grains, leaving the actual dents and displaced sand to the mesh. */
function grains(){
  const n=256,rng=random(4566)
  const h=new Float32Array(n*n),albedo=new Uint8ClampedArray(n*n*4),normal=new Uint8ClampedArray(n*n*4)
  const noise=(size:number)=>{
    const values=Float32Array.from({length:size*size},()=>rng()+rng()+rng()-1.5)
    const sample=(x:number,y:number)=>values[x%size+size*(y%size)]
    return (x:number,y:number)=>{
      x*=size/n;y*=size/n
      const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b
      const p=sample(a,b)*(1-u)+sample(a+1,b)*u
      const q=sample(a,b+1)*(1-u)+sample(a+1,b+1)*u
      return p*(1-v)+q*v
    }
  }
  const patch=noise(7),clump=noise(43),grit=noise(173)
  for(let i=0;i<h.length;i++){
    const x=i%n,y=Math.floor(i/n)
    const a=patch(x,y),b=clump(x,y),d=grit(x,y),g=rng()+rng()-1
    h[i]=1.8*a+.83*b+.35*d+.27*g
    const value=222+12*a+21*b+34*d+45*g
    albedo[4*i]=albedo[4*i+1]=albedo[4*i+2]=value
    albedo[4*i+3]=255
  }
  const at=(x:number,y:number)=>h[(x+n)%n+n*((y+n)%n)]
  for(let i=0;i<h.length;i++){
    const x=i%n,y=Math.floor(i/n)
    const dx=at(x-1,y)-at(x+1,y),dy=at(x,y-1)-at(x,y+1)
    const k=127.5/Math.sqrt(1+dx*dx+dy*dy)
    normal[4*i]=127.5+k*dx
    normal[4*i+1]=127.5+k*dy
    normal[4*i+2]=127.5+k
    normal[4*i+3]=255
  }
  function tile(bytes:Uint8ClampedArray){
    const texture=new T.DataTexture(new Uint8Array(bytes.buffer),n,n)
    texture.wrapS=texture.wrapT=T.RepeatWrapping
    texture.magFilter=T.LinearFilter
    texture.minFilter=T.LinearMipmapLinearFilter
    texture.generateMipmaps=true
    texture.anisotropy=4
    texture.needsUpdate=true
    return texture
  }
  return {map:tile(albedo),normalMap:tile(normal)}
}

/** A single indexed draw. Physics owns all heights and compaction. Only
 * update the pressed patch and the one-cell halo needed by the normals. */
export function sandSurface(bed:SandBed){
  const {nx,nz,width,length}=bed,n=nx*nz,dx=width/(nx-1),dz=length/(nz-1)
  const geometry=new T.BufferGeometry()
  const p=new T.BufferAttribute(new Float32Array(3*n),3).setUsage(T.DynamicDrawUsage)
  const normal=new T.BufferAttribute(new Float32Array(3*n),3).setUsage(T.DynamicDrawUsage)
  const color=new T.BufferAttribute(new Uint8Array(3*n),3,true).setUsage(T.DynamicDrawUsage)
  const uv=new T.BufferAttribute(new Float32Array(n*2),2)
  const index=new Uint32Array((nx-1)*(nz-1)*6)
  const tone=new Float32Array(n),rng=random(5791)
  for(let j=0,t=0;j<nz;j++)for(let i=0;i<nx;i++){
    const k=j*nx+i,x=i*dx,z=j*dz
    p.setXYZ(k,x-width/2,0,z-length/2)
    uv.setXY(k,2*x,-2*z)
    tone[k]=.88+.06*Math.sin(5*x+3*z)*Math.cos(9*z-7*x)+.16*(rng()-.5)
    if(i+1===nx||j+1===nz)continue
    index[t++]=k;index[t++]=k+nx;index[t++]=k+1
    index[t++]=k+nx;index[t++]=k+nx+1;index[t++]=k+1
  }
  geometry.setIndex(new T.BufferAttribute(index,1))
  geometry.setAttribute('position',p)
  geometry.setAttribute('normal',normal)
  geometry.setAttribute('color',color)
  geometry.setAttribute('uv',uv)
  geometry.boundingBox=new T.Box3(new T.Vector3(-width/2,-.10,-length/2),new T.Vector3(width/2,.10,length/2))
  geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere())
  let revision=-1
  function update(){
    if(revision===bed.revision)return
    // A landing can plant two feet between frames, or a camera may return
    // after several changes. In those cases the latest rectangle is partial.
    const changed=revision>=0&&bed.revision===revision+1?bed.dirty:undefined
    const x0=changed?Math.max(0,changed.x0-1):0,x1=changed?Math.min(nx-1,changed.x1+1):nx-1
    const z0=changed?Math.max(0,changed.z0-1):0,z1=changed?Math.min(nz-1,changed.z1+1):nz-1
    const {heights:h,pressure}=bed
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
      const k=j*nx+i,y=h[k],weight=pressure[k]
      const a=h[i?k-1:k],b=h[i===nx-1?k:k+1],c=h[j?k-nx:k],d=h[j===nz-1?k:k+nx]
      const sx=(a-b)/((i&&i<nx-1?2:1)*dx),sz=(c-d)/((j&&j<nz-1?2:1)*dz)
      const inv=1/Math.sqrt(1+sx*sx+sz*sz)
      p.setY(k,y)
      normal.setXYZ(k,sx*inv,inv,sz*inv)
      const recess=Math.min(.18,Math.max(0,(a+b+c+d-4*y)*4))
      const value=tone[k]*(1-.39*weight-recess)
      color.setXYZ(k,value,value*(1-.09*weight),value*(1-.15*weight))
    }
    if(revision>=0)for(const attr of [p,normal,color])upload(attr,z0*nx+x0,z1*nx+x1+1)
    revision=bed.revision
  }
  update()
  return {geometry,update}
}

/** Keep both geometry and grain buffers off the startup path. Only the
 * centred, level proxy and the approach are needed beyond walking range. */
export class SandView{
  readonly root=new T.Group()
  private batch?:{mesh:T.Mesh;proxy:T.BufferGeometry}
  private detail?:ReturnType<typeof sandSurface>
  constructor(private bed:SandBed,private compact:boolean,private reach:number,
    private bind:(node:T.Group)=>void){
    this.root.name='启林南 · 跳远'
    this.root.position.set(bed.cx,bed.baseY,bed.cz)
    this.root.rotation.y=bed.yaw
    this.root.visible=false
  }
  private build(){
    const maps=grains()
    const rubber=new T.MeshStandardMaterial({...maps,vertexColors:true,roughness:.87,normalScale:new T.Vector2(.32,.32)})
    const strip=new T.Mesh(jumpStrip(),rubber)
    strip.name='助跑带与橡胶压边'
    strip.receiveShadow=true
    const sand=new T.MeshStandardMaterial({...maps,color:0xe2bf8e,vertexColors:true,roughness:.96,
      normalScale:new T.Vector2(.9,.9)})
    const {width,length}=this.bed
    const plane=new T.PlaneGeometry(width,length).rotateX(-Math.PI/2)
    plane.setAttribute('color',new T.BufferAttribute(new Uint8Array(12).fill(224),3,true))
    const uv=plane.getAttribute('uv')
    for(let i=0;i<4;i++)uv.setXY(i,2*width*uv.getX(i),2*length*(uv.getY(i)-1))
    const mesh=new T.Mesh(plane,sand)
    mesh.name='跳远砂床'
    mesh.receiveShadow=true
    this.root.add(strip,mesh)
    this.bind(this.root)
    return {mesh,proxy:plane}
  }
  update(eye:T.Vector3){
    const d=this.root.position.distanceToSquared(eye)
    this.root.visible=d<(this.reach+23)**2
    if(!this.root.visible)return
    const {mesh,proxy}=this.batch??=this.build()
    const wasNear=mesh.geometry!==proxy
    if(d<((this.compact?11:20)+(wasNear?3:0))**2){
      const surface=this.detail??=sandSurface(this.bed)
      surface.update()
      mesh.geometry=surface.geometry
    }else mesh.geometry=proxy
  }
}
