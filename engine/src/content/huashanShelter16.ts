// SPDX-License-Identifier: MIT
import type {Point as P} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'

// Steel frame at the back of the shared court, video 2 at 02:23.
const x0=-1105.78,z0=-507.58,span=9.96,depth=2.52
const point=(u:number,v:number,h:number):P=>[x0-v,3.46+h,z0+u]
const uprights=[.10,4.98,9.86].flatMap(u=>[.13,depth-.13].map(v=>[u,v]))
export const courtScooters=[.83,1.93,3.04,4.11,5.83,7.02,9.06].map((u,i)=>{
  const a=[.13,-.06,.04,-.11,.09,.15,-.14][i]+(i===2||i===4?0:Math.PI)
  const c=Math.cos(a),s=Math.sin(a)
  const vector=(x:number,z:number,y:number):P=>[-s*x-c*z,y,c*x-s*z]
  const at=(x:number,z:number,y:number):P=>point(u+c*x-s*z,1.34+.055*(i%3)+c*z+s*x,y-.003)
  return {at,vector}
})
type Frame=(x:number,z:number,y:number)=>P
export function courtShelterHulls(hull:(id:string,f:Frame,w:number,d:number,h:number)=>void){
  courtScooters.forEach(({at},i)=>hull('hs16-cycle-'+i,at,.3,.721,1.08))
  uprights.forEach(([u,v],i)=>hull('hs16-steel-'+i,(x,z,h)=>point(u+x,v+z,h),.05,.05,2.38))
}
export function courtShelter(m:Lot){
  const steel=0xdfded5,grey=0xa9aba6
  const roof=(u:number,v:number,off=0)=>point(u,v,2.315+.066*v+off)
  const prior=m.finishKind
  m.finishKind=105
  for(const [u,v] of uprights){
    const d=u<1?1:-1
    m.box(point(u,v,1.14+.033*v),.084,2.28+.066*v,.084,steel)
    m.box(point(u,v,.046),.172,.092,.172,grey)
    m.beam(roof(u,v,-.71),roof(u+.735*d,v,-.09),.048,.062,steel)
    if(u>4&&u<6)m.beam(roof(u,v,-.71),roof(u+.735,v,-.09),.048,.062,steel)
    m.beam(roof(u,v,-.67),roof(u,v+(v>1?-.7:.7),-.083),.054,.059,steel)
  }
  for(const v of [.13,depth-.13])m.beam(roof(0,v,-.076),roof(span,v,-.076),.084,.116,steel)
  for(let i=0;i<=12;i++){
    const u=i*span/12
    m.beam(roof(u,0,-.025),roof(u,depth,-.025),.042,.065,steel)
    if(i<12)m.beam(roof(u+span/24,0,.025),roof(u+span/24,depth,.025),span/12-.003,.044,i%2?0xbcbdb7:0xc5c6be)
  }
  for(const v of [0,depth])m.beam(roof(0,v,.012),roof(span,v,.012),.058,.109,0xeee9da)
  m.box(point(4.98,depth-.064,1.90),.075,.88,.76,0xe8e3d5)
  m.box(point(4.98,depth-.019,2.133),.02,.073,.63,0x9a422e)
  for(let i=0;i<4;i++)m.box(point(4.98,depth-.019,2.015-.096*i),.02,.018,.56,0x928b7c)
  m.finishKind=prior
}
