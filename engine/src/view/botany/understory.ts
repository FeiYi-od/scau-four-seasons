// SPDX-License-Identifier: MIT
// Small repeatable landscape pieces. The authoring tool and in-game instance
// bands use identical metre coordinates, colour values and deterministic seeds.
import * as T from 'three'
import library from '../../content/landscape-kit.json'
import {covers} from '../../content/landscape'
type P=[number,number,number]
type V=[...P,number]
const tau=Math.PI*2,turn=2.39996322972865
const v=(p:P,t:number):V=>[...p,t]
function reach(p:P,a:number,r:number,h:number,w=0):P{
  return [p[0]+Math.cos(a)*r-Math.sin(a)*w,p[1]+h,p[2]+Math.sin(a)*r+Math.cos(a)*w]
}
function mix(a:P,b:P,t:number):P{
  return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2])]
}
function colour(hex:string):P{
  const n=Number.parseInt(hex,16)
  return [n>>16,n>>8&255,n&255]
}
export function groundcover(slot:number,compact=false){
  const spec=covers[slot]
  if(!spec||spec.slot!==slot)throw Error('Unknown groundcover')
  const shades=spec.palette.map(colour)
  const p:number[]=[],ink:number[]=[]
  const vertex=([x,y,z,h]:V)=>{
    p.push(x,y,z)
    const tone=h<0?(h===-1?[240,228,198]:[236,164,53]):
      h<.52?mix(shades[0],shades[1],h/.52):mix(shades[1],shades[2],Math.min(1.,(h-.52)/.48))
    ink.push(Math.round(tone[0]),Math.round(tone[1]),Math.round(tone[2]),93)
  }
  const tri=(a:V,b:V,c:V)=>{vertex(a);vertex(b);vertex(c)}
  let stage=(library.seed+slot*9619)>>>0
  const rand=()=>((stage=(Math.imul(1664525,stage)+1013904223)>>>0)/4294967296)
  // A blade follows an arched spine with a slight sideways curl. The
  // two margins fold away from its midrib, most strongly at the shoulder.
  function blade(base:P,a:number,r:number,h:number,w:number,bend:number,light:number,
    resolution:number,curve:number){
    const spine=(u:number)=>reach(base,a,r*u,h*u+bend*Math.sin(Math.PI*u),curve*u*u)
    let m=v(base,Math.max(0,light-.54)),l=m,j=m
    for(let i=1;i<=resolution;i++){
      const t=i/(resolution+1)
      const width=w*Math.pow(Math.sin(t*Math.PI),slot===1?.41:.81)*(1.-.16*t)
      const angle=a+t*curve*.44
      const c=spine(t),hue=light*(.4+.6*t)
      const left=v(reach(c,angle,0,-.38*width,width),hue*.86)
      const right=v(reach(c,angle,0,-.52*width,-width),hue*.91)
      const ridge=v(c,Math.min(1,hue+.089))
      if(compact||resolution===1){
        tri(l,left,right)
        if(i>1)tri(l,right,j)
      }else{
        tri(m,left,ridge);tri(m,ridge,right)
        if(i>1){tri(l,left,m);tri(m,right,j)}
      }
      l=left;j=right;m=ridge
    }
    const tip=v(spine(1),light)
    if(compact||resolution===1)tri(l,tip,j)
    else{tri(l,tip,m);tri(m,tip,j)}
  }
  const fan=(count:number)=>{
    for(let i=0;i<count;i++){
      const a=turn*i+rand()*.43,f=(i+.5)/count
      const b=reach([0,0,0],a,(.055+rand()*.094)*(1.-f*.56),-.023)
      const slender=slot===1,wide=slot===2
      const length=(.68-.51*f)*(.79+.32*rand())
      const y=(.092+f*(wide?.97:slender?.83:.54))*(.8+.35*rand())
      const width=(wide?.151:slender?.024:.057)*(.76+.44*rand())
      const lift=(wide?.424:slender?.26:.32)*(1.-f*.63)
      blade(b,a,length,y,width,lift,.48+rand()*.45,compact?(wide?2:1):slender?2:3,(rand()-.5)*.32)
    }
  }
  if(slot<3)fan(compact?[11,13,9][slot]:[16,22,14][slot])
  else if(slot===3){
    // Shaded inner mass plus individually turned new leaves. Compact band
    // keeps the silhouette, crown highlights and a few outer branches.
    const sides=compact?7:10
    const ring=(j:number,i:number):V=>{
      const a=(i+.25*j)*tau/sides
      const r=[.205,.444,.485,.388,.18][j]*(.9+.2*rand())
      return v(reach([0,0,0],a,r,[-.078,.124,.341,.527,.637][j]+.117*(rand()-.5)),
        j*.116+rand()*.188)
    }
    let prev:V[]=[]
    for(let j=0;j<5;j++){
      const row=Array.from({length:sides},(_,i)=>ring(j,i))
      for(let i=0;j&&i<sides;i++){
        const k=(i+1)%sides
        tri(prev[i],row[i],prev[k]);tri(row[i],row[k],prev[k])
        if(j===4)tri(row[i],v([.008,.69,-.012],.61),row[k])
      }
      prev=row
    }
    for(let i=0;i<(compact?12:74);i++){
      const a=i*turn,top=.08+rand()*.58
      const r=.38*Math.sqrt(Math.max(0,1.-Math.pow((top-.31)/.369,2)))
      const root=reach([0,top,0],a,r,0)
      const height=.036+rand()*.126
      const tone=.33+.48*top+rand()*.25
      blade(root,a+.95*(rand()-.5),.121+.083*rand(),height,.061,.028,tone,1,.032)
      if(!compact&&i%4===0)blade(root,a-.65,.135,height+.063,.052,.027,tone+.048,1,-.047)
    }
  }else if(slot===4){
    fan(compact?10:13)
    const petals=compact?4:6
    for(let i=0;i<(compact?3:7);i++){
      const a=turn*i,h=.472+.269*rand()
      const tip=reach([0,0,0],a,.19+rand()*.265,h)
      tri(v(reach([0,0,0],a,.097,0,.012),.19),v(reach([0,0,0],a,.097,0,-.012),.14),v(tip,.75))
      for(let j=0;j<petals;j++){
        const t=a+j*tau/petals
        const root=v(tip,-2)
        const a1=v(reach(tip,t,.069,.021,.029),-1),a2=v(reach(tip,t,.069,.021,-.029),-1)
        tri(root,a1,a2)
        if(!compact)tri(a1,v(reach(tip,t,.086,.037),-1),a2)
      }
    }
  }else{
    for(let j=0;j<(compact?6:9);j++){
      const a=turn*j,h=.22+.37*rand(),r=.42+rand()*.27
      const at=(s:number)=>reach([0,-.025,0],a,r*s,h*s+.26*Math.sin(s*Math.PI))
      const tone=.53+rand()*.32
      const n=compact?3:6
      for(let k=0;k<n;k++){
        const u=k/n,t=(k+1)/n
        const a1=v(reach(at(u),a,0,0,.015),tone*.6)
        const a2=v(reach(at(u),a,0,0,-.015),tone*.54)
        const b1=v(reach(at(t),a,0,0,.015),tone*.76)
        const b2=v(reach(at(t),a,0,0,-.015),tone*.74)
        tri(a1,b1,a2);tri(a2,b1,b2)
        for(const side of [-1,1]){
          const leaf=reach(at((u+t)*.5),a,.076,.027,side*(.15-.085*u))
          tri(v(at(u),tone*.56),v(leaf,tone),v(at(t),tone*.85))
        }
      }
    }
  }
  const result=new T.BufferGeometry()
  result.name=spec.id+(compact?'.light':'.near')
  result.setAttribute('position',new T.Float32BufferAttribute(p,3))
  result.setAttribute('ink',new T.Uint8BufferAttribute(ink,4,true))
  result.computeBoundingSphere()
  return result
}
