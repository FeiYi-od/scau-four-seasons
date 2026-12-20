// SPDX-License-Identifier: MIT
// Vertical mesh queries on the published package. Use the actual renderer's
// decoder, seam joins, tessellation budget and water exclusion. Do not edit
// model data or mount any additional physics pages during a run.
import {gunzipSync} from 'node:zlib'
import {Mesh,Scene} from 'three'
import {addCrossings} from '../../src/view/crossings'
import {readSpatialAsset} from '../../src/content/compileAtlas'
import {surfaceFor,unpack,type Page,type SurfaceData} from '../../src/content/surface'
import type {WorldDef} from '../../src/content/schema'
import {checkLayout,decodeFragment,type Fragment} from '../../src/view/pageGeometry'
import {alignJoints} from '../../src/view/joints'
import {trackBed} from '../../src/view/botany/trackBed'
import {pavingUnder} from '../../src/view/botany/paving'
import {groundBackdrop} from '../../src/view/groundBackdrop'
import {allowance,drape} from '../../src/view/botany/ground'
import type {Tap} from './support-tracks'
import type {Section} from './support-section'

export type Face={
  page:number;chunk:number;face:number;backdrop?:number;extra?:boolean;kind:number;rgb:number
  y:number;area:number;up:number;vertices:number[];crossing?:string
}
export type Observation=Tap&{faces:Face[]}
export function provenance(p:Page,f:Pick<Face,'face'|'chunk'|'extra'|'crossing'|'backdrop'>){
  if(f.crossing)return f.crossing+'#'+f.face
  return 'scene.wsp#'+p.slice(0,3).join('/')+'@'+p[11]+'/'+f.chunk+'/'+f.face+
    (f.backdrop!==undefined?'~backdrop/'+f.backdrop:f.extra?'~drape':'')
}
export const ground=(kind:number)=>kind===4||kind===5||kind===7||kind===8||kind===9
export class Rays{
  readonly h:SurfaceData['shape']
  readonly cells:number
  readonly nx:number
  readonly nz:number
  readonly slot:Int32Array
  readonly link:Int32Array
  readonly target:Float32Array
  readonly groundY:Float32Array
  readonly closest:Float32Array
  readonly type:Uint8Array
  readonly page:Int32Array
  readonly slope:Float32Array
  readonly data:SurfaceData
  pages=0
  triangles=0
  added=0
  constructor(readonly def:WorldDef,readonly taps:Observation[],readonly grid:boolean,channel?:Int16Array,readonly section?:Section){
    const s=surfaceFor(def)
    if(!s||!def.atlas)throw Error('A published spatial package is required')
    this.data=s
    const h=this.h=s.shape,nx=this.nx=s.cols-1,nz=this.nz=s.rows-1,n=this.cells=nx*nz
    const count=grid?n:0
    this.target=new Float32Array(count).fill(NaN)
    this.groundY=new Float32Array(count).fill(NaN)
    this.closest=new Float32Array(count).fill(NaN)
    this.type=new Uint8Array(count)
    this.page=new Int32Array(count)
    this.slope=new Float32Array(count)
    const slot=this.slot=new Int32Array(n).fill(-1),link=this.link=new Int32Array(taps.length)
    for(let i=0;i<taps.length;i++){
      const [x,,z]=taps[i].p
      if(!s.inBounds(x,z))continue
      const k=Math.floor((x-h.x)/h.step)+Math.floor((z-h.z)/h.step)*nx
      link[i]=slot[k];slot[k]=i
    }
    if(grid)for(let k=0;k<n;k++)if(!s.omitted(k))this.target[k]=s.height(this.x(k),this.z(k),channel)
  }
  // Off-diagonal interior samples avoid duplicate edge hits at cell corners.
  x(k:number){return this.h.x+(k%this.nx+.375)*this.h.step}
  z(k:number){return this.h.z+(Math.floor(k/this.nx)+.5)*this.h.step}
  private project(pos:Int16Array|Float32Array,ink:Uint8Array,part:Fragment,page:number,chunk:number,crossing?:string,backdrop=false){
    const [n,x,y,z,step]=part,{h,nx,nz,slot,link,taps}=this
    for(let i=0,f=0;i<pos.length;i+=9,f++){
      const kind=ink[12*f+3]
      if(kind===3)continue // horizontal source water is discarded by the fragment shader
      const ax=x+pos[i]*step,az=z+pos[i+2]*step,bx=x+pos[i+3]*step,bz=z+pos[i+5]*step
      const cx=x+pos[i+6]*step,cz=z+pos[i+8]*step
      const u=bx-ax,v=bz-az,r=cx-ax,s=cz-az,det=u*s-v*r
      const ay=y+pos[i+1]*step,ab=(pos[i+4]-pos[i+1])*step,ac=(pos[i+7]-pos[i+1])*step
      const face=backdrop?0:f,child=backdrop?f:undefined,extra=!backdrop&&f>=n||undefined
      this.section?.project(ax,ay,az,bx,ay+ab,bz,cx,ay+ac,cz,()=>
        provenance(this.def.atlas!.pages[page],{chunk,face,backdrop:child,extra,crossing}))
      if(Math.abs(det)<1e-7)continue
      const dx=(s*ab-v*ac)/det,dz=(u*ac-r*ab)/det
      const up=1/Math.sqrt(1+dx*dx+dz*dz)
      if(up<.34)continue
      const l=Math.max(0,Math.floor((Math.min(ax,bx,cx)-h.x)/h.step))
      const b=Math.max(0,Math.floor((Math.min(az,bz,cz)-h.z)/h.step))
      const w=Math.min(nx-1,Math.floor((Math.max(ax,bx,cx)-h.x)/h.step))
      const d=Math.min(nz-1,Math.floor((Math.max(az,bz,cz)-h.z)/h.step))
      const land=ground(kind)
      for(let j=b;j<=d;j++)for(let a=l;a<=w;a++){
        const k=a+j*nx
        if(this.grid&&Number.isFinite(this.target[k])){
          const rx=this.x(k)-ax,rz=this.z(k)-az
          const m=(s*rx-r*rz)/det,t=(u*rz-v*rx)/det
          if(m>=-1e-6&&t>=-1e-6&&m+t<=1.000001){
            const yy=ay+rx*dx+rz*dz,target=this.target[k],diff=Math.abs(yy-target)
            if(!(Math.abs(this.closest[k]-target)<=diff))this.closest[k]=yy
            if(land&&!(Math.abs(this.groundY[k]-target)<=diff)){
              this.groundY[k]=yy;this.type[k]=kind;this.page[k]=page;this.slope[k]=up
            }
          }
        }
        for(let q=slot[k];q!==-1;q=link[q]){
          const tap=taps[q],rx=tap.p[0]-ax,rz=tap.p[2]-az
          const m=(s*rx-r*rz)/det,t=(u*rz-v*rx)/det
          if(m< -1e-6||t< -1e-6||m+t>1.000001)continue
          const yy=ay+rx*dx+rz*dz
          if(Math.abs(yy-tap.p[1])>12)continue
          const rgb=(ink[12*f]<<16)|(ink[12*f+1]<<8)|ink[12*f+2]
          tap.faces.push({page,chunk,face,backdrop:child,extra,kind,rgb,area:Math.abs(det)*.5,up,y:yy,
            vertices:[ax,ay,az,bx,ay+ab,bz,cx,ay+ac,cz],crossing})
        }
      }
    }
  }
  read(){
    const atlas=this.def.atlas!,{header,data}=unpack<{pages:Page[]}>(readSpatialAsset(atlas.geometry))
    let offset=0
    for(const [p,row] of header.pages.entries()){
      const [band,,,count,minX,,minZ,maxX,,maxZ,length]=row,start=offset
      offset+=length
      const pad=this.section?2:0
      if(!this.grid&&!this.taps.some(t=>t.p[0]>=minX-pad&&t.p[0]<=maxX+pad&&t.p[2]>=minZ-pad&&t.p[2]<=maxZ+pad))continue
      const {header:parts,data:bytes}=unpack<Fragment[]>(gunzipSync(data.subarray(start,offset),{maxOutputLength:32*1024*1024}))
      checkLayout(parts,bytes.length,count,atlas.textures.length+2)
      let at=0,budget=allowance(count),first=0
      this.pages++;this.triangles+=count
      for(const [chunk,part] of parts.entries()){
        const [,x,y,z,step,material]=part
        const stream=decodeFragment(bytes,at,part)
        let row=stream.next()
        while(!row.done)row=stream.next()
        const {position,ink,at:next}=row.value
        at=next
        this.data.layers?.roadbed?.render(header.pages[p][11],chunk,first,position)
        first+=part[0]
        if(material!==0||!(ink instanceof Uint8Array))continue
        alignJoints(this.data.shape.joins,position,x,y,z,step)
        if(band===0){
          const key=header.pages[p][11],backdrop=groundBackdrop(key,chunk,part,position,ink)
          const covered=pavingUnder(atlas,key,chunk)
          const fitted=backdrop??drape(this.data,position,ink,x,y,z,step,budget,
            this.data.layers?.roadbed?.protect(key,chunk,covered)??covered)
          if(!backdrop)budget-=fitted.added
          const mesh=trackBed(key,chunk,part,fitted)
          this.added+=mesh.added
          this.project(mesh.position,mesh.ink,part,p,chunk,undefined,!!backdrop)
        }else this.project(position,ink,part,p,chunk)
      }
    }
    // Bridge ribbons are constructed by the view from authored crossfall.
    // Reading the atlas alone would label the occupied spans as holes.
    if(this.data.roads){
      const scene=new Scene()
      addCrossings(this.data.roads,scene)
      for(const [i,mesh] of scene.children.entries())if(mesh instanceof Mesh){
        const g=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry
        const position=g.getAttribute('position').array as Float32Array,count=position.length/9
        this.project(position,new Uint8Array(count*12).fill(5),[count,0,0,0,1,0],-i-1,0,mesh.name)
        g.dispose();mesh.geometry.dispose();mesh.material.dispose()
      }
    }
    for(const tap of this.taps)tap.faces.sort((a,b)=>a.y-b.y)
    return this
  }
}
