// SPDX-License-Identifier: MIT
// West Lake stone arch. The original 613986242 deck, end fans, chains,
// rail posts, approaches and all of their existing contacts are retained.
import {onRoad} from '../content/huashanAvenue'
import type {Point as P} from '../content/xiyuanWest'
import type {Lot} from './xiyuanWest'

type Axis=ReturnType<typeof onRoad>
const up=(p:P,h:number):P=>[p[0],p[1]+h,p[2]]
const blend=(a:number)=>a<=0?0:a>=1?1:a*a*(3-2*a)

// The orange rescue ring on the flower side is visible from both banks.
// Its mounting and the knotted line sit entirely behind the edging.
function rescue(m:Lot,road:Axis){
  const anchor=road.at(112.805,3.152,2.136)
  const p=(u:number,y:number,d=0):P=>[
    anchor[0]+u*.687+d*.727,anchor[1]+y,anchor[2]-u*.727+d*.687]
  const ring=(i:number,r=.286,d=.019)=>p(r*Math.cos(i),r*Math.sin(i),d)
  m.pipe(p(0,-2.21,-.086),p(0,.354,-.086),.032,0x535755,9,true)
  m.pipe(p(0,.279,-.127),p(0,.279,.034),.019,0x737675,8,true)
  m.pipe(p(0,.246,-.13),p(0,.313,-.13),.026,0x5a605b,8,true)
  for(let i=0;i<36;i++){
    const a=i*Math.PI/18,b=(i+1)*Math.PI/18
    const ink=(i+1)%9<2?0xdbd5bf:i<17?0xc74a30:0xaa3520
    m.pipe(ring(a),ring(b),.066,ink,10)
    const cord=(k:number)=>ring(k,.348+.014*Math.sin(2*k)**2,.088)
    m.pipe(cord(a),cord(b),.008,0xc59965,6)
    if(i%9===0)m.pipe(ring(a,.243,.076),cord(a),.009,0xe7d4a4,6)
  }
  for(const d of [-.109,-.066]){
    m.beam(p(-.153,-.704,d),p(.153,-.704,d),.019,.396,0x475569)
    for(const h of [-.592,-.631,-.688,-.761,-.806])
      m.beam(p(-.108,h,d-.012),p(.108,h,d-.012),.004,.008,0xbbc3c4)
  }
  const loop=[p(.176,-.228,.09),p(.26,-.242,.1),p(.321,-.29,.11),
    p(.354,-.336,.104),p(.314,-.364,.1),p(.25,-.354,.095),p(.149,-.27,.09)]
  for(let i=1;i<loop.length;i++)m.pipe(loop[i-1],loop[i],.011,0xc48849,6)
}

// A narrow masonry apron joins the actual water polygon. Follow each
// sampled bank, with a short sealed return at the end of the coping.
// The gap between -1224 and -1217 is reserved for the original arch.
function southMasonry(m:Lot){
  const data=m.grade.surface
  const shore=[[-1254,-333],[-1231,-341.5],[-1218.3,-343.8],[-1208,-343.6],[-1172.9,-342.7]]
  const wet=(x:number)=>{
    const i=shore.findIndex(q=>q[0]>x)
    const [u,v]=shore[i-1],[s,t]=shore[i]
    return v+(t-v)*(x-u)/(s-u)
  }
  const ledge=(x:number,d:number,h=0):P=>{
    const z=wet(x)+d
    return [x,data.height(x,z)+h,z]
  }
  for(const [a,b] of [[-1251,-1224.15],[-1216.46,-1188.2]]){
    const n=Math.ceil((b-a)/.35)
    for(let i=0;i<n;i++){
      const x=a+(b-a)*i/n,u=a+(b-a)*(i+1)/n
      const point=(x:number,j:number):P=>{
        const f=blend(Math.min(x-a,b-x)*1.5)
        const q=ledge(x,j===0?-.014:j===1?.044:-.7+j*.446,.052*f-.015)
        if(j===0)q[1]=-6.53
        if(j===1)q[1]=-6.275
        return q
      }
      for(let j=0;j<8;j++){
        const c=j>=7?0x858473:j<3?0x606357:0x787768
        m.quad(point(x,j),point(x,j+1),point(u,j+1),point(u,j),c,88)
      }
      const p=point(x,8),q=point(u,8)
      m.beam(up(p,.012),up(q,.012),.234,.092,i%4===0?0x928e7a:0x888571)
      if(i%3===1&&i>2&&i<n-2){
        const z=wet(x)+3.31+.51*m.rand()
        m.plant([x,data.height(x,z)-.026,z],.27+m.rand()*.37,i%4?2:5)
      }
    }
  }
}

// Mixed white and pink bougainvillea grows from the verge, with a
// visible woody structure and open ground at the end of the planting.
function returnBed(m:Lot,road:Axis){
  const shades=[0xbb3157,0xfaedd2,0xe994a4,0xcb476e,0xe8e0c9,0xa83256]
  for(let i=0;i<55;i++){
    const u=101.94+i*.228
    if(Math.abs(u-107)<.29||Math.abs(u-112.805)<.24)continue
    const t=2.897+.56*m.rand()
    const p=road.at(u,t,-.029)
    const h=.78+.28*m.rand()+.096*Math.cos(i*1.6)
    const base=up(p,.4*h)
    m.pipe(p,base,.011,0x766347,5)
    m.plant(up(p,.032),.338+.158*m.rand(),i%3===1?3:5)
    for(let j=0;j<3;j++){
      const v=u+(m.rand()-.5)*.41,d=t+(m.rand()-.5)*.38
      const end=road.at(v,d)
      end[1]=p[1]+h*(.72+.28*m.rand())
      m.pipe(base,end,.0065,0x765c46,4)
      const color=shades[(i+Math.floor(m.rand()*3))%shades.length]
      for(let k=0;k<6;k++){
        const a=m.rand()*Math.PI*2
        const w=.043+.045*m.rand(),dy=.06*m.rand()
        const r=(b:number,f:number,y:number):P=>[end[0]+w*f*Math.cos(a+b),end[1]+dy+y*w,end[2]+w*f*Math.sin(a+b)]
        m.tri(r(-.4,.16,-.3),r(.64,1.12,.74),r(1.61,1.12,.17),color,93)
        m.tri(r(0,.18,-.31),r(-.59,1.04,.55),r(.21,1.16,.41),color,93)
        m.tri(r(.3,.12,-.51),r(.99,1.53,-.43),r(-.32,1.47,-1.86),k%2?0x6a783b:0x4c6738,93)
      }
    }
  }
}

export function bridgeHeads(m:Lot){
  const data=m.grade.surface,road=onRoad(data,'613986274.0')
  const old=m.finishKind
  // Complete the stone margin against the road; the two flares stop
  // at the existing ramp tiles. Keep the full centre passage clear.
  m.finishKind=92
  for(const [a,b] of [[22.5,93.2],[101.85,131.55]]){
    const n=Math.ceil((b-a)/.38)
    for(let i=0;i<n;i++){
      const x=a+(b-a)*i/n,u=a+(b-a)*(i+1)/n
      const flank=(s:number)=>{
        const f=blend(Math.min((s-22.5)*.5,(131.55-s)*.19))
        const e=blend(Math.max(93.2-s,s-101.85)/1.55)
        return 2.06+f*(.56+.215*(1-e)+.42*blend((s-111.68)/2.9))
      }
      const h=(s:number,t:number):P=>{
        const k=flank(s)
        const q=road.at(s,2.032*(1-t)+t*k)
        q[1]=road.at(s,2.035)[1]+.104-.013*t
        return q
      }
      m.quad(h(x,0),h(x,1),h(u,1),h(u,0),0xc0bdb2,107)
      if(i%13===2)m.beam(up(h(x,0),.004),up(h(x,1),.004),.012,.007,0x969080)
      if(b<95&&u<=92.5)continue
      const p=h(x,1),q=h(u,1)
      m.beam(up(p,.01),up(q,.01),.181,.213,i%3?0x999581:0xa59f8b)
      const edge=(s:number)=>road.at(s,flank(s)+.79,-.018)
      m.quad(up(p,.029),edge(x),edge(u),up(q,.029),x<114.5?0x887251:0x76894e,x<114.5?0:4)
    }
  }
  m.finishKind=105
  // One arm over the road, outside the pavers where the bridge flares.
  const mast=road.at(92.04,2.96,.09)
  m.pipe(up(mast,-.23),up(mast,6.70),.069,0xdedfd8,10,true)
  m.pipe(up(mast,-.03),up(mast,.49),.092,0xc1beb4,10,true)
  m.beam(up(mast,6.57),road.at(92.04,1.54,6.87),.066,.056,0xc8c8be)
  m.beam(road.at(92.04,1.58,6.86),road.at(92.04,.96,6.94),.197,.093,0x989b98)
  m.beam(road.at(92.04,1.56,6.809),road.at(92.04,.999,6.89),.169,.016,0xf4f0dc)
  rescue(m,road)
  returnBed(m,road)
  m.finishKind=88
  southMasonry(m)
  m.finishKind=old
}
