// SPDX-License-Identifier: MIT
// Raw phone footage: F0083–0221 (W00K/W01K overlap F0116–0140)
// and F1447–1492 (W12G). Slopes are estimated from the camera path
// after levelling it with building uprights. Pin the ends to the mapped
// intersecting roads. Use plan distance, never the camera look direction.
import type {SurfaceData} from './surface'
import {onRoad} from './huashanAvenue'

type Knot=[station:number,bed:number,slope:number]
const ramp=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t)
function bed(line:Knot[],s:number){
  let i=1
  while(i<line.length-1&&s>line[i][0])i++
  const [a,h,m]=line[i-1],[b,k,n]=line[i]
  const span=b-a,t=Math.min(1,Math.max(0,(s-a)/span))
  return h+(k-h)*ramp(t)+span*t*(1-t)*(m*(1-t)-n*t)
}

// F1240–54: the climb continues round No. 4 into No. 5. The old
// grid climbed too early and then levelled at the engineering fork.
// These are corrections to the grid. Leave the stair at the start
// and the first bridge landing at No. 5 on their original levels.
const four:Knot[]=[
  [32,0,0],[44,-.082,-.016],[54,-.273,-.022],
  [68,-.578,-.021],[75,-.674,-.004],[81,-.632,.021],
  [90,-.425,.024],[102,-.132,.024],[109,0,0]
]
export const outerRelief=(s:number)=>bed(four,s)

// Street 693294861 joins at station 80.33 and has its own asphalt.
// Its first 2.85 m are in the widened cross street. Use the same
// coordinates for the road GLB, both approach slabs and the physics.
const forkLength=Math.hypot(18.15,47.71)
const forkU=18.15/forkLength,forkV=47.71/forkLength
export function engineeringFork(x:number,z:number){
  if(x< -1278||x> -1254||z< -216||z> -165)return
  const dx=x+1275.06,dz=z+213.98
  const t=dx*forkU+dz*forkV,d=dx*forkV-dz*forkU
  if(t>1.48&&t<forkLength&&Math.abs(d)<2.251)return t
}

// The west fork has its own slab up to station 28. The first climb
// continues past the dormitory entrance without levelling at the bend.
// The short crest at the hospital serves both the entrance and No. 47.
const clinic:Knot[]=[
  [28,3.225,.067],[47,4.56,.074],[88,7.667,.074],
  [103,8.53,.038],[128,9.264,.027],[145,9.614,0],
  [158,9.47,-.019],[191,8.57,-.031],[211,7.844,-.043],
  [232,6.815,-.057],[258,5.374,-.055],[281,3.883,-.055]
]

// F0192–0218, W01Q and W01J. Road tracks and the levelled camera
// path agree on a steeper fall before the low yard and a softer
// approach to the diagonal hump. Redistribute the fall between
// unchanged end levels. Carry it under both walks and their tree
// bases without raising the excavated ground under the stairs.
const yardRelief:Knot[]=[
  [230,0,0],[249,-.211,-.012],[255,-.271,-.006],
  [262,-.271,.009],[274,-.073,.014],[281,0,0]
]
function eastDrop(s:number,t:number){
  if(s<=230||s>=281)return 0
  const across=ramp((t+8.4)/1.7)*ramp((10-t)/2.6)
  return across*bed(yardRelief,s)
}

export const clinicKerb=(s:number)=>bed(clinic,s)+.0025*3.6+eastDrop(s,3.6)

// F1450–1453 ends the steep connector. Both carriageways climb
// gently past No. 45, then flatten before the No. 14 junction.
// Levels are ground beneath the existing 116 mm paved course.
const laboratory:Knot[]=[
  [58,4.306,.042],[73,4.844,.021],[87,5.084,.020],
  [107,5.486,.018],[128,5.837,.017],[145,6.153,.016],[154,6.288,.009]
]

function corridor(id:string){
  const cache=new WeakMap<SurfaceData,ReturnType<typeof onRoad>>()
  return (s:SurfaceData,x:number,z:number)=>{
    let line=cache.get(s)
    if(!line){line=onRoad(s,id);cache.set(s,line)}
    return line.project(x,z)
  }
}
const hospitalAxis=corridor('871350035.0'),labAxis=corridor('613986269.0')
function section(data:SurfaceData,x:number,z:number){
  if(x>=-1180&&x<=-910&&z>=-613&&z<=-539){
    const {s,t}=hospitalAxis(data,x,z)
    if(s<=28||s>=281||Math.abs(t)>=13.5)return
    // Below the north retaining wall and before the south parking
    // court. Keep the planted verge and lift only the lower approach.
    // Keep the excavated court beneath the raised footway. Do not
    // fill the stair opening or the bank cut for the parking apron.
    const north=ramp((s-221)/12)
    // At the service entrance the upper walk is independent. Its
    // innermost grid cell must not pick up the rise of the main road.
    const south=6.03+1.97*ramp((s-54)/12)
    const across=t<0?ramp((7.72-1.32*north+t)/(2.72-.44*north)):ramp((south-t)/(south-4.44))
    const weight=across*ramp((s-28)/12)*ramp((281-s)/14)
    const change=eastDrop(s,t)
    if(weight>0||change!==0)return {weight,line:clinic,s,offset:.0025*t,change}
  }
  if(x>=-1016&&x<=-934&&z>=-396&&z<=-280){
    const {s,t}=labAxis(data,x,z)
    if(s<=58||s>=154||t<=-14||t>=6)return
    // Keep the independent climb of 865860595 on the far side of
    // the divider. Its footpath turns in before the lab carriageway.
    const start=58+12*ramp((-t-5)/4)
    const weight=ramp((s-start)/13)*ramp((154-s)/17)*ramp((t+14)/5)*ramp((6-t)/3.6)
    if(weight>0)return {weight,line:laboratory,s,offset:.00165*(t+3.5),change:0}
  }
}
// The clipped carriageway edge in the campus page already has its
// course elevation. Never add the legacy terrain delta a second time.
export function clinicSkin(data:SurfaceData,x:number,z:number){
  if(x< -975||x> -914||z< -612||z> -580)return
  const {s,t}=hospitalAxis(data,x,z)
  if(s>=229&&s<=281&&Math.abs(t)<=3.72)return data.height(x,z)-.0035
}
export function surveyedBed(data:SurfaceData,x:number,z:number,y:number){
  const p=section(data,x,z)
  return p?y+p.weight*(bed(p.line,p.s)+p.offset-y)+p.change:y
}
// The old half-metre offsets describe the old roadbed. Fade them
// through the same shoulders as the 2 m grid and the visible surface.
export function surveyedFine(data:SurfaceData,x:number,z:number){
  const p=section(data,x,z)
  if(p)return (_x:number,_z:number,old:number)=>Math.round((1-p.weight)*old)
}

// Preserve a single former support under an unchanged plan position.
// Ignore a shared edge if the two sheets disagree at the foot.
export function formerSole(p:Float32Array,x:number,z:number){
  let old:number|undefined
  for(let i=0;i<p.length;i+=9){
    const a=p[i],b=p[i+2],c=p[i+3],d=p[i+5],e=p[i+6],f=p[i+8]
    if(x<Math.min(a,c,e)||x>Math.max(a,c,e)||z<Math.min(b,d,f)||z>Math.max(b,d,f))continue
    const area=(c-a)*(f-b)-(d-b)*(e-a)
    if(Math.abs(area)<1e-8)continue
    const u=((x-a)*(f-b)-(z-b)*(e-a))/area,v=((z-b)*(c-a)-(x-a)*(d-b))/area
    if(u< -1e-6||v< -1e-6||u+v>1.000001)continue
    const h=p[i+1]*(1-u-v)+p[i+4]*u+p[i+7]*v
    if(old!==undefined&&Math.abs(h-old)>.005)return
    old??=h
  }
  return old
}
