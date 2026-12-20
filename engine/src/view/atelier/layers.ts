// SPDX-License-Identifier: MIT
import type {Pin,Trace} from './tress'
import {ramp} from './surface'

// One fitted scalp family may carry several independent outer cuts. All
// added guides are in skull space (mm) and follow the same shape and LOD
// passes as the original traced locks.
export const layers={
  brush:'fade',perm:'crop',bowl:'fringe',shag:'curtain',
  page:'bob',cascade:'silk',twists:'knot',chignon:'knot',
  ivy:'fade',side:'fade',comma:'part',feather:'crop',
  ribbon:'knot',twintail:'knot',hime:'long',earbob:'pixie'
} as const
export type Layer=keyof typeof layers
type Knot=(center:[number,number,number],size:[number,number,number],phase:number,tag?:number)=>void

function canopy(lock:Trace){
  // Both temple volumes begin under the crown. The back of each lock
  // overlaps its neighbour through the transition to the lower mantle.
  for(const s of [-1,1])for(let i=0;i<10;i++){
    const t=i/9,v=Math.sin(2.8*i+.7*s),a=Math.sin(Math.PI*t)
    lock([[s*4,90,-48,1,1],[s*9,115+6*a,4-91*t,11,8],
      [s*24,118+7*a+v,6-119*t,15,9],[s*49,105+9*a-12*t,1-139*t,16,10],
      [s*(68+12*a),84+6*v,-9-135*t,17,11],[s*(77+12*a),54+7*v,-19-125*t,16,9],
      [s*(80+11*a),19+9*v,-28-114*t,14,8],[s*(76+9*a),-16+9*v,-46-88*t,7,4],
      [s*(72+6*a),-42+10*v,-58-65*t,0,0]],i+1.74*s)
  }
}
function bangs(lock:Trace,short:boolean,skirt=false){
  if(skirt)canopy(lock)
  const n=short?13:15
  for(let j=0;j<n;j++){
    const a=j/(n-1)*2-1,k=j*3.43,q=Math.cos(k),b=Math.abs(a)
    const end=(short?39:26)-b**3*(short?13:7)+q*(short?4:2.7)+2.3*Math.sin(j*.91)
    const hair:Pin[]=[
      [a*17,111,-43,2,2],[a*34,(skirt?125:128)-b*14,-20,15,8],
      [a*50,114-b*19,19-b*23,15,11],[a*62,77-b*14,36-b*b*33,13,9],
      [a*64+q*(short?5:2.3),52-10*b,43-b*b*34,10,6],
      [a*64+q*3,end+9,40-33*b*b,7.4,3],[a*63+q*4,end+2,39-34*b*b,3.8,1.6],
      [a*62+q*4,end-2,37-35*b*b,0,0]]
    lock(hair,k,.4)
    if(j%2===0)lock(hair.map(([x,y,z,w,d],i)=>[x+3,y-i*.93,z+4,w*.15,d*.15]),k+.93,.6)
  }
}

function swept(lock:Trace){
  for(let j=0;j<15;j++){
    const t=j/14*2-1,a=Math.abs(t),wave=Math.sin(j*2.78)
    const y=wave*4-a*26-12
    const x=t*59
    lock([[x*.71,58-a*13,2-12*a,3,3],[x*.9,81-a*19,22-23*a,10,7],
      [x,117+y,20-19*a,13,10],[x+6,133+y,-5-20*a,16,11],
      [x+9,140+y,-47-18*a,15,12],[x+6,133+y,-88,13,10],
      [x+3,101+y,-128+a*21,9,6],[x-4,69+y,-155+a*28,0,0]],j*1.3,.13)
  }
  for(const s of [-1,1])for(let j=0;j<5;j++){
    const y=9*j,x=52+y*.073
    lock([[s*50,y+21,-24,1,1],[s*x,y+36,-6,10,5],[s*(x+7),y+42,-35,12,6],
      [s*(x+9),y+36,-68,11,6],[s*(x+10),y+19,-103,9,6],[s*(x-4),y+4,-133,0,0]],j+.67*s)
  }
}

function curls(lock:Trace){
  for(let k=0;k<4;k++)for(let j=0;j<10;j++){
    const q=1.5*k+2.93*j,u=(j-4.5)/4.5,side=Math.abs(u),a=Math.sin(q)
    const x=u*(65-k*3)+a*4,y=92+Math.sin(.92*k)*34-24*side**2+a*6,z=17-k*39-side**2*22
    const s=j%2?1:-1
    lock([[.76*x,y-21,z-36,3,2],[x-7*s,y+2,z-17,14,11],[x-11*s,y+12,z-5,14,10],
      [x+3*s,y+17,z+9,14,11],[x+11*s,y+6,z+17,12,8],
      [x+7*s,y-11,z+21,8,6],[x-3*s,y-14,z+20,5,3],[x-8*s,y-10,z+17,0,0]],q,.47)
  }
  for(let j=-5;j<=5;j++){
    const x=11*j,t=Math.abs(j/5),z=41-23*t*t,y=39-18*t*t+6*Math.sin(j*4.3)
    lock([[x,95,-6,3,2],[x-11,91-t*9,z-11,11,7],[x-7,74-t*12,z,14,10],
      [x+6,66-t*14,z+3,12,8],[x+9,y+11,z+2,9,5],[x,y,z-5,4,2],[x-6,y+3,z-9,0,0]],j*.97)
  }
}

function nape(lock:Trace){
  for(const s of [-1,1])for(let j=0;j<=7;j++){
    const a=j/7,t=Math.cos(j*3.4),x=s*(45+25*a)
    lock([[s*38,67,-68,3,2],[x*.91,61,-131+43*a,12,8],[x*1.18,29,-143+49*a,17,10],
      [x*1.16+t*5,-19,-145+47*a,14,10],[x*1.09,-54,-150+39*a,12,8],
      [x*1.13,-83-9*t,-155+35*a,8,5],[x*1.24,-95-12*t,-160+27*a,0,0]],j+.7*s)
  }
}

function coils(lock:Trace,knot:Knot,twin:boolean){
  for(const s of twin?[-1,1]:[0]){
    const x=s*64,y=twin?99:-59,z=twin?-105:-162
    knot([x,y,z],twin?[33,32,32]:[42,31,33],3.1*s)
    for(let j=0;j<10;j++){
      const a=j*.628
      const h:Pin[]=[]
      for(let k=0;k<8;k++){
        const f=k/7,t=a+1.94*f,r=36*Math.sin(f*Math.PI),w=Math.sin(f*Math.PI)*12
        h.push([x+r*Math.cos(t),y+r*Math.sin(t)*.96,z+32-68*f,w,w*.66])
      }
      lock(h,j+s*.87,.31)
    }
  }
}

export function addLayer(style:Layer,lock:Trace,knot:Knot){
  switch(style){
    case 'ivy':case 'side':case 'comma':case 'feather':return front(lock,style)
    case 'ribbon':case 'twintail':return ribbons(lock,knot,style==='twintail')
    case 'hime':sideLocks(lock,true);return bangs(lock,false,true)
    case 'earbob':return sideLocks(lock,false)
    case 'brush':return swept(lock)
    case 'perm':return curls(lock)
    case 'bowl':return bangs(lock,true)
    case 'shag':return nape(lock)
    case 'page':return bangs(lock,false,true)
    case 'twists':coils(lock,knot,true);return bangs(lock,false)
    case 'chignon':return coils(lock,knot,false)
  }
}

// Curl the lower lengths in layers. The outer tips lift independently,
// leaving the scalp, hairline and part unchanged.
export function cascade(lock:Trace):Trace{
  return (path,seed=0,bias)=>lock(path.map(([x,y,z,w,r])=>{
    const t=ramp(y,44,-102),a=y*.047+seed*.58
    return [x+Math.sign(x)*t*(13+12*Math.cos(a)),y+7*t*Math.sin(a),z+t*(12*Math.sin(a)-5),w*(1+t*.19),r] as Pin
  }),seed,bias)
}

// Guide construction stays in millimetres. A swept fringe is attached
// under the crown, and can be fitted to both front and temporal guides.
function front(lock:Trace,shape:'ivy'|'side'|'comma'|'feather'){
  const short=shape==='ivy'||shape==='side'
  if(short)for(const side of [-1,1])for(let i=0;i<6;i++){
    const t=.22+i*.154,v=Math.sin(2.17*i+side),x=side*(57-6*t+1.44*v)
    lock([[x*.83,28+45*t,-12,1,1],[x,23+47*t+1.7*v,-11+15*t,8,4],
      [x*1.16,31+53*t+2*v,-31+19*t,13,4],[x*1.19,43+48*t+v,-62+23*t,14,4.5],
      [x*1.11,38+49*t,-109+24*t,12,4],[x*.86,22+57*t,-124+9*t,7,3],
      [x*.54,2+60*t,-139,0,0]],side+i,.08)
  }
  for(let i=0;i<16;i++){
    const u=i/15,a=2*u-1,b=Math.abs(a),k=i*2.478,r=Math.sin(k),q=Math.cos(k)
    const x=59*a,fall=8*r
    if(shape==='ivy'){
      const h=27*a*a
      lock([[x*.78,65-h,3-10*b,1,1],[x*.97,73-h,21-19*b*b,8,5],
        [x+4,85-h+2*r,30-24*b*b,10,7],[x+10,107-h+3*q,12-26*b*b,12,8],
        [x+13,121-h+3*r,-21-17*b,13,7],[x+12,124-h+2*q,-58,13,7],
        [x+6,110-h,-94,11,7],[x-4,83-h+fall,-123+14*b,0,0]],k)
    }else if(shape==='side'){
      const v=Math.sin(u*Math.PI),z=105*u
      lock([[33,66+16*v,-10-z,2,1],[33,84+33*v-6*u,15-z,10,7],
        [17,88+44*v+2*q,31-z,13,8],[-14,80+51*v+2*r,35-z,14,9],
        [-46-5*v,70+41*v,24-z,15,9],[-62-5*v,58+30*v,3-z,11,7],
        [-70+17*u*u,50+21*v+4*q,-28-z,9,6],[-66+39*u*u,24+20*v+fall,-63-.79*z,0,0]],k,.12)
      if(i%2===0)lock([[30,65,-8-z,2,1],[37,85+23*v,12-z,8,5],
        [52,80+15*v,12-z,13,8],[65,61+12*v,-5-z,12,6],
        [71-20*u*u,53+9*v,-31-z,7,4],[71-34*u*u,31,-60-z*.8,0,0]],-k)
    }else if(shape==='comma'){
      const s=i<10?-1:1,t=i<10?i/10:(15-i)/6
      lock([[14,80,-30,2,1],[6+18*s,104+16*t,2-20*t,14,9],
        [12+s*(32+13*t),91+10*t,31-17*t,15,9],[15+s*(46+12*t),63+13*t,35-31*t,13,8],
        [11+s*(43+20*t),41+8*q,36-35*t*t,11,7],[13+s*(29+38*t),30+6*q,34-44*t,6,3],
        [15+s*(18+47*t),36+fall,31-59*t,0,0]],k,.4)
    }else{
      lock([[x*.46,93,-46,3,1],[x*.56,125-b*11,-48,16,10],[x*.89+10,137+fall-b*26,-19-7*b,14,10],
        [x+17*q,112+fall-b*25,20-b*23,14,9],[x+12*r,85-25*b,35-25*b,12,7],
        [x*1.1+4*q,54+fall-b*14,42-32*b*b,8,6],[x*1.07-3,35+fall-b*13,36-33*b*b,4,2],
        [x+4*r,27+fall-b*11,25-32*b*b,0,0]],k,.23)
    }
  }
}

// Keep the gathering point under the elastic. The two side volumes feed a
// shared nape knot or split behind the ears, without a bob underneath.
export function fasten(lock:Trace,cut:'ribbon'|'chignon'|'twintail'){
  const twins=cut==='twintail'
  for(const s of [-1,1]){
    const x=twins?s*77:0,y=twins?-3:-54,z=twins?-106:-158
    for(let j=0;j<12;j++){
      const u=j/11,t=Math.cos(u*1.57),b=1-t,r=Math.sin(3.1*j+s)
      lock([[s*(4+48*u),60-34*b,4-12*b,1,1],
        [s*(9+53*u),84-46*b-5*t+1.7*r,9-23*b,11,5],
        [s*(8+66*u),102-55*b+1.7*r,5-28*b,14,9],
        [s*(9+78*u),128-83*b+1.8*r,-37-9*b,16,9],
        [s*(9+81*u),128-94*b,-85,16,10],
        [s*(9+73*u),100-85*b,-139+20*b,16,10],
        [s*(10+48*u)+x*.27,49-49*b,-174+36*b,17,9],
        [s*(8+19*u)+x*.64,y*.61+10*t,-176+32*b+(twins?25:0),12,8],
        [x,y+r,z,7,6],[x*.92,y-4,z+10,0,0]],j+5*s)
    }
    // A shallow asymmetric part sweeps across the radial roots. Let a
    // few strands turn forward independently in front of each ear.
    for(let j=0;j<6;j++){
      const u=j*.2,v=Math.cos(j*2.7+.7*s)
      const c=twins?3:cut==='ribbon'?17:-11,k=twins?8:0
      lock([[c,68,-24-42*u,1,1],
        [c*.86+s*(7+5*u),79+46*u,31-53*u,12,8],
        [.46*c+s*(31+10*u),68+52*u+v,39-60*u,15,10],
        [s*54,59+49*u-k,34-48*u,14,9],
        [s*(66+5*u),45+38*u-k+3*v,11-49*u,13,9],
        [s*(75+8*u),28+29*u,-14-48*u,11,8],
        [s*75,19+18*u,-42-39*u,6,4],
        [s*74,12+8*u,-62-32*u,0,0]],2.7*s+.58*j,.16)
    }
    if((cut==='ribbon'&&s===-1)||twins)for(let j=0;j<(twins?2:4);j++){
      const x=twins?3:17,t=j/(twins?2:4),span=twins?1:1.48
      lock([[x,75,-3,1,1],[x+s*3,79,27,5,4],[x+s*(10+10*t)*span,67,42,6-t*3,4],
        [x+s*(15+17*t)*span,49+9*t,47-8*t,4.8-t*3,3],[x+s*(25+16*t)*span,33+7*t,43-13*t,2.8-t*2,1.6],
        [x+s*(40+12*t)*span,20+4*t,36-22*t,1,.6],[x+s*(45+9*t)*span,14-6*t,26-24*t,0,0]],j+s*.49,.4)
    }
    for(let j=0;j<3;j++){
      lock([[s*33,72,-5,1,1],[s*48,79,17,7,6],[s*(59+2*j),60,20-9*j,7,4],
        [s*(67+2*j),31,16-10*j,6,4],[s*(64+3*j),4,6-12*j,4,2],
        [s*(63+4*j),-13-j*8,-5-15*j,1.8,1],[s*(68+3*j),-20-j*11,-7-17*j,0,0]],s*1.2+j,.4)
    }
  }
}

// A sparse secondary strand follows its parent lock. It fades back into
// the mass at both ends. Only the portrait mesh carries these fine strands.
export function details(lock:Trace,source:number,loose=0):Trace{
  const [cx,cy,cz,px]=[[412,329,954,2.17],[397,310,965,2.11],[382,339,948,2.22],[370,310,962,2.07]][source]
  let order=0,count=0
  return (pins,seed,bias)=>{
    lock(pins,seed,bias)
    if(count>=7||pins.length<5||Math.max(...pins.map(p=>p[3]))<14||++order%4!==2)return
    const phase=(seed??order)+1.334*(++count)
    lock(pins.map(([x,y,z,,r],i):Pin=>{
      const u=i/(pins.length-1),lift=Math.sin(Math.PI*u),w=.63*px*lift
      const a=x-cx,b=y-cy+10*px,c=z-cz-67*px
      // The first three controls define the position and tangent at
      // the root of the Catmull-Rom spline. Never slide them off the scalp.
      const relaxed=i<3?0:loose
      const d=lift*(.99*r+(3.2+2.53*relaxed)*px)/Math.max(1,Math.hypot(a,b,c))
      return [x+a*d+(3.6+2.1*relaxed)*px*lift*Math.sin(6*u+phase),y+b*d+1.8*px*lift*Math.cos(phase+4*u),z+c*d,w*.84,w*.55]
    }),phase,bias)
  }
}

function ribbons(lock:Trace,knot:Knot,twins:boolean){
  for(const s of twins?[-1,1]:[0]){
    const x=s*77,y=twins?-3:-54,z=twins?-106:-158
    knot([x,y,z],[15,14,14],s*2,6)
    for(let j=0;j<12;j++){
      const t=j*2.4,u=Math.cos(t),v=Math.sin(t),q=twins?1:0
      lock([[x*.92,y+14,z+15,2,1],[x,y,z,6,5],
        [x+u*14+s*10,y-27,z-14+13*v,11,10],
        [x+u*18+s*20,y-65,z-20-17*q+17*v,13,10],
        [x+u*19+s*23+6,y-103,z-35-21*q+15*v,11,9],
        [x+u*14+s*16+3,y-133+7*u,z-37-33*q+12*v,7,5],
        [x+s*18+14*u,y-153+14*u,z-44-42*q+8*v,0,0]],t+s*.5,-.46)
    }
  }
}

function sideLocks(lock:Trace,straight:boolean){
  for(const s of [-1,1]){
    for(let j=0;j<8;j++){
      const r=Math.sin(2.18*j+.6*s),t=j/8
      const x=65+14*t,h=straight?68+24*t+5*r:33+9*t+3*r
      lock([[s*26,68,-29,1,2],[s*45,97,1-43*t,13,8],[s*68,77,10-36*t,13,8],
        [s*x,43,7-40*t,12,7],[s*(x+3),2,4-45*t,11,7],
        [s*(x+4+3*r),-h+16,8-56*t+3*r,10,6],[s*(x+1+4*r),-h+3*r,7-59*t,5,3],
        [s*(x-3),-h-11+3*r,4-60*t,0,0]],s+t,.52)
    }
  }
}
