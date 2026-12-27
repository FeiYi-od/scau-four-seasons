// SPDX-License-Identifier: MIT
import {stairMove} from './xiyuanStair'

type P=[number,number,number]
type Shell={
  quad(a:P,b:P,c:P,d:P,ink:number,k?:number):void
  pipe(a:P,b:P,r:number,ink:number,sides?:number,cap?:boolean):void
}

// Exact 36-chord return of the second-storey landing, from the published
// structural mesh. Preserve the upper contact surface, guard and all piers.
const rim=[
  [-1120.510,-433.2205],[-1120.375,-433.0825],[-1120.237,-432.9395],[-1120.097,-432.7915],
  [-1119.956,-432.6385],[-1119.816,-432.482],[-1119.675,-432.3205],[-1119.5355,-432.156],
  [-1119.3955,-431.9895],[-1119.259,-431.818],[-1119.124,-431.6445],[-1118.992,-431.47],
  [-1118.863,-431.2915],[-1118.737,-431.1115],[-1118.6155,-430.93],[-1118.499,-430.7465],
  [-1118.3885,-430.5635],[-1118.2825,-430.3785],[-1118.1845,-430.1935],[-1118.0905,-430.0065],
  [-1118.006,-429.8215],[-1117.928,-429.6365],[-1117.859,-429.4535],[-1117.799,-429.27],
  [-1117.7485,-429.087],[-1117.707,-428.907],[-1117.676,-428.7285],[-1117.656,-428.5505],
  [-1117.647,-428.377],[-1117.65,-428.2055],[-1117.6655,-428.036],[-1117.693,-427.871],
  [-1117.7345,-427.7095],[-1117.79,-427.55],[-1117.8605,-427.397],[-1117.945,-427.247],
  [-1118.0445,-427.101]
]

// Only the bottom row of the existing curtain changes. The upper row is
// shared with the original paving. Do this before applying stairMove.
export function landingPanel(x:number,y:number,z:number,band:number,rgb:number,kind:number){
  return band===1&&rgb===0xf2eee4&&kind===0&&
    x>=-1120.53&&x<=-1117.63&&z>=-433.25&&z<=-427.07&&Math.abs(y+2.877)<.004
}

// East window apron on the original circular curtain. It meets the end
// piers above the fan without changing the opening or its collision.
function windowApron(m:Shell){
  const a0=24.02*Math.PI/180,a1=46.19*Math.PI/180,r=35.20302
  const p=(a:number,y:number,d:number):P=>[
    -1146.86883+(r+d)*Math.sin(a),y,-456.40072+(r+d)*Math.cos(a)]
  const band=(a:number,b:number,y:number,h:number,d:number,color:number,k=106)=>{
    m.quad(p(a,y,d),p(b,y,d),p(b,h,d),p(a,h,d),color,k)
  }
  const row=(a:number,b:number,h:number,d:number,e:number,c:number)=>{
    m.quad(p(a,h,d),p(b,h,d),p(b,h,e),p(a,h,e),c,105)
  }
  for(let i=0;i<72;i++){
    const a=a0+(a1-a0)*i/72,b=a0+(a1-a0)*(i+1)/72
    band(a,b,1.022,1.166,.089,0x746458)
    row(a,b,1.022,.089,-.186,0x8c8072)
    band(a,b,1.166,2.194,.061,0xeee1ce)
    for(let j=1;j<12;j++){
      const h=1.166+j*1.028/12
      band(a,b,h-.004,h+.004,.065,0xbfae99,105)
    }
    for(let j=0;j<2;j++){
      const s=a+(b-a)*.5*j
      band(s,s+.00019,1.166,2.194,.065,0xc2b29e,105)
    }
    row(a,b,1.166,.093,.044,0xd9c9b6)
    band(a,b,2.194,2.262,.094,0xdfd3c2)
    row(a,b,2.194,.095,.051,0xbbae9c)
    band(a,b,2.262,2.802,.059,0xb5816d)
    for(const y of [2.376,2.48,2.584,2.688])band(a,b,y,y+.009,.063,0x956854,105)
    band(a,b,2.802,2.897,.12,0x5a5146,105)
    row(a,b,2.802,.132,.04,0x493e36)
    band(a,b,2.897,3.079,.076,0x776955)
    band(a,b,3.079,3.14,.095,0x393a36,105)
    if(i%8!==4)continue
    const s=(a+b)*.5
    m.pipe(p(s,2.617,.05),p(s,2.617,.245),.028,0x534e47,6)
    band(s-.0034,s+.0034,2.477,2.694,.249,0x504f48,105)
    band(s-.0025,s+.0025,2.504,2.653,.257,0xddcaa3,105)
    row(s-.0034,s+.0034,2.477,.252,.089,0x49453e)
    for(const d of [-.0034,.0034]){
      m.quad(p(s+d,2.477,.096),p(s+d,2.477,.252),
        p(s+d,2.694,.252),p(s+d,2.694,.096),0x4e493f,105)
    }
  }
}

export function landingGallery(m:Shell){
  windowApron(m)
  const curve=rim.map(([x,z])=>stairMove(x,2.124,z))
  const p=(s:number,y:number,d=0):P=>{
    const i=Math.max(0,Math.min(35,Math.floor(s))),f=s-i
    const [x,z]=curve[i],[u,v]=curve[i+1]
    return [x+(u-x)*f+.94*d,y,z+(v-z)*f-.34*d]
  }
  const floor=-2.88,soffit=1.791,back=1.54
  const white=0xd1cabd,trim=0x998f7e,steel=0x929a95
  const ribbon=(i:number,y:number,h:number,d:number,ink:number,k=0)=>{
    m.quad(p(i,y,d),p(i+1,y,d),p(i+1,h,d),p(i,h,d),ink,k)
  }
  // A closed recess with a fully lined soffit, floor, back and returns.
  // Extend its edges a little beyond the old curtain to bury rounding seams.
  for(let i=0;i<36;i++){
    const j=i+1
    m.quad(p(i,soffit,-.018),p(i,soffit,back),p(j,soffit,back),p(j,soffit,-.018),0xbab1a2,0)
    m.quad(p(i,floor,-.024),p(j,floor,-.024),p(j,floor,back),p(i,floor,back),0x968a76,0)
    ribbon(i,floor,soffit,back,i<17?0x635d55:0x897f71,0)
    ribbon(i,1.747,1.803,-.012,trim)
    ribbon(i,-2.91,-2.73,-.006,0x887f73)
    ribbon(i,-2.73,-2.683,-.012,0xb2a896)
    if(i<17){
      ribbon(i,-2.674,.292,back-.025,0x343939)
      for(const h of [-2.388,-1.158,.234])ribbon(i,h,h+.046,back-.044,0x888580)
    }
    // The shaded brown masonry below the sloping flight is behind the
    // first line of bars. The thin lower edge is visible from the lake.
    if(i>=13){
      const lo=(t:number)=>Math.min(1.54,-1.72+.148*(t-13))
      const a=lo(i),b=lo(j),d=.292
      m.quad(p(i,a,d),p(j,b,d),p(j,soffit,d),p(i,soffit,d),0xa09688,104)
      m.quad(p(i,a,d),p(i,a,back),p(j,b,back),p(j,b,d),0x827565,0)
      m.quad(p(i,a-.095,d-.018),p(j,b-.095,d-.018),p(j,b+.015,d-.018),p(i,a+.015,d-.018),0xb6ad9f,0)
      m.quad(p(i,floor,back-.02),p(j,floor,back-.02),p(j,b,back-.02),p(i,a,back-.02),0x786e61,0)
      for(const h of [.068,.186])m.pipe(p(i,a+h,.241),p(j,b+h,.241),.023,0xc6c6bd,8)
      if(i%4===1)m.pipe(p(i,a,.241),p(i,a+.186,.241),.021,steel,7)
    }
  }
  const cap=(s:number,y:number,h:number,w:number,d:number,ink:number)=>{
    m.quad(p(s,y,w),p(s,h,w),p(s,h,d),p(s,y,d),ink,0)
  }
  cap(-.026,-2.91,1.82,-.018,back+.02,white)
  cap(36.026,-2.91,1.82,back+.02,-.018,white)
  cap(13,-1.72,soffit,.292,back,0x928675)
  // The grille follows the retained ground-floor barrier. No new opening
  // is advertised as a through route. Posts are picked out in pale metal.
  for(const i of [0,6,13,19,22,36]){
    m.pipe(p(i,-2.89,-.018),p(i,1.795,-.018),i===0||i===36?.072:.038,steel,8)
  }
  for(let i=0;i<22;i++){
    for(const h of [-2.644,-1.84,-1.035,-.23,.575]){
      m.pipe(p(i,h,-.023),p(i+1,h,-.023),h===.575?.03:.011,steel,6)
    }
    for(const f of [0,.5]){
      m.pipe(p(i+f,-2.692,-.016),p(i+f,.581,-.016),.0105,0xb0b1a7,6)
    }
  }
}
