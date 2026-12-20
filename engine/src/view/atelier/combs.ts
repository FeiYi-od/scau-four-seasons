// SPDX-License-Identifier: MIT
// A comb is a group of tapered volumes in anatomical head space, in mm.
// X goes right in the front drawing. +Z is anterior. A tip may cross over
// the centre line. This keeps parting and gravity independent of face ID.
import type {Pin,Trace} from './tress'

export function metric(trace:Trace,source:number):Trace{
  const [cx,cy,cz,px]=[[412,329,954,2.17],[397,310,965,2.11],[382,339,948,2.22],[370,310,962,2.07]][source]
  return (pins,seed,bias)=>trace(pins.map(([x,y,z,w,h])=>[cx+x*px,cy-y*px,cz-z*px,w*px,h*px]),seed,bias)
}

/** Back and sides are combed as a family. Each row records the leading
 * and trailing rail of the cut. Intermediate locks start close together,
 * fan over the crown, then turn back under the jaw or rest on the jacket. */
export function mantle(lock:Trace,long:boolean){
  const spacing=[-1.12,-1.016,-.913,-.779,-.666,-.559,-.453,-.318,-.182,-.05,.087,.205,.341,.462,.58,.711,.848,.962,1.08]
  function curve(i:number,u:number,outer:boolean,filament:boolean){
    const a=u*1.39
    const m=Math.abs(u),left=Math.max(-u,0)
    const wobble=Math.sin(i*2.706)
    const W=outer?1:0
    const stop=(long?105:0)*(1-.16*m)+wobble*(outer?10.8:4.8)
    // Side projection eases back around the ear so the lobe stays visible.
    const curl=(long?12:29)+7*wobble
    const shift=long?12:0
    const sections=[
      // y, half breadth, back, behind ear, drift, tangential & radial radius
      [92,13,-86,-45,.04,2,2],
      [117-12*m,41,-112,-46,.086,12,10],
      [108-30*m,70,-145,-51,.115,16,13],
      [81-41*m,88,-162,-60,.16,18,15],
      [45-37*m,94,-177,-68,.16,19,15],
      [8-22*m,99,-182,-78,.067,20,16],
      [-32-stop*.18,104+shift*.31,-180,-78,-.041,19,16],
      [-66-stop*.41,100+shift*.66,-168-shift,-72-shift,-.09,18.5,14],
      [-89-stop*.66,91+shift,-149-shift*2,-65-shift*1.5,-.021,15,12],
      [-102-stop*.87,81+shift*1.95,-131-shift*3,-56-shift*2.5,.07,10,8],
      [-108-stop,69+shift*2.73,-115-shift*4,-41-shift*2.8,.126,4.7,4.1],
      [-108.4-stop,69+shift*2.9,-108-shift*4,-40-shift*2.8,.158,0,0]
    ]
    const p:Pin[]=sections.map(([h,w,back,side,t,b,d],j)=>{
      const s=j/(sections.length-1)
      const flow=Math.sin(Math.PI*s)
      const bend=outer?.175:.063
      const k=a+t*(1.13-m*.72)+bend*Math.sin(u*3.41+i*.27+5.48*s)*flow+
        (.13*wobble+.14*Math.cos(4.8*u+2.4*s))*s**3
      const outside=W*Math.sin(Math.PI*s)**.5
      const sin=Math.sin(k),cos=Math.cos(k)
      const x=sin*(w+4.92*outside+left*2.52)+24*(1-s)**5-5*(1-s)**1.2+
        (wobble*2.61-4*left)*Math.sin(Math.PI*s)
      const y=h+outside*8.18*Math.cos(s*2.34)-5*(1-m)*Math.sin(Math.PI*s)+7*m**2*s**7
      const z=side+(back-side)*cos-(10+4*wobble)*outside*cos+3*wobble*Math.sin(4*s)
      const f=(1+.157*Math.sin(7.1*i))*(outer?.85:1)
      const shrink=.968-.147*s**4-.031*left
      return [x*shrink,y,z,filament?b*.059:f*(outer?1.37:1.03)*b,filament?d*.054:f*d*(outer?.83:.97)]
    })
    if(m>.87){
      const f=Math.min(1,(m-.87)/.17)
      for(let j=6;j<p.length;j++){
        const s=(j-6)/5,t=s*s
        const pt=p[j]
        pt[0]-=(u<0?-1:1)*f*(s*curl*.24+t*6)
        pt[1]+=t*9.3*f
        pt[2]+=f*(long?-8*t:5.3*s)
      }
    }
    if(outer){
      const T=p[p.length-1],B=p[p.length-2]
      T[0]+=8.3*wobble;T[1]-=2*wobble;T[2]+=5*wobble
      B[0]+=wobble*4.1
    }
    if(filament){
      for(let j=2;j<p.length;j++){
        const pt=p[j],s=Math.sin(Math.PI*(j-2)/(p.length-3))
        pt[0]+=9.3*s*Math.sin(a);pt[2]-=9*s*Math.cos(a)
      }
    }
    lock(p,.873*i,-.16)
  }
  for(let i=0;i<spacing.length;i++)curve(i,spacing[i],false,false)
  for(const [i,u] of [-1.06,-.91,-.73,-.52,-.287,-.083,.17,.413,.617,.825,1.039].entries())
    curve(41+i,u,true,false)
  for(const [i,u]of [-.998,-.72,-.523,.44,.75,.942].entries())curve(86+i,u,true,true)
}

// The parting is a continuous S curve: broad turn below the crown,
// small independent wisps at the temples, finer locks over the helix.
export function parting(lock:Trace,long:boolean){
  const E=long?72:0
  const left:Pin[]=[
    [21,58,15,3,2],[15,82,37,12,9],[-3,89.8,43,14,8.6],
    [-23,77,43.1,14,8.9],[-42,48,37,16.7,8.97],
    [-66,23,24,15.7,9.4],[-86,5,4.7,14,10.4],[-105,-12,-17,12,9],
    [-113,-35-E*.45,-35,9,7],[-105,-54-E*.72,-52,6,4],[-88,-67-E,-58,0,0]]
  lock(left,2.5,.63)
  const second:Pin[]=[
    [26,68,9,2,2],[14,100,26,16,11],[-13,105,34,21,14],
    [-39,85,31,22,13],[-67,49,18,21,12],[-91,25,-.5,16,11],
    [-107,5,-18,11,7],[-116,-12,-35,5,4],[-115,-35,-55,0,0]]
  lock(second,4.05,.46)
  lock([[24,71,-4,4,3],[16,106,15,14,10],[-11,120,18,19,14],[-48,106,17,22,14],
    [-80,68,2,23,14],[-100,27,-23,21,13],[-107,-21,-50,18,12],
    [-104,-60-E*.55,-71,16,10],[-82,-94-E*.95,-84,10,7],
    [-64,-98-E,-69,0,0]],6.17,.221)
  for(const [i,z] of [-4,-27,-51,-80].entries()){
    const f=i/3
    lock([[25-23*f,99,-34-48*f,3,1],[1-26*f,124-8*f,z,17,11],
      [-34-17*f,118-9*f,z+5,20,14],[-70-5*f,87-8*f,z,20,14],
      [-94+5*f,39-5*f,z-18,18,11],[-104+9*f,0,z-31,16,11],
      [-103+15*f,-44-E*.36,z-49,14,10],[-88+11*f,-83-E*.8,z-57,9,6],
      [-58+17*f,-99-E,z-48,0,0]],.92*i-1.17,.15)
  }
  // Short side of the part lifts off the temple and recedes behind the ear.
  lock([[20,66,14,2,1],[31,80,33,11,8],[49,75,32,13,9],[61,55,20,15,9],
    [71,32,3,12,8],[76,14,-23,9,6],[76,9,-48,5,4],[72,9,-67,0,0]],1.02,.47)
  for(let i=0;i<4;i++){
    const f=i/3
    lock([[18,69+38*f,5-77*f,2,2],[33,91+17*f,14-82*f,14,9],
      [57,87-1*f,13-86*f,16,11],[75,67-8*f,-2-88*f,16,10],
      [83+6*f,39-10*f,-28-76*f,16,10],[88+4*f,15-27*f,-62-62*f,13,9],
      [82+11*f,6-53*f,-88-52*f,11,8],[76,0-86*f,-111-42*f,0,0]],4.11+i*.66,.14)
  }
  // A fine lower neighbour completes each temple; it is not part of the brow.
  for(const s of [-1,1]){
    const at=(path:Pin[],seed:number,bias=0)=>lock(path.map(([x,y,z,w,d])=>[s*x,y,z,w,d]),seed+s*1.67,bias)
    at([[47,46,-5,3,2],[59,44,7,8,5],[68,19,-11,9,6],[71,5,-32,7,4],
      [71,-8,-46,4,3],[70,-22,-49,2.1,1.7],[65,-35,-51,0,0]],3.5,.41)
    at([[53,45,15,1,1],[65,22,3,2.3,1.6],[70,0,-16,2,1.5],[71,-20,-37,1.2,1.1],
      [70,-33,-54,.65,.47],[68,-45,-61,0,0]],1.76,.6)
  }
  lock([[18,66,19,.8,.7],[6,77,37,3.6,2.1],[-8,67,42,4.21,2.9],[-27,35,39,3.5,2.31],
    [-52,9,24,2.88,1.9],[-71,-9,6,2.26,1.51],[-82,-26,-12,1.68,1.24],
    [-84,-49,-18,1.05,.76],[-77,-63,-22,0,0]],2.33,.62)
  lock([[9,79,35,1,.6],[-12,63,44,1,.78],[-36,26,38,.95,.54],
    [-57,6,24,.8,.61],[-72,-9,3,.69,.42],[-83,-35,-7,0,0]],2.8,.67)
  lock([[-30,101,29,.62,.65],[-67,71,25,1.7,1.03],[-94,40,15,1.95,1.33],[-116,14,-2,1.29,.78],
    [-121,-8,-21,1.1,.71],[-114,-31,-35,0,0]],6.16,.5)
  lock([[19,73,38,.54,.58],[41,81,41,1.42,1.1],[62,65,29,1.27,.97],[73,37,14,.94,.83],[72,19,4,0,0]],3.1,.53)
}
