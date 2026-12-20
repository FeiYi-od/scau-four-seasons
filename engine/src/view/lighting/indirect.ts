// SPDX-License-Identifier: MIT
import * as T from 'three'
import {checkImprint,type Shadows} from './imprint'
import {checkLightPage,lightCells,type LightPage} from './field'

type Load=(url:string)=>Promise<ArrayBuffer>
type Point=Pick<T.Vector3,'x'|'z'>
const distance=({min:m,pitch:p,size:n}:LightPage,{x,z}:Point)=>{
  const u=Math.max(0,m[0]-x,x-m[0]-p[0]*n[0]),v=Math.max(0,m[2]-z,z-m[2]-p[2]*n[2])
  return u*u+v*v
}
// The RG volume is packed in X, Z, Y order. Read the retained bytes at
// cell centres, with the same clamped filtering as roomLight in the shader.
function lampSlice(data:Uint8Array,i:number,row:number,x:number,z:number){
  const blend=T.MathUtils.lerp
  return blend(blend(data[i],data[i+2],x),blend(data[i+row],data[i+row+2],x),z)
}
// Optional visual data. Only the nearest cluster needs to live in GPU
// memory. A late offline decode must not apply to a subsequent destination.
export class Indirect{
  readonly uniforms={roomLight:{value:null as T.Data3DTexture|null},
    fixtureOcclusion:{value:null as T.DataTexture|null},stampWeight:{value:0},stampSize:{value:new T.Vector3()},
    lightMin:{value:new T.Vector3()},lightScale:{value:new T.Vector3()},lightWeight:{value:0}}
  private requested?:LightPage
  private request=0
  private nextRetry=0
  private failures=0
  private pending?:Promise<void>
  private resident?:LightPage
  private blocked=new Set<string>()
  private strength=0
  private occlusion=0
  constructor(private pages:LightPage[],private load:Load,
    private fault:(url:string,error:unknown)=>boolean=()=>false,private recovered?:(url:string)=>void,private readonly stamps=true){}
  get metrics(){
    return {source:this.resident?.url,pending:!!this.pending,weight:this.uniforms.lightWeight.value,
      bytes:this.resident?lightCells(this.resident)*2:0,contact:this.uniforms.fixtureOcclusion.value?.image.data?.byteLength??0}
  }
  lampAt(x:number,y:number,z:number){
    const u=this.uniforms,map=u.roomLight.value,weight=u.lightWeight.value
    if(!map||weight<=0)return 0
    const m=u.lightMin.value,s=u.lightScale.value
    const a=(x-m.x)*s.x,b=(y-m.y)*s.y,c=(z-m.z)*s.z
    const edge=Math.min(a,b,c,1-a,1-b,1-c)
    if(edge<=.002)return 0
    const {data,width:w,height:d,depth:h}=map.image
    const clamp=T.MathUtils.clamp
    const px=clamp(a*w-.5,0,w-1),py=clamp(b*h-.5,0,h-1),pz=clamp(c*d-.5,0,d-1)
    const i=Math.min(Math.floor(px),w-2),j=Math.min(Math.floor(py),h-2),k=Math.min(Math.floor(pz),d-2)
    const bytes=data as Uint8Array,row=2*w,slice=row*d,index=1+2*i+row*k+slice*j
    const near=lampSlice(bytes,index,row,px-i,pz-k),far=lampSlice(bytes,index+slice,row,px-i,pz-k)
    return T.MathUtils.smoothstep(edge,.002,.037)*weight*Math.min(1,T.MathUtils.lerp(near,far,py-j)/254)
  }
  update(eye:Point){
    let page:LightPage|undefined,best=84*84
    for(const p of this.pages){
      const d=distance(p,eye)
      if(d<best){page=p;best=d}
    }
    if(this.requested!==page){
      this.requested=page
      this.request++
      this.nextRetry=0;this.failures=0
      this.pending=undefined
      this.strength=0;this.occlusion=0
      this.unload()
    }
    if(!page||this.blocked.has(page.url))return
    if(this.resident){
      this.strength=Math.min(1,this.strength+.08)
      const edge=Math.max(0,Math.min(1,(82-Math.sqrt(best))*.043))
      this.uniforms.lightWeight.value=this.strength*edge*edge*(3-2*edge)
      if(this.uniforms.fixtureOcclusion.value){
        this.occlusion=Math.min(1,this.occlusion+.07)
        this.uniforms.stampWeight.value=this.uniforms.lightWeight.value*this.occlusion
      }
    }else if(!this.pending&&this.nextRetry<=performance.now()){
      const current=this.request
      this.pending=this.acquire(page,current).finally(()=>{if(this.request===current)this.pending=undefined})
    }
  }
  private unload(){
    this.uniforms.roomLight.value?.dispose()
    this.uniforms.roomLight.value=null
    this.uniforms.fixtureOcclusion.value?.dispose()
    this.uniforms.fixtureOcclusion.value=null
    this.uniforms.stampWeight.value=0
    this.uniforms.lightWeight.value=0
    this.resident=undefined
  }
  async settle(){
    await this.pending
    if(this.resident)this.strength=1
    if(this.uniforms.fixtureOcclusion.value)this.occlusion=1
  }
  private async contact(page:Shadows,current:number){
    if(!this.stamps||this.blocked.has(page.url))return
    try{
      checkImprint(page,page.width*page.height)
      const bytes=await this.load(page.url)
      if(this.request!==current)return
      checkImprint(page,bytes.byteLength)
      const texture=new T.DataTexture(new Uint8Array(bytes),page.width,page.height,T.RedFormat)
      texture.minFilter=texture.magFilter=T.LinearFilter
      texture.generateMipmaps=false;texture.unpackAlignment=1;texture.needsUpdate=true
      this.uniforms.fixtureOcclusion.value=texture;this.uniforms.stampSize.value.fromArray(page.size)
      this.recovered?.(page.url)
    }catch(error){
      if(this.request===current&&this.fault(page.url,error))this.blocked.add(page.url)
    }
  }
  private async acquire(page:LightPage,current:number){
    try{
      checkLightPage(page,lightCells(page)*2)
      const bytes=await this.load(page.url)
      if(this.request!==current)return
      checkLightPage(page,bytes.byteLength)
      const {min:m,size:n,pitch:p}=page,u=this.uniforms
      const texture=new T.Data3DTexture(new Uint8Array(bytes),n[0],n[2],n[1])
      texture.format=T.RGFormat;texture.minFilter=texture.magFilter=T.LinearFilter
      texture.generateMipmaps=false;texture.unpackAlignment=1;texture.needsUpdate=true
      u.roomLight.value=texture
      u.lightMin.value.fromArray(m)
      u.lightScale.value.set(1/(p[0]*n[0]),1/(p[1]*n[1]),1/(p[2]*n[2]))
      this.resident=page
      this.recovered?.(page.url)
      if(page.contact)await this.contact(page.contact,current)
    }catch(error){
      if(this.request!==current)return
      this.failures++
      if(this.fault(page.url,error))this.blocked.add(page.url)
      this.nextRetry=performance.now()+Math.min(60000,500*2**Math.min(this.failures,7))
    }
  }
}
