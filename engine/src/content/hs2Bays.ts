// SPDX-License-Identifier: MIT
// 11:34–11:59. A single poured turn leads to the tile forecourt between
// 9 and 10. Reuse its native kerbs, shop queue, bicycle ranks and ascent.
import type {BufferGeometry,Group,Mesh} from 'three'
import type {SurfaceData} from './surface'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'
import type {Place} from './huashanGate'
import {cyclePose,cycleRow} from './huashanEastSetback'
import {deliveryTrikes,parcelBikes,uphillDetail} from './huashanParcelGrade'
import {quayPanels} from './huashanQuay'
import {courtSidewalk,frontX} from './huashanCourtStreet'
import {edgeX} from './huashanEastGround'

type Lots=(pivot:P,label:string)=>Lot|undefined
type Mark=(m:Lot,text:string,at:(u:number,v:number)=>P,ink:number,vertical?:boolean)=>void
type Bike=(u:number,v:number,h:number)=>P

// F1395–99. The whitewashed trunk stands at the rounded end of the
// planting strip beside the blue scooters. Its exposed root flare
// clears the paving at Z -282.055 even with the full near mesh.
const nineTree=[-1045.94,-281.58] as const
const returnTree=[-1045.27,-268.87] as const
export function tree(x:number,z:number):[number,number,number,number,number,number]|undefined{
  if(Math.abs(x+1046.5)<.012&&Math.abs(z+284)<.012)return [...nineTree,3.84,12.36,0,-.064]
  if(Math.abs(x+1048)<.012&&Math.abs(z+270.6)<.012)return [...returnTree,4.32,13.75,0,-.071]
}
export function paint(s:SurfaceData,heights:Map<number,number>){
  const i=12141*6
  if(Math.abs(s.trees[i]-nineTree[0])<.012&&Math.abs(s.trees[i+2]-nineTree[1])<.012)
    heights.set(12141,1.176)
  const j=4550*6
  if(Math.abs(s.trees[j]-returnTree[0])<.012&&Math.abs(s.trees[j+2]-returnTree[1])<.012)
    heights.set(4550,1.09)
}

// hsyard-ten-0 and hsyard-delivery-0 contain the original seven scooters.
// The four outlying stands are made by eastMeshes and forecourtCycles
// before partitioning, outside hsyard's signed bounds (south edge Z -384).
// Give each stand its own streaming footprint without changing ownership,
// archiving another mesh or enlarging every intervening site's extent.
const stands=[
  [-1041.86,-284.24,-1032.11,-282.04],
  [-1018.72,-297.99,-1012.51,-295.90],
  [-1003.35,-297.06,-996.64,-295.08],
  [-965.61,-296.47,-959.74,-291.57]
] as const
export function bayDistance(asset:string,x:number,z:number,d:number){
  if(asset!=='hsyard'||d===0)return d
  for(const [l,t,r,b] of stands)
    d=Math.min(d,Math.hypot(Math.max(0,l-x,x-r),Math.max(0,t-z,z-b)))
  return d
}

// Edges of hslane-streets-0, from the lake junction past the parking
// court of 10 and 11 to the quay. Both edges share a level per row.
// The native GLB is the only visible surface here. The soil underneath
// can be over 15 cm below it, particularly in the first half of the bend.
const turn=[
  [-1060.566,-284.201,-1056.154,-278.259,-.578,13],
  [-1051.942,-290.605,-1047.218,-284.895,-.438,8],
  [-1047.968,-294.259,-1041.252,-290.382,-.368,11],
  [-1046.309,-301.687,-1038.841,-301.177,-.295,1],
  // The concrete continues past the dropped kerb. Returning its support
  // to bare soil here put the wheels 75 mm below the second joint.
  [-1046.158,-302.362,-1038.622,-302.158,-.288,14],
  [-1047.871,-312.601,-1040.809,-315.239,-.478,19],
  [-1055.503,-325.075,-1049.697,-329.765,-1.178,25],
  [-1070.496,-339.348,-1065.504,-344.812,-2.278,0]
] as const
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
// The narrow north return is one continuous climb. A single bank
// sample leaked across the wheel track at the change of bearing.
export const returnArea=(x:number,z:number)=>x> -1058&&x< -1044&&z> -272&&z< -254
function returnWeight(x:number,z:number){
  const ease=(k:number)=>{const t=Math.max(0,Math.min(1,k));return t*t*(3-2*t)}
  const axis=-1050.28+(z+263.62)*(z< -263.62?.435:.064)
  return ease((4.19-Math.abs(x-axis))/1.95)*ease((z+272)/4)*ease((-254-z)/4)
}
export function grade(x:number,z:number,h:number){
  if(!returnArea(x,z))return h
  const t=z+264
  return mix(h,.089+.052*t-.00034*t*t,returnWeight(x,z))
}
export const returnFine=(x:number,z:number,h:number)=>Math.round(h*(1-returnWeight(x,z)))
// At the entry, two separately archived roads intersect. The western
// end of the first pour stood 64 mm proud of the through street. Seat
// its first three rows on that street, retaining the centre joint.
function tie(s:SurfaceData,x:number,z:number){
  // Ease up to the 17 mm loading entrance at No. 10. Keep the full
  // raised kerb either side and the centre of the through lane intact.
  if(x> -1042.6&&x< -1038.62&&z> -300.51&&z< -294.312){
    const d=edgeX(z)-x
    if(d<-.02||d>=1.76)return 0
    const t=Math.min(1,(z+300.51)/1.25,(-294.312-z)/1.354,1-d/1.76)
    return .015*t*t*(3-2*t)
  }
  const dx=x-turn[0][0],dz=z-turn[0][1]
  const along=.8029*dx-.5961*dz,across=.5961*dx+.8029*dz
  if(along<-.01||along>=3.30||across<-.18||across>7.58)return 0
  const a=Math.max(0,1-Math.max(0,along)/2.48)
  const drop=Math.min(0,s.height(x,z)+.072-turn[0][4]-.013*along)
  // The corner of the slab is crossed diagonally. Seat its first
  // outside interval on the approach before climbing to the island.
  const end=Math.max(0,1-Math.max(0,across)/1.86)*Math.min(1,(3.3-along)/.82)
  const u=Math.max(0,along-.55)/1.93
  return mix(a*drop,Math.min(0,drop+.075*u*u),end)
}
// At the signed 10/11 drive the dropped kerb is 111 + 29 mm above the
// bed at frontX. Carry the crossfall into the road over the two adjacent
// rows and leave the whole brick apron and its wheel patches in place.
function driveway(s:SurfaceData,x:number,z:number,y:number,recess=0){
  if(x< -1051||x> -1042||z< -325.6||z> -316.5)return y
  const edge=frontX(z),d=x-edge
  const t=Math.min(1,(z+325.6)/1.64,(-316.5-z)/1.62,(d+2.34)/1.50,(1.18-d)/.59)
  if(t<=0)return y
  return mix(y,s.height(edge,z)+.14+.017*d-recess,t*t*(3-2*t))
}
function track(s:SurfaceData,i:number,t:number,d:number):P{
  const a=turn[i],b=turn[i+1]
  const x=mix(mix(a[0],a[2],d),mix(b[0],b[2],d),t)
  const z=mix(mix(a[1],a[3],d),mix(b[1],b[3],d),t)
  return [x,driveway(s,x,z,mix(a[4],b[4],t))+tie(s,x,z),z]
}
// The oblique side of the slab ends 2.55 m beyond the approach. Fan
// across to the exact two corners of sevenCorner. Its final shoulder
// lies 40 mm higher than the lane, 15 cm inside the island.
const rim:P=[-1061.451,-.707,-290.138],apex:P=[-1058.517,-.563,-285.724]
function island(s:SurfaceData,emit:(a:P,b:P,c:P)=>void){
  const toe=(i:number,j:number):P=>{
    const u=i?j/i:0
    if(i===6)return [mix(rim[0],apex[0],u),mix(rim[1],apex[1],u),mix(rim[2],apex[2],u)]
    // Sample every vertex of the adjoining concrete edge. Resampling
    // the curved grade between those vertices made a second, tiny step.
    if(i===j){
      const k=i===5?3:i/2
      const a=track(s,0,Math.floor(k)/13,0),b=track(s,0,Math.ceil(k)/13,0)
      return [mix(a[0],b[0],.5),mix(a[1],b[1],.5),mix(a[2],b[2],.5)]
    }
    const shoulder=i===5&&j>0,t=shoulder?15/16:i/6
    const x=mix(turn[0][0],mix(rim[0],apex[0],u),t)
    const z=mix(turn[0][1],mix(rim[2],apex[2],u),t)
    return [x,s.height(x,z)+(shoulder?.106:.066),z]
  }
  for(let i=1;i<=6;i++)for(let j=0;j<i;j++){
    const a=toe(i-1,j),b=toe(i,j),c=toe(i,j+1)
    emit(a,c,b)
    if(j+1<i)emit(a,toe(i-1,j+1),c)
  }
}
// 11:34. The rounded return at the white pole was cut from two
// different streets. Fill the two open notches between their last
// surviving vertices. Do not span the whole curve with a second road.
function sideJoint(s:SurfaceData,emit:(a:P,b:P,c:P)=>void){
  const a=track(s,0,0,1),b=track(s,0,1/13,1),k=track(s,0,0,7/8)
  const q:P=[-1055.302,-.55,-278.891],d:P=[-1054.48,-.527,-277.943]
  const e:P=[-1055.297,-.546,-278.433],f:P=[-1055.794,-.546,-278.227]
  const g:P=[-1056.29,-.547,-278.02],j:P=[-1056.607,-.561,-278.707]
  for(const p of [j,g,f,e])p[1]=s.roadHeight(p[0],p[2])
  emit(j,k,a);emit(j,a,g);emit(g,a,f);emit(f,a,e)
  emit(a,b,e);emit(b,q,e);emit(e,q,d)
}
// The first five complete rows of hslane-road_mesh-0 behind the cut.
// Its underlying grade is up to 11 cm below the visible concrete.
function sideStreet(s:SurfaceData,entry:(t:number,d:number)=>P,place:Place){
  const start:P[]=[entry(0,1),entry(1/3,1),entry(2/3,1),entry(1,1),
    track(s,0,1/13,1),[-1055.302,-.55,-278.891]]
  const along=[0,.224,.458,.679,.896,1],road:number[]=[]
  const rows=[
    [-1058.465,-.527,-276.316,-1054.48,-.527,-277.943],
    [-1058.157,-.505,-275.647,-1054.159,-.507,-277.245],
    [-1057.849,-.487,-274.977,-1053.838,-.486,-276.547],
    [-1057.541,-.466,-274.308,-1053.516,-.461,-275.849],
    [-1057.233,-.44,-273.639,-1053.195,-.432,-275.152]
  ]
  let prev=start
  for(let i=0;i<9;i++){
    const t=Math.max(0,(i-4)/4)
    const [x,y,z,u,v,w]=rows[Math.min(i,4)]
    const row=along.map((a):P=>{
      const X=mix(x+.925*t,u+.963*t,a),Z=mix(z+2.008*t,w+2.093*t,a)
      const h=t===0?mix(y,v,a):s.height(X,Z)+.066*(1-t*t*(3-2*t))
      return [X,h,Z]
    })
    for(let j=1;j<row.length;j++)
      road.push(...prev[j-1],...row[j-1],...row[j],...prev[j-1],...row[j],...prev[j])
    prev=row
  }
  place('hs2-bays-turn-side',road,true)
}
// 11:30. At the end of the waterside walk the raised planting strip
// stops above bare earth. Share its final course and return the exposed
// toe to the existing slope on both open sides of the corner.
function bank(s:SurfaceData,m?:Lot,place?:Place){
  const faces:number[]=[]
  const strip=(a:P,b:P,c:P,d:P)=>{
    // Sample both diagonals of the two-metre terrain grid where the
    // bank rolls under the public walk. The old soil has a sharp crown.
    const at=(t:number,u:number):P=>{
      const v=(k:number)=>mix(mix(a[k],b[k],t),mix(d[k],c[k],t),u)
      const x=v(0),z=v(2)
      return [x,Math.max(v(1),s.height(x,z)+.017),z]
    }
    const n=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/.245)
    const k=Math.ceil(Math.hypot(a[0]-d[0],a[2]-d[2])/.245)
    for(let i=0;i<n;i++)for(let j=0;j<k;j++){
      const l=at(i/n,j/k),r=at((i+1)/n,j/k)
      const p=at((i+1)/n,(j+1)/k),q=at(i/n,(j+1)/k)
      m?.quad(l,r,p,q,0x94aa61,4)
      if(place)faces.push(...l,...r,...p,...l,...p,...q)
    }
  }
  const flank=([x,,z]:P):P=>[x-1.52,s.height(x-1.52,z),z]
  let n=0
  courtSidewalk(s,(a,b,c,d,_ink,kind)=>{
    if(kind!==4||b[0]> -1044||b[2]< -309)return
    if(b[2]> -302.5){
      // Five 61 cm bands, starting just behind the retained kerb.
      const row=(p:P,i:number,t:number):P=>{
        if(!t)return p
        const z=p[2]+2.96*t
        const x=p[0]-Math.max(0,z+301.59)*.224
        const fade=Math.max(0,1-(i*.13+t*.53+t*t*.51))
        const base=s.height(x,z)
        const crown=Math.min(-.238-.025*t,p[1]-.019*t)
        return [x,mix(base,crown,fade),z]
      }
      for(let k=0;k<7;k++){
        const l=row(b,n,k/7),r=row(c,n+1,k/7)
        const u=row(b,n,(k+1)/7),v=row(c,n+1,(k+1)/7)
        strip(l,r,v,u)
        if(n===4)strip(r,flank(r),flank(v),v)
      }
      n++
    }
    // Each last course falls by 18 cm over the outer 61 cm.
    if(b[1]-c[1]>.16&&b[0]-c[0]>.53)strip(d,c,flank(c),flank(d))
  })
  place?.('hs2-bays-bank',faces,true)
}
// A short worn asphalt fillet crosses the kerb at 11:39–11:41.
// Leave the rest of the stone raised, including both sides of the
// loading entrance. The transition stops well clear of the lake gate.
function apron(m?:Lot,place?:Place){
  const faces:number[]=[]
  const at=(i:number,j:number):P=>{
    const z=-294.307+i*3.925/32
    const edge=edgeX(z),u=j/14,w=Math.min(1,i/7,(32-i)/7)
    const x=edge-(1.38-u*1.409)*(.74+.26*w)
    // Interpolate the adjacent street in the final surveyed datum.
    // During assembly the raw contact page still has its source offset.
    const h=-.368+.073*(-290.382-z)/10.795
    const blend=u*u*(3-2*u)*w*w*(3-2*w)
    return [x,h+.108*blend-.003*(1-u),z]
  }
  for(let i=0;i<32;i++)for(let j=0;j<14;j++){
    const a=at(i,j),b=at(i+1,j),c=at(i+1,j+1),d=at(i,j+1)
    m?.quad(a,b,c,d,0x92928d,107)
    if(place)faces.push(...a,...b,...c,...a,...c,...d)
  }
  place?.('hs2-bays-apron',faces,true)
}
function turnDeck(s:SurfaceData,place:Place){
  const road:number[]=[],court:number[]=[]
  const strip=(n:number,width:number,at:(t:number,d:number)=>P,faces=road)=>{
    for(let j=0;j<n;j++)for(let k=0;k<width;k++){
      const a=at(j/n,k/width),b=at(j/n,(k+1)/width)
      const c=at((j+1)/n,(k+1)/width),d=at((j+1)/n,k/width)
      // Match the diagonal of the archived street through the crossfall.
      if(faces===court)faces.push(...d,...a,...b,...d,...b,...c)
      else faces.push(...a,...b,...c,...a,...c,...d)
    }
  }
  // Keep the original junction contact IDs when extending past the court.
  for(let i=0;i<turn.length-1;i++)strip(turn[i][5],8,(t,d)=>track(s,i,t,d),i<4?road:court)
  // The approach follows hslane-road_mesh-0, 66 mm above the terrain.
  // Join the turn along both of its exposed sides. The other two ends
  // feather to the original support, clear of the previous bend.
  const entry=(t:number,d:number):P=>{
    const [a,h,b]=track(s,0,0,d)
    const z=mix(-283.229,-276.678,d)
    const x=-1060.159+(z+280.099)*(z< -280.099?.629:.448)
    const u=mix(x,a,t),v=mix(z,b,t)
    const y=s.height(u,v)+.066
    const crown=Math.max(0,8*d-7)*t*(1-t)*.074
    return [u,mix(y,h,t)+crown,v]
  }
  strip(3,8,entry)
  sideStreet(s,entry,place)
  // Share the last crown of way 79 in hs2Inner. The approach stays at
  // full height from that joint to the first kerb stone in sevenCorner.
  const approach=(t:number,d:number):P=>{
    const [a,y,b]=entry(d,0)
    const x=mix(mix(-1064.9406,rim[0],d),a,t)
    const z=mix(mix(-287.7037,rim[2],d),b,t)
    if(t===0&&d===1)return rim
    return [x,t===1?y:s.height(x,z)+.066,z]
  }
  strip(6,3,(t,d)=>approach(t,1-d))
  island(s,(a,b,c)=>road.push(...a,...b,...c))
  // Meet the actual last row of the quay. Its seven intervals differ
  // from the eight in the road mesh. The last interval ends on the
  // retained hsreal-lower-paving joint, beyond the side of the quay.
  const end:P[]=[],side:P[]=[]
  quayPanels(s,(_a,_b,c,d,j)=>{
    if(j===0)side.push(d)
    if(j<7){end[7-j]=d;end[6-j]=c}
  },true)
  end[8]=[-1068,-2.38,-347]
  strip(4,8,(t,d)=>{
    const [a,h,b]=track(s,turn.length-2,1,d),[x,y,z]=end[d*8]
    return [mix(a,x,t),mix(h,y,t),mix(b,z,t)]
  },court)
  // The apron in bayEdge ends at station 70. Pick up its narrow shoulder
  // for the last five stations, up to the same brick corner as the bend.
  strip(10,1,(t,d)=>d===0?side[side.length-11+Math.round(t*10)]:
    [mix(-1071.41,-1068,t),mix(-2.52,-2.38,t),mix(-350,-347,t)],court)
  place('hs2-bays-turn',road,true)
  place('hs2-bays-turn-court',court,true)
  apron(undefined,place)
  // The last row of plazaLip already includes the 14 mm tile finish.
  // The next, visually continuous row rests on the lower paving. Run
  // that difference out across the first three courses of the square.
  const tiles:number[]=[]
  strip(6,24,(t,d)=>{
    const x=mix(-1036.01,-1034.75,t),z=mix(-299.54,-287.51,d)
    const bed=s.levels(x,z).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))?.y
    return [x,(bed??s.height(x,z)+.096)+.014*(1-t*t*(3-2*t)),z]
  },tiles)
  place('hs2-bays-tiles',tiles,true)
  // Use the same 20 intervals and tapered tips as the rubber strip.
  // Carry the 24 mm centre contact back down to the bed on both sides.
  const {cushionApron}=uphillDetail(s),ends:number[]=[]
  for(const sign of [-1,1])strip(4,20,(t,d)=>cushionApron(sign,t,d),ends)
  place('hs2-bays-rubber',ends,true)
}
export function pavement(s:SurfaceData,x:number,z:number){
  if(x< -1073.11||x> -979||z< -350.01||z> -271.62)return
  // The slope already uses pedestrianFloor. Only the rubber strip
  // crosses above that paving, just past the delivery bay.
  if(x> -991){
    if(x> -982&&z> -295&&z< -288)
      return s.levels(x,z).find(q=>/^surface\.(xiyuan-parcel-cushion|hs2-bays-rubber)\./.test(q.id))?.y
    return
  }
  const plaza=x>=-1047.23&&z>=-300&&z<=(x< -1033.22?-282.055:-284.25)
  if(!plaza&&x> -1038.62)return
  const hits=s.levels(x,z)
  // The tile field and both entrances have signed contact pages. Follow
  // the actual highest tread, including the small diagonal wedge at No. 9
  // and the dropped driveway beside No. 10. Exclude the galleries above.
  if(plaza){
    let y:number|undefined
    for(const q of hits)if(/^surface\.(hsreal-lower-paving|huashan-east-walk|xiyuan-parcel-(access|lip|parking)|hs2-bays-(tiles|apron-\d+|turn-\d+))\./.test(q.id))
      if(y===undefined||q.y>y)y=q.y
    if(y!==undefined)return y
  }
  const turn=hits.find(v=>v.id.startsWith('surface.hs2-bays-turn'))
  // At the dropped kerb levels() may merge the two faces. The retained
  // upper paving then owns the joint even without a separate road hit.
  if(z< -302.15&&(turn||x> -1051&&x< -1042&&z> -325.9&&z< -316.2))
    for(const q of hits)if(q.id.startsWith('surface.huashan-east-walk.')&&(!turn||q.y>turn.y))return q.y
  if(z> -278.90&&x> -1055.31&&x< -1053.18&&z< -275.14)
    for(const q of hits)if(q.id.startsWith('surface.huashan-east-walk.')&&(!turn||q.y>turn.y))return q.y
  if(turn)return turn.y
  if(z< -341.5&&x< -1069.1)return hits.find(v=>v.id.startsWith('surface.huashan-quay-deck.'))?.y
  if(x>=-1061.46&&x<=-1053.13&&z>=-290.14&&z<=-285.71)
    return hits.find(v=>v.id.startsWith('surface.huashan-east-walk'))?.y
}

// 11:38–11:40. At the 4.30 m north return the old bank runs through
// the eastern half of the asphalt. Its two copies of the mitred row
// stand up to 408 mm above the regraded bed. Seat the whole row, even
// where the approach was tinted or the old ordinate is far off grade.
function returnSkin(s:SurfaceData,x:number,y:number,z:number,red:number){
  const dx=x+1050.18,dz=z+263.46
  const across=dz<0?(17.77*dx-8.18*dz)/19.563:dx-.056012*dz
  // Include the small brick mouth beside the bend. Its outer edge
  // stops before the planted verge. Keep the dark vertical skirts.
  const mouth=x> -1048.3&&x< -1047&&z> -263.77&&z< -261.30
  const d=Math.abs(across)
  if(d>2.35&&!mouth)return
  // Below Z -272 the landing is supported on the signed side slab.
  const bed=s.roadHeight(x,z)
  if(y<bed-.025||y>bed+.46)return
  if(mouth&&(red===114||red===123))return bed+(red===114?.004:.012)
  if(d>1.73&&d<1.89&&red>=102&&red<=172&&!(mouth&&red===106))return bed+.009
  if(red>=102&&red<=106&&d>1.72){
    if(mouth)return bed+.023
    if(red===102&&y<bed+.03)return
    // Retain the raised kerb at the lower slab and its dropped end.
    return bed+.008+.032*Math.min(1,Math.max(0,(-z-271)/2))
  }
  // Both slotted inlets and their frames follow the crossfall.
  if(d>1.3&&d<1.66&&(red===7||red===27))return bed+(red===7?.014:.006)
  if(red<32||red>87)return
  if(across>2.12&&z> -262){
    // The outside asphalt vertex is hidden under a 19 cm kerb. Project
    // the road crossfall from its inside lip instead of pulling the
    // wheel track up to the bank under the far side of the kerb.
    const lip=s.height(x-.19,z+.011),inner=s.height(x-.537,z+.030)
    return Math.min(bed,lip+.19*(lip-inner)/.347)+.002
  }
  return bed+.002
}

// Neutral concrete on both halves of the junction. Preserve the original
// expansion joints, grates, kerbs and the dark material of the uphill spur.
const finished=new WeakSet<BufferGeometry>()
export function meshes(root:Group,grade:WestGrade){
  root.traverse(obj=>{
    const street=obj.name==='hslane-streets-0'
    const lane=obj.name==='hslane-road_mesh-0'
    const rank=obj.name.startsWith('hsyard-ten-0-nine-cycles-')
    const oldLawn=obj.name==='hscourtyard-lakeside-0'
    const oldBank=obj.name==='hscourts-verge-0'
    if(!street&&!lane&&!rank&&!oldLawn&&!oldBank)return
    const g=(obj as Mesh).geometry
    if(!g||finished.has(g))return
    finished.add(g)
    const p=g.getAttribute('position'),c=g.getAttribute('color')
    if(!p||!c)return
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i)
      if(oldBank){
        // The two vertices on the obsolete apron crossed the new lawn
        // at the return. The drive above them keeps its own mesh.
        if(x> -1038&&x< -1034&&z> -268.3&&z< -267)
          p.setY(i,Math.min(p.getY(i),grade.surface.height(x,z)-.057))
        continue
      }
      if(oldLawn){
        // 11:38. Only the superseded green fan (faces 14, 15, 59,
        // 92 and their neighbours) breaks through dressedGround.
        // Its former tile grid and the bicycle tyre patches stay put.
        if(x>=-1050.01&&x<=-1031.99&&z>=-282.01&&z<=-276.99&&
          Math.round(255*c.getX(i))===43&&Math.round(255*c.getY(i))===74&&Math.round(255*c.getZ(i))===16)
          p.setY(i,Math.min(p.getY(i),grade.surface.height(x,z)-.074))
        continue
      }
      if(lane&&x> -1057.4&&x< -1047&&z> -275.12&&z< -258.55){
        const h=returnSkin(grade.surface,x,p.getY(i),z,Math.round(255*c.getX(i)))
        if(h!==undefined)p.setY(i,h)
        continue
      }
      if(lane&&x> -1058.87&&x< -1055.17&&z> -279.32&&z< -276.57){
        const y=p.getY(i)
        const top=grade.surface.levels(x,z).find(q=>q.id.startsWith('surface.hs2-bays-turn'))?.y
        if(top!==undefined&&y>top&&y<top+.062)p.setY(i,top)
      }
      if(rank){
        if(x> -1041.91&&x< -1032&&z> -284.27&&z< -282&&
           c.getX(i)<.13&&c.getY(i)>.23&&c.getZ(i)>.49)
          c.setXYZ(i,.018,.265+.018*Math.sin(7*x),.486+.021*Math.cos(9*z))
        continue
      }
      if(street&&z< -316.5&&z> -325.6){
        // The final road vertices extend behind the lip. Recess the
        // concrete skin slightly to keep the original tile edge visible.
        const red=Math.round(255*c.getX(i))
        if(red===104||red===107)p.setY(i,driveway(grade.surface,x,z,p.getY(i),.003))
        continue
      }
      if(x< -1065.16||x> -1038.61||z< -303||z> -277.99)continue
      if(street){
        const shift=tie(grade.surface,x,z)
        if(shift)p.setY(i,p.getY(i)+shift)
      }
      const r=Math.round(255*c.getX(i))
      if(street?r!==104&&r!==107:r!==102&&r!==32&&r!==106&&r!==172)continue
      const a=Math.min(1,(x+1065.16)/2.7,(-277.99-z)/1.8,(z+303)/3.1)
      const l=street&&r===107?.329:.314
      c.setXYZ(i,mix(c.getX(i),l,a),mix(c.getY(i),l+.004,a),mix(c.getZ(i),l-.005,a))
    }
    if(!rank)p.needsUpdate=true
    c.needsUpdate=true
  })
}

// The hard blue fairing, white appliqué and bent wire grab loop all sit
// on the native shell. At 11:44 the end vehicle is visible broadside.
// Use the original wheel poses and the existing collision outlines.
function trim(m:Lot,p:Bike,paint:number,i:number){
  const black=0x212a32,chrome=0xa9b1b4
  const y=.634+(i%3)*.003
  for(const side of [-1,1]){
    const q=(t:number,h:number,w=.17)=>p(side*w,t,h)
    m.quad(q(.051,.257,.161),q(.246,.272),q(.473,.474),q(.041,.482),paint)
    m.quad(q(.041,.482),q(.473,.474),q(.491,.591),q(.051,.56),paint)
    m.quad(q(.051,.56),q(.491,.591),q(.46,y-.016),q(.056,y-.036),paint)
    m.quad(q(.159,.522,.174),q(.294,.411,.174),q(.417,.487,.174),q(.314,.526,.174),0xc3e1e3)
    m.quad(q(-.287,.19,.165),q(.151,.19,.165),q(.192,.25,.165),q(-.286,.245,.165),paint)
    m.pipe(q(.516,.466,.108),q(.602,.683,.126),.013,black,5)
    m.pipe(q(.602,.683,.126),q(.569,.753,.126),.013,black,5)
    m.pipe(q(.503,.19,.057),q(.318,.422,.109),.026,black,5)
    m.pipe(q(.494,.208,.068),q(.374,.342,.105),.014,chrome,5)
  }
  m.pipe(p(-.126,.569,.753),p(.126,.569,.753),.014,black,6)
  m.beam(p(-.08,.546,.561),p(.08,.546,.561),.037,.046,0x9e3930)
  m.pipe(p(-.096,.12,.216),p(-.256,.219,.016),.014,black,5)
  m.pipe(p(-.257,.184,.013),p(-.257,.25,.013),.014,black,5)
}

// The archived kerbs were recessed at the island. Close the two exposed
// vertical faces of the concrete pour against sevenCorner's infill.
function returnFaces(s:SurfaceData,m:Lot){
  sideJoint(s,(a,b,c)=>{
    // Continue beneath the adjoining skin by a few millimetres at the
    // shared edge. Sub-millimetre rounding otherwise exposes the bank.
    const overlap=([x,y,z]:P):P=>[x+(3*x-a[0]-b[0]-c[0])*.009,y-.002,z+(3*z-a[2]-b[2]-c[2])*.009]
    m.tri(overlap(a),overlap(b),overlap(c),0xa6a397,107)
  })
  // The archived shoulder stops short of the curved island. Close the
  // exposed fan, recessing only its buried edge under the original lane.
  const edge=([x,y,z]:P):P=>{
    // Lot positions snap to 2 mm. Tuck each shared edge under the
    // neighbouring slab to avoid a hairline of soil after rounding.
    if(x===rim[0]&&z===rim[2])return [x-.011,y-.003,z-.028]
    const slab=Math.abs((x+1060.566)*.5961+(z+284.201)*.8029)<.003
    const join=Math.abs((x-rim[0])*4.414-(z-rim[2])*2.934)<.005
    const drop=slab||join ? .002 : y<s.height(x,z)+.068 ? .004 : 0
    return [x+(slab?.003:0)+(join?.005:0),y-drop,z+(slab?.004:0)-(join?.003:0)]
  }
  island(s,(a,b,c)=>{
    if([a,b,c].some(([x,y,z])=>y>s.height(x,z)+.069))
      m.tri(edge(a),edge(b),edge(c),0x989997,107)
  })
  const base=([x,h,z]:P):P=>[x,Math.min(h-.025,s.height(x,z)-.014),z]
  for(const d of [0,1]){
    let a=track(s,0,0,d)
    for(let i=1;i<=(d===0?13:7);i++){
      const b=track(s,0,i/13,d)
      m.quad(a,b,base(b),base(a),0x8c8c85,104)
      a=b
    }
  }
}

// 11:53. The little postal trike is a stationary furnishing. Keep its
// original wheels, floor and hull. The rear is visible from the square.
function postalBox(s:SurfaceData,m:Lot,write?:Mark){
  const {p}=deliveryTrikes(s)[0]
  const rear=(v:number,h:number,d=0)=>p(-1.252-d,v,h)
  const panel=(v:number,h:number,w:number,r:number,col:number,d=0)=>
    m.quad(rear(v,h,d),rear(v+w,h,d),rear(v+w,h+r,d),rear(v,h+r,d),col)
  const red=0xa22e2c,white=0xede9dd
  panel(-.516,.589,1.032,.51,0x246657)
  for(const v of [-.506,.48]){
    panel(v,.604,.025,.932,0x9fa5a1,.008)
    for(let j=0;j<4;j++)panel(v,.646+j*.223,.026,.102,red,.014)
  }
  for(const y of [.606,1.5]){
    panel(-.48,y,.96,.041,white,.008)
    for(let j=0;j<5;j++)panel(-.469+j*.197,y,.105,.042,red,.014)
  }
  for(const v of [-.393,.354]){
    panel(v,.656,.036,.804,0xadafa6,.01)
    panel(v+.011,.662,.009,.795,0xd6d6cc,.015)
  }
  write?.(m,'天河',(a,b)=>rear(-.118+a*.236,1.34-b*.139,.023),0x373b39)
  write?.(m,'中国邮政',(a,b)=>rear(-.097+a*.104,.914-b*.106,.023),white)
}

// F1392–96. A short mosaic-faced planter closes the low lawn. The
// walk to the upper court remains open on its west side.
function ninePlanter(s:SurfaceData,m?:Lot,place?:Place){
  const path=(u:number,y:number,d=0):P=>[-1043.74+8.08*u,y,-269.32-.356*u+d]
  const top=(u:number)=>.803+.122*u
  const walls:number[]=[]
  for(let i=0;i<16;i++){
    const u=i/16,v=(i+1)/16
    const foot=(u:number):P=>{
      const [x,,z]=path(u,0)
      return [x,s.height(x,z)-.17,z]
    }
    const a=foot(u),b=foot(v),c=path(v,top(v)),d=path(u,top(u))
    walls.push(...a,...b,...c,...a,...c,...d)
    if(!m)continue
    m.quad(a,b,c,d,0x989582,106)
    m.beam(path(u,top(u),.105),path(v,top(v),.105),.265,.046,0xcbc5ab)
    for(let j=1;j<9;j++){
      const l=path(u,top(u)-j*.092,-.003),r=path(v,top(v)-j*.092,-.003)
      m.quad(l,r,[r[0],r[1]+.006,r[2]],[l[0],l[1]+.006,l[2]],0x696957)
    }
    for(let j=0;j<5;j++){
      const t=u+j/80
      m.quad(path(t,top(t),-.004),path(t+.0008,top(t),-.004),
        path(t+.0008,a[1],-.004),path(t,a[1],-.004),0x696957)
    }
  }
  place?.('hs2-bays-nine-planter',walls)
  if(!m)return
  for(const u of [0,1]){
    const a=path(u,top(u)),b=path(u,top(u),.27)
    m.quad(a,b,path(u,-.16,.27),path(u,-.16),0x868371,106)
  }
  for(const [u,r]of [[.12,.83],[.35,1.04],[.57,.96],[.78,1.05],[.96,.68]]){
    const root=path(u,0,.51)
    root[1]=s.height(root[0],root[2])-.086
    m.pipe(root,path(u,top(u)+.52,.51),.052,0x493b29,6)
    for(let j=0;j<22;j++){
      const a=2.39996*j,k=r*Math.sqrt(j/22)
      m.plant(path(u+k*Math.cos(a)/8.08,top(u)+.36+.56*r-.52*k*k,.51+.64*k*Math.sin(a)),.466+.173*m.rand(),3)
    }
  }
}

// Seen over No. 9's planter in F1392–95. The horizontal bands wrap
// around the southern corner of Eight above the existing wall line.
function courtGallery(m:Lot){
  const x=-1032.72,z=-253.61
  const path:P[]=[]
  for(let i=0;i<=8;i++){
    const a=i*Math.PI/16
    path.push([x-2.88*Math.cos(a),0,z-2.04*Math.sin(a)])
  }
  for(let j=1;j<=4;j++)path.push([x+j*3.81,0,z-2.04])
  const at=(p:P,y:number):P=>[p[0],y,p[2]]
  const back=(p:P,y:number):P=>[Math.max(x,p[0]),y,z+.05]
  m.box([x-.33,6.56,z-.61],.46,6.19,.49,0xd5d2bf)
  for(const h of [3.518,6.614,9.729]){
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i]
      for(const [y,d,c]of [[-.214,.18,0xe1ddd0],[-.055,.135,0x82998e],[.073,.121,0xeae8de]])
        m.beam(at(a,h+y),at(b,h+y),.172,d,c)
      if(i<=8)m.tri(at(a,h-.292),at(b,h-.292),back(a,h-.292),0x8c8577,106)
      else m.quad(at(a,h-.292),at(b,h-.292),back(b,h-.292),back(a,h-.292),0x8c8577,106)
      const n=i<=8?1:6
      const p=(j:number,y:number):P=>[mix(a[0],b[0],j/n),h+y,mix(a[2],b[2],j/n)]
      for(const y of [.304,.515,.717,.944])m.beam(p(0,y),p(n,y),.027,.027,0x939088)
      for(let j=0;j<n;j++){
        m.pipe(p(j,.116),p(j,.971),.021,0xa1a09b,5)
        if(i>8&&j%3!==2){
          m.beam(p(j,.482),p(j+1,.482),.135,.705,0x9e6359)
          m.beam(p(j,.853),p(j+1,.853),.159,.072,0xf1ebdf)
        }
      }
    }
    m.beam(at(path[0],h-.085),[x+.02,h-.085,z],.172,.41,0xd4cebe)
  }
}

export function build(s:SurfaceData,lot:Lots,place?:Place,write?:Mark){
  if(place){turnDeck(s,place);bank(s,undefined,place)}
  const west=lot([-1036,1,-284],'华山 9 栋 · 西口蓝车排')
  ninePlanter(s,west,place)
  if(west){
    west.finishKind=105
    courtGallery(west)
    returnFaces(s,west)
    apron(west)
    bank(s,west)
    for(let i=0;i<cycleRow.length;i++)trim(west,cyclePose(s,i),i%3?0x269ec6:0x278fb9,i)
  }
  const east=lot([-1009,1,-296],'华山 10 栋 · 前街泊位')
  if(east){
    east.finishKind=105
    postalBox(s,east,write)
    for(const [i,bay] of parcelBikes(s).slice(0,2).entries())
      for(const [j,{at,color}] of bay.entries())trim(east,at,color,i*7+j)
  }
}
