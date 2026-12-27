// SPDX-License-Identifier: MIT
// Sections measured in the local frame of the west elevation of No. 13.
// At the nose the two edges have one shared vertex. All elevations here
// are absolute world heights. Do not add a second terrain offset.
import {stairFrame} from './xiyuanStair'
import type {SurfaceData} from './surface'
import {approachGrade,approachWeight,crossfall,forecourtLevel,forecourtStep,lakeLip,plantedBank,shoreSection} from './huashanLake'
export type Section=[x:number,z:number][]
export const apex=-1119.49
export const north:Section=[
  [-1146,-408.15],[-1140.25,-408.28],[-1138,-408.19],[-1136.65,-407.86],[-1134.22,-406.65],
  [-1131.12,-405.98],[-1130.60,-406.04],[-1128.0,-406.66],[-1126.27,-407.12],
  [-1124.48,-407.83],[-1123.38,-408.2],[-1121.72,-408.36],[-1119,-408.34],
  [-1116,-408.41],[-1114.7,-408.56],[-1113.76,-408.79],[-1112.82,-409.029],
  [-1110,-410.63],[-1107.49,-412.054],[-1106.15,-412.815],[-1104,-414.035]
]
const upKerb=(x:number)=>-408.025-.57*(x+1104)
export const inner:Section=[
  [apex,-398.93],[-1119.38,-399.20],[-1119.15,upKerb(-1119.15)],
  [-1116.01,upKerb(-1116.01)],[-1113.12,upKerb(-1113.12)],[-1110.21,upKerb(-1110.21)],
  [-1106.15,upKerb(-1106.15)],[-1104,upKerb(-1104)]
]
export const outer:Section=[
  [apex,-398.93],[-1119.34,-398.26],[-1119.09,-397.78],[-1118.81,-397.31],[-1118.61,-397.10],
  [-1117.36,-395.92],[-1115.53,-393.8],[-1112.82,-390.89],[-1110.82,-388.89],[-1107.49,-385.85]
]
export function limit(a:Section,x:number){
  if(x<=a[0][0])return a[0][1]
  for(let i=1;i<a.length;i++)if(x<=a[i][0]){
    const [u,v]=a[i-1],[s,t]=a[i]
    return v+(x-u)*(t-v)/(s-u)
  }
  return a[a.length-1][1]
}
export function fall(t:number){return t<=0?0:t>1?1:t*t*(3-2*t)}
// Lift the middle of the original turf fan beside the outer stair wall.
// The sill, the paving at the toe and all four shared edges stay fixed.
// Both the survey mesh and its support triangles use the post-fit frame.
const bankRise:Section=[
  [1.86,0],[2.92,.33],[4.24,.74],[5.71,1.12],[6.69,1.42],[7.49,1.54],
  [8.8,1.48],[10.10,1.23],[11.5,.82],[12.85,.34],[13.39,0]
]
export function stairBankLift(x:number,z:number){
  const [s,d]=stairFrame(x,z)
  if(d<=1.86||d>=13.39||s<=6.48||s>=19.47||x>=-1105.74)return 0
  const wall=fall((s-6.48-.285*Math.max(0,4.97-d))/3.93)
  const road=fall((19.47-s)/4.37)*fall((-1105.74-x)/4.57)
  return wall*road*limit(bankRise,d)
}
// From the turn at the head of the lake through the dining hall frontage.
// Leave the outside of the arc open to the original sloping stone revetment.
export const entry:Section=[
  [-1186.38,-396.89],[-1182,-399.61],[-1178,-402.07],[-1172,-405.57],
  // Keep the original arcade floor (-1190.20,-407.21 to -1111.92,
  // -409.18) behind the kerb, including the taper near the end wells.
  [-1169.9,-406.64],[-1166.9,-407.26],[-1165.44,-407.44],[-1160.53,-407.76],
  [-1157.9,-407.864],[-1150,-408.084],[-1146,-408.15]
]
export const waterside:Section=[
  [-1186.38,-391.99],[-1182,-394.61],[-1178,-396.8],[-1172,-400.975],[-1169.9,-401.535],
  [-1167.8,-401.927],[-1165.44,-402.257],[-1163.1,-402.498],[-1160.53,-402.619],...lakeLip
]
// Feather the two-metre survey grid underneath the pavement. Leave
// the courtyard behind it and the water outside it on separate planes.
export function approachMask(x:number,z:number){
  const w=approachWeight(x,z)
  if(!w)return 0
  const a=x< -1146?limit(entry,x):x<=-1104?limit(north,x):-414.035-.567*(x+1104)
  const b=x< -1146?limit(waterside,x):x<=apex?limit(lakeLip,x):upKerb(x)
  const slab=fall((z-a+2.26)/1.75)*fall((b-z+2.22)/1.6)
  const branch=x>apex&&x< -1110?fall((z-limit(outer,x)+1.7)/1.12)*fall((limit(lakeLip,x)-z+1.2)/1.2):0
  return Math.max(slab,branch)
}
export function approachGround(x:number,z:number,old:number){
  const f=approachMask(x,z)
  return old+f*(approachGrade(x,z,old+.104)-.104-old)
}
export function inEntry(x:number,z:number,margin=0){
  return x>=-1186.38&&x< -1146&&z>=limit(entry,x)-margin&&z<=limit(waterside,x)+margin
}
export function entryY(s:SurfaceData,x:number,z:number):number{
  const l=limit(entry,x),r=limit(waterside,x)
  const c=(l+r)*.5
  const h=s.height(x,c)
  const flank=h-.011*Math.abs(z-c)
  const outer=fall((z-l)/(r-l))
  const tie=fall((x+1157.95)/11.95)
  const shelf=flank+(s.height(x,z)-flank)*(.34+.66*fall((-1164-x)/4))
  const level=shelf+(shoreSection(x,z).y-shelf)*fall((x+1158.26)/8.54)*outer
  return approachGrade(x,z,level+tie*(streetY(s,-1146,z)-.093-level)+.093)
}
export function entrySlab(s:SurfaceData,visit:(a:number[],b:number[],c:number[],d:number[])=>void){
  const keys=[...new Set([...entry,...waterside].map(p=>p[0]).filter(x=>x<=-1146))].sort((a,b)=>a-b)
  const at=(x:number,t:number)=>{
    const z=limit(entry,x)*(1-t)+limit(waterside,x)*t
    return [x,entryY(s,x,z),z]
  }
  for(let i=1;i<keys.length;i++){
    const a=keys[i-1],b=keys[i],k=Math.ceil((b-a)/.41)
    for(let j=0;j<k;j++){
      const x=a+(b-a)*j/k,u=a+(b-a)*(j+1)/k
      for(let h=0;h<21;h++)visit(at(x,h/21),at(x,(h+1)/21),at(u,(h+1)/21),at(u,h/21))
    }
  }
}
export function forecourtStrip(visit:(a:number[],b:number[],c:number[],d:number[])=>void){
  const edge=(x:number)=>[x,forecourtLevel,limit(entry,x)]
  const rear=(x:number)=>[x,forecourtLevel,-407.21-1.97*(x+1190.2)/78.28-.05]
  for(let j=1;j<entry.length;j++){
    const a=entry[j-1][0],b=entry[j][0]
    if(a>=-1166.9)visit(edge(a),edge(b),rear(b),rear(a))
  }
}
export function paved(x:number,z:number){
  if(x< -1146)return inEntry(x,z)
  return x>=-1146&&x<=-1104&&z>=limit(north,x)&&z<=limit(lakeLip,x)&&
    (x<=apex||z<=limit(inner,x)||x<=-1107.49&&z>=limit(outer,x))
}
// B011–014. The transverse channel ends at the short dropped kerb,
// upstream of the mast. Positive distances run up the canteen branch.
export const forkDrain=[-1123.41,-407.94,-1119.16,-399.82] as const
export function drainDistance(x:number,z:number){
  const [a,b,c,d]=forkDrain
  return ((x-a)*(d-b)-(z-b)*(c-a))/Math.hypot(d-b,c-a)
}
function forkRelief(x:number,z:number,bank:number){
  if(x<=-1132.4||x>=-1114.5||z<=-409.2||z>=-388.9||bank<=.45)return 0
  const along=drainDistance(x,z)
  const edge=fall((bank-.45)/2.6)*fall((x+1132.4)/5.3)*fall((z+409.2)/1.44)
  const left=fall((-398.32-z)/3.65)
  const up=fall((-1114.5-x)/3.32)
  const low=-.052*fall((along+5.4)/5.4)
  const grade=low+.196*fall((along+.11)/5.15)
  // The other arm starts low at the post and rises over the first
  // parked car. Meet the original quay well before the court.
  const red=fall((-1114.5-x)/1.32)*fall((z+400.33)/2.32)*fall((-388.9-z)/2.08)
  const ramp=-.051+.121*fall((z+394.55)/4.17)
  return edge*(left*grade*up+(1-left)*red*ramp)
}
export function streetY(s:SurfaceData,x:number,z:number):number{
  if(x< -1146)return entryY(s,x,z)
  const bank=limit(lakeLip,x)-z
  let y=s.height(x,z)
  const lane=fall((x+1140)/6.12)*fall((-1104-x)/3.33)*fall((-384-z)/6.1)
  y+=lane*(crossfall(x,z)-y)
  if(x> -1146&&x< -1106&&bank<2.55&&bank> -1.26){
    const ref=shoreSection(x,z)
    y+=(ref.y-y)*fall((2.55-bank)/1.53)
  }
  return approachGrade(x,z,y+.093+forkRelief(x,z,bank))
}
export function forkWalk(x:number,z:number){
  if(x<apex||x>=-1114.5)return 0
  const width=1.52*fall((-1114.5-x)/1.36)
  const d=limit(outer,x)-z
  return d<0?0:fall((width-d)/.31)
}
export function islandY(s:SurfaceData,x:number,z:number){
  const a=limit(inner,x),b=limit(outer,x),d=Math.min(z-a,b-z)
  const grade=streetY(s,x,z)+.119
  const y=plantedBank(x,z,s.height(x,z)+.09)
  const grass=grade+fall(d/2.04)*(y-grade)
  const walk=forkWalk(x,z)
  if(!walk)return grass
  const foot=streetY(s,x,b)+.122+.014*(b-z)+.037*fall((-1117.83-x)/.78)*fall((x-apex)/.48)
  return grass+walk*(foot-grass)
}
// Walkers and tyres use the same crossfall as the drawn road. Split at
// every break in the kerb so no triangle bridges the planted nose. End
// this mesh where the signed lower 12/13 court takes over the support.
export function junctionSlabs(s:SurfaceData,place:(id:string,faces:number[],support:boolean)=>void){
  const keys=[...new Set([...north,...inner,...outer,...lakeLip].map(a=>a[0]).concat([-1114.5,-1107.49]))]
    .filter(x=>x>=-1146&&x<=-1107.49).sort((a,b)=>a-b)
  const strips=[[] as number[],[] as number[],[] as number[]]
  const between=(left:Section,right:Section,a:number,b:number,band:number,n:number)=>{
    const pt=(x:number,f:number)=>{
      const z=limit(left,x)*(1-f)+limit(right,x)*f
      return [x,streetY(s,x,z)-.003,z]
    }
    const buf=strips[band]
    for(let j=0;j<n;j++){
      const p=pt(a,j/n),q=pt(a,(j+1)/n),r=pt(b,(j+1)/n),t=pt(b,j/n)
      buf.push(...p,...q,...r,...p,...r,...t)
    }
  }
  for(let i=1;i<keys.length;i++){
    const x=keys[i-1],u=keys[i],n=Math.ceil((u-x)/.61)
    for(let j=0;j<n;j++){
      const a=x+(u-x)*j/n,b=x+(u-x)*(j+1)/n
      if(b<=apex)between(north,lakeLip,a,b,0,23)
      else{
        between(north,inner,a,b,1,12)
        if(b<=-1114.5)between(outer,lakeLip,a,b,2,18)
      }
    }
  }
  strips.forEach((faces,i)=>place('xiyuan-junction-'+i,faces,true))
  const apron:number[]=[]
  forecourtStrip((a,b,c,d)=>apron.push(...a,...b,...c,...a,...c,...d))
  place('xiyuan-junction-porch',apron,true)
  // Concrete pad around the camera post and bollards. It ends on the
  // inside of the raised kerb without projecting into either lane.
  const pad:number[]=[]
  const corner=(x:number,f:number)=>{
    const b=limit(outer,x),v=Math.min(1.29*fall((-1114.5-x)/1.36),b-limit(inner,x))
    const z=b-v*f
    return [x,islandY(s,x,z)+.003,z]
  }
  for(let i=1;i<keys.length;i++){
    const l=keys[i-1],r=keys[i]
    if(l<apex||r> -1114.5)continue
    const n=Math.ceil((r-l)/.22)
    for(let j=0;j<n;j++){
      const a=l+(r-l)*j/n,b=l+(r-l)*(j+1)/n
      const p=corner(a,1),q=corner(a,0),t=corner(b,0),u=corner(b,1)
      if(a>apex)pad.push(...p,...q,...t)
      if(b< -1114.5)pad.push(...p,...t,...u)
    }
  }
  if(pad.length)place('xiyuan-junction-pad',pad,true)
}
// One continuous apron, with the back edge tied to the original tiled
// floor. The planted shoulder opens beside the outer stair coping. Keep
// the paved entrance and scooter stands clear of the upper bank.
export const soilStart=-1130.60
export const garden:Section=[
  [-1146,-410.28],[-1138,-410.56],[-1134,-410.6],[-1131.15,-410.53],
  [soilStart,-410.31],[-1129.75,-411.16],[-1125.65,-411.08],[-1121.1,-411.17],[-1118.25,-411.53],
  [-1117.41,-412.03],[-1116.68,-413.16],[-1114.65,-413.75],[-1112,-414.62],[-1107,-414.96],[-1104,-414.61]
]
// Curve round the whitewashed trunks, then run along the back of the
// planting. The apron stays open from the scooter rank to the first riser.
export const soilEdge:Section=[
  [soilStart,-406.04],[-1130.26,-406.68],[-1130.09,-408.35],[-1129.83,-410.41],
  [-1129.67,-410.82],[-1129.28,-411.03],[-1125.65,-410.85],[-1121.1,-410.98],
  [-1119.12,-411.08],[-1118.15,-411.15],[-1117.59,-411.46],[-1117.41,-412.03],
  [-1116.68,-413.16],[-1114.65,-413.75],[-1112,-414.62],[-1107,-414.96],[-1104,-414.61]
]
export function gardenY(s:SurfaceData,x:number,z:number){
  if(x<=soilStart)return forecourtLevel
  const a=limit(north,x),b=limit(garden,x)
  const t=Math.min(1,Math.max(0,(a-z)/Math.max(.25,a-b)))
  const edge=streetY(s,x,a)+forecourtStep-.027*fall((x-soilStart)/1.82)
  const toe=forecourtLevel+1.07*fall((x+1117.77)/2.57)+.68*fall((x+1115.24)/7.57)
  const k=fall((x+1129.18)/5.66)*fall((-1104-x)/4.52)
  const flat=fall((x+1132.6)/6.4)*fall((-1116.94-x)/2.83)
  const u=t+flat*(Math.min(1,(a-z)/2.38)-t)
  const bed=edge+(toe-edge)*(.65*u+.35*fall(u))+.123*k*Math.sin(Math.PI*u)
  const base=bed+(s.height(x,z)+.035-bed)*fall((x+1107.15)/3.15)
  // The bank rises from the road to two rows of trunks, then turns
  // down to the low kerb behind them. Keep both exposed edges fixed.
  // End the rise before the diagonal access from the upper road.
  const reach=fall((x+1130.28)/1.11)*fall((-1118.46-x)/5.32)
  if(!reach)return base
  const d=a-z,rear=z-limit(soilEdge,x)
  if(d<=0||rear<=0)return base
  const front=fall((x+1129.07)/3.84),end=fall((x+1124.9)/5.37)
  const run=1.76-1.01*front+.85*end
  const shelf=-1.04+.23*front+.34*end
  const rise=edge+(shelf-edge)*fall(d/run)+(.19+.10*front)*fall((d-run)/1.72)
  return base+(rise-base)*reach*fall(rear/(.733+.78*end))
}
export function treeBed(s:SurfaceData,visit:(a:number[],b:number[],c:number[],d:number[],soil:boolean)=>void){
  const keys=[...new Set([...garden,...north,...soilEdge].map(a=>a[0]))].sort((a,b)=>a-b)
  const pt=(x:number,f:number,soil:boolean)=>{
    const a=limit(north,x),b=limit(garden,x)
    const e=x<=soilStart?a:Math.min(a,Math.max(b,limit(soilEdge,x)))
    const z=soil?a+(e-a)*f:e+(b-e)*f
    return [x,gardenY(s,x,z),z]
  }
  for(let k=1;k<keys.length;k++){
    const a=keys[k-1],b=keys[k],n=Math.ceil((b-a)/.37)
    for(let j=0;j<n;j++){
      const x=a+(b-a)*j/n,u=a+(b-a)*(j+1)/n
      for(const soil of [false,true]){
        if(soil?u<=soilStart:x>=-1117.41)continue
        const rows=soil?16:10
        for(let r=0;r<rows;r++)visit(pt(x,r/rows,soil),pt(u,r/rows,soil),pt(u,(r+1)/rows,soil),pt(x,(r+1)/rows,soil),soil)
      }
    }
  }
}
