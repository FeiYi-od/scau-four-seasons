// SPDX-License-Identifier: MIT
// The four site-nav boxes close the west ends of real corridors. Confirm an
// open volume and its floor in the mounted WSP before issuing any release.
import type {SpatialPages} from '../../../src/adapters/mapGeometryPages'
import type {OpeningSpec} from '../../../src/content/openings'
import type {Vec} from '../../../src/content/schema'
import type {SurfaceData} from '../../../src/content/surface'

const siteNav='cd082f1f1722030699cc82f3ac724afd3ddb48f9c037acaa19c2977b7af218b9'
const doors:[index:number,id:string,n:number,start:number,x:number,z:number,h:number][]=[
  [196,'surface.building.-34.-12',567,482,-1075.782,-376.267,17.4],
  [198,'surface.building.-35.-13',172,96,-1094.558,-401.444,17.4],
  [211,'surface.building.-34.-12',567,514,-1064.267,-376.302,20.9],
  [213,'surface.building.-34.-13',841,462,-1083.042,-401.479,20.9]
]
export const openings:OpeningSpec={schema:1,site:'hs',source:siteNav,boxes:doors.map(([i,id,n,start])=>[id,n,start,i])}

const near=(a:number,b:number)=>Math.abs(a-b)<.031
type Edge={id:string;face:number;at:(z:number)=>number}
function threshold(surface:SurfaceData,x:number,z:number,h:number){
  const sides:Edge[][]=[[],[]]
  for(const row of surface.pages.get(surface.cell(x,z))??[]){
    const type=row.kind==='floor'?0:row.kind==='architecture-roof-613986275'?1:-1
    if(type<0)continue
    const t=surface.triangles(row)
    for(let i=0;i<t.length;i+=9)for(const [u,v]of [[0,3],[3,6],[6,0]]){
      const j=i+u,k=i+v
      const a=t[j],b=t[k],c=t[j+2],d=t[k+2]
      if(!near(t[j+1],h)||!near(t[k+1],h)||Math.abs(a-x)>.2||Math.abs(b-x)>.2||
        Math.max(c,d)<z+.64||Math.min(c,d)>z-.64)continue
      sides[type].push({id:row.key,face:i/9,at:(q:number)=>a+(b-a)*(q-c)/(d-c)})
    }
  }
  const [floor,deck]=sides.map((list,i)=>list.sort((a,b)=>(i?1:-1)*(b.at(z)-a.at(z)))[0])
  if(!floor||!deck||Math.abs(floor.at(z)-x)>.01||Math.abs(x-deck.at(z)-.14)>.012)
    throw Error('Unverified landing edges at '+x+','+z)
  return {floor,deck}
}

export function portalProof(pages:SpatialPages,surface:SurfaceData){
  return doors.map(([index,id,n,start,x,z,h])=>{
    const row=surface.pages.get(surface.cell(x,z))?.find(r=>r.key===id)
    if(!row||row.length!==n)throw Error('Stale doorway address '+index)
    // Check the original box even if re-running on a mounted release.
    const raw=surface.raw
    const values=[[],[],[]] as number[][]
    for(let k=0;k<9;k++)for(let i=start;i<start+12;i++){
      const a=row.offset+2*k*n+i
      const origin=k%3===0?row.x:k%3===2?row.z:0
      values[k%3].push(origin+((raw[a]|raw[a+n]<<8)<<16>>16)*.01)
    }
    const bounds=values.map(v=>[Math.min(...v),Math.max(...v)])
    if(!bounds.flat().every((v,i)=>near(v,[x-.033,x+.033,h-.06,h+2.05,z-.958,z+.958][i])))
      throw Error('Changed site-nav wall '+index)
    const {floor,deck}=threshold(surface,x,z,h)
    const sources:{page:string;chunk:number;sourceFace:number}[]=[]
    const slab=h-.02
    const footprint:[number,number][]=[]
    for(let j=-6;j<=6;j++)for(let k=0;k<5;k++){
      const q=z+j*.1
      footprint.push([deck.at(q)+.005+(floor.at(q)-deck.at(q)-.01)*k/4,q])
    }
    for(const ref of pages.near(x,z,1)){
      if(ref.level)continue
      for(const block of pages.blocks(ref)){
        const {position,fragment,chunk,part:[count,u,v,w,step]}=block
        const p=position.slice()
        surface.layers?.elevation?.adjust(ref.page,fragment,p)
        surface.layers?.cuts?.render(ref.page,chunk,fragment,p)
        for(let i=0;i<count;i++){
          const j=i*9
          const ax=u+p[j]*step,bx=u+p[j+3]*step,cx=u+p[j+6]*step
          if(Math.max(ax,bx,cx)<x-.62||Math.min(ax,bx,cx)>x+.62)continue
          const az=w+p[j+2]*step,bz=w+p[j+5]*step,cz=w+p[j+8]*step
          if(Math.max(az,bz,cz)<z-.64||Math.min(az,bz,cz)>z+.64)continue
          const low=v+Math.min(p[j+1],p[j+4],p[j+7])*step,high=v+Math.max(p[j+1],p[j+4],p[j+7])*step
          if(high>h+.06&&low<h+1.8)throw Error('Rendered object blocks '+index+' at '+ref.page+'/'+chunk+'/'+i)
          if(Math.abs(high-slab)>.001||Math.abs(low-slab)>.001)continue
          const d=(bz-az)*(cx-ax)-(bx-ax)*(cz-az)
          if(d<1e-6)continue
          const before=footprint.length
          for(let m=footprint.length-1;m>=0;m--){
            const [xx,zz]=footprint[m]
            const r=((zz-az)*(cx-ax)-(xx-ax)*(cz-az))/d,s=((bz-az)*(xx-ax)-(bx-ax)*(zz-az))/d
            if(r>=-1e-6&&s>=-1e-6&&r+s<=1.000001)footprint.splice(m,1)
          }
          if(footprint.length<before)sources.push({page:ref.page,chunk,sourceFace:i})
        }
      }
    }
    if(footprint.length)throw Error('Unverified structural slab '+index)
    const point=(edge:Edge,q:number):Vec=>[edge.at(q),slab,q]
    const a=point(floor,z+.6),b=point(floor,z-.6),c=point(deck,z-.6),d=point(deck,z+.6)
    return {index,id,start,faces:12,bounds,centre:[x,h,z],sources,
      floor:[floor.id,floor.face],deck:[deck.id,deck.face],triangles:[[a,b,c],[a,c,d]]}
  })
}
