// SPDX-License-Identifier: MIT
import {onRoad} from './huashanAvenue'
import {spurBed,spurDelta} from './huashanSpurProfile'
import type {SurfaceData} from './surface'
import type {Place} from './huashanGate'
import type {Point as P} from './xiyuanWest'

// In the reverse look across the crossing (167–169) a turf embankment
// rises above the footway. Use the live two-metre soil grid so walking,
// trees and the visible infill all follow one surface.
function groundPatch(s:SurfaceData){
  const axis=onRoad(s,'613986269.0')
  const smooth=(a:number)=>a<=0?0:a>=1?1:a*a*(3-2*a)
  const lift=(x:number,z:number)=>{
    const {s:u,t:v}=axis.project(x,z)
    if(u<=50||u>=118||v<=6.5||v>=20.6)return 0
    const along=smooth((u-50)/9.8)*smooth((118-u)/12.5)
    const bank=smooth((v-6.5)/6.1)*smooth((20.6-v)/6.3)
    return Math.round(along*bank*(211+12*Math.sin(u*.111)))
  }
  return lift
}
const extent=[-998,-920,-372,-296] as const
function raiseBank(s:SurfaceData){
  const [a,b,c,d]=extent,h=s.shape,lift=groundPatch(s)
  const trees:[number,number][]=[]
  for(let i=0;i<s.trees.length;i+=6){
    const x=s.trees[i],z=s.trees[i+2]
    if(x>=a&&x<=b&&z>=c&&z<=d)trees.push([i,s.height(x,z)])
  }
  for(let x=a;x<=b;x+=2)for(let z=c;z<=d;z+=2){
    const dy=lift(x,z)
    if(!dy)continue
    const i=(z-h.z)/h.step*s.cols+(x-h.x)/h.step
    s.grid[i]+=dy
  }
  for(const [i,before]of trees)s.trees[i+1]+=s.height(s.trees[i],s.trees[i+2])-before
}
export function parcelTurf(s:SurfaceData,draw:(a:P,b:P,c:P)=>void){
  const [a,b,c,d]=extent,lift=groundPatch(s)
  for(let x=a;x<b;x+=2)for(let z=c;z<d;z+=2){
    const p=(x:number,z:number):P=>[x,s.height(x,z)+(lift(x,z)>.5?.014:-.009),z]
    const ll=lift(x,z),lr=lift(x+2,z),ul=lift(x,z+2),ur=lift(x+2,z+2)
    if(ll||lr||ul)draw(p(x,z),p(x,z+2),p(x+2,z))
    if(lr||ul||ur)draw(p(x+2,z),p(x,z+2),p(x+2,z+2))
  }
}

// Two small delivery tricycles beside the shops, clear of the bay for
// fleet.parcel42. Fit all three tyre contacts to the original forecourt.
export function deliveryTrikes(s:SurfaceData){
  const bed=spurBed(s)
  return [[-985.51,-285.772,-.026],[-979.561,-285.984,.076]].map(([x,z,angle],i)=>{
    const dx=Math.cos(angle),dz=Math.sin(angle)
    const at=(u:number,v:number)=>[x+dx*u-dz*v,z+dz*u+dx*v]
    const floor=(u:number,v:number)=>{
      const [a,b]=at(u,v)
      return bed(a,b)+.008
    }
    const left=floor(-.694,-.448),right=floor(-.694,.448),front=floor(.991,0)
    const rear=(left+right)*.5,along=(front-rear)/1.685,across=(right-left)/.896
    const p=(u:number,v:number,h:number):P=>{
      const [a,b]=at(u,v)
      return [a,rear+(u+.694)*along+v*across+h,b]
    }
    const hull:number[]=[]
    const outline=[[-1.261,-.534],[.27,-.534],[.926,-.31],[1.244,-.12],[1.244,.12],[.926,.31],[.27,.534],[-1.261,.534]]
    for(let k=0;k<outline.length;k++){
      const [u,v]=outline[k],[a,b]=outline[(k+1)%outline.length]
      const top=(u:number)=>u<.35?1.52:u<1.0?1.154:.566
      const q=p(u,v,-.089),r=p(a,b,-.089),t=p(a,b,top(a)),w=p(u,v,top(u))
      hull.push(...q,...r,...t,...q,...t,...w)
    }
    return {p,hull,i}
  })
}
// The lamp and the two round tree wells can each be followed through
// 151–157. Their shared positions also locate the small contact shells.
export const forecourtWells=[
  [-999.22,-293.78,.781,.149],[-999.5,-288.80,.865,.207],
  [-999.25,-298.323,.743,.156]
] as const
export const forecourtLamp=[-1001.35,-289.79] as const
export const tenLamp=[-1031.13,-296.47] as const
export const sortingLamp=[-991.532,-328.136] as const
// 147 and 154: stems at the red wagon, scooters, grey sedan and
// just past the gable. Keep the last two clear of the delivery bay.
export const tenStems=[
  [-1025.583,-298.388,.171],[-1015.67,-298.204,.164],
  [-1009.694,-298.881,.138]
] as const
// Only the two trunks in view beyond the uphill crossing. Their feet
// and the narrow white lamp can be tracked across 164–168.
export const crossingStems=[[-958.25,-309.66,.146],[-954.16,-306.39,.14]] as const
export const crossingLamp=[-954.501,-306.99] as const
function crossingDetails(s:SurfaceData,place:Place){
  const posts:number[]=[]
  for(const [x,z,r]of [...crossingStems,[...crossingLamp,.071]]){
    const y=s.height(x,z)
    const p=(j:number,h:number):P=>[x+r*Math.cos(j*Math.PI/4),y+h,z+r*Math.sin(j*Math.PI/4)]
    for(let j=0;j<8;j++){
      const a=p(j,-.072),b=p(j+1,-.072),c=p(j+1,4.65),d=p(j,4.65)
      posts.push(...a,...b,...c,...a,...c,...d)
    }
  }
  place('xiyuan-parcel-crossing',posts)
}
export function plazaLip(s:SurfaceData,top:(a:P,b:P,c:P,d:P)=>void,rim:(a:P,b:P,c:P,d:P)=>void){
  // The original street kerb in eastSite already has a 107 mm upstand
  // and a 17 mm driveway. Continue from its back edge without a second
  // step, blending the final millimetres back to the tiled forecourt.
  const smooth=(u:number)=>u<0?0:u>1?1:u*u*(3-2*u)
  const p=(x:number,z:number,up:boolean):P=>{
    const bed=s.levels(x,z).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))?.y??s.height(x,z)+.096
    const edge=s.height(x,z)+.114
    const w=smooth((x+1039.12)/.854)
    return [x,up?edge*(1-w)+(bed+.014)*w:bed-.016,z]
  }
  for(let j=0;j<50;j++){
    const z=-299.54+j*12.03/50,v=z+12.03/50
    const x=-1039.12
    rim(p(x,z,false),p(x,v,false),p(x,v,true),p(x,z,true))
    for(let i=0;i<6;i++){
      const a=x+i*3.11/6,b=x+(i+1)*3.11/6
      top(p(a,z,true),p(a,v,true),p(b,v,true),p(b,z,true))
      if(j===0)rim(p(a,z,false),p(a,z,true),p(b,z,true),p(b,z,false))
      if(j===49)rim(p(b,v,false),p(b,v,true),p(a,v,true),p(a,v,false))
    }
  }
}
function streetDetails(s:SurfaceData,place:Place){
  const apron:number[]=[],edge:number[]=[],posts:number[]=[]
  plazaLip(s,(a,b,c,d)=>apron.push(...a,...b,...c,...a,...c,...d),(a,b,c,d)=>edge.push(...a,...b,...c,...a,...c,...d))
  place('xiyuan-parcel-lip',apron,true)
  place('xiyuan-parcel-fascia',edge)
  for(const [x,z,r]of [...forecourtWells,...tenStems,...shopStems,[...forecourtLamp,.071],[...tenLamp,.068]]){
    const y=s.levels(x,z).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))?.y??s.height(x,z)+.096
    const p=(i:number,h:number,R:number):P=>[x+R*Math.cos(i*Math.PI/6),y+h,z+R*Math.sin(i*Math.PI/6)]
    for(let j=0;j<12;j++){
      const a=p(j,-.067,r),b=p(j+1,-.067,r),c=p(j+1,.161,r),d=p(j,.161,r)
      posts.push(...a,...b,...c,...a,...c,...d)
      const radius=r>.5?r>.8?.213:.143:r
      const l=p(j,-.064,radius),u=p(j+1,-.064,radius),v=p(j+1,4.69,radius),w=p(j,4.69,radius)
      posts.push(...l,...u,...v,...l,...v,...w)
    }
  }
  place('xiyuan-parcel-posts',posts)
  const [x,z]=sortingLamp
  const y=s.levels(x,z).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))?.y??s.height(x,z)+.096
  const light:number[]=[]
  const foot=(i:number,h:number):P=>[x+.064*Math.cos(i*Math.PI/4),y+h,z+.064*Math.sin(i*Math.PI/4)]
  for(let i=0;i<8;i++){
    const a=foot(i,-.11),b=foot(i+1,-.11),c=foot(i+1,3.639),d=foot(i,3.639)
    light.push(...a,...b,...c,...a,...c,...d)
  }
  place('xiyuan-parcel-sorting-lamp',light)
}
// Preserve the original width and total run of the stairs when the two
// wings are moved as rigid bodies. Only the planted strip between the
// right cheek of the stair and the unchanged upper road gets narrower.
export const tenShift=2.675,elevenShift=1.746
export const cabinMove=-1.191
export function cabinShift(k:string,x:number,z:number){
  if(k==='hsparcel-parcel-5')return cabinMove
  if(k==='hscanopy-ten-5'||k==='hscanopy-ten-6')return cabinMove
  if(k!=='hsreal-east-rail'||z< -336.81||z> -328.36)return 0
  return x>=-1000.34&&x< -995.83?cabinMove:0
}
const clamp=(q:number)=>Math.max(0,Math.min(1,q))
function courtShift(z:number){
  return elevenShift+(tenShift-elevenShift)*clamp((z+326.44)/11.42)
}
export function slideBank(x:number,z:number){
  if(x< -994||x> -981||z< -319||z> -296)return 0
  const t=clamp((-296-z)/4)
  const upper=clamp((-310-z)/3)
  const core=-986.014+upper*.418
  const right=clamp((-981-x)/(-981-core))
  const left=clamp((x+994)/5.45)
  return courtShift(z)*left*right*t*t*(3-2*t)
}
// Level the old moped pad after stretching the east landing. The upper
// drive, adjacent bank and steps outside this patch keep their own grades.
export function crestPad(x:number,y:number,z:number){
  if(y<4.99||y>5.42||x< -986.34||x> -982.444||z< -313.47||z> -309.53)return y
  const band=(d:number)=>{const a=clamp(d);return a*a*(3-2*a)}
  const w=band((x+986.34)/1.06)*band((-982.444-x)/.92)*band((z+313.47)/1.35)*band((-309.53-z)/.57)
  return y+(5.115+.00446*(z+311.04)-y)*w
}
export function parcelSlide(k:string,x:number,y:number,z:number){
  if(x< -1014||x> -981||z< -338.1||z> -296)return 0
  // The turf at the foot of No. 10's east stair is a separate export.
  // Its half-metre grid continues parcel-17 at Z -300. The matching
  // hsreal-lower-paving vertices already received this same shift.
  if(k==='hsreturns-bank-17'&&z>=-300&&x>=-986.17)return slideBank(x,z)
  if(k==='hscourts-entries-scene'||k==='hscourts-entries-mesh'){
    return z>=-327.24&&z<=-313.51&&x>=-1011.81&&x<=-985.58?courtShift(z):0
  }
  if(k==='hsparcel-parcel-5'){
    // Exclude the 7-by-11 panel of paving which shares the cabin mesh.
    if(x>=-1000.42&&x<=-1000.28||x>=-997.96&&x<=-997.52)return elevenShift
    return 0
  }
  if(k==='hscanopy-ten-5'||k==='hscanopy-ten-6'||k==='hsparcel-east-6'){
    return x>-998&&x< -994.5&&z> -333&&z< -326.92?elevenShift:0
  }
  if(k==='hsreal-east-rail'||k==='hsreal-east-steps'){
    if(k==='hsreal-east-rail'&&x>=-1000.34&&x< -995&&z>=-336.79&&z<=-327.024&&y<8.116)return elevenShift
    if(z>=-327.249&&z<=-313.995&&x< -992.92&&y>=5.01)return courtShift(z)
    if(z< -299.99&&z> -312.1&&x>=-989.15&&x<=-985.12)return slideBank(x,z)
    return 0
  }
  if(k==='hsreal-lower-paving'||k==='hsparcel-parcel-2'||k==='hsparcel-bank-1'||k==='hsparcel-bank-2'||k==='hsreturns-parcel-17'){
    if(z< -314.001&&x< -985.619)return 0
    return slideBank(x,z)
  }
  return 0
}

// Native hsreturns-parcel-17 heights in millimetres. This grassy bank
// had only a coarse soil grid while the adjacent stair has 27 treads.
// Reuse all 440 visible faces as walkable contacts at their new positions.
const bankRows=[
  232,232,232,392,812,1432,2162,2922,3662,4272,4697,4852,
  542,542,550,700,1100,1670,2340,3060,3740,4320,4714,4860,
  872,872,880,1007,1377,1907,2537,3197,3827,4367,4732,4867,
  1182,1182,1190,1317,1654,2144,2724,3334,3924,4414,4750,4874,
  1512,1512,1510,1627,1934,2382,2922,3482,4012,4462,4767,4882,
  1837,1837,1827,1944,2212,2630,3104,3624,4094,4514,4787,4892,
  1845,1842,1842,1952,2230,2637,3122,3627,4107,4527,4800,4902,
  1847,1847,1847,1947,2237,2634,3120,3634,4120,4530,4802,4914,
  2015,2012,2012,2122,2382,2772,3217,3712,4157,4552,4824,4927,
  2337,2337,2342,2422,2672,3012,3414,3840,4254,4600,4844,4927,
  2655,2652,2657,2742,2942,3252,3614,3987,4352,4647,4862,4937,
  2987,2987,2982,3047,3232,3492,3804,4127,4440,4694,4880,4954,
  3312,3312,3317,3362,3517,3732,3984,4267,4530,4742,4897,4952,
  3480,3477,3474,3530,3664,3860,4100,4342,4574,4767,4907,4962,
  3482,3482,3480,3527,3672,3857,4107,4357,4590,4792,4912,4972,
  3494,3497,3484,3542,3680,3884,4114,4364,4594,4787,4927,4977,
  3812,3812,3820,3847,3964,4122,4302,4502,4692,4842,4952,4992,
  4152,4152,4144,4172,4250,4367,4500,4650,4780,4890,4964,4994,
  4479,4482,4474,4497,4534,4612,4694,4787,4877,4937,4982,5007,
  4802,4802,4804,4817,4840,4857,4890,4932,4954,4984,5010,4974,
  5132,5132,5134,5117,5110,5102,5084,5067,5050,5032,5027,5022
]
function moveStair(s:SurfaceData,place:Place){
  const v=(i:number,j:number):P=>{
    const x=i===0?-986.17:-986.5+i*.5,z=-300-j*.5
    return [x+slideBank(x,z),bankRows[j*12+i]*.001,z]
  }
  const earth:number[]=[]
  for(let i=0;i<11;i++)for(let j=0;j<20;j++){
    const a=v(i,j),b=v(i+1,j),c=v(i+1,j+1),d=v(i,j+1)
    earth.push(...a,...b,...c,...a,...c,...d)
  }
  place('xiyuan-parcel-stair-bank',earth,true)
  // Leave the land below the relocated stair and the original paved
  // landing. A protruding two-metre grid triangle can otherwise mask
  // a whole tread even if the step collider is in the right place.
  const a=s.shape
  for(let x=-986;x<=-982;x+=2)for(let z=-310;z<=-298;z+=2){
    const j=Math.max(0,(-300-z)*2)
    const y=bankRows[j*12]*.001
    const h=x===-982&&z<=-300?y+(bankRows[j*12+11]*.001-y)*.013:y
    const roof=z===-298?(x===-982?2.26:.15):h-(z===-310?.115:.274)
    const i=(z-a.z)/a.step*s.cols+(x-a.x)/a.step
    const cut=Math.max(0,Math.ceil((s.height(x,z)-roof)*100))
    if(cut)s.grid[i]-=cut
  }
}
// Native 7-bike compound from the lower campus. Each position is fixed
// in the forecourt, leaving the rear of the grey car and both pedestrian
// routes clear. Reuse the original axles and tyre contact points.
const bikeBays=[
  // 147–150, between the black car and the grey car.
  [[-1018.137,-296.73,.265,0xe1b52a],[-1017.345,-296.83,.294,0x464747],
   [-1016.507,-296.93,.196,0xe3bf42],[-1015.641,-296.994,.191,0x34414b],
   [-1014.712,-297.037,.273,0x252e39],[-1013.913,-297.184,.249,0x30464c],
   [-1013.135,-297.19,.343,0x508aaa]],
  // 153–155, between the two wells by No. 10. Keep this rank on
  // the west side of the loading lane, clear of the turning truck.
  [[-1002.479,-295.815,.945,0x4891ae],[-1001.762,-295.934,.943,0x448fa9],
   [-1000.915,-296.141,.863,0x397e9d],[-999.984,-296.185,.629,0x326c92],
   [-999.056,-296.10,.213,0x4d8697],[-998.179,-295.997,.241,0x3b7891],
   [-997.24,-296.136,.177,0x395c75]],
  // A164–166, on the high side of the retaining wall, clear of the
  // zebra. The shop rank below is already populated by fleet.depot.west.
  [[-960.62,-292.452,2.358,0x374047],[-961.358,-293.011,2.525,0x87969a],
   [-962.066,-293.548,2.476,0x2d3540],[-962.739,-294.059,2.391,0x818988],
   [-963.443,-294.592,2.515,0x323943],[-964.105,-295.095,2.444,0x7b8587],
   [-964.78,-295.606,2.611,0x353841]]
] as const
// The upper bay is a single graded slab, not a drape over the cut bank.
const crestLevel=(s:SurfaceData,x:number,z:number)=>4.545-.018*(x+961.358)-.028*(z+293.011)+spurDelta(s)(x,z)
export function parcelBikes(s:SurfaceData){
  return bikeBays.map((bay,i)=>bay.map(([x,z,theta,color])=>{
    const sn=Math.sin(theta),cs=Math.cos(theta)
    const ground=(v:number)=>{
      const a=x+v*sn,b=z+v*cs
      if(i===2)return crestLevel(s,a,b)
      return (s.levels(a,b).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))?.y??s.height(a,b)+.096)+.014
    }
    const l=ground(-.503),r=ground(.496)
    const at=(u:number,v:number,h:number):P=>[x+u*cs+v*sn,l+(r-l)*(v+.503)/.999+h,z+v*cs-u*sn]
    return {at,sn,cs,color}
  }))
}
function cycleContacts(s:SurfaceData,place:Place){
  for(const [i,bay]of parcelBikes(s).entries()){
    const hulls:number[]=[]
    for(const {at}of bay){
      const sides=[[-.219,-.647],[.219,-.647],[.223,.638],[-.223,.638]]
      for(let j=0;j<4;j++){
        const [x,z]=sides[j],[u,v]=sides[(j+1)%4]
        const a=at(x,z,-.065),b=at(u,v,-.065),c=at(u,v,.947),d=at(x,z,.947)
        hulls.push(...a,...b,...c,...a,...c,...d)
      }
    }
    place('xiyuan-parcel-cycle-'+i,hulls)
  }
}
// Uphill spur at 159–164. The split paving ends before the speed
// cushion. Both shoulders were visible in 159, the right endpoint can
// be followed through 161, and the kerb runs on into the existing rail.
// F1425–33. The rubber spans about 82% of the 5.48 m between kerbs.
// Its two end sections run down to the bed before the painted lines.
const cushionStation=6.142,cushionHalf=2.25,cushionStep=cushionHalf/10
const cushionProfile=[[-.202,.007],[-.164,.025],[-.116,.048],[-.032,.063],[0,.065],[.032,.063],[.116,.048],[.164,.025],[.202,.007]]
type Quad=(a:P,b:P,c:P,d:P,color:number,material:number)=>void
function islandEdge(i:number){
  const u=4.841+7.296*i/36,t=2.761+1.545*(1-clamp((u-4.841)/2.112))**2
  const grass=.007+clamp(i/4)*(.568+1.894*clamp((u-6.91)/2.028))
  return [u,t+.18+grass,t,grass] as const
}
// B031–034 show the white forecourt wrapping behind the street kerb.
// Leave a clear tile path in front of the cycles. At the shops it runs
// between the loading bays and the two tree wells (A151–157).
export function parcelParking(s:SurfaceData,top:Quad,side:Quad){
  type Cut=[number,number,number]
  const bed=spurBed(s)
  const road=onRoad(s,'613986269.0')
  const wall=(a:P,b:P)=>{
    const bottom=([x,y,z]:P):P=>[x,Math.min(y-.022,bed(x,z)-.076,s.height(x,z)-.035),z]
    side(a,b,bottom(b),bottom(a),0xaca99d,104)
  }
  // B034–037, the narrow walk beside No. 7. Use the outside edge of
  // hslane-road_mesh-0. Its precast kerb already sits 40 mm over asphalt.
  // The footway flares down at the existing crossing, without a car bay.
  const rim:Cut[]=[[-1064.417,-.683,-286.871],[-1063.369,-.657,-285.204],
    [-1061.798,-.609,-282.705],[-1060.159,-.566,-280.099],[-1059.028,-.520,-277.539],
    [-1057.767,-.442,-274.8],[-1056.506,-.334,-272.061],[-1055.246,-.185,-269.323],
    [-1053.985,-.023,-266.584]]
  const approach=(x:number,h:number,z:number)=>{
    const fade=clamp((z+287.31)/1.28)*clamp((-266.584-z)/1.53)
    const flat=clamp((Math.abs(z+276.26)-.825)/.91)
    const dx=.844+.064*clamp((z+281)/2),dz=Math.sqrt(1-dx*dx)
    const at=(d:number):P=>{
      const a=x-d*dx,b=z+d*dz
      const y=Math.max(h+.011+.052*flat, s.height(a,b)+.042)
      return [a,y*fade+(h-.033)*(1-fade)+.011*d,b]
    }
    return [.006,.156,.728,1.394].map(at)
  }
  let run=approach(...rim[0])
  // B038 and reverse A140–141. Tie the last two original footway
  // kerbs together. The strip behind them ends at the four existing
  // grass vertices of sevenCorner, clear of the carriageway.
  const mouth:P[]=[[-1065.926,-.735,-289.376],[-1066.2925,-.7231,-289.2328],
    [-1066.7333,-.7266,-289.0609],[-1067.1742,-.7305,-288.8891]]
  const bend:P[]=[[-1064.9406,-.692,-287.7037],[-1065.072,-.69,-287.62],
    [-1065.555,-.683,-287.313],[-1066.118,-.676,-286.955]]
  for(const [a,b] of [[mouth,bend],[bend,run]]){
    for(let i=1;i<4;i++)
      top(a[i-1],a[i],b[i],b[i-1],i===1?0xc5c2b6:0xc9c3b3,i===1?104:106)
    wall(a[0],b[0])
    wall(b[3],a[3])
  }
  const seam:P[]=[[-1065.593,-.700,-286.122],[-1067.126,-.684,-286.724],
    [-1070.598,-.651,-285.101],[-1074.848,-.585,-283.645]]
  const edge:P[]=[bend[3],mouth[3],[-1069.82,-.749,-287.858],[-1073.788,-.758,-286.311]]
  top(edge[0],edge[1],seam[1],seam[0],0x829651,4)
  top(seam[1],edge[1],edge[2],seam[2],0x829651,4)
  top(seam[2],edge[2],edge[3],seam[3],0x829651,4)
  // B034–37. The thin green verge bridges the outer footway lip to the
  // retaining toe. Keep the road edge and the stair-free crossing clear.
  const bank:Cut[]=[
    [-1068.37,-.627,-281.222],[-1067.452,-.553,-281.417],[-1065.76,-.485,-281.01],
    [-1063.32,-.442,-278.72],[-1062.38,-.391,-277.075],[-1061.86,-.298,-274.21],
    [-1061.78,-.19,-271.41],[-1061.69,-.045,-268.67],[-1061.55,.084,-266.06]]
  let toe:P=bank[0]
  for(let j=1;j<rim.length;j++){
    const [x,y,z]=rim[j-1],[X,Y,Z]=rim[j]
    const n=Math.ceil((Z-z)/.371)
    for(let k=1;k<=n;k++){
      const f=k/n,next=approach(x+(X-x)*f,y+(Y-y)*f,z+(Z-z)*f)
      for(let i=1;i<next.length;i++){
        top(run[i-1],run[i],next[i],next[i-1],i===1?0xc5c2b6:0xc9c3b3,i===1?104:106)
        if(j===rim.length-1&&k===n)wall(next[i],next[i-1])
      }
      wall(run[0],next[0])
      wall(next[3],run[3])
      const a=bank[j-1],b=bank[j]
      const end:P=[a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1]),a[2]+f*(b[2]-a[2])]
      const lip=([x,h,z]:P):P=>[x,h-.016,z]
      top(lip(run[3]),toe,end,lip(next[3]),0x819756,4)
      if(j===1&&k===1)wall(toe,run[3])
      if(j===rim.length-1&&k===n)wall(next[3],end)
      toe=end
      run=next
    }
  }
  // A164–166. The footway on the inside follows the road crossfall.
  // Outboard of it the parking slab projects over the bank. Taper both
  // ends before the tree on the left and the uphill spur on the right.
  const section=(u:number)=>{
    const reach=clamp((u-59.063)/.416)*clamp((64.947-u)/.436)
    const at=(v:number):P=>{
      const [x,,z]=road.at(u,v)
      const w=clamp((-v-7.24)/1.43)
      return [x,(bed(x,z)+.013)*(1-w)+crestLevel(s,x,z)*w,z]
    }
    const rear=-10.593-.625*reach
    return [rear,rear+.148,-9.29,-8.67,-8.534,-8.019,-7.601,-7.24].map(at)
  }
  let prev=section(59.063)
  for(let k=1;k<=28;k++){
    const row=section(59.063+5.884*k/28)
    for(let i=1;i<row.length;i++){
      const edge=i===1||i===4
      top(prev[i-1],prev[i],row[i],row[i-1],edge?0xc5c3b9:i<4?0xb4b3a9:0xd3cfc0,edge?104:i<4?107:106)
      if(k===1)wall(prev[i-1],prev[i])
      if(k===28)wall(row[i],row[i-1])
    }
    wall(row[0],prev[0])
    prev=row
  }

  // Follow the original tyre supports up to the door steps. The two
  // truck bays stay flush, including the turn alongside the grass nose.
  const cuts:Cut[]=[[-1045.12,-283.33,-282.055],[-1042.14,-286.47,-282.055],
    [-1041.066,-287.51,-282.055],[-1032.19,-287.51,-282.055],
    [-1031.597,-287.51,-283.771],[-1030.82,-287.51,-284.19],
    [-990,-287.51,-284.19],[-987.25,-287.51,-284.19],[-986.3,-287.69,-284.19],
    [-984.25,-287.9,-284.19],[-982.14,-288.24,-284.19],[-981.31,-288.42,-284.19],
    [-981.16,-287.55,-284.19]]
  const axis=onRoad(s,'865860595.0')
  for(let i=0;i<=36;i++){
    const [u,t]=islandEdge(i)
    const [x,,z]=axis.at(u,t)
    cuts.push([x,z,-284.19])
  }
  const line=(x:number,a:number,b:number)=>{
    const width=b-a,walk=Math.min(1.235,width*.48)
    const at=(d:number):P=>{
      const z=a+d
      return [x,bed(x,z)+.008+.006*clamp(1-d/walk),z]
    }
    return [0,walk*.5,walk-.069,walk,...[1,2,3,4,5].map(i=>walk+(width-walk)*i/5)].map(at)
  }
  let last=line(...cuts[0])
  for(let j=1;j<cuts.length;j++){
    const [x,a,b]=cuts[j-1],[X,A,B]=cuts[j]
    const n=Math.ceil((X-x)/(x< -990?.475:.182))
    for(let k=1;k<=n;k++){
      const f=k/n,u=x+(X-x)*f,row=line(u,a+(A-a)*f,b+(B-b)*f)
      for(let i=1;i<row.length;i++){
        const joint=i===3,loading=u> -1031.597&&i>3
        const concrete=u> -986.3
        top(last[i-1],last[i],row[i],row[i-1],joint?0xb5b1ab:loading?0xd9d6cf:0xe3dfd9,joint?104:concrete?107:110)
      }
      last=row
    }
  }
  // A154–155. The east stair has a level cycle stand, with a pedestrian
  // route behind it. Stop on the landing side of the steep grass slope.
  const end=(x:number)=>{
    const z=-299.54+.557*(x+998.25)
    const foot=Math.min(z-.006,-299.54+.197*clamp((x+991.5)/2))
    return Array.from({length:9},(_,i):P=>{
      const v=foot+(z-foot)*i/8
      return [x,bed(x,v)+.014,v]
    })
  }
  last=end(-998.216)
  for(let k=1;k<=44;k++){
    const row=end(-998.25+.25*k)
    for(let i=1;i<row.length;i++)
      top(last[i-1],last[i],row[i],row[i-1],i<3?0xe3dfd9:0xd9d6cf,110)
    last=row
  }
}
// A146–147 show a short, chipped concrete wedge at the kerb. The edge
// follows the surveyed street mesh. It is only 0.54 m deep and covers
// the old grate, leaving both the through lane and the tiled edge alone.
export function plazaRamp(top:Quad,side:Quad){
  const widths=[.084,.317,.434,.512,.541,.554,.585,.543,.551,.533,.574,.573,.538,.559,.545,.531,.524,.535,.511,.39,.259,.076]
  const section=(i:number)=>{
    const t=-1.074+i*.089
    const d=widths[i]
    const p=(depth:number,h:number):P=>[
      -1044.2351-.73605*t-.67693*depth,
      -.403-.00894*t+h,
      -287.6383+.67693*t-.73605*depth
    ]
    const toe=.027+(i*3%5)*.0018
    return [p(d+.014,-.012),p(d+.009,toe-.013),p(d-.012,toe),p(d*.54,.065),p(-.019,.109)]
  }
  let a=section(0)
  for(let i=1;i<widths.length;i++){
    const b=section(i)
    for(let j=0;j<4;j++){
      const draw=j>0?top:side
      const ink=[0x615950,0x9e968e,0xc8c3ba,0xc9c6bf][j]
      draw(a[j],b[j],b[j+1],a[j+1],ink,j===0?105:107)
    }
    if(i===1||i===widths.length-1){
      const r=i===1?a:b
      side(r[0],r[2],r[4],[r[4][0],r[0][1],r[4][2]],0x807a70,104)
    }
    a=b
  }
}
export function uphillDetail(s:SurfaceData){
  const axis=onRoad(s,'865860595.0')
  const bed=spurBed(s)
  const floor=(u:number,t:number,h:number):P=>{
    const [x,,z]=axis.at(u,t)
    return [x,bed(x,z)+h,z]
  }
  const taper=(v:number)=>clamp((cushionHalf-Math.abs(v))/(2*cushionStep))
  const cushionApron=(sign:number,t:number,d:number)=>{
    const v=cushionHalf*(2*d-1)
    return floor(cushionStation+sign*(.202+.36*t),v,.024*(1-t)**2*taper(v))
  }
  const cushion=(x:number,y:number,z:number)=>{
    const d=x+987.43,t=z+290.42
    if(Math.abs(d)>.2023||Math.abs(t)>2.583||y<.21||y>.369)return
    const q=cushionProfile.find(a=>Math.abs(d-a[0])<.00072)
    if(!q)return
    const edge=Math.abs(q[0]),paint=edge===.164||edge===.032
    const v=Math.max(-1,Math.min(1,t/2.58))*cushionHalf
    // Unlike the tyre contact, the visible tip sits on the asphalt finish.
    const skirt=edge>.2&&y<.255
    const h=.016+(q[1]+(paint?.004:.001))*taper(v)-(skirt?.041:0)
    return floor(cushionStation+q[0],v,h)
  }
  const build=(top:Quad,face:Quad,rubber?:Quad)=>{
    if(rubber)for(let j=1;j<cushionProfile.length;j++){
      const [u,h]=cushionProfile[j-1],[v,k]=cushionProfile[j]
      const p=(a:number,t:number,l:number)=>floor(cushionStation+a,t,(l+.017)*taper(t))
      for(let i=0;i<20;i++){
        const z=-cushionHalf+cushionStep*i,b=z+cushionStep
        rubber(p(u,z,h),p(u,b,h),p(v,b,k),p(v,z,k),0,105)
      }
    }
    const row=(i:number)=>{
      const [u,,t,grass]=islandEdge(i)
      const rise=.079+.045*clamp(i/7)
      const a=floor(u,t,-.032),b=floor(u,t,rise),c=floor(u,t+.18,rise),d=floor(u,t+.18,-.029)
      const p=(q:number)=>{
        const h=rise*(1-q)+.011*q+.075*Math.sin(q*Math.PI)*clamp((u-4.842)/2.5)
        return floor(u,t+.18+q*grass,h)
      }
      return {a,b,c,d,p}
    }
    let old=row(0)
    face(old.a,old.b,old.c,old.d,0x98978d,104)
    for(let i=1;i<=36;i++){
      const next=row(i)
      face(old.a,old.b,next.b,next.a,0xb6b7b1,104)
      top(old.b,old.c,next.c,next.b,i%4===1?0xd3d2ca:0xdedfd7,104)
      face(old.c,old.d,next.d,next.c,0x9e9f94,104)
      for(let j=0;j<5;j++){
        top(old.p(j/5),old.p((j+1)/5),next.p((j+1)/5),next.p(j/5),0x849454,4)
      }
      old=next
    }
    face(old.a,old.d,old.c,old.b,0x91958c,104)
  }
  return {build,cushion,cushionApron}
}
function uphillHits(s:SurfaceData,place:Place){
  const lay=(q:number[]):Quad=>(a,b,c,d)=>q.push(...a,...b,...c,...a,...c,...d)
  const upper:number[]=[],wall:number[]=[],speed:number[]=[]
  uphillDetail(s).build(lay(upper),lay(wall),lay(speed))
  const parking:number[]=[],retaining:number[]=[]
  parcelParking(s,lay(parking),lay(retaining))
  place('xiyuan-parcel-parking',parking,true)
  place('xiyuan-parcel-parking-edge',retaining)
  const ramp:number[]=[]
  plazaRamp(lay(ramp),()=>{})
  place('xiyuan-parcel-access',ramp,true)
  place('xiyuan-parcel-spur-rim',upper,true)
  place('xiyuan-parcel-spur-foot',wall)
  place('xiyuan-parcel-cushion',speed,true)
}
// Three feet visible in A159–162. Reuse the large tree on the slope,
// then add the two narrower trunks between the step and the shop.
export const shopStems=[[-969.63,-285.39,.101],[-974.1,-285.84,.121]] as const
function slopeTrunk(s:SurfaceData){
  const raw=s.trees,from=s.cell(-971.34,-288.45)
  const i=s.forest.get(from)?.find(j=>Math.abs(raw[j]+971.34)<.018&&Math.abs(raw[j+2]+288.45)<.018)
  if(i===undefined)return
  const x=-976.331,z=-288.21,to=s.cell(x,z)
  const y=s.levels(x,z).find(q=>q.id.includes('parcel-spur-rim'))?.y??s.height(x,z)+.082
  if(from!==to){
    s.forest.set(from,(s.forest.get(from)??[]).filter(k=>k!==i))
    s.forest.set(to,[...(s.forest.get(to)??[]),i])
  }
  raw[i]=x;raw[i+1]=y-.086;raw[i+2]=z;raw[i+3]=5.27;raw[i+4]=12.184
}
export const galleryWest=-1005.682,galleryStair=-966.315
export const galleryLevels=[3.95,7.10,10.25,13.40,16.55,20.37] as const
function galleryContacts(place:Place){
  const deck:number[]=[],rail:number[]=[]
  const plane=(a:P,b:P,c:P,d:P,out:number[])=>out.push(...a,...b,...c,...a,...c,...d)
  for(const [i,h]of galleryLevels.entries()){
    const l=galleryWest,r=i===0?galleryStair:-964.842
    // The signed upper galleries of 614119148 run exactly to z=-284.13.
    // Their walking surface is 210 mm below the top of the tiled fascia.
    const upper=i>0&&i<galleryLevels.length-1
    const floor=upper?h-.21:h,join=upper?-284.128:-282.955
    plane([l,floor,join],[r,floor,join],[r,floor,-284.869],[l,floor,-284.869],deck)
    if(i===galleryLevels.length-1)continue
    plane([l,floor,-284.802],[l,h+.994,-284.802],[galleryStair,h+.994,-284.802],[galleryStair,floor,-284.802],rail)
  }
  place('xiyuan-parcel-gallery-floor',deck,true)
  place('xiyuan-parcel-gallery-rail',rail)
}
export function parcelGrade(s:SurfaceData,place:Place){
  galleryContacts(place)
  uphillHits(s,place)
  slopeTrunk(s)
  cycleContacts(s,place)
  moveStair(s,place)
  streetDetails(s,place)
  raiseBank(s)
  crossingDetails(s,place)
  for(const {i,hull}of deliveryTrikes(s))place('xiyuan-delivery-'+i,hull)
}
