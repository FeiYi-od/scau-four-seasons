// SPDX-License-Identifier: MIT
// A view of signed street fixtures for the middle distance. The index is
// the only extra upload. Every corner, colour and normal belongs to a real
// source vertex. The fine and reduced views never draw at the same time.
import * as T from 'three'
import type {Atlas} from '../content/surface'
import type {Entity} from '../content/schema'

type Span={first:number;end:number;stone:boolean}
type Page=Map<number,Span[]>
type Signed=(page:string,chunk:number,first:number,n:number,stone:boolean)=>boolean
export function registeredFixtures(signed:Signed,atlas:Atlas,entities:Entity[]){
  const byPage=new Map<string,Page>()
  if(!atlas.fragments)return byPage
  const kinds=new Map<string,boolean>()
  for(const e of entities)if(e.tags?.includes('fixture')&&e.body?.shape==='lathe'){
    if(e.tags.includes('stone'))kinds.set(e.id,true)
    else if(e.tags.includes('planter'))kinds.set(e.id,false)
  }
  for(const [id,ranges] of Object.entries(atlas.fragments)){
    const page:Page=new Map()
    for(const [chunk,first,n,host] of ranges){
      const stone=kinds.get(host)
      if(stone===undefined||!signed(id,chunk,first,n,stone))continue
      let spans=page.get(chunk)
      if(!spans)page.set(chunk,spans=[])
      spans.push({first,end:first+n,stone})
    }
    if(page.size)byPage.set(id,page)
  }
  return byPage
}

function indices(p:Int16Array,ink:Uint8Array,spans:Span[]){
  const out=new Uint16Array(p.length/3)
  let n=0
  function tri(i:number,j:number,k:number){
    out[n++]=i
    out[n++]=j
    out[n++]=k
  }
  function same(i:number,j:number){
    return p[3*i]===p[3*j]&&p[3*i+1]===p[3*j+1]&&p[3*i+2]===p[3*j+2]
  }
  function globe(first:number){
    // The source has 48 sides, 21 strips of quads, then a polar fan.
    // Join pairs of sides with the same paint. Keep the exact boundaries
    // of the striped collar at rings 8 and 13, and the foot at ring 0.
    const rings=[0,2,5,8,13,16,19,21]
    for(let i=0;i<48;i+=2){
      for(let j=1;j<rings.length;j++){
        const bottom=3*(first+96*rings[j-1]+2*i)
        const top=3*(first+96*(rings[j]-1)+2*i)
        tri(bottom,bottom+7,top+8)
        tri(bottom,top+8,top+5)
      }
      const pole=3*(first+96*21+i)
      tri(pole,pole+4,pole+2)
    }
  }
  function soil(i:number){
    const k=i*12
    return ink[k]===53&&ink[k+1]===41&&ink[k+2]===34&&ink[k+3]===19
  }
  function sector(f:number,end:number,whole:boolean){
    // Every whole planter sector ends in its own soil triangle. An intact
    // run is 13 quads and a soil face per side. WSP cuts some of these in
    // half. A cut sector keeps every vertex including its boundary.
    if(f+81>end||!soil(f+26)||!soil(f+53)||!soil(f+80))return false
    for(let j=0;j<26;j+=2){
      const v=3*(f+j)
      if(!same(v+1,v+81)||!same(v+82,v+162))return false
    }
    // A whole vessel may skip subpixel fillets. Preserve all vertical
    // stations if a neighbouring chunk can still be at full resolution.
    const rings=whole?[0,2,3,4,6,7,8,10,11,13]:[0,1,2,3,4,5,6,7,8,9,10,11,12,13]
    for(let j=1;j<rings.length;j++){
      const bottom=3*f+6*rings[j-1],top=3*f+6*(rings[j]-1)
      tri(bottom,bottom+163,top+164)
      tri(bottom,top+164,top+5)
    }
    const soilStart=3*(f+26)
    tri(soilStart,soilStart+163,soilStart+2)
    return true
  }
  function frond(v:number){
    return same(v+2,v+3)&&same(v+1,v+4)&&same(v+2,v+6)&&
      same(v+5,v+7)&&same(v+8,v+9)&&same(v+5,v+10)
  }
  function stem(v:number){
    return ink[4*v]===48&&ink[4*v+1]===68&&ink[4*v+2]===32&&
      ink[4*v+12]===54&&ink[4*v+13]===77&&ink[4*v+14]===35&&
      same(v,v+3)&&same(v+2,v+4)
  }
  let last=0
  for(const {first,end,stone} of spans.sort((a,b)=>a.first-b.first)){
    if(first<last||first>=end||end*9>p.length)throw Error('Invalid fixture strip')
    last=end
    if(stone&&end-first===2064){
      globe(first)
      continue
    }
    for(let i=first;i<end;){
      const v=3*i
      if(ink[4*v+3]===19){
        if(sector(i,end,end-first===972)){i+=81;continue}
      }else if(i+4<=end&&frond(v)){
        // Join the tips of each four- or five-petal corolla. Only
        // adjacent petals rooted at the same node can form a fan.
        if(ink[4*v]>ink[4*v+1]){
          let j=i+4
          while(j+4<=end&&same(v,j*3)&&frond(j*3))j+=4
          if(j>=i+12){
            for(let h=i+4;h<j-4;h+=4)tri(v+11,h*3+11,h*3+23)
            i=j
            continue
          }
        }
        // Keep the original root, outer sides and tip so a gap never
        // opens between an individual leaf and its stem in silhouette.
        tri(v,v+1,v+8)
        tri(v+1,v+11,v+8)
        i+=4
        continue
      }else if(i+4<=end&&stem(v)&&stem(v+6)){
        tri(v,v+1,v+2)
        i+=4
        continue
      }
      tri(v,v+1,v+2)
      i++
    }
  }
  return out.slice(0,n)
}

// Ground strips keep entire surveyed triangles. Street fixtures can also
// join corners across adjacent faces. Their picking addresses differ.
export type DistanceSource=Span[]|Uint16Array
export class FixtureDistance{
  readonly index:T.BufferAttribute
  readonly geometry=new T.BufferGeometry()
  readonly count:number
  readonly bytes:number
  uploaded=false
  private readonly original:T.BufferGeometry
  constructor(private mesh:T.Mesh,spans:DistanceSource,foot?:T.BufferGeometry){
    const g=this.original=mesh.geometry
    const p=g.getAttribute('position').array,ink=g.getAttribute('ink').array
    if(!(p instanceof Int16Array)||!(ink instanceof Uint8Array)||p.length/3>65535)
      throw Error('Unsupported fixture geometry')
    for(const [key,a] of Object.entries(g.attributes))this.geometry.setAttribute(key,a)
    this.geometry.boundingBox=g.boundingBox
    this.geometry.boundingSphere=g.boundingSphere
    const whole=spans instanceof Uint16Array
    this.index=new T.BufferAttribute(whole?spans:indices(p,ink,spans),1)
    this.geometry.setIndex(this.index)
    if(whole&&!g.userData.sourceCorners)this.geometry.userData.wholeFaces=true
    else this.geometry.userData.sourceCorners=true
    this.count=this.index.count/3+(foot?foot.getAttribute('position').count/3:0)
    this.bytes=this.index.array.byteLength
  }
  get active(){return this.mesh.geometry===this.geometry}
  select(d:number,range:number,shown:boolean){
    this.mesh.geometry=d>range+(!this.active&&shown?2:0)?this.geometry:this.original
  }
  dispose(){
    this.original.dispose()
    this.geometry.dispose()
  }
}
