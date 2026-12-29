// SPDX-License-Identifier: MIT
// Huashan, film 06:34–07:08, 07:39, 10:30. The two service roads
// overlook the pool. Only their shoulders rise to meet the tiled walls.
// The basin, running lanes, changing room and stands keep one datum.
import type * as T from 'three'
import type {ContactPage,SurfaceData} from './surface'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'
import type {Place} from './huashanGate'
import {sportsLanding as level,fenceX} from './huashanSports'
import {stadiumRoadX} from './huashanStadium'
import {updateCosts} from './roadCrossing'
import {formerSole} from './hs2StreetGrade'
import {fieldBank,fieldKerb,fieldShop} from './huashanAthletics'

const sat=(t:number)=>Math.max(0,Math.min(1,t))
const smooth=(t:number)=>{t=sat(t);return t*t*(3-2*t)}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const up=(p:P,h:number):P=>[p[0],p[1]+h,p[2]]
const between=(a:P,b:P,t:number):P=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const length=(a:P,b:P)=>Math.hypot(b[0]-a[0],b[2]-a[2])
type Frame=(u:number,h?:number,v?:number)=>P
function frame(a:P,b:P):Frame{
  const d=length(a,b),x=(b[0]-a[0])/d,z=(b[2]-a[2])/d
  return (u,h=0,v=0)=>[a[0]+x*u-z*v,mix(a[1],b[1],u/d)+h,a[2]+z*u+x*v]
}

// Shared bend correction for the imported running surface, kerbs and
// their contact strips. Distances are along the bisector. Each parabolic
// arc has the same tangent as its straight approaches at both ends.
export function roadFillets(line:number[][],runs:number[],sweep?:(index:number,d:number)=>number){
  const bends=line.slice(1,-1).map(([x,z],j)=>{
    const arm=(i:number)=>{
      const u=line[i+1][0]-line[i][0],v=line[i+1][1]-line[i][1],r=Math.hypot(u,v)
      return [u/r,v/r]
    }
    const [a,b]=arm(j),[c,d]=arm(j+1),l=Math.hypot(a+c,b+d)
    return {x,z,u:(a+c)/l,v:(b+d)/l,k:(a*d-b*c)*2/(l*l),j,r:runs[j]??0}
  }).filter(b=>b.r>.01)
  return (x:number,z:number):[number,number]=>{
    let u=x,v=z
    for(const b of bends){
      const dx=x-b.x,dz=z-b.z
      if(Math.abs(dx)>b.r+6||Math.abs(dz)>b.r+6)continue
      const t=Math.abs(dx*b.u+dz*b.v)
      if(t>=b.r)continue
      const side=Math.abs(dz*b.u-dx*b.v)
      if(side>=6)continue
      // Keep the usable outer lane clear even where the old shoulders
      // pinch. At the kerb converge on the surveyed corner more closely.
      const limit=.108+.332*smooth((1.43-side)/.92)
      let r=Math.min(b.r,2*limit/Math.abs(b.k))
      if(sweep&&r<b.r){
        // Signed perpendicular distance to the original tangent. Ease
        // the longer arcs out before reaching surveyed fixed objects.
        const across=(dz*b.u-dx*b.v-b.k*t)/Math.hypot(1,b.k)
        r=mix(r,b.r,sweep(b.j,across))
      }
      if(t>=r)continue
      const move=b.k*(r-t)**2/(2*r)*smooth((6-side)/1.56)
      u-=b.v*move;v+=b.u*move
    }
    return [u,v]
  }
}

// 871201138.0, 865860586.0, 865860596.0, 865860585.0 and the first
// reach of 865860594.0. Offset both kerbs from the same section. The
// track gate, brick landing and athletic field keep their own heights.
const drive=[
  [-1297.78,-60.34,2.30],[-1363.36,-52.95,2.31],[-1364.926,-74.0055,2.325],
  [-1365,-75,2.325],[-1365,-86,2.325],[-1365.1,-105,2.325],[-1365.42,-129.78,2.325],
  [-1365.65,-162,2.325],[-1364.8,-181.3,2.35],[-1362.7,-189.7,2.375],
  [-1358.3,-196.3,2.375],[-1353.31,-202.07,2.375],[-1351.25,-205.74,1.625],
  [-1346.28,-214.58,1.625],[-1344.65,-221.28,1.625],[-1343.44,-223.51,1.625],
  [-1340.84,-224.63,1.625],[-1340.15,-226.55,1.625],[-1339.84,-230,1.625],
  [-1330,-254,1.625],[-1328,-259,1.625],[-1323.38,-267.37,2.3],
  [-1323.942,-271.075,2.3],[-1325.99,-284.59,2.3],[-1326.1104,-294,2.3],
  [-1326.19488,-300.6,2.3]
]
const bend=roadFillets(drive,[0,0,2.1,0,0,0,4.4,3.55,3.32,2.9,0,0,3.1,1.38,1.31,1.05,0,0,0,2.34,0,0,3.55])
const stretches=drive.slice(0,-1).map(([x,z,r],i)=>{
  const [u,v,w]=drive[i+1],l=Math.hypot(u-x,v-z),dx=(u-x)/l,dz=(v-z)/l
  return {x,z,r,w,l,dx,dz}
})
const borders=drive.map(([x,z,r],i)=>{
  const a=stretches[Math.max(0,i-1)],b=stretches[Math.min(i,stretches.length-1)]
  const k=r/(1+a.dx*b.dx+a.dz*b.dz)
  // Carry the contact 35 mm into the joining section. Single-precision
  // tile coordinates otherwise leave a hairline gap at the shared node.
  if(i===0){x-=a.dx*.035;z-=a.dz*.035}
  return {x,z,dx:k*(a.dz+b.dz),dz:-k*(a.dx+b.dx)}
})
// W06X, F0790–0814. The three covers at the start span 5.20 m.
// The white wall and tree line frame a single jointed concrete road.
// Cross sections are [distance south, court lip, pour joint, grass].
// The stone wall is farther east than the road edge. The bend leaves
// less room on the hedge side than on the tiled side (F0824–0829).
const poolSections=[
  [57.5,-1366.12,-1363.70,-1361.39],
  [66,-1368.03,-1364.94,-1361.87],
  [74.6,-1368.48,-1365.16,-1361.98],
  [85,-1368.57,-1365.22,-1361.98],
  [96,-1368.51,-1365.2,-1361.96],
  [109.01,-1368.15,-1365.09,-1361.86],
  [121.24,-1368.21,-1365.23,-1361.95],
  [129.78,-1368.32,-1365.4,-1362.12],
  [135.04,-1368.45,-1365.49,-1362.24],
  [144,-1368.51,-1365.56,-1362.67],
  [162,-1368.59,-1365.65,-1363.05],
  [171.1,-1368.36,-1365.31,-1362.63],
  // F0829–0836. The joint swings away from the hedge before
  // the brick posts. The darker gutter follows the closed gate.
  [178.5,-1368.12,-1364.52,-1361.86],
  [181.3,-1367.68,-1364.04,-1361.34],
  [185,-1366.76,-1363.28,-1360.39],
  [189.13,-1365.52,-1361.92,-1358.81],
  [190.655,-1364.91,-1361.14,-1357.98],
  [194.1,-1362.78,-1359.20,-1355.93],
  [197.85,-1360.4,-1356.94,-1353.34],
  [202.07,-1356.56,-1353.31,-1350.51]
]
const poolBlend=(z:number)=>smooth((-z-58)/10)*smooth((z+202.07)/9.21)
function poolLine(z:number,k:number){
  let i=1
  while(i<poolSections.length-1&&-z>poolSections[i][0])i++
  const a=poolSections[i-1],b=poolSections[i],l=b[0]-a[0],t=sat((-z-a[0])/l)
  const p=poolSections[Math.max(0,i-2)],q=poolSections[Math.min(i+1,poolSections.length-1)]
  const left=(b[k]-p[k])/(b[0]-p[0]),right=(q[k]-a[k])/(q[0]-a[0])
  return mix(a[k],b[k],smooth(t))+l*t*(1-t)*((1-t)*left-t*right)
}
// Keep both directions of the bend on the poured slab. The old
// metre grid sends the return diagonally onto the outer grass bank.
export function linkPool(s:SurfaceData){
  const g=s.roads
  if(!g)return
  const changes=new Map<number,number>()
  for(let z=-201;z<=-180;z++){
    const mid=poolLine(z,2)
    let east=-Infinity
    for(let x=Math.ceil(mid-2.72);x<=mid+4;x++){
      if(!s.levels(x,z).some(q=>q.id.startsWith('surface.hs2-pool-drive-deck')))continue
      east=x
      if(x>mid+2.72)continue
      const k=g.cell(x,z)
      if(k<0||![10,12,36].includes(g.cost[k])||g.walk?.stairs?.has(k)||s.isWet(x,z)||g.bridge(x,z))continue
      const d=Math.abs(x-mid),cost=d<=.82?10:d<=1.6?12:18
      if(g.cost[k]!==cost)changes.set(k,cost)
    }
    if(!Number.isFinite(east)||z< -198||z> -182)continue
    // Price the unpaved bank above the approach from the foot gate.
    // Otherwise the return shortcut cuts across the diagonal kerb.
    for(let x=east+1;x<=east+3;x++){
      const k=g.cell(x,z)
      if(k>=0&&g.cost[k]>0&&g.cost[k]<50&&!g.walk?.stairs?.has(k)&&!s.isWet(x,z)&&!g.bridge(x,z))
        changes.set(k,50)
    }
  }
  updateCosts(g,changes)
}
// The 2 m ground cells dive into the basin under the west edge.
// Continue the crossfall of the dry lane over the mouth of the drain.
function poolBed(s:SurfaceData,x:number,z:number){
  const edge=Math.max(x,-1367.3)
  const h=s.height(edge,z)
  return x< -1366?Math.max(h,s.height(-1366,z)-.031):h
}
function laneGap(x:number,z:number){
  if(x< -1369||x> -1295||z> -49||z< -301.02)return Infinity
  let gap=Infinity
  for(const a of stretches){
    const dx=x-a.x,dz=z-a.z
    const t=dx*a.dx+dz*a.dz
    if(t< -3.5||t>a.l+3.5)continue
    const d=dx*a.dz-dz*a.dx
    if(Math.abs(d)>3.6)continue
    const u=sat(t/a.l),v=t-a.l*u
    gap=Math.min(gap,Math.hypot(d,v)-mix(a.r,a.w,u))
  }
  return gap
}
// Carry the running surface through the bookshop kerb return at Z -294.18.
// The landward edge of that apron is 88 mm over ground. Blend its last
// 20 mm out across the outer metre, keeping the two wheel paths level.
// Continue on the 66 mm running course of the existing hstrack mesh.
const coat=(z:number,x=-1326)=>.066+.002*smooth((z+300.6)/4.6)+
  .020*smooth((x+1325.05)/.96)*smooth((-292.1-z)/1.75)*smooth((z+295.83)/1.65)
// The third arm at the track mouth heads towards the bookshop. Only the
// throat of 613986272.0 is part of this reach. Ease its support back onto
// the original bed before the inside corner of that first-phase street.
const turn=frame([-1323.38,0,-267.37],[-1306.7458,0,-279.5957])
const turnEnd=12
const turnLift=(t:number)=>.068*smooth((turnEnd-t)/4)
function lakeMouth(x:number,z:number){
  if(x< -1325||x> -1309||z< -279||z> -265)return
  const dx=x+1323.38,dz=z+267.37
  const u=.805774*dx-.592223*dz,d=-.592223*dx-.805774*dz
  if(u>=0&&u<=turnEnd+3&&Math.abs(d)<2.155)return {u,d}
}
export function pavement(s:SurfaceData,x:number,z:number){
  if(z<=-300.6&&z>=-349.5&&Math.abs(x-stadiumRoadX(z))<2.31){
    const hits=s.levels(x,z)
    const base=s.height(x,z)
    const street=hits.find(q=>q.id.startsWith('surface.hs2-pool-track-course'))?.y
    const junction=hits.find(q=>q.id.startsWith('surface.huashan-stadium-verge.'))?.y
    if(street!==undefined)return Math.max(street,junction??base)
  }
  const gap=laneGap(x,z)
  const lane=z< -58&&z> -200&&x< -1353&&x> -1369.3
  const lake=lakeMouth(x,z)
  const flare=z> -266.2&&z< -233.92&&Math.abs(x+1339.84+.41*(z+230))<4.73
  if(gap>.85&&!lane&&!lake&&!flare&&!(z>=-239.61&&z<=-205.74&&x>=-1353.6&&x<=-1334.1))return
  const levels=s.levels(x,z)
  const road=levels.find(q=>q.id.startsWith('surface.hs2-pool-drive-deck'))?.y
  if(road===undefined&&flare&&z< -239.61&&Math.abs(x-fieldKerb(z))<.126){
    // In the short flush crossing the two heights coalesce, leaving
    // just the earlier contact. Do not fall back to the bare grid.
    const field=levels.find(q=>q.id.startsWith('surface.huashan-field-drive.'))
    if(field&&Math.abs(field.y-s.height(x,z)-.068)<.014)return field.y
  }
  if(road!==undefined&&z>=-235.88&&z<=-205.74){
    // At One the flared track continues under the rising brick apron.
    // Follow the exposed triangles, excluding the 102 mm kerb and flags
    // that share the same contact page on either side of the opening.
    const apron=levels.find(q=>q.id.startsWith('surface.hs2-inner-walk1-deck-'))
    if(apron&&apron.y>road&&apron.y<road+.08)return apron.y
  }
  if(road===undefined&&z>=-239.61&&z<=-235.16&&Math.abs(x-trackSection(z,1))<.38){
    // Outside the concrete drive, report the installed path, not the
    // buried bank. The sidewalk is a separate physical strip.
    const shoulder=levels.find(q=>q.id.startsWith('surface.hs2-pool-1-deck'))
    if(shoulder)return shoulder.y
  }
  if(road===undefined&&x< -1367.4&&z< -132&&z> -181.32){
    const h=s.height(x,z)
    return levels.find(q=>q.id.startsWith('surface.hs2-pool-0-deck')&&q.y<h+.084)?.y
  }
  if(lake){
    const h=s.height(x,z)
    const apron=levels.find(q=>q.id.startsWith('surface.xiyuan-junction-bookshop')&&q.y<h+.106)
    if(apron&&apron.y>(road??h))return apron.y
    return road
  }
  if(x> -1324.52&&x< -1323.56&&z< -289&&z> -294.3){
    const apron=levels.find(q=>q.id.startsWith('surface.xiyuan-junction-bookshop'))
    if(apron&&apron.y>(road??s.height(x,z))&&apron.y<s.height(x,z)+.108)return apron.y
  }
  if(road!==undefined||gap>.025||z> -258)return road
  // Two first-phase approaches have coincident contact triangles.
  // SurfaceData merges such hits within 5 mm, retaining the older ID.
  const h=s.height(x,z)+coat(z,x)
  return levels.find(q=>Math.abs(q.y-h)<.028&&
    (q.id.startsWith('surface.xiyuan-junction-bookshop')||q.id.startsWith('surface.huashan-field-drive')))?.y
}
// Fine, unpainted centre joint in 0798–0825 and both views of the
// track lane. Stop at the two open intersections. The transverse joints
// are shallower and follow each half of the crowned cross section.
function joint(m:Lot,a:P,b:P,across=false){
  const w=(across?.006:.009)/length(a,b),dx=(b[2]-a[2])*w,dz=(a[0]-b[0])*w
  const p=([x,y,z]:P,side:number):P=>[x+side*dx,y+.006,z+side*dz]
  m.quad(p(a,-1),p(b,-1),p(b,1),p(a,1),across?0x716e68:0x575751,5)
}
function inspectionCover(s:SurfaceData,m:Lot,x:number,z:number,offset=0,bed?:(x:number,z:number)=>number){
  const p=(u:number,v:number,h:number):P=>[x+u,(bed?bed(x+u,z+v):s.height(x+u,z+v)+.068)+offset+h,z+v]
  const face=(i:number,r:number,h:number)=>p(r*Math.cos(i*Math.PI/10),r*Math.sin(i*Math.PI/10),h)
  const mid=p(0,0,.011)
  for(let i=0;i<20;i++){
    const a=face(i,.281,.011),b=face(i+1,.281,.011)
    m.tri(mid,b,a,0x565753,5)
    m.quad(a,b,face(i+1,.302,.013),face(i,.302,.013),0x414540,5)
    m.quad(face(i,.302,.013),face(i+1,.302,.013),face(i+1,.33,.009),face(i,.33,.009),0x85847c,5)
  }
  for(const d of [-.189,.189])m.quad(p(d-.012,-.049,.016),p(d-.012,.049,.016),
    p(d+.012,.049,.016),p(d+.012,-.049,.016),0x353633,5)
}
// Seat the ironwork on the concrete. A shelf of the original survey
// grid runs below the western inlet, so use the actual triangles.
function poolFittings(m:Lot,rows:P[][],s:SurfaceData){
  function top(x:number,z:number){
    const i=rows.findIndex(row=>row[2][2]<=z)
    if(i<=0)throw Error('Missing pool drain section')
    const p=rows[i-1],q=rows[i]
    for(let j=1;j<p.length;j++){
      const a=p[j-1],c=q[j],dx=x-a[0],dz=z-a[2]
      for(const b of [q[j-1],p[j]]){
        const u=b[0]-a[0],v=b[2]-a[2],h=c[0]-a[0],k=c[2]-a[2]
        const r=(dx*k-dz*h)/(u*k-v*h),t=(u*dz-v*dx)/(u*k-v*h)
        if(r>=-1e-6&&t>=-1e-6&&r+t<=1.000001)return a[1]+r*(b[1]-a[1])+t*(c[1]-a[1])
      }
    }
    throw Error('Pool drain outside concrete')
  }
  // F0790–94. Left grate to right lid measures 5.26 m across.
  const court=rows[0][2][2]> -100
  if(court){
    inspectionCover(s,m,poolLine(-75.7,2)+.473,-75.7,0,top)
    inspectionCover(s,m,poolLine(-75.86,2)+2.81,-75.86,0,top)
  }
  const [z,d]=court?[-75.38,-2.449]:[-139.69,-2.56]
  const x=poolLine(z,2)+d
  const face=(a:number,b:number,h:number):P=>[x+a,top(x+a,z+b)+h,z+b]
  const bar=(a:number,b:number,c:number,e:number,h:number,ink:number)=>
    m.quad(face(a,b,h),face(a,e,h),face(c,e,h),face(c,b,h),ink)
  bar(-.238,-.31,.238,.31,.004,0x3b3c39)
  for(const side of [-1,1]){
    const u=side*.222,v=side*.293
    bar(u-.016,-.31,u+.016,.31,.008,0x64645f)
    bar(-.207,v-.017,.207,v+.017,.008,0x64645f)
  }
  for(let i=-5;i<=5;i++)bar(-.207,i*.05-.011,.207,i*.05+.011,.009,0x656760)
}
// f0916–20: the road and the curb must cross the same survey cell.
// At the inside of the bend the original bank is below both surfaces.
function trackBed(s:SurfaceData,x:number,z:number){
  const join=smooth((z+240)/1.2)*smooth((-235.5-z)/1.2)
  return mix(s.height(x,z),s.height(Math.max(-1338,x),z),join)
}
function driveStrip(s:SurfaceData,place?:Place,back?:Lot,pool?:Lot,south?:Lot){
  const grateRows:P[][]=[]
  const deck:number[]=[]
  for(let j=0;j<stretches.length;j++){
    const a=borders[j],b=borders[j+1],n=Math.ceil(stretches[j].l/(j>=12&&j<=18?.26:.633))
    const m=a.z> -105?back:a.z> -185?pool:south
    const lane=j>=1&&j<=10
    if(!place&&(!m||!lane&&a.z> -86||a.z< -259))continue
    // The two ridges beside the last reach run along the 2 m survey grid.
    // Cut both cross sections at the breaks before fading to the old bed.
    const widths=a.z<=-271?[-1,-.917,-.51,0,.51,.822,1]:[-1,-.51,0,.51,1]
    const track=j>=12&&j<=18
    const row=(t:number)=>widths.map(d=>{
      // Keep the east fold exactly on X -1324 up to its final taper.
      // Interpolating across this grid line cuts into the ground.
      const cx=mix(a.x,b.x,t),cz=mix(a.z,b.z,t),sx=mix(a.dx,b.dx,t)
      if(d===-.917&&cz<=-284.59)d=(-1324-cx)/sx
      const [x,z]=bend(cx+d*sx,cz+d*mix(a.dz,b.dz,t))
      if(track&&cz> -239.61&&cz< -205.74){
        // Increasing d goes towards the stadium (west). Use the same
        // samples for visible pavement, joints and collision triangles.
        const w=trackBlend(cz),v=mix(z,cz,w)
        const edge=trackSection(v,d<0?3:1)+(d<0?.14:-.064)
        const lane=mix(x,mix(trackSection(v,2),edge,Math.abs(d)),w)
        // Keep the final strip under the kerb while the centre eases
        // back toward the surveyed line. Otherwise a 4 cm seam opens.
        const u=d===1&&v>=-239.61&&v< -235.16?Math.min(lane,edge):lane
        // F0916–20. Near the south return the outer sample used to
        // fall into the 2 m bank cell beside the track. Extend the
        // carriageway cross-section across its last few centimetres.
        // Do not lift the planted slope, landing or existing track.
        const road=d===1&&v< -239.61?Math.min(u,fieldKerb(v)-.046):u+Math.max(0,-d)*fieldShop(v)
        // The southern pour ends at a transverse cut. Fade the alignment,
        // but keep the wearing course above the old asphalt to the edge.
        return [road,trackBed(s,road,v)+coat(v,road)+.012*trackLift(cz),v] as P
      }
      if(j>=18&&j<=20){
        // F0868–71, F0905–08. Carry the pour to the 2.833 m bookshop
        // kerb and the sloping verge, then return to the lake mitre.
        const shop=j===20?mix(1.402,.634,t)*smooth((cz+267.37)/2.25):
          j===19?mix(1.326,1.402,t):fieldShop(z)
        const bank=z< -259?Math.min(-1329.943-.552*(z+259),-1327.65+.14*(z+264)):fieldKerb(z)
        const u=d===1?mix(x,Math.min(x,bank-.065),smooth((z+267.3)/1.52)):x-d*(d<0?shop:fieldBank(z))
        const h=Math.max(s.height(u,z),s.height(x,z)-.014)
        return [u,h+coat(z,u),z] as P
      }
      if(lane){
        const w=poolBlend(cz),v=mix(z,cz,w)
        const lip=poolLine(v,d>0?1:3),u=mix(x,mix(poolLine(v,2),lip,Math.abs(d)),w)
        // Close the wedge between the tiled threshold and the open
        // pedestrian gate. Stop at the edge of its original paving.
        if(d===1&&v< -196.3&&v> -199.9){
          const toe=v> -197.85?-1360.42-(v+197.85)*.637:-1360.42+(v+197.85)*.219
          const edge=Math.min(u,toe+.083)
          return [edge,poolBed(s,edge,v)+.068+.02*smooth(-v-198.17),v] as P
        }
        return [u,mix(s.height(u,v),poolBed(s,u,v),w)+.068,v] as P
      }
      return [x,s.height(x,z)+coat(z,x),z] as P
    })
    let from=row(0)
    const covers=m&&(j===3||j===6)?[from]:undefined
    for(let i=1;i<=n;i++){
      const to=row(i/n)
      covers?.push(to)
      if(place)for(let k=1;k<to.length;k++)deck.push(...from[k-1],...to[k-1],...to[k],...from[k-1],...to[k],...from[k])
      if(m&&lane&&from[2][2]< -58){
        // Both sides share the cross-section with the contact sheet.
        for(let k=1;k<to.length;k++){
          const ink=k<3?0x96938c:0x94918b
          m.quad(from[k-1],to[k-1],to[k],from[k],ink,5)
          if(i%7===4)joint(m,to[k-1],to[k],true)
        }
        joint(m,from[2],to[2])
      }else if(m&&a.z<=-86&&a.z>=-259&&j!==11){
        if(j>=12&&j<=20&&to[2][2]< -205.74){
          for(let k=1;k<to.length;k++){
            if(k===1&&Math.abs(to[0][2]+232.26)<.8)grateRows.push(to,from)
            const ink=k<3?0x92908b:0x93918d
            m.quad(from[k-1],to[k-1],to[k],from[k],ink,5)
          }
        }
        joint(m,from[2],to[2])
        if(j>=12&&i%8===4)for(let k=1;k<to.length;k++)joint(m,to[k-1],to[k],true)
      }
      from=to
    }
    if(covers&&m)poolFittings(m,covers,s)
  }
  if(place){
    // Follow the oblique east edge of the 344/352 mitre.
    const row=(u:number)=>[-2.125,-1.08,0,1.08,2.125].map(d=>{
      const t=mix(2.26+.535*d,turnEnd,u)
      const [x,,z]=turn(t,0,-d)
      return [x,s.height(x,z)+turnLift(t),z] as P
    })
    let a=row(0)
    for(let i=1;i<=18;i++){
      const b=row(i/18)
      for(let j=1;j<a.length;j++)deck.push(...a[j-1],...b[j-1],...b[j],...a[j-1],...b[j],...a[j])
      a=b
    }
    place('hs2-pool-drive-deck',deck,true)
    // Carry the original 66 mm slab from the end of the signed
    // contact to the junction. The concrete remains exposed on
    // the right where the shoulder of the new apron fades out.
    const slab:number[]=[]
    const cross=(z:number):P[]=>{
      const centre=stadiumRoadX(z)
      return Array.from({length:13},(_,i)=>{
        const x=centre+2.3*(i/6-1)
        return [x,s.height(x,z)+.066,z]
      })
    }
    let before=cross(-300.6)
    for(let i=0;i<=97;i++){
      const after=cross(-301-i*.5)
      for(let j=1;j<after.length;j++){
        slab.push(...before[j-1],...after[j],...after[j-1],...before[j-1],...before[j],...after[j])
      }
      before=after
    }
    place('hs2-pool-track-course',slab,true)
  }
  if(pool){
    inspectionCover(s,pool,-1366.71,-137.45)
    inspectionCover(s,pool,-1364.18,-178.11)
  }
  if(south){
    inspectionCover(s,south,-1339.66,-224.37,.012)
    inspectionCover(s,south,-1339.25,-232.23,.012)
    // Seat the grate in the road strip, whose crossfall differs from the terrain grid.
    const edge=trackSection(-232.18,1),bed=(x:number,z:number):P=>[x,s.height(x,z)+.087,z]
    const grate=(x:number,z:number):P=>{
      const i=grateRows.findIndex((row,i)=>i%2===0&&row[0][2]<=z&&grateRows[i+1][0][2]>=z)
      if(i<0)return bed(x,z)
      const a=grateRows[i],b=grateRows[i+1],t=(z-a[0][2])/(b[0][2]-a[0][2])
      const n=a.length-1,l=between(a[n],b[n],t),r=between(a[n-1],b[n-1],t)
      return [x,mix(l[1],r[1],sat((x-l[0])/(r[0]-l[0])))-.001,z]
    }
    for(let i=0;i<18;i++){
      const x=edge+.091+i*.024,z=-232.26
      south.beam(grate(x,z-.187),grate(x,z+.187),.017,.012,0x55554e)
    }
    const jointStart=trackSection(-232.18,1,true)
    for(let i=0;i<14;i++){
      const x=jointStart+i*.32,z=-231.91+.414*(x-jointStart)
      const p=up(bed(x,z),-.005),q=up(bed(x+.32,z+.13248),-.005)
      south.beam(p,q,.032,.008,0x60615c)
    }
  }
}

// F0912–26: position both sides independently at the side-street opening.
// The expansion joint runs through the two survey covers rather than
// following the middle of a flared intersection.
// Last column: stadium kerb X correction from the shared F0916–20 fit.
// Ease back before the lamp base and the first bollard at the gate.
const laneSections=[
  [-239.61,-1337.66,-1335.91,-1334.17,0],
  [-235.16,-1339.69,-1337.49,-1335.57,0],
  [-232,-1341.15,-1338.27,-1336.96,.19],
  [-230.39,-1341.91,-1338.58,-1337.47,.25],
  [-228,-1343.04,-1339.01,-1337.89,.17],
  [-225.843,-1344.025,-1339.4,-1338.08,0],
  [-224.78,-1344.55,-1339.61,-1337.69,-.14],
  [-222.36,-1345.833,-1340.15,-1335.37,-.32],
  [-221.43,-1346.35,-1340.44,-1337.35,-.39],
  [-220,-1347.064,-1340.96,-1339.22,-.45],
  [-217.4,-1348.32,-1342.14,-1340.95,-.43],
  [-214.9,-1349.4,-1343.47,-1342.58,-.26],
  [-212.82,-1350.22,-1344.75,-1343.72,-.06],
  [-210.9,-1350.96,-1345.99,-1344.48,0],
  [-208.21,-1352.12,-1347.99,-1345.22,0],
  [-205.74,-1353.45,-1350.94,-1345.1,0]
]
function trackSection(z:number,c:number,survey=false){
  let i=1
  while(i<laneSections.length-1&&laneSections[i][0]<z)i++
  const a=laneSections[i-1],b=laneSections[i]
  const d=b[0]-a[0],t=sat((z-a[0])/d)
  const u=laneSections[Math.max(0,i-2)],v=laneSections[Math.min(laneSections.length-1,i+1)]
  const l=(b[c]-u[c])/(b[0]-u[0]),r=(v[c]-a[c])/(v[0]-a[0])
  const x=mix(a[c],b[c],smooth(t))+d*t*(1-t)*((1-t)*l-t*r)
  if(c!==1||survey||z<=-235.16||z>=-210.9)return x
  // Zero end slopes leave the old road unchanged outside the bend.
  const dl=a[0]===-235.16?0:(b[4]-u[4])/(b[0]-u[0])
  const dr=b[0]===-210.9?0:(v[4]-a[4])/(v[0]-a[0])
  return x+mix(a[4],b[4],smooth(t))+d*t*(1-t)*((1-t)*dl-t*dr)
}
const trackLift=(z:number)=>smooth((-205.74-z)/3.4)
function trackBlend(z:number){
  return smooth((z+239.61)/3.6)*trackLift(z)
}

export const formerWall=(x:number,z:number)=>x===-1362&&z>=-127.5&&z<=-126.5
export const poolFine=()=>0

// F0794–0814, W06X. The crown is beside the last engineering
// piers. Delay the fall without moving the cross street or landing.
// F0817–0836, W07G. Ease the descent along the pool and carry it
// into the bend. Meet the original tiled threshold before the gate.
// The values adjust the 2 m grid in metres. Distance runs toward the gate.
const poolFalls:[number,number,number][]=[
  [44,0,0],[56,-0.217,-0.013],[64,-0.389,-0.023],
  [72,-0.546,-0.013],[80,-0.598,0.005],[88,-0.449,0.032],
  [96,-0.085,0.052],[104,0.399,0.055],[110,0.642,0.022],
  [117,0.706,-0.005],[124,0.614,-0.019],[132,0.452,-0.02],
  [137,0.354,-0.018],[144,0.256,-0.009],[150,0.221,0],
  [163,0.388,0.017],[174,0.54,0.011],[179,0.563,-0.009],
  [186,0.265,-0.055],[190,0.079,-0.013],[196,0.02,-0.01],
  [198,0,0]
]
function poolFall(z:number){
  const u=-z
  if(u<=44||u>=198)return 0
  let j=1
  while(u>poolFalls[j][0])j++
  const [a,h,m]=poolFalls[j-1],[b,k,n]=poolFalls[j]
  const span=b-a,t=(u-a)/span
  return mix(h,k,smooth(t))+span*t*(1-t)*((1-t)*m-t*n)
}
function poolShift(x:number,z:number){
  if(x<=-1380||x>=-1354||z>=-44||z<=-198)return 0
  // Taper outside both verges. The last court posts are raised
  // with their plinths. The flat pool floor stays on its own datum.
  const south=mix(smooth((x+1372)/2),smooth((x+1380)/10),smooth((-z-116)/12))
  const west=mix(south,smooth((x+1370)/2),smooth((-z-132)/2))
  const east=mix(smooth((-1358-x)/4),smooth((-1354-x)/6),smooth((-z-60)/10))
  return poolFall(z)*west*east
}
// Recover the previous drive at its original triangulation. The long
// cross-sections at the bend interpolate several 2 m cells, so applying
// the offset directly at a saved foot misses the former concrete.
const formerDrives=new WeakMap<SurfaceData,{deck:Float32Array;height:(x:number,z:number)=>number}>()
function formerDrive(s:SurfaceData){
  const cached=formerDrives.get(s)
  if(cached)return cached
  const cut=new Map<number,number>(),t=s.shape
  for(let x=-1378;x<=-1356;x+=2)for(let z=-196;z<=-46;z+=2){
    const dy=Math.round(poolShift(x,z)*100)
    if(dy)cut.set((z-t.z)/t.step*s.cols+(x-t.x)/t.step,dy)
  }
  const height=(x:number,z:number)=>s.height(x,z,s.grid,cut)
  const prior:SurfaceData=Object.create(s,{height:{value:height}})
  let deck=new Float32Array()
  driveStrip(prior,(id,v)=>{if(id==='hs2-pool-drive-deck')deck=new Float32Array(v)})
  const contact={deck,height}
  formerDrives.set(s,contact)
  return contact
}
export function priorPoolSole(s:SurfaceData,x:number,z:number,shoulder=false){
  if(!s.west?.court||x<=-1370||x>=-1354||z>=-44||z<=-198)return
  const prior=formerDrive(s)
  return shoulder?prior.height(x,z):formerSole(prior.deck,x,z)
}
export function grade(x:number,z:number,old:number){
  return bedLevel(x,z,old)+poolShift(x,z)
}

// The old 2 m bank cut through road 865860596.0 at the pool walk.
// Round off its trough. Keep the 3.6 m footway sloping down inside
// the open gate, apart from the nearly level three-way intersection.
function bedLevel(x:number,z:number,old:number){
  // The toe of the old engineering wall sat on the east wheel path.
  // Its separate 50 cm residuals are removed by poolFine below.
  if(x===-1362&&z===-126)return -.084
  // The west wheel path crosses two former verge returns. Interpolate
  // only those shoulders, leaving the gate apron and running track fixed.
  if(x> -1370&&x< -1366&&z> -102&&z< -98){
    const w=smooth(1-Math.abs(x+1368)*.5)*smooth(1-Math.abs(z+100)*.5)
    return mix(old,1.404+.058*(z+100),w)
  }
  if(x> -1330&&x< -1326&&z> -296&&z< -282){
    // The gate-side 2 m survey column held the height of the *stair*
    // toe for 4 m after the road had already fallen. Restore its fall.
    // gateApron() samples this outside kerb and keeps the step toe fixed.
    const w=smooth(1-Math.abs(x+1328)*.5)*smooth((z+296)*.5)*smooth((-282-z)*.5)
    return mix(old,-4.871+.034*(z+284)+.024*smooth((-z-288)/5),w)
  }
  if(x<=-1371||x>=-1350||z<=-205||z>=-174)return old
  const w=smooth((x+1371)/2)*smooth((-1350-x)/4)*smooth((-174-z)/5)*smooth((z+205)/5)
  const tangent=z+185
  const road=-2.946+.041*(tangent+Math.hypot(tangent,2))*.5+.09*smooth((-188-z)/14)
  const back=-1361-7.045*smooth((z+198)/10)
  const ramp=mix(road,level,sat((back-x)/(back+1370)))
  return mix(old,ramp,w)
}

const corner=-1381.67,poolX=-1371.22,poolZ=-135.04
const course=[[-189.13,-2.72],[-184,-2.58],[-179,-2.28],[-174,-1.94],[-169,-1.57],
  [-164,-1.22],[-159,-.88],[-154,-.54],[-149,-.20],[-144,.08],[-139,.26],[poolZ,.346]]
function coping(x:number,z:number){
  // The first three bays turn west along the lane to Hall 20.
  if(x<poolX-.65)return mix(.886,.346,sat((x-corner)/(poolX-corner)))+poolShift(x,-132)
  for(let i=1;i<course.length;i++){
    const [a,y]=course[i-1],[b,h]=course[i]
    if(z<=b)return mix(y,h,sat((z-a)/(b-a)))+poolFall(z)
  }
  return .346+poolFall(poolZ)
}

// F1271–72. The inset service rooms and stonework at Four now have
// their own contacts in fourEnd(). Two wall-ground panels still run
// down through the drive from the original upper storeys.
function fourReturn(p:Float32Array,i:number){
  let corner=false,west=false,north=false,foot=false,top=false
  for(let j=i;j<i+9;j+=3){
    const x=p[j],y=p[j+1],z=p[j+2]
    if(Math.abs(x+1341.2)<.001&&Math.abs(z+222.4)<.001)corner=true
    else if(Math.abs(x+1342.5)<.001&&Math.abs(z+211.8)<.001)west=true
    else if(Math.abs(x+1333)<.001&&Math.abs(z+222.4)<.001)north=true
    else return false
    if(Math.abs(y+3.51)<.001)foot=true
    else if(Math.abs(y-20.83)<.001)top=true
    else return false
  }
  return corner&&(west!==north)&&foot&&top
}

// F0790–0802. The court-side posts belong in the planted strip, clear
// of the tile face. Move the entire fixture, including the light arm and
// the physical base. Both destinations are in the same 32 m tiles.
const courtLights=[
  {page:'surface.hsreal-lamp.-43.-3',x:-1368.07,z:-71.08,dx:-.97,dy:.545+poolFall(-71.08)},
  {page:'surface.hsreal-lamp.-43.-4',x:-1368.46,z:-105.28,dx:-.43,dy:.545+poolFall(-105.28)}
]

// The legacy retaining wall has a box and its two horizontal courses
// were also exported as small roof supports. Keep every face address,
// including the changing-room roof sharing these pages. Re-form only
// the east foundation and the three south bays beside the corner.
export function contacts(row:ContactPage,p:Float32Array){
  if(row.kind==='hsreal-lamp'&&row.length===12){
    const light=courtLights.find(q=>q.page===row.key)
    if(light&&Math.abs(p[0]-light.x)<.14&&Math.abs(p[2]-light.z)<.14){
      for(let i=0;i<p.length;i+=3){
        p[i]+=light.dx
        p[i+1]+=light.dy
      }
    }
    return p
  }
  if(row.key==='surface.wall-ground.-42.-7'&&row.kind==='wall-ground'){
    // End these faces at the lower edge of the wall-walls fascia.
    for(let i=0;i<p.length;i+=9){
      if(!fourReturn(p,i))continue
      for(let j=i+1;j<i+9;j+=3)if(p[j]<0)p[j]=1.34
    }
    return p
  }
  if(row.key==='surface.wall-ground.-43.-4'&&row.kind==='wall-ground'){
    for(let i=0;i<p.length;i+=9){
      // The long sides of the discarded kerb survive the GLB cut.
      // Two corners at Z -119.70 and -123.10 stand 19–25 cm above
      // the widened slab. Sink whole faces, including their lower edge.
      if(oldPoolKerb(p,i)){
        p[i+1]-=.57;p[i+4]-=.57;p[i+7]-=.57
        continue
      }
      if(!stub(p[i],p[i+2])||!stub(p[i+3],p[i+5])||!stub(p[i+6],p[i+8]))continue
      if(Math.max(p[i+1],p[i+4],p[i+7])<-.45)continue
      p[i+1]-=1.04;p[i+4]-=1.04;p[i+7]-=1.04
    }
    return p
  }
  if(row.kind==='hsreal-barrier'){
    if(row.key==='surface.hsreal-barrier.-43.-6'&&p.length===108){
      for(let i=0;i<p.length;i+=3){
        if(Math.abs(p[i]+1371.28)>.34||p[i+2]<-189.15||p[i+2]>-135.02)return p
      }
      for(let i=0;i<p.length;i+=3){
        p[i]=poolX+(p[i]+1371.28)*.61
        if(p[i+1]>level)p[i+1]=level+.17
      }
    }
    if(row.key==='surface.hsreal-barrier.-44.-5'){
      for(let i=0;i<p.length;i+=3)
        if(Math.abs(p[i]+1371.28)<.015&&Math.abs(p[i+2]-poolZ)<.34)p[i]=corner
    }
  }
  if(row.kind!=='hsreal-roof-921932536')return p
  for(let i=0;i<p.length;i+=9){
    const x=(p[i]+p[i+3]+p[i+6])/3,z=(p[i+2]+p[i+5]+p[i+8])/3
    const east=Math.abs(x+1371.17)<.17&&z> -189.14&&z<poolZ
    const south=x>corner&&x<poolX&&Math.abs(z+134.93)<.19
    if(!east&&!south)continue
    for(let j=i;j<i+9;j+=3){
      const d=east?p[j]+1371.17:p[j+2]+134.93
      if(east)p[j]=poolX+d*.58
      else p[j+2]=poolZ+d*.58
      p[j+1]=coping(p[j],p[j+2])-(Math.abs(d)>.33?.034:.119)
    }
  }
  return p
}

const adjusted=new WeakSet<T.BufferGeometry>()
// Called after the first sports pass. The road meshes share vertices
// with unrelated paths. Work in the current world coordinates once.
export function meshes(root:T.Group,grade:WestGrade){
  root.traverse(obj=>{
    const mesh=obj as T.Mesh,name=obj.name
    if(!mesh.isMesh)return
    const pool=name==='hspool-921932536-2',rail=name==='hspool-verge-0'
    const porch=name==='hsporch-road_mesh-0'
    const basin=name==='hspool-road_mesh-0',lamp=name==='hssouth-lamp-0'
    if(!pool&&!rail&&!porch&&!basin&&!lamp&&!/^(hsengineering|hssouth|hsfarm|hstrack)-road_mesh-0$/.test(name))return
    const g=mesh.geometry
    if(adjusted.has(g))return
    const p=g.getAttribute('position'),c=g.getAttribute('color'),idx=g.index
    if(!p||!idx||!c)return
    const ink=(i:number)=>Math.round(255*c.getX(i))
    if(lamp){
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i)
        for(const light of courtLights){
          if(Math.abs(z-light.z)>.4||x<light.x-.26||x>light.x+2)continue
          p.setXYZ(i,x+light.dx,p.getY(i)+light.dy,z)
        }
      }
      p.needsUpdate=true
    }else if(pool){
      // hspool, final part of 921932536. The pool deck and the terrace
      // are separate runs. Check both ends before removing the old bays.
      const first=3148*3,end=15472*3
      if(idx.count!==24040*3||Math.abs(p.getX(idx.getX(first))+1381.67)>.01||
         Math.abs(p.getZ(idx.getX(end-1))+185.50)>.01)return
      const keep=Array.from(idx.array.slice(0,first))
      g.setIndex(keep.concat(Array.from(idx.array.slice(end))))
    }else{
      const drop=new Uint8Array(p.count)
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i),r=ink(i)
        if(rail){
          if((r===14||r===74)&&x> -1374.3&&z< -195&&z> -205)drop[i]=1
          continue
        }
        // Remove the old double white paint around the bend. Keep
        // the gate entrance, the side road and their existing contacts.
        // The short return at the pedestrian gate overlaps several
        // different finishes of the former road, including its brick lip.
        const gate=x> -1360.92&&x< -1357.12&&z> -200.3&&z< -198.74
        // The next row meets the side road on an oblique seam.
        const throat=x> -1358.73-.81*(z+200)&&x< -1355.13&&z> -203.59&&z< -198.74
        if(basin&&((gate||throat)&&(r===72||r===114||r===123)||gate&&(r===106||r===32))){
          const h=grade.surface.height(x,z)
          if(p.getY(i)>h-.34&&p.getY(i)<h+.28){
            p.setY(i,Math.min(p.getY(i),h+.051))
            continue
          }
        }
        if(basin&&z<=-185&&z> -203.24&&x> -1366.93&&x< -1351.1&&laneGap(x,z)<.68){
          if(r===172||r===177){drop[i]=1;continue}
          const h=grade.surface.height(x,z)
          if(r===32||r===106){
            // The previous lip continues under the flared slab. Where
            // it reappears near the gate, finish it as cast concrete.
            const cover=smooth((z+201.65)/2.65)*smooth((-z-185)/.68)
            p.setY(i,Math.min(p.getY(i),h+.066-.049*cover))
            c.setXYZ(i,.269,.254,.233)
          }
          continue
        }
        // Seat the former narrow lane below the new concrete.
        if((basin||name==='hsengineering-road_mesh-0'||name==='hssouth-road_mesh-0')&&
           z< -60.81&&z> -186.5&&x> -1369.1&&x< -1360.57){
          if(x>poolLine(z,1)-.03&&x<poolLine(z,3)+.03){
            const h=poolBed(grade.surface,x,z)
            if(r===172||r===177){drop[i]=1;continue}
            if(p.getY(i)<h+.34-Math.min(0,poolShift(x,z))&&p.getY(i)>h-.67){
              p.setY(i,Math.min(p.getY(i),h+.014))
              continue
            }
          }
        }
        if(basin)continue
        // These vertices can also be reached by the first-phase lane
        // reprojection below. Keep its copy below the continuous apron.
        const field=porch&&z> -264.87&&z<=-238&&Math.abs(x+1339.84+.41*(z+230))<(z< -259?3.1:2.1)
        if((field||porch&&z> -238&&z< -207.2&&x>trackSection(z,1)-.25&&x<trackSection(z,3)+.72)&&
           (r===32||r===106||r>=49&&r<59)&&p.getY(i)>grade.surface.height(x,z)-.43){
          p.setY(i,grade.surface.height(x,z)+.016)
          c.setXYZ(i,.217,.211,.201)
          continue
        }
        const gap=laneGap(x,z),lake=porch&&lakeMouth(x,z)
        if(gap<.385||lake){
          // First-phase concrete has already been tinted on the athletics
          // approach. Keep that colour, and move only its running face.
          if(porch&&z< -262&&r>=102&&r<=113&&Math.abs(c.getY(i)-.954*c.getX(i))<.006&&
             Math.abs(c.getZ(i)-.855*c.getX(i))<.006){
            const [axis,v]=bend(x,z)
            // Reuse the last interior column of the concrete mesh at the
            // same fold as the contact strip. The previous 575 mm chord
            // cut straight across the fall towards the lake.
            const fold=x> -1324.53&&x< -1324.18&&z< -286&&z> -301.25?
              smooth((-286-z)/3)*smooth((z+301.25)/.85):0
            const u=mix(axis,-1324,fold),h=grade.surface.height(u,v)
            if(Math.abs(p.getY(i)-h)<.32){
              // Keep the old raised bookshop apron on the inside edge.
              const fade=lake?smooth((1.86-lake.d)/.59)*smooth((turnEnd+3-lake.u)/3):0
              const lift=lake?mix(.068,Math.max(.009,turnLift(lake.u)),fade):coat(v,u)
              p.setXYZ(i,u,h+lift,v)
            }
            continue
          }
          if(lake&&r===106&&Math.abs(lake.d)<2.035){
            const h=grade.surface.height(x,z)
            if(Math.abs(p.getY(i)-h)<.32)p.setY(i,h+Math.min(turnLift(lake.u),.048))
            continue
          }
          // The film shows a concrete pour joint and no painted edge
          // stripe. Keep the path mouth but seat it on the running bed.
          if(r===172||r===177){drop[i]=1;continue}
          if(r===32||r===106||r===48||r===114||r===123||r===72){
            const [u,v]=bend(x,z),h=grade.surface.height(u,v)
            const toe=r===48||r===106&&p.getY(i)<h-.43
            if(r===32||gap<-.137&&!toe&&r!==106){
              p.setXYZ(i,u,h+coat(v,u)+(r===32?0:.003),v)
              if(r===32){
                const tint=.213+.009*Math.sin(v*.54)
                const w=smooth((-93-v)/4)*smooth((v+265)/6)
                c.setXYZ(i,mix(c.getX(i),tint+.006,w),mix(c.getY(i),tint,w),mix(c.getZ(i),tint-.011,w))
              }
              continue
            }
            if(r===106&&gap<-.14&&!toe){
              p.setXYZ(i,u,h+.036,v)
              c.setXYZ(i,.217,.211,.201)
              continue
            }
          }
        }
        const far=porch&&z<=-237.9&&z> -265&&Math.abs(x+1339.84+.41*(z+230))<2.21
        const alley=far||porch&&z> -237.9&&z< -202.4&&x< -1334.4&&!(z> -232&&z< -228&&x> -1338.2)
        const cross=porch&&x> -1354&&x< -1346&&z< -199.3&&z> -204.28
        const street=!porch&&x> -1368.18&&z> -205&&z< -93&&x< -1362.25
        if(!alley&&!cross&&!street)continue
        if(r===177||r===172){drop[i]=1;continue}
        if(r===72||r===114||r===123)continue
        if(r!==32&&r!==106&&r!==48&&r!==27&&r!==7)continue
        const h=grade.surface.height(x,z)
        const foot=r===48||r===106&&p.getY(i)-h<-.43
        // The new curved footways meet the road on both sides down to
        // Hall 4. Beyond its corner only the track side follows this run.
        const inset=porch&&r===106&&z< -203.23&&z> -239.61&&x> -1354&&
          (x< -1346.85||z< -204.17)&&
          (z> -223.87?x< -1339.21:x< -1340.8+.41*Math.max(0,-z-229))
        const lift=foot?-.77:inset?.032:r===106?.095:r===32?.058:.073
        p.setY(i,h+lift)
        if(r===32||inset){
          const tint=.213+.009*Math.sin(z*.54)
          const f=far?smooth((z+265)/6):smooth((-93-z)/4)
          c.setXYZ(i,mix(c.getX(i),tint+.006,f),mix(c.getY(i),tint,f),mix(c.getZ(i),tint-.011,f))
        }
      }
      const keep:number[]=[]
      for(let k=0;k<idx.count;k+=3){
        const a=idx.getX(k),b=idx.getX(k+1),d=idx.getX(k+2)
        if(drop[a]||drop[b]||drop[d])continue
        keep.push(a,b,d)
      }
      if(keep.length<idx.count)g.setIndex(keep)
      p.needsUpdate=c.needsUpdate=true
    }
    g.computeBoundingBox()
    g.computeBoundingSphere()
    adjusted.add(g)
  })
}

// Reuse four nearby courtyard trees in the gaps seen at 06:37. The
// two on the west grow in the raised strip behind the green mesh.
const trunks=[
  [-1339.4,-108.7,-1369.54,-111.32,6.82,15.82,1,.458],
  [-1346.4,-177,-1369.28,-120.5,4.54,11.45,0,.481],
  [-1347.6,-110.4,-1361.486,-114.66,5.15,11.74,0,-.021],
  [-1390.9,-108.5,-1361.604,-127.91,3.4,7.35,0,-.03]
]
export function tree(x:number,z:number):[number,number,number,number,number,number]|undefined{
  // The two green crowns bracket the mesh in F0768 and F0786. Keep
  // the mature trunk at the bend behind the fence and on the verge.
  if(Math.abs(x+1368.3)<.025&&Math.abs(z+80.5)<.025)return [-1369.41,-80.5,6.92,12.68,1,.51]
  if(Math.abs(x+1372.12)<.025&&Math.abs(z+62.53)<.025)return [-1372.12,-62.53,5.75,12.82,1,-.064]
  if(Math.abs(x+1358)<.025&&Math.abs(z+47.9)<.025)return [-1358,-47.9,4.57,10.4,0,-.064]
  if(x< -1391||x> -1339||z< -177.1||z> -108.4)return
  for(const [a,b,u,v,r,h,code,dy] of trunks)
    if(Math.abs(x-a)<.025&&Math.abs(z-b)<.025)return [u,v,r,h,code,dy]
}
// F0793–99. The tagged trunk and the next two white stems are on
// the narrow grass strip in front of the engineering retaining wall.
const wallTrees=[
  [-1361.437,-84.91,3.43,9.47],[-1361.304,-92.93,3.04,8.68],[-1361.278,-96.57,3.17,9.16]
]
export function crowns(s:SurfaceData,trees:{p:P;radius:number;h:number;code:number;white:number}[]){
  for(const [x,z,radius,h] of [[-1369.18,-55.43,3.58,11.46],[-1369.81,-63.8,3.32,10.17],
    [-1369.94,-70.73,4.65,13.41],[-1370.21,-89.01,5.83,14.52],[-1370.04,-100.43,4.26,12.71]]){
    const bed=s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-pool-3-deck'))
    trees.push({p:[x,(bed?.y??s.height(x,z))-.071,z],radius,h,code:0,white:1.18})
  }
  for(const [x,z,radius,h] of wallTrees)
    trees.push({p:[x,s.height(x,z)-.04,z],radius,h,code:1,white:1.07})
  // F0910–11 and F1265–70. This whitewashed trunk is between the
  // field wall and the walk. The old terrain drops below the tiles.
  trees.push({p:[-1341.4,level+.16,-237.95],radius:4.18,h:9.68,code:1,white:1.02})
  for(const [x,z,radius,h,code] of [
    [-1352.39,-215.57,4.21,9.82,1],[-1355.32,-208.76,5.27,11.47,0],
    [-1360.09,-206.71,4.61,11.34,1],[-1364.4,-200.24,4.37,10.8,2]
  ])trees.push({p:[x,s.height(x,z)-.12,z],radius,h,code,white:.7})
}
export function paint(s:SurfaceData,heights:Map<number,number>){
  const t=s.trees
  if(Math.abs(t[147*6]+1369.41)<.02&&Math.abs(t[147*6+2]+80.5)<.02)heights.set(147,1.1)
  for(let i=0;i<t.length;i+=6){
    if(t[i]< -1370||t[i]> -1361||t[i+2]< -129||t[i+2]> -111)continue
    for(const [,,x,z] of trunks)
      if(Math.abs(x-t[i])<.023&&Math.abs(z-t[i+2])<.023)heights.set(i/6,1.061)
  }
}

// The low dark kerbs of the old engineering stair remain in two
// detail bands. Bury just the three kerb stubs under the grass strip.
const stub=(x:number,z:number)=>x> -1362.17&&x< -1361.62&&z> -127.68&&z< -120.91
function oldPoolKerb(p:Float32Array,i:number){
  const low=Math.min(p[i+2],p[i+5],p[i+8]),high=Math.max(p[i+2],p[i+5],p[i+8])
  if(low< -129.81||high> -102.89||high-low<5.9)return false
  let crown=-Infinity
  for(let j=i;j<i+9;j+=3){
    const x=p[j],y=p[j+1],z=p[j+2]
    if(x< -1362.71||x> -1361.69||y< -.16||y>1.30)return false
    crown=Math.max(crown,y-.061*(z+123))
  }
  return crown>-.12
}
// F0774–78. The old one-storey glass frontage crosses both extractors.
// Its long apron and coping share vertices with the east wing. Tuck
// only the near end into the service room, keeping the east end fixed.
function serviceFront(p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  const room=band===0&&q===.002&&(
    ox===-1383&&oy===12&&oz===-73||ox===-1327&&oy===13&&oz===-76)
  const trim=band===1&&q===.0005&&ox>=-1352&&ox<=-1335&&oz>=-72&&oz<=-55
  if(!room&&!trim)return
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const x=ox+p[i]*q,z=oz+p[i+2]*q
    if(x< -1356.91||x> -1340.89||z< -64.51||z> -60.69)continue
    const y=oy+p[i+1]*q,kind=ink[j+3],rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
    if(y< -.27||y>7.38)continue
    const wall=room&&(kind===11&&rgb===0xb05941||kind===2&&rgb===0xa39384)
    const pane=room&&kind===6&&y>=3.89&&y<=5.87
    const frame=kind===0&&(rgb===0xd8ceba&&y>=6.52||rgb===0x8d867a&&room||
      y>=3.81&&y<5.95&&rgb===(trim?0xe2ddd0:0xb1bab7))
    if(!wall&&!pane&&!frame)continue
    const u=x< -1353.89?-1353.89+(x+1353.89)*.12:x
    const v=-64.51+(z+64.51)*.453
    p[i]=Math.round((u-ox)/q)
    p[i+2]=Math.round((v-oz)/q)
  }
}
export function drape(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  serviceFront(p,ink,ox,oy,oz,q,band)
  // F0914: the small monitoring post stands beside the cross drain.
  // Retire the obsolete oversized mast, including the old foot in both
  // adjoining tiles. Reseat its vertices below the footway in every LOD.
  if(Math.abs(ox+1343.5)<q*32768+3&&Math.abs(oz+226.7)<q*32768+4){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      if(ink[j+3]!==0)continue
      const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
      if(rgb!==0x797b72&&rgb!==0xb6c0be&&rgb!==0x4c5558)continue
      const x=ox+p[i]*q,z=oz+p[i+2]*q,y=oy+p[i+1]*q
      if(x< -1344.55||x> -1342.42||z< -229.4||z> -223.85)continue
      if(rgb===0x797b72&&(z< -227.53||z> -225.78||y< -4.21||y> -2.45))continue
      const dy=Math.round((-4.28+(y+4)*.012-oy)/q)
      if(Math.abs(dy)<32768)p[i+1]=dy
    }
  }
  // On the bookshop bend the inset drain is a separate WSP part.
  const well=ox===-1320&&oz===-264&&oy===-3&&band===1
  const slats=ox===-1324&&oz===-266&&oy===-4&&band===2
  if((well||slats)&&q===.0005){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
      if(ink[j+3]!==0||rgb!==(well?0x515b5c:0x8f9494))continue
      const x=ox+p[i]*q,z=oz+p[i+2]*q
      if(x< -1322||x> -1320.41||z< -267.39||z> -266.02)continue
      const h=Math.round((s.height(x,z)+(well?.068:.071)-oy)/q)
      if(h>=-32768&&h<32768)p[i+1]=Math.min(p[i+1],h)
    }
  }
  const extent=q*32768
  if(band>2||ox+extent< -1367||ox-extent> -1360||oz+extent< -133||oz-extent> -67)return
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const k=ink[j+3]
    const paving=k===0&&ink[j]===181&&ink[j+1]===173&&ink[j+2]===153
    if(k!==4&&k!==40&&k!==41&&!paving)continue
    // Adjacent 2 mm pages round the same two grass corners on the
    // retired stair apron in opposite directions. Match the west page
    // before sampling height, including all copies on this triangle fan.
    if(ox===-1370&&oy===12&&oz===-113&&q===.002&&band===0&&k===4&&
      ink[j]===153&&ink[j+1]===183&&ink[j+2]===97&&p[i]===4188&&
      (p[i+2]===-6937||p[i+2]===-6875))p[i]--
    const x=ox+p[i]*q,z=oz+p[i+2]*q
    // F0788–94. Two short remnants of the former kerb run parallel
    // to the new verge. The outer tip swings to rail = -1366.17845
    // at Z -78.711. Leave the stepped entrance and its drain alone.
    const rail=x-.05*(z+70),y=oy+q*p[i+1]
    if(band>0&&z> -79.53&&z< -68.03&&y>2.03&&y<2.34&&
      (rail> -1366.53&&rail< -1366.17||rail> -1362.21&&rail< -1361.90)&&
      (k===40&&ink[j]===153&&ink[j+1]===149&&ink[j+2]===138||
        k===41&&ink[j]===126&&ink[j+1]===119&&ink[j+2]===106)){
      const h=Math.round((s.height(x,z)-.095-oy)/q)
      if(h>=-32768&&h<32768)p[i+1]=Math.min(p[i+1],h)
      continue
    }
    // At 06:39–06:43 the lane meets grass directly on the tree side.
    // Both the top and the foot of the discarded edge intrude into 345.
    if(x> -1363.58&&x< -1362.47&&z> -132.35&&z< -67.16&&
       (k===40&&ink[j]===153&&ink[j+1]===149&&ink[j+2]===138||
        k===41&&ink[j]===126&&ink[j+1]===119&&ink[j+2]===106)){
      const h=Math.round((s.height(x,z)-.056-oy)/q)
      if(h>=-32768&&h<32768)p[i+1]=Math.min(p[i+1],h)
      continue
    }
    if(x< -1363.32||x> -1360.9||z< -130.81||z> -67.16)continue
    // The grass follows the wall to z=-67.16, but the discarded
    // paving stops at the first lip of the surveyed Engineering 33
    // apron. Both pages share its granite edge at z=-80.70.
    if(k===4||paving&&x> -1362.94&&z< -80.7){
      const h=Math.round((s.height(x,z)-.092-oy)/q)
      if(h>=-32768&&h<=32767)p[i+1]=Math.min(h,p[i+1])
    }else if(stub(x,z)&&oy+p[i+1]*q<.82&&
      (ink[j]===126&&ink[j+1]===119||ink[j]===153&&ink[j+1]===149)){
      const n=p[i+1]-Math.round(1.04/q)
      if(n>=-32768)p[i+1]=n
    }
  }
}

type Write=(m:Lot,text:string,at:(x:number,y:number)=>P,color:number)=>void
type Strip={m?:Lot;deck:number[];walls:number[];write?:Write}
function panel(part:Strip,a:P,b:P,c:P,d:P,color:number,kind=105,support=false){
  if(part.m)part.m.quad(a,b,c,d,color,kind)
  else{
    const dest=support?part.deck:part.walls
    dest.push(...a,...b,...c,...a,...c,...d)
  }
}
const ivory=0xe7dfc9,iron=0x393431,rose=0xd79b8d,grout=0x986b60
// Each pier consists of two narrow, tiled blades and four white ties.
// On the pool side a shorter inset web closes the lower two openings.
function pier(m:Lot,p:P,direction:P,pool:boolean,tall=false,trackHeight=0){
  const at=frame(p,[direction[0],p[1],direction[2]])
  const l=trackHeight?.278:tall?.425:.322,space=trackHeight?.146:tall?.21:.176
  const height=trackHeight||(tall?2.24:1.99),w=trackHeight?.414:tall?.51:.392
  const ties=trackHeight?[.29,.71,1.116,1.54].map(h=>h*height/1.99):[.29,.71,1.116,height-.45]
  const member=(u:number,v:number,span:number,width:number,y:number,h:number,c:number)=>
    m.beam(at(u-span/2,y,v),at(u+span/2,y,v),width,h,c)
  for(const side of [-1,1]){
    const x=side*(space+l*.5)
    member(x,0,l,w,(height-.4)/2,height+.4,rose)
    // Tile courses and deep vertical reveals on both exposed faces.
    for(const sign of [-1,1]){
      const face=(a:number,y:number):P=>at(x+a,y,sign*(w*.5+.004))
      for(let j=1;j<6;j++){
        const a=l*(j/6-.5)
        m.quad(face(a-.004,-.34),face(a+.004,-.34),face(a+.004,height),face(a-.004,height),grout)
      }
      for(let j=1;j<12;j++){
        const y=-.34+j*(height+.34)/12
        m.quad(face(-l/2,y),face(l/2,y),face(l/2,y+.006),face(-l/2,y+.006),0xb18073)
      }
    }
    const edge=(v:number):P=>at(x+side*(l*.5+.004),height,v)
    for(let j=1;j<5;j++){
      const v=w*(j/5-.5)
      m.quad(edge(v-.004),edge(v+.004),up(edge(v+.004),-height-.32),up(edge(v-.004),-height-.32),grout)
    }
    member(x,0,l+.008,w+.009,height+.009,.018,0xd2b5a3)
    for(const h of [ties[0],ties[3]])member(x,0,l+.016,w+.021,h,.06,ivory)
  }
  if(pool)member(0,-.064,2*space,.19,.398,1.336,0xc68773)
  for(const h of ties)member(0,-.018,2*space,.277,h,.061,ivory)
}
function sign(m:Lot,at:Frame,x:number,write?:Write){
  const sheet=(w:number,h:number,d:number,c:number)=>
    m.quad(at(x-w,1.19-h,d),at(x+w,1.19-h,d),at(x+w,1.19+h,d),at(x-w,1.19+h,d),c)
  sheet(.236,.151,.028,0xf3c470)
  sheet(.223,.14,.034,0xa53123)
  // The small plate at 06:47 is legible. No lettering on the blurred
  // pool notice or the reverse of the sign at the street corner.
  write?.(m,'严禁攀爬',(u,v)=>at(x+(u-1.5)*.102,1.265-.147*v,.041),0xffdf85)
}
// The low sill follows the fall of the pavement. The finials remain
// vertical. The thin scrolls share the two rails framing the top course.
function fence(part:Strip,a:P,b:P,pool=false,plate=false,first=true,last=true,stoneBase=false,
  openLeft=false,openRight=false,trackHeight=0){
  const m=part.m,span=length(a,b),base=frame(a,b)
  const scale=trackHeight?.835:1
  const at:Frame=(u,h=0,v=0)=>base(u,h>0?h*scale:h,v)
  if(!m){
    panel(part,stoneBase?up(a,-.337):[a[0],level-.38,a[2]],stoneBase?up(b,-.337):[b[0],level-.38,b[2]],up(b,1.75),up(a,1.75),0)
    return
  }
  if(first)pier(m,a,b,pool)
  if(last)pier(m,b,a,pool,false,trackHeight)
  const edge=(p:P):P=>[p[0],level-.28,p[2]]
  // Retaining face seen from inside the pool, not a second raised kerb.
  if(!stoneBase)for(const side of [-1,1]){
    const l=at(0,-.06,side*.176),r=at(span,-.06,side*.176)
    m.quad(l,r,edge(r),edge(l),side>0?0xa67862:0x948370)
  }
  m.beam(at(0,-.146),at(span,-.146),.368,.234,0xb67a66)
  m.beam(at(0,-.034),at(span,-.034),.41,.068,0xd6cab4)
  m.beam(at(0,-.072,.193),at(span,-.072,.193),.023,.021,0x725b4c)
  const left=openLeft?0:.403,right=span-(openRight?0:.403),n=Math.max(1,Math.round((right-left)/.143))
  const step=(right-left)/n
  for(let i=0;i<n;i++){
    const u=left+(i+.5)*step
    m.quad(at(u,-.24,.186),at(u+.007,-.24,.186),at(u+.007,-.064,.186),at(u,-.064,.186),0x865748)
  }
  for(const h of [1.364,1.503])m.beam(at(left,h),at(right,h),.038,.026,iron)
  for(let j=0;j<=n;j++){
    const u=left+j*step,tip=!pool||j%3!==1
    m.beam(at(u-.009,.785),at(u+.009,.785),.022,1.574*scale,iron)
    if(tip){
      m.tri(at(u-.026,1.57),at(u+.026,1.57),at(u,1.686),iron)
      m.tri(at(u,1.57,-.025),at(u,1.57,.025),at(u,1.686),0x4f4640)
      m.quad(at(u-.02,1.533,.012),at(u+.02,1.533,.012),at(u+.02,1.55,.012),at(u-.02,1.55,.012),0x594b40)
    }
    if(j===n)continue
    const ring=(i:number,f:number)=>at(u+step*(.5+f*Math.cos(Math.PI*i/4)),1.434+.143*f*Math.sin(Math.PI*i/4))
    for(let i=0;i<8;i++)m.quad(ring(i,.5),ring(i+1,.5),ring(i+1,.435),ring(i,.435),0x463a34)
  }
  if(plate)sign(m,at,span*.54,part.write)
}

function hedge(m:Lot,a:P,b:P,h:number,width:number){
  const d=length(a,b),at=frame(a,b),n=Math.max(2,Math.round(d/.28))
  for(let i=0;i<n;i++){
    const u=(i+.5)*d/n,e=(m.rand()-.5)*.066
    if(i%2===0)m.pipe(at(u,-.04),at(u+.05,.37),.021,0x6e5a42,4)
    for(const side of [-1,1]){
      const v=(side*.249+m.rand()*.063)*width
      m.plant(at(u,.118,v),h*.858+e,3)
      m.plant(at(u+.047,h*.44,v*.61),h*.65+e,i%4===1?2:3)
    }
  }
}
// Narrow pale tiles return around the outside of the planted strip.
// The gutter follows the original lane seam. The sloping soil does not
// introduce an additional shelf beneath the existing carriageway.
function bed(part:Strip,a:P,b:P,c:P,d:P){
  const m=part.m,span=length(a,b),at=frame(a,b)
  panel(part,a,b,c,d,0x8a9956,4,true)
  const drop=(p:P):P=>[p[0],Math.min(p[1]-.6,level-.24),p[2]]
  panel(part,a,b,drop(b),drop(a),0x988e7f)
  if(!m)return
  m.beam(at(0,-.013,.014),at(span,-.013,.014),.174,.054,0xdcd6c5)
  const n=Math.ceil(span/.065)
  for(let i=0;i<n;i++){
    const l=span*i/n,r=span*(i+1)/n-.006
    m.quad(at(l,-.431,.01),at(r,-.431,.01),at(r,-.034,.01),at(l,-.034,.01),
      [0xc7c3b9,0xccc8bd,0xbebcb2,0xd1ccc2][(i*7)%4])
  }
  for(let i=1;i<=4;i++){
    const y=-.037-i*.096
    m.quad(at(0,y,.014),at(span,y,.014),at(span,y+.007,.014),at(0,y+.007,.014),0x918777)
  }
}

const gateA:P=[-1360.69,-2.867,-198.23],gateB:P=[-1361.65,-2.867,-203.45]
const east=(z:number)=>z>=-162?-1365.65+(z+162)*.23/32.22:
  z>=-181.3?-1365.65-(z+162)*.85/19.3:-1364.80-(z+181.3)*.25-.067
function poolEdge(s:SurfaceData,part:Strip){
  const m=part.m
  if(m)m.finishKind=105
  const wall=(z:number):P=>[poolX,coping(poolX,z),z]
  const front=(z:number):P=>{
    // F0810, F0818–0827. The white tiled face loses height along
    // the descent. Keep the overhanging edge over the lateral drain.
    const f=smooth((-z-171)/13),w=poolBlend(z)
    const x=mix(east(z)-2.585,poolLine(z,1)-.213,w)
    const rise=.50-.234*smooth((-z-135)/20)-.134*smooth((-z-163)/14)
    return [x,mix(s.height(Math.max(x,-1368),z)+.478-.218*f,poolBed(s,x,z)+.068+rise,w),z]
  }
  const south=(x:number):P=>[x,coping(x,poolZ),poolZ]
  const low=(x:number):P=>[x,s.height(x,-131.984)+.487,-133.46-.029*Math.max(0,-1375-x)]
  // F0812–14. Hold the tiled corner three metres off the concrete
  // joint. The broad radius turns inside the original pillar line.
  const start=front(poolZ)
  const inner=south(poolX),toe=low(poolX),lip=poolLine(poolZ,1)+.01
  const rim=(x:number):P=>[x,s.height(x,-131.94)+.064,-131.94]
  const paving=(a:P,b:P,c:P,d:P)=>panel(part,a,b,c,d,0x83827f,5,true)
  const joints=[corner,-1376.43,poolX]
  for(let i=1;i<joints.length;i++){
    const a=south(joints[i-1]),b=south(joints[i])
    const p=low(a[0]),q=low(b[0])
    fence(part,a,b,true,false,i===1,true)
    bed(part,p,q,b,a)
    // The old 2 m grid dives down to the pool immediately behind the
    // junction. Carry the dry lane to the actual toe of the planter.
    for(let j=0;j<12;j++){
      const cut=(k:number)=>{
        const x=mix(p[0],q[0],k/12),r=rim(x)
        return [r,[x,r[1],low(x)[2]] as P]
      }
      const [l,u]=cut(j),[r,v]=cut(j+1)
      paving(l,r,v,u)
    }
    if(m){
      const l=between(p,a,.34),r=between(q,b,.34)
      if(i===1)hedge(m,l,r,.68,.91)
      else{
        hedge(m,between(l,r,.12),between(l,r,.56),.608,.7)
        hedge(m,between(l,r,.825),r,.663,.79)
      }
    }
    if(i===1)panel(part,p,a,up(a,-3.87),up(p,-3.87),0xaba293)
  }
  const arc=(i:number)=>{
    const t=i/16,w=t*Math.PI/2
    const a:P=[mix(poolX,start[0],Math.sin(w)),mix(toe[1],start[1],t),mix(poolZ,toe[2],Math.cos(w))]
    const z=mix(-131.94,poolZ,sat(2*t-1))
    const b:P=i<=8?rim(mix(poolX,lip,2*t)):[lip,poolBed(s,lip,z)+.058,z]
    const h=mix(rim(a[0])[1],poolBed(s,lip,a[2])+.036,t)
    return {a,b,foot:[a[0],h,a[2]] as P}
  }
  for(let i=0;i<16;i++){
    const a=arc(i),b=arc(i+1)
    paving(a.b,b.b,b.foot,a.foot)
    panel(part,a.a,b.a,up(b.foot,-.3),up(a.foot,-.3),i%4?0xd2cfc1:0xcac8bc)
    if(m){
      m.tri(a.a,b.a,inner,0x869459,4)
      m.beam(up(a.a,-.013),up(b.a,-.013),.156,.055,0xdcd6c5)
      if(i%2===0){
        const plant=between(a.a,inner,.342)
        m.pipe(plant,up(plant,.36),.021,0x775e41,4)
        m.plant(up(plant,.11),.645,3)
        m.plant(up(between(a.a,inner,.49),.24),.474,3)
      }
    }else part.deck.push(...a.a,...b.a,...inner)
  }
  // 06:45–06:54. The four red notices stand three, two and two
  // openings apart. Nine equal bays meet both fixed corner piers.
  const stations=Array.from({length:10},(_,i)=>mix(poolZ,-189.13,i/9))
  for(let i=1;i<stations.length;i++){
    const a=wall(stations[i-1]),b=wall(stations[i])
    const p=front(a[2]),q=front(b[2])
    fence(part,a,b,true,i===1||i===4||i===6||i===8,false,true)
    if(a[2]> -181.3&&b[2]< -181.3){
      const elbow=front(-181.3),returnWall=between(a,b,(-181.3-a[2])/(b[2]-a[2]))
      bed(part,p,elbow,returnWall,a)
      bed(part,elbow,q,b,returnWall)
    }else bed(part,p,q,b,a)
    if(q[2]>=-183.13){
      const n=Math.ceil(length(p,q)/.59)
      const gutter=(k:number,r:number):P=>{
        // The 2 m ground cells fall sharply inside the planted bank.
        // Grade the drain from the outside edge of the running face.
        const [v,,z]=between(p,q,k/n)
        // Follow the widening drive. At the rounded corner continue
        // the gutter to the bend instead of leaving a crescent of soil.
        const w=poolBlend(z),lip=mix(east(z)-2.35,poolLine(z,1),w)+.008
        return [mix(v,lip,r),mix(s.height(lip,z),poolBed(s,lip,z),w)+.036+.022*r,z]
      }
      for(let k=0;k<n;k++)panel(part,gutter(k,0),gutter(k,1),gutter(k+1,1),gutter(k+1,0),
        k%4===3?0x8c8c82:0x96958c,107,true)
    }
    if(m){
      const along=(t:number)=>between(between(p,a,.377),between(q,b,.377),t)
      if(i%2===1)hedge(m,along(0),along(.99),.686,.95)
      for(let j=0;j<52;j++){
        const t=m.rand()
        m.plant(between(between(p,q,t),between(a,b,t),.12+.78*m.rand()),.146+.065*m.rand(),j%3?2:5)
      }
    }
  }
  // The enclosure turns diagonally towards the gate. Keep the
  // projecting cap outside the paved width all the way round the bend.
  const end=wall(-189.13),outer=front(-189.13)
  const bend:P=[-1367.26,-2.758,-194.17],last:P=[gateA[0],-2.711,gateA[2]]
  // F0832–36: the two tall jambs of the closed gate precede the
  // shorter return beside the field. Keep the existing perimeter.
  const jamb=between(bend,last,.724)
  fence(part,end,bend,true,false,false,false)
  fence(part,jamb,last,true,false,false,false,false,false,true)
  panel(part,[bend[0],level-.38,bend[2]],[jamb[0],level-.38,jamb[2]],up(jamb,.054),up(bend,.054),0xa19482)
  if(m){
    const a=up(bend,.222),b=up(jamb,.222),mid=between(a,b,.5)
    for(const side of [-1,1]){
      const post=side<0?a:b
      pier(m,post,mid,false,true)
      const clearance=.47/length(post,mid)
      gateLeaf(m,up(between(post,mid,clearance),-.157),up(between(post,mid,.993),-.157),side,true)
    }
  }else panel(part,bend,jamb,up(jamb,2.04),up(bend,2.04),0x783b34)
  // F0832–0836. The top and foot of the tiled threshold agree
  // to 0.11–0.12 m in five views. Keep this rise along the diagonal.
  const step=(x:number,z:number):P=>[x,poolBed(s,x,z)+.068+.111,z]
  const edge=step(-1365.002,-190.655)
  panel(part,outer,edge,bend,end,0x9da86e,4,true)
  panel(part,outer,edge,up(edge,-1.55),up(outer,-1.55),0xb7b1a1)
  const curb=step(-1360.42,-197.85)
  panel(part,edge,curb,last,bend,0xb7b4a9,107,true)
  panel(part,edge,curb,up(curb,-1.37),up(edge,-1.37),0xb7b1a1)
  if(!m)return
  hedge(m,between(outer,end,.4),between(edge,bend,.38),.56,.94)
  const inset=frame(edge,curb),run=length(edge,curb)
  const channel=(t:number,v:number):P=>{
    const [x,,z]=inset(t,0,v)
    return [x,poolBed(s,x,z)+.076,z]
  }
  for(let i=0;i<22;i++){
    const l=run*i/22,r=run*(i+1)/22
    m.quad(channel(l,.008),channel(l,.202),channel(r,.202),channel(r,.008),0x48443e,5)
    for(let j=0;j<5;j++){
      const p=mix(l,r,(j+.5)/5)
      m.beam(channel(p,.016),channel(p,.193),.034,.009,0x65635f)
    }
  }
  // The old road triangles terminate on a mitred bend, not on the
  // previous straight centreline. Return the narrow channel to the kerb.
  const turns=[front(stations[7]),front(-181.3),front(stations[8]),outer,edge,curb]
  for(let i=1;i<turns.length;i++){
    const p=turns[i-1],q=turns[i],at=frame(p,q)
    const n=Math.ceil(length(p,q)/.534)
    const gutter=(j:number,t:number):P=>{
      const [x,,z]=at(length(p,q)*j/n,0,t)
      return [x,s.height(x,z)+.042,z]
    }
    for(let j=0;j<n;j++)m.quad(gutter(j,-.21),gutter(j+1,-.21),gutter(j+1,.493),gutter(j,.493),0xa5a196,107)
    if(i>=4)m.beam(at(0,-.02,-.073),at(length(p,q),-.02,-.073),.141,.044,0xd8d1c0)
  }
}

function gateway(s:SurfaceData,part:Strip){
  const m=part.m
  if(m)m.finishKind=105
  const mid=between(gateA,gateB,.5),span=length(gateA,gateB),at=frame(gateA,gateB)
  const mouth=(u:number,v:number):P=>{
    const [x,,z]=at(span/2+u,0,v)
    return [x,s.height(x,z)+.088,z]
  }
  // The side leaves open inwards along the registered walk hs.path.pool.
  for(const side of [-1,1]){
    const u=span/2+side*(span/2-.38)
    const a=up(mouth(u-span*.5,0),.061),b=up(mouth(u-span*.5-side*.918,-1.991),.061)
    const p=side<0?gateA:gateB
    if(m){
      if(side>0)pier(m,up(p,.36),mid,false)
      else m.pipe(up(p,.082),up(p,2.096),.059,iron,8,true)
    }
    if(!m)panel(part,up(a,-.102),up(b,-.102),up(b,1.975),up(a,1.975),0x783b34)
    const base=mouth(side*1.976,-.42),head=mouth(side*1.976,-9.8)
    if(!m)panel(part,base,head,up(head,.92),up(base,.92),0xadaba0)
    if(!m)continue
    gateLeaf(m,a,b,side,false)
    for(const h of [.493,.923])m.pipe(up(base,h),up(head,h),.034,0xa8a99e,6)
    for(let j=0;j<=8;j++){
      const p=between(base,head,j/8)
      m.pipe(up(p,-.14),up(p,.937),.026,0xaeb0a6,6)
    }
  }
  // Leave the street on the current ground. The walk falls only after
  // the threshold and rejoins the old pool path near X=-1374.
  for(let j=0;j<24;j++)for(let k=0;k<8;k++){
    const x=(k-4)*.46,t=.42-j*.52
    panel(part,mouth(x,t),mouth(x+.46,t),mouth(x+.46,t-.52),mouth(x,t-.52),j%3===0?0xbbb4a4:0xcac2b0,107,true)
  }
  if(m){
    // Drop the channel into its bed so the grate meets the paving.
    const a=up(mouth(-1.925,.524),-.011),b=up(mouth(1.925,.524),-.011)
    m.beam(a,b,.183,.016,0x686559)
    for(let j=0;j<39;j++){
      const p=between(a,b,(j+.5)/39)
      m.beam(up(p,.012),up([p[0]+.12,p[1],p[2]-.022],.012),.023,.012,0x373731)
    }
  }
}

function gateLeaf(m:Lot,a:P,b:P,side:number,arched:boolean){
  const door=frame(a,b),l=length(a,b)
  const high=(t:number)=>arched?1.68+.187*(1-Math.cos(Math.PI*t)):1.903
  for(let j=0;j<18;j++){
    const q=j/18,r=(j+1)/18
    for(const h of [0,-.18])m.beam(door(q*l,high(q)+h),door(r*l,high(r)+h),.062,.05,iron)
    const k=l*(q+r)/2
    m.beam(door(k-.014,high(q)*.5),door(k+.014,high(q)*.5),.038,high(q),0x482e2b)
    if(arched){
      const y=high(k/l)
      m.beam(door(k-.041,.924),door(k+.041,.924),.031,1.082,0x6c433d)
      m.pipe(door(k,y),door(k,y+.077),.012,iron,5)
      m.tri(door(k-.024,y+.062),door(k+.024,y+.062),door(k,y+.163),iron)
      m.tri(door(k,y+.062,-.022),door(k,y+.062,.022),door(k,y+.163),iron)
    }
  }
  for(const h of [.061,.248])m.beam(door(0,h),door(l,h),.052,.071,iron)
  for(const k of [0,l])m.pipe(door(k),door(k,high(k/l)+.065),.041,iron,6,true)
  for(const h of [.41,1.34])m.pipe(door(-.039,h),door(-.039,h+.204),.041,0x8e7a5a,6,true)
  if(!arched)return
  // F0832–35: a tall blue notice and two smaller frames.
  const plate=(u:number,y:number,w:number,h:number,ink:number)=>{
    const at=(x:number,v:number,d:number)=>door(u-side*x,y+v,-side*d)
    const layer=(r:number,s:number,d:number,c:number)=>
      m.quad(at(-r,-s,d),at(r,-s,d),at(r,s,d),at(-r,s,d),c)
    layer(w/2,h/2,.044,0xcec7b3)
    layer(w/2-.017,h/2-.017,.05,ink)
  }
  if(side<0){
    plate(l-.937,1.373,.429,.535,0x4c5462)
    plate(l-.371,1.347,.594,.969,0x354e6c)
  }else plate(l-.34,1.372,.436,.532,0x786f61)
}

// Paired sections along the surveyed western kerb of 865860585.0.
// F0912–24: the walk carries the mast behind a continuous kerb.
// The existing fieldDrive endpoint and the gate return stay fixed.
const shoulder=[
  [-1361.65,-203.45,-1360.769,-202.849],[-1357.29,-205.8,-1356.054,-203.57],
  [-1353.72,-209.02,-1353.83,-205.17],[-1351.45,-213.01,-1350.213,-210.898],
  [-1350.36,-217.52,-1348.105,-215.181],[-1347.64,-222.15,-1346.015,-221.869],
  [-1345.73,-225.71,-1344.546,-224.78],[-1345.26,-227.16,-1344.036,-225.843],
  [-1344.94,-228.35,-1343.549,-226.903],[-1344.36,-230.69,-1341.957,-230.39],
  [-1343.16,-235.18,-1339.746,-235.16],[fenceX(-239.61),-239.61,-1337.66,-239.61]
]
function trackWalk(s:SurfaceData,part:Strip){
  const m=part.m
  const curb=shoulder.map(([, ,x,z],i):P=>{
    // Keep wall footings, lamp and bollards on their surveyed anchors.
    // Only the carriageway edge of the tiles follows the corrected bend.
    if(i>=3&&i<=10)x=trackSection(z,1,true)
    const lane=i===0?-2.936:s.height(x+(i<2?.66:0),z)
    return [x,lane+(i===11?.077:i>2?.183:.163),z]
  })
  const posts=shoulder.map(([x,z],i):P=>{
    if(i===0)return up(gateB,.34)
    if(i===11)return [x,level+.381,z]
    return [x,curb[i][1]+.303,z]
  })
  for(let i=1;i<curb.length;i++){
    const a=curb[i-1],b=curb[i],c=up(posts[i],-.303),d=up(posts[i-1],-.303)
    const n=Math.ceil(Math.max(length(a,b),length(d,c))/.423)
    const w=Math.max(2,Math.ceil((length(a,d)+length(b,c))/.878))
    const pt=(u:number,v:number)=>{
      const p=between(a,b,u)
      // Every block follows the same cubic as the road slab and seams.
      if(i>=4&&i<=11){
        p[0]=trackSection(p[2],1)
        const ground=s.height(p[0],p[2])
        p[1]=ground+.183
        if(i===11){
          // Keep the surveyed fall on the fence side. Only the first
          // third of the apron picks up the raised lip of the driveway.
          const fall=.106*smooth(u)
          const lip=trackBed(s,p[0],p[2])+.183-fall*smooth((-237.95-p[2])/1.66)
          p[1]=mix(lip,p[1]-fall,smooth(3*v))
        }
      }
      return between(p,between(d,c,u),v)
    }
    const tile=(u:number,v:number)=>pt(u/n,v/w)
    for(let j=0;j<n;j++){
      const p=tile(j,0),q=tile(j+1,0)
      if(m){
        // Fill the thin wedge between the chamfered footpath and the
        // two independently triangulated carriageways at the gate.
        if(i<=4){
          const sill=(p:P,offset:number):P=>{
            const x=p[0]+offset*(i===1?.08:i===2?.58:.88),z=p[2]+offset*(i===1?.91:i===2?.83:.47)
            return [x,s.height(x,z)+.041,z]
          }
          // Beside the bin the mitred ends of 344 and the pool access
          // stop 1.1 m short of one another, exposing the older paving.
          const reach=i===2||i===3?1.432:.81
          m.quad(sill(p,-.117),sill(q,-.117),sill(q,reach),sill(p,reach),0x817f7a,5)
        }
        m.beam(up(p,-.037),up(q,-.037),.118,.078,0xc3bcad)
        m.quad(up(p,-.054),up(q,-.054),up(q,-.58),up(p,-.58),0x938e84)
      }
      for(let k=0;k<w;k++){
        const p=tile(j,k),q=tile(j+1,k),r=tile(j+1,k+1),t=tile(j,k+1)
        const tint=[0xb5b3a8,0xb5b4ad,0xbdbdb3,0xa6a99d,0xb6b7aa][(i+j*13+k*17)%5]
        // The planted verge starts past the lamp. Retain the surveyed
        // walk heights and its crossfall at the transition.
        const verge=i===11&&k>=Math.round(w*.58)
        panel(part,p,q,r,t,verge?0x778456:tint,verge?4:107,true)
        if(m){
          if(verge){
            if(k===Math.round(w*.58))m.beam(up(p,.028),up(q,.028),.104,.069,0xa39e8c)
            if(j===0)m.beam(up(p,.028),up(t,.028),.104,.069,0xa39e8c)
            continue
          }
          const seam=(a:P,b:P,c:P,d:P)=>m.quad(up(a,.004),up(b,.004),up(between(b,c,.022),.004),up(between(a,d,.022),.004),0x898d82)
          seam(p,q,r,t);seam(q,r,t,p)
        }
      }
    }
  }
  // The fence runs directly between piers. Extra tile sections on
  // the carriageway side sample the approach to the bend.
  const rail=posts.filter((_,i)=>i!==7&&i!==8)
  const chain=[0]
  for(let i=1;i<rail.length;i++)chain.push(chain[i-1]+length(rail[i-1],rail[i]))
  const end=chain[chain.length-1]
  // F0843–46: the poster fills one complete bay between the two piers
  // at the ends of the straight panel. F0851–56 and F0910–17 also
  // show a separate pier between the last mast and the painted trunk.
  // F0845–55. Follow the left upper corner of the nearer blade on
  // each pair. The four bays beyond the poster have similar spans.
  // A change in paving direction does not necessarily mark a pier.
  const piers=[0,2.75,6.16,chain[2],13.49,17.32,21.2,25.2,28.87,chain[7],chain[8],end]
  for(let i=1;i<rail.length;i++){
    const l=chain[i-1],r=chain[i],at=(t:number)=>between(rail[i-1],rail[i],(t-l)/(r-l))
    const cuts=[l,...piers.filter(t=>t>l&&t<r),r]
    for(let j=1;j<cuts.length;j++){
      const u=cuts[j-1],v=cuts[j],pier=piers.includes(v)
      const trackHeight=v<=2.75||v>25.2?0:v<=chain[2]?1.64:1.79
      fence(part,at(u),at(v),false,false,false,pier&&v<end,false,!piers.includes(u),!pier,trackHeight)
    }
  }
  // Street fittings stay on the footway.
  const at=(i:number,u:number,v:number)=>between(
    between(curb[i-1],curb[i],u),between(up(posts[i-1],-.303),up(posts[i],-.303),u),v)
  // F0834–40: bin 16 sits just beyond the first pier, before the
  // mirror and the poster, with its lettering facing the road.
  const bin=at(1,.613,.327)
  // F0910–15, F1265–68. The last white pole stands near the kerb,
  // not near the fence. Use the same curved profile as the paving.
  const sensorFoot=between(curb[9],curb[10],.60)
  sensorFoot[0]=trackSection(sensorFoot[2],1)
  sensorFoot[1]=s.height(sensorFoot[0],sensorFoot[2])+.183
  const sensor=between(sensorFoot,up(between(posts[9],posts[10],.60),-.303),.108)
  // The base, elbow and side box recur in F0851–57, F0910–15 and
  // F1265–71. The mast leans back from the kerb towards the field.
  const shaft=(h:number):P=>[sensor[0]-.41*h/5.09,sensor[1]+h,sensor[2]-.22*h/5.09]
  if(m){
    m.pipe(shaft(-.09),shaft(5.16),.067,0xd8d8ce,12,true)
    m.pipe(up(sensor,-.06),up(sensor,.15),.118,0xa9a89f,12,true)
    m.pipe(shaft(.145),shaft(1.033),.091,0xf3f3e8,12,true)
    const mount=shaft(3.12),box:P=[mount[0]+.22,mount[1],mount[2]-.085]
    for(const h of [-.19,.19])m.beam(up(mount,h),up(box,h),.036,.032,0x77796f)
    m.box(box,.128,.427,.167,0x91938d)
    const elbow=shaft(5.09),tip:P=[elbow[0]+.865,elbow[1]+.136,elbow[2]+.68]
    m.beam(elbow,tip,.061,.057,0xe1dfd3)
    m.box(tip,.373,.086,.163,0x999b91)
    m.box(up(tip,-.046),.319,.025,.148,0xefe9cd)
  }
  // F0841–47. The mast stands one pace before the kerbside stone.
  // All three stones cross the walk just beyond the poster's end pier.
  // The tile seams run diagonally here, so each stone needs its own u.
  const camera=at(3,.441,.164)
  const fittings:[P,number,number][]=[[bin,.35,.95],[at(2,.506,.586),.057,2.83],[at(5,.031,.305),.078,5.43],[sensor,.069,5.16],[camera,.074,3.43]]
  const bollards=[at(3,.607,.152),at(3,.456,.489),at(3,.267,.827)]
  for(const p of bollards)fittings.push([p,.102,.58])
  for(const [p,r,h] of fittings){
    for(const [dx,dz] of [[r,0],[0,r]]){
      const a:P=[p[0]-dx,p[1]-.125,p[2]-dz],b:P=[p[0]+dx,p[1]-.125,p[2]+dz]
      if(!m){
        const top=p===sensor?shaft(h):up(p,h)
        panel(part,a,b,[top[0]+dx,top[1],top[2]+dz],[top[0]-dx,top[1],top[2]-dz],0)
      }
    }
  }
  if(!m)return
  for(const p of bollards){
    m.pipe(up(p,-.08),up(p,.439),.107,0xbdbdb6,10)
    m.pipe(up(p,.439),up(p,.463),.092,0x979887,10)
    m.pipe(up(p,.463),up(p,.566),.107,0xbcbcb7,10,true)
    m.pipe(up(p,.56),up(p,.574),.091,0xd5d5ce,10,true)
  }
  m.box(up(bin,.347),.718,.68,.421,0x525653)
  for(const dx of [-.344,0,.344]){
    const p:P=[bin[0]+dx,bin[1]+.774,bin[2]]
    m.box(p,.034,.216,.398,0x666a65)
  }
  m.box(up(bin,.889),.741,.051,.443,0x858985)
  for(const dx of [-.171,.171]){
    m.box([bin[0]+dx,bin[1]+.45,bin[2]+.213],.249,.192,.017,dx<0?0x5f8176:0x56707a)
  }
  part.write?.(m,'16',(u,v)=>[bin[0]+(u-.5)*.05,bin[1]+.519-v*.095,bin[2]+.232],0xe2e1d5)
  const mirror=fittings[1][0],lamp=fittings[2][0]
  m.pipe(up(mirror,-.06),up(mirror,2.875),.048,0x514d43,8)
  const disc=up(mirror,2.674),axis=(k:number):P=>[disc[0]+.887*k,disc[1]-.17*k,disc[2]+.426*k]
  m.pipe(axis(0),axis(.09),.421,0x7b735d,16,true)
  m.pipe(axis(.09),axis(.114),.387,0xc2c4b0,16,true)
  m.pipe(up(lamp,-.145),up(lamp,5.43),.069,0xe3e1d6,8,true)
  m.pipe(lamp,up(lamp,.193),.135,0xccc8bb,8,true)
  const tip:P=[lamp[0]+.736,lamp[1]+5.22,lamp[2]+.335]
  m.beam(up(lamp,5.234),tip,.069,.068,0xceccbc)
  m.box(tip,.459,.122,.222,0x827f71)
  m.box(up(tip,-.068),.392,.03,.195,0xede4cc)
  const arm=(u:number,h:number):P=>[camera[0]+.928*u,camera[1]+h,camera[2]+.373*u]
  m.pipe(up(camera,-.098),up(camera,3.43),.071,0xefeee6,10,true)
  m.box(camera,.241,.048,.246,0xbcbbb1)
  m.box(arm(-.188,2.72),.214,.437,.268,0xd5d6cd)
  m.box(arm(-.188,2.946),.249,.032,.292,0x999c94)
  for(let i=0;i<4;i++)m.box(arm(-.304,2.72+i*.021),.014,.008,.106,0x8e9087)
  m.beam(arm(-.219,3.267),arm(.695,3.267),.057,.046,0xe3e0d3)
  for(const u of [-.179,.382,.623]){
    const p=arm(u,3.423)
    m.pipe(arm(u,3.262),p,.018,0x888d88,6)
    m.box(p,.115,.104,.186,u>.5?0x454845:0xd1d3ca)
    m.box(up(p,.059),.132,.018,.205,0xa6aba6)
    m.box([p[0],p[1],p[2]+.096],.091,.077,.011,0x273031)
  }
  const first=between(posts[1],posts[2],(piers[2]-chain[1])/(chain[2]-chain[1]))
  const poster=frame(first,posts[2]),span=length(first,posts[2])
  const board=(x:number,y:number,d=.048)=>poster(.53+x*(span-1.06),y,d)
  m.quad(board(0,.055),board(1,.055),board(1,1.39),board(0,1.39),0xe3dfcf)
  for(const y of [.055,1.405])m.beam(board(0,y),board(1,y),.067,.043,0x6c7865)
  for(const x of [0,1])m.pipe(board(x,.014),board(x,1.412),.024,0x677263,6)
  // The notice beyond the mirror is a local yoghurt advertisement.
  // Use only the four readable large characters and the carton motif.
  const print=(x:number,y:number)=>board(x,y,.064)
  m.quad(print(.008,1.36),print(.316,1.36),print(.082,1.107),print(.008,1.086),0x477769)
  m.tri(print(.008,.077),print(.481,.077),print(.008,.351),0xa3c1ac)
  m.tri(print(.782,1.36),print(.993,1.36),print(.993,.987),0x9ac6c5)
  for(const [x,y,k,c] of [[.219,.212,.79,0x85a174],[.295,.182,.68,0x659da3],[.253,.12,.57,0x43794a]]){
    const cart=(u:number,v:number)=>board(x+u*k*.093,y+v*k,.081+(1-k)*.049)
    m.quad(cart(-.5,0),cart(.5,0),cart(.5,1),cart(-.5,1),0xf8f7e9)
    m.quad(cart(.5,0),cart(.83,.103),cart(.83,1.09),cart(.5,1),0xbcbeae)
    m.quad(cart(-.5,.749),cart(.5,.749),cart(.5,1),cart(-.5,1),c)
    m.quad(cart(-.42,.177),cart(.42,.177),cart(.42,.29),cart(-.42,.29),c)
    m.tri(cart(-.5,1),cart(.5,1),cart(.022,1.157),0xe4dfcd)
  }
  part.write?.(m,'华农酸奶',(x,y)=>board(.432+x*.081,.833-y*.302,.084),0x945a45)
  // Burgundy print silhouettes on the right of the board.
  for(const [x,h,c] of [[.75,.865,0xb08372],[.859,.984,0x8b5c5b]]){
    const glyph=(u:number,v:number)=>board(x+u*h*.097,.164+v*h,.078)
    for(let i=0;i<10;i++){
      const ring=(i:number)=>glyph(.175*Math.cos(i*.628319),.913+.067*Math.sin(i*.628319))
      m.tri(glyph(0,.913),ring(i),ring(i+1),c)
    }
    m.quad(glyph(-.28,.477),glyph(.012,.467),glyph(.17,.84),glyph(-.113,.84),c)
    for(const [a,b] of [[-.495,.038],[.39,.057]])m.quad(glyph(-.263,.53),glyph(-.028,.551),glyph(a+.109,b),glyph(a-.055,b),c)
    m.tri(glyph(-.092,.84),glyph(-.071,.764),glyph(-.478,.661),c)
    m.tri(glyph(.163,.841),glyph(.139,.74),glyph(.435,.961),c)
  }
}

// Use the same clipped and bevelled rubble as the West Lake retaining
// walls, following the local fall at the foot of the building.
function stone(m:Lot,a:P,b:P,da:number,db:number,front=false){
  const at=frame(a,b),d=length(a,b),depth=(u:number)=>mix(da,db,u/d)
  const finish=m.finishKind
  m.finishKind=104
  m.rubble(0,d,(u,h,v)=>at(u,h-depth(u),front?v:-v),depth)
  m.finishKind=finish
}
function backWall(s:SurfaceData,part:Strip){
  const m=part.m
  if(m)m.finishKind=105
  // F0794, 0798, 0802, 0810. The stone faces are about 5.2, 8.1,
  // 8.3 and 3.9 m from the longitudinal joint. Only the space between
  // the two wings of 693341416 can take the full recess. The north
  // facade ends at Z -101.20 and the south foundation starts at -121.44.
  const recess=-1357.05,west=-1359.96,bend=-130.78,wing=-1361.622,end=-156.23,top=2.677
  const north=-101.69,south=-121.06
  const start:P=[-1361.203,4.104,-67.16],apron:P=[-1361.18,4.104,-73.61]
  const lip:P=[-1360.82,4.104,-76.29],clear:P=[-1360.43,4.104,-78.69]
  // The first half-pier needs to clear the projecting window jamb at -86.41.
  const tag:P=[-1360.43,4.104,-86.02],inset:P=[-1360.32,3.862,-87.02]
  const turn:P=[inset[0],3.561,north],a:P=[recess,turn[1],north]
  const b:P=[recess,2.83,south],heel:P=[west,b[1],south]
  const jog:P=[west,top,bend],c:P=[wing,top,bend],d:P=[wing,top-.39,end]
  // Mitre the caps at both returns. Carry the backs to the existing
  // plinths, never diagonally across the walkable front of the recess.
  const spine:[P,P][]=[
    [start,[-1359.88,start[1],start[2]]],[apron,[-1359.91,apron[1],apron[2]]],
    [lip,[-1359.94,lip[1],lip[2]]],[clear,[-1359.95,clear[1],clear[2]]],
    [tag,[-1359.97,tag[1],tag[2]]],[inset,[-1359.97,inset[1],inset[2]]],
    [turn,[-1360.01,turn[1],north+.36]],[a,[recess+.41,a[1],north+.36]],
    [b,[recess+.41,b[1],south-.32]],[heel,[-1359.19,heel[1],south-.32]],
    [jog,[-1359.19,top,bend-.41]],[c,[-1359.41,top,bend-.41]],
    [d,[-1359.23,d[1],end]]
  ]
  const ground=(p:P):P=>[p[0],Math.min(p[1]-.35,s.height(p[0],p[2])-.35),p[2]]
  function segment(p:P,q:P){
    const f=ground(p),g=ground(q)
    panel(part,p,q,g,f,0x514e46)
    if(!m)return
    stone(m,p,q,p[1]-f[1],q[1]-g[1])
    m.beam(p,q,.27,.104,0x7e796b)
  }
  segment(spine[0][1],start)
  for(let i=1;i<spine.length;i++){
    const [p,l]=spine[i-1],[q,r]=spine[i]
    segment(p,q)
    panel(part,p,l,r,q,0x92896e,107,true)
    panel(part,l,r,ground(r),ground(l),0x958673)
    if(p[2]>inset[2]||q[2]<bend||p===jog)continue
    // The pink piers turn into the setback. A straight rail here would
    // leave an invisible collision sheet across the grass at F0802.
    const count=Math.max(1,Math.round(length(p,q)/4.27))
    const post=(j:number)=>up(between(p,q,j/count),.293)
    for(let j=0;j<count;j++)fence(part,post(j),post(j+1),false,false,p===inset&&j===0,true,true)
  }
  segment(d,spine[spine.length-1][1])
  if(!m)for(const [x,z] of wallTrees){
    const p:P=[x,s.height(x,z)-.08,z]
    for(const [dx,dz] of [[.117,0],[0,.117]]){
      const l:P=[x-dx,p[1],z-dz],r:P=[x+dx,p[1],z+dz]
      panel(part,l,r,up(r,3.4),up(l,3.4),0)
    }
  }
  const groundStrip=(z:number,x:number):P=>{
    const rise=.018*smooth((-116-z)/4)*smooth((z+128)/3)
    // The original split granite at No. 33 reaches above the low
    // point between the two wall returns. Bed only the wall-side
    // corners, keeping the verge at the concrete joint unchanged.
    const lip=.028*smooth((x+1361.90)/.55)*smooth((z+76.29)/.89)*smooth((-73.61-z)/.89)
    return [x,s.height(x,z)+.028+rise+lip,z]
  }
  // The shared concrete meets grass directly. Leave the approach to
  // the two returns flush, including the former stair apron at Z -125.
  // Sample the slope across the broad bay as well as along the road.
  for(let i=1;i<spine.length;i++){
    const p=spine[i-1][0],q=spine[i][0]
    if(p[2]===q[2])continue
    const count=Math.ceil(p[2]-q[2])
    const color=p===a?0x929c61:p===c?0x839060:0x788354
    const row=(j:number)=>{
      const t=j/count,z=mix(p[2],q[2],t),edge=poolLine(z,3)-.019
      // Share the exact end vertices of the shorter row at each jog.
      // A single 5 m chord cuts across the bank behind the white trunks.
      const inner=p===a?[mix(turn[0],wing,t),mix(turn[0]+1.12,west,t),recess-1.42]
        :p===heel?[wing]:[]
      return [groundStrip(z,edge),...inner.concat(mix(p[0],q[0],t)).map(x=>groundStrip(z,x+.012))]
    }
    let prev=row(0)
    for(let j=1;j<=count;j++){
      const next=row(j)
      for(let k=1;k<next.length;k++)panel(part,prev[k-1],prev[k],next[k],next[k-1],color,4,true)
      prev=next
    }
  }
  if(!m)return
  const [tx,tz]=wallTrees[0]
  m.box([tx-.092,s.height(tx,tz)+1.42,tz+.084],.108,.137,.064,0xb8c834)
  for(let i=0;i<42;i++){
    const z=mix(a[2],b[2],(i+.5)/42)
    m.plant(groundStrip(z,recess-.15-1.086*m.rand()),.139+.076*m.rand(),2)
  }
  // Small camera bracket and the pair of conduits returning at the jog.
  const pole:P=[wing+.42,s.height(wing+.42,bend+1.03),bend+1.03]
  m.pipe(up(pole,-.13),up(pole,4.34),.058,0xdad8cb,7,true)
  const box:P=[pole[0]-.41,pole[1]+4.14,pole[2]]
  m.beam(up(pole,4.05),up(box,-.09),.066,.055,0xd0cbbd)
  m.box(box,.163,.118,.311,0xdedbd3)
  m.box([box[0],box[1],box[2]+.162],.115,.084,.027,0x403d38)
  for(const dy of [.02,.109]){
    const points:P[]=[[west-.24,top+.211+dy,bend+7],[west-.24,top+.157+dy,bend+.46],
      [west-.46,top-.134+dy,bend+.141],[wing+.446,top-.392+dy,bend+.133]]
    for(let i=1;i<points.length;i++)m.pipe(points[i-1],points[i],.022,iron,5)
    const tail=points[3]
    m.pipe(tail,[tail[0]-dy,ground(c)[1],tail[2]],.058,0xaaa493,6)
  }
  const verge=(z:number):P=>[-1361.97,s.height(-1361.97,z),z]
  for(let i=0;i<5;i++)hedge(m,verge(-156.7-i*4.21),verge(-160.89-i*4.21),1.145,1.167)
}

// F0769–77. The two fans, vent grille and sloping stone cap locate
// the recessed switch room ahead of the main block's blue glazing.
function switchRoom(s:SurfaceData,part:Strip){
  const m=part.m,at=(u:number,y:number,d=0):P=>[-1353.9+u,y,-61.48+d]
  const tile=0xe4dfd4,shade=0x5f534b
  const plan=[[-.45,-5.61],[-.45,0],[0,0],[0,-.655],[4.2,-.655],[4.2,0],
    [4.66,0],[4.66,-.29],[22.6,-.29],[22.6,-5.91]]
  if(!m)for(let j=1;j<plan.length;j++){
    const [u,d]=plan[j-1],[v,t]=plan[j]
    panel(part,at(u,1,d),at(v,1,t),at(v,12.9,t),at(u,12.9,d),0)
  }
  const slab=(i:number,j:number,h=0):P=>{
    const p=at(-.40+i,0,-.655+j*.776)
    p[1]=s.height(p[0],p[2])+.045+h
    return p
  }
  for(let i=0;i<23;i++)for(let j=0;j<4;j++){
    panel(part,slab(i,j),slab(i,j+1),slab(i+1,j+1),slab(i+1,j),0xafa99b,107,true)
    if(m&&i>=5&&i<17){
      if(j===0||j===3)m.beam(slab(i,j,.009),slab(i+1,j,.009),.069,.013,0xebe2bc)
      if(i%2===1&&j<3)m.beam(slab(i,j,.011),slab(i+1,j+1,.011),.058,.013,0xeae2c2)
    }
  }
  const lip=[at(-6.05,4.06,-4.89),at(-6.05,4.06,.64),at(-.45,4.16,.64),at(-.45,2.33,1.78)]
  const rear=at(-.45,4.16,-4.89)
  panel(part,lip[0],lip[1],lip[2],rear,0x777b55,4,true)
  panel(part,rear,lip[0],up(lip[0],-2.62),up(rear,-2.62),0x776e61)
  if(m)for(let j=0;j<82;j++){
    const u=m.rand()
    m.plant(at(-5.94+u*5.33,4.06+.10*u,.49-m.rand()*1.7),.179+.147*m.rand(),j%2?3:2)
  }
  for(let i=1;i<lip.length;i++){
    const a=lip[i-1],b=lip[i],da=a[1]-s.height(a[0],a[2])+.046,db=b[1]-s.height(b[0],b[2])+.046
    panel(part,a,b,up(b,-db),up(a,-da),0x706957)
    if(m){
      // The return faces west, the long face looks north. Their relief
      // must sit outside the backing panel, including the sloping end.
      if(i<3)stone(m,a,b,da,db,true)
      else stone(m,b,a,db,da,true)
      m.beam(a,b,.276,.143,0x8a8477)
      const face=frame(a,b),span=length(a,b),n=Math.ceil(span/.672)
      for(let k=0;k<n;k++){
        const l=span*k/n+.006,r=span*(k+1)/n-.006
        m.beam(face(l,.037),face(r,.037),.288,.143,k%3?0xb5ad9e:0xc1b9ab)
      }
    }
  }
  const sign:P=[-1357.5,s.height(-1357.5,-58.08),-58.08]
  if(!m){
    const a=at(-3.66,sign[1]-.07,3.4),b=at(-3.54,sign[1]-.07,3.4)
    panel(part,a,b,up(b,2.45),up(a,2.45),0)
    return
  }
  m.pipe(up(sign,-.09),[-1357.5,4.16,-58.08],.045,0xcac7b4,8)
  m.box([-1357.5,4.06,-58.08],.055,.422,.82,0xebe9db)
  m.box([-1357.458,3.71,-58.08],.041,.26,.144,0x3b6e9e)
  m.box(at(2.105,9.82,-2.93),5.11,7.96,5.86,0xd5a99d)
  for(let i=0;i<94;i++)m.box(at(2.105,5.88+.084*i,.004),5.11,.006,.012,0xbe9287)
  m.box(at(2.105,9.89,.009),5.11,.173,.025,0xf3ede4)
  // F0777. Pale soffit under the tiles and the two short return bands.
  m.box(at(2.1,5.835,-.316),4.2,.043,.624,0xece1cd)
  for(const y of [6.79,9.89]){
    m.box(at(-.458,y,-2.911),.018,.166,5.82,0xf1e9db)
    m.box(at(-.224,y,.009),.451,.166,.024,0xeee3d4)
    m.box(at(-.213,y-.237,.014),.254,.105,.037,0x533c39)
  }
  for(const x of [-.225,4.43])m.box(at(x,3.57,-2.92),x<0?.45:.46,4.54,5.84,0xc58d82)
  m.box(at(2.1,3.56,-3.23),4.2,4.56,5.15,0xb27a70)
  for(let j=0;j<46;j++)m.box(at(2.1,2+.083*j,-.648),4.2,.006,.009,0x955f58)
  const grille=(x:number,w:number,y:number,d:number)=>{
    m.box(at(x,y,d),w,.395,.048,shade)
    for(let j=-3;j<=3;j++)m.box(at(x,y+j*.053,d+.032),w,.017,.032,0x938e84)
    m.box(at(x,y,d+.057),.024,.407,.029,tile)
  }
  const doors=(x:number,w:number,h:number,d:number)=>{
    m.box(at(x,(2+h)/2,d),w,h-2,.046,0xefeae1)
    for(let j=0;j<8;j++){
      const u=x+(j-3.5)*w/8
      for(const y of [h-.254,h-1.064,h-1.99]){
        m.box(at(u,y,d+.03),w*.085,.345,.024,0x928f86)
        for(let k=-4;k<=4;k++)m.box(at(u,y+k*.038,d+.049),w*.091,.016,.019,tile)
      }
    }
    m.box(at(x,3.34,d+.036),.018,2.49,.012,0x998f83)
    for(const dx of [-.079,.079])m.box(at(x+dx,3.29,d+.065),.021,.226,.044,shade)
  }
  grille(2.38,1.82,5.209,-.62)
  doors(2.35,1.61,4.744,-.615)
  for(const x of [.32,3.68]){
    m.pipe(at(x,4.86,-.656),at(x,4.86,-.601),.203,0x312928,18,true)
    for(let j=0;j<4;j++){
      const p=(a:number,r:number)=>at(x+r*Math.cos(a+j*Math.PI/2),4.86+r*Math.sin(a+j*Math.PI/2),-.597)
      m.quad(p(0,.036),p(.22,.174),p(.99,.172),p(.71,.046),0xa34537)
    }
    m.pipe(at(x,4.86,-.597),at(x,4.86,-.577),.043,0x74312d,8,true)
    for(let j=-4;j<=4;j++){
      const w=Math.sqrt(.189**2-(j*.04)**2)
      m.beam(at(x-w,4.86+j*.04,-.569),at(x+w,4.86+j*.04,-.569),.008,.005,0x605856)
    }
  }
  const cable=[at(-.41,5.82,.032),at(-.028,5.81,.034),at(.048,5.45,-.61),
    at(4.14,5.43,-.61),at(4.253,5.45,.026),at(4.273,6.137,.047),at(4.615,6.389,.047)]
  for(let i=1;i<cable.length;i++)m.pipe(cable[i-1],cable[i],.017,shade,6)
  m.box(at(4.273,6.137,.053),.104,.132,.064,0x645b50)
  // F0774–76. Two white louvred doors, then recessed shutters.
  // The glazed gallery and external condensers run above both.
  m.box(at(13.63,7.035,-3.224),17.94,11.73,5.87,tile)
  for(let i=0;i<6;i++){
    const x=6.155+i*2.99
    m.box(at(x-1.446,3.806,-.126),.207,4.816,.436,tile)
    if(i<2){
      doors(x,1.773,4.75,-.247)
      grille(x,2.037,5.218,-.247)
    }else{
      m.box(at(x,3.445,-.246),2.658,2.988,.092,0x77736e)
      for(let j=0;j<39;j++)m.box(at(x,2.155+j*.069,-.187),2.61,.022,.034,0x8f8b84)
      m.box(at(x,4.939,.015),2.694,.374,.658,0xa29e92)
    }
    for(const y of [7.21,10.609]){
      m.box(at(x,y,-.242),2.82,2.05,.121,0x577071)
      for(let j=-3;j<=3;j++)m.box(at(x+.398*j,y,-.151),.043,2.079,.078,0xd7d9ce)
      for(const dy of [-1.026,.503,1.024])m.box(at(x,y+dy,-.151),2.806,.053,.092,tile)
      for(let j=0;j<26;j++)m.box(at(x-1.339+j*.107,y-.234,-.108),.014,1.54,.014,0x989e96)
      if(y>9){
        m.box(at(x-.54,y-1.412,.052),.923,.629,.439,0xb2aca0)
        m.pipe(at(x-.662,y-1.41,.269),at(x-.662,y-1.41,.289),.254,0x756e66,12,true)
        for(const dx of [-.86,-.215])m.box(at(x+dx,y-1.76,.049),.054,.083,.54,shade)
      }
    }
  }
}

function wire(part:Strip,a:P,b:P,start=2.69,end=start){
  const m=part.m,span=length(a,b),at=frame(a,b),h=2.69,c=0x3b5445
  if(!m){panel(part,a,b,up(b,end),up(a,start),c);return}
  m.pipe(a,up(a,start+.079),.043,c,6,true)
  m.pipe(up(a,start),up(b,end),.034,c,6)
  m.pipe(up(a,.041),up(b,.041),.023,c,6)
  for(const sign of [-1,1]){
    for(let i=-h;i<span;i+=.106){
      const l=Math.max(i,0),r=Math.min(i+h,span)
      if(r-l<.016)continue
      const point=(u:number,k:number)=>at(u,(sign>0?u-i:h-u+i)*mix(start,end,u/span)/h+k,sign*.007)
      m.quad(point(l,0),point(r,0),point(r,.009),point(l,.009),sign>0?0x3e5c4d:0x617461)
    }
  }
}
// F0778–89. The mirror and sign can both be seen from the switch
// room. Carry the wire below the trees up to the older pool return.
function courtCorner(part:Strip,s:SurfaceData){
  const m=part.m
  // F0780–84. The top of the first post and its visible foot give
  // independent plan fixes within 11 cm. The wire drops toward the mirror.
  const outline=[[-1367.28,-46.62],[-1367.6,-52.14],[-1368.25,-57.24],
    [-1368.47,-65.44],[-1368.68,-74.6],[-1368.77,-80.5],[-1368.78,-90.42],
    [-1368.64,-100.02],[-1368.26,-109.01]]
  const edge=(x:number,z:number):P=>[x,s.height(x,z)+.582,z]
  const back=([x,y,z]:P):P=>[x-2.19,y,z+.884]
  const net=([,y,z]:P)=>mix(2.69,5.481-y,Math.max(0,(z+57.24)/10.62))
  // F0788–0802. The narrow concrete strip terminates at the asphalt
  // edge. Follow the existing verge and keep the finish below the road.
  const gutter=([x,,z]:P,t:number):P=>{
    let i=1
    while(i<5&&z<borders[i+1].z+borders[i+1].dz)i++
    const a=borders[i],b=borders[i+1]
    const kerb=mix(a.x+a.dx,b.x+b.dx,(z-a.z-a.dz)/(b.z+b.dz-a.z-a.dz))
    const w=poolBlend(z)
    const u=mix(x+.054,mix(kerb,poolLine(z,1)+.013,w),t)
    return [u,mix(s.height(u,z),poolBed(s,u,z),w)+.027+.028*t,z]
  }
  for(let j=1;j<outline.length;j++){
    const [x,z]=outline[j-1],[X,Z]=outline[j],n=Math.ceil(Math.hypot(X-x,Z-z)/3.19)
    const p=(k:number)=>edge(mix(x,X,k/n),mix(z,Z,k/n))
    for(let k=0;k<n;k++){
      const a=p(k),b=p(k+1)
      panel(part,a,b,up(b,-1.05),up(a,-1.05),0x9b9789)
      panel(part,a,b,back(b),back(a),0x6c7948,4,true)
      panel(part,back(b),back(a),up(back(a),-1.28),up(back(b),-1.28),0x786b59)
      if(j===1&&!k)panel(part,back(a),a,up(a,-1.28),up(back(a),-1.28),0x81796b)
      wire(part,a,b,net(a),net(b))
      if(!m)continue
      if(j===1&&!k)m.pipe(up(a,-.628),up(a,net(a)+.079),.056,0x665047,8,true)
      const at=frame(a,b),span=length(a,b)
      // The tile skirt flares out below a light cap. The fine joints
      // follow the top of the existing planter around the corner.
      const face=(u:number,h:number)=>at(u,h,.016-.196*h)
      m.quad(face(0,0),face(0,-.601),face(span,-.601),face(span,0),0x837f75,104)
      for(let i=0;i<6;i++){
        const l=i*span/6,r=l+span/6-.008
        m.beam(at(l,-.006,.026),at(r,-.006,.026),.149,.043,0xccc7bb)
        for(let t=0;t<3;t++){
          const h=-.186*t-.029
          const tile=(u:number,v:number)=>at(u,v,.024-.196*v)
          m.quad(tile(l,h),tile(l,h-.18),tile(r,h-.18),tile(r,h),
            (t+i+k)%3?0xc4c0b6:0xb7b2a7,104)
        }
        if(j>=3&&j<=8){
          const start=at(l),end=at(r+.008)
          for(const v of [0,.5])m.quad(gutter(start,v),gutter(start,v+.5),
            gutter(end,v+.5),gutter(end,v),0xaaa79e,107)
        }
        for(let t=0;t<3;t++)m.plant(at(l+(r-l)*m.rand(),.018,-.11-m.rand()*.79),.20+.137*m.rand(),t===1?2:3)
      }
    }
  }
  const foot:P=[-1367.78,s.height(-1367.78,-57.24),-57.24]
  const centre:P=[foot[0],4.21,foot[2]]
  if(!m){
    const a:P=[foot[0],foot[1]-.046,foot[2]-.049],b:P=[a[0],a[1],a[2]+.098]
    panel(part,a,b,up(b,2.61),up(a,2.61),0)
    return
  }
  m.pipe(up(foot,-.053),centre,.034,0x66503c,8)
  const disc=(d:number):P=>[centre[0]+d,centre[1],centre[2]+.12*d]
  m.pipe(disc(-.071),disc(.035),.44,0xb47855,24,true)
  m.pipe(disc(.035),disc(.051),.406,0xe8e6d9,24,true)
  m.pipe(disc(.051),disc(.059),.386,0xf5f2e3,24,true)
  for(let i=0;i<12;i++){
    const point=(j:number):P=>[centre[0]+.073-.045*Math.cos(j*Math.PI/12),
      centre[1]+.381*Math.sin(j*Math.PI/12),centre[2]+.381*Math.cos(j*Math.PI/12)]
    m.tri(disc(.097),point(i+1),point(i),i<5?0x677252:0x36412e)
  }
}

// Before the swimming pool lane the court mesh rounds the corner,
// leaving the westbound lane open for its full paved width.
function court(part:Strip,s:SurfaceData){
  const m=part.m
  const edge=(x:number,z:number):P=>[x,s.height(x,z)+.582,z]
  const outline=[edge(-1368.26,-109.01),edge(-1368.32,-121.24),edge(-1368.54,-124.39),
    edge(-1369.11,-125.71),edge(-1370.23,-126.21),edge(-1373.67,-126.42)]
  const toe=(x:number,z:number):P=>[x,poolBed(s,x,z)+.039,z]
  const lane=[toe(-1367.56,-121.24),toe(-1367.62,-124.39),toe(-1367.86,-127.05),
    toe(-1370.25,-127.92),toe(-1373.67,-127.96)]
  // Close the tapered joint between the court toe and the final
  // transverse row of the old pool lane. Share the cap with the deck.
  const cap=(x:number,z:number):P=>[x,s.height(x,z)+.066,z]
  const end=between(lane[2],lane[3],.76)
  panel(part,lane[2],cap(-1367.86,-127.716),cap(-1369.676,-127.743),end,0xb1aea3,107,true)
  for(let i=1;i<outline.length;i++){
    const a=outline[i-1],b=outline[i],span=length(a,b),at=frame(a,b)
    const n=Math.ceil(span/3.25)
    const rear=(p:P):P=>[p[0]-.92-1.27*smooth((p[2]+125)/3),p[1],p[2]+.884]
    const low=(p:P)=>up(p,-.99)
    panel(part,a,b,low(b),low(a),0x918a7d)
    panel(part,a,b,rear(b),rear(a),0x7e7e54,4,true)
    panel(part,rear(a),rear(b),low(rear(b)),low(rear(a)),0x938772)
    if(i===1)panel(part,a,rear(a),low(rear(a)),low(a),0xaca695)
    if(i===outline.length-1)panel(part,b,rear(b),low(rear(b)),low(b),0xaca695)
    for(let k=0;k<n;k++)wire(part,between(a,b,k/n),between(a,b,(k+1)/n))
    if(!m)continue
    const right=(p:P)=>toe(poolLine(p[2],1)+.012,p[2])
    if(i===1)m.quad(toe(a[0],a[2]),toe(b[0],b[2]),right(b),right(a),0xb1aea3,107)
    else m.quad(toe(a[0],a[2]),toe(b[0],b[2]),lane[i-1],lane[i-2],0xb1aea3,107)
    if(i===outline.length-1)m.pipe(b,up(b,2.769),.043,0x3b5445,6,true)
    const count=Math.ceil(span/.489)
    for(let j=0;j<count;j++){
      const l=span*j/count,r=span*(j+1)/count-.009
      for(let k=0;k<3;k++){
        const y=-.186*k
        m.quad(at(l,y,.012),at(r,y,.012),at(r,y-.175,.012),at(l,y-.175,.012),
          (k+j)%3===0?0xc2b9a9:0xb9af9c)
      }
      for(let k=0;k<4;k++)m.plant(at(l+m.rand()*(r-l),0,-.11-m.rand()*.66),.153+.079*m.rand(),k%2?2:3)
    }
  }
}

export function build(s:SurfaceData,lot:(pivot:P,label:string)=>Lot|undefined,place?:Place,write?:Write){
  const zone=(p:P,label:string):Strip=>({m:lot(p,label),walls:[],deck:[],write})
  const pool=zone([-1370,-1.71,-165],'双池东界 · 白砖花池和铁花栏')
  poolEdge(s,pool)
  const south=zone([-1351,-2.79,-217],'运动场南口 · 夹柱铁门和弧形人行道')
  gateway(s,south)
  trackWalk(s,south)
  // The extended plinth spans Z -67..-178. Keep both ends inside
  // the 2 mm signed local vertex range around the same batch origin.
  const back=zone([-1365,.427,-122],'工程馆西墙 · 挡石和球场围网')
  backWall(s,back)
  court(back,s)
  const north=zone([-1358,2,-73],'工程楼转角 · 通风间与铁丝网')
  switchRoom(s,north)
  courtCorner(north,s)
  driveStrip(s,place,back.m,pool.m,south.m)
  for(const [i,part] of [pool,south,back,north].entries()){
    if(part.deck.length)place?.('hs2-pool-'+i+'-deck',part.deck,true)
    if(part.walls.length)place?.('hs2-pool-'+i+'-wall',part.walls)
  }
}
