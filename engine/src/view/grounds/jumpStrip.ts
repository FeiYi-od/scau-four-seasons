// SPDX-License-Identifier: MIT
import * as T from 'three'
import {SAND_PIT} from '../../systems/sand'
import {sandRim} from '../../systems/sandRim'
import {random,Shape,type XYZ} from './shape'

// Offsets from the centre of the long jump in qilinstand/stadium/build.py.
const {width,length}=SAND_PIT,w=width/2,l=length/2
const {left,right,front,back,start,end,deck,rimX,rimZ,lipY,capY,capAt,slopeAt}=sandRim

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
  function lanes(u:number,v:number){
    let a=left
    for(const x of [-2.135,-.915,.305,1.525]){
      floor(a,x-.024,u,v)
      floor(x-.024,x+.024,u,v,white)
      a=x+.024
    }
    floor(a,right,u,v)
  }
  let z=start
  for(const d of [5.86,2.18]){
    const board=front-d
    lanes(z,board-.31)
    floor(left,-2.155,board-.31,board)
    floor(-2.155,1.545,board-.31,board-.23,black)
    floor(-2.155,1.545,board-.23,board,white)
    floor(1.545,right,board-.31,board)
    z=board
  }
  lanes(z,front)
  floor(left,-w-rimX,front,back)
  floor(w+rimX,right,front,back)
  floor(left,right,back,end)

  const rect=(x:number,X:number,z:number,Z:number,y:number):XYZ[]=>
    [[x,y,z],[x,y,Z],[X,y,Z],[X,y,z]]
  const join=(a:XYZ[],b:XYZ[],tint:number)=>{
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      quad(a[i],b[i],b[j],a[j],tint)
    }
  }
  join(rect(left,right,start,end,deck),rect(left,right,start,end,-.092),0x843934)
  // Recess the inner return below the deepest possible impression. Taper
  // the outer 17/14 cm strips to meet the approach, including all corners.
  const ring=(r:number,y:number)=>rect(-w-rimX*r,w+rimX*r,-l-rimZ*r,l+rimZ*r,y)
  const base=ring(0,-.06),lip=ring(0,lipY),cap=ring(capAt,capY),edge=ring(slopeAt,capY)
  join(base,lip,0x262a2b)
  join(lip,cap,0x56595a)
  join(cap,edge,black)
  join(edge,ring(1,deck),0x363b3c)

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
