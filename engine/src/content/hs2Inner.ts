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
import {courtSidewalk} from './huashanCourtStreet'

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
// X, both kerb positions, carriageway level, uphill offset, low kerb.
// The last column is tied independently to the three signed door walks.
const profile=[
  [-1334,-234.60,-227.52,-3.26,.09,-3.35],
  [-1328,-234.16,-227.57,-2.77,.06,-2.83],
  [-1321,-234.13,-227.91,-2.09,.05,-2.14],
  [-1316,-234.78,-228.55,-1.57,.04,-1.61],
  [-1311,-240.19,-229.98,-1.18,.09,-1.27],
  [-1305,-245.18,-231.86,-.99,.14,-1.13],
  [-1297,-250.91,-235.84,-.947,.18,-1.127],
  [-1286,-257.34,-244.54,-.932,.21,-1.142],
  [-1271,-266.15,-254.83,-.927,.22,-1.147],
  [-1255,-274.48,-263.95,-.925,.23,-1.155],
  [-1244,-279.82,-269.06,-.926,.24,-1.166],
  [-1236,-285.37,-272.58,-.932,.25,-1.23],
  [-1220,-292.78,-279.43,-.953,.26,-1.39],
  [-1207,-295.41,-283.78,-.974,.27,-1.62],
  [-1194,-298.67,-286.34,-.986,.27,-1.57],
  [-1177,-300.22,-287.21,-.993,.27,-1.58],
  [-1168,-299.86,-287.29,-.997,.26,-1.59],
  [-1157,-298.60,-286.54,-.997,.25,-1.7],
  [-1145,-296.74,-284.78,-.979,.24,-1.65],
  [-1131,-294.48,-282.72,-.948,.23,-1.41],
  [-1121,-292.02,-280.73,-.913,.2,-1.36],
  [-1111,-289.65,-280.89,-.878,.16,-1.32],
  [-1102,-288.02,-280.13,-.856,.11,-1.14],
  [-1094,-287.26,-280.95,-.844,.06,-.915],
  [-1089,-286.86,-281.10,-.833,.02,-.845],
  [-1085,-285.38,-279.85,-.828,0,-.828]
]
function section(x:number){
  let i=0
  while(i<profile.length-2&&x>profile[i+1][0])i++
  const b=profile[i],c=profile[i+1],a=profile[i-1]??b,d=profile[i+2]??c
  const w=c[0]-b[0],t=sat((x-b[0])/w)
  const at=(j:number)=>{
    // Leave the exit tangent of the last door walk unchanged. The
    // parking rim above it now eases out at the junction datum.
    const tangent=(k:number)=>j===5&&profile[k][0]===-1102?.63/17:undefined
    const m=w*(tangent(i)??(c[j]-a[j])/(c[0]-a[0]))
    const n=w*(tangent(i+1)??(d[j]-b[j])/(d[0]-b[0]))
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
  return [x,mix(level(f,0),-2.024,t*.54+.46*ease(t)),mix(f.l,galleryZ(x),t)]
}

export function grade(x:number,z:number,old:number){
  if(!span(x,z))return old
  if(x< -1334){
    // Protect the north-south street. Only shave the raised east bank.
    const edge=-1338.19+Math.max(0,-230-z)*.41
    const w=ease((x-edge+.26)/2.83)*ease((z+238.7)/3.8)*ease((-224.9-z)/2.5)
    return old+w*Math.min(0,-3.69+.068*(x+1339)-old)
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
  // Below the old embankment were the two hall podiums. A shallow
  // verge between their lower shop aprons and the tiled lane keeps the
  // removed embankment from leaving a hump in front of the windows.
  if(z<f.l&&x> -1248&&x< -1093){
    const end=mix(-1.874,-2.21,ease((x+1179)/17))
    const cap=mix(h,end,ease((gap-.57)/9.4))
    const w=ease((x+1248)/5.6)*ease((-1093-x)/5.6)*ease((10.4-gap)/1.75)
    y+=w*Math.min(0,cap-y)
  }
  if(x> -1253&&x< -1242&&z< -280.3&&z> -291){
    const w=ease((x+1253)/2.6)*ease((-1242-x)/3.6)*ease((z+291)/2)*ease((-280.3-z)/3.8)
    y+=w*Math.min(0,-1.828-y)
  }
  if(x> -1169&&x< -1162&&z> -310.4&&z< -304.2){
    const w=ease((x+1169)/1.01)*ease((-1162-x)/4.08)*ease((z+310.4)/1.59)*ease((-304.2-z)/1.96)
    y+=w*Math.min(0,-3.009-y)
  }
  if(x>galleryStart-1.8&&x<galleryEnd+1.8&&z<f.l){
    const u=galleryZ(x),t=sat((f.l-z)/(f.l-u))
    const w=ease((x-galleryStart+1.8)/1.42)*ease((galleryEnd+1.8-x)/1.42)*ease((z-u+1.57)/1.16)
    y+=w*Math.min(0,forecourt(x,t)[1]-.18-y)
  }
  return stepBed(x,z,footing(x,z,y))
}

const transplants=[
  // Existing trunks in the old right wheel track and in the two cuts.
  [-1331.93,-227.43,-1330.36,-226.33,3.67,9.9,5],
  [-1316.25,-237.36,-1319.84,-235.46,2.91,9.8,5],
  [-1307.30,-241.70,-1311.7,-228.95,4.91,12.8,0],
  [-1304.03,-232.69,-1303.95,-230.76,5.9,13.1,1],
  [-1288,-251.20,-1292.22,-238.17,5.43,12.5,0],
  [-1267.90,-267.60,-1263.49,-257.56,5.06,12.2,0],
  [-1240,-279.20,-1240.85,-268.77,5.64,13.1,0],
  [-1208.68,-291.50,-1218.23,-278.34,5.47,12.4,1],
  [-1197.50,-291.70,-1198.94,-284.02,5.76,13.61,1],
  [-1196.9,-300.20,-1186.38,-285.13,6.46,13.2,1],
  [-1176.1,-300.20,-1176.11,-285.51,3.95,9.31,3],
  [-1147,-305.30,-1153.4,-284.46,5.12,12.77,1],
  [-1139.70,-290.30,-1145.68,-283.58,7.04,14.8,1],
  [-1132.2,-293,-1136.87,-281.88,6.45,13.4,1],
  [-1113.30,-291.20,-1127.26,-280.05,4.1,11.33,0],
  [-1122.20,-295.60,-1100.63,-278.92,5.12,11.05,1],
  [-1116.10,-280.60,-1115.94,-278.74,5.38,13.46,0],
  [-1104.60,-280.30,-1103.12,-277.98,3.79,8.93,5],
  [-1079.12,-289.33,-1081.77,-287.14,5.86,13.82,1]
]
export function tree(x:number,z:number):[number,number,number,number,number]|undefined{
  if(!span(x,z))return
  for(const [a,b,u,v,r,h,k] of transplants)
    if(Math.abs(x-a)<.035&&Math.abs(z-b)<.035)return [u,v,r,h,k]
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
      const newY=Math.min(top,y)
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
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const k=ink[j+3],rgb=(ink[j]<<16)|(ink[j+1]<<8)|ink[j+2]
    // Both bands carry a flat ochre duplicate of the original trail.
    // At the shelter the old surface is > 1 m above the new one. The
    // common small-delta turf pass therefore leaves those fans at their
    // source level. Seat the old fan beneath the actual tiled area.
    const turf=k===4&&rgb===0x99b761,oldPaving=k===0&&rgb===0xaeaa99
    if(!turf&&!oldPaving&&rgb!==0xaa947a&&k!==7&&k!==8)continue
    const x=ox+p[i]*q,z=oz+p[i+2]*q
    if(!span(x,z)||x< -1336.6)continue
    const f=section(x),d=z-f.r
    // Survey triangles can span the entire retaining wall. Bed their
    // distant vertices beneath its upper garden to avoid a diagonal
    // through the lower tree strip and first landing at No. 5.
    const garden=x>=-1331.8&&x<=-1087&&d>-.8&&d<(x< -1234?6.594:5.69)&&(turf||oldPaving)
    if(oldPaving&&!garden)continue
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
  return {m,face,floor,barrier,finish(){
    if(deck.length)place?.('hs2-inner-'+id+'-deck',deck,true)
    if(wall.length)place?.('hs2-inner-'+id+'-wall',wall)
  }}
}
type Batch=ReturnType<typeof batch>
export function pavement(s:SurfaceData,x:number,z:number){
  const junction=x> -1072.18&&x< -1061.43&&z> -299.91&&z< -287.69
  if(!junction&&!span(x,z))return
  if(x>=-1085){
    if(!junction&&(x> -1065||exitOffset(x,z)>5.26))return
  }else{
    const f=section(x)
    if(z<f.l-19||z>f.r+18)return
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
type Link={start:Pair;end:Pair;half:number;top:number;side:1|-1;landing?:number;tread?:[Pair,Pair]}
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
  {start:[-1131.31,-285.79],end:[-1130.90,-278.39],half:1.27,top:1.649,side:1},
  {start:[-1109.6,-283.96],end:[-1109.69,-277.14],half:1.03,top:1.714,side:1,
    tread:[[-1110.91,-277.03],[-1108.54,-276.69]]},
  {start:[-1242.8332,-271.6284],end:[-1256.8,-289.5],half:1.64,top:-1.954,side:-1},
  {start:[-1170,-290.17],end:[-1169.5,-316.91],half:1.75,top:-2.811,side:-1}
]
function flight(link:Link){
  const {start:[x,z],end:[a,b],half,top,side}=link
  const length=Math.hypot(a-x,b-z),u=(a-x)/length,v=(b-z)/length
  const edge=(d:number)=>{
    let i=0,j=length
    for(let k=0;k<18;k++){
      const l=(i+j)/2,f=section(x+u*l+v*d)
      if((z+v*l-u*d-(side>0?f.r:f.l))*side<0)i=l
      else j=l
    }
    return j
  }
  const outer=half+.23,left=edge(-outer),right=edge(outer),start=edge(0)
  const low=level(section(x+u*start),side>0?1:0)
  const from=Math.max(left,right,start)+.08,to=length-.12
  const n=Math.max(1,Math.round(Math.abs(top-low)/.151))
  const run=Math.min(.347,Math.max(.18,(to-from)/n))
  const foot=side<0?from+1.19:Math.max(from,to-run*n-1.01)
  const step=Math.min(run,(length-(link.landing??.12)-foot)/n)
  const crest=foot+n*step
  const at=(l:number,d:number,y:number):P=>[x+u*l+v*d,y,z+v*l-u*d]
  const h=(l:number)=>mix(low,top,sat((l-foot)/(crest-foot)))
  const ends=[at(left,-outer,low)[0],at(right,outer,low)[0]]
  return {x,z,u,v,low,top,half,side,outer,edge,start,at,length,n,step,foot,crest,h,tread:link.tread,
    min:Math.min(...ends),max:Math.max(...ends)}
}
const flights=links.map(flight)
function stepBed(x:number,z:number,y:number){
  for(const f of flights){
    const dx=x-f.x,dz=z-f.z,d=dx*f.v-dz*f.u,l=dx*f.u+dz*f.v
    if(Math.abs(d)>f.outer+2.4||l<0||l>f.length+1.5)continue
    const base=f.side<0?f.start:f.foot
    const w=ease((f.outer+2.4-Math.abs(d))/1.68)*ease((f.length+1.5-l)/1.85)*ease((l-base+3.2)/2.4)
    y+=w*Math.min(0,f.h(l)-.237-y)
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
  const lip=(d:number)=>{
    const [x]=at(f.edge(d),d,0)
    return point(x,side>0?1:0)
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
    if(side<0){
      const back=f.at(foot,sign*half,low)
      const c=up(lip(sign*half),.347),d=up(back,.372)
      const l=up(a,.347),r=up(b,.372)
      g.barrier(up(c,-.743),up(d,-.743),d,c,0xd4b296,106)
      g.face(l,r,d,c,0xe0c5ad,106)
      g.face(a,b,r,l,0xb38e77,106)
      g.face(up(c,-.617),up(l,-.617),l,c,0xd4b296,106)
      g.face(up(c,-.203),up(d,-.203),up(d,-.222),up(c,-.222),0xa78c7a,104)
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
    panel(crest,16.27,top+.372,top+.372)
    panel(16.27,19.54,top+.372,top+.372,-1)
    panel(19.54,length,top+.372,top+.372)
  }else panel(crest,length,top+.372,top+.372)
  for(const sign of [-1,1]){
    const a=at(foot,sign*half,low+.372),b=at(foot,sign*outer,low+.372)
    g.face(a,b,up(b,-.63),up(a,-.63),0xc6ad9a,106)
    const c=at(length,sign*half,top+.372),d=at(length,sign*outer,top+.372)
    g.face(c,d,up(d,-.63),up(c,-.63),0xc6ad9a,106)
  }
}

// Single east-facing silver wagon beside the gable at 11:06–11:11.
// Seat the four tyres and the original parking shadow on the same plane.
const gx=-1161.66,gz=-301.38
const silverBed=(x:number,z:number)=>-1.707+.005*(x-gx)+.044*(z-gz)
export function parking(_s:SurfaceData):ParkedCar[]{
  const yaw=-96*Math.PI/180,dx=-Math.sin(yaw),dz=-Math.cos(yaw)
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
  return [{asset:'wagon',x,y,z,color:0xd2d4d4,yaw,tilt:Math.atan(.005*dx+.044*dz),
    roll:Math.atan(.044*dx-.005*dz),hull,width,length,axle,w}]
}

// At 10:54 and 11:09 the lower stair disappears almost immediately
// behind its cheek. A separate tiled apron continues towards the gable.
const fans=flights.filter(f=>f.side<0).map(f=>{
  const second=f.x< -1200,width=second?4.56:9.85
  const edge=-f.outer-width
  // In F1338–44 the grass between the lower stair and the colonnade
  // rounds into the tiled lane, just beyond the end of the parking bay.
  // Preserve the full width of both stair cheeks and the parking plane.
  const radius=second?0:.95
  const xmax=f.at(f.edge(edge),edge,0)[0]+radius
  return {f,width,second,xmax,radius}
})
function fan(s:SurfaceData,g:Batch,item:typeof fans[number]){
  const {f,width,second,radius}=item,run=second?16.26:14.18
  const p=(i:number,j:number):P=>{
    const d=-f.outer-width*i
    const l=f.edge(d),q=f.at(l,d,0)
    const a=point(q[0],0)
    const end=f.at(run,d,0),turn=3/14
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
    b[1]=Math.max(h,mix(a[1],second?-1.685:-1.946,ease(t)))
    if(!second){
      const [x,,z]=b
      const w=ease((x+1166.23)/1.54)*ease((-1157.96-x)/.94)*ease((-299.27-z)/.812)*ease((z+305.24)/1.731)
      b[1]=mix(b[1],silverBed(x,z),w)
    }
    return b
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
    if(j===steps-1)g.face(c,d,up(d,-1.46),up(c,-1.46),0xaca698,106)
  }
}

const crossovers=[[-1210.55,-1204.65],[-1150.62,-1147.38],[-1110.06,-1103.15]]
function rearWalk(s:SurfaceData,g:Batch,i:number){
  const [u,v,dx,dz]=doors[i],[a,b]=crossovers[i]
  const at=(d:number,t:number):P=>{
    const q=point(mix(a,b,d),0)
    const w=(d-.5)*3.15
    const x=mix(q[0],u+.38*dx+w*dz,t),z=mix(q[2],v+.38*dz-w*dx,t)
    const l=s.height(u+.38*dx+w*dz,v+.38*dz-w*dx)+.048
    return [x,Math.max(s.height(x,z)+.049,mix(q[1],l,t)),z]
  }
  if(i===1){
    // hs.walk.d03.1 turns off the level landing before the descent to
    // the lake. Join that exact side to the western edge of this walk.
    const f=flights[8]
    const wing=(t:number,d:number):P=>{
      const edge=f.at(19.05-2.3*d,-f.outer+.071,f.top-.002),end=at(0,1-.23*d)
      const p=lerp(edge,end,t)
      const z=mix(edge[2],end[2],Math.min(t*3.7,1))
      p[2]=mix(z,p[2],ease(t))
      const h=s.height(p[0],p[2])+.077
      p[1]=Math.max(h-.012,mix(edge[1],mix(h,Math.max(end[1],h-.022),ease((t-.89)/.11)),ease(t/.194)))
      return p
    }
    for(let j=0;j<27;j++){
      const u=j/27,v=(j+1)/27
      for(let k=0;k<4;k++)g.floor(wing(u,k/4),wing(u,(k+1)/4),wing(v,(k+1)/4),wing(v,k/4),0xd2cec0,110)
      // The old 577 return projects past the wing by two metres. Its
      // exposed triangles belong under the soil, with the narrow bank
      // meeting the original side landing along its full north edge.
      if(j<11){
        const bank=(t:number,d:number):P=>{
          const p=wing(t,0)
          const z=p[2]-d*(.164+2.807*ease((.429-t)/.12))
          return [p[0],d===0?p[1]:s.height(p[0],z)+.077,z]
        }
        for(let n=0;n<6;n++){
          const a=n/6,b=(n+1)/6
          g.floor(bank(u,a),bank(v,a),bank(v,b),bank(u,b),n?0x869353:0xbca485,n?4:106)
        }
      }
      for(const side of [0,1]){
        const a=wing(u,side),b=wing(v,side)
        g.face(a,b,up(b,-1.81),up(a,-1.81),0xbba893,104)
      }
    }
  }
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
    side>0&&x>canopy[0]&&x<canopy[1]
}
function kerb(g:Batch,a:P,b:P,sign:number,width=.138){
  const dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz)
  const q=(p:P,t:number,h:number):P=>[p[0]-sign*dz*t/d,p[1]+h,p[2]+sign*dx*t/d]
  const l=up(a,.102),r=up(b,.102),u=q(a,width,.104),v=q(b,width,.104)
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
  const line=marked?[0,.146,.293,length*.5,length-1.71,length-1.64,length-.146,length]:
    [0,.146,.293,length*.5,length*.68,length*.82,length-.146,length]
  const stop=marked?[0,.146,.293,end*.5,end-1.71,end-1.64,end-.146,end]:
    [0,.146,.293,end*.5,end*.68,end*.82,end-.146,end]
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
  // Same mitres as the 3.25 m carriageway of 344. Keep just a 1 cm
  // overlap for rounded contact vertices. Its crown runs 68 mm above
  // grade. The slightly wider paved return stays outside the kerb.
  const edge=(z:number)=>z< -229.61039?-1338.24346-(z+229.61039)*.41:
    z< -226.19677?-1338.24346-(z+229.61039)*.30673/3.41362:
    -1338.55019-(z+226.19677)*.99911/2.78014
  const row=(t:number)=>(d:number):P=>{
    const z=mix(-236.52,-225.34,d)
    const x=edge(z)-.01
    const p=point(-1334,d)
    const a=mix(x,p[0],t)
    const b=mix(z,p[2],1-(1-t)**2)+.16*Math.sin(Math.PI*t)*(1-2*d)
    const h=s.height(a,b)+.068+.004*ease(t/.42)
    return [a,Math.max(mix(s.height(x,z)+.068,p[1],t),h),b]
  }
  for(let j=0;j<16;j++){
    const l=row(j/16),r=row((j+1)/16)
    // Preserve both shoulder corners and sample the crown along its
    // entire width. A single long chord here slices into the traffic.
    const cuts=[0,.013,.026,.12,.21,.3,.4,.5,.58,(236.52-229.61039)/11.18,.71,.8,.88,(236.52-226.19677)/11.18,.987,1]
    for(let k=1;k<cuts.length;k++){
      const a=cuts[k-1],b=cuts[k],frame=j===0||k<3||k===cuts.length-1
      g.floor(l(a),l(b),r(b),r(a),frame?0xd9d7cf:b>.68?0xdbd9cf:0xe5e3de,frame?110:109)
    }
    kerb(g,l(0),r(0),-1)
    kerb(g,l(1),r(1),1)
  }
  // In reverse view the eastern footway of 344 meets the underside
  // of the low kerb. Bring its narrow tiled return to the outside face.
  const outside=(t:number,d:number):P=>{
    const a=row(t)(0),p=row(Math.max(0,t-.002))(0),q=row(Math.min(1,t+.002))(0)
    const length=Math.hypot(q[0]-p[0],q[2]-p[2])
    const x=a[0]+.123*(q[2]-p[2])/length,z=a[2]-.123*(q[0]-p[0])/length
    // The last row of flags turns along the planted island instead
    // of crossing back to the apex and pinching the walk to a point.
    const b=-1334.018-.187*(1-t)**2,c=-236.22+.373*(2*t-t*t)
    return [mix(x,b,d),mix(a[1]+.102,s.height(b,c)+.171,d),mix(z,c,d)]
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
    const z=mix(a[2],-247.55,t)
    const x=a[0]+(a[2]-z)*.404-.16*(1-Math.exp(-t*14))
    const w=ease(t/.71)
    const tx=mix(x,x+mix(b[0]-a[0],1.59,w),u)
    const tz=mix(z,z+mix(b[2]-a[2],.49,w),u)
    const y=mix(mix(a[1],b[1],u),s.height(tx,tz)+.174,ease(t/.167))
    return [tx,y-.067*ease((t-.82)/.18),tz]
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
  [-1085,-285.38,-1085,-279.85],
  [-1083.86,-284.73,-1084.04,-279.24],
  [-1082.02,-283.97,-1081.71,-278.19],
  [-1081.31,-284.03,-1079.25,-277.45],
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
  [-1239.7,-1234],[-1225.3,-1215.3],[-1204,-1196],[-1184,-1171.1],[-1158.2,-1135.8]]
function bank(s:SurfaceData,g:Batch,x:number,b:number){
  const at=(u:number)=>{
    const f=section(u),y=level(f,1),z=f.r
    const depth=2.41+.47*ease((u+1315)/8)+.28*ease((u+1224)/12)
    const wall=z+depth,back=z+5.7
    const h=s.height(u,back)
    const crest=1.391+.3*ease((u+1269)/12)-.146*ease((u+1174)/30)-2.59*ease((-1309-u)/28)
    const soil=(d:number):P=>{
      const a=mix(z+.126,wall,d)
      return [u,mix(y+.078,Math.max(y+.046,s.height(u,a)+.066),ease(d*3)),a]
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
    const soil=mid> -1283.6&&mid< -1273.8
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
    const bed=(p:P)=>[p[0],Math.max(p[1],s.height(p[0],p[2])+.153),p[2]] as P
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
  if(railRuns.some(([lo,hi])=>mid>lo&&mid<hi)){
    const post=(t:number,h:number)=>up(lerp(a.stone(1,.084),d.stone(1,.084),t),h)
    if(!g.m)g.barrier(post(0,.205),post(1,.205),post(1,1.18),post(0,1.18),0xc3c6c3)
    if(g.m){
      for(const h of [.289,1.03,1.168])g.m.beam(post(0,h),post(1,h),.037,.043,0xd4d8d5)
      for(let i=0;i<5;i++){
        const t=i/5,h=i?1.03:1.168,w=i?.014:.034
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

// From 11:08 the parking is recessed into the right-hand terrace. A
// second group of bays has the slightly lower red lip seen at 11:18.
const canopy=[-1128.81,-1112.18]
function shelter(g:Batch){
  const {m}=g
  const floor=(x:number,d:number,h=0):P=>{
    const f=section(x),z=f.r+d
    return [x,level(f,sat((z-f.l)/(f.r-f.l)))+.033*Math.max(0,d)+h,z]
  }
  const white=0xeceae3,trim=0xbcb9b2
  const front=-1.54,back=.794
  for(let i=0;i<6;i++){
    const a=mix(canopy[0],canopy[1],i/6),b=mix(canopy[0],canopy[1],(i+1)/6)
    const roof=(x:number,d:number,h=0):P=>[x,2.14+(x+1129)*.012-.092*d+h-(i>=4?.111:0),section(x).r+d]
    for(let j=0;j<5;j++){
      const x=mix(a,b,j/5),u=mix(a,b,(j+1)/5)
      g.floor(floor(x,0),floor(x,1.16),floor(u,1.16),floor(u,0),0xc6c3b8,110)
      kerb(g,floor(x,1.16),floor(u,1.16),1)
    }
    for(const x of i===5?[a,b]:[a]){
      const p=(d:number,h:number)=>floor(x,d,h)
      if(i===0||i===2||i===4||x===b){
        g.barrier(p(front,.008),p(back,.008),p(back,1.71),p(front,1.71),white,105)
        if(m){
          m.beam(p(front,1.71),p(back,1.71),.071,.043,trim)
          m.beam(p(front,.059),p(back,.059),.063,.062,trim)
          for(let j=1;j<22;j++){
            const d=mix(front,back,j/22)
            const a=up(p(d,0),.093),b=up(p(d,0),1.68)
            m.quad([x-.005,a[1],a[2]], [x-.005,b[1],b[2]], [x-.005,b[1],b[2]+.006], [x-.005,a[1],a[2]+.006],0xc3c2ba)
          }
        }
      }
      for(const d of [front,back]){
        const base=p(d,0),top=roof(x,d,-.113),away=d===front?1:-1
        if(m){
          m.box(lerp(base,top,.5),.065,top[1]-base[1],.064,white)
          m.box(up(base,.06),.108,.121,.112,trim)
          m.beam(up(top,-.451),roof(x,d+away*.641,-.117),.045,.057,white)
          m.box(up(top,-.016),.092,.054,.098,0xc4c1b7)
        }else{
          g.barrier(p(d-.048,0),p(d+.048,0),roof(x,d+.048),roof(x,d-.048),trim)
        }
      }
      m?.beam(roof(x,front-.27,-.099),roof(x,back+.2,-.099),.071,.077,white)
    }
    if(!m)continue
    for(const d of [front-.21,-.55,.38,back+.16])
      m.beam(roof(a,d,-.038),roof(b,d,-.038),.065,.06,white)
    for(let j=0;j<17;j++){
      const x=mix(a,b,j/17),u=mix(a,b,(j+1)/17)
      const sheet=(t:number,d:number,h:number)=>roof(mix(x,u,t),d,h)
      for(const [s,t,h,k] of [[0,.15,.035,0],[.15,.72,0,0],[.72,.87,0,.035],[.87,1,.035,.035]]){
        const A=sheet(s,front-.474,h),B=sheet(t,front-.474,k),C=sheet(t,back+.256,k),D=sheet(s,back+.256,h)
        m.quad(A,B,C,D,h===k?0xeae7de:0xc5c0b6,105)
        m.quad(A,B,up(B,.016),up(A,.016),0xae514e,105)
      }
    }
    if(i>=4)m.beam(roof(a,front-.469,-.026),roof(b,front-.469,-.026),.037,.065,0xac5855)
  }
}

// Surveyed cast cover and drainage grilles. Stand these on the same
// sampling curve as the tiles. No extra collision layer or loose decal.
function fittings(m:Lot,a:number,b:number){
  const p=(x:number,d:number,h=.011):P=>{
    const f=section(x)
    return point(x,d/(f.r-f.l),h)
  }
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
  [-1276.8,-1,7,.99],[-1265.33,-1,5,.96],[-1250.79,-1,1,1],
  [-1234.32,-1,1,1],[-1227.95,-1,7,1.07],[-1217.02,-1,5,.92],
  [-1227.61,1,6,1.16],[-1219.31,1,4,1.13],
  [-1203.2,-1,7,.97],[-1193.84,-1,5,.87],[-1186.93,-1,7,.91],
  [-1184.3,1,5,.92],[-1177.23,1,6,.93],
  [-1164.82,1,7,1.07],[-1154.1,1,3,.92],[-1143.48,1,6,1.05],
  [-1166.77,-1,3,.957],
  [-1146.12,-1,4,.99],[-1140.62,-1,7,.93],[-1132.18,-1,9,.862],
  [-1118.45,-1,5,.98],[-1101.8,-1,4,1.01],
  [-1097.34,1,4,1.14]
]
function scooter(g:Batch,x:number,sign:number,variant:number,covered=false,inside=false){
  const f=section(x),right=sign>0,kerb=right?f.r:f.l
  const swing=(variant%7-3)*.071
  const yaw=covered?.024+swing*.42:-Math.atan((right?section(x+.5).r-section(x-.5).r:section(x+.5).l-section(x-.5).l))+swing
  const u=Math.sin(yaw)*sign,v=Math.cos(yaw)*sign
  const offset=covered?.364:(right?.88:1.08)+(variant%4)*.045
  const z=inside?galleryZ(x)+1.35+variant%3*.17:kerb-sign*offset
  const ground=(d:number)=>{
    const l=section(x+u*d),a=z+v*d
    if(inside)return forecourt(x+u*d,sat((l.l-a)/(l.l-galleryZ(x+u*d))))[1]
    return level(l,sat((a-l.l)/(l.r-l.l)))+Math.max(0,a-l.r)*.033
  }
  const rear=ground(-.502),front=ground(.502)
  const p=(w:number,d:number,h:number):P=>[x+u*d+v*w,mix(rear,front,d/1.004+.5)+h,z+v*d-u*w]
  const {m}=g
  if(!m){
    const a=p(-.184,-.559,.087),b=p(.184,-.559,.087),c=p(.184,.559,.087),d=p(-.184,.559,.087)
    for(const [l,r] of [[a,b],[b,c],[c,d],[d,a]])g.barrier(l,r,up(r,.709),up(l,.709),0x222628)
    return
  }
  const tyre=0x1c1d20,vinyl=variant%5?0x272629:0x4e3e34,steel=0xa3a9ac
  const tints=[0x30353c,0x37424d,0xe7e7df,0x385365,0xeeeae8,0x768582,0x242529,0xceccba,0x1f252c,0xc58c78,0x72a8ab,0x888a8b]
  const paint=Math.abs(x+1250.79)<.02?0xe6c463:x> -1167&&x< -1164&&sign<0?(x< -1165.4?0xe9c44b:0x69c2ce):tints[variant%tints.length]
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
function parked(g:Batch,a:number,b:number){
  for(const [x,side,n,w] of rows){
    for(let i=0;i<n;i++){
      const u=x+i*w+.091*Math.sin(i*4.37)
      if(u<a||u>=b)continue
      scooter(g,u,side,Math.trunc(-100*x)+7*i)
    }
  }
  if(a<canopy[0]&&b>canopy[1]){
    for(let j=0;j<6;j++)for(let i=0;i<3;i++){
      if(j===2&&i===1||j===4&&i===0)continue
      scooter(g,mix(canopy[0],canopy[1],(j+(i+.51)/3)/6),1,19*j+5*i,true)
    }
  }
}

// At 11:22–11:24 a short bank of mint lockers stands on the
// far side of the kerb, clear of the opening to the upper stair.
function lockers(g:Batch){
  const {m}=g
  const p=(u:number,h:number,d=0):P=>[-1104.72+u,-.173+h,-279.527+.017*u+d]
  const width=1.583,depth=.752
  if(!m){
    const a=p(-width,-.104),b=p(width,-.104),c=p(width,-.104,depth),d=p(-width,-.104,depth)
    for(const [l,r] of [[a,b],[b,c],[c,d],[d,a]])g.barrier(l,r,up(r,1.815),up(l,1.815),0xb8d7cb)
    return
  }
  m.beam(p(-width,.763,.376),p(width,.763,.376),depth,1.857,0xdedcd3)
  m.beam(p(-width-.024,1.695,.376),p(width+.024,1.695,.376),.782,.042,0xe8e5de)
  const plate=(x:number,y:number,w:number,h:number,ink:number,d:number)=>{
    m.quad(p(x,y,d),p(x+w,y,d),p(x+w,y+h,d),p(x,y+h,d),ink,105)
  }
  plate(-width,.058,2*width,1.409,0x326456,-.009)
  for(let j=0;j<8;j++){
    const a=-width+.014+j*width/4
    plate(a+.038,1.486,.293,.171,0x293b39,-.014)
    plate(a+.062,1.521,.096,.093,0x7d9279,-.018)
    plate(a+.271,1.503,.039,.119,0xbeccba,-.019)
    for(let k=0;k<3;k++)for(let i=0;i<3;i++)
      plate(a+.174+i*.031,1.516+k*.036,.02,.02,0x8cc28a,-.017)
    for(let i=0;i<4;i++){
      const h=.071+.349*i
      plate(a,h,.368,.334,j%3===0?0xc9e1d9:0xa9d2c4,-.016)
      plate(a+.031,h+.244,.133,.027,0xf1f1e8,-.019)
      plate(a+.316,h+.14,.019,.059,0x768c85,-.021)
    }
  }
}
// The shrubs are on the parcel verge and inside corner. Their roots
// use the installed island, which sits above the soil raster.
function bendPlants(s:SurfaceData,m:Lot){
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

type Write=(m:Lot,text:string,at:(u:number,v:number)=>P,ink:number,vertical?:boolean)=>void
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

// Rear service bins and the small white-and-green parking sign. Both
// sit outside the mapped through path. Keep the three door cuts clear.
function bin(g:Batch,x:number,twin:boolean){
  const at=(u:number,y:number,d:number):P=>{
    const q=section(x+u)
    return point(x+u,(d+.418)/(q.r-q.l),y)
  }
  const half=twin?.54:.303,h=twin?.879:1.087
  const {m}=g
  if(!m){
    const a=at(-half,.01,-.248),b=at(half,.01,-.248),c=at(half,.01,.256),d=at(-half,.01,.256)
    for(const [p,q] of [[a,b],[b,c],[c,d],[d,a]])g.barrier(p,q,up(q,h),up(p,h),0x2f373a)
    return
  }
  const shade=twin?0x24313c:0x343b3d
  m.beam(at(-half,.51,0),at(half,.51,0),.487,twin?.72:.846,shade)
  m.beam(at(-half-.021,h-.075,0),at(half+.021,h-.075,0),.561,.073,0x434e4d)
  m.beam(at(-half-.028,h-.014,0),at(half+.028,h-.014,0),.542,.046,twin?0xa7aeac:0x394245)
  m.pipe(at(-half,.118,-.183),at(half,.118,-.183),.019,0x172022,5)
  for(const sign of [-1,1]){
    m.pipe(at(sign*(half-.054),.11,-.175),at(sign*(half+.012),.11,-.175),.106,0x1e2327,9,true)
    if(twin){
      m.beam(at(.096*sign,.586,.249),at(.435*sign,.586,.249),.028,.122,0x10171c)
      m.beam(at(.146*sign,.341,.251),at(.382*sign,.341,.251),.019,.015,0x8b9ba4)
    }else{
      m.beam(at(.172*sign,h-.041,.274),at(.246*sign,h-.041,.274),.068,.118,0x232c2e)
    }
  }
  if(twin)m.pipe(at(0,.197,.249),at(0,.798,.249),.013,0x737d7f,5)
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
  if(red)write?.(m,'元旦快乐',(u,v)=>at(-1.789+u*.43,1.568-.442*v,-.081),0xf8ecd0)
  else panel(-1.987,-.114,1.485,1.603,-.07,0xd7a99e)
  const roof=(u:number,t:number,h=0)=>at(u,2.397+.053*Math.sin(t*3.14)-.196*(1-t)**2+h,mix(.34,-1.076,t))
  for(let i=0;i<7;i++){
    const a=i/7,b=(i+1)/7
    m.quad(roof(-2.457,a),roof(2.457,a),roof(2.457,b),roof(-2.457,b),0xb2b2a8)
    for(const u of [-2.403,-1.198,0,1.198,2.403])m.beam(roof(u,a,-.031),roof(u,b,-.031),.035,.053,0x7b7f7b)
  }
  m.beam(roof(-2.461,1),roof(2.461,1),.051,.067,border)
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
    if(n===2)bin(g,-1243.27,true)
    if(n===4){notice(g,-1182.9,false,write);notice(g,-1164.72,true,write)}
    if(n===5){
      lockers(g)
      for(let j=0;j<6;j++)bin(g,-1123.71+j*.718,false)
    }
    const stops=new Set([a,b])
    if(n===5){
      for(const [x] of gallery)stops.add(x)
      for(const [x,count] of [[-1139.69,6],[-1132.58,6],[-1124.7,5],[-1117.24,4]]){
        for(let i=0;i<count;i++)scooter(g,x+.857*i+.071*Math.sin(i*2.8),-1,Math.floor(-x)+7*i,false,true)
      }
    }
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
      if(mid>galleryStart&&mid<galleryEnd)galleryPaving(g,x,u)
      if(mid> -1334&&mid< -1318){
        const edge=(u:number,d:number):P=>{
          const p=point(u,0),z=p[2]-.126-d*3.94
          const h=mix(p[1]+.071,s.height(u,z)-.036,ease(d))
          return [u,Math.max(h,s.height(u,z)+.048),z]
        }
        for(let k=0;k<4;k++)g.floor(edge(x,k/4),edge(u,k/4),edge(u,(k+1)/4),edge(x,(k+1)/4),0x8ca251,4)
      }
      const cross=(mid+1331.56)%5.26
      const strip=cross>=0&&cross<.256,k=mid< -1309||mid> -1213?108:109
      fields(g,t=>point(x,t),t=>point(u,t),strip?110:k,mid> -1310&&mid< -1137,strip)
      for(const sign of [-1,1]){
        if(open(mid,sign))continue
        const side=sign<0?0:1
        kerb(g,point(x,side),point(u,side),sign)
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
  shelter(shed)
  shed.finish()
  const g=batch(lot,place,[-1076,-.5,-286],'bend','华山 3 栋 · 车棚东弯口')
  turn(s,g)
  if(g.m){warning(s,g.m,write);utilityBase(s,g.m);bendPlants(s,g.m);cornerBins(s,g.m)}
  g.finish()
  const hillside=batch(lot,place,[-1058,-1,-320],'court-bank','华山 9–11 栋 · 道路外侧草坡')
  courtBank(s,hillside)
  hillside.finish()
}
