// SPDX-License-Identifier: MIT
// Structural triangles derived from the art export. They answer ray queries
// even without WebGL or a resident render tile. No body collides with them.
import type {Vec} from './schema'
import {unpack} from './surface'
type Page=[string,number,number,number]
const cell=(a:number)=>Math.floor(a*.25)
const key=(x:number,y:number,z:number)=>(x*512+y)*65536+z
export class Cover{
  private cells=new Map<number,number[]>()
  private faces:Float32Array
  private sources:{name:string;start:number;end:number}[]=[]
  constructor(bytes:Uint8Array){
    const {header:h,data}=unpack<{schema:1;pages:Page[]}>(bytes)
    const size=data.length/18
    if(h.schema!==1||h.pages.length>8192||!Number.isSafeInteger(size)||size>400000)throw Error('invalid-cover')
    const v=this.faces=new Float32Array(9*size)
    let start=0,references=0
    for(const [name,tx,tz,count] of h.pages){
      if(!/^[a-zA-Z0-9_-]{1,80}$/.test(name)||![tx,tz,count].every(Number.isSafeInteger)||
        Math.abs(tx)>1e5||Math.abs(tz)>1e5||count<1||start+count>size)throw Error('invalid-cover-page')
      this.sources.push({name,start,end:start+count})
      for(let k=0;k<9;k++){
        const offset=start*18+k*2*count,origin=k%3===0?tx:k%3===2?tz:0
        for(let i=0;i<count;i++){
          const n=data[offset+i]|data[offset+count+i]<<8
          v[(start+i)*9+k]=origin+(n<<16>>16)*.01
        }
      }
      for(let j=start*9;j<(start+count)*9;j+=9){
        const lo=(k:number)=>cell(Math.min(v[j+k],v[j+3+k],v[j+6+k]))
        const hi=(k:number)=>cell(Math.max(v[j+k],v[j+3+k],v[j+6+k]))
        const x1=hi(0),y1=hi(1),z1=hi(2)
        for(let x=lo(0);x<=x1;x++)for(let y=lo(1);y<=y1;y++)for(let z=lo(2);z<=z1;z++){
          if(++references>2e6)throw Error('cover-budget')
          const index=key(x,y,z),list=this.cells.get(index)
          if(list)list.push(j)
          else this.cells.set(index,[j])
        }
      }
      start+=count
    }
    if(start!==size)throw Error('cover-trailing-bytes')
  }
  /** A new survey can cut a portion of a long face. Share the immutable
   * index and keep source addresses stable for unmodified parcels. */
  private cut?:(x:number,y:number,z:number)=>boolean
  withoutHorizontal(cut:(x:number,y:number,z:number)=>boolean){
    const view=Object.create(this) as Cover
    const prior=this.cut
    view.cut=prior?(x,y,z)=>prior(x,y,z)||cut(x,y,z):cut
    return view
  }
  get count(){return this.faces.length/9}
  inspect(id:string){
    const label=/^surface\.cover\.(\d+)$/.exec(id)
    if(!label)return
    const i=Number(label[1]),source=this.sources.find(p=>p.start<=i&&i<p.end)
    if(source)return {id,source:source.name,vertices:Array.from(this.faces.subarray(i*9,i*9+9))}
  }
  cast([x,y,z]:Vec,target:Vec,roof=false){
    const dx=target[0]-x,dy=target[1]-y,dz=target[2]-z
    const len=Math.hypot(dx,dy,dz)
    if(len<1e-5||len>60||!Number.isFinite(len))return null
    const v=this.faces
    let t=1,face=-1
    const x0=cell(Math.min(x,target[0])),x1=cell(Math.max(x,target[0]))
    const y0=cell(Math.min(y,target[1])),y1=cell(Math.max(y,target[1]))
    const z0=cell(Math.min(z,target[2])),z1=cell(Math.max(z,target[2]))
    for(let i=x0;i<=x1;i++)for(let k=z0;k<=z1;k++)for(let n=y0;n<=y1;n++){
      const list=this.cells.get(key(i,n,k))
      if(!list)continue
      for(const j of list){
        const a=v[j],b=v[j+1],c=v[j+2],u=v[j+3]-a,r=v[j+4]-b,w=v[j+5]-c
        const l=v[j+6]-a,m=v[j+7]-b,o=v[j+8]-c
        if(roof&&Math.abs(w*l-u*o)<.35)continue
        const hx=dy*o-dz*m,hy=dz*l-dx*o,hz=dx*m-dy*l
        const det=hx*u+hy*r+hz*w
        if(Math.abs(det)<1e-8)continue
        const px=x-a,py=y-b,pz=z-c
        const s=(px*hx+py*hy+pz*hz)/det
        if(s<-.0001||s>1.0001)continue
        const gx=py*w-pz*r,gy=pz*u-px*w,gz=px*r-py*u
        const f=(gx*dx+gy*dy+gz*dz)/det
        if(f<-.0001||s+f>1.0001)continue
        const hit=(l*gx+m*gy+o*gz)/det
        if(hit<=.0001||hit>=t)continue
        if(this.cut&&r===0&&m===0&&this.cut(x+hit*dx,y+hit*dy,z+hit*dz))continue
        face=j;t=hit
      }
    }
    return face<0?null:{id:'surface.cover.'+face/9,distance:t*len}
  }
}
