// SPDX-License-Identifier: MIT
import type {Atlas} from '../../content/surface'
import type {Fragment} from '../pageGeometry'
import plan from './inlays.json'

type Frame={frame:number[];joints?:number[];returns?:number[][];lines?:number[][];cheek?:number[]}
const pieces:Record<string,Record<number,Frame>>=plan.pieces
const fronts=plan.fronts.map(([h,x,z,u,v])=>{
  const length=Math.hypot(u-x,v-z)
  return {h:h/1000,x:x/1000,z:z/1000,u:u/1000,v:v/1000,nx:(z-v)/length,nz:(u-x)/length}
})

/** The high-detail faces and their substrate live on different WSP pages
 * and grids. Work from the measured substrate, even if the other LOD isn't
 * resident. Nothing is appended; colours and the original face IDs survive. */
export function seatInlays(atlas:Pick<Atlas,'geometry'|'layers'>,page:string,chunk:number,fragment:number,
    part:Fragment,p:Int16Array,ink:Uint8Array){
  if((page==='71e29a91ebbbfa2b'&&chunk===15||page==='f840a0ae77a85e24'&&chunk===48)&&
    atlas.geometry.sha256===plan.geometry&&atlas.layers?.some(l=>l.path==='campus/sitefit.bin.gz'&&l.sha256===plan.sitefit))
    abutCourt(chunk,fragment,part,p,ink)
  const item=pieces[page]?.[chunk]
  if(!item||atlas.geometry.sha256!==plan.geometry)return
  const {frame,joints,returns,lines,cheek}=item
  const supporting=lines?'roadbed':'sitefit'
  if(!atlas.layers?.some(l=>l.path==='campus/'+supporting+'.bin.gz'&&l.sha256===plan[supporting]))return
  const [n,x,y,z,q,material]=part
  if(material!==0||frame[0]!==fragment||frame[1]!==n||p.length<n*9||ink.length<n*12)
    throw Error('Stale inlay frame '+page+'/'+chunk)
  if(joints){
    // The three flights have 33 steps over 5 m. Restore the authored
    // 1 mm joints and 1.4 mm tile seams relative to each quantised step.
    // One positive lattice step is the smallest representable relief.
    for(let r=0;r<joints.length;r+=2)for(let i=joints[r];i<joints[r+1];i++){
      const a=i*9,k=i*12,shade=ink[k]*65536+ink[k+1]*256+ink[k+2]
      const riser=shade===0x675f52,nose=shade===0x837c6f
      const h=y+q*Math.max(p[a+1],p[a+4],p[a+7])+(riser?.02:0)
      const edge=fronts[Math.round((h-fronts[0].h)*33/5)]
      if(!edge||Math.abs(h-edge.h)>(nose?.025:.003)||ink[k+3]!==0||!riser&&!nose&&shade!==0x918779&&shade!==0x8c8679)
        throw Error('Stale step detail')
      if(nose){
        // The 24 mm metal nosing starts 22 mm below the lip. Its outer
        // face projects 0.5 mm beyond a 2 mm grid. Round out on the
        // dominant axis, using the same corners on all three LODs.
        for(let j=a;j<a+9;j+=3){
          const dx=x+q*p[j]-edge.x,dz=z+q*p[j+2]-edge.z
          if(dx*edge.nx+dz*edge.nz>-.006){
            const left=dx<(edge.u-edge.x)/2
            p[j]=Math.round(((left?edge.x:edge.u)-x)/q)
            p[j+2]=Math.round(((left?edge.z:edge.v)+.002-z)/q)
          }
          p[j+1]=Math.round((edge.h-y+(y+p[j+1]*q<edge.h-.01?-.022:.002))/q)
        }
      }else if(riser){
        for(let j=a;j<a+9;j+=3){
          const distance=(x+q*p[j]-edge.x)*edge.nx+(z+q*p[j+2]-edge.z)*edge.nz
          const shift=(.001-distance)/q
          p[j]+=Math.round(edge.nx*shift)
          p[j+2]+=Math.round(edge.nz*shift)
        }
      }else{
        const height=Math.round((edge.h-y)/q)+Math.max(1,Math.round((shade===0x918779?.001:.0014)/q))
        p[a+1]=p[a+4]=p[a+7]=height
      }
    }
  }
  if(returns)for(const [id,u,v,r,s] of returns){
    // The underside of the tile occupies the concrete's top exactly.
    // Fold that internal face into the authored outer lip of the tile.
    const a=9*Math.abs(id),base=p[a+1],top=base+Math.round(.022/q)
    if(ink[12*Math.abs(id)+3]!==86||Math.abs(y+base*q-6.62)>1e-6)throw Error('Stale porch tile')
    p.set(id>0?[u,base,v,r,base,s,r,top,s]:[u,base,v,r,top,s,u,top,v],a)
  }
  if(lines)for(const [i,a,b,c] of lines){
    const k=12*i,j=9*i
    if(ink[k]!==237||ink[k+1]!==236||ink[k+2]!==224||ink[k+3]!==0)throw Error('Stale crossing stripe')
    p[j+1]=a;p[j+4]=b;p[j+7]=c
  }
  if(cheek){
    // Stop the granite at the measured corner of the landing. Check both
    // triangles before editing the shared inner edge; leave the nose intact.
    const [first,ax,az,bx,bz,lo,hi,cx,cz]=cheek
    for(let j=0;j<6;j++){
      const k=first*3+j,a=3*k,i=4*k,inner=j===1||j===2||j===4
      if(p[a]!== (inner?bx:ax)||p[a+1]!== (j===2||j>=4?hi:lo)||p[a+2]!== (inner?bz:az)||
        ink[i]!==161||ink[i+1]!==159||ink[i+2]!==151||ink[i+3]!==40)throw Error('Stale granite end')
    }
    for(const j of [1,2,4]){
      const a=9*first+3*j
      p[a]=cx;p[a+2]=cz
    }
  }
}

// Grass at the west end of Xiyuan dining court. Both finer layers have
// copies of the same end. Keep their shared edge on the actual L0 vertices
// of eae1f3c59df19bc3/19/299, including the high corner shared with 301.
function abutCourt(chunk:number,fragment:number,part:Fragment,p:Int16Array,ink:Uint8Array){
  const coarse=chunk===15
  const frame=coarse?[1780,-1192,0,-424,.0005,0]:[1753,-1190,-1,-421,.0005,0]
  const rows=coarse?[
    [[2943,2946,2950,2952],[1400,-6544,10999],[1400,-6544,11000]],
    [[2948,2959],[1200,-6564,10598],[1200,-6380,10600]],
  ]:[[[42,47],[-2600,-4544,4999],[-2600,-4544,5000]]]
  if(fragment!==(coarse?8041:54186)||frame.some((v,i)=>part[i]!==v))throw Error('Stale Xiyuan bank frame')
  for(const [corners,from] of rows)for(const id of corners)
    if(from.some((v,j)=>p[id*3+j]!==v)||[153,183,97,4].some((v,j)=>ink[id*4+j]!==v))
      throw Error('Stale Xiyuan bank corner')
  for(const [corners,,to] of rows)for(const id of corners)p.set(to,id*3)
}
