// SPDX-License-Identifier: MIT
// 07:09 and 10:36–11:34. The west throat, the old links between the
// halls and the bend at No. 7 belong to the same passage (614119191.0).
// The map's 3.2 m is its through path. The tiled margins reach the cycle
// bays and the heads of the two alleys. Keep the mapped line passable.
import type * as T from 'three'
import type {SurfaceData} from './surface'
import type {Lot} from '../view/xiyuanWest'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {Place} from './huashanGate'
import type {ParkedCar} from './huashanParking'
import {garden} from './hs2InnerGarden'
import {fieldShop} from './huashanAthletics'
import {courtSidewalk} from './huashanCourtStreet'
import {sevenLine} from './huashanEastSetback'

// Small square terrazzo pavers, set diagonally in alternating fields.
// Per-axis filtering keeps joints parallel to the view visible longer
// than the receding rows. The seam width and tile pitch are estimates.
export const squareFinish=/*glsl*/`
    }else if(k>=108.&&k<=110.){
      vec2 axis=k==108.?vec2(.707107,.707107):k==109.?vec2(.96126,.27564):vec2(1.,0.);
      vec2 rel=point.xz-vec2(-1200.,-280.);
      vec2 cells=vec2(dot(rel,axis),dot(rel,vec2(-axis.y,axis.x)))/.146;
      vec2 width=max(vec2(.004),fwidth(cells)*.52);
      vec2 gap=.5-abs(fract(cells)-.5);
      vec2 line=(1.-smoothstep(vec2(.044)-width,vec2(.044)+width,gap))*min(vec2(1.),vec2(.063)/width);
      vec2 joint=mix(line,vec2(.086),smoothstep(vec2(.21),vec2(.62),width));
      float grout=1.-(1.-joint.x)*(1.-joint.y);
      float grain=(seed(floor(cells))-.5)*(1.-smoothstep(.10,.56,max(width.x,width.y)));
      float grit=(seed(floor(cells*16.))-.5)*(1.-smoothstep(.008,.041,max(width.x,width.y)));
      tint*=.982-.662*grout+.105*grain+.156*fleck.g+.077*scale.b+.241*grit;
      ambient+=vec3(.082,.076,.071)*day;
      smoothness=.16-.071*grout+.21*wetness;
`

type Pair=[number,number]
type Maker=(pivot:P,label:string)=>Lot|undefined
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const sat=(a:number)=>Math.min(1,Math.max(0,a))
const ease=(a:number)=>{const t=sat(a);return t*t*(3-2*t)}
const up=([x,y,z]:P,d:number):P=>[x,y+d,z]
const lerp=(a:P,b:P,t:number):P=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const span=(x:number,z:number)=>x> -1343&&x< -1064&&z> -321&&z< -220

// X, left and right kerbs (world Z), driving level, crossfall. The
// section rises from the lower bookshop face, continues below 4–7 and
// falls back to the existing lakeside road. Never grade a floor slab.
// Keep the bookshop climb to the west. From the landing eastwards
// the shop aprons and the stair beds step independently of the lane.
// X, both formation edges, carriageway level, uphill offset, low rim.
// The last column is tied independently to the three signed door walks.
const profile=[
  // F1276–86. The approaching climb flattens at the bicycle bays.
  // Spread the rise across the sloping tiles while retaining the
  // track junction and the fixed level of the dormitory terrace.
  [-1334,-234.60,-227.52,-3.26,.09,-3.35],
  [-1328,-234.16,-227.57,-2.77,.06,-2.83],
  [-1321,-234.13,-227.91,-2.198,.05,-2.248],
  [-1316,-234.78,-228.55,-1.801,.04,-1.841],
  [-1311,-240.19,-229.98,-1.425,.09,-1.515],
  [-1305,-245.18,-231.86,-1.142,.103,-1.282],
  [-1297,-250.91,-235.84,-.947,.098,-1.127],
  [-1286,-257.34,-244.54,-.932,.097,-1.142],
  [-1271,-266.15,-254.83,-.927,.095,-1.147],
  [-1255,-274.48,-263.95,-.925,.092,-1.155],
  [-1244,-279.82,-269.06,-.926,.094,-1.166],
  [-1236,-285.37,-272.58,-.932,.099,-1.23],
  [-1220,-292.78,-279.43,-.953,.095,-1.39],
  [-1207,-295.41,-283.78,-.966,.092,-1.62],
  // The four overlapping W11 solutions stay on one bench from
  // 10:44 to 11:24. The lower doorways have their own stair cuts.
  // Drop the left crossfall before the pavement narrows at the lawn.
  [-1198,-299.35,-287.97,-.969,.085,-1.481],
  [-1191,-302.16,-291.57,-.968,.082,-1.218],
  [-1184,-303.53,-294.89,-.966,.049,-1.024],
  [-1174,-303.76,-297.35,-.963,.036,-.981],
  [-1165,-303.57,-297.14,-.962,.035,-.971],
  [-1157,-303.54,-296.58,-.961,.032,-.976],
  [-1151,-303.43,-296.62,-.962,.029,-.992],
  [-1145,-303.02,-296.55,-.962,.031,-.988],
  [-1141.1945,-302.45,-296.86,-.960,.032,-.982],
  [-1137.48,-301.99,-297.48,-.958,.032,-.981],
  [-1135.65,-301.78,-298.28,-.956,.034,-.987],
  [-1130.3253,-300.41,-296.88,-.949,.034,-.981],
  [-1123.49,-298.34,-294.53,-.938,.034,-.968],
  [-1119.4192,-296.92,-292.79,-.929,.036,-.961],
  [-1115.17,-295.16,-290.89,-.919,.038,-.954],
  [-1112.9274,-293.98,-289.74,-.914,.038,-.948],
  [-1108.24,-291.68,-286.67,-.902,.036,-.941],
  // Under the second shelter the lane widens beside the red wall,
  // then the left kerb returns round to the speed strip (f1360–74).
  [-1104.15,-289.52,-284.546,-.891,.029,-.928],
  [-1100,-288.14,-283.094,-.881,.028,-.916],
  [-1095,-287.34,-281.343,-.869,.026,-.902],
  [-1091,-286.32,-279.944,-.861,.023,-.891],
  [-1088.1,-285.87,-278.926,-.852,.019,-.876],
  [-1085,-285.38,-277.94,-.842,0,-.842]
]
function section(x:number){
  let i=0
  while(i<profile.length-2&&x>profile[i+1][0])i++
  const b=profile[i],c=profile[i+1],a=profile[i-1]??b,d=profile[i+2]??c
  const w=c[0]-b[0],t=sat((x-b[0])/w)
  const at=(j:number)=>{
    // Leave the exit tangent of the last door walk unchanged. The
    // parking rim above it now eases out at the junction datum.
    let m=w*(c[j]-a[j])/(c[0]-a[0])
    let n=w*(d[j]-b[j])/(d[0]-b[0])
    // The -1297 knot is shared with the first flat bay. Preserve its
    // original tangent (58 mm rise and 12 mm fall in 19 m) on both
    // sides so the ramp cannot push the next paving joint upwards.
    if(j===3||j===5){
      const slope=(j===3?.058:-.012)/19
      if(b[0]===-1297)m=w*slope
      if(c[0]===-1297)n=w*slope
    }
    return mix(b[j],c[j],ease(t))+t*(1-t)*(m*(1-t)-n*t)
  }
  const l=at(1),r=at(2),y=at(3),roll=at(4)
  return {l,r,y,roll,low:at(5)}
}
type Section=ReturnType<typeof section>
function level(f:Section,t:number){
  // F1295, F1340–42. The two door courts are at different elevations,
  // but the riding strip between them has a much gentler crossfall.
  // Keep both kerbs and the central crown fixed. Roll the parking bays
  // back to their original levels over a continuous change in gradient.
  const half=(f.r-f.l)*.5,u=2*t-1,d=Math.abs(u)
  const through=Math.min(f.roll,half*.014)
  const knee=Math.min(.355,1.58/half),w=.165
  const m=Math.max(0,d-knee),arc=m<w?m*m/(2*w):m-w*.5
  const offset=u<0?f.y-f.low:f.roll
  const bank=(offset-through)*arc/(1-knee-w*.5)
  return f.y+through*u+Math.sign(u)*bank+.031*(1-d)
}
export function innerRidePoint(x:number):P{return point(x,.5)}
function point(x:number,t:number,h=0):P{
  const f=section(x)
  return [x,level(f,t)+h,mix(f.l,f.r,t)]
}

// Leave every original landing and tread in place. These are the first
// step centres in the installed pages, after the lakeside relocation.
const doors=[
  [-1208.738,-300.62,.123,.9924,-2.365],
  [-1148.95,-306.89,-.051,.9987,-2.863],
  [-1102.935,-294.17,-.5055,.8628,-2.863]
]
function footing(x:number,z:number,y:number){
  for(const [a,b,dx,dz,h] of doors){
    const side=Math.abs((x-a)*dz-(z-b)*dx),out=(x-a)*dx+(z-b)*dz
    if(side>5.2||out< -3.87||out>9)continue
    const w=ease((5.2-side)/2.65)*ease((out+3.87)/1.68)*ease((9-out)/3)
    y+=w*Math.min(0,h+.32*Math.max(0,out-1.63)-y)
  }
  return y
}

// Front edges of the open gallery in hs2Dorm. The new field starts on
// this edge and unrolls to the original kerb of the through passage.
const gallery=[
  [-1141.1945,-305.2086],[-1130.3253,-303.465],
  [-1119.4192,-300.0115],[-1112.9274,-297.5862]
]
const galleryStart=gallery[0][0],galleryEnd=gallery[3][0]
function galleryZ(x:number){
  const i=x<gallery[1][0]?0:x<gallery[2][0]?1:2
  const a=gallery[i],b=gallery[i+1]
  return mix(a[1],b[1],(x-a[0])/(b[0]-a[0]))
}
function forecourt(x:number,t:number):P{
  const f=section(x)
  return [x,mix(level(f,0),-1.044,t*.54+.46*ease(t)),mix(f.l,galleryZ(x),t)]
}

const lowerBank=(x:number)=>ease((x+1189)/9.5)*ease((-1098-x)/8.5)
const canopy=[-1135.65,-1108.24]
const shedDepth=2.38
const shelterEdge=(x:number)=>{
  const a=point(x,1)
  return {r:a[2],y:a[1]}
}
// Fine offsets from the previous trench cross the new lane near
// the last door. Retain the recess outside the paired wheel paths.
export function doorLane(x:number,z:number){
  return x> -1115&&x< -1097&&Math.abs(z-innerRidePoint(x)[2])<2.11
}
export function doorFine(x:number,z:number,old:number){
  const core=ease((2.11-Math.abs(z-innerRidePoint(x)[2]))/.92)
  return Math.round(old*(1-core*ease((x+1115)/2.7)*ease((-1097-x)/2.7)))
}
export function grade(x:number,z:number,old:number){
  if(!span(x,z))return old
  if(x< -1334){
    // Protect the north-south street. Only shave the raised east bank.
    const edge=-1338.19+Math.max(0,-230-z)*.41
    const w=ease((x-edge+.26)/2.83)*ease((z+238.7)/3.8)*ease((-224.9-z)/2.5)
    return old+w*Math.min(0,-3.69+.068*(x+1339)-old)
  }
  if(x> -1087&&x< -1075.31&&z> -279.86&&z< -272.97){
    const w=ease((x+1087)/1.31)*ease((-1075.31-x)/1.43)*ease((z+279.86)/.97)*ease((-272.97-z)/1.33)
    old+=w*Math.min(0,exitHeight()-.193-old)
  }
  if(x> -1085){
    const d=exitOffset(x,z)
    if(d>5.64||x> -1069)return old
    return old+ease((5.64-d)/2.06)*ease((-1069-x)/3)*Math.min(0,exitHeight()-.235-old)
  }
  const f=section(x),gap=Math.max(f.l-z,z-f.r)
  if(gap>10.4)return stepBed(x,z,old)
  const t=sat((z-f.l)/(f.r-f.l))
  const h=level(f,t)-.172
  const reach=z>f.r?ease((5.18-gap)/3.34):ease((9.6-gap)/6.9)
  let y=mix(old,h,reach)
  if(z>f.r&&gap<4.72){
    // Keep the terrain under the tree pits and behind their exposed
    // stone face. Blend to the upper terrace beyond the rail.
    const cut=lowerBank(x)*ease((4.72-gap)/1.34)
    y+=cut*Math.min(0,h+.075*gap-y)
  }
  // The shed pads extend beyond the strip used for the open verge.
  // Cut the full pad plus the interpolation footprint of a ground cell.
  if(z>f.r&&x>canopy[0]-2.4&&x< -1085){
    const white=ease((x-canopy[0]+2.4)/1.31)*ease((canopy[1]+2.4-x)/1.31)
    const brick=ease((x+1106.6)/1.32)*ease((-1085.48-x)/1.31)
    const cut=Math.max(white*ease((5.57-gap)/1.47),brick*ease((6.14-gap)/1.58))
    y+=cut*Math.min(0,h-.04-y)
  }
  // Below the old embankment were the two hall podiums. A shallow
  // verge between their lower shop aprons and the tiled lane keeps the
  // removed embankment from leaving a hump in front of the windows.
  if(z<f.l&&x> -1248&&x< -1093){
    const end=mix(-1.874,-1.275,ease((x+1179)/17))
    const cap=mix(h,end,ease((gap-.57)/9.4))
    const w=ease((x+1248)/5.6)*ease((-1093-x)/5.6)*ease((10.4-gap)/1.75)
    y+=w*Math.min(0,cap-y)
  }
  if(x> -1253&&x< -1242&&z< -280.3&&z> -291){
    const w=ease((x+1253)/2.6)*ease((-1242-x)/3.6)*ease((z+291)/2)*ease((-280.3-z)/3.8)
    y+=w*Math.min(0,-1.828-y)
  }
  if(x> -1170&&x< -1148&&z> -314.8&&z< -304.06){
    // The old alley led diagonally up through the cycle apron. Continue
    // the cut behind it and taper out before the raised ride surface.
    const behind=mix(-314.8,-311.02,ease((x+1164.2)/2))+1.52*ease((x+1157.19)/3.9)
    const w=ease((x+1170)/1.46)*ease((-1148-x)/2.07)*ease((z-behind)/1.46)*ease((-304.06-z)/1.57)
    y+=w*Math.min(0,-2.978-y)
  }
  if(x>galleryStart-1.8&&x<galleryEnd+1.8&&z<f.l){
    const u=galleryZ(x),t=sat((f.l-z)/(f.l-u))
    const w=ease((x-galleryStart+1.8)/1.42)*ease((galleryEnd+1.8-x)/1.42)*ease((z-u+1.57)/1.16)
    y+=w*Math.min(0,forecourt(x,t)[1]-.18-y)
  }
  // At the south lip of One the old planting bed crossed the track
  // road. Keep its three 2 m rows below the eastern tyre line.
  if(x< -1330&&z> -244&&z< -236){
    const d=x+1339.84+.41*(z+230)
    const w=ease((z+244)/2)*ease((-236-z)/2)*ease((5.7-d)/1.04)
    y+=w*Math.min(0,-3.712+.024*(z+240)+.023*d-y)
  }
  const graded=stepBed(x,z,footing(x,z,y))
  // The recesses of the three lower entrances cut towards the kerb
  // only. Keep a continuous bed under the two wheel paths.
  const eastCut=ease((x+1114)/2.5)*ease((-1097-x)/2)
  const apron=ease((gap+mix(1.61,.077,eastCut))/1.23)
  const crown=ease((x+1210)/2)*ease((-1197-x)/2)*ease((-gap-1.8)/1.9)
  return mix(Math.max(h-.008+.035*crown+.026*eastCut,graded),graded,apron)
}

// Optional root offset into the raised soil above the base height field.
const transplants=[
  // Existing trunks in the old right wheel track and in the two cuts.
  // F1269–71. The painted fan palm stands ahead of the tiled return.
  // The unpainted pair by One are on the opposite side of the lane.
  [-1331.93,-227.43,-1334.42,-225.11,3.81,9.24,5,.092],
  [-1316.25,-237.36,-1320.61,-236.25,1.73,7.48,5,.041],
  [-1307.30,-241.70,-1311.7,-228.95,4.91,12.8,0],
  [-1304.03,-232.69,-1303.95,-230.76,5.9,13.1,1],
  [-1288,-251.20,-1292.22,-238.17,5.43,12.5,0],
  [-1267.90,-267.60,-1263.49,-257.56,5.06,12.2,0],
  [-1240,-279.20,-1240.85,-268.77,5.64,13.1,0],
  [-1208.68,-291.50,-1218.23,-278.34,5.47,12.4,1,.121],
  [-1197.50,-291.70,-1198.94,-285.36,5.76,13.61,1],
  [-1196.9,-300.20,-1186.38,-285.13,6.46,13.2,1],
  [-1176.1,-300.20,-1179.62,-295.11,2.87,6.31,5,.31],
  // f1331–44. The fan palms are beside the two notice roofs. The
  // third gable has an open lawn where the old tall palm had stood.
  [-1156.9,-301.3,-1153.84,-295.09,3.62,8.16,5,.396],
  [-1147,-305.30,-1151.06,-294.34,6.16,13.11,1,.72],
  [-1139.70,-290.30,-1144.75,-295.62,7.97,15.42,1,.329],
  [-1132.2,-293,-1138.85,-296.13,6.45,13.4,1,.326],
  [-1113.30,-291.20,-1134.1,-293.4,2.57,10.96,5],
  [-1122.20,-295.60,-1100.63,-278.92,5.12,11.05,1],
  [-1116.10,-280.60,-1115.94,-278.74,5.38,13.46,0],
  [-1104.60,-280.30,-1103.12,-278.62,3.79,8.93,5],
  [-1092.2,-278.8,-1092.2,-276.35,3.72,12.54,1],
  [-1079.12,-289.33,-1081.77,-287.14,5.86,13.82,1]
]
export function tree(x:number,z:number):[number,number,number,number,number,number]|undefined{
  if(!span(x,z))return
  for(const [a,b,u,v,r,h,k,root=0] of transplants)
    if(Math.abs(x-a)<.035&&Math.abs(z-b)<.035)return [u,v,r,h,k,root]
}

// The short white collars stop well below the crowns. Use the lawn
// contact height so the buried part of the trunk stays unpainted.
export function paint(s:SurfaceData,heights:Map<number,number>){
  const palm=8314*6
  if(Math.hypot(s.trees[palm]+1334.42,s.trees[palm+2]+225.11)<.02)heights.set(8314,1.03)
  for(const id of [4392,8531,15973]){
    const k=id*6,x=s.trees[k],z=s.trees[k+2]
    if(x< -1182||x> -1133||z< -298||z> -283||s.trees[k+5]!==5)continue
    const soil=s.levels(x,z).find(p=>p.id.startsWith('surface.hs2-inner-walk'))
    heights.set(id,(id===8531?1.04:.815)+Math.max(0,(soil?.y??s.trees[k+1])-s.trees[k+1]))
  }
}

// Keep coarse background terrain, the original entry slabs and the
// registered way IDs. Only the buried walk and its turf need draping.
function apronArea(x:number,z:number){
  if(x>=-1287&&x< -1278.7&&z> -246.9&&z< -237.25)return true
  if(z> -268||z< -319)return false
  // Include the two lower cheek walls, the wing walk up to No. 3 and
  // the shallow ramp between the cycle bay and the open colonnade.
  return x>=-1262.3&&x< -1242.1&&z> -292.7||
    x>=-1177.2&&x< -1158&&z< -291.2||
    x>=-1158&&x< -1146.7&&z> -310.1&&z< -295.3||
    x>=-1142.3&&x< -1111.8&&z> -306.4&&z< -288.4||
    x>=-1110.8&&x< -1098.9&&z> -294.6&&z< -287.15
}
const done=new WeakSet<T.BufferGeometry>()
// F1372 looks across the turn to the outer turf of the 9–11 court.
// Follow the actual fifth 610 mm course, sharing the south joint with
// the existing parcel bank. The old ground drops by up to 1.2 m here.
function courtRim(s:SurfaceData){
  const rim:P[]=[]
  let part=0
  courtSidewalk(s,(_a,b,c,d,ink,kind)=>{
    if(kind!==4||ink!==0x99a967&&ink!==0x929f55)return
    if(++part%5!==0||b[2]>=-309)return
    if(!rim.length)rim.push(d)
    rim.push(c)
  })
  return rim
}
function courtBank(s:SurfaceData,g:Batch){
  const rim=courtRim(s)
  const at=(p:P,t:number):P=>{
    if(t===0)return p
    const [x,y,z]=p
    const blend=ease((rim[rim.length-1][2]-z)/4.18)
    const X=x-mix(1.52,4.22,blend)*t
    const old=s.height(X,z)
    const h=mix(y,s.height(x-1.52,z),t)
    const rise=Math.max(0,y-s.height(x,z))
    const crown=old+rise*(1-ease(t))+.015*Math.sin(Math.PI*t)
    return [X,Math.max(old,mix(h,crown,blend)),z]
  }
  for(let i=1;i<rim.length;i++){
    const a=rim[i-1],b=rim[i]
    for(let j=0;j<12;j++){
      const t=j/12,u=(j+1)/12
      const p=at(a,t),r=at(a,u),q=at(b,t),v=at(b,u)
      g.floor(p,q,v,r,0x98ad65,4)
      if(i===1)g.face(p,r,up(r,-1.52),up(p,-1.52),0x829259,4)
      if(j===11)g.face(r,v,up(v,-.2),up(r,-.2),0x829259,4)
    }
  }
}
export function meshes(root:T.Group,west:WestGrade){
  root.traverse(node=>{
    if(!/^hs(porch|lane|lake)-(road_mesh-0|entries-mesh|verge-0)$/.test(node.name))return
    const g=(node as T.Mesh).geometry
    if(!g||done.has(g))return
    done.add(g)
    const p=g.getAttribute('position'),c=g.getAttribute('color')
    if(!p)return
    let changed=false
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),y=p.getY(i)
      if(!span(x,z))continue
      const f=section(x),gap=Math.max(f.l-z,z-f.r)
      const entry=node.name.endsWith('entries-mesh'),verge=node.name.endsWith('verge-0')
      const red=c?Math.round(c.getX(i)*255):0
      // At the eastern T the material pass has already blended the
      // asphalt RGB. Its 66 mm crown still distinguishes it from the
      // old 87 / 99 mm cycle strip. Bury both red margins all the way
      // to their final vertices, even where they pass the lane cutoff.
      if(node.name==='hslane-road_mesh-0'&&x> -1070.31&&x< -1064.08&&z> -297.42&&z< -287.25){
        const ground=west.surface.height(x,z)
        if(Math.abs(y-ground-.066)<.009)continue
        if(red===114||red===123){
          p.setY(i,Math.min(y,ground-.192));changed=true
          continue
        }
      }
      const oldLane=x>=-1335.9&&x<=-1085&&gap<2.1
      const tip=x> -1085&&x< -1064.4&&exitOffset(x,z)<3.82
      // Retire the orange tip of the old trail, keeping the crossing's
      // dark asphalt and its markings at their original road level.
      if(tip&&(red===32||red===172||red===177))continue
      // The long cut at 1/2 and the apron at 2/3 share the narrow way's
      // shoulders. Moving just the centre ribbon leaves its trim upright.
      // The west border of the former No. 3 footway is 58 cm outside
      // the paving mask. Keeping that one strip raises a stranded slab
      // up to 1.54 m above the lawn at the top of the descending stairs.
      const links=apronArea(x,z)||node.name==='hslake-road_mesh-0'&&
        x>=-1177.81&&x< -1177.19&&z>=-318.99&&z< -302.29
      const approach=entry&&gap<11.8&&x>=-1335.9&&x<=-1085
      if(!oldLane&&!tip&&!links&&!approach)continue
      if(x< -1328&&red!==114&&red!==72&&red!==123&&(z<f.l||red!==106&&red!==48))continue
      const h=west.surface.height(x,z)
      // The shared regrade has already run. A second delta stretches
      // the old verge down the wall instead of bedding it on the soil.
      // These four long GLB faces cross the short side of the wing
      // path. Clip their outside vertices too, not just their centres.
      const wing=verge&&x>=-1167.36&&x<=-1161.79&&z>=-308.87&&z<=-303.91
      const top=wing?Math.min(-3.31,h-.247):links?stepBed(x,z,h-(verge?.36:.186)):h-(verge?.36:.115)
      // The old entrance cap is at most 19 mm above the local bed.
      // Preserve the full 205 mm removal where the grade cut it lower.
      const retired=entry&&links&&y>h&&y<=h+.01901
      const newY=Math.min(top,retired?y-.205:y)
      if(y>newY){p.setY(i,newY);changed=true}
    }
    if(changed){
      p.needsUpdate=true
      g.computeBoundingBox()
      g.computeBoundingSphere()
    }
  })
}
export function drape(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,_band:number){
  const r=32768*q
  if(ox+r< -1339||ox-r> -1066||oz+r< -319||oz-r> -220)return
  const walkEnd=ox===-1286&&oy===1&&oz===-246&&q===.0005&&_band===0
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const k=ink[j+3],rgb=(ink[j]<<16)|(ink[j+1]<<8)|ink[j+2]
    // Both bands carry a flat ochre duplicate of the original trail.
    // At the shelter the old surface is > 1 m above the new one. The
    // common small-delta turf pass therefore leaves those fans at their
    // source level. Seat the old fan beneath the actual tiled area.
    const turf=k===4&&rgb===0x99b761,oldPaving=k===0&&rgb===0xaeaa99
    if(!turf&&!oldPaving&&rgb!==0xaa947a&&k!==7&&k!==8)continue
    if(walkEnd&&rgb===0xaa947a&&k===0){
      // The two path edges under walk 2 meet at (-1284.1,-246.7).
      // The split fan stops 49 cm short of their common toe. Return
      // its two end corners to the original vertex before bedding it,
      // and round the shared edge samples out by one half-mm unit.
      const dx=p[i]-3800,dz=p[i+2]+1400
      if((dx===525&&dz===821)||(dx===514&&dz===828)){
        p[i]=3800;p[i+1]=-837;p[i+2]=-1400
      }else if((dx===526&&dz===821)||(dx===532&&dz===830))p[i]++
      else if((dx===518&&dz===835)||(dx===526&&dz===848))p[i]--
      else if(dx===515&&dz===830)p[i+2]++
    }
    const x=ox+p[i]*q,z=oz+p[i+2]*q
    if(!span(x,z)||x< -1336.6)continue
    const f=section(x),d=z-f.r
    // Survey triangles can span the entire retaining wall. Bed their
    // distant vertices beneath its upper garden to avoid a diagonal
    // through the lower tree strip and first landing at No. 5.
    const garden=x>=-1331.8&&x<=-1087&&d>-.8&&d<(x< -1234?6.594:5.69)&&(turf||oldPaving)
    if(oldPaving&&!garden&&!(x>=-1198&&x<=-1097&&z>=f.l-3.55&&z<=f.r+6))continue
    const reach=turf?(x> -1334&&x< -1318?4.23:x>=-1137&&x<=-1094?2.16:.86):7.12
    const apron=apronArea(x,z)
    if(!garden&&!apron&&(x> -1085?exitOffset(x,z)>4.31||x> -1067:Math.max(f.l-z,d)>reach))continue
    // The two rebuilt rear walks already sit on the revised bank.
    // Register their surrounding lawn to the soil, not to the underside
    // of a retired stair. WestGrade will add the signed delta once.
    if(turf&&apron&&((x>=-1158&&x<=-1145&&z>=-310&&z<=-299)||
        (x>=-1110.8&&x<=-1099&&z>=-294.6&&z<=-287.15))){
      const a=Math.round((s.height(x,z)-.024-(s.west?.delta(x,z)??0)-oy)/q)
      if(a>=-32768&&a<32768)p[i+1]=a
      continue
    }
    // A turf vertex still receives the small field correction after
    // this pass. Account for a positive correction only once.
    const h=s.height(x,z)-.127
    const correction=turf||oldPaving?Math.max(0,s.west?.delta(x,z)??0):0
    const bed=garden?Math.min(h,level(f,1)-.197):apron?stepBed(x,z,h)-.237:h
    const a=Math.round((bed-correction-oy)/q)
    if(a>=-32768&&a<32768)p[i+1]=Math.min(p[i+1],a)
  }
}

// A physical batch covers one short length of the alley, never the
// whole dormitory row. Keep render and contact diagonals identical.
function batch(lot:Maker,place:Place|undefined,pivot:P,id:string,label:string){
  const m=lot(pivot,label),deck:number[]=[],wall:number[]=[]
  if(m)m.finishKind=105
  function face(a:P,b:P,c:P,d:P,col:number,k=104,use?:'deck'|'wall'){
    if(m)m.quad(a,b,c,d,col,k)
    else if(use){
      const out=use==='deck'?deck:wall
      out.push(...a,...b,...c,...a,...c,...d)
    }
  }
  // The opposite kerbs run in reverse order. Keep the shared diagonal
  // while winding every support triangle upward on both sides.
  const floor=(a:P,b:P,c:P,d:P,color:number,k=108)=>{
    if((b[2]-a[2])*(c[0]-a[0])<(b[0]-a[0])*(c[2]-a[2]))face(a,d,c,b,color,k,'deck')
    else face(a,b,c,d,color,k,'deck')
  }
  const barrier=(a:P,b:P,c:P,d:P,color:number,k=104)=>face(a,b,c,d,color,k,'wall')
  return {m,face,floor,barrier,
    // Preserve the saved contact key when the flight and the walk
    // now fit on a single page.
    finishPassage(){
      if(deck.length)place?.('hs2-inner-'+id+'-deck-0',deck.splice(0),true)
    },
    finish(){
    if(deck.length)place?.('hs2-inner-'+id+'-deck',deck,true)
    if(wall.length)place?.('hs2-inner-'+id+'-wall',wall)
  }}
}
export type Batch=ReturnType<typeof batch>
export function pavement(s:SurfaceData,x:number,z:number){
  const junction=x> -1072.18&&x< -1061.43&&z> -299.91&&z< -287.69
  if(!junction&&!span(x,z))return
  if(x>=-1085){
    if(!junction&&(x> -1065||exitOffset(x,z)>5.26))return
  }else{
    const f=section(x)
    if(z<f.l-19)return
    // The covered stair at No. 6 reaches more than 18 m beyond
    // the new kerb. Include its landing and final paving triangles.
    if(z>f.r+18&&!flights.some(f=>{
      if(!f.over)return false
      const dx=x-f.x,dz=z-f.z
      return Math.abs(dx*f.v-dz*f.u)<=f.outer+.35&&dx*f.u+dz*f.v<=f.length+.61
    }))return
  }
  let h:number|undefined
  for(const p of s.levels(x,z))
    if((p.id.startsWith('surface.hs2-inner-')&&p.id.includes('-deck')||
        /^surface\.architecture-steps-way-8658605(88|89|90)-/.test(p.id)||
        p.id.startsWith('surface.architecture-entry-5-693341424.'))&&(h===undefined||p.y>h))h=p.y
  return h
}

// Way 346, 347 and 348 already carry the upper stair flights. Join
// their first tread, retaining the remaining flight and the south path.
// At No. 5 the landings end 6–46 cm short of the oblique first risers.
// Use the stone edges from 9d423765a82afe1c/0/115 and
// 77693629f25a82ee/17/39, /45/101 (entries 5, 4, 3 of 693341426).
type Link={start:Pair;end:Pair;half:number;top:number;side:1|-1;behind?:boolean;landing?:number;tread?:[Pair,Pair]}
const links:Link[]=[
  {start:[-1285.82,-246.87],end:[-1281,-238],half:1.32,top:.882,side:1},
  {start:[-1273.6,-255.26],end:[-1269.82,-249.82],half:1.06,top:1.565,side:1,
    tread:[[-1270.676,-248.94],[-1268.665,-250.251]]},
  {start:[-1251,-267.97],end:[-1248.45,-262.26],half:1.06,top:1.586,side:1,
    // The middle portal needs a level turn between the two flights.
    // Keep the street toe, upper stone edge, rise and number of steps.
    landing:.82,
    tread:[[-1249.404,-261.479],[-1247.268,-262.573]]},
  {start:[-1231.7,-276.62],end:[-1228.65,-269.8],half:1.06,top:1.765,side:1,
    tread:[[-1229.747,-269.241],[-1227.424,-269.845]]},
  {start:[-1211.22,-284.72],end:[-1208.84,-276.65],half:1.34,top:1.078,side:1},
  {start:[-1130.24,-296],end:[-1130.90,-278.39],half:.91,top:1.649,side:1,behind:true},
  {start:[-1110.38,-288.48],end:[-1109.69,-277.14],half:.94,top:1.714,behind:true,side:1,
    tread:[[-1110.91,-277.03],[-1108.54,-276.69]]},
  // F1306–10. The head of this descent is west of the gable.
  // Hold the lower landing at its existing courtyard connection.
  {start:[-1257.7,-271.6284],end:[-1256.8,-289.5],half:1.64,top:-1.954,side:-1},
  {start:[-1170,-290.17],end:[-1169.5,-316.91],half:1.75,top:-2.811,side:-1}
]
function flight(link:Link){
  const {start:[x,z],end:[a,b],half,top,side}=link
  const length=Math.hypot(a-x,b-z),u=(a-x)/length,v=(b-z)/length
  const over=link.behind?shedDepth:0
  const edge=(d:number)=>{
    let i=0,j=length
    for(let k=0;k<18;k++){
      const l=(i+j)/2,f=section(x+u*l+v*d)
      if((z+v*l-u*d-(side>0?f.r+over:f.l))*side<0)i=l
      else j=l
    }
    return j
  }
  const outer=half+.23,left=edge(-outer),right=edge(outer),start=edge(0)
  const low=level(section(x+u*start),side>0?1:0)+(over?.026:0)
  const from=Math.max(left,right,start)+.08,to=length-.12
  const n=Math.max(1,Math.round(Math.abs(top-low)/.151))
  const run=Math.min(.347,Math.max(.18,(to-from)/n))
  // f1336–40. Three shared bikes stand on a level recess against
  // the gable. The descending flight begins behind their front wheels.
  const third=side<0&&x> -1200
  const foot=side<0?from+(third?2.97:1.19):Math.max(from,to-run*n-1.01)
  const endRun=third?20.43:length-(link.landing??.12)
  const step=Math.min(run,(endRun-foot)/n)
  const crest=foot+n*step
  const at=(l:number,d:number,y:number):P=>[x+u*l+v*d,y,z+v*l-u*d]
  const h=(l:number)=>mix(low,top,sat((l-foot)/(crest-foot)))
  const ends=[at(left,-outer,low)[0],at(right,outer,low)[0]]
  return {x,z,u,v,low,top,half,side,outer,over,edge,start,at,length,n,step,foot,crest,h,tread:link.tread,
    min:Math.min(...ends),max:Math.max(...ends)}
}
const flights=links.map(flight)
function stepBed(x:number,z:number,y:number){
  // Continue the cut below the splayed paving by Two. The old turf
  // crossed the side of the lower landing before reaching the steps.
  if(x> -1258&&x< -1247&&z< -278&&z> -291){
    const w=ease((x+1258)/2.55)*ease((-1247-x)/3.12)*ease((-278-z)/4.25)*ease((z+291)/2.3)
    y+=w*Math.min(0,-2.191-y)
  }
  for(const f of flights){
    const dx=x-f.x,dz=z-f.z,d=dx*f.v-dz*f.u,l=dx*f.u+dz*f.v
    if(Math.abs(d)>f.outer+2.4||l<0||l>f.length+1.5)continue
    // Beyond the cycle roof the flat approach begins well before
    // the first riser. Cut the soil for the whole landing as well.
    const base=f.side<0||f.over?f.start:f.foot
    const w=ease((f.outer+2.4-Math.abs(d))/(f.over?1.06:1.68))*ease((f.length+1.5-l)/1.85)*ease((l-base+3.2)/2.4)
    y+=w*Math.min(0,f.h(l)-(f.over?.364:.237)-y)
  }
  return y
}
// The architecture contact pages store these stone corners in cm.
function treadPoint(g:Batch,[x,z]:Pair,top:number):P{
  const snap=(v:number)=>g.m?v:-Math.round(-v*100)/100
  return [snap(x),top,snap(z)]
}
function stairs(g:Batch,f:ReturnType<typeof flight>){
  const {at,low,top,n,foot,crest,step,half,length,side,outer}=f
  const lip=(d:number):P=>{
    const [x]=at(f.edge(d),d,0)
    const p=point(x,side>0?1:0)
    return f.over?[x,p[1]+.026,p[2]+f.over]:p
  }
  const y=(i:number)=>mix(low,top,i/n)
  const panel=(i:number,j:number,first:number,last:number,omit=0)=>{
    for(const sign of [-1,1]){
      if(sign===omit)continue
      const a=sign*half,b=sign*outer
      const l=at(i,a,first),r=at(j,a,last),u=at(i,b,first),v=at(j,b,last)
      g.face(l,r,v,u,0xd9b59e,106)
      g.barrier(up(l,-.86),up(r,-.86),r,l,0xd3a992,106)
      g.face(up(u,-1.52),up(v,-1.52),v,u,0xb48d7b,106)
      g.face(up(l,-.257),up(r,-.257),up(r,-.277),up(l,-.277),0x9c7767,105)
      if(g.m)g.m.beam(up(l,.012),up(r,.012),.042,.024,0xe9d7c7)
    }
  }
  for(let j=0;j<8;j++){
    const a=mix(-outer,outer,j/8),b=mix(-outer,outer,(j+1)/8)
    g.floor(lip(a),lip(b),at(foot,b,low),at(foot,a,low),0xdadad4,110)
  }
  // The gap through the lawn is a slab, with a visible edge all the
  // way back to the first tread. The side never hangs above the soil.
  for(const sign of [-1,1]){
    const a=lip(sign*outer),b=at(foot,sign*outer,low)
    g.face(a,b,up(b,-1.61),up(a,-1.61),0xb79c87,106)
    if(side<0&&f.x< -1200){
      const back=f.at(foot,sign*half,low)
      const c=up(lip(sign*half),.347),d=up(back,.372)
      const l=up(a,.347),r=up(b,.372)
      g.barrier(up(c,-.743),up(d,-.743),d,c,0xd4b296,106)
      g.face(l,r,d,c,0xe0c5ad,106)
      g.face(a,b,r,l,0xb38e77,106)
      g.face(up(c,-.617),up(l,-.617),l,c,0xd4b296,106)
      g.face(up(c,-.203),up(d,-.203),up(d,-.222),up(c,-.222),0xa78c7a,104)
      if(g.m)for(const [x,y] of [[l,r],[c,d],[c,l]]){
        // F1307–09. The narrow tan tiles turn across the end cap.
        const n=Math.max(1,Math.round(Math.hypot(x[0]-y[0],x[2]-y[2])/.083))
        for(let i=0;i<n;i++){
          const q=lerp(x,y,i/n)
          g.m.beam(q,up(q,-.36),.009,.01,0x806f62)
        }
        g.m.beam(up(x,-.158),up(y,-.158),.018,.036,0x746760)
        g.m.beam(x,y,.035,.012,0xe2d0b9)
      }
    }
  }
  const cap=at(length,-half,top),end=at(length,half,top)
  if(f.tread){
    const [a,b]=f.tread.map(p=>treadPoint(g,p,top))
    g.floor(cap,end,b,a,0xd9d7ce,110)
    g.face(cap,a,up(a,-1.16),up(cap,-1.16),0xbda894,106)
    g.face(b,end,up(end,-1.16),up(b,-1.16),0xbda894,106)
  }else g.face(cap,end,up(end,-1.16),up(cap,-1.16),0xbda894,106)
  // The first riser is at the lower end. Share each tread with physics.
  for(let i=0;i<n;i++){
    const a=foot+step*i,b=a+step,h=side>0?y(i+1):y(i)
    const edge=side>0?a:b
    g.face(at(edge,-half,y(i)),at(edge,half,y(i)),at(edge,half,y(i+1)),at(edge,-half,y(i+1)),0xc7b9aa,106)
    g.floor(at(a,-half,h),at(a,half,h),at(b,half,h),at(b,-half,h),0xd6d4cc,110)
    const l=side>0?a:b-.039
    g.face(at(l,-half,h+.006),at(l,half,h+.006),at(l+.039,half,h+.006),at(l+.039,-half,h+.006),0x7c746b,105)
  }
  g.floor(at(crest,-half,top),at(crest,half,top),at(length,half,top),at(length,-half,top),0xd9d7ce,110)
  panel(foot,crest,low+.372,top+.372)
  if(side===-1&&f.x> -1200){
    // The signed walk to the west doorway of No. 3 crosses the east
    // parapet on the lower landing. Leave that side open, including
    // capsule clearance to both ends of the opening.
    const gap=Math.max(16.27,crest)
    if(crest<gap)panel(crest,gap,top+.372,top+.372)
    const end=Math.max(19.54,gap+1.95)
    panel(gap,end,top+.372,top+.372,-1)
    panel(end,length,top+.372,top+.372)
  }else panel(crest,length,top+.372,top+.372)
  for(const sign of [-1,1]){
    const a=at(foot,sign*half,low+.372),b=at(foot,sign*outer,low+.372)
    g.face(a,b,up(b,-.63),up(a,-.63),0xc6ad9a,106)
    const c=at(length,sign*half,top+.372),d=at(length,sign*outer,top+.372)
    g.face(c,d,up(d,-.63),up(c,-.63),0xc6ad9a,106)
  }
}

// The tail lamps in f1338–42 put the rear at (-1163.7,-305.06).
// The front wheel turns in towards the wall, clear of the road.
// Seat the four tyres and the original parking shadow on the same plane.
const gx=-1161.48,gz=-305.64
const silverBed=(x:number,z:number)=>-.968+.002*(x-gx)+.006*(z-gz)
export function parking(_s:SurfaceData):ParkedCar[]{
  const yaw=-76*Math.PI/180,dx=-Math.sin(yaw),dz=-Math.cos(yaw)
  const x=gx,z=gz,y=silverBed(x,z),width=1.938,length=4.841,axle=1.3605,w=.8025
  const q=(u:number,v:number):P=>{
    const a=x+u*dx-dz*v,b=z+u*dz+dx*v
    return [a,silverBed(a,b)-.128,b]
  }
  const a=length*.477,b=width*.479,hull:number[]=[]
  const ring=[q(a-.236,-b),q(a,.257-b),q(a,b-.257),q(a-.236,b),
    q(.236-a,b),q(-a,b-.257),q(-a,.257-b),q(.236-a,-b)]
  for(let j=0;j<ring.length;j++){
    const l=ring[j],r=ring[(j+1)%ring.length]
    hull.push(...l,...r,...up(r,1.708),...l,...up(r,1.708),...up(l,1.708))
  }
  return [{asset:'wagon',x,y,z,color:0xe1e0dd,silverEstate:true,yaw,tilt:Math.atan(.002*dx+.006*dz),
    roll:Math.atan(.006*dx-.002*dz),hull,width,length,axle,w}]
}

// At 10:54 and 11:09 the lower stair disappears almost immediately
// behind its cheek. A separate tiled apron continues towards the gable.
const fans=flights.filter(f=>f.side<0).map(f=>{
  const second=f.x< -1200,width=second?9.31:12.72
  const edge=-f.outer-width
  // In F1338–44 the grass between the lower stair and the colonnade
  // rounds into the tiled lane, just beyond the end of the parking bay.
  // Preserve the full width of both stair cheeks and the parking plane.
  const radius=second?0:.95
  const xmax=f.at(f.edge(edge),edge,0)[0]+radius
  return {f,width,second,xmax,radius}
})
// Turn towards the lane behind the silver wagon. The lower walk
// continues between this drop and the piers along the gable.
function parkingBack(x:number){
  return -306.565-.961*ease((x+1163.43)/2.91)+1.25*ease((x+1159.14)/3.18)
}
// Recess the base of the cheek behind the lower walk. The last bay
// partly overhangs the old return. Keep its lower floor continuous.
// Stop 8 cm short of the unpaired soil edge at the western turn.
// The lower pavement and parking cheek must meet on the same line.
const returnDepth=.78
function lowerReturn(x:number){
  return returnDepth*ease((x+1166.77)/2.03)*ease((-1160.48-x)/2.24)
}
function fanPoint(s:SurfaceData,item:typeof fans[number]){
  const {f,width,second,radius}=item,run=second?16.26:17.13
  const p=(i:number,j:number):P=>{
    const d=-f.outer-width*i
    const l=f.edge(d),q=f.at(l,d,0)
    const a=point(q[0],0)
    // The pale flags spread across the whole gable front but taper
    // towards the lower path. The first course meets the cheek exactly.
    const end=f.at(run,second?-f.outer-4.56*i:d,0),turn=3/14
    // The outer edge turns around the front wheel at the gable.
    if(!second)end[2]=parkingBack(end[0])
    const angle=Math.PI*.5*sat(j/turn)
    const arc=radius>0&&i===1&&j<turn
    const t=arc?turn*(1-Math.cos(angle)):j
    const b=lerp(a,end,t)
    if(arc){
      b[0]+=radius*(1-Math.sin(angle))
      const lip=point(b[0],0)
      b[2]+=(lip[2]-a[2])*(1-t/turn)
      a[1]=mix(a[1],lip[1],1-t/turn)
    }
    const h=s.height(b[0],b[2])+.078
    b[1]=Math.max(h,mix(a[1],second?-1.685:-.966,ease(t)))
    if(!second){
      const [x,,z]=b
      const w=ease((x+1166.23)/1.54)*ease((-1156.76-x)/1.816)*ease((-303.54-z)/.215)*ease((z+307.19)/.738)
      b[1]=mix(b[1],silverBed(x,z),w)
    }
    return b
  }
  return p
}
function fan(s:SurfaceData,g:Batch,item:typeof fans[number]){
  const {second}=item,p=fanPoint(s,item)
  if(second&&g.m){
    // A pair of low, splayed cycads beside the path, in front of the
    // taller palms. Both trunks stay outside the open stair width.
    const m=g.m
    for(const [x,z,lean,h,size] of [[-1260.48,-279.83,-.097,1.37,1.076],[-1259.71,-278.75,.43,1.54,1.34]]){
      const base=s.height(x,z)-.117
      const trunk=(u:number):P=>[x+lean*u,base+h*u,z-.257*u*u]
      for(let k=0;k<12;k++){
        m.pipe(trunk(k/12),trunk((k+1)/12),k>8?.112:.136,k%2?0x43382c:0x544637,8)
        m.pipe(trunk(k/12),trunk((k+.317)/12),.15,0x685242,7)
      }
      featherLeaves(m,trunk(1),size,lean)
    }
  }
  const n=second?9:15
  const steps=second?14:23
  const row=(j:number)=>second?j/14:j<12?j/56:(j-9)/14
  for(let i=0;i<n;i++)for(let j=0;j<steps;j++){
    const a=p(i/n,row(j)),b=p((i+1)/n,row(j)),c=p((i+1)/n,row(j+1)),d=p(i/n,row(j+1))
    g.floor(a,b,c,d,0xd8d6c9,110)
    if(i===n-1){
      kerb(g,b,c,1)
      g.face(b,c,up(c,-1.57),up(b,-1.57),0xb49b87,106)
    }
    if(i===0)g.face(a,d,up(d,-1.61),up(a,-1.61),0xc5a38a,106)
    if(j===steps-1){
      const back=(v:P):P=>[v[0],v[1]-.124,v[2]+(second?0:lowerReturn(v[0]))]
      const h=back(c),k=back(d)
      if(h[2]>c[2]||k[2]>d[2]){
        g.face(c,d,up(d,-.124),up(c,-.124),0xaca698,106)
        if(h[2]>c[2])g.m?.tri(up(c,-.124),h,up(d,-.124),0x8f877c,104)
        if(k[2]>d[2])g.m?.tri(h,k,up(d,-.124),0x8f877c,104)
        g.barrier(h,k,up(k,-2.12),up(h,-2.12),0xaca698,106)
      }else g.face(c,d,up(d,-2.22),up(c,-2.22),0xaca698,106)
    }
  }
}

const crossovers=[[-1210.55,-1204.65],[-1150.62,-1147.38],[-1110.06,-1103.15]]
function doorWalk(s:SurfaceData,i:number){
  const [u,v,dx,dz]=doors[i],[a,b]=crossovers[i]
  const at=(d:number,t:number):P=>{
    const q=point(mix(a,b,d),0)
    const w=(d-.5)*3.15
    const x=mix(q[0],u+.38*dx+w*dz,t),z=mix(q[2],v+.38*dz-w*dx,t)
    if(i!==0){
      const [start,end]=recess(i)
      return [x,mix(q[1],-2.69,sat((t-start)/(end-start))),z]
    }
    const l=s.height(u+.38*dx+w*dz,v+.38*dz-w*dx)+.048
    return [x,Math.max(s.height(x,z)+.049,mix(q[1],l,t)),z]
  }
  return at
}
// The path to the original door leaves the bottom landing. Both
// edges turn behind the three shared bikes and the silver car, not
// through the middle of the descent. Keep the rear path below the
// parking apron and leave a full-height opening in its cheek.
const lowerWalk=[
  [-1165.012,-312.263,-1166.93,-310.115],
  [-1164.91,-309.17,-1167.41,-306.565],
  [-1164.38,-308.66,-1164.76,-306.565],
  [-1163.05,-308.69,-1163.05,parkingBack(-1163.05)],
  [-1160.47,-309.10,-1160.47,parkingBack(-1160.47)],
  [-1159.14,-309.13,-1159.14,parkingBack(-1159.14)],
  [-1157.67,-308.70,-1157.67,parkingBack(-1157.67)],
  [-1156.49,-307.83,-1156.49,parkingBack(-1156.49)],
  [-1155.12,-307.74,-1155.12,parkingBack(-1155.12)],
  [-1153.08,-307.57,-1153.08,-306.108],
  [-1151.68,-307.47,-1151.68,-305.966]
]
function lowerPassage(g:Batch,at:ReturnType<typeof doorWalk>){
  const f=flights[8],end=lowerWalk.length+1
  function row(i:number,d:number):P{
    if(i===0)return f.at(f.crest+1.899-1.847*d,-f.half,f.top)
    if(i===end)return at(0,1-d*.229)
    const [x,z,X,Z]=lowerWalk[i-1]
    const a=mix(x,X,d),h=mix(mix(f.top,-2.69,i/end),-2.91,lowerReturn(a)/returnDepth)
    return [a,h,mix(z,Z+lowerReturn(X),d)]
  }
  for(let i=0;i<end;i++){
    const a=row(i,0),b=row(i,1),c=row(i+1,1),d=row(i+1,0)
    g.floor(a,b,c,d,0xd2cec0,110)
    g.face(a,d,up(d,-1.37),up(a,-1.37),0xbba893,104)
    g.face(b,c,up(c,-1.37),up(b,-1.37),0xbba893,104)
  }
}

// The two No. 3 side entries descend to the original embedded
// thresholds. Infer the tread count from the rise and keep a landing
// level with the main lane and another level with the door.
const recess=(i:number)=>i===1?[.039,.768]:[.232,.895]
const entrySteps=11
function entryRun(g:Batch,i:number,at:ReturnType<typeof doorWalk>){
  const [start,end]=recess(i)
  for(let j=0;j<=entrySteps;j++){
    const a=j===0?0:mix(start,end,j/entrySteps)
    const b=j===entrySteps?1:mix(start,end,(j+1)/entrySteps)
    const edge=(d:number,t:number,step=j):P=>{
      const p=at(d,t)
      p[1]=mix(at(d,0)[1],-2.69,step/entrySteps)
      return p
    }
    for(let n=0;n<5;n++){
      const l=n/5,r=(n+1)/5,p=edge(l,a),q=edge(r,a),u=edge(l,b),v=edge(r,b)
      g.floor(p,q,v,u,0xd7d3c8,110)
      if(j<entrySteps){
        g.face(u,v,edge(r,b,j+1),edge(l,b,j+1),0xb8ac9a,106)
        if(g.m)g.m.beam(up(u,.003),up(v,.003),.03,.006,0x8e877b)
      }
    }
    for(const d of [0,1]){
      const p=edge(d,a),q=edge(d,b)
      g.face(p,q,up(q,-1.84),up(p,-1.84),0xa69481,106)
    }
  }
  // Close the last 22 cm from the new landing to the lower step
  // of the retained entrance. Its two corners are stored in cm.
  const a=at(0,1),b=at(1,1)
  const l:P=i===1?[-1150.34,-2.6877,-306.80]:[-1104.22,-2.6877,-294.5833]
  const r:P=i===1?[-1147.58,-2.6877,-306.66]:[-1101.82,-2.6877,-293.4627]
  g.floor(a,b,r,l,0xd7d3c8,110)
  for(const [p,q] of [[a,l],[b,r]])g.face(p,q,up(q,-.82),up(p,-.82),0xa69481,106)
}
function rearWalk(s:SurfaceData,g:Batch,i:number){
  const at=doorWalk(s,i)
  if(i===1){
    lowerPassage(g,at)
    g.finishPassage()
  }
  if(i!==0)return entryRun(g,i,at)
  for(let j=0;j<12;j++){
    const a=j/12,b=(j+1)/12
    for(let k=0;k<5;k++){
      const x=k/5,y=(k+1)/5
      g.floor(at(x,a),at(y,a),at(y,b),at(x,b),0xd7d3c8,110)
    }
    for(const side of [0,1]){
      const l=at(side,a),r=at(side,b)
      g.face(l,r,up(r,-1.14),up(l,-1.14),0xa69481)
    }
  }
}

// F1280–84. The grass continues around the bend before opening out
// beside the parked cycles. Both the straight throat and the first
// level bay stay fixed, as do the trees on the opposite side.
const firstInset=(x:number)=>(3.89*ease((x+1316.45)/6.85)+2.21*ease((x+1312.8)/9.4))*ease((-1293.25-x)/11)

// F1312–18. The lawn at No. 2 reaches in between the bin and the
// first parked cycle. Use the same offset for tile, kerb and drain.
// Keep the crown and the stairs on the opposite side in place.
const secondInset=(x:number)=>3.37*ease((x+1245)/9)*ease((-1219.5-x)/8.3)
const bankInset=(x:number)=>2.87*ease((x+1240.95)/8.2)*ease((-1222.25-x)/4.82)
const southInset=(x:number)=>firstInset(x)+secondInset(x)
function southRim(x:number,d=0,h=0){
  const f=section(x)
  return point(x,(southInset(x)+d)/(f.r-f.l),h)
}
function northRim(x:number){
  const f=section(x)
  return point(x,1-bankInset(x)/(f.r-f.l))
}
function firstLawn(s:SurfaceData,g:Batch,x:number,u:number){
  const mid=.5*(x+u)
  if(mid< -1318||mid>=-1292.46)return
  const edge=(x:number,d:number):P=>{
    const [,y,z]=southRim(x)
    const depth=3.94-3.48*ease((x+1318)/3.66)+1.47*ease((x+1312)/3.97)
    const reach=.05+(depth-.05)*ease((-1292.51-x)/3.43)
    const v=z-.126-d*(firstInset(x)+reach),base=s.height(x,v)
    const h=mix(y+.071,base-.036,ease(d))
    return [x,Math.max(h,base+.048-.096*ease((x+1318)/2.65)),v]
  }
  for(let j=0;j<8;j++){
    const a=j/8,b=(j+1)/8
    g.floor(edge(x,a),edge(u,a),edge(u,b),edge(x,b),0x8ca251,4)
  }
}
function secondLawn(s:SurfaceData,g:Batch,x:number,u:number){
  const west=fans[0]
  if(x<west.xmax||x>=-1217.4)return
  // Follow the oblique edge of the landing for the first courses.
  const apron=fanPoint(s,west),a=apron(1,0),b=apron(1,2/14)
  const slope=(b[0]-a[0])/(b[2]-a[2])
  const row=(x:number,t:number):P=>{
    const [,y,z]=southRim(x),reach=2.9*ease((-1217.4-x)/3.6)
    const v=z-.08-(secondInset(x)+reach+.04)*t
    const q=x+(v-z)*slope*ease((west.xmax+3.24-x)/3.24)
    return [q,mix(y+.074,s.height(q,v)-.035,ease(t)),v]
  }
  for(let j=0;j<7;j++){
    const t=j/7,d=(j+1)/7
    g.floor(row(x,t),row(u,t),row(u,d),row(x,d),0x89a05d,4)
  }
}

// F1314–18. The original stair runs diagonally into the tree bed.
// Across the 2.87 m extension its centreline moves 1.07 m west.
const approach=1.07,secondToe=flights[3]
const firstJamb=secondToe.min-approach,lastJamb=secondToe.max-approach
const onApron=(x:number)=>x>firstJamb&&x<lastJamb
function secondGarden(g:Batch,x:number,u:number){
  if(!bankInset(x)&&!bankInset(u))return
  const back=(x:number)=>{
    const shift=approach*ease((x-firstJamb+5)/5)*ease((lastJamb+5-x)/5)
    return point(x+shift,1)
  }
  const p=northRim(x),q=northRim(u),a=back(x),b=back(u)
  if(onApron((x+u)*.5)){
    g.floor(p,q,b,a,0xdadad4,110)
    if(x===firstJamb)kerb(g,p,a,1)
    if(u===lastJamb)kerb(g,q,b,-1)
    return
  }
  // Overlap the underside of the kerb and share the existing bank edge.
  const soil=(p:P,d:number):P=>[p[0],p[1]+.078,p[2]+d]
  g.floor(soil(p,.082),soil(q,.082),soil(b,.126),soil(a,.126),0x93836d,104)
}

// f1340–48. A low grass bed wraps the parking return, breaks at the
// tiled walk to the stair and stops at the gallery. Reuse the exact
// rounded cheek, the two door edges and the gallery edge as boundaries.
function thirdLawn(s:SurfaceData,g:Batch,x:number,u:number){
  const west=fans[1],[a,b]=crossovers[1]
  const mid=.5*(x+u),left=mid<a
  if(mid<west.xmax||mid>galleryStart||(!left&&mid<b))return
  const apron=fanPoint(s,west),walk=doorWalk(s,1)
  const row=(x:number,t:number):P=>{
    // Stop the turf at the edge of the bottom landing.
    const lip=point(x,0),door=left?walk(0,t*recess(1)[1]):walk(1,t)
    const edge=left?apron(1,t):forecourt(galleryStart,t)
    const k=left?(a-x)/(a-west.xmax):(x-b)/(galleryStart-b)
    const p=lerp(door,edge,k)
    // Keep the road-side strip flush against its small square kerb.
    p[2]+=(lip[2]-mix(point(left?a:b,0)[2],point(left?west.xmax:galleryStart,0)[2],k))*(1-t)
    const back=left?mix(-1.21,edge[1],ease(k)):-1.075
    const shoulder=mix(lip[1]+.081,back,ease(t))
    const h=mix(door[1]+.053,shoulder,ease(k*4.6))
    p[1]=Math.max(s.height(p[0],p[2])+.04,mix(h,edge[1]+.074,ease((k-.83)/.17)))
    return p
  }
  const n=left?23:18
  for(let i=0;i<n;i++){
    // The curved parking corner uses 12 short chords in the first 3/14.
    const d=(j:number)=>left?(j<12?j/56:(j-9)/14):j/18
    const j=d(i),k=d(i+1)
    const p=row(x,j),q=row(x,k),r=row(u,k),v=row(u,j)
    g.floor(p,q,r,v,0x89a05d,4)
    if((left&&u===a)||(!left&&x===b)){
      const l=left?v:p,h=left?r:q
      g.face(l,h,up(h,-.34),up(l,-.34),0x9b9679,106)
    }
    if(i===n-1){
      if(left)g.barrier(q,r,[r[0],-2.89,r[2]],[q[0],-2.89,q[2]],0x756c50,104)
      else g.face(q,r,up(r,-.84),up(q,-.84),0x756c50,104)
    }
  }
}
function galleryPaving(g:Batch,x:number,u:number){
  for(let j=0;j<9;j++){
    const l=forecourt(x,j/9),r=forecourt(u,j/9),a=forecourt(x,(j+1)/9),b=forecourt(u,(j+1)/9)
    g.floor(l,a,b,r,j===8?0xc2bdb0:0xd7d6d0,j===8?106:108)
    if(x===galleryStart){
      kerb(g,l,a,-1)
      g.face(l,a,up(a,-1.04),up(l,-1.04),0xb4a688)
    }
    if(u===galleryEnd){
      kerb(g,r,b,1)
      g.face(r,b,up(b,-1.04),up(r,-1.04),0xb4a688)
    }
    if(j===8)g.face(a,b,up(b,-.607),up(a,-.607),0xc1afa2)
  }
}

function open(x:number,side:number){
  return flights.some(f=>side===f.side&&x>f.min-.073&&x<f.max+.073)||
    side<0&&(x>galleryStart&&x<galleryEnd||crossovers.some(([a,b])=>x>a&&x<b)||fans.some(({f,xmax})=>x>=f.max&&x<xmax))||
    side>0&&(x>canopy[0]&&x<canopy[1]||x> -1104.15&&x< -1088.1)
}
function kerb(g:Batch,a:P,b:P,sign:number,rim?:(x:number)=>P){
  const width=.138
  const dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz)
  const q=(p:P,t:number,h:number):P=>[p[0]-sign*dz*t/d,p[1]+h,p[2]+sign*dx*t/d]
  // Adjacent courses share the outer corner along the grass beds.
  // Separate chord normals would leave small gaps down to the old bed.
  const outer=(p:P):P=>{
    const x=p[0]
    if(!rim||!southInset(x))return q(p,width,.104)
    const slope=(rim(x+.025)[2]-rim(x-.025)[2])/.05
    const off=sign*width/Math.hypot(1,slope)
    return [x-off*slope,p[1]+.104,p[2]+off]
  }
  const l=up(a,.102),r=up(b,.102),u=outer(a),v=outer(b)
  g.face(up(a,-.31),up(b,-.31),r,l,0xc5c5b9,106)
  g.floor(l,r,v,u,0xe3ded4,106)
  g.face(u,v,up(v,-1.68),up(u,-1.68),0x958c7d,104)
  if(!g.m)return
  g.face(q(a,-.004,.004),q(b,-.004,.004),q(b,-.004,.021),q(a,-.004,.021),0x59594f,104)
  const n=Math.max(1,Math.round(d/.135))
  for(let i=0;i<n;i++){
    const p=lerp(a,b,i/n),r=lerp(a,b,(i+.084)/n)
    g.face(q(p,-.003,.014),q(r,-.003,.014),q(r,-.003,.104),q(p,-.003,.104),0x575950,104)
  }
}
function fields(g:Batch,row:(t:number)=>P,next:(t:number)=>P,k:number,marked:boolean,surround=false){
  const l=row(0),r=row(1),a=next(0),b=next(1)
  // The ochre parking line beside No. 1 is interrupted, with the
  // diagonal paver pattern visible between the faded segments (F1294).
  // Colour the same triangles the wheels use. No second decal sheet.
  const mid=(l[0]+a[0])*.5
  const ochre=marked&&(mid< -1307.75||mid> -1243.42||(mid+1307.75)%1.62<1.09)
  const length=Math.hypot(l[0]-r[0],l[2]-r[2]),end=Math.hypot(a[0]-b[0],a[2]-b[2])
  // Share the actual crown vertex on all three paving patterns.
  // Interpolating across it on either side of a stripe left a lip.
  const left=southInset(l[0]),far=southInset(a[0])
  const right=length-bankInset(r[0]),last=end-bankInset(b[0])
  const line=marked?[left,left+.146,left+.293,length*.5,right-1.71,right-1.64,right-.146,right]:
    [left,left+.146,left+.293,length*.5,length*.68,length*.82,length-.146,length]
  const stop=marked?[far,far+.146,far+.293,end*.5,last-1.71,last-1.64,last-.146,last]:
    [far,far+.146,far+.293,end*.5,end*.68,end*.82,end-.146,end]
  for(let j=1;j<line.length;j++){
    const frame=surround||j<3||j===7
    const c=ochre&&j===5?0xc5ac83:frame?0xd9d7cf:j===6?0xdbd9cf:0xe5e3de
    // Across the banked section a single triangle can span over five
    // metres. Split the two wide strips along the tyre tracks so that
    // successive diagonals do not alternate the wheel's local grade.
    const count=l[0]>=-1311&&l[0]<-1085?Math.max(1,Math.ceil(Math.max(
      line[j]-line[j-1],stop[j]-stop[j-1])/.68)):1
    for(let n=0;n<count;n++){
      const lo=n/count,hi=(n+1)/count
      g.floor(row(mix(line[j-1],line[j],lo)/length),row(mix(line[j-1],line[j],hi)/length),
        next(mix(stop[j-1],stop[j],hi)/end),next(mix(stop[j-1],stop[j],lo)/end),c,frame?110:ochre&&j===5?104:k)
    }
  }
}

// Flare from the north-south street. The two throat corners turn
// independently. Its edges touch the eastern shoulder of way 865860585.
function mouth(s:SurfaceData,g:Batch){
  // Match the east kerb of 344 as it curves out to the bookshop.
  // The first flag follows this arc. Its opposite edge stays on
  // the fixed landing at One, including the two original mitres.
  const edge=(z:number)=>z< -229.61039?-1338.24346-(z+229.61039)*.41:
    z< -226.19677?-1338.24346-(z+229.61039)*.30673/3.41362:
    -1338.55019-(z+226.19677)*.99911/2.78014
  const row=(t:number)=>(d:number):P=>{
    const z=mix(-235.86,-225.34,d)
    const x=edge(z)-.01+fieldShop(z)
    const p=point(-1334,d)
    const a=mix(x,p[0],t)
    const corner=1-ease(d/.36)
    const along=1-(1-t)**2*(1-corner*t)-.064*corner*t*(1-t)
    const b=mix(z,p[2],along)+.16*Math.sin(Math.PI*t)*(1-2*d)*(1-corner)
    // The track has a 12 mm overlay here. Start on that overlay and
    // let the flags clear its transverse joints before climbing to One.
    const h=s.height(a,b)+.08+.013*ease(t/.14)*(1-ease((t-.58)/.42))
    // The lower corner runs out of length near the last flag.
    // Interpolate its rise by distance to the fixed low kerb.
    const rise=p[1]+.08*(a-p[0])+.066*(b-p[2])
    return [a,Math.max(mix(mix(s.height(x,z)+.08,p[1],t),rise,corner),h),b]
  }
  for(let j=0;j<16;j++){
    const l=row(j/16),r=row((j+1)/16)
    // Preserve both shoulder corners and sample the crown along its
    // entire width. A single long chord here slices into the traffic.
    const cuts=[0,.013,.026,.12,.21,.3,.4,.5,.58,(235.86-229.61039)/10.52,.71,.8,.88,(235.86-226.19677)/10.52,.987,1]
    for(let k=1;k<cuts.length;k++){
      // F1270–72. The grey concrete extends past the western mitre.
      // The first light course is recessed on the bookshop side.
      const a=cuts[k-1],b=cuts[k],start=b<=.4?6:b<=.58?5:b<=.8?4:3
      const apron=j<start,frame=j===start||k<3||k===cuts.length-1
      g.floor(l(a),l(b),r(b),r(a),apron?0x92908b:frame?0xd4d2cb:b>.68?0xd9d7cf:0xe2e1dc,
        apron?5:frame?110:109)
    }
    kerb(g,l(0),r(0),-1)
    kerb(g,l(1),r(1),1)
  }
  // F1269–72. The narrow flags beside the painted palm are above
  // the turn. Each transverse course meets the top of the actual kerb.
  const flags=(t:number,d:number):P=>{
    const a=row(t)(1),p=row(Math.max(0,t-.002))(1),q=row(Math.min(1,t+.002))(1)
    const length=Math.hypot(q[0]-p[0],q[2]-p[2])
    const x=a[0]-.135*(q[2]-p[2])/length,z=a[2]+.135*(q[0]-p[0])/length
    const width=1.51-.84*ease((t-.44)/.5)
    const u=x-d*width*(q[2]-p[2])/length,v=z+d*width*(q[0]-p[0])/length
    return [u,mix(a[1]+.104,Math.max(a[1]+.116,s.height(u,v)+.185),d),v]
  }
  for(let j=0;j<16;j++)for(let i=0;i<4;i++){
    const a=flags(j/16,i/4),b=flags((j+1)/16,i/4)
    const c=flags((j+1)/16,(i+1)/4),d=flags(j/16,(i+1)/4)
    g.floor(a,b,c,d,(i+j)%3?0x9e9b90:0x959388,80)
    if(i===3)g.face(c,d,up(d,-.37),up(c,-.37),0x77746c,104)
    if(j===0)g.face(a,d,up(d,-.34),up(a,-.34),0x77746c,104)
    if(j===15)g.face(c,b,up(b,-.34),up(c,-.34),0x77746c,104)
    if(!g.m)continue
    g.face(up(a,.004),up(d,.004),up(lerp(d,c,.027),.004),up(lerp(a,b,.027),.004),0x605e56,104)
    g.face(up(a,.004),up(b,.004),up(lerp(b,c,.032),.004),up(lerp(a,d,.032),.004),0x68655c,104)
  }
  // In reverse view the eastern footway of 344 meets the underside
  // of the low kerb. Bring its narrow tiled return to the outside face.
  const outside=(t:number,d:number):P=>{
    const a=row(t)(0),p=row(Math.max(0,t-.002))(0),q=row(Math.min(1,t+.002))(0)
    const length=Math.hypot(q[0]-p[0],q[2]-p[2])
    const x=a[0]+.123*(q[2]-p[2])/length,z=a[2]-.123*(q[0]-p[0])/length
    // The last row of flags turns along the planted island instead
    // of crossing back to the apex and pinching the walk to a point.
    const b=-1332.73,c=mix(-235.39,point(b,0)[2]-.12,t)
    const post=point(b,0)
    const y=post[1]+.102+.066*(c-post[2]+.12)
    const lip=a[1]+.102+.08*(x-a[0])+.066*(z-a[2]+.12)
    return [mix(x,b,d),mix(lip,y,d),mix(z,c,d)]
  }
  for(let j=0;j<16;j++){
    const a=j/16,b=(j+1)/16
    for(let k=0;k<4;k++){
      const p=outside(a,k/4),q=outside(b,k/4),r=outside(b,(k+1)/4),t=outside(a,(k+1)/4)
      g.floor(p,q,r,t,0xa6a397,106)
      if(g.m){
        g.face(up(p,.003),up(q,.003),up(lerp(q,r,.029),.003),up(lerp(p,t,.029),.003),0x737167,104)
        if(j%3===0)g.face(up(p,.003),up(t,.003),up(lerp(t,r,.065),.003),up(lerp(p,q,.065),.003),0x737167,104)
      }
    }
  }
  // Continue the kerb around the nearer corner of the T-junction. Its
  // inner edge shares the last paving row. Taper into the old footway.
  const arc=(t:number,u:number):P=>{
    const a=outside(0,0),b=outside(0,1)
    // F0908–13. Follow the outside of the concrete on the approach
    // to One, down to the existing paved corner of the bookshop.
    const z=mix(a[2],-247.696,t)
    const base=mix(a[0]-fieldShop(a[2]),-1329.604-fieldShop(-247.696),t)
    const x=base+fieldShop(z)-.16*(1-t-Math.exp(-t*14))
    const w=ease(t/.71)
    const tx=mix(x,x+mix(b[0]-a[0],1.59,w),u)
    const tz=mix(z,z+mix(b[2]-a[2],.644,w),u)
    const lip=s.height(x,z)+.174+.017*u
    const y=mix(mix(a[1],b[1],u),lip,ease(t/(.108+.145*u)))
    return [tx,mix(y,-3.842+.017*u,ease((t-.81)/.19)),tz]
  }
  for(let j=0;j<32;j++){
    const t=j/32,v=(j+1)/32
    for(let k=0;k<4;k++){
      const a=arc(t,k/4),b=arc(v,k/4),c=arc(v,(k+1)/4),d=arc(t,(k+1)/4)
      g.floor(a,b,c,d,k===0?0xb2afa4:0xa6a397,106)
      if(k===0)g.face(up(a,-.335),up(b,-.335),b,a,0x837f78,104)
      if(k===3)g.face(c,d,up(d,-.42),up(c,-.42),0x777a68,104)
      if(g.m){
        g.face(up(a,.003),up(d,.003),up(lerp(d,c,.027),.003),up(lerp(a,b,.027),.003),0x78766e,104)
        g.face(up(a,.003),up(b,.003),up(lerp(b,c,.023),.003),up(lerp(a,d,.023),.003),0x78766e,104)
      }
    }
  }
}

// The final double bend is too sharp for an offset of the sampled way.
// Measured left and right runs are paired across it. The last cross
// section lies along the unchanged edge of 613986272.0.
const bend=[
  [-1085,-285.38,-1085,-277.94],
  [-1083.86,-284.73,-1084.04,-277.69],
  [-1082.02,-283.97,-1081.71,-277.26],
  [-1081.31,-284.03,-1079.25,-277.15],
  [-1080.78,-284.36,-1077.26,-277.48],
  [-1080.32,-285.04,-1075.94,-278.38],
  [-1079.11,-287.25,-1075.28,-280.13],
  // Pick up the actual grass strip of parcelParking. Its inner edge
  // stops at the four points under this kerb, not at the way centre.
  [-1077.89,-289.05,-1074.991,-283.718],
  [-1076.04,-290.22,-1073.829,-286.417],
  [-1073.51,-291.23,-1072.02,-287.121],
  [-1071.14,-292.48,-1069.861,-287.961],
  [-1070.48,-293.43,-1067.216,-288.995],
  [-1070.31,-294.29,-1066.697,-289.196],
  [-1070.04,-294.8,-1065.94,-289.414]
]
function exitOffset(x:number,z:number){
  let dist=100
  for(let i=1;i<bend.length;i++){
    const l=bend[i-1],r=bend[i]
    const a=(l[0]+l[2])*.5,b=(l[1]+l[3])*.5,u=(r[0]+r[2])*.5-a,v=(r[1]+r[3])*.5-b
    const t=sat(((x-a)*u+(z-b)*v)/(u*u+v*v))
    dist=Math.min(dist,Math.hypot(a+u*t-x,b+v*t-z))
  }
  return dist
}
// The parked row and the exit are on the same bench (f1343–1366).
// Do not raise the turning fan to the old bank, then drop it again.
const exitHeight=()=>profile[profile.length-1][3]
function turn(s:SurfaceData,g:Batch){
  // F1364–73. Continue the grass shoulder behind the north kerb. The
  // utility apron is lower than the turn. At the straight-to-bend seam
  // the raw raster is 0.64 m below the pavers, not the top of the bed.
  // All rays here run parallel to way 79, clear of its surveyed edge.
  const lawn=([x,y,z]:P,t:number):P=>{
    const u=-1064.83-x,v=-291.52-z
    const d=.796733*u-.604332*v,along=.604332*u+.796733*v
    const inner=ease((d-12.8)/5.05)
    const run=10.91-2.36*ease((d-5.2)/7.5)-along
    const width=mix(run,Math.max(2.36,run),inner)
    const l=mix(.037,width,t)
    const a=x-.604332*l,b=z-.796733*l,h=s.height(a,b)+.036
    const taper=ease((x+1090)/2)
    const w=mix((1-t)**2,1-ease((t-.19)/.81),inner)*taper
    return [a,h+Math.max(0,y+.049-h)*w,b]
  }
  for(let j=0;j<16;j++){
    const a=point(-1090+5*j/16,0),b=point(-1090+5*(j+1)/16,0)
    for(let k=0;k<10;k++){
      const l=lawn(a,k/10),m=lawn(a,(k+1)/10),p=lawn(b,(k+1)/10),n=lawn(b,k/10)
      g.floor(l,m,p,n,0x8ca251,4)
      if(k===9)g.face(m,p,up(p,-.38),up(m,-.38),0x746c4e)
    }
  }
  const row=(i:number,t:number)=>(d:number):P=>{
    const u=bend[i],v=bend[i+1]
    const x=mix(mix(u[0],u[2],d),mix(v[0],v[2],d),t)
    const z=mix(mix(u[1],u[3],d),mix(v[1],v[3],d),t)
    const y=exitHeight()+.031*(1-Math.abs(2*d-1))
    const h=s.height(x,z)+.119
    const deck=Math.max(h,mix(y,h,ease((x+1073)/4)))
    // Blend both ends of each cross-section into the crossing, so a
    // wheel turning across the splay never drops down to the base soil.
    return [x,deck-.053*ease((i+t-9.25)/3.75),z]
  }
  for(let i=0;i<bend.length-1;i++){
    // Keep the actual surface on top when an edge of the ramp comes
    // within the five-millimetre ground merge tolerance.
    if(i===7||i===8||i===9)stripe(i,i===7?.16:i===8?.23:.34)
    const count=8
    for(let j=0;j<count;j++){
      const q=row(i,j/count),r=row(i,(j+1)/count)
      fields(g,q,r,i<6?108:109,false,i===12&&j===7)
      kerb(g,q(0),r(0),-1)
      kerb(g,q(1),r(1),1)
      const a=q(0),b=r(0)
      for(let k=0;k<10;k++){
        const u=k/10,v=(k+1)/10
        const l=lawn(a,u),m=lawn(a,v),p=lawn(b,v),n=lawn(b,u)
        g.floor(l,m,p,n,0x8ca251,4)
        if(i===12&&j===7)g.face(n,p,up(p,-.82),up(n,-.82),0x746c4e)
        if(k===9)g.face(m,p,up(p,-.82),up(m,-.82),0x746c4e)
      }
    }
  }
  // The preserved crossing is already visible in hslane-road_mesh-0.
  // Carry its 66 mm raised surface through the mouth, from the first
  // full-height parcel row back to the lakeside grade.
  {
    const crown=(t:number,d:number):P=>{
      // Way 79 changes bearing at the centre of this T. Follow its
      // upstream tangent back to the last kerb, not the parcel tangent.
      const u=d*(1+.026*ease(t/1.4))
      const x=mix(-1065.926,-1062.48,u)-t*(t<0?mix(.4927,.5145,d):.604332)
      const z=mix(-289.376,-291.79,u)-t*(t<0?mix(.83615,.826,d):.796733)
      const rise=.066*ease((9.5-t)/2.75)
      // The outermost road sample touches the original triangular
      // ditch. Continue the road's crossfall over its final 11 cm.
      const h=s.height(x,z)
      const base=d===1&&t>=6.5?Math.max(h,s.height(x-.0896,z+.0628)-.003):h
      // The neighbouring approach has three bays. On its last seam
      // the intermediate points must lie exactly on the same chords.
      if(t===-2&&d>0&&d<1&&Math.round(d*6)%2===1){
        const a=s.height(x-3.4896/6,z+2.4343/6)+rise
        const b=d>.8?-.707:s.height(x+3.4896/6,z-2.4343/6)+rise
        return [x,(a+b)*.5,z]
      }
      const y=t===-2&&d===1?-.707:base+rise
      return [x,y,z]
    }
    // At the T the first exposed hslane asphalt edge is 44 mm east
    // of the last paver. Cover this seam only. The 66 mm roadbed
    // support continues underneath the original unmodified crossing.
    if(g.m)for(let j=0;j<14;j++){
      const a=j*.5,b=Math.min(6.81,(j+1)*.5)
      const end=(t:number)=>.0103*ease((t-.365)/.77)
      const edge=(t:number,d:number)=>up(crown(t,d),.001)
      g.face(edge(a,-.006),edge(a,end(a)),edge(b,end(b)),edge(b,-.006),0x606362,104)
    }
    else for(let j=-4;j<19;j++)for(let k=0;k<6;k++){
      const u=j/2,v=(j+1)/2,l=k?k/6:-.006,r=(k+1)/6
      g.floor(crown(u,l),crown(u,r),crown(v,r),crown(v,l),0x606362)
    }
  }
  function stripe(i:number,t:number){
    const path=row(i,t),D=path(.98),A=path(.02)
    const n=2*Math.round(Math.hypot(D[0]-A[0],D[2]-A[2])/.52)
    const at=(u:number,d:number,h:number)=>{
      const l=path(u),v=row(i,t+.1)(u)
      const span=d/Math.hypot(v[0]-l[0],v[2]-l[2])
      return up(i===9?row(i,t+.1*span)(u):lerp(l,v,span),h)
    }
    // The 244 mm stripe and 38 mm crest stay in place. The last
    // strip sits on the straight, with room for longer tile ramps.
    const rounded=i===9?
      [[0,.038],[.061,.0375],[.122,.036],[.208,.032],[.301,.025],[.395,.016],[.478,.006],[.548,.001]]:
      [[0,.038],[.061,.037],[.122,.034],[.202,.026],[.282,.014],[.358,.001]]
    for(let j=0;j<n;j++){
      const a=mix(.012,.988,j/n),b=mix(.012,.988,(j+1)/n)
      const c=j%2?0xe6dfcb:0x3d3c3b
      const f=(s:number,h:number)=>at(a,s,h),r=(s:number,h:number)=>at(b,s,h)
      for(const sign of [-1,1])for(let k=1;k<rounded.length;k++){
        const [l,u]=rounded[k-1],[q,v]=rounded[k]
        g.floor(f(sign*l,u),r(sign*l,u),r(sign*q,v),f(sign*q,v),k<=2?c:0xd9d7cf,k<=2?104:109)
      }
      if(!g.m)continue
      for(let k=1;k<=3;k++){
        const d=mix(a,b,k*.219)
        g.m.quad(at(d,-.069,.040),at(d+.002,-.069,.040),at(d+.008,.064,.040),at(d+.006,.064,.040),j%2?0xc4baa9:0x666662)
      }
    }
  }
}

// Right hand side, 10:38–11:24. The stonework holds a separate
// terrace. Its pink tile cap stops at each existing access flight.
const railRuns=[[-1326.8,-1316.8],[-1303.8,-1293.6],[-1267.8,-1260.6],
  [-1239.7,-1234],[-1225.3,-1215.3],[-1204,-1196],[-1188.65,-1183.2]]
// F1290–93. A short, low brick parapet beside Four ends just before
// the first flight. The stainless panel turns back towards the lawn.
const fourRail=[-1290.46,-1285.61]
const fourBed=(x:number)=>ease((x-fourRail[0]+2.04)/2.04)*ease((fourRail[1]+1.92-x)/1.92)
// f1342–58. Start soil at the ends of the paving, not under
// it. Keep the No. 6 and 7 stair mouths free behind the white roof.
function lowGarden(s:SurfaceData,g:Batch,x:number,b:number){
  const mid=(x+b)*.5
  const sheltered=mid>=canopy[0]&&mid<canopy[1],notice=mid>=-1161.7&&mid< -1155.45
  const from=sheltered?shedDepth:notice?1.43:.127
  if(sheltered&&flights.some(f=>f.over&&mid>f.min-.08&&mid<f.max+.08))return
  const sample=(u:number,t:number):P=>{
    const {y,r}=shelterEdge(u)
    const offset=mix(from,6.14,t),z=r+offset
    const h=notice?-.68:sheltered?y+.026:y+.077
    const rise=.34*ease((u+1154.78)/3.32)*ease((-1140-u)/3.1)
    const bed=h+(.192+rise)*ease(t*3.3)+.3*ease(t*1.8)
    const turf=s.height(u,z)
    return [u,mix(Math.max(turf+.035,bed),turf-.09,ease((t-.72)/.28)),z]
  }
  for(let i=0;i<9;i++){
    const a=sample(x,i/9),l=sample(x,(i+1)/9),d=sample(b,(i+1)/9),c=sample(b,i/9)
    const earth=i<3&&mid> -1155.45&&mid< -1136
    // F1342–46. Low groundcover on the strip below the rail fades
    // into the patch of exposed earth at the first white buttress.
    const verge=earth&&mid< -1146.13
    const soil=verge?(i?0x516031:0x5c7038):earth?(i===1?0x776451:0x66533f):0x76894a
    g.floor(a,l,d,c,soil,earth&&!verge?104:4)
    if(g.m&&i===0&&earth&&mid< -1143.51){
      const n=Math.ceil((b-x)*(verge?39:13))
      for(let k=0;k<n;k++){
        const f=(k+.5)/n,t=.19+.157*Math.sin(2.4*k+mid)
        // Follow the two actual deck triangles on the sloping bed.
        const p=f<t?lerp(lerp(a,l,t),lerp(a,d,t),f/t):
          lerp(lerp(a,c,f),lerp(a,d,f),t/f)
        g.m.plant(up(p,-.009),.088+.048*Math.cos(k*4.12+mid),3)
      }
    }
    if(i===0)g.face(a,c,up(c,-.76),up(a,-.76),0x6e634c,104)
    if(x===-1183.2||x===canopy[0]||x===canopy[1]||x===-1161.7||x===-1155.45)
      g.face(a,l,up(l,-1.78),up(a,-1.78),0x7c725a,104)
    if(b===-1104.15||b===canopy[0]||b===canopy[1]||b===-1161.7||b===-1155.45)
      g.face(c,d,up(d,-1.78),up(c,-1.78),0x776752,104)
  }
}
function bank(s:SurfaceData,g:Batch,x:number,b:number){
  if(x>=-1104.15&&b<=-1088.1)return
  if(x>=-1183.2&&b<=-1104.15)return lowGarden(s,g,x,b)
  const at=(u:number)=>{
    const f=section(u),y=level(f,1),z=f.r
    const depth=2.41+.47*ease((u+1315)/8)+.28*ease((u+1224)/12)
    const wall=z+depth,back=z+5.7
    const h=s.height(u,back)
    // f1341–47. The bar panel sits on a low exposed stone edge
    // here. Rise back to the stair landing before the white shelter.
    const low=lowerBank(u)
    const high=1.391+.3*ease((u+1269)/12)-.146*ease((u+1174)/30)-2.59*ease((-1309-u)/28)-1.194*low
    // F1314–30. Short courses on the exposed soil below the rails.
    // Rise back into the upper garden to either side of each flight.
    const end=(x:number,a:number,b:number)=>ease((x-a+1.61)/1.61)*ease((b+1.35-x)/1.35)
    const lowRail=Math.max(end(u,-1240.1,-1234.04),end(u,-1227.4,-1214.88),end(u,-1206.31,-1195.34))
    const crest=mix(mix(high,-.046,fourBed(u)),.232,lowRail)
    const soil=(d:number):P=>{
      const a=mix(z+.126,wall,d)
      const soil=Math.max(y+.046,s.height(u,a)+.066)
      return [u,mix(y+.078,Math.max(soil,y+.046+(.028+.158*d)*low),ease(d*3)),a]
    }
    const stone=(d:number,t=0):P=>[u,mix(soil(1)[1]-.085,crest,d),wall+t+.084*d]
    const bed=(d:number):P=>{
      const p:P=[u,mix(crest+.186,h+.036,d),mix(wall+.205,back,d)]
      // The 256 mm strip east of entry 4 crossed the last 12 cm of
      // the landing. Share both ends of the splayed stone edge and
      // turn the neighbouring row with it to keep the turf unfolded.
      const stair=flights[2]
      if(Math.abs(u+1247.4)<.001){
        if(d===2/3)return stair.at(stair.length,stair.half,stair.top)
        if(d===5/6)return treadPoint(g,stair.tread![1],stair.top)
      }
      if(Math.abs(u+1247.144)<.001&&d===5/6)p[2]=treadPoint(g,stair.tread![1],stair.top)[2]
      return p
    }
    return {soil,stone,bed,wall}
  }
  const mid=.5*(x+b)
  if(mid< -1331||mid> -1087)return
  const a=at(x),d=at(b)
  const cut=(t:number)=>flights.some(f=>{
    if(f.side<0||Math.abs(mid-f.x)>10)return false
    const dx=mid-f.x,dz=mix(a.soil(t)[2],d.soil(t)[2],.5)-f.z
    return Math.abs(dx*f.v-dz*f.u)<f.outer+.33
  })
  const treeSide=mid<canopy[0]||mid>canopy[1]
  if(!treeSide){
    const u=point(x,1,.134),v=point(b,1,.134)
    u[2]+=1.29;v[2]+=1.29
    g.floor(u,a.soil(1),d.soil(1),v,0x959068,4)
  }else if(!cut(.4)&&!cut(.85)&&!open(mid,1)){
    // F1291–95. Compacted soil, exposed along the short stretch
    // between the stainless returns and below the garden wall.
    const soil=mid> -1291.84&&mid< -1273.8||mid> -1241.6&&mid< -1194||mid> -1148.76&&mid< -1136.26
    for(let j=0;j<3;j++){
      const k=j/3,l=(j+1)/3
      g.floor(a.soil(k),a.soil(l),d.soil(l),d.soil(k),soil?[0x93836d,0x87745d,0x84745b][j]:0x939061,soil?104:4)
    }
  }
  if(cut(1))return
  const l=a.stone(0),r=d.stone(0),p=a.stone(1),q=d.stone(1)
  g.barrier(up(l,-1.15),up(r,-1.15),q,p,0x777369)
  g.face(p,q,up(q,.229),up(p,.229),0xcca48b,106)
  g.face(up(p,.229),up(q,.229),up(d.stone(1,.205),.229),up(a.stone(1,.205),.229),0xe2c4a9,106)
  if(!cut(1.24)){
    const bed=(p:P)=>[p[0],Math.max(p[1],s.height(p[0],p[2])+.153+.024*lowerBank(p[0])),p[2]] as P
    // The upper lawn turns over at the far side of the third strip.
    // Give that crest its own sample instead of cutting a long chord
    // through the retained ground near the No. 3 door.
    const strips=[0,1/3,2/3,5/6,1]
    for(let j=1;j<strips.length;j++){
      const u=strips[j-1],v=strips[j]
      g.floor(bed(a.bed(u)),bed(a.bed(v)),bed(d.bed(v)),bed(d.bed(u)),0x899551,4)
    }
  }
  // Surveyed short stainless runs, with closely spaced uprights.
  if(mid>fourRail[0]&&mid<fourRail[1]){
    const run=(l:P,r:P,side=false)=>{
      const span=Math.hypot(l[0]-r[0],l[2]-r[2])
      const mark=(u:number,h:number):P=>up(lerp(l,r,u),h)
      if(!g.m){
        g.barrier(l,r,up(r,1.522),up(l,1.522),0xb6b5aa)
        return
      }
      const m=g.m
      m.beam(up(l,.146),up(r,.146),.222,.292,0xbc9376)
      for(const h of [.09,.189,.286])m.beam(up(l,h),up(r,h),.229,.01,0x765743)
      const tiles=Math.max(1,Math.round(span/.107))
      const seam=(u:number,h:number):P=>{
        const p=mark(u,h)
        return [p[0]+.116*(r[2]-l[2])/span,p[1],p[2]-.116*(r[0]-l[0])/span]
      }
      for(let j=0;j<tiles;j++){
        const t=j/tiles,v=t+.009/span
        m.quad(seam(t,.004),seam(v,.004),seam(v,.29),seam(t,.29),0x87664f)
      }
      for(const h of [.317,1.302,1.51])m.pipe(up(l,h),up(r,h),h===1.51?.032:.017,0xdadbd3,7)
      const bars=Math.max(1,Math.round(span/.14))
      for(let j=0;j<bars;j++){
        const t=j/bars
        m.pipe(mark(t,.286),mark(t,j?1.303:1.512),j?.014:.026,0xbabdb5,6)
      }
      if(side||b===fourRail[1])m.pipe(up(r,.286),up(r,1.516),.029,0xc6c9c5,7)
    }
    const l=a.stone(1,.084),r=d.stone(1,.084)
    run(l,r)
    if(x===fourRail[0])run(l,[l[0]+.76,l[1],l[2]+.94],true)
    if(g.m){
      const pipe=(point:typeof a)=>up(point.stone(1,-.063),-.061)
      g.m.pipe(pipe(a),pipe(d),.019,0xeee9dc,5)
      if(x===-1289.21)g.m.pipe(pipe(a),up(a.stone(0,-.244),-.08),.021,0xe0d6c7,6)
    }
  }else if(railRuns.some(([lo,hi])=>mid>lo&&mid<hi)){
    const post=(t:number,h:number)=>up(lerp(a.stone(1,.084),d.stone(1,.084),t),h)
    if(!g.m)g.barrier(post(0,.205),post(1,.205),post(1,1.18),post(0,1.18),0xc3c6c3)
    if(g.m){
      for(const h of [.289,1.03,1.168])g.m.beam(post(0,h),post(1,h),.037,.043,0xd4d8d5)
      if(mid> -1170||mid> -1241.6&&mid< -1194){
        g.m.beam(post(0,.114),post(1,.114),.211,.016,0x856654)
        const n=Math.max(1,Math.round((b-x)/.117))
        for(let i=0;i<n;i++){
          const p=up(lerp(a.stone(1,-.004),d.stone(1,-.004),i/n),.011)
          g.m.box(up(p,.1055),.011,.211,.013,0x886951)
        }
      }
      const count=Math.max(1,Math.round((b-x)/.122))
      for(let i=0;i<count;i++){
        const t=i/count,h=i?1.03:1.168,w=(i?.018:.034)/(b-x)
        g.m.quad(post(t,.22),post(t+w,.22),post(t+w,h),post(t,h),0xc3c3bc)
      }
    }
  }
  if(!g.m)return
  const m=g.m
  // Chamfered stones sit forward of a continuous dark mortar plane.
  const count=Math.max(1,Math.round((p[1]-l[1])/.36))
  for(let i=0;i<count;i++){
    const h=(i+.047)/count,k=(i+.942)/count
    const at=(u:number,v:number)=>lerp(a.stone(v,-.012),d.stone(v,-.012),u)
    const col=[0x8a8578,0x999184,0x706d65,0x9e978d,0x77786e,0x79736c][Math.floor(6*m.rand())]
    const t=m.rand()*.28+.07
    const A=at(.028,mix(h,k,.27)),B=at(t,h),C=at(.96,mix(h,k,.079))
    const D=at(.972,mix(h,k,.691)),E=at(1-t,k),F=at(.033,mix(h,k,.913))
    m.quad(A,B,C,D,col,104)
    m.quad(D,E,F,A,col,104)
  }
}

// Surveyed cast cover and drainage grilles. Stand these on the same
// sampling curve as the tiles. No extra collision layer or loose decal.
function fittings(m:Lot,a:number,b:number){
  const p=(x:number,d:number,h=.011):P=>southRim(x,d,h)
  for(const x of [-1305.6,-1272.2,-1237.8,-1191.8,-1164.25,-1135.21]){
    if(x<a||x>=b)continue
    const q=(t:number,d:number,h=.011)=>p(x+t,d,h)
    m.quad(q(-.285,.03),q(.285,.03),q(.285,.452),q(-.285,.452),0x484742,104)
    for(let j=0;j<10;j++){
      const l=-.275+j*.056
      m.quad(q(l,.057,.017),q(l+.032,.057,.017),q(l+.032,.423,.017),q(l,.423,.017),0x202223,104)
    }
  }
  if(a> -1331)return
  const x=-1330.71,f=section(x),z=f.l+1.46
  const at=(r:number,t:number,h:number):P=>{
    const u=x+Math.sin(t)*r,v=z+Math.cos(t)*r,q=section(u)
    return p(u,v-q.l,h)
  }
  for(let i=0;i<36;i++){
    const a=i*Math.PI/18,b=(i+1)*Math.PI/18
    m.tri(at(0,0,.014),at(.351,a,.014),at(.351,b,.014),0x67635e,104)
    for(const r of [.178,.286,.337]){
      m.quad(at(r-.015,a,.017),at(r-.015,b,.017),at(r,b,.018),at(r,a,.018),0x4c4b48,104)
    }
    m.quad(at(.216,a,.019),at(.217,a+.04,.019),at(.254,a+.066,.019),at(.254,a+.022,.019),0x838075,104)
  }
  const post=point(-1320.2,1,.085)
  post[2]+=.784
  m.pipe(post,up(post,4.31),.039,0xdfdfd8,8)
  m.pipe(post,up(post,1.342),.059,0xe6e4dc,8)
  const tip=up(post,4.185)
  tip[2]-=.692
  m.pipe(up(post,4.221),tip,.024,0xcaccca)
  m.box(up(tip,-.018),.11,.082,.182,0xdedfd7)
  m.box(up(tip,-.087),.071,.063,.071,0x565957)
}

// 10:42–11:21. Each observed cluster is separated from the next one by
// a doorway or an access flight. The two wheels follow the crossfall,
// including the change of slope inside the shelter's parking recess.
const rows=[
  [-1315.8,1,1,1],[-1307.9,1,1,1],
  [-1307.35,-1,1,1],[-1302.82,-1,6,1.1],[-1293.2,-1,8,.88],
  [-1299.1,1,1,1],[-1294.2,1,3,1.03],
  // F1291–98. Stop the first rank short of the diagonal stair walk.
  [-1290.61,1,5,.706],[-1280.04,1,4,.774],
  [-1285.46,-1,6,.778],[-1279.47,-1,3,.822],
  [-1276.8,-1,7,.99],[-1265.33,-1,5,.96],
  // F1318–30. The mint bike stands alone. Both ranks break at the
  // walk to the entrance and at the steps to the uphill terrace.
  [-1216.55,-1,7,.735],[-1203.58,-1,12,.737],
  [-1221.36,1,9,.782],[-1203.67,1,12,.753],[-1193.84,-1,3,.87],
  [-1184.3,1,5,.92],[-1177.23,1,6,.93],
  [-1164.28,1,1,1.07],[-1145.21,1,5,1.07],[-1139.49,1,3,1.03],
  [-1103.34,-1,3,.911],
  [-1099.54,-1,6,.865],[-1093.94,-1,7,.82]
]
type CyclePose=(w:number,d:number,h:number)=>P
// F1363–67. The final row has spoked wheels and exposed steel frames.
function pedalCycle(m:Lot,p:CyclePose,variant:number,paint:number){
  const rubber=0x222326,steel=0x939697,black=0x303235
  for(const d of [-.502,.502]){
    const arc=(i:number,r:number,w:number)=>p(w,d+r*Math.sin(i*Math.PI/10),.321-r*Math.cos(i*Math.PI/10))
    for(let i=0;i<20;i++){
      m.quad(arc(i,.322,-.026),arc(i,.322,.026),arc(i+1,.322,.026),arc(i+1,.322,-.026),rubber)
      for(const side of [-1,1]){
        const w=.026*side
        m.quad(arc(i,.322,w),arc(i+1,.322,w),arc(i+1,.281,w*.69),arc(i,.281,w*.69),rubber)
      }
      m.quad(arc(i,.281,-.018),arc(i+1,.281,-.018),arc(i+1,.281,.018),arc(i,.281,.018),steel)
      m.tri(p(0,d,.321),arc(i+.046,.281,0),arc(i,.281,0),0x979899)
    }
    m.pipe(p(-.072,d,.321),p(.072,d,.321),.037,black,8,true)
    for(const side of [-1,1]){
      const axle=p(.055*side,d,.321)
      m.pipe(axle,p(.022*side,d<0?-.151:.326,d<0?.756:.847),.018,paint,5)
      if(d<0)m.pipe(axle,p(.031*side,-.069,.318),.014,paint,5)
    }
  }
  m.pipe(p(0,-.069,.318),p(0,-.181,.898),.027,paint,6)
  m.pipe(p(0,-.069,.318),p(0,.336,.756),.036,paint,6)
  m.pipe(p(0,-.16,.693),p(0,.336,.78),.022,paint,5)
  m.pipe(p(0,.369,.691),p(0,.301,.987),.021,black,6)
  m.pipe(p(-.307,.306,.99),p(.307,.306,.99),.015,black,6)
  m.beam(p(0,-.276,.891),p(0,-.073,.869),.156,.063,0x222227)
  m.pipe(p(-.089,-.069,.318),p(.089,-.069,.318),.068,black,8,true)
  for(const side of [-1,1]){
    m.pipe(p(.079*side,-.069,.318),p(.081*side,-.069,.318+.143*side),.011,steel,4)
    m.beam(p(.071*side,-.086,.318+.143*side),p(.176*side,-.086,.318+.143*side),.061,.027,black)
    if(variant%3){
      for(const d of [-.678,-.347])m.pipe(p(.068*side,-.502,.321),p(.073*side,d,.711),.009,black,4)
      m.pipe(p(.073*side,-.678,.711),p(.073*side,-.347,.711),.009,black,4)
      m.pipe(p(.073*side,-.678,.711),p(-.073*side,-.678,.711),.008,black,4)
    }
  }
  m.pipe(p(.073,-.137,.294),p(.184,-.276,.014),.011,black,4)
}
function stepThrough(m:Lot,p:CyclePose,paint:number,variant:number){
  const seat=variant%2?0x3a302d:0x28292b
  m.beam(p(0,-.59,.311),p(0,-.156,.479),.174,.192,paint)
  m.beam(p(0,-.506,.178),p(0,.379,.19),.218,.062,paint)
  m.pipe(p(0,-.18,.181),p(0,-.161,.71),.044,paint,6)
  m.pipe(p(0,.203,.179),p(0,.39,.791),.049,paint,7)
  m.pipe(p(0,.409,.758),p(0,.329,1.058),.024,0x43464a,6)
  for(const side of [-1,1]){
    m.pipe(p(side*.073,.502,.203),p(side*.04,.397,.77),.027,paint,6)
    m.pipe(p(side*.083,-.502,.203),p(side*.109,-.419,.541),.019,0x8a8b85,5)
    m.pipe(p(side*.094,-.531,.477),p(side*.09,-.2,.496),.021,paint,5)
    m.pipe(p(side*.102,-.63,.531),p(side*.097,-.28,.534),.019,paint,5)
    m.pipe(p(side*.098,.34,1.053),p(side*.292,.281,1.076),.019,0x26272a,5)
  }
  for(const [d,h,w] of [[-.485,.581,.235],[-.139,.729,.251]]){
    m.beam(p(0,d-.129,h-.022),p(0,d+.124,h-.022),w,.059,paint)
    m.beam(p(0,d-.136,h+.034),p(0,d+.127,h+.034),w+.017,.061,seat)
  }
  m.pipe(p(0,.371,.948),p(0,.445,.951),.066,paint,9,true)
  m.pipe(p(0,.446,.951),p(0,.458,.951),.052,0xece7d5,9,true)
  m.beam(p(0,.478,.756),p(0,.64,.762),.281,.167,variant%2?paint:0x363639)
  m.beam(p(0,.478,.846),p(0,.64,.852),.292,.019,0x242426)
  m.pipe(p(.093,-.264,.17),p(.175,-.341,.011),.012,0x323336,5)
}
function scooter(g:Batch,x:number,sign:number,variant:number,covered=false,inside=false,
  bay?:{z:number;yaw:number;paint?:number;h?:(x:number,z:number)=>number;cycle?:boolean;light?:boolean}){
  const right=sign>0,at=(x:number)=>right?section(x).r:section(x).l+firstInset(x)
  const kerb=at(x),bend=!right&&firstInset(x)>0
  const swing=(variant%7-3)*.071,tangent=at(x+.5)-at(x-.5)
  // F1283–85. The lone machine follows the kerb. The next rank faces it.
  const along=bend&&x< -1305
  const yaw=bay?.yaw??(covered?.024+swing*.42:-Math.atan(tangent)+(along?-Math.PI/2:swing))
  const u=Math.sin(yaw)*sign,v=Math.cos(yaw)*sign
  const endBay=!right&&x> -1105
  const offset=covered?-.98:(right?.88:endBay?.78:1.08)+(variant%4)*(endBay?.018:.045)
  const gap=along?.49:bend?.94*Math.hypot(1,tangent):offset
  const z=bay?.z??(inside?galleryZ(x)+1.35+variant%3*.17:kerb-sign*gap)
  const ground=(d:number)=>{
    const l=section(x+u*d),a=z+v*d
    if(bay?.h)return bay.h(x+u*d,a)
    if(inside)return forecourt(x+u*d,sat((l.l-a)/(l.l-galleryZ(x+u*d))))[1]
    return level(l,sat((a-l.l)/(l.r-l.l)))+Math.max(0,a-l.r)*.026/shedDepth
  }
  const rear=ground(-.502),front=ground(.502)
  const p=(w:number,d:number,h:number):P=>[x+u*d+v*w,mix(rear,front,d/1.004+.5)+h,z+v*d-u*w]
  const {m}=g
  if(!m){
    const end=bay?.cycle ? .811 : .559
    const a=p(-.184,-end,.087),b=p(.184,-end,.087),c=p(.184,end,.087),d=p(-.184,end,.087)
    for(const [l,r] of [[a,b],[b,c],[c,d],[d,a]])g.barrier(l,r,up(r,.709),up(l,.709),0x222628)
    return
  }
  const tyre=0x1c1d20,vinyl=variant%5?0x272629:0x4e3e34,steel=0xa3a9ac
  const tints=[0x30353c,0x37424d,0xe7e7df,0x385365,0xeeeae8,0x768582,0x242529,0xceccba,0x1f252c,0xc58c78,0x72a8ab,0x888a8b]
  // F1336–40. The lone machine beside the New Year board is blue.
  // F1344–48. An orange step-through faces the kerb at the near end
  // of the dark rank. Keep all wheel and parking contact points.
  const third=right&&!covered&&x>=-1145.21&&x< -1136.9
  const color=x===-1164.28?0x438eb3:x===-1145.21?0xad4925:
    third?[0x222627,0x28292d,0xeae8db,0x313537,0x534b46][variant%5]:undefined
  const paint=bay?.paint??color??tints[variant%tints.length]
  if(bay?.cycle)return pedalCycle(m,p,variant,paint)
  const bar=(a:number,h:number,b:number,k:number,w:number,t:number,c:number)=>m.beam(p(0,a,h),p(0,b,k),w,t,c)
  for(const d of [-.502,.502]){
    m.pipe(p(-.054,d,.203),p(.054,d,.203),.204,tyre,12,true)
    m.pipe(p(-.059,d,.203),p(.059,d,.203),.132,variant%3?0x45474a:steel,8,true)
    for(const side of [-1,1]){
      const ring=(t:number,r:number)=>p(.061*side,d+Math.sin(t)*r,.203+Math.cos(t)*r)
      for(let i=0;i<5;i++){
        const t=i*Math.PI*.4
        m.quad(ring(t-.43,.034),ring(t+.43,.034),ring(t+.22,.129),ring(t+.045,.129),variant%3?steel:0x5d615b)
      }
      if(d>0)m.beam(p(side*.069,d,.196),p(side*.069,d-.058,.51),.022,.031,steel)
    }
    bar(d-.162,.381,d,.446,.153,.034,paint)
    bar(d,.446,d+.154,.385,.153,.034,paint)
  }
  if(bay?.light||x===-1145.21)return stepThrough(m,p,paint,variant)
  bar(-.57,.219,.322,.197,.286,.098,paint)
  bar(-.284,.267,.313,.247,.271,.034,tyre)
  bar(-.38,.21,-.404,.627,.136,.104,steel)
  bar(-.518,.244,-.098,.42,.258,.169,paint)
  bar(-.626,.571,-.072,.551,.302,.136,paint)
  // A rounded rear pad that narrows at the rider's knees.
  const seat=(w:number,d:number,h:number)=>p(w,d,h-.022*(d+.29))
  const edge=[[-.115,-.666],[.115,-.666],[.168,-.587],[.149,-.314],
    [.105,-.109],[.068,-.073],[-.068,-.073],[-.105,-.109],[-.149,-.314],[-.168,-.587]]
  const pad=seat(0,-.376,.752)
  for(let j=0;j<edge.length;j++){
    const [a,b]=edge[j],[c,e]=edge[(j+1)%edge.length]
    const l=seat(a,b,.723),r=seat(c,e,.723)
    m.quad(seat(a,b,.617),seat(c,e,.617),r,l,vinyl)
    m.tri(l,r,pad,vinyl)
  }
  m.pipe(p(.113,-.22,.232),p(.205,-.355,.018),.014,0x616058,4)
  m.beam(p(.169,-.365,.016),p(.238,-.365,.016),.039,.019,0x383839)
  bar(-.659,.595,-.636,.578,.233,.039,0xb44940)
  bar(-.693,.513,-.686,.484,.168,.081,0xd7c696)
  bar(.267,.244,.483,.68,.259,.19,paint)
  bar(.502,.202,.361,.971,.096,.065,0x3d4448)
  bar(.379,.835,.491,.891,.225,.139,paint)
  bar(.484,.897,.512,.914,.163,.074,0xe4e3cf)
  m.beam(p(-.304,.342,.97),p(.304,.342,.97),.045,.037,vinyl)
  const w=variant%2?.161:-.161
  m.pipe(p(w,.341,.982),p(w*1.48,.366,1.154),.011,steel,4)
  m.pipe(p(w*1.48,.365,1.168),p(w*1.48,.399,1.168),.06,vinyl,6,true)
  if(variant%4===1){
    bar(-.745,.768,-.532,.77,.329,.171,vinyl)
    bar(-.758,.869,-.524,.875,.343,.053,paint)
  }else if(variant%3===0){
    m.beam(p(-.126,.568,.67),p(.126,.568,.67),.188,.165,0x454346)
    m.beam(p(-.143,.568,.758),p(.143,.568,.758),.203,.015,steel)
  }
}
// F1363–68. The rear wheels turn out toward the speed strip. Leave
// the middle of the brick fan clear between this row and the lockers.
function exitCycles(g:Batch,write?:Write){
  for(const [i,x,z,yaw,paint] of [
    [0,-1088.39,-284.108,-.178,0x242729],[1,-1087.704,-284.013,-.262,0xe7e7de],
    [2,-1087.058,-283.865,-.253,0x29312d],[3,-1086.415,-283.662,-.307,0x191f23],
    [4,-1085.746,-283.521,-.219,0x3b3e40]])
    scooter(g,x,-1,i,false,false,{z,yaw,paint,cycle:true})
  // Across the bay the first pair face along the kerb, on the bend
  // rather than on the raised locker pad.
  const height=(x:number,z:number)=>{
    const rim=verge(x).front-.138
    return exitHeight()+.062*(rim-z)/7.31
  }
  for(const [variant,x,z,yaw,paint] of [
    [1,-1082.018,-277.948,1.363,0xecece4],[5,-1082.883,-278.536,1.325,0xd5e5d7],
    [7,-1084.658,-278.771,-.584,0xe9e8e1],[6,-1085.61,-279.174,-.513,0x212321],
    [9,-1086.438,-279.312,-.32,0xe2e1d8],[4,-1087.23,-279.648,-.446,0x2e3434]]){
    scooter(g,x,1,variant,false,false,{z,yaw,paint,h:x> -1085?height:undefined,
      cycle:variant===6||variant===4,light:variant===7})
  }
  // Same wording as at the street mouth, seen above the bikes well
  // before the corner sign comes into view.
  const x=-1085.14,z=-284.42,f=section(x),y=level(f,(z-f.l)/(f.r-f.l))
  const p=(u:number,h:number,d=0):P=>[x-.11*u-d*.994,y+h,z+.994*u-.11*d]
  postSign(g,p,write)
}
function postSign(g:Batch,p:(u:number,h:number,d?:number)=>P,write?:Write){
  const {m}=g
  if(!m){
    for(let i=0;i<6;i++){
      const at=(j:number)=>p(.033*Math.cos(j*Math.PI/3),-.008,.033*Math.sin(j*Math.PI/3))
      const a=at(i),b=at(i+1)
      g.barrier(a,b,up(b,1.375),up(a,1.375),0x858779)
    }
    return
  }
  m.pipe(p(0,-.031),p(0,1.334),.024,0xb1afa1,7)
  m.beam(p(-.242,1.011),p(.242,1.011),.032,.756,0xb0b1ab)
  m.quad(p(-.23,.65,.021),p(.23,.65,.021),p(.23,1.372,.021),p(-.23,1.372,.021),0x203e76)
  write?.(m,'坡陡路滑',(u,v)=>p(.099+.124*u,1.331-.164*v,.025),0xf8f2df,true)
  write?.(m,'请下车推行',(u,v)=>p(-.098+.119*u,1.337-.132*v,.025),0xf8f2df,true)
}
// F1293–95. The two dark bins and the longer rank are on opposite
// sides of the walk. Take the wheel height from the tiled crossfall.
function wheelBins(g:Batch,xs:number[]){
  for(const x of xs){
    const f=section(x),z=f.r-.53
    const ground=level(f,(z-f.l)/(f.r-f.l))
    const p=(u:number,h:number,d=0):P=>[x+.817*u+.577*d,ground+h,z-.577*u+.817*d]
    const m=g.m
    const toe=[p(-.219,.045,-.23),p(.219,.045,-.23),p(.219,.045,.23),p(-.219,.045,.23)]
    const rim=[p(-.265,.9,-.292),p(.265,.9,-.292),p(.265,.9,.292),p(-.265,.9,.292)]
    for(let j=0;j<4;j++){
      const k=(j+1)%4
      g.barrier(toe[j],toe[k],rim[k],rim[j],j===0?0x38383b:0x29292b)
    }
    if(!m)continue
    m.beam(p(-.274,.928),p(.274,.928),.607,.058,0x212327)
    m.beam(p(-.186,.905,-.304),p(.186,.905,-.304),.037,.046,0x47484a)
    for(const side of [-1,1]){
      m.pipe(p(side*.191,.093,.191),p(side*.242,.093,.191),.093,0x222326,8,true)
      m.pipe(p(side*.184,.87,.274),p(side*.184,.995,.312),.019,0x252629,5)
    }
    m.pipe(p(-.184,.995,.312),p(.184,.995,.312),.019,0x252629,5)
    m.beam(p(-.079,.532,-.278),p(.079,.532,-.278),.019,.017,0xb6b6ad)
  }
}
// F1314–22. Radial limewashed roots stand clear of the pavers.
// Use the existing four trees and the exposed height of the soil.
function twoRoots(s:SurfaceData,m:Lot){
  for(const id of [8401,11910,8403,8447]){
    const i=id*6,x=s.trees[i],z=s.trees[i+2]
    if(!(x> -1243&&x< -1214&&z> -282&&z< -264))continue
    const soil=(x:number,z:number)=>s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-inner-walk3'))?.y??s.height(x,z)
    const y=soil(x,z)
    for(let j=0;j<7;j++){
      const a=j*2.399+.79*id,c=Math.cos(a),b=Math.sin(a)
      const len=.682+.131*Math.sin(id+3.63*j)
      const p=(u:number,h:number,d=0):P=>[x+c*u-b*d,y+h,z+b*u+c*d]
      const end=p(len,0)
      end[1]=soil(end[0],end[2])-.054
      const top=p(.135,.883+.13*Math.cos(j)),knee=p(.396,.26)
      for(const side of [-1,1]){
        const foot=p(.36,-.167,side*.163),rim=p(.14,.036,side*.117)
        m.quad(top,knee,foot,rim,j%2?0xc9c6bc:0xdcd8cb)
        m.tri(foot,knee,end,0xc1bdb1)
      }
    }
  }
}

// F1317–22. Turquoise cylinder on a square tiled plinth above the
// grass edge. The narrow side faces the rank of parked scooters.
function twoCylinder(g:Batch){
  const x=-1214.47,z=section(x).l-1.31
  const p=(a:number,b:number,h:number):P=>[x+.975*a+.222*b,h,z-.222*a+.975*b]
  const corners=[p(-.58,-.59,-.982),p(.58,-.59,-.982),p(.58,.59,-.982),p(-.58,.59,-.982)]
  for(let i=0;i<4;i++){
    const a=corners[i],b=corners[(i+1)%4]
    g.barrier(up(a,-1.35),up(b,-1.35),b,a,0xbdb7a4,106)
    for(let j=1;j<=4;j++)g.m?.beam(up(a,-.09*j),up(b,-.09*j),.012,.012,0x77756a)
    const l=p(.404*Math.cos(i*Math.PI/2),.404*Math.sin(i*Math.PI/2),-.981)
    const r=p(.404*Math.cos((i+1)*Math.PI/2),.404*Math.sin((i+1)*Math.PI/2),-.981)
    if(!g.m)g.barrier(l,r,up(r,1.54),up(l,1.54),0x417e80)
  }
  // Occupied by the tank. Keep the plinth out of the walkable deck.
  g.face(corners[0],corners[3],corners[2],corners[1],0xd8d5c4,110)
  const m=g.m
  if(!m)return
  m.pipe(p(0,0,-.982),p(0,0,.56),.404,0x478985,18,true)
  for(const y of [-.955,.529])m.pipe(p(0,0,y),p(0,0,y+.047),.426,0x789b91,18,true)
  m.pipe(p(0,.407,-.909),p(0,.407,.517),.013,0x376366,5)
  m.beam(p(.058,.405,-.236),p(.058,.405,-.078),.044,.033,0x366463)
}
// F1322–25. The small dark fabric roof moves with its parked bike.
function bikeShade(g:Batch,x:number,z:number,yaw:number){
  const m=g.m
  if(!m)return
  const f=section(x),h=level(f,(z-f.l)/(f.r-f.l)),c=Math.cos(yaw),s=Math.sin(yaw)
  const p=(w:number,d:number,y:number):P=>[x+w*c+d*s,h+y,z-w*s+d*c]
  for(const sign of [-1,1]){
    m.pipe(p(sign*.157,.258,.68),p(sign*.339,.534,1.873),.019,0x7b7774,6)
    m.pipe(p(sign*.339,.534,1.873),p(sign*.339,-.84,1.873),.017,0x24232b,6)
    const a=p(sign*.437,-.961,1.86),b=p(sign*.437,.741,1.86)
    m.quad(a,b,p(0,.741,1.954),p(0,-.961,1.954),0x302e33)
    m.quad(a,b,up(b,-.079),up(a,-.079),0x28242b)
    m.quad(a,p(0,-.961,1.954),p(0,-.961,1.876),up(a,-.079),0x302c36)
  }
}
function parked(g:Batch,a:number,b:number){
  if(a===-1290){
    wheelBins(g,[-1287.27,-1286.73,-1283.16,-1282.61,-1282.06,-1281.51,-1280.96])
    // F1306–10. The yellow step-through stands sideways, with the
    // rear wheel just beyond the end cap on the descending path.
    scooter(g,-1254.426,-1,12,false,false,{z:-273.68,yaw:-1.22,paint:0xd9c88c,light:true})
  }
  if(a===-1243){
    twoCylinder(g)
    wheelBins(g,[-1207.47,-1206.83,-1206.19,-1205.55,-1204.91])
    scooter(g,-1218.76,-1,6,false,false,{z:section(-1218.76).l+1.59,yaw:.31,paint:0xa3c7ac,light:true})
  }
  for(const [x,side,n,w] of rows){
    for(let i=0;i<n;i++){
      const u=x+i*w+.091*Math.sin(i*4.37)
      if(u<a||u>=b)continue
      const variant=Math.trunc(-100*x)+7*i
      if(x===-1290.61||x===-1280.04||x===-1285.46||x===-1279.47){
        const f=section(u),edge=side>0?f.r:f.l
        const yaw=(side>0?.65:.49)+.103*Math.sin(i*2.53)
        const tints=side>0?[0x252830,0x344449,0x56776c,0xefeee5,0x343238,0x49474b]:
          [0xc2c6af,0xe1ded5,0x918681,0xb99285,0x554d48,0xe2d4c8]
        scooter(g,u,side,variant,false,false,{z:edge-side*(1.213+.092*Math.cos(i*2.31)),
          yaw,paint:tints[i],cycle:x===-1290.61&&i===4})
      }else if(x>=-1221.36&&x<=-1203.58){
        const lane=section(u),edge=side>0?lane.r:lane.l
        const paint=[0x2c2e30,0x1f2528,0x676e73,0xe0dfd8,0x292a2f,0x456375,0x231f20,0x853c32]
        const roof=x===-1221.36&&i===8,cycle=x===-1221.36&&(i===5||i===6)||x===-1216.55&&i===1
        const yaw=(side>0?.41:.24)+.143*Math.sin(i*2.27)
        const z=edge-side*((side>0?1.38:1.24)+.102*Math.cos(i*1.68))
        scooter(g,u,side,variant,false,false,{z,yaw,paint:paint[variant%paint.length],cycle,light:i%5===3&&!roof})
        if(roof)bikeShade(g,u,z,yaw)
      }else if(x===-1093.94||x===-1099.54){
        const lane=section(u),cycle=x===-1093.94&&i===1
        const z=Math.min(lane.l+.984+.86*ease((u+1100)/9)+.119*Math.sin(2.14*i),
          .5*(lane.l+lane.r)-(cycle?1.76:1.51))
        const light=x===-1093.94&&i>=3||x===-1099.54&&(i===1||i===4)
        scooter(g,u,side,variant,false,false,{z,yaw:-.283+.245*Math.cos(i*2.31),
          light,paint:light?(i%2?0xefece3:0xdfe4dd):undefined,cycle})
      }else scooter(g,u,side,variant)
    }
  }
  if(a< -1170&&b> -1170){
    const h=()=>flights[8].low
    for(const [x,z,yaw,paint] of [[-1171.35,-305.38,-.159,0xe9c44b],[-1170.36,-305.54,.069,0xe1ba40],
      [-1169.36,-305.16,-.235,0x69c2ce]])scooter(g,x,-1,14,false,false,{z,yaw,paint,h})
  }
  if(a<canopy[0]&&b>canopy[1]){
    // Clear the two walks behind the bay and the fire cabinets.
    for(const [x,n,step] of [[-1134.67,4,.818],[-1128.96,2,.817],[-1126.65,4,.81],
      [-1122.84,4,.819],[-1118.77,4,.866],[-1114.39,3,.864]]){
      for(let i=0;i<n;i++)scooter(g,x+i*step,1,Math.floor(-x)+5*i,true)
    }
    // The red roof runs at 19.29 degrees to the white roof. Leave
    // both partition noses and the line of rear posts unobstructed.
    const h=(x:number,z:number)=>{
      const {y}=shelterEdge(x)
      return y+.014*(z+284.421-.35005*(x+1104.154))/1.261
    }
    for(const [start,n] of [[.76,6],[6.46,6],[12.13,6]]){
      for(let j=0;j<n;j++){
        const t=start+.834*j,d=.89+.028*Math.sin(j*4)
        const x=-1104.154+.94385*t-.3304*d,z=-284.421+.3304*t+.94385*d
        scooter(g,x,1,Math.round(t*9),true,false,{z,yaw:-.337+.044*Math.sin(j*2.1),h})
      }
    }
  }
}

// The paving and the lawn terminate at the same stone face used by
// eastSeven and its collision mesh. Avoid a second wall through the bay.
const chargeEnd=-1081.18
function verge(x:number){
  const interp=(a:number[],b:number[],i:number)=>
    mix(a[i+1],b[i+1],(x-a[i])/(b[i]-a[i]))
  let k=sevenLine.length-1
  while(x>sevenLine[k-1][0])k--
  const back=interp(sevenLine[k],sevenLine[k-1],0)
  let i=1
  while(i<5&&x>bend[i][2])i++
  // The last wedge shares the planted edge of sevenCorner.
  if(x>=-1074.848)return {front:mix(-280.172,-280.522,(x+1074.848)/3.624),back}
  const rim=x< -1085?section(x).r:x<=bend[5][2]?interp(bend[i-1],bend[i],2)
    :mix(bend[5][3],-280.31,(x-bend[5][2])/1.092)
  return {front:rim+.138,back}
}
function vergeHeight(s:SurfaceData,x:number,z:number){
  const lip=mix(-.242,-.413,sat((x+1074.848)/3.624))
  const rise=ease((x+1075.54)/.692)*ease((-277.64-z)/2.18)
  return Math.max(mix(exitHeight()+.086,lip,rise),s.height(x,z)+.057)
}
function lockerApron(s:SurfaceData,g:Batch,grass:boolean){
  const stations=grass?[chargeEnd,-1079.25,-1077.427,-1077.26,-1075.94,-1075.28,-1074.848,-1071.36]
    :[-1087.125,-1085,-1084.04,-1081.91,-1081.71,chargeEnd]
  const at=(x:number,d:number):P=>{
    const {front,back}=verge(x),z=mix(front,back,d)
    return [x,vergeHeight(s,x,z),z]
  }
  const depth=grass?7:2
  for(let i=1;i<stations.length;i++){
    const l=stations[i-1],r=stations[i],n=Math.ceil((r-l)/.35)
    for(let j=0;j<n;j++){
      const a=mix(l,r,j/n),b=mix(l,r,(j+1)/n)
      for(let k=0;k<depth;k++){
        const d=k/depth,e=(k+1)/depth
        const p=at(a,d),q=at(b,d),u=at(b,e),v=at(a,e)
        g.floor(p,q,u,v,grass?0x7e924f:0xc2bdb1,grass?4:110)
        if(k===0)g.face(p,q,up(q,-.51),up(p,-.51),0x92917d)
        if(b===-1071.36)g.face(q,u,up(u,-.37),up(q,-.37),0x776845)
      }
    }
  }
}

// The front corners are common to F1363–68. Ten black displays sit
// over three groups of pale mint charging doors, facing down the lane.
function lockers(s:SurfaceData,g:Batch){
  lockerApron(s,g,false)
  const {m}=g,run=Math.hypot(5.12,1.56),ux=5.12/run,uz=1.56/run
  const p=(u:number,h:number,d=0):P=>[-1086.52+ux*u-uz*d,exitHeight()+.086+h,-277.26+uz*u+ux*d]
  const depth=.722,top=1.762
  if(!m){
    const a=p(0,0),b=p(run,0),c=p(run,0,depth),d=p(0,0,depth)
    for(const [l,r] of [[a,b],[b,c],[c,d],[d,a]])g.barrier(l,r,up(r,top),up(l,top),0xd8d7c9)
    return
  }
  m.beam(p(0,top/2,depth/2),p(run,top/2,depth/2),depth,top,0xe4e0d3)
  m.beam(p(-.014,top-.012,depth/2),p(run+.014,top-.012,depth/2),depth+.033,.032,0xf1efe7)
  const plate=(x:number,y:number,w:number,h:number,ink:number,d:number)=>
    m.quad(p(x,y,d),p(x+w,y,d),p(x+w,y+h,d),p(x,y+h,d),ink)
  const pitch=run/10
  plate(0,.048,run,1.452,0x357462,-.009)
  for(let j=0;j<10;j++){
    const x=j*pitch
    plate(x+.066,1.532,pitch-.132,.173,0x243231,-.015)
    plate(x+.093,1.559,.154,.121,0x43534b,-.018)
    plate(x+.283,1.552,.084,.131,0x47a364,-.019)
    for(let k=0;k<4;k++)plate(x+.302,1.566+.029*k,.049,.011,0xd5ead3,-.022)
    if(j===3||j===6)plate(x-.029,.026,.058,1.715,0xe2dfd2,-.024)
    for(let i=0;i<3;i++){
      const h=.066+.478*i
      plate(x+.017,h,pitch-.034,.464,i===2?0xcceadf:0xb7ddce,-.017)
      plate(x+.044,h+.394,.166,.036,0xe4f2e8,-.021)
      plate(x+.437,h+.249,.017,.049,0x86a59a,-.022)
    }
  }
  // Only the green charging symbol is legible on the end panel.
  const end=(h:number,d:number)=>p(-.006,h,d)
  m.quad(end(1.37,.069),end(1.37,.258),end(1.568,.258),end(1.568,.069),0x387648)
  m.quad(p(-.009,1.403,.117),p(-.009,1.403,.204),p(-.009,1.492,.204),p(-.009,1.492,.117),0xd6e4ce)
  for(const d of [.135,.183])m.pipe(end(1.474,d),end(1.521,d),.009,0xd6e4ce,5)
  for(const sign of [-1,1])m.pipe(end(.041,.36),end(.361,.36+sign*.181),.054,0x297857,8,true)
}
// F1365–68. The first clump has several thin stems, followed by two
// limewashed trunks. The outer trunk roots on the original island.
const exitTrees=[
  [-1077.16,-276.76,2.49,6.73,5,0,.123],
  [-1075.28,-278.42,3.62,9.47,0,1.19,.167],
  [-1072.39,-280.86,4.72,11.36,1,1.24,.217],
  // F1364–67. The slender palm is between the lockers and the wall.
  [-1082.91,-275.078,2.39,8.91,5,0,.109]
]
function exitRoot(s:SurfaceData,x:number,z:number):P{
  let y=vergeHeight(s,x,z)
  if(x> -1074.848){
    y=s.height(x,z)
    for(const e of s.levels?.(x,z)??[]){
      if(e.id.startsWith('surface.huashan-east-walk.'))y=Math.max(y,e.y)
    }
  }
  return [x,y-.061,z]
}
// F1344–47. The white collar of the slender stem between 370 and
// 4438 ends at +0.08 m. Its root is in the raised garden strip.
const courtyardStem:P=[-1141.605,-.414,-294.96]
export function crowns(s:SurfaceData,trees:{p:P;radius:number;h:number;code:number;white:number}[]){
  trees.push({p:[...courtyardStem],radius:2.44,h:9.18,code:1,white:.494})
  for(const [x,z,radius,h,code,white] of exitTrees)
    trees.push({p:exitRoot(s,x,z),radius,h,code,white})
}
function courtyardTrunk(g:Batch){
  if(g.m)return
  const [x,y,z]=courtyardStem
  const p=(i:number):P=>[x+.086*Math.cos(i*Math.PI/4),y,z+.086*Math.sin(i*Math.PI/4)]
  for(let j=0;j<8;j++){
    const a=p(j),b=p(j+1)
    g.barrier(a,b,up(b,2.32),up(a,2.32),0x625245)
  }
}
function exitPlanting(s:SurfaceData,g:Batch){
  lockerApron(s,g,true)
  if(g.m)return
  for(const [x,z,,,,,r] of exitTrees){
    const [,y]=exitRoot(s,x,z)
    const foot=(j:number):P=>[x+r*Math.cos(j*Math.PI/4),y,z+r*Math.sin(j*Math.PI/4)]
    for(let j=0;j<8;j++){
      const a=foot(j),b=foot(j+1)
      g.barrier(a,b,up(b,2.35),up(a,2.35),0x725741)
    }
  }
}
// F1365–69. The clump opposite the bicycle stands has arching
// feather leaves, distinct from the fan-shaped palm at the notice.
function featherLeaves(m:Lot,[x,y,z]:P,size:number,offset:number){
  for(let i=0;i<13;i++){
    const a=offset+i*2.4,c=Math.cos(a),s=Math.sin(a)
    const l=size*(.74+.26*m.rand()),h=.64+.67*(i%4)/3
    const spine=(u:number,w=0,d=0):P=>[
      x+l*(u*c-w*s),y+l*(u*h-u*u*.99-d),z+l*(u*s+w*c)]
    for(let k=0;k<5;k++)m.pipe(spine(k/5),spine((k+1)/5),.014-.002*k,0x596447,4)
    for(let k=1;k<=15;k++){
      const t=k/17,r=.054+.143*Math.sin(t*Math.PI)
      for(const side of [-1,1]){
        const tip=spine(t+.11,r*side,.076+.12*m.rand())
        const mid=spine(t+.062,.71*r*side,.026)
        const ink=(i+k)%3===0?0x2b4935:i%2?0x405b41:0x537152
        m.tri(spine(t),mid,tip,ink)
        m.tri(spine(t),spine(t+.046),mid,ink)
      }
    }
  }
}
function cycleHedge(s:SurfaceData,m:Lot){
  // Low clipped shrubs behind the blue warning, rooted on the high
  // side of the grass shoulder rather than the old recessed terrain.
  for(const [x,z,r] of [[-1083.74,-285.72,.847],[-1082.32,-285.26,.802],[-1081.04,-286.14,.713]]){
    let y=s.height(x,z)
    for(const q of s.levels(x,z))if(q.id.startsWith('surface.hs2-inner-bend-deck'))y=Math.max(y,q.y)
    m.pipe([x,y-.07,z],[x,y+.632,z],.043,0x645240,5)
    for(let i=0;i<28;i++){
      const a=i*2.4,u=Math.sqrt(i/28),c=Math.cos(a),v=Math.sin(a)
      const p:P=[x+.76*r*c*u,y+.693-.17*u*u,z+.67*r*v*u]
      m.plant(p,.432+.27*m.rand(),3)
      for(let j=0;j<9;j++){
        const dx=Math.sin(j*1.69)*.18,dz=Math.cos(j*1.69)*.18,h=p[1]+.243+.132*m.rand()
        m.tri([p[0]+dx,h,p[2]+dz],[p[0]+dx-dz*.62,h+.073,p[2]+dz+dx*.62],
          [p[0],h-.159,p[2]],j%2?0x503a32:0x614339)
      }
    }
  }
}
// The shrubs are on the parcel verge and inside corner. Their roots
// use the installed island, which sits above the soil raster.
function bendPlants(s:SurfaceData,m:Lot){
  cycleHedge(s,m)
  const [x0,z0]=exitTrees[0],[,y0]=exitRoot(s,x0,z0)
  for(const [i,lean,dz,h] of [[0,-1.36,.31,4.87],[1,.85,-.47,4.13],[2,.47,.18,5.51],[3,-.55,-.76,4.21]]){
    const a=(t:number):P=>[x0+lean*(.097+.903*t*t),y0+h*t,z0+dz*(.128+.872*t)]
    for(let j=0;j<5;j++)m.pipe(a(j/5),a((j+1)/5),.069-.006*j,i%2?0x655241:0x796352,6)
    featherLeaves(m,a(1),1.746,i)
  }
  const [cx,cz]=exitTrees[3],start=exitRoot(s,cx,cz)
  for(const [i,dx,dz,h] of [[0,.861,-.33,5.64],[1,-.827,.27,4.89],[2,-.46,.76,5.12]]){
    const p=(t:number):P=>[cx+dx*t*t,start[1]+h*t,cz+dz*t*t]
    for(let k=0;k<5;k++)m.pipe(p(k/5),p((k+1)/5),i?.043:.074,0x635244,6)
    featherLeaves(m,p(1),1.674,i)
  }
  // The long horizontal branch is visible against the sky on the bend.
  const [tx,tz]=exitTrees[1]
  m.pipe([tx,2.26,tz],[-1076.37,2.49,-280.24],.092,0x574337,7)
  m.pipe([-1076.37,2.49,-280.24],[-1076.69,3.23,-282.73],.061,0x514435,6)
  for(let j=0;j<58;j++){
    const x=chargeEnd+.128+.109*j,{front,back}=verge(x)
    const z=mix(front,back,.123+.728*m.rand())
    m.plant(exitRoot(s,x,z),j%3&&x> -1076.64?.49+.233*m.rand():.176+.172*m.rand(),j%3?3:2)
  }
  for(let j=0;j<22;j++){
    const x=-1074.7+.131*j,z=-280.69-.503*m.rand()
    m.plant(exitRoot(s,x,z),.404+.261*m.rand(),3)
  }
  for(const [x,z,r] of [[-1071.61,-282.613,.361],[-1072.87,-283.46,.409],
      [-1073.56,-282.75,.436],[-1076.15,-291.84,.684],[-1077.52,-291.36,.713]]){
    let y=s.height(x,z)
    for(const e of s.levels(x,z)){
      if(e.id.startsWith('surface.xiyuan-parcel-parking.')||e.id.startsWith('surface.huashan-east-walk.'))y=Math.max(y,e.y)
    }
    const p=(a:number,h:number,d:number):P=>[x+Math.cos(a)*d*r,y+r*h,z+Math.sin(a)*d*r]
    for(let k=0;k<4;k++)m.pipe(p(k,-.17,0),p(k*1.57,.931,k?.34:0),.035,0x614d41,4)
    for(let j=0;j<14;j++){
      const a=j*2.399,b=.708*Math.sqrt(j/14)
      m.plant(p(a,.816-b*b*.57,b),r*(.86+.228*m.rand()),3)
    }
  }
}

// At 11:30 the opposite pavement starts with a twin metal litter bin
// and one black wheeled bin. Stay behind the curb and the existing
// through path. Both bases follow the return at the 9 / 3 junction.
function cornerBins(s:SurfaceData,m:Lot){
  const curb=(u:number,v:number):P=>{
    const x=-1061.451+.554*u+.833*v,z=-290.138+.833*u-.554*v
    let y=s.height(x,z)
    for(const hit of s.levels(x,z))if(hit.id.startsWith('surface.huashan-east-walk.'))y=Math.max(y,hit.y)
    return [x,y,z]
  }
  for(const pair of [true,false]){
    const u=pair?.861:1.893,v=pair?1.753:1.962
    const [x,y,z]=curb(u,v),w=pair?.566:.321,d=pair?.232:.301
    const p=(a:number,h:number,b:number):P=>[x+.554*a+.833*b,y+h,z+.833*a-.554*b]
    const steel=0xa9aeab,black=0x3c4041
    m.beam(p(-w,.33,0),p(w,.33,0),d*2,pair?.734:.909,pair?steel:black)
    if(pair){
      for(const sign of [-1,1]){
        const b=sign*(w-.025)
        m.pipe(p(b,.604,0),p(b,1.028,0),.032,steel,6)
        m.pipe(p(b,1.028,0),p(b*.88,1.096,0),.032,steel,6)
        m.beam(p(.036*sign,.351,-d),p((w-.047)*sign,.351,-d),.016,.524,0x879193)
      }
      m.beam(p(-w*.913,1.09,0),p(w*.913,1.09,0),d*2.077,.044,steel)
      m.beam(p(-w,.713,0),p(w,.713,0),d*2.077,.049,0x666f70)
    }else{
      m.beam(p(-w,.863,0),p(w,.863,0),d*2.23,.104,black)
      for(const sign of [-1,1])m.pipe(p(sign*.209,.08,.217),p(sign*.303,.08,.217),.091,0x222426,8,true)
    }
    for(const t of pair?[-.28,.28]:[0]){
      const a=p(t-.083,.378,-d-.016),b=p(t+.083,.378,-d-.016),c=p(t,.52,-d-.016)
      for(const [l,r] of [[a,b],[b,c],[c,a]])m.beam(l,r,.017,.013,0xe1e1d7)
    }
  }
  for(let j=0;j<16;j++){
    const u=-.461-.172*j,v=1.784+.27*Math.sin(j*2.766)
    m.plant(up(curb(u,v),-.032),.424+.385*m.rand(),3)
  }
}

export type Write=(m:Lot,text:string,at:(u:number,v:number)=>P,ink:number,vertical?:boolean)=>void
function warning(s:SurfaceData,m:Lot,write?:Write){
  const x=-1069.36,z=-285.73
  const y=s.levels(x,z).find(e=>e.id.startsWith('surface.xiyuan-parcel-parking.'))?.y??s.height(x,z)
  const p=(u:number,h:number,d=0):P=>[x+.34*u-.94*d,y+h,z+.94*u+.34*d]
  const back=0xc3c8c4
  m.pipe(p(0,-.09),p(0,1.152),.027,back)
  m.beam(p(-.218,.833,.032),p(.218,.833,.032),.034,.716,back)
  m.quad(p(-.201,.49,.055),p(.201,.49,.055),p(.201,1.173,.055),p(-.201,1.173,.055),0x21557d)
  write?.(m,'坡陡路滑',(u,v)=>p(.093+.123*u,1.136-.153*v,.06),0xeeeae3,true)
  write?.(m,'请下车推行',(u,v)=>p(-.088+.105*u,1.151-.128*v,.06),0xeeeae3,true)
}

// F1355–58. The black bins stand beyond the last gallery pier. Their
// wheels face the lane and the lids hang down over the front panels.
function serviceBins(g:Batch){
  const {m}=g
  for(let j=0;j<6;j++){
    const x=-1110.56+.609*j,z=section(x).l+.349+.025*j
    const p=(u:number,h:number,d:number):P=>{
      const a=x+.891*u-.454*d,b=z+.454*u+.891*d,f=section(a)
      return [a,level(f,(b-f.l)/(f.r-f.l))+h,b]
    }
    const w=.302,r=.296,h=1.194-.016*(j%3)
    const corner=(k:number,t:number)=>p(k===0||k===3?-w:w,t,k<2?-r:r)
    if(!m){
      for(let k=0;k<4;k++){
        const a=corner(k,.006),b=corner((k+1)%4,.006)
        g.barrier(a,b,up(b,h),up(a,h),0x2b292d)
      }
      continue
    }
    const body=j%2?0x28282c:0x222329
    const shoe=(k:number)=>p((k===0||k===3?-1:1)*.258,.019,k<2?-.273:.218)
    for(let k=0;k<4;k++){
      const n=(k+1)%4
      m.quad(shoe(k),shoe(n),corner(n,h-.043),corner(k,h-.043),body)
      m.beam(corner(k,h-.031),corner(n,h-.031),.047,.055,0x323337)
    }
    m.quad(corner(0,h-.061),corner(1,h-.061),corner(2,h-.061),corner(3,h-.061),0x15161b)
    const edge=(u:number,y:number)=>p(u,y,.259+(y-.451)*.091)
    m.quad(edge(-.272,.451),edge(.272,.451),edge(.274,h-.061),edge(-.274,h-.061),0x34353a)
    m.beam(edge(-.267,.443),edge(.267,.443),.026,.032,0x535257)
    for(const sign of [-1,1]){
      m.beam(edge(.267*sign,.449),edge(.267*sign,h-.064),.03,.049,0x494a4d)
      m.pipe(p(sign*.224,.104,.205),p(sign*.309,.104,.205),.106,0x16161a,10,true)
      m.pipe(p(sign*.309,.104,.205),p(sign*.316,.104,.205),.061,0x39393e,7,true)
      m.pipe(p(sign*.185,h-.038,.314),p(sign*.264,h-.038,.314),.035,0x1a1c20,6)
    }
    if(j===0){
      const bag=[[-.196,-.137],[.06,-.19],[.186,.063],[.074,.207],[-.16,.17]]
      for(let k=0;k<bag.length;k++){
        const [a,b]=bag[k],[c,d]=bag[(k+1)%bag.length]
        m.tri(p(a,h-.062,b),p(c,h-.062,d),p(.014,h+.07,.015),k%2?0xd4d0c7:0xf4efe6)
      }
      // The ochre 3 on the visible end follows the taper of the bin.
      const mark=(d:number,y:number)=>p(-.264-.044*y/(h-.043),y,d)
      const line=[[-.229,.877],[.043,.886],[.078,.853],[.039,.812],[-.204,.655],[.031,.621],[.059,.577],[-.179,.364]]
      for(let k=1;k<line.length;k++){
        const [a,b]=line[k-1],[c,d]=line[k]
        m.pipe(mark(a,b),mark(c,d),.016,0xad9162,5)
      }
    }
  }
}

function bin(g:Batch,x:number){
  const at=(u:number,y:number,d:number):P=>{
    const q=section(x+u)
    return point(x+u,(d+.418)/(q.r-q.l),y)
  }
  const half=.54,h=.879
  const {m}=g
  if(!m){
    const a=at(-half,.01,-.248),b=at(half,.01,-.248),c=at(half,.01,.256),d=at(-half,.01,.256)
    for(const [p,q] of [[a,b],[b,c],[c,d],[d,a]])g.barrier(p,q,up(q,h),up(p,h),0x2f373a)
    return
  }
  m.beam(at(-half,.51,0),at(half,.51,0),.487,.72,0x24313c)
  m.beam(at(-half-.021,h-.075,0),at(half+.021,h-.075,0),.561,.073,0x434e4d)
  m.beam(at(-half-.028,h-.014,0),at(half+.028,h-.014,0),.542,.046,0xa7aeac)
  m.pipe(at(-half,.118,-.183),at(half,.118,-.183),.019,0x172022,5)
  for(const sign of [-1,1]){
    m.pipe(at(sign*(half-.054),.11,-.175),at(sign*(half+.012),.11,-.175),.106,0x1e2327,9,true)
    m.beam(at(.096*sign,.586,.249),at(.435*sign,.586,.249),.028,.122,0x10171c)
    m.beam(at(.146*sign,.341,.251),at(.382*sign,.341,.251),.019,.015,0x8b9ba4)
  }
  m.pipe(at(0,.197,.249),at(0,.798,.249),.013,0x737d7f,5)
}
function parkingSign(g:Batch,write?:Write){
  const {m}=g
  if(!m)return
  const base=point(-1304.96,1,.073)
  const p=(u:number,h:number,d=0):P=>[base[0]-.727*u+.686*d,base[1]+h,base[2]+.686*u+.727*d+.467]
  const cream=0xf1f3ed
  m.pipe(p(0,-.088),p(0,1.644),.022,0x97a19c,6)
  m.beam(p(-.245,1.331),p(.245,1.331),.038,.662,0xd1d7cc)
  m.quad(p(-.226,1.022,-.024),p(.226,1.022,-.024),p(.226,1.644,-.024),p(-.226,1.644,-.024),0x287c58)
  write?.(m,'P',(u,v)=>p(.233*u,1.603-v*.259,-.028),cream)
  m.beam(p(-.171,1.169,-.028),p(.17,1.169,-.028),.013,.013,cream)
}

// Two arched stainless notice cases in front of the retaining wall,
// distinct from the larger white parking roof. Only the greeting legible
// at 11:10–11:11 is reproduced on the red panel.
function notice(g:Batch,x:number,red:boolean,write?:Write){
  const {m}=g,q=point(x,1),steel=0xa4a6a0,border=0xd4d1c8
  const z=(u:number)=>mix(section(x+2.45).r,section(x-2.45).r,(u+2.45)/4.9)
  const at=(u:number,h:number,d=0):P=>[x-u,q[1]+h,z(u)+.539+d]
  if(!m){
    g.barrier(at(-2.34,.06),at(2.34,.06),at(2.34,2.305),at(-2.34,2.305),steel)
    return
  }
  for(const u of [-2.295,0,2.295]){
    const p=at(u,1.185)
    m.box(p,.107,2.36,.102,steel)
    m.box(at(u,.094),.189,.18,.183,0xc4baab)
  }
  m.beam(at(-2.28,1.331),at(2.28,1.331),.108,1.07,steel)
  const panel=(a:number,b:number,h:number,k:number,d:number,c:number)=>
    m.quad(at(a,h,d),at(b,h,d),at(b,k,d),at(a,k,d),c)
  panel(-2.222,2.222,.845,1.802,-.063,red?0x9b2835:0xefece7)
  panel(-2.118,2.121,.91,.934,-.068,red?0xe2b680:0xb84944)
  for(let j=0;j<11;j++){
    const x=.648+.125*j,y=.998+.049*(j%3)
    panel(x,x+.043,y,1.523+.09*Math.cos(j),-.071,red?0xb04144:0xce9a91)
  }
  if(red){
    // The red holiday board has a pale lower wave and twin round
    // emblems at its far end. Keep the open space below the poster.
    for(let j=0;j<16;j++){
      const p=(k:number,t:number)=>at(-2.219+.277*k,.866+.054*Math.sin(k*.8)+.048*t,-.078)
      m.quad(p(j,0),p(j+1,0),p(j+1,1),p(j,1),0xe8b78d)
    }
    for(const u of [-2.037,-1.815]){
      m.pipe(at(u,1.678,-.076),at(u,1.678,-.088),.094,0xefe8da,10,true)
      m.pipe(at(u,1.678,-.087),at(u,1.678,-.092),.054,0x586475,9,true)
    }
    write?.(m,'元旦快乐',(u,v)=>at(-1.678+u*.417,1.596-.424*v,-.092),0xfff3d8)
  }
  else panel(-1.987,-.114,1.485,1.603,-.07,0xd7a99e)
  const roof=(u:number,t:number,h=0)=>at(u,2.397+.053*Math.sin(t*3.14)-.196*(1-t)**2+h,mix(.34,-1.076,t))
  for(let i=0;i<7;i++){
    const a=i/7,b=(i+1)/7
    m.quad(roof(-2.457,a),roof(2.457,a),roof(2.457,b),roof(-2.457,b),0xb2b2a8)
    for(const u of [-2.403,-1.198,0,1.198,2.403])m.beam(roof(u,a,-.031),roof(u,b,-.031),.035,.053,0x7b7f7b)
  }
  m.beam(roof(-2.461,1),roof(2.461,1),.051,.067,border)
  if(red)for(const u of [-2.295,2.295]){
    m.box(at(u,1.111),.152,2.168,.274,0xa8a59f)
    m.beam(at(u,1.875,-.068),roof(u,.81,-.046),.057,.042,border)
  }
}

// The original utility apron floats above the exposed bank on its two
// back edges. Trace the perimeter of its installed triangles instead of
// copying or resampling the old deck. The walking surface is untouched.
function utilityBase(s:SurfaceData,m:Lot){
  if(!s.west)return
  const rim=new Map<string,[P,P]>()
  for(const [row,a] of s.west.edges){
    if(row.kind!=='hs-lakeside-utility-path')continue
    for(let i=0;i<a.length;i+=9){
      for(let j=0;j<3;j++){
        const u=i+j*3,v=i+((j+1)%3)*3
        const p:P=[a[u],a[u+1],a[u+2]],q:P=[a[v],a[v+1],a[v+2]]
        if(p[2]< -298||q[2]< -298||p[0]< -1088.6||q[0]< -1088.6)continue
        const key=p[0]<q[0]||p[0]===q[0]&&p[2]<q[2]?p+'/'+q:q+'/'+p
        if(!rim.delete(key))rim.set(key,[p,q])
      }
    }
  }
  for(const [p,q] of rim.values()){
    const l=up(p,-1.784),r=up(q,-1.784)
    l[1]=Math.min(l[1],s.height(l[0],l[2])-.38)
    r[1]=Math.min(r[1],s.height(r[0],r[2])-.38)
    m.quad(p,q,r,l,0xa39a89,104)
  }
}

export function build(s:SurfaceData,lot:Maker,place?:Place,write?:Write){
  const marks=[-1334,-1290,-1243,-1193,-1144,-1085]
  for(let n=1;n<marks.length;n++){
    const a=marks[n-1],b=marks[n],p=point((a+b)*.5,.5)
    const g=batch(lot,place,p,'walk'+n,'华山 1–3 栋 · 方砖路 '+n)
    if(n===1)mouth(s,g)
    parked(g,a,b)
    if(g.m)fittings(g.m,a,b)
    if(n===1)parkingSign(g,write)
    if(n===2)bin(g,-1245.56)
    if(n===3&&g.m)twoRoots(s,g.m)
    if(n===4)notice(g,-1182.9,false,write)
    if(n===5){
      lockers(s,g)
      exitCycles(g,write)
      serviceBins(g)
    }
    const stops=new Set([a,b])
    if(n<=2)for(const x of [-1292.5,-1291.84,...fourRail,-1289.21,-1287.98,-1286.79])
      if(x>a&&x<b)stops.add(x)
    if(n===5){
      for(const [x] of gallery)stops.add(x)
      for(const [x,count] of [[-1136.26,6],[-1130.36,5],[-1125.59,6],[-1119.41,6]]){
        for(let i=0;i<count;i++)scooter(g,x+.857*i+.071*Math.sin(i*2.8),-1,Math.floor(-x)+7*i,false,true)
      }
    }
    for(const x of [firstJamb,lastJamb,-1183.2,-1161.7,-1155.45,-1145,-1104.15,-1088.1])
      if(x>a&&x<b)stops.add(x)
    for(const f of flights)for(const x of [f.min,f.max])if(x>a&&x<b)stops.add(x)
    for(const {xmax} of fans)if(xmax>a&&xmax<b)stops.add(xmax)
    for(const gap of [...crossovers,canopy])for(const x of gap)if(x>a&&x<b)stops.add(x)
    for(let x=-1331.56;x<b;x+=5.26)for(const t of [x,x+.256])if(t>a&&t<b)stops.add(t)
    for(let x=-1307.75;x< -1243.42;x+=1.62){
      for(const t of [x,x+1.09])if(t>a&&t<b&&[...stops].every(u=>Math.abs(u-t)>.035))stops.add(t)
    }
    for(let i=a;i<b;i+=.625)if([...stops].every(t=>Math.abs(i-t)>.11))stops.add(i)
    const xs=[...stops].sort((x,y)=>x-y)
    for(let j=1;j<xs.length;j++){
      const x=xs[j-1],u=xs[j],mid=(x+u)*.5
      bank(s,g,x,u)
      firstLawn(s,g,x,u)
      secondLawn(s,g,x,u)
      secondGarden(g,x,u)
      thirdLawn(s,g,x,u)
      if(mid>galleryStart&&mid<galleryEnd)galleryPaving(g,x,u)
      // The first two bays are now completely covered by the return.
      if(mid> -1332.75&&mid< -1318){
        const edge=(u:number,d:number):P=>{
          const p=point(u,0),z=p[2]-.126-d*3.94
          const h=mix(p[1]+.071,s.height(u,z)-.036,ease(d))
          const bank=Math.max(h,s.height(u,z)+.048)
          // Roll the grass down behind the diagonal return. The
          // original island crossed the two outer rows of flags.
          const across=u+1339.84+.41*(z+230)
          const shoulder=-3.454+.049*(z+238)+.226*(across-5.7)
          const low=Math.min(bank,Math.max(shoulder,-3.549+.031*(z+238)))
          return [u,mix(low,bank,ease((u+1330.45)/.45)),z]
        }
        for(let k=0;k<4;k++)g.floor(edge(x,k/4),edge(u,k/4),edge(u,(k+1)/4),edge(x,(k+1)/4),0x8ca251,4)
      }
      const cross=(mid+1331.56)%5.26
      const strip=cross>=0&&cross<.256,k=mid< -1309||mid> -1213?108:109
      fields(g,t=>point(x,t),t=>point(u,t),strip?110:k,mid> -1310&&mid< -1167,strip)
      for(const sign of [-1,1]){
        if(sign>0&&bankInset(mid)?onApron(mid):open(mid,sign))continue
        const edge=sign<0?southRim:northRim
        kerb(g,edge(x),edge(u),sign,edge)
      }
    }
    g.finish()
  }
  for(const [i,f] of flights.entries()){
    const g=batch(lot,place,[f.x,f.low,f.z],'link'+i,'华山方砖路 · 楼间台阶 '+(i+1))
    stairs(g,f)
    const q=fans.find(k=>k.f===f)
    if(q)fan(s,g,q)
    g.finish()
  }
  for(const [i,[x,z]] of doors.entries()){
    const g=batch(lot,place,[x,-2,z],'door'+i,'华山方砖路 · 接门步道 '+(i+1))
    rearWalk(s,g,i)
    g.finish()
  }
  const shed=batch(lot,place,[-1120,-.36,-281],'shelter','华山 3 栋 · 凹入式白铁车棚')
  garden(shed,shelterEdge,write)
  courtyardTrunk(shed)
  shed.finish()
  const g=batch(lot,place,[-1076,-.5,-286],'bend','华山 3 栋 · 车棚东弯口')
  turn(s,g)
  exitPlanting(s,g)
  if(g.m){warning(s,g.m,write);utilityBase(s,g.m);bendPlants(s,g.m);cornerBins(s,g.m)}
  g.finish()
  const hillside=batch(lot,place,[-1058,-1,-320],'court-bank','华山 9–11 栋 · 道路外侧草坡')
  courtBank(s,hillside)
  hillside.finish()
}
