// SPDX-License-Identifier: MIT
// Work entirely on static visual triangles. Near contact and the penumbra
// below waist-high furniture have different radii. A table top is allowed
// to cast diffuse shade without becoming a walkable floor or rigid body.
import type {Vec} from '../../src/content/schema'
import type {Cover} from '../../src/content/cover'
import type {Grid} from '../../src/view/lighting/field'
import {block,texels,heightScale,side,checkImprint,type Layout} from '../../src/view/lighting/imprint'

const pad=7,res=block*texels+pad*2
const clamp=(a:number,b:number)=>Math.min(b,Math.max(0,a))
type Slice={x:number;z:number;h:number;key:number;near?:Uint8Array;far?:Uint8Array}

function blur(pixels:Uint8Array,scratch:Uint8Array,k:number){
  const mult=1/(k*2+1)
  for(let pass=0;pass<2;pass++){
    const a=pass?scratch:pixels,b=pass?pixels:scratch
    const step=pass?res:1
    for(let y=0;y<res;y++){
      const base=pass?y:y*res
      let sum=0
      for(let x=0;x<k;x++)sum+=a[base+x*step]
      for(let x=0;x<res;x++){
        if(x+k<res)sum+=a[base+(x+k)*step]
        if(x>k)sum-=a[base+(x-1-k)*step]
        b[base+x*step]=Math.round(sum*mult)
      }
    }
  }
}

// Rise is measured from the receiver, not the camera. Skip flush paint,
// threshold trim, the slab itself and overhead luminaires. Thin upright
// supports get a conservative one-texel footprint, never a new mesh.
function stamp(tile:Slice,a:Vec,b:Vec,c:Vec,lo:number,hi:number,det:number){
  const base=lo-tile.h,cap=hi-tile.h
  if(cap<.14||base>1.56||Math.abs(det)>1.2&&cap<.38)return
  const near=base<.34
  const field=near?tile.near??=new Uint8Array(res*res):tile.far??=new Uint8Array(res*res)
  const ink=Math.round(near?255:245*clamp(1.52-base*.84,1))
  const x=(a[0]-tile.x)*texels+pad,z=(a[2]-tile.z)*texels+pad
  const bx=(b[0]-a[0])*texels,bz=(b[2]-a[2])*texels
  const cx=(c[0]-a[0])*texels,cz=(c[2]-a[2])*texels
  const area=det*texels*texels
  if(Math.abs(area)<1.2){
    if(hi-lo<.097)return
    const dab=(bx*bx+bz*bz),dac=cx*cx+cz*cz,dbc=(bx-cx)*(bx-cx)+(bz-cz)*(bz-cz)
    const bc=dbc>Math.max(dab,dac)
    const x1=bc?x+bx:x,z1=bc?z+bz:z
    const dx=bc?cx-bx:dab>dac?bx:cx,dz=bc?cz-bz:dab>dac?bz:cz
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))))
    for(let i=0;i<=n;i++){
      const ix=Math.floor(x1+dx*i/n),iz=Math.floor(z1+dz*i/n)
      if(ix>=0&&iz>=0&&ix<res&&iz<res)field[ix+iz*res]=ink
    }
    return
  }
  const x0=clamp(Math.floor(x+Math.min(0,bx,cx)),res),x1=clamp(Math.ceil(x+Math.max(0,bx,cx)),res)
  const z0=clamp(Math.floor(z+Math.min(0,bz,cz)),res),z1=clamp(Math.ceil(z+Math.max(0,bz,cz)),res)
  for(let iz=z0;iz<z1;iz++)for(let ix=x0;ix<x1;ix++){
    const u=ix+.5-x,v=iz+.5-z
    const m=(u*cz-v*cx)/area,n=(v*bx-u*bz)/area
    if(m<-.001||n<-.001||m+n>1.001)continue
    const height=a[1]-tile.h+(b[1]-a[1])*m+(c[1]-a[1])*n
    if(height<.115||height>1.58)continue
    const i=ix+iz*res
    field[i]=Math.max(field[i],ink)
  }
}
export class Imprint{
  readonly size:Vec
  private readonly cells:Slice[][]
  private readonly min:Vec
  constructor(grid:Grid,cover:Pick<Cover,'count'|'inspect'>){
    this.min=grid.min
    const [x,y,z]=this.size=grid.size.map((v,i)=>Math.ceil(v*grid.pitch[i]*(i===1?heightScale:1/block))) as Vec
    const [ox,oy,oz]=this.min
    const layout=new Array<Set<number>|undefined>(x*z)
    // A slab can span several pages. Share the same grid line on both
    // sides of each tile and leave room to convolve across that line.
    for(let i=0;i<cover.count;i++){
      const v=cover.inspect('surface.cover.'+i)!.vertices
      if(Math.max(v[1],v[4],v[7])-Math.min(v[1],v[4],v[7])>.027)continue
      const level=Math.round(((v[1]+v[4]+v[7])/3-oy)*heightScale)
      if(level<0||level>=y)continue
      const x0=clamp(Math.floor((Math.min(v[0],v[3],v[6])-ox-.55)/block),x)
      const x1=clamp(Math.ceil((Math.max(v[0],v[3],v[6])-ox+.55)/block),x)
      const z0=clamp(Math.floor((Math.min(v[2],v[5],v[8])-oz-.55)/block),z)
      const z1=clamp(Math.ceil((Math.max(v[2],v[5],v[8])-oz+.55)/block),z)
      for(let iz=z0;iz<z1;iz++)for(let ix=x0;ix<x1;ix++)(layout[ix+iz*x]??=new Set()).add(level)
    }
    this.cells=Array.from(layout,(layers,i)=>{
      const slices:Slice[]=[]
      let last=Infinity
      for(const l of Array.from(layers??[]).sort((a,b)=>b-a)){
        if(last-l<2)continue
        slices.push({x:ox+i%x*block,z:oz+Math.floor(i/x)*block,key:i+x*z*l,h:oy+l/heightScale})
        last=l
      }
      return slices
    })
  }
  add(a:Vec,b:Vec,c:Vec){
    const lo=Math.min(a[1],b[1],c[1]),hi=Math.max(a[1],b[1],c[1])
    const det=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0])
    if(Math.abs(det)<.004&&hi-lo<.097)return
    const [x,,z]=this.size,[ox,,oz]=this.min,padM=pad/texels
    const x0=clamp(Math.floor((Math.min(a[0],b[0],c[0])-ox-padM)/block),x)
    const x1=clamp(Math.ceil((Math.max(a[0],b[0],c[0])-ox+padM)/block),x)
    const z0=clamp(Math.floor((Math.min(a[2],b[2],c[2])-oz-padM)/block),z)
    const z1=clamp(Math.ceil((Math.max(a[2],b[2],c[2])-oz+padM)/block),z)
    for(let iz=z0;iz<z1;iz++)for(let ix=x0;ix<x1;ix++){
      for(const tile of this.cells[ix+iz*x])stamp(tile,a,b,c,lo,hi,det)
    }
  }
  resolve(){
    const [x,y,z]=this.size,n=x*z
    const tiles=this.cells.flat().filter(t=>t.near||t.far)
    if(!tiles.length)return
    const header=n*y*2
    const columns=Math.min(Math.ceil(Math.sqrt(tiles.length+header/side**2)),Math.floor(4096/side))
    const width=columns*side
    const begin=Math.ceil(header/(width*side))*columns
    const height=Math.ceil((begin+tiles.length)/columns)*side
    // Unsupported densities degrade to screen-space contacts. No new art
    // restriction and no simulation change if an optional bake is too big.
    if(height>4096)return
    const layout:Layout={size:this.size,width,height},out=new Uint8Array(width*height)
    const scratch=new Uint8Array(res**2)
    for(let t=0;t<tiles.length;t++){
      const {near,far,key}=tiles[t],slot=begin+t
      const start=slot%columns*side+Math.floor(slot/columns)*side*width
      if(near)blur(near,scratch,1)
      if(far){blur(far,scratch,3);blur(far,scratch,3)}
      let strongest=0
      for(let iz=0;iz<side;iz++)for(let ix=0;ix<side;ix++){
        const s=ix+pad-1+(iz+pad-1)*res
        const level=Math.min(232,Math.round(((near?.[s]??0)*.74+(far?.[s]??0)*.58)/8)*8)
        strongest=Math.max(strongest,level)
        out[start+ix+iz*width]=level
      }
      if(!strongest)continue
      for(const k of [key,key+n,key-n]){
        if(k<0||k>=n*y||k!==key&&(out[k*2]||out[k*2+1]))continue
        out[k*2]=slot&255;out[k*2+1]=slot>>8
      }
    }
    checkImprint(layout,out.length)
    return {layout,out}
  }
}
