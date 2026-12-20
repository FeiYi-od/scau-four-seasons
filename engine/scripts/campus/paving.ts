// SPDX-License-Identifier: MIT
// A build-time spatial join. The original paving and the planted surface
// can arrive in either order, on different pages or different detail bands.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {readSpatialAsset} from '../../src/content/compileAtlas'
import {surfaceFor,unpack,type Page} from '../../src/content/surface'
import {decodeFragment,type Fragment} from '../../src/view/pageGeometry'
import {alignJoints} from '../../src/view/joints'
import {drape,allowance} from '../../src/view/botany/ground'

type XZ=[number,number]
type Face={points:XZ[];base:number;dx:number;dz:number}
type Owner=Face&{tag:number;source:string}
const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,surface=surfaceFor(def)!
const {header,data}=unpack<{pages:Page[]}>(readSpatialAsset(atlas.geometry))
const index=new Map<number,Owner[]>(),proof:unknown[]=[]
const pages:Record<string,Record<number,number[]>>={}
// RGB + kind. distant67.py Parking.terrain() deliberately blends both
// sides of the edge. The R78 pavement.js surface offsets are positive.
const worn=0x5b564e00,asphalt=0x72757505,walk=0xcfbfac00
// Campus track infield foundation and three lane rubbers. These are
// the signed survey's packed sRGB tags, not a particular pitch location.
// The foundation sits under both the run-off and the painted grass bands.
const track=new Set([0xab574600,0xbb584200,0xc6634b00,0xaf493700])
const owners=[worn,asphalt,walk,...track]
const seen=new Map<number,number>()

function triangle(p:Int16Array,i:number,part:Fragment,tolerance=.2):Face|undefined{
  const [,x,y,z,s]=part
  const u=s*(p[i+3]-p[i]),v=s*(p[i+5]-p[i+2]),h=s*(p[i+4]-p[i+1])
  const a=s*(p[i+6]-p[i]),b=s*(p[i+8]-p[i+2]),c=s*(p[i+7]-p[i+1])
  const det=u*b-a*v
  if(det>=-.004||det< -200)return
  const dx=(h*b-c*v)/det,dz=(u*c-a*h)/det
  if(dx*dx+dz*dz>.235)return
  const base=y+s*p[i+1],ox=x+s*p[i],oz=z+s*p[i+2]
  if(Math.abs(base+(h+c)/3-surface.height(ox+(u+a)/3,oz+(v+b)/3))>tolerance)return
  return {base,dx,dz,points:[[ox,oz],[ox+u,oz+v],[ox+a,oz+b]]}
}
function bins(f:Face){
  const [[a,b],[c,d],[e,h]]=f.points,ids:number[]=[]
  for(let i=Math.floor(Math.min(a,c,e)/8);i<=Math.floor(Math.max(a,c,e)/8);i++)
    for(let j=Math.floor(Math.min(b,d,h)/8);j<=Math.floor(Math.max(b,d,h)/8);j++)ids.push(i*65536+j)
  return ids
}
function height(f:Face,x:number,z:number){
  return f.base+f.dx*(x-f.points[0][0])+f.dz*(z-f.points[0][1])
}

// Clip in plan. The difference of the two heights is affine, so its
// area-weighted mean over this patch equals its value at the centroid.
function overlap(f:Face,g:Face){
  let polygon=f.points
  for(let i=0;i<3;i++){
    const [x,z]=g.points[i],[x1,z1]=g.points[(i+1)%3]
    const next:XZ[]=[]
    for(let j=0;j<polygon.length;j++){
      const [a,b]=polygon[j],[u,v]=polygon[(j+1)%polygon.length]
      const sideA=(a-x)*(z1-z)-(b-z)*(x1-x),sideB=(u-x)*(z1-z)-(v-z)*(x1-x)
      if(sideA>=0)next.push([a,b])
      if((sideA>=0)!==(sideB>=0)){
        const t=sideA/(sideA-sideB)
        next.push([a+t*(u-a),b+t*(v-b)])
      }
    }
    if(next.length<3)return
    polygon=next
  }
  const [a,b]=polygon[0]
  let sum=0,x=0,z=0
  for(let i=1;i+1<polygon.length;i++){
    const [p,q]=polygon[i],[u,v]=polygon[i+1]
    const twice=Math.abs((p-a)*(v-b)-(q-b)*(u-a))
    sum+=twice;x+=(p+u+a)*twice;z+=(q+v+b)*twice
  }
  if(sum>.002)return {x:x/(3*sum),z:z/(3*sum),area:sum/2}
}
function inspect(page:string,chunk:number,part:Fragment,p:Int16Array,ink:Uint8Array,budget:number){
  const raw=p.slice()
  const fitted=drape(surface,p,ink,part[1],part[2],part[3],part[4],budget)
  for(let i=0;i<part[0];i++){
    if(![4,7].includes(ink[i*12+3]))continue
    const k=9*i
    if(![1,4,7].some(j=>p[k+j]>raw[k+j]))continue
    // Do not suppress planted roots. Compare like-for-like triangles only.
    if(![0,2,3,5,6,8].every(j=>p[k+j]===raw[k+j]))continue
    const near=triangle(raw,k,part),soil=near??triangle(raw,k,part,.4),raised=triangle(p,k,part)
    if(!soil||!raised)continue
    const candidates=new Set<Owner>()
    for(const bin of bins(soil))for(const v of index.get(bin)??[])candidates.add(v)
    for(const cover of candidates){
      const cut=overlap(soil,cover)
      if(!cut)continue
      const {x,z}=cut,y=height(cover,x,z)
      const first=y-height(soil,x,z),last=y-height(raised,x,z)
      if(track.has(cover.tag)){
        // Test the whole fan against the authored foundation, including
        // its rim. Centroids alone miss narrow strips. A lane may clear
        // the interpolated ground by only 5 mm before depth quantisation.
        if(first<.012||first>.36||last>=first)continue
      }else{
        if(!near||first>=.13||first<=-.035)continue
        if(cover.tag!==worn&&(first<=.002||last>=-.001))continue
      }
      const row=pages[page]??={}
      ;(row[chunk]??=[]).push(i)
      proof.push({page,chunk,face:i,tag:cover.tag.toString(16),source:cover.source,...cut,first,last})
      break
    }
  }
  return fitted.added
}

for(const find of [true,false]){
  let offset=0
  for(const [band,,,count,,,,,,,size,hash] of header.pages){
    const beg=offset
    offset+=size
    if(!find&&band!==0)continue
    const {header:parts,data:bytes}=unpack<Fragment[]>(gunzipSync(data.subarray(beg,offset)))
    let at=0,budget=allowance(count)
    for(const [chunk,part] of parts.entries()){
      const [n,x,y,z,s,m]=part
      if(m!==0){at+=n*(m>=2?27:22);continue}
      const stream=decodeFragment(bytes,at,part)
      let item=stream.next()
      while(!item.done)item=stream.next()
      const {position:p,ink}=item.value
      assert(ink instanceof Uint8Array)
      at=item.value.at
      alignJoints(surface.shape.joins,p,x,y,z,s)
      if(!find){budget-=inspect(hash,chunk,part,p,ink,budget);continue}
      for(let i=0;i<n;i++){
        const a=12*i,tag=(ink[a]*65536+ink[a+1]*256+ink[a+2])*256+ink[a+3]
        if(!owners.includes(tag))continue
        const face=triangle(p,9*i,part)
        if(!face)continue
        seen.set(tag,(seen.get(tag)??0)+1)
        const owner={...face,tag,source:[hash,chunk,i].join('/')}
        for(const bin of bins(face)){
          if(!index.has(bin))index.set(bin,[])
          index.get(bin)!.push(owner)
        }
      }
    }
    assert.equal(at,bytes.byteLength)
  }
}
assert.equal(seen.get(worn),107*45*2,'Review the full authored parking mesh')
const table={geometry:atlas.geometry.sha256,contact:atlas.contact.sha256,pages}
const path='src/view/botany/paving.json',result=JSON.stringify(table)+'\n'
if(process.env.QA_OUT){
  mkdirSync(process.env.QA_OUT,{recursive:true})
  writeFileSync(process.env.QA_OUT+'/paving.json',result)
  writeFileSync(process.env.QA_OUT+'/overlap.json',JSON.stringify(proof,null,2))
}
if(process.argv.includes('--write'))writeFileSync(path,result)
else assert.equal(result,readFileSync(path,'utf8'),'Inspect the overlay proof before regenerating')
console.log('Paving coverage',proof.length,'triangles in',Object.keys(pages).length,'terrain pages')
