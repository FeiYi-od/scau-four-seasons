// SPDX-License-Identifier: MIT
import {endPoint,westEnds,westPier13} from '../content/huashanLake'
import type {Lot} from './xiyuanWest'

export const galleryCourses=[
  [0,.075,.13,0x67645a],[.075,.29,.239,0xf2eee4],[.29,.371,.267,0x62716a],
  [.371,.47,.273,0xd3d5ca],[.47,.557,.299,0xf2eee4],[.557,.602,.287,0xc0c0ae]
] as const

// Extend the end of the existing No.13 west slab out to its plinth.
// Work in metres along the original 0.003-rad bearing. The fixed panes,
// rails, tile bands and soffits share the same four storey datums.
export function westGable(m:Lot){
  const e=westEnds[0],w=e.width
  const p=(s:number,y:number,d=.06)=>endPoint(e,s,y,d)
  const brick=0xc49583,tile=0xf2eee4
  const sill=1.96,head=4.04,l=4.24,r=12.666
  function band(a:number,b:number,y:number,h:number,d:number,ink:number,k=106){
    m.quad(p(a,y,d),p(b,y,d),p(b,h,d),p(a,h,d),ink,k)
  }
  function side(s:number,a:number,b:number,y:number,h:number,ink:number,k=106){
    m.quad(p(s,y,a),p(s,h,a),p(s,h,b),p(s,y,b),ink,k)
  }
  function slab(a:number,b:number,d:number,v:number,y:number,ink:number){
    m.quad(p(a,y,d),p(b,y,d),p(b,y,v),p(a,y,v),ink,105)
  }
  m.finishKind=105
  // A201–203. The balcony overlooks the open tree bed. Only the
  // recessed facade continues to the ground, clear of the turning kerb.
  band(westPier13,w,-4.23,-.767,.071,0x859696)
  side(westPier13,.138,-5.08,-3.55,-.767,0x859696)
  side(westPier13,.138,-5.08,-.767,15.16,tile)
  band(westPier13,w,-.77,15.18,.034,brick)
  for(const [a,b]of [[3.11,l],[r,w+.039]]){
    for(const [lo,hi,finish]of [[-2.16,4.25,.213],[4.24,15.2,.127]]){
      band(a,b,lo,hi,finish,tile)
      side(a,finish,-.061,lo,hi,0xe1e0d6)
      side(b,finish,-.061,lo,hi,0xe2dfd6)
    }
  }
  side(w+.016,.05,-5.1,-3.38,-.77,0x738582)
  side(w+.016,.05,-5.10,-.77,4.19,brick)
  side(w+.024,.14,-.81,-1.33,15.18,tile)
  side(w+.003,-.77,-5.04,4.16,15.18,0xb38372)
  band(l,r,sill-.025,head+.031,.078,0x282622,105)
  // Fixed bronze screening with thin mullions and a lower patterned grille.
  for(let j=0;j<6;j++){
    const a=l+(r-l)*j/6,b=l+(r-l)*(j+1)/6
    band(a+.021,b-.023,sill+.018,head-.021,.104,[0x6d654e,0x665c46,0x74684e][j%3],105)
    band(a+.02,b-.022,sill+.018,sill+.76,.111,0x46433a,105)
    m.pipe(p(a,sill,.142),p(a,head,.142),.029,0x282421,4)
    m.pipe(p(a+.032,sill+.05,.145),p(a+.032,head,.145),.014,0xbab198,4)
    m.pipe(p((a+b)/2,sill+.84,.132),p((a+b)/2,head,.132),.012,0x978d73,4)
  }
  for(const h of [sill+.018,sill+.666,sill+.81,head])m.beam(p(l,h,.142),p(r,h,.142),.077,.052,0x292726)
  const unit=(r-l)/14
  for(let j=0;j<14;j++){
    const a=l+unit*j
    m.pipe(p(a,sill,.181),p(a,sill+.75,.181),.018,0x211f20,4)
    for(const y of [sill+.134,sill+.537])m.beam(p(a+.126,y,.187),p(a+unit-.126,y,.187),.039,.029,0x25211e)
    for(const s of [a+.126,a+unit-.126])m.pipe(p(s,sill+.134,.187),p(s,sill+.537,.187),.017,0x25211e,4)
  }
  m.beam(p(l,sill+.811,.186),p(r,sill+.811,.186),.051,.044,0x918478)
  m.beam(p(l,sill-.032,.134),p(r,sill-.032,.134),.156,.064,0x805245)
  m.pipe(p(w-.36,-.89,.269),p(w-.36,4.26,.269),.029,0x2a2722)
  m.box(p(w-.36,1.19,.28),.142,.48,.219,0x252523)
  for(let j=0;j<22;j++){
    const q=(angle:number)=>p(w-.36+Math.sin(angle)*.188,.52+Math.cos(angle)*.245,.302)
    m.pipe(q(j*Math.PI/11),q((j+1)*Math.PI/11),.025,0x211d1b,5)
  }
  // Curved open ends of the existing gallery. Horizontal rail tubes
  // continue back to the original walk instead of stopping at the tangent.
  const turn=(a:number,h:number,r=1.792)=>p(2.63+r*Math.sin(a),h,-.39+r*Math.cos(a))
  const steps=32
  for(let level=0;level<4;level++){
    const y=4.12+3.30*level
    const strips=galleryCourses
    for(const [a,b,d,col]of strips){
      band(4.14,w+.1,y+a,y+b,d,col)
      side(w+.11,d,-5.31,y+a,y+b,col)
      for(const side of [-1,1])m.beam(p(2.63+side*(1.52+d),y+(a+b)/2,-.39),
        p(2.63+side*(1.52+d),y+(a+b)/2,-5.17),.109,b-a,col)
    }
    slab(3.17,w+.068,.225,-5.15,y,0x76776e)
    slab(.91,4.36,-.388,-5.28,y,0x948e83)
    slab(.91,4.36,-.388,-5.28,y+.601,0xc9c3b5)
    for(let i=0;i<steps;i++){
      const a=(i/steps-.5)*Math.PI,b=((i+1)/steps-.5)*Math.PI
      for(const [lo,hi,d,col]of strips){
        const rad=1.52+d
        m.quad(turn(a,y+lo,rad),turn(b,y+lo,rad),turn(b,y+hi,rad),turn(a,y+hi,rad),col,106)
        m.quad(turn(a,y+hi,rad),turn(b,y+hi,rad),turn(b,y+hi,1.53),turn(a,y+hi,1.53),col,105)
      }
      m.tri(p(2.63,y,-.39),turn(a,y,1.65),turn(b,y,1.65),0x7c7a70,105)
      m.tri(p(2.63,y+.602,-.39),turn(b,y+.602),turn(a,y+.602),0xcccac1,105)
      if(level===3)continue
      if(i%4===0)m.pipe(turn(a,y+.53,1.748),turn(a,y+1.603,1.748),.029,0xaba99a)
      for(const h of [.78,1.042,1.296,1.59]){
        m.pipe(turn(a,y+h,1.74),turn(b,y+h,1.74),h>1.5?.036:.021,0xc3c2b8,6)
        if(!i)m.pipe(p(.89,y+h,-.39),p(.89,y+h,-5.29),h>1.5?.036:.021,0xc3c2b8,6)
      }
    }
    if(level<3){
      side(3.88,-1.55,-5.32,y+.59,y+3.38,0x9d7466)
      for(let k=1;k<6;k++)m.pipe(p(.89,y+.54,-.39-k*.866),p(.89,y+1.59,-.39-k*.866),.029,0xa2a296)
    }
  }
  slab(3.18,w,.08,-5.13,15.178,0x9f9185)
}
