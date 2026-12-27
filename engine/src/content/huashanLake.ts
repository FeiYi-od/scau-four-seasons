// SPDX-License-Identifier: MIT
// The north avenue, canteen steps and east carriageway have independent
// meshes. Use the installed road footprint; grade their shared turning area
// once. This is an inferred local section, not a surveyed altitude.
type Node=[x:number,z:number,level:number]
const path:Node[]=[
  [-1157,-406.58,-2.57],[-1141.55,-405.62,-2.61],[-1131.53,-399.75,-2.378],
  [-1126.10,-396.70,-2.20],[-1118.45,-390.24,-1.96],[-1112.67,-385.30,-1.96],[-1107.70,-380.88,-1.975],
  [-1101.5,-374.18,-1.957],[-1095.2,-367.35,-1.944],[-1089,-359.13,-1.956],
  [-1080.6,-351.9,-2.09],[-1068.46,-341.55,-2.39]
]
const ease=(a:number)=>a<=0?0:a>=1?1:a*a*(3-2*a)
// The scooter rank and threshold share a surveyed slab. The lane is
// one inferred 15 cm kerb below that slab. Both upper edges run parallel
// to the painted line from the drain to the high parking bays.
export const forecourtLevel=-2.873,forecourtStep=.15
const lowRoad=forecourtLevel-forecourtStep
export const ascentAxis=(x:number,z:number)=>.869*(x+1104)-.495*(z+411.03)
export function ascentGrade(x:number,z:number){
  const cross=.495*(x+1104)+.869*(z+411.03)
  const rise=-.952+.09*ascentAxis(x,z)-.008*cross-lowRoad
  // A short vertical curve at the foot. Tangents match at
  // both ends so the grating has no sharp ridge across its width.
  const r=.155
  return lowRoad+(rise<=-r?0:rise>=r?rise:(rise+r)**2/(4*r))
}
export function approachWeight(x:number,z:number){
  if(x<=-1172||x>=-1082||z<=-425||z>=-390.92)return 0
  return ease((x+1172)/5.1)*ease((-390.92-z)/3.43)*
    ease((19.16-ascentAxis(x,z))/3.26)*ease((z+425)/2.32)
}
export function approachGrade(x:number,z:number,old:number){
  const w=approachWeight(x,z)
  if(!w)return old
  const up=ascentGrade(x,z)
  // The lake arm levels off at the approach to the No. 12 courtyard.
  // Use distance along that lane, keeping its crossfall independent
  // of the uphill road on the other side of the planted wedge.
  const along=.748*(x+1131.53)+.664*(z+399.75)
  const quay=lowRoad+1.161*ease(along/16.55)
  // The whole diagonal drain remains on the uphill plane. Start
  // blending into the lakeside grade only beyond its lower end.
  const fork=ease((z+402.55-.31*Math.max(0,x+1129))/4.2)
  return old+w*(up+fork*(quay-up)-old)
}
export const eastArea=(x:number,z:number)=>x>-1160&&x<-1092&&z>-422&&z<-365||
  x> -1106&&x< -1080&&z> -422&&z< -404||
  x>-1098&&x<-1082&&z>-381&&z<-362||
  x> -1104&&x< -1068&&z> -374&&z< -342
// From the red hatchback to the dormitory end wall the return footage
// has nearly level wheel contacts. Feather onto the original road before
// the east bend. Distances are measured across the quay, not from a pier.
export function quayWeight(x:number,z:number,edge:number,r:number){
  const reach=edge<0?6.76:5.62
  return ease((x+1116)/4.6)*ease((z+387.7)/4.1)*ease((-1068-x)/13)*
    ease((-342-z)/10.5)*ease((reach-r)/(reach-3.26))
}
export function shoreSection(x:number,z:number){
  let dist=Infinity,edge=0,y=0
  for(let i=1;i<path.length;i++){
    const [a,b,h]=path[i-1],[c,d,k]=path[i]
    const dx=c-a,dz=d-b,l=dx*dx+dz*dz
    const u=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/l))
    const ox=x-a-dx*u,oz=z-b-dz*u,r=ox*ox+oz*oz
    if(r<dist){
      dist=r;edge=(dx*oz-dz*ox)/Math.sqrt(l);y=h+(k-h)*u
    }
  }
  const r=Math.sqrt(dist)
  const outer=1-ease((x+1127)/8)*ease((-z-400)/4)
  const taper=ease((x+1159)/10)*ease((-388-z)/4)*ease((411+z)/3.5)*outer
  const forecourt=ease((x+1144)/7)*ease((-1117-x)/7)*ease((-396-z)/5)
  // Preserve the lower sill and the original stair. The outer lane is
  // on a retaining edge; the lake below the toe stays a separate surface.
  if(forecourt>0&&edge<0){
    const tie=ease((-402.4-z)/6.4)*forecourt
    y+=(-2.88-y)*tie
  }
  const reach=edge>0?7.5:8.25
  const full=5.5
  const influence=Math.max(ease((reach-r)/(reach-full)),forecourt)
  return {y:y-.007*Math.abs(Math.min(4,edge)),weight:taper*influence,edge,r}
}
// The side street curves round the canteen stair. Use a single smooth
// section through the photographed white car, cross drain and upper bend.
// z is the lateral coordinate until the upper turn. The ends feather into
// the measured street. No vertical slice at the edge of the apron.
export function uphill(x:number,z:number){
  const centre=-406.38+Math.max(0,-1123.4-x)*.35-Math.max(0,x+1110)*.518
  const u=z-centre
  // Hold the actual foot of the canteen steps. The road turns uphill
  // around the end of that landing. It must not lift its parked van.
  const lower=ease((z+409.97+Math.max(0,x+1111.3)*.51)/1.96)
  const weight=ease((x+1139)/9)*ease((-1093-x)/9)*ease((u+7.46)/4.75)*ease((7.13-u)/4.67)*lower
  const height=-2.396+.053*(x+1131.4)-.007*Math.abs(u)
  return {height,weight}
}
// The planted wedge rises gradually from the road to the white piers.
// The retained terrace behind the gable has its own slab and stair.
export function bankHeight(x:number,z:number){
  const ridge=ease((-396.7-z)/5.4)
  const base=-1.38+.37*ease((x+1118.8)/12.5)+.26*ridge
  const limit=-397.98+(x+1118.89)*.93
  const across=ease((limit-z+.38)/2.46)*ease((z+404.37)/2.5)
  const west=ease((x+1119.21)/2.25)
  const edge=-1.76-.035*ease((z+398)/7)+ease((-400-z)/2)*(.05*(x+1119)-.05)
  return edge+(base-edge)*across*west
}
export function plantedBank(x:number,z:number,level:number){
  const y=bankHeight(x,z)
  const end=ease((-389.05-z)/1.82)
  const start=ease((z+403.12)/1.07)
  return level+(y-level)*end*start
}
// The low verge in front of No. 13 is continuous with the two streets.
// The upper landing is a separate floor of hs17, not a ground sample.
// Carry the lower grade one cell *inside* that landing so interpolation
// cannot rebuild a ramp in front of the window line.
export function westYard(x:number,z:number){
  if(z>-382){
    // The path to the elevated courtyard stays at its upper datum behind
    // the west wall of No. 12. Ease down to the lane across the tree pits.
    return ease((x+1099)/5.5)*ease((-1082-x)/3.5)*ease((z+379.55)/3.4)*ease((-364-z)/3.1)
  }
  const west=ease((x+1123)/4.7)
  const east=ease((-1097.8-x)/5.6)
  const north=ease((z+405.4)/3.1),south=ease((-389.75-z)/3)
  return west*east*north*south
}
export function eastLevel(x:number,z:number,old:number){
  const {weight,y,edge}=shoreSection(x,z)
  const shoulder=ease((x+1124)/6)*ease((-1111.5-x)/5)*ease((edge+5)/2)*ease((-edge+1)/4)
  const raw=old+(y+.118*shoulder-old)*weight
  const ramp=uphill(x,z)
  const lane=raw+(ramp.height-raw)*ramp.weight
  const a=westYard(x,z)
  const river=shoreSection(x,z)
  const follow=quayWeight(x,z,river.edge,river.r)
  if(!a){
    const ramp=fairRoad(x,z,lane)
    const apron=ease((x+1132.61)/6.31)*ease((-1116.65-x)/3.2)*ease((-406-z)/2.14)*ease((z+412.77)/2.2)
    const ground=ramp+(-2.91-ramp)*apron
    return ground+(y-ground)*follow
  }
  if(z>-382){
    const apron=-1.91+.07*ease((-367-z)/9)+.035*ease((x+1094)/4)
    const ground=lane+a*(apron-lane)
    return ground+(y-ground)*follow
  }
  const grass=bankHeight(x,z)-.048
  const base=lane+(grass-lane)*ease((-edge-3.23)/2.1)
  return fairRoad(x,z,lane+(base-lane)*a)
}
// Use a smooth longitudinal profile through the storm drain. A height
// sampled from the neighbouring planting bed would kink the channel.
// The higher arm and the lake arm split to either side of the kerb.
export function crossfall(x:number,z:number){
  const arm=-2.244+.051*(x+1128)+.081*ease((x+1125)/8)*ease((-398-z)/4.1)
  const west=-2.586+.002*(x+1138)
  const main=west+(arm-west)*ease((x+1138.4)/7.72)
  const bay=-2.32+.031*(x+1129.5)+.016*(z+399)
  const low=(bay-1.842-Math.hypot(bay+1.842,.084))*.5
  const split=ease((z+402.42-.224*(x+1120))/6.54)
  return main+split*(low-main)
}
export function fairRoad(x:number,z:number,level:number){
  level=upperBend(x,z,level)
  if(x< -1140||x> -1102||z< -414||z> -384)return level
  const {edge}=shoreSection(x,z)
  const north=ease((z+409.99+Math.max(0,x+1111.3)*.52)/1.96)
  const shore=ease((3.82-edge)/2.72)
  const ramp=ease((-1102-x)/5.08)*ease((-399-z)/5)
  const water=ease((-1108-x)/5.41)*ease((-384-z)/5.33)
  const middle=1-ease((x+1120.01)/2.35)*ease((z+404.14+.42*(x+1110))/2.44)*ease((-397.50-z+.93*(x+1118.9))/2.22)
  const w=ease((x+1140)/6.12)*north*shore*middle*Math.max(ramp,water)
  return level+(crossfall(x,z)-level)*w
}
// The north return has a real crest behind the corner. Spread the rise
// over the full bank, perpendicular to road 613986273, through its bend.
export function upperBend(x:number,z:number,level:number){
  if(x<=-1106||x>=-1080||z<=-422||z>=-404)return level
  const d=(z+408.74+.698*(x+1104.32))*.82
  const w=ease((x+1106)/6.8)*ease((-1080-x)/6.4)*ease((-404-z)/3.14)*ease((z+422)/5.72)*ease((d-1.47)/1.12)
  const toe=-.936+.042*(x+1104.32)
  const crest=2.78+.035*(x+1092)
  const y=toe+(crest-toe)*ease((d-1.89)/8.96)
  // No. 13's north wall crosses the grid between Z -406 and -404.
  // Keep that first row at the existing 0.77 m subgrade so the bank
  // cannot rise through the 0.95 m cycle aisle. Retain the uphill road.
  const bank=level+(y-level)*w
  return bank-Math.max(0,bank-.77)*ease((z+408)/2)
}

// Right lip, joining the original apron to the hslane outer kerb.
// The handrail only follows the corner between the two tree pits.
export const lakeLip:[number,number][]=[
  [-1157.9,-402.700],[-1150,-403.004],[-1142.44,-402.555],
  [-1137.02,-401.45],[-1135.53,-400.753],[-1133.85,-400.023],[-1132.19,-399.263],
  [-1130.914,-398.362],[-1129.465,-397.380],[-1127.918,-396.231],
  [-1126.803,-395.192],[-1125.346,-393.844],[-1123.981,-392.531],
  [-1115.22,-382.38],[-1110.46,-378.12],[-1104.57,-371.74]
]
export const lipRail=[4,12]
// Plinths under the two published west end slabs (hs17-part-14-square).
// Same origin and yaw as the existing geometry. The projection in front
// of No. 13 is 5.06 m. The room, balcony and landing stay at their datum.
export const westEnds=[
  {no:13,x:-1106.075,z:-405.35,width:13.29,depth:5.06,base:-1.154},
  {no:12,x:-1087.301,z:-377.16,width:13.30,depth:3.23,base:-2.99}
]
// No. 13 has an open ground-level return below the curved balcony.
// The plinth and wall start at the actual tiled pier.
export const westPier13=3.2
// In the shot the camera mast is on the planted tip, clear of both roads.
export const forkPost=[-1118.83,-397.94] as const
// Transcribed post heads in the lake footage. Interpolate the actual
// cap line, since the bank and carriageway have different crossfalls.
const capHeights=[-.931,-.919,-.85,-.783,-.721,-.673,-.61,-.526,-.456]
export function railLevel(i:number,f:number){
  const j=i-lipRail[0]
  const [x,y,z]=lip(i,f,-.077)
  const old=capHeights[j]+(capHeights[j+1]-capHeights[j])*f-y
  return old+(1.34-old)*approachWeight(x,z)
}
export function bedAt(x:number,z:number){
  return x>-1112.1&&x<-1105.88&&z>-403.9&&z<-389.2||
    x>=-1105.88&&x<-1098.7&&z>-392.2&&z<-388.4||
    x> -1096.1&&x< -1087.1&&z> -377.4&&z< -365.34
}
export function endPoint(e:typeof westEnds[number],s:number,y:number,d=0):[number,number,number]{
  return [e.x+.003*s-d,y,e.z+s+.003*d]
}
export function endWalls(cutBack=0){
  const walls:number[]=[]
  for(const e of westEnds){
    const length=e.width-(e.no===12?cutBack:0)
    const start=e.no===13?westPier13:0
    const ring=[[start,-e.depth],[start,.105],[length,.105],[length,-e.depth]]
    for(let i=1;i<ring.length;i++){
      const [s,d]=ring[i-1],[t,r]=ring[i]
      const a=endPoint(e,s,-4.22,d),b=endPoint(e,t,-4.22,r)
      const c=endPoint(e,t,2.75,r),f=endPoint(e,s,2.75,d)
      walls.push(...a,...b,...c,...a,...c,...f)
    }
  }
  return walls
}
// Coordinates shared by the visual lip, support strip and rail colliders.
export function lip(i:number,f:number,d=0,h=0):[number,number,number]{
  const [a,b]=lakeLip[i],[u,v]=lakeLip[i+1]
  const normal=(j:number)=>{
    const [x,z]=lakeLip[Math.max(j-1,0)],[p,q]=lakeLip[Math.min(j+1,lakeLip.length-1)]
    const w=Math.hypot(q-z,p-x)
    return [(z-q)/w,(p-x)/w]
  }
  const [nx,nz]=normal(i),[mx,mz]=normal(i+1)
  const x=a+(u-a)*f+d*(nx+(mx-nx)*f),z=b+(v-b)*f+d*(nz+(mz-nz)*f)
  const y=shoreSection(x,z).y
  const grade=y+(-2.847-y)*(1-ease((x+1158.26)/8.54))
  // The low kerb follows the road. Keep the outer stone face, plan
  // and submerged toe on their native coordinates.
  const change=approachGrade(x,z,grade+.093)-.093-grade
  return [x,grade+h+change*(1-ease((d-.48)/2.43)),z]
}
export function lakeSegments(fn:(i:number,a:number,b:number,guard:boolean)=>void){
  for(let i=0;i<lakeLip.length-1;i++){
    const [a,b]=lakeLip[i],[x,z]=lakeLip[i+1]
    const n=Math.ceil(Math.hypot(x-a,z-b)/.72)
    for(let j=0;j<n;j++)fn(i,j/n,(j+1)/n,i>=lipRail[0]&&i<lipRail[1])
  }
}
