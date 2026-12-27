// SPDX-License-Identifier: MIT
import * as T from 'three'
import {SAND_PIT} from '../../systems/sand'
import {sandRim} from '../../systems/sandRim'
import {random,Shape,type XYZ} from './shape'

// Offsets from the centre of the long jump in qilinstand/stadium/build.py.
const {width,length}=SAND_PIT,w=width/2,l=length/2
const {left,right,front,back,start,end,deck,rimX,rimZ,lipY,capY,capAt,slopeAt}=sandRim
const lines=[-1.22,0,1.22],halfLine=.045/2

/** One static batch. Lane paint and take-off boards share edges with the
 * red rubber, so that the far end never flickers between painted layers. */
export function jumpStrip(){
  const strip=new Shape(),red=0xbc493c,white=0xe6e4d9,black=0x414748
  function quad(a:XYZ,b:XYZ,c:XYZ,d:XYZ,tint:number){
    const n=strip.count
    for(const p of [a,b,c,d])strip.point(...p,tint)
    strip.quad(n,n+1,n+2,n+3)
  }
  const floor=(a:number,b:number,u:number,v:number,tint=red)=>
    quad([a,deck,u],[a,deck,v],[b,deck,v],[b,deck,u],tint)
  floor(left,lines[0]-halfLine,start,front)
  floor(lines[2]+halfLine,right,start,front)
  for(const x of lines)floor(x-halfLine,x+halfLine,start,front,white)
  // Two independent lanes. Only the right lane has a second, distant board.
  for(let i=0;i<2;i++){
    const a=lines[i]+halfLine,b=lines[i+1]-halfLine
    let z=start
    for(const d of i===0?[2]:[8,2]){
      const center=front-d
      floor(a,b,z,center-.135)
      floor(a,b,center-.135,center-.10,black)
      floor(a,b,center-.10,center+.10,0xf6f3e8)
      z=center+.10
    }
    floor(a,b,z,front)
  }
  floor(left,-w-rimX,front,back)
  floor(w+rimX,right,front,back)
  floor(left,right,back,end)

  const rect=(x:number,X:number,z:number,Z:number,y:number):XYZ[]=>
    [[x,y,z],[x,y,Z],[X,y,Z],[X,y,z]]
  const join=(a:XYZ[],b:XYZ[],tint:number,paint=false)=>{
    for(let i=0;i<3;i++)quad(a[i],b[i],b[i+1],a[i+1],tint)
    // Split only the approach-facing edge. Every new vertex lies on its
    // original ring, including the tapered return and bevel at the sand.
    let inner=a[0],outer=b[0]
    function across(x:number,color:number){
      const u:XYZ=[x,inner[1],inner[2]],v:XYZ=[x,outer[1],outer[2]]
      quad(u,v,outer,inner,color)
      inner=u;outer=v
    }
    if(paint)for(const x of lines){
      across(x-halfLine,x===lines[0]?tint:red)
      across(x+halfLine,white)
    }
    quad(a[3],b[3],outer,inner,tint)
  }
  join(rect(left,right,start,end,deck),rect(left,right,start,end,-.092),0x843934)
  // Recess the inner return below the deepest possible impression. Taper
  // the outer 17/14 cm strips to meet the approach, including all corners.
  const ring=(r:number,y:number)=>rect(-w-rimX*r,w+rimX*r,-l-rimZ*r,l+rimZ*r,y)
  const base=ring(0,-.06),lip=ring(0,lipY),cap=ring(capAt,capY),edge=ring(slopeAt,capY)
  join(base,lip,0x262a2b,true)
  join(lip,cap,0x56595a,true)
  join(cap,edge,black,true)
  join(edge,ring(1,deck),0x363b3c,true)

  // Scattered grains cling to the lip, thickest at the approach. Keep
  // them outside the moving grid so they never float over a footprint.
  const rng=random(3602),minerals=[0xd3b284,0xe7c28b,0xb69060,0x9b7657,0xfbdeac]
  for(let i=0;i<1750;i++){
    const north=i<1080,side=i%3!==0&&!north
    const across=rng()-.5,sign=north||rng()<.5?-1:1
    const r=capAt+.04+(.92-capAt)*rng()**2
    const x=side?sign*(w+r*rimX):across*width
    const z=side?across*length:sign*(l+r*rimZ)
    const y=capY+Math.min(0,(slopeAt-r)/(1-slopeAt))*(capY-deck)
    const size=.001+rng()**2*.004
    strip.face([x-size,y+.0003,z],[x,y+.6*size,z+size],[x+size,y+.0003,z-size],minerals[i%5])
  }
  const geometry=strip.geometry()
  const p=geometry.getAttribute('position'),uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
  for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+p.getY(i))*2,(p.getY(i)-p.getZ(i))*2)
  geometry.setAttribute('uv',uv)
  return geometry
}
