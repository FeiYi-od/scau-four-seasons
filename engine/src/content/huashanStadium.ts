// SPDX-License-Identifier: MIT
import {fenceX,flights,gateAxis,gateFrame,gatePoint,gateSideZ,gateY,type Place} from './huashanGate'
import {sportsLanding} from './huashanSports'
import type {Point as P} from './xiyuanWest'
import type {SurfaceData} from './surface'
import {westCut19} from './huashanNineteen'

// Road 865860594.0. The far door is the closed pair in portrait 089,
// not the 'athletics' turnstiles at the opposite end of this sidewalk.
const smooth=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t)
const mix=(a:number,b:number,t:number)=>a+t*(b-a)
export const stadiumRoadX=(z:number)=>z>-301?-1326.2+.0128*(z+301):
  z>-331?-1326.2-(z+301)*1.3/30:-1324.9-Math.min(0,Math.max(-18.52,z+331))*2.07/18.52
const lip=gatePoint(gateAxis,3.42)
export const gateZ=-349.25,half=2.586,run=4.28,count=14
const first=flights[0],toe=gatePoint(first.a,first.half)
export const turn=-352.18,end=-360.20,start=toe[2]
const top=sportsLanding+.053
const eastX=fenceX
const topY=(z:number)=>mix(lip[1],top,smooth((-330.45-z)/15.14))

export function stadiumSection(data:SurfaceData,z:number){
  const tail=Math.max(0,turn-z)
  const x=stadiumRoadX(z)-2.301-.347*tail,y=data.height(x,z)+.096
  // The fenced bank turns with the west passage. Set the curb 1.38 m
  // clear of its centre and tie the far end back into the existing ground.
  const fade=smooth((tail-5.07)/2.95)
  const fx=eastX(z)-.627*tail
  const fy=mix(topY(z),data.height(fx,z)-.023,fade)
  const t=.094+.906*smooth((z-start)/-1.61)
  const toGate=smooth((5.22-Math.abs(Math.max(z,turn)-gateZ))/2.59)
  const back=mix(mix(x-1.264*t,fx+run,toGate),x-.155,smooth(tail/2.45))
  const tie=(a:number,h:number)=>mix(h,data.height(a,z)+.002,fade)
  const edge=(u:number,h=0):P=>{
    const a=mix(x,back,u)
    return [a,tie(a,y+.119+.011*u)+h,z]
  }
  const wall=(h=0,d=0):P=>[fx+d,fy+h,z]
  const crown=.353*smooth((-294-z)/5)*smooth((z+326)/10)
  const turf=(u:number,h=0):P=>{
    const a=mix(back,fx,u)
    const v=mix(y+.118,topY(z)+.025,u)+crown*(.66+.88*u)*Math.sin(Math.PI*u)
    // The first bank row follows the oblique side of the pedestrian
    // stair. Keep the kerb fixed and ease back into the next grass rows.
    if(z>start-2&&a<toe[0]){
      const k=smooth((z-start+2)/2)
      const b=z+k*(gateSideZ(a,first.half)-start)
      const [s]=gateFrame(a,b)
      return [a,mix(v,Math.min(v,gateY(s)-.043),k)+h,b]
    }
    return [a,westCut19(a,tie(a,v),z)+h,z]
  }
  const stair=(i:number,h=0):P=>[fx+run*(1-i/count),mix(y+.13,top,i/count)+h,z]
  return {x,fx,y,fy,back,edge,wall,turf,stair}
}

export function stadiumSpan(data:SurfaceData,visit:(a:ReturnType<typeof stadiumSection>,b:ReturnType<typeof stadiumSection>,gate:boolean,index:number)=>void){
  const sections=[start,-300.37,-314,-330.45,gateZ+half,gateZ-half,turn,turn-2.45,turn-5.07,end]
  let n=0
  for(let k=1;k<sections.length;k++){
    const a=sections[k-1],b=sections[k],m=Math.ceil((a-b)/.48)
    let p=stadiumSection(data,a)
    for(let i=1;i<=m;i++){
      const q=stadiumSection(data,a+(b-a)*i/m)
      visit(p,q,k===5,n++);p=q
    }
  }
}
export function stadiumContacts(data:SurfaceData,put:Place){
  const slope:number[]=[],bars:number[]=[]
  const quad=(a:P,b:P,c:P,d:P)=>slope.push(...a,...b,...c,...a,...c,...d)
  stadiumSpan(data,(p,q,gate)=>{
    quad(p.edge(0,-.032),q.edge(0,-.032),q.edge(1,-.032),p.edge(1,-.032))
    if(gate)quad(p.stair(0,-.018),q.stair(0,-.018),q.stair(count,-.018),p.stair(count,-.018))
    else for(let k=0;k<6;k++){
      const a=k/6,b=(k+1)/6
      quad(p.turf(a,-.033),q.turf(a,-.033),q.turf(b,-.033),p.turf(b,-.033))
    }
    if(p.wall()[2]<=-330.44){
      const a=p.wall(-.36),b=q.wall(-.36),c=q.wall(1.84),d=p.wall(1.84)
      bars.push(...a,...b,...c,...a,...c,...d)
    }
  })
  stadiumJunction(data,quad)
  put('huashan-stadium-verge',slope,true)
  put('huashan-stadium-gate',bars)
}

// At the three-way junction the two hsbank road decks expose each
// other's vertical return. Join their upper courses to the gate curb
// and ease both ends down under the existing concrete.
export function stadiumJunction(data:SurfaceData,visit:(a:P,b:P,c:P,d:P)=>void){
  const at=(i:number,k:number):P=>{
    const z=-342-.375*i
    const left=z<turn?-1325.131+.347*(z-turn):-1325.131-.1118*Math.max(0,z+349.52)
    // A091 and B086. Keep the apron within the original 4.60 m road
    // until it meets the second carriageway. A wider edge here cut two
    // concrete triangles through the planted corner beside the lake.
    const bank=stadiumRoadX(z)+2.27
    const right=mix(bank,-1318.38-.1118*(z+349.52),smooth((-347.92-z)/1.24))
    const x=mix(left-.047,right,k/14)
    const neck=smooth((-342-z)/1.48)*smooth((z+355.5)/1.29)
    const shoulder=smooth((14-k)/(1.06+1.68*smooth((-348.4-z)/1.45)))
    // The two old returns reach +106 mm across the turn. Raise the
    // common riding and visible surface here only. Keep +80 mm on
    // the straight and fade below the exposed +66 mm concrete.
    const turnLift=.034*smooth((-345.45-z)/2.1)*smooth((z+354.6)/2.1)
    return [x,data.height(x,z)-.105+(.185+turnLift)*neck*shoulder,z]
  }
  for(let i=0;i<36;i++)for(let k=0;k<14;k++){
    visit(at(i,k),at(i,k+1),at(i+1,k+1),at(i+1,k))
  }
}
