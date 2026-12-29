// SPDX-License-Identifier: MIT
// Yangtze Road, film 05:02–05:30. These are existing survey trees.
// Coordinates in the first pair include the original activity / lane
// transplants. Retain the row IDs for picking, collisions and trunk paint.
import type {Group,Mesh} from 'three'
import type {ContactPage,SurfaceData} from './surface'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {Place} from './huashanGate'
import type {ParkedCar} from './huashanParking'
import type {Lot} from '../view/xiyuanWest'
import {approachZ} from './hs2Engineering'

// The zebra crossings on 613986267.0 and 852603769.0 are
// free-standing paint in the activity GLB. Its old 97 mm lift (47 mm
// for the centre dashes) was measured from the ground grid. The WSP
// asphalt already agrees with the wheel surface here.
const crossings=[
  [-1019,-1016,-172,-165],
  [-957,-952,-163,-156],[-928,-923,-157,-149]
]
function centreStroke(s:SurfaceData,x:number,z:number){
  const id=x< -1047.94?'852603769.0':'613986267.0'
  const road=s.roads?.meta.roads.find(r=>r[0]===id)
  if(!road||road[2]!==7.2)return false
  const line=road[4]
  for(let i=1;i<line.length;i++){
    const [a,b]=line[i-1],[u,v]=line[i]
    if(x<Math.min(a,u)||x>Math.max(a,u)||a===u)continue
    return Math.abs(z-b-(x-a)*(v-b)/(u-a))<.117
  }
  return false
}

// Apply the same vertical shift to each lamp and its collision box.
// Teaching moves the middle post in XZ before both passes.
const posts=[[-959.37,-155.88],[-1012.099,-172.941],[-1061.98,-175.94]]
// Timber apron west of the activity centre. Its visible planks and
// the hsreal-east-paving triangles use the same original ground.
const timberApron=(x:number,z:number)=>x>=-1004.1&&x<=-986.94&&z>=-181.9&&z<=-174.46
export function contact(row:ContactPage,p:Float32Array,west:WestGrade){
  const lamp=row.kind==='hsreal-lamp'
  if(!lamp&&row.kind!=='hsreal-east-paving')return
  if(row.x< -1088||row.x> -928||row.z< -192||row.z> -160)return
  for(let k=0;k<p.length;k+=3){
    const x=p[k],z=p[k+2]
    if(lamp){
      const post=posts.find(([a,b])=>Math.abs(x-a)<.32&&Math.abs(z-b)<.32)
      if(post)p[k+1]+=west.delta(post[0],post[1])
    }else if(timberApron(x,z))p[k+1]+=west.delta(x,z)
  }
}

// WSP already moves the asphalt, walk and turf by the change in the
// roadbed. The narrow inlays and footpath keep their own material.
const streetLights=[
  [-944.29,-152.7],[-963.37,-165.76],[-971.295,-158.8],[-999.13,-163.49],
  [-1028.10,-164.57],[-1050.94,-162.61],[-1051.32,-173.52],
  [-1079.57,-178.62],[-1108.16,-183.47]
]
export function drape(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  const span=32768*q,west=s.west
  if(!west||ox+span< -1112||ox-span> -918||oz+span< -196||oz-span> -134)return
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
    const paint=rgb===0xe2dfa9||rgb===0xaa947a
    if(!paint&&(!band||rgb!==0x565e5f&&rgb!==0xa9afad&&rgb!==0x868982&&rgb!==0xf3f1e8))continue
    const x=ox+p[i]*q,z=oz+p[i+2]*q
    if(x< -1112||x> -918||z< -196||z> -134)continue
    let shift=0
    if(paint){
      if(ink[j+3]!==0||Math.abs(oy+p[i+1]*q-west.survey.height(x,z))>.05)continue
      shift=west.delta(x,z)
    }else{
      const base=streetLights.find(([a,b])=>Math.abs(x-a)<1.7&&Math.abs(z-b)<2.2)
      if(base)shift=west.delta(base[0],base[1])
    }
    const y=p[i+1]+Math.round(shift/q)
    if(y>=-32768&&y<=32767)p[i+1]=y
  }
}

const fitted=new WeakSet<Mesh['geometry']>()
export function meshes(root:Group,grade:WestGrade){
  const s=grade.surface
  root.traverse(o=>{
    const node=o as Mesh
    const agro=o.name==='hsagro-road_mesh-0'
    if(!node.isMesh)return
    const lamp=o.name==='hsactivity-lamp-0',timber=o.name==='hsactivity-614119144-2'
    if(!lamp&&!timber&&!agro&&o.name!=='hsactivity-road_mesh-0'&&o.name!=='hslane-road_mesh-0')return
    const g=node.geometry,p=g.getAttribute('position'),c=g.getAttribute('color')
    if(!p||!c||fitted.has(g))return
    fitted.add(g)
    let changed=false
    const remove=new Set<number>()
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i)
      if(x< -1122||x> -920||z< -186||z> -116)continue
      const rgb=Math.round(c.getX(i)*255)<<16|Math.round(c.getY(i)*255)<<8|Math.round(c.getZ(i)*255)
      if(lamp||timber){
        if(lamp){
          const base=posts.find(([a,b])=>Math.abs(x-a)<.85&&Math.abs(z-b)<2.2)
          if(!base)continue
          p.setY(i,p.getY(i)+grade.delta(base[0],base[1]))
        }else{
          if(!timberApron(x,z)||rgb!==0x766146&&rgb!==0x8a7c67)continue
          p.setY(i,p.getY(i)+grade.delta(x,z))
        }
        changed=true
        continue
      }
      // The transverse bar at No. 7 is already seated by Teaching.
      // Keep the signed lift of unmodified edge paint and zebra bars.
      if((rgb===0xb1ad90||rgb===0xd99732)&&x> -1112&&z< -134){
        const lift=p.getY(i)-grade.survey.height(x,z)
        if(Math.abs(lift-.019)<.002||Math.abs(lift-.047)<.002||Math.abs(lift-.097)<.002){
          p.setY(i,p.getY(i)+grade.delta(x,z))
          changed=true
        }
      }
      if(x> -923)continue
      // Keep the long white edge strokes. The stock yellow paint
      // continues through the opening and up both sides of the Y.
      if(rgb===0xd99732&&((x< -1051&&x> -1103&&z> -180&&z< -159)||
         (agro&&x< -1071&&x> -1115&&z>=-159&&z< -116))){
        remove.add(i)
        continue
      }
      if(z< -182||z> -149)continue
      // f0622–623 place one crossing on the side street, rebuilt below.
      // The short white bars sit 97 mm above the bed. Keep the long
      // edge lines of the same colour and the crossing east of the fork.
      // The side-street bars straddle the activity/agro mesh seam.
      if(rgb===0xb1ad90&&
        ((x> -1071&&x< -1067&&z> -176&&z< -169)||
         (x> -1073&&x< -1062&&z> -167&&z< -158)||
         (x> -1056&&x< -1050&&z> -170&&z< -163))&&
        Math.abs(p.getY(i)-s.height(x,z)-.097)<.008){
        remove.add(i)
        continue
      }
      if(agro)continue
      const stripe=rgb===0xb1ad90&&o.name==='hsactivity-road_mesh-0'&&
        crossings.some(([l,r,n,b])=>x>=l&&x<=r&&z>=n&&z<=b)
      if(!stripe&&!(rgb===0xd99732&&centreStroke(s,x,z)))continue
      const h=s.height(x,z)
      if(Math.abs(p.getY(i)-h-(stripe?.097:.047))>.0011)continue
      p.setY(i,h+.009)
      changed=true
    }
    if(remove.size&&g.index){
      const idx=g.index,keep:number[]=[]
      for(let i=0;i<idx.count;i+=3){
        const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2)
        if(!remove.has(a)||!remove.has(b)||!remove.has(c))keep.push(a,b,c)
      }
      if(keep.length!==idx.count)g.setIndex(keep)
    }
    if(changed){
      p.needsUpdate=true
      g.computeBoundingBox()
      g.computeBoundingSphere()
    }
  })
}

type Lots=(pivot:P,label:string)=>Lot|undefined
type Move=[number,number,number,number,number,number]
type Row=[id:number,a:number,b:number,x:number,z:number,r:number,h:number,code:number,lift:number,wash:number]
const lane=(x:number)=>-181.72+(x+1123.63)*(x< -1123.63?1.24/64.35:10.21/60.15)

// f0557–0623. Levelled with façade uprights, W05K/G asphalt tracks
// suggest about 2.3% uphill west of the activity centre. Pin the two
// ends and the 36-1 gate apron to the survey, keeping a gentler climb.
// Each knot stores -X, ground height in metres, and dy per metre west.
const approach=[
  [920,-.25,.011],[942,.313,.022],[952,.46,.012],
  [960,.545,.007],[968,.58,.004],[1012,.734,.004],
  [1030,.825,.006],[1042,.886,.005],[1048,.922,.009],
  [1058,1.071,.021],[1068,1.285,.018],[1078,1.43,.011],
  [1090,1.52,.006],[1098,1.57,.011],[1110,1.82,.032]
]
function approachLevel(u:number){
  let i=1
  while(i<approach.length-1&&u>approach[i][0])i++
  const [a,h,m]=approach[i-1],[b,k,n]=approach[i]
  const d=b-a,t=(u-a)/d
  return h+(k-h)*t*t*(3-2*t)+d*t*(1-t)*(m*(1-t)-n*t)
}
// 613986267.0 runs west from No. 7. The last two segments continue
// on 852603769.0, whose original stations run in the other direction.
const approachAxis=(x:number)=>x> -959.77?-160.71+(x+959.77)*8.84/39.62:
  x> -977.28?-164.53+(x+977.28)*3.82/17.51:
  x> -998.78?-167.81+(x+998.78)*3.28/21.5:
  x> -1037.17?-169.24+(x+1037.17)*1.43/38.39:
  x> -1047.94?-168.56-(x+1047.94)*.68/10.77:
  x> -1063.48?-171.51+(x+1063.48)*2.95/15.54:lane(x)
const ease=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t)
export function grade(x:number,z:number,old:number){
  if(x>=-920||x<=-1110||z< -194||z> -136)return old
  const d=z-approachAxis(x)
  // Ease into the plaza before the row of stone spheres. The gate
  // parking slab and workshop sit closer to the north kerb. Spread
  // the opposite transition across the south arm beyond the crossing.
  const gate=ease((x+1036)/4)*ease((-1020-x)/4)
  const yard=ease((x+1019)/10)*ease((-945-x)/8)
  const fork=ease((-1022-x)/28)*ease((x+1089)/20)
  const drive=ease((3.9-Math.abs(x+959.77-.0729*(z+160.71)))/2.4)
  const walk=ease((x+1022)/7)*ease((-979-x)/9)
  const side=ease((-977-x)/20)
  // The raised stone at Teaching 7 starts 9.39 m from the axis.
  // Finish the blend one ground cell ahead of it. Its long edge
  // bridges a separate patch of lawn on the uphill side.
  const stone=ease((x+951)/9)*ease((-929-x)/8)
  const span=d<0?9.46+1.2*yard-3.75*gate+13.6*drive+3.8*walk:11+5*side+5*fork-3.4*stone
  const core=d<0?5.16+1.15*walk:5.24
  const weight=ease((span-Math.abs(d))/(span-core))
  const bed=old+weight*(approachLevel(-x)-old)
  // Behind the kerb the civil entrance and the recessed 36-1
  // parking bay have distinct, fixed levels.
  if(z> -174||x< -1052||x> -1016)return bed
  const door=ease((x+1052)/7)*ease((-1032-x)/6)
  const forecourt=ease((x+1036)/4)*ease((-1016-x)/9)
  const seat=old+weight*(1.01-old)
  return bed+(old-bed)*door+(seat-bed)*forecourt
}

const bank:Row[]=[
  // The nearest buttressed trunk is set by the wood shop's ramp.
  [12015,-1128.31,-186.54,-1171.648,lane(-1171.648)-6.54,8.82,13.04,1,.57,1.29],
  // f0647–52. Follow the limewash breaks past the lectern. The
  // second and third stems separate before the twin warning signs.
  [12014,-1141.85,-187.06,-1139.26,lane(-1139.26)-5.986,7.06,14.83,1,.521,1.24],
  [12012,-1149.03,-186.87,-1144.265,lane(-1144.265)-5.896,6.18,13.64,1,.506,1.32],
  [365,-1158.77,-187.07,-1148.495,lane(-1148.495)-6.44,7.69,14.81,1,.56,1.27],
  [4432,-1165.1,-187.4,-1154.937,lane(-1154.937)-6.34,7.24,13.47,1,.54,1.23],
  [12013,-1169.1,-187.25,-1161.534,lane(-1161.534)-6.22,6.91,13.93,1,.53,1.31],
  [8476,-1174.52,-187.31,-1168.244,lane(-1168.244)-6.37,8.52,14.56,1,.55,1.26]
]
const beds:Row[]=[
  [8627,-1028.1,-174.03,-1037.718,-174.511,5.93,10.61,0,.084,1.23],
  [4543,-1040.7,-162.1,-1045.795,-174.302,6.29,11.59,1,.085,1.26],
  [4545,-1055.89,-176.71,-1050.083,-174.158,5.71,11.38,1,.054,1.19],
  [476,-1071.8,-180,-1059.879,-176.304,5.86,10.35,0,-.041,1.16]
]
const press:Row[]=[
  [12135,-1080.4,-181.4,-1073.452,lane(-1073.452)-4.89,6.11,12.43,1,-.034,1.22],
  // f0629–36. The limewash breaks are visible above the ferns.
  // Keep the feet outside the 7.2 m carriageway, on the raised verge.
  [8521,-1089,-182.9,-1077.71,lane(-1077.71)-4.123,6.87,13.19,1,-.051,1.526],
  [4483,-1097.6,-184.3,-1083.188,lane(-1083.188)-4.099,6.36,11.76,1,-.05,1.415],
  [12071,-1106.1,-185.8,-1088.478,lane(-1088.478)-4.28,5.22,10.14,0,-.05,1.507],
  [4482,-1114.05,-186.07,-1094.389,lane(-1094.389)-4.133,7.17,12.06,1,-.042,1.415],
  [12069,-1117,-173.6,-1116.385,lane(-1116.385)-5.27,6.96,12.79,1,-.05,1.28]
]
const rows:Row[]=[...beds,...press,...bank,
  [537,-1014.8,-175.3,-1014.8,-175.3,4.67,11.79,0,-.046,1.13],
  [12186,-1023.5,-175.7,-1019.642,-176.698,4.86,11.18,0,-.052,1.22],
  [12188,-1024,-161.8,-1024,-161.8,5.38,12.04,0,-.044,1.16],
  [8578,-1049.2,-160.7,-1049.2,-160.7,6.29,13.8,0,-.042,1.19],
  [12133,-1057.3,-157.5,-1057.3,-157.5,6.26,12.47,0,-.047,1.17],
  // The white stem immediately left of the green fingerpost and the
  // broad banyan behind it, checked at f0619, f0620, f0622 and f0623.
  [8520,-1082.7,-167.7,-1074.182,-162.767,3.76,12.46,0,.157,1.18],
  [8577,-1079.8,-160.4,-1078.1,-158.9,4.12,12.21,0,.527,1.14],
  [12070,-1099.9,-170.7,-1089.734,-161.063,9.05,17.62,1,.781,1.22],
  [8523,-1092.3,-160.9,-1090.415,-160.363,6.79,15.67,1,.773,1.2],
  [4481,-1091.3,-169.2,-1082.51,-155.16,4.39,12.4,0,.317,1.16],
  // The original socket of 475 is in the dropped pavement. Its
  // replacement follows the slim, leaning stem in f0638–0640.
  [475,-1074.2,-166.3,-1105.49,-164.79,5.88,14.86,0,-.026,1.25],
  [419,-1111.9,-159,-1111.93,-156.14,4.78,14.5,0,-.044,1.23],
  // f0637–0641. The white root stands on the east lawn, clear of
  // the low window and outdoor unit on the end wall of Teaching 2.
  [4480,-1108.5,-172.1,-1114.278,-162.289,5.44,16.41,0,-.046,1.23],
  // The white west wing ends before the two forked banyans (05:31–33).
  // Keep both trunks between the return and the 7.2 m cross street.
  [307,-1175.39,-178.17,-1195.443,-171.988,9.65,12.81,1,-.05,1.21],
  [4381,-1181.06,-178.18,-1194.571,-165.791,8.85,12.56,1,-.05,1.26],
  [4379,-1207,-166.7,-1207,-166.7,7.42,13.65,1,-.04,1.18],
  [11953,-1205.1,-158.2,-1205.1,-158.2,7.62,14.01,0,-.046,1.19],
  [11960,-1181.8,-188.1,-1181.8,-188.1,8.86,13.12,1,-.046,1.25],
  [311,-1184.4,-188.5,-1184.4,-188.5,8.41,12.43,1,-.046,1.24],
  [4386,-1190.8,-188.9,-1190.8,-188.9,9.18,13.66,1,-.046,1.28]
]
// Green foliage on the side street in f0619–23. Keep the survey
// sockets and replace the flowering crowns only along this approach.
const sideTrees=[
  [-1086.9,-131.7,5.82,9.54],[-1102.9,-147.3,5.76,10.88],
  [-1118.3,-141.2,6.37,12.55],[-1119.8,-118.3,5.75,11.49],
  [-1092.35,-115.1,5.61,11.32],[-1098.6,-118.7,5.04,10.78]
]
export function tree(x:number,z:number):Move|undefined{
  if(x< -1085&&x> -1121&&z> -149&&z< -114)
    for(const [u,v,r,h] of sideTrees)
      if(Math.abs(x-u)<.026&&Math.abs(z-v)<.026)return [x,z,r,h,0,-.04]
  if(x< -1208||x> -1014||z< -189||z> -157)return
  for(const [,a,b,u,v,r,h,c,d] of rows)
    if(Math.abs(x-a)<.026&&Math.abs(z-b)<.026)return [u,v,r,h,c,d]
}
export function paint(s:SurfaceData,heights:Map<number,number>){
  for(const [id,,,x,z,,,,,h] of rows)
    if(Math.hypot(s.trees[6*id]-x,s.trees[6*id+2]-z)<.024)heights.set(id,h)
  if(Math.hypot(s.trees[420*6]+1132.3,s.trees[420*6+2]+187.94)<.024)heights.set(420,1.28)
}

// f0617–20: the hedge corner and the leaning stem behind the blue lamp.
// f0620–23: three slimmer stems downhill of 8520 and the east return.
// f0624–26: white collar at (-1066.97,2.29,-175.55) on the press side.
export function crowns(s:SurfaceData,trees:{p:P;radius:number;h:number;code:number;white:number}[]){
  for(const [x,z,radius,h,code,white] of [
    [-1078.82,-154.19,4.44,11.28,0,.84],[-1081.4,-150.96,4.2,10.67,0,.84],
    [-1086.23,-142.67,5.13,13.25,0,1.08],
    [-1061.8,-160.27,5.23,13.27,0,1.03],[-1061.67,-154.32,6.79,14.18,1,1.04],
    [-1103.01,-164.18,5.54,15.47,1,1.21],
    [-1066.97,-175.55,6.88,14.27,1,1.19]
  ]){
    const y=pavement(s,x,z)??s.height(x,z)
    trees.push({p:[x,y-.041,z],radius,h,code,white})
  }
  // f0625–28. Separate the curbside limewash from the slender row
  // beyond the ferns and the more distant fork over the parked bikes.
  for(const [x,z,radius,h,code] of [
    [-1068.77,-182.1,3.51,12.53,0],[-1072.15,-182.44,3.37,13.19,0],
    [-1074.01,-181.1,3.21,12.39,0],[-1072.31,-180.44,3.46,13.39,0],
    [-1066.36,-201.14,7.36,14.29,1]
  ]){
    const floor=s.levels(x,z).find(v=>v.id.startsWith('surface.hs2-teach-press-deck'))
    trees.push({p:[x,(floor?.y??s.height(x,z))-.042,z],radius,h,code,white:1.16})
  }
}

const raise=([x,y,z]:P,h:number):P=>[x,y+h,z]
type Pad={x:number;z:number;yaw:number;span:number;depth:number;grade:number;cross:number;y:number}
// The gate is recessed behind the paved apron. The wagon faces in;
// at the press the backs of the three cars face the approach (05:15–17).
function pads(s:SurfaceData):Pad[]{
  return [
    {x:-1029.782,z:-175.475,yaw:0,span:3.778,depth:2.571,grade:-.014,cross:.022,
      y:s.height(-1029.782,-174.37)+.082},
    {x:-1109.278,z:-187.276,yaw:.186,span:3.944,depth:2.784,grade:-.001,cross:-.034,
      y:s.height(-1109.278,-185.75)+.117}
  ]
}
function floor(p:Pad,f:number,r:number):P{
  const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw)
  return [p.x+cs*r-sn*f,p.y+p.grade*f+p.cross*r,p.z-sn*r-cs*f]
}
export function parking(s:SurfaceData):ParkedCar[]{
  const [gate,works]=pads(s)
  const cars=[
    [gate,0,'wagon',0x161a20,1.938,4.841,1.799,1.3605,.8025],
    [works,-2.591,'sedan',0xebeae5,1.853,5.008,1.465,1.393,.7815],
    [works,0,'fastback',0x89827f,1.837,4.838,1.438,1.36,.7735],
    [works,2.591,'wagon',0x756e66,1.938,4.841,1.799,1.3605,.8025]
  ] as const
  return cars.map(([p,d,asset,color,width,length,height,axle,w])=>{
    const [x,y,z]=floor(p,0,d),a=length*.477,b=width*.479,h=height*.887+.12
    const ring=[[a,b-.265],[a-.24,b],[-a+.24,b],[-a,b-.265],
      [-a,-b+.265],[-a+.24,-b],[a-.24,-b],[a,-b+.265]]
      .map(([u,v])=>raise(floor(p,u,v+d),-.12))
    const hull:number[]=[]
    for(let j=0;j<8;j++){
      const l=ring[j],r=ring[(j+1)%8]
      hull.push(...l,...r,...raise(r,h),...l,...raise(r,h),...raise(l,h))
    }
    return {x,y,z,asset,color,width,length,axle,w,hull,yaw:p.yaw,tilt:Math.atan(p.grade),roll:Math.atan(p.cross)}
  })
}

class Strip{
  deck:number[]=[]
  walls:number[]=[]
  constructor(readonly s:SurfaceData,readonly m?:Lot){
    if(m)m.finishKind=105
  }
  top(a:P,b:P,c:P,d:P,color:number,style=107){
    if(this.m)this.m.quad(a,b,c,d,color,style)
    else this.deck.push(...a,...b,...c,...a,...c,...d)
  }
  wall(a:P,b:P,c:P,d:P,color:number){
    if(this.m)this.m.quad(a,b,c,d,color)
    else this.walls.push(...a,...b,...c,...a,...c,...d)
  }
  ground(x:number,z:number,h=0):P{return [x,this.s.height(x,z)+h,z]}
  skirt(a:P,b:P){
    const p=this.ground(a[0],a[2],-.034),q=this.ground(b[0],b[2],-.034)
    if(Math.max(a[1]-p[1],b[1]-q[1])>.241)this.wall(a,b,q,p,0x969187)
    else this.m?.quad(a,b,q,p,0x969187)
  }
  attach(id:string,place?:Place){
    if(this.deck.length)place?.('hs2-canopy-'+id+'-deck',this.deck,true)
    if(this.walls.length)place?.('hs2-canopy-'+id+'-wall',this.walls)
  }
}
function apron(t:Strip,p:Pad){
  const n=7
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const at=(k:number,l:number)=>floor(p,p.depth*(2*k/n-1),p.span*(2*l/n-1))
    const a=at(i,j),b=at(i,j+1),c=at(i+1,j+1),d=at(i+1,j)
    t.top(a,b,c,d,(i+j*3)%4===0?0xafa99f:0xb5afa5)
    if(i===0){
      // Short dropped entrance on the west end of the forecourt.
      // Limit the crossfall where the two edges almost coincide.
      if(p.yaw!==0&&j<4){
        const toe=([x,y,z]:P):P=>{
          const edge=lane(x)-3.82
          return [x,Math.max(t.s.height(x,edge)+.043,y-.159*(edge-z)),edge]
        }
        const l=toe(a),r=toe(b)
        t.top(l,r,b,a,0xbab5ad)
        t.skirt(r,l)
        if(j===0)t.skirt(l,a)
        if(j===3)t.skirt(b,r)
      }else t.skirt(b,a)
    }
    if(i===n-1)t.skirt(d,c)
    if(j===0)t.skirt(a,d)
    if(j===n-1)t.skirt(c,b)
  }
}
function fronds(m:Lot,p:P,spread:number){
  for(let i=0;i<85;i++){
    const a=2.4*i,r=(.405+.614*m.rand())*spread
    m.plant([p[0]+r*Math.cos(a),p[1]-.018,p[2]+.723*r*Math.sin(a)],
      .223+.174*m.rand(),i%5?0:2)
  }
}
// Each tree keeps its native trunk. Short radiating ridges emerge from
// the sod, widest on the downhill side. Their toes follow the bank.
function buttresses(m:Lot,x:number,z:number,r:number,ground:(x:number,z:number)=>P){
  const root=ground(x,z)
  for(let j=0;j<7;j++){
    const a=j*.898+.41*m.rand(),c=Math.cos(a),s=Math.sin(a),w=.06+.073*m.rand()
    const at=(u:number,d:number,y:number):P=>[x+u*c-d*s,root[1]+y,z+u*s+d*c]
    const ridge=r*(.081+.02*m.rand()),tip=r*(.127+.061*m.rand())*(s>.2?1:.76)
    const lo=at(r*.024,0,.68+.33*m.rand()),mid=at(ridge,0,.216+.185*m.rand())
    const ink=j%3?0xd7d4c8:0xc6c4bb
    for(const side of [-1,1]){
      const l=at(r*.023,side*w,.083),v=at(ridge,side*w,-.173)
      const end=raise(ground(x+tip*c,z+tip*s),-.038)
      m.quad(lo,mid,v,l,ink)
      m.tri(mid,end,v,side===1?0xbab8af:ink)
    }
  }
}
// West of the last tree before the gap, the narrow path and its raised
// back edge continue down the slope (f0660–69). The surveyed bank takes
// over at d=5.06, short of the three whitewashed roots on its face.
function westVerge(t:Strip){
  const {m}=t
  const x0=-1174.213
  const point=(x:number,d:number):P=>{
    const z=approachZ(x)
    const w=Math.min(1,(x0-x)/1.38,(x+1197.49)/2.43)
    const lip=d<4.56?.051:d<5?.239:.012
    return t.ground(x,z-d,.046+w*(lip-.046))
  }
  for(let i=0;i<32;i++){
    const x=x0-.722*i,y=x-.722
    const rim=[3.735,4.506,4.567,5.06]
    for(let j=1;j<rim.length;j++){
      const a=point(x,rim[j-1]),b=point(y,rim[j-1]),c=point(y,rim[j]),d=point(x,rim[j])
      if(j===2)t.wall(a,d,c,b,0xb5a695)
      else t.top(a,d,c,b,j===1?0xbab7ac:0x77854f,j===1?107:4)
      if(j===1){
        t.skirt(a,b)
        // Centre the coping on the slab. At the easement an outboard
        // half-width used to project over the gutter beside the stripe.
        m?.beam(point(x,3.794),point(y,3.794),.107,.048,0xc3c2ba)
      }
      if(j===3)m?.beam(a,b,.127,.051,0xb5afa0)
    }
  }
  if(!m)return
  // The low spreading fork at the return and the tall fork across
  // the road separate in f0663–68. Keep the existing trunk sockets.
  for(const id of [307,4381,11960,311,4386,12015,8476,12011]){
    const i=6*id,x=t.s.trees[i],y=t.s.trees[i+1],z=t.s.trees[i+2]
    if(!(x< -1167&&x> -1197&&z< -163&&z> -190))continue
    const low=id===307||id===4381||id===12011
    if(id!==12015&&id!==8476)buttresses(m,x,z,7.8,(u,v)=>t.ground(u,v,.016))
    for(let k=0;k<(low?7:4);k++){
      // The low fork beside the west wall spreads over the lawn and
      // the footpath, away from the window returns (f0658–63).
      const a=id===12011?1.64+k*.486:k*2.4+id*.327,dx=Math.cos(a),dz=Math.sin(a)
      const p=(r:number,h:number):P=>[x+r*dx,y+h,z+r*dz]
      const r=.32+.16*m.rand(),joint=p(r+.03,1.24)
      const fork=p(r+.09,low?1.86:3.41),elbow=p(low?2.68:1.84,low?3.25:5.72)
      m.pipe(p(r+.17,-.36),joint,.168,0xd5d4c6,7,true)
      m.pipe(joint,fork,.154,0x51463d,7,true)
      m.pipe(fork,elbow,.141,0x4b403a,7,true)
      m.pipe(elbow,p(4.22,low?5.34:7.88),.099,0x4b4038,6)
    }
  }
}
function earthwork(t:Strip){
  const {m}=t
  const x0=-1174.213,x1=-1137.167
  const dist=[3.735,4.506,4.567,6.572,7.472,8.698],lift=[.126,.135,.347,.666,.607,.043]
  const level=(x:number,d:number)=>{
    const w=Math.max(0,Math.min(1,(x-x0)/2.46,(x1-x)/2.094))
    let j=1
    while(j<dist.length-1&&d>dist[j])j++
    const f=(d-dist[j-1])/(dist[j]-dist[j-1])
    const h=lift[j-1]+(lift[j]-lift[j-1])*f
    return t.ground(x,lane(x)-d,.046+w*(h-.046))
  }
  for(let i=0;i<64;i++){
    const a=x0+(x1-x0)*i/64,b=x0+(x1-x0)*(i+1)/64
    for(let j=1;j<dist.length;j++){
      const d=dist[j-1],e=dist[j]
      const l=level(a,d),r=level(b,d),q=level(b,e),p=level(a,e)
      if(j===2)t.wall(l,r,q,p,0xb4a592)
      else t.top(l,r,q,p,j===1?0xbeb7a8:0x7e8a4c,j===1?107:4)
      if(j===1){
        t.skirt(r,l)
        // The first coping meets the inset end of the west walk.
        m?.beam(i===0?level(a,3.794):l,r,.118,.037,0xd1cdbd)
        m?.beam(p,q,.079,.052,0xb8ac98)
      }
      if(j===5)t.skirt(p,q)
      if(i===0)t.skirt(l,p)
      if(i===63)t.skirt(q,r)
      if(m&&j>=3)for(let k=0;k<(j===3?7:3);k++)
        m.plant(level(a+(b-a)*m.rand(),d+(e-d)*m.rand()),.081+.11*m.rand(),k%4?0:1)
    }
  }
  if(!m)return
  for(const [,,,x,z,r] of bank)
    buttresses(m,x,z,r,(u,v)=>level(u,lane(u)-v))
  // The foreground trunk is seated by Teaching on its own ramp bank.
  // Keep the raised toes entirely outside the stair approach.
  const k=420*6,trees=t.s.trees
  if(Math.hypot(trees[k]+1132.3,trees[k+2]+187.94)<.024){
    const x=trees[k],z=trees[k+2]
    // The stem straddles the break between the grass and the steeper
    // ramp shoulder. Stop the downhill roots short of the lectern.
    const base=(u:number,v:number):P=>{
      const dx=u-x,dz=v-z
      const rise=Math.max(.022*dx-.107*dz-.094,.4*dx-.395*dz)
      return [u,2.842+rise,v]
    }
    buttresses(m,x,z,3.72,base)
  }
  // The two small yellow triangles are on one post below the tree
  // line. Their faces turn toward approaching traffic.
  const x=-1143.93,base=level(x,4.957)
  const at=(u:number,y:number,d=0):P=>[x+.237*u+.972*d,base[1]+y,base[2]-.972*u+.237*d]
  m.pipe(at(0,-.085),at(0,2.716),.036,0x9f9f95,8)
  m.quad(at(-.38,1.602,.052),at(.38,1.602,.052),at(.38,2.705,.052),at(-.38,2.705,.052),0xe1aa20)
  for(const y of [1.69,2.189]){
    m.tri(at(-.292,y,.061),at(.292,y,.061),at(0,y+.442,.061),0x322b19)
    m.tri(at(-.219,y+.042,.067),at(.219,y+.042,.067),at(0,y+.368,.067),0xefba31)
    const dash=(a:number,b:number,u:number,v:number)=>
      m.pipe(at(a,y+b,.081),at(u,y+v,.081),.013,0x302e20,5)
    if(y>2){
      dash(-.145,.095,-.084,.095)
      m.tri(at(-.101,y+.084,.081),at(.101,y+.084,.081),at(0,y+.184,.081),0x302e20)
      dash(.084,.095,.145,.095)
    }else{
      for(const k of [-1,1]){
        const x=k*.045
        dash(x,.208,x,.237)
        dash(x,.149,x,.198)
        dash(x-.043,.129,x,.191)
        dash(x,.191,x+.044,.154)
        dash(x-.042,.079,x,.154)
        dash(x,.154,x+.031,.081)
      }
    }
  }
}

// The wall starts at the return carrying the 36-1 roundel in Teaching.
// The metal leaves are closed in all three views. The side wall ends
// before the older tree in the grass by the white gable.
function gate(t:Strip){
  const {m}=t
  const at=(u:number,y:number,d=0):P=>[-1032.63+.98891*u+.14854*d,y,-178.51-.14854*u+.98891*d]
  const post=2.696,l=3.109,r=6.228,corner=12.197,back=-8.32
  const start=m?r:post
  t.wall(at(start,.277),at(corner,.277),at(corner,3.592),at(start,3.592),0xb27563)
  t.wall(at(corner,.277),at(corner,.277,back),at(corner,3.592,back),at(corner,3.592),0xa46959)
  if(!m)return
  const panel=(a:number,b:number,y:number,h:number,d:number,color:number)=>
    m.quad(at(a,y,d),at(b,y,d),at(b,h,d),at(a,h,d),color)
  const bar=(a:number,b:number,y:number,d:number,w:number,h:number,color:number)=>
    m.beam(at(a,y,d),at(b,y,d),w,h,color)
  for(const [a,b]of [[post,l],[r,r+.336]]){
    bar(a,b,2.153,0,.496,2.989,a===post?0xc4c3b8:0x8d8175)
    bar(a-.018,b+.018,3.692,0,.547,.098,0xaaa99d)
    if(a===post)for(let i=1;i<5;i++){
      const u=a+i*(b-a)/5
      panel(u,u+.009,1.028,3.623,.255,0x817d76)
    }
  }
  // Recessed, open-work steel leaves. The contact plane spans only
  // the existing closed boundary. The thin rails share this plane.
  const silver=0xadaea3
  for(let i=0;i<=22;i++){
    const u=l+(r-l)*i/22
    m.pipe(at(u,.853,.021),at(u,i%2?3.312:3.477,.021),i%11?.014:.031,silver,6)
  }
  for(const y of [1.06,2.092,3.207,3.437])bar(l,r,y,.019,.06,.053,silver)
  for(let j=0;j<9;j++){
    const center=l+(r-l)*(j+.5)/9
    const loop=(k:number)=>at(center+.087*Math.cos(k*Math.PI/4),3.323+.087*Math.sin(k*Math.PI/4),.039)
    for(let k=0;k<8;k++)m.pipe(loop(k),loop(k+1),.009,0x999b95,4)
  }
  bar(post-.119,post-.071,3.899,.264,.117,.339,0x4c483d)
  m.pipe(at(post-.098,4.019,.264),at(post-.247,4.521,1.173),.033,0x554f46,7)
  m.pipe(at(post-.247,4.521,1.127),at(post-.312,4.647,1.669),.134,0x7a7971,8,true)
  m.pipe(at(post-.249,4.451,1.194),at(post-.309,4.555,1.628),.102,0xe1daca,8,true)
  const front=r+.336
  bar(front,corner,3.638,0,.478,.139,0x565753)
  m.beam(at(corner,3.638),at(corner,3.638,back),.431,.132,0x59615c)
  for(let k=0;k<19;k++){
    const y=.916+k*.14
    panel(front,corner,y,y+.011,.012,0x946155)
    for(let a=front+.032+.2*(k%2);a<corner-.376;a+=.41){
      const v=m.rand()
      if(v<.46)panel(a,a+.373,y+.021,y+.131,.016,v<.139?0xc99580:v<.243?0xb48070:0xa36b61)
    }
    for(let d=back+.17*(k%2);d<-.383;d+=.41)
      if(m.rand()<.378)m.quad(at(corner+.012,y+.01,d),at(corner+.012,y+.01,d+.372),
        at(corner+.012,y+.13,d+.372),at(corner+.012,y+.13,d),m.rand()<.3?0xc18a77:0x995e51)
  }
  for(let k=0;k<4;k++){
    const u=front+.224+.531*k
    panel(u,u+.522,2.112,2.975,.039,0x337887)
    panel(u+.018,u+.501,2.864,2.887,.048,0xb4cdd0)
    for(let j=0;j<8;j++)panel(u+.027,u+.488-.086*m.rand(),2.197+.074*j,2.207+.074*j,.048,0x80a5ab)
  }
}
function frontGarden(t:Strip){
  const {m}=t
  if(!m)return
  for(const [,,,x,z]of beds)
    fronds(m,t.ground(x,z,x> -1051?.151:.017),x> -1051?.876:.961)
  for(const [a,b]of [[-17.43,-11.335],[-6.124,-.157]]){
    const point=(u:number,d:number)=>t.ground(-1032.63+.98891*u+.14854*d,-178.51-.14854*u+.98891*d)
    for(let j=0;j<14;j++){
      const u=a+(b-a)*j/14,v=a+(b-a)*(j+1)/14
      m.beam(raise(point(u,1.072),.102),raise(point(v,1.072),.102),.099,.217,0xaba393)
      if(j%2===0)continue
      const p=point(u,.79),top=raise(p,.896+.697*m.rand())
      m.pipe(p,top,.022,0x554439,5)
      for(let k=0;k<6;k++){
        const tip:P=[top[0]+.611*(m.rand()-.5),top[1]+.49*(m.rand()-.35),top[2]+.319*m.rand()]
        m.pipe(raise(top,-.433),tip,.012,0x59493c,4)
        m.plant(tip,.332+.146*m.rand(),k%3?3:2)
      }
    }
  }
}
function verge(t:Strip){
  const {m}=t
  if(!m)return
  for(const [,,,x,z,,,,lift] of press)fronds(m,t.ground(x,z,Math.max(.019,lift+.07)),1.09)
  for(let i=0;i<681;i++){
    const x=-1104.24+31.617*m.rand(),z=lane(x)-4.102-1.413*m.rand()
    m.plant(t.ground(x,z),.216+.181*m.rand(),i%5?0:2)
  }
  const [,,,x,z]=press[4]
  const tip=raise(t.ground(x,z),1.749)
  for(const side of [-1,1])m.pipe(t.ground(x+.643*side,z+.281),[x+side*.185,tip[1],z+.364],.034,0x245349,7)
  m.pipe([x-.311,tip[1],z+.364],[x+.311,tip[1],z+.364],.032,0x364635)
}
// W05G, f0619–623. The crossing is on the south branch only.
// f0621 was withheld from the curb, lamp and sign triangulations.
function forkWalk(t:Strip){
  const {m}=t
  const fade=(s:number)=>Math.min(1,Math.max(0,s))
  const lerp=(a:number,b:number,u:number)=>a+(b-a)*u
  // The crown rises towards the white sign, then falls away to the old
  // surface by the press. Blend the two verges back into the ground.
  const edge=(x:number)=>{
    if(x> -1062.5)return -165.16+.15*(x+1062.5)
    if(x>=-1073.1)return -165.16
    if(x<=-1078.3)return lerp(-169.112+.17*(x+1078.3),lane(x)+3.818,fade((-1095-x)/20))
    const u=(-1073.1-x)/5.2
    // Follow the rising ramp, easing into the .17 tangent past the post.
    return -165.16-3.952*u*(1.29+.196*u-.486*u*u)
  }
  const centre=(x:number)=>lane(x)+.894*fade((x+1101)/21)*fade((-x-1051)/14)
  // Near ends of the bars in f0622/23. Their line descends 32 mm
  // per bay toward the blue lamp and runs obliquely across the mouth.
  const crossingZ=(x:number)=>-166.347+.167*(x+1064.113)
  // The verge bends in front of 8520 before straightening downhill.
  // Keep its lower rim and the edge of the carriageway on one curve.
  const swell=(r:number)=>.664*fade(r/2.386)*fade((10.263-r)/5.083)
  const rim=(z:number)=>-1073.1-.321*(z+165.16)+swell(z+165.08)
  const at=(x:number,z:number,h=0):P=>{
    const g=t.s.height(x,z),side=z-centre(x)
    const factor=fade((-x-1051)/8)*fade((x+1102)/16)*
      fade((side+5.67)/1.66)*fade((-154-z)/10.5)
    const crown=Math.min(.734-(x+1056)*.032,1.436+(x+1078)*.006)
    const dz=z-crossingZ(x)
    const lip=fade((-1061.74-x)/2.18)*fade((x+1076.48)/3.42)
    const shoulder=.144*lip*fade((dz+4.86)/4.46)*fade((4.06-dz)/3.67)
    const crest=.167*fade((-1064.8-x)/4.98)*fade((x+1079.3)/6.53)*fade(1-Math.abs(side)/4.31)
    // The last strip under the ferns straddles a terrain diagonal.
    // Keep the paved seat of tree 8521 clear of that diagonal while
    // the outer edge still runs out flush at side = -5.67.
    const verge=.012*fade((-side-4.26)/.47)
    const top=lerp(g,Math.max(g+.021+verge,crown+Math.max(shoulder,crest)),factor)
    // The gutter falls away from the raised bars. Blend to the original
    // branch grade before the join, leaving the main road untouched.
    const gutter=.12*fade((z+164.68)/2.38)*fade((-154.13-z)/3.42)*fade((rim(z)+4.18-x)/3.49)
    return [x,Math.max(g,top-gutter)+h,z]
  }
  // The same vertices supply the wheel surface and the visible pavement.
  const road=(point:(i:number,j:number)=>P,n:number,w:number)=>{
    for(let i=0;i<n;i++)for(let j=0;j<w;j++){
      const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1)
      t.top(a,b,c,d,0x55585a,107)
    }
  }
  const xs=[-1051,-1059,-1062.5,-1073.1,-1078.3,-1088,-1102]
  for(let i=1;i<xs.length;i++){
    const n=Math.ceil(xs[i-1]-xs[i])
    road((k,j)=>{
      const x=lerp(xs[i-1],xs[i],k/n)
      return at(x,lerp(centre(x)-5.67,edge(x),j/12))
    },n,12)
  }
  // Measured tangent at the south mouth turns 76 degrees away from
  // the westbound lane. The kerb-to-kerb span narrows beyond the bars.
  const side=(s:number,u:number)=>lerp(-1062.5-.467*s,rim(-165.16+s),u)
  road((i,j)=>at(side(i*.465,1-j/16),-165.16+i*.465),24,16)
  if(m){
    const mark=(x:number,z:number)=>at(x,z,.013)
    for(let i=0;i<10;i++){
      const x=-1064.113-i*.962
      const stripe=(dx:number,dz:number)=>mark(x+dx-.188*dz,crossingZ(x+dx)+dz)
      // Subdivide over the rounded shoulder so the paint stays on the
      // asphalt where the road and the branch use different triangles.
      for(let j=0;j<(i===9?4:6);j++){
        const a=j*.48,c=a+.48
        m.quad(stripe(.249,a),stripe(-.249,a),stripe(-.249,c),stripe(.249,c),0xb9bab3,105)
      }
    }
    // The paint in f0620/21 and f0623/24 is pale and interrupted at
    // the mouth. Match each visible end independently of the centreline.
    for(const [x,z,X,Z] of [
      [-1060.76,-170.25,-1065.25,-170.58],[-1069.67,-171.54,-1073.37,-172.10]
    ]){
      const line=(i:number,d:number)=>mark(lerp(x,X,i/10),lerp(z,Z,i/10)+d)
      for(let i=0;i<10;i++)
        m.quad(line(i,-.059),line(i+1,-.059),line(i+1,.059),line(i,.059),0xbdb7a3,105)
    }
    // f0624: the white edge continues downhill past the fern bed.
    const edgeLine=(x:number,d:number)=>mark(x,centre(x)-3.351+d)
    for(let i=0;i<45;i++){
      const x=-1059-i*.87,y=x-.87
      m.quad(edgeLine(x,-.054),edgeLine(y,-.054),edgeLine(y,.054),edgeLine(x,.054),0xd7d8d0,105)
    }
  }
  const panel=(a:P,b:P,c:P,d:P,color:number)=>{
    t.top(a,b,c,d,color)
    t.skirt(a,b)
    t.skirt(d,c)
    m?.beam(raise(a,.003),raise(b,.003),.104,.014,0xc7c9c4)
    m?.beam(raise(a,.005),raise(d,.005),.01,.008,0x9c9c97)
  }
  // Blue-foot lamp on the round return, brick paving beyond the drain.
  const corner=(u:number,back:boolean)=>{
    const r=back?1.641:3.854,a=.152-1.324*u
    const x=-1060.262+r*Math.sin(a),z=-162.278-r*Math.cos(a)
    return at(x,z,back?.19:.164)
  }
  const mixCorner=(u:number,d:number):P=>{
    const p=corner(u,false),q=corner(u,true)
    return [lerp(p[0],q[0],d),lerp(p[1],q[1],d),lerp(p[2],q[2],d)]
  }
  // The walk in f0617–20 runs past the lamp without a cut across the
  // paving. Carry the footway, inner kerb and grass into the same turn.
  const approach=(s:number,d:number):P=>{
    const p=mixCorner(0,d)
    return at(p[0]+s,p[2]+.153*s,lerp(.164,.19,d)*fade((11.2-s)/2.4))
  }
  for(let i=0;i<16;i++){
    const a=i*.7,c=a+.7
    panel(approach(c,0),approach(a,0),approach(a,1),approach(c,1),i%2?0xb8b7b2:0xbdbcb6)
    if(m){
      for(const d of [.238,.26,.282])
        m.beam(raise(approach(a,d),.006),raise(approach(c,d),.006),.016,.012,0x878780)
      const line=(u:number,d:number)=>{
        const p=approach(u,0)
        return at(p[0]+.151*d,p[2]-.988*d,.017)
      }
      m.quad(line(a,.345),line(c,.345),line(c,.461),line(a,.461),0xe1e0d8,105)
    }
  }
  const garden=(i:number,d:number):P=>{
    const a=i<8?corner(1-i/8,true):approach((i-8)*.7,1)
    const x=a[0]-.389*d,z=a[2]+.921*d
    const native=t.s.height(x,z),lip=fade((24-i)/4)
    // Return to grade before the surveyed root of tree 12133.
    const bench=lerp(native,1.18,lip*fade((8.4-d)/4.96)*fade((-1057.74-x)/2.81))
    return [x,lerp(a[1]+.105*lip,bench,fade(d/1.62)),z]
  }
  for(let i=0;i<24;i++){
    const a=garden(i,0),b=garden(i+1,0)
    m?.beam(a,b,.103,.152,0xb8bbb2)
    for(let j=0;j<6;j++){
      const y=j*1.4,h=y+1.4
      t.top(garden(i,y),garden(i,h),garden(i+1,h),garden(i+1,y),0x708447,4)
    }
  }
  if(m)for(let i=0;i<48;i++){
    // f0618–20: the hedge stops behind the leaning whitewashed stem.
    const a=garden(7.66+i*.286,4.61+.72*m.rand())
    m.plant(a,.83+.31*m.rand(),3)
    m.plant(raise(a,.647),.721+.341*m.rand(),3)
  }
  for(let i=0;i<16;i++){
    const l=i/16,r=(i+1)/16
    panel(corner(l,false),corner(r,false),corner(r,true),corner(l,true),
      i<11?0xbcbdb9:0x9e7970)
    const stripe=(u:number,off:number)=>{
      const p=corner(u,false),a=.152-1.324*u
      return at(p[0]+off*Math.sin(a),p[2]-off*Math.cos(a),.017)
    }
    m?.quad(stripe(l,.345),stripe(r,.345),stripe(r,.461),stripe(l,.461),0xe1e0d8,105)
    if(m){
      const track=(u:number,d:number)=>raise(mixCorner(u,d),.006)
      for(const d of [.238,.26,.282])m.beam(track(l,d),track(r,d),.016,.012,0x878780)
      for(const d of [.348,.674])m.beam(track(l,d),track(r,d),.009,.006,0x989994)
    }
  }
  // Follow the tangent into the red-brick walk. The transverse drain
  // cover lies behind the lamp, short of the ribbed warning strip.
  const walk=(u:number,d:number):P=>{
    const p=mixCorner(1,d),x=p[0]-.389*u,z=p[2]+.921*u
    return at(x,z,(p[1]-at(p[0],p[2])[1])*fade((8.4-u)/2.68))
  }
  for(let i=0;i<12;i++){
    const a=i*.7,c=a+.7
    panel(walk(a,0),walk(c,0),walk(c,1),walk(a,1),i%2?0x9a756e:0xa17b72)
    if(m){
      const line=(u:number,d:number)=>{
        const p=walk(u,-d/2.213)
        return at(p[0],p[2],.017)
      }
      m.quad(line(a,.345),line(c,.345),line(c,.461),line(a,.461),0xe1e0d8,105)
      // Short, staggered courses on the red walk beyond the lamp.
      const joint=(u:number,d:number)=>raise(walk(u,d),.005)
      for(let j=0;j<4;j++){
        const u=a+j*.175
        m.beam(joint(u,0),joint(u,1),.009,.007,0x775851)
        for(let k=1-j%2*.5;k<7;k++)
          m.beam(joint(u,k/7),joint(u+.175,k/7),.009,.007,0x785b54)
      }
    }
  }
  if(m){
    const grate=(a:number,d:number)=>raise(mixCorner(a,d),.014)
    const hub=grate(.724,.501)
    const rim=(i:number,r:number)=>{
      const a=i*Math.PI/12
      return grate(.724+r*.281*Math.cos(a),.501+r*.452*Math.sin(a))
    }
    for(let i=0;i<24;i++){
      m.tri(hub,rim(i,.336),rim(i+1,.336),0x555653)
      m.quad(rim(i,.336),rim(i,.374),rim(i+1,.374),rim(i+1,.336),0x898983)
    }
    m.quad(grate(.652,.747),grate(.839,.747),grate(.839,.961),grate(.652,.961),0x545551)
    for(let i=0;i<9;i++){
      const a=.663+.02*i
      m.beam(grate(a,.747),grate(a,.961),.022,.018,0xb2b1a8)
    }
  }
  // Granite return, low corner (-1073.1,-165.16), high corner
  // (-1078.6,-165.1). The ramp falls to the dropped end by the crossing.
  const eastEnd=-1121.14
  const station=(x:number,back:boolean)=>{
    const join=fade((-1093-x)/20)
    const z=back?lerp(-165.08+.172*Math.min(0,x+1078.6),lane(x)+6.118,join):edge(x)
    const u=fade((-x-1074.8)/3.54),k=u*u*(3-2*u)
    const pitch=lerp(.023+(back?.195:.105)*k,back?.146:.131,join)
    return at(x,z,pitch*fade((x-eastEnd)/2.56))
  }
  // Continue the pale paving to the corner of Teaching 2. The grass
  // follows the oblique side road at one end and rises to the banyan
  // behind the sign. The former straight strip cut across this turn.
  const bank=(x:number,r:number):P=>{
    const p=station(x,true)
    if(!r)return p
    const z=p[2]+r
    if(x===-1073.1)return at(rim(z),z,.094*fade(r/.884)*fade((13.48-r)/2.53))
    const u=x-.321*r*fade((x+1096)/21)+swell(r)*fade((x+1074.85)/.875)
    const g=t.s.height(u,z)
    const ridge=1.394+.417*fade((-1076-u)/13)
    const k=fade((u+1105)/10)*fade((-151.6-z)/6.88)*fade((13.48-r)/3.91)
    const rise=lerp(g+.014,Math.max(g+.015,ridge),k)
    return [u,lerp(p[1],rise,fade(r/3.14)),z]
  }
  const cuts=[0,.396,1.062,2.386,3.674,5.18,6.91,8.583,10.263,11.9,13.48]
  // f0622–23: the worn path enters the grass between the two rows.
  // Clip to each bank triangle to follow its slope without a second deck.
  const path=(a:P,b:P,c:P)=>{
    if(!m)return
    const offset=(p:P)=>.568*(p[0]+1074.8)+.823*(p[2]+159.1)
    let shape=[a,b,c]
    for(const side of [-1,1]){
      const clipped:P[]=[]
      for(let k=0;k<shape.length;k++){
        const v=shape[k],w=shape[(k+1)%shape.length]
        const l=side*offset(v)-.483,r=side*offset(w)-.483
        if(l<=0)clipped.push(v)
        if(l*r<0){
          const f=l/(l-r)
          clipped.push([lerp(v[0],w[0],f),lerp(v[1],w[1],f),lerp(v[2],w[2],f)])
        }
      }
      shape=clipped
    }
    for(let i=2;i<shape.length;i++)
      m.tri(raise(shape[0],.006),raise(shape[i-1],.006),raise(shape[i],.006),0x8e8974,107)
  }
  for(let i=0;i<55;i++){
    const x=-1073.1-i*.875,y=Math.max(eastEnd,x-.875)
    const a=station(x,false),b=station(y,false),c=station(y,true),d=station(x,true)
    t.top(a,b,c,d,i%2?0xbabcb9:0xbec0bc)
    const lip=(p:P)=>at(p[0],p[2],-.035)
    m?.quad(a,b,lip(b),lip(a),0xa39e94)
    m?.beam(raise(a,.012),raise(b,.012),.129,.058,0xd0d0c8)
    m?.beam(raise(d,.035),raise(c,.035),.116,.116,0xc3c5bd)
    m?.beam(raise(a,.007),raise(d,.007),.014,.013,0x938f8a)
    for(let j=1;j<cuts.length;j++){
      const q=bank(x,cuts[j-1]),r=bank(y,cuts[j-1]),s=bank(y,cuts[j]),p=bank(x,cuts[j])
      t.top(q,r,s,p,0x76834e,4)
      if(m&&j>=5&&i<=12){
        path(q,r,s)
        path(q,s,p)
      }
      if(!i){
        // In f0621–23 the pale face is one low kerb, with turf sloping
        // up behind it. The last stone runs out against the old grade.
        const toe=(v:P)=>t.ground(v[0],v[2],-.041)
        m?.quad(q,p,toe(p),toe(q),0x96968f)
        m?.beam(raise(q,-.009),raise(p,-.009),.119,.042,0xc5c6bd)
      }
      if(m&&j<=3){
        const v=m.rand(),w=m.rand(),root=bank(x-.875*v,lerp(cuts[j-1],cuts[j],w))
        m.plant(root,.102+.089*m.rand(),j%2?0:2)
      }
    }
  }
  // f0620–0623 resolve a large, white-footed banyan behind the sign.
  // The buttressed tree at the end window appears separately in
  // f0637–0642. Keep the trunks and wash seated on their own slopes.
  const banyan:P=[-1089.734,1.803,-161.063]
  const oldTree=t.ground(-1114.278,-162.289,.017)
  const pole=at(-1078.23,-168.84,.119)
  const blue=at(-1061.635,-165.53,.19)
  const green=at(-1073.68,-164.71,.109)
  const near=at(-1066.97,-175.55)
  const stem=(h:number):P=>[blue[0]+.05*h,blue[1]+h,blue[2]+.019*h]
  const sign=(h:number,dx=0,dz=0):P=>[green[0]+.026*h+dx,green[1]+h,green[2]-.009*h+dz]
  if(!m){
    for(const [root,r,h]of [[banyan,.903,4.28],[oldTree,.305,3.7],[pole,.041,2.49],
      [green,.065,2.9],[blue,.071,6.35],[near,.297,4.32]] as [P,number,number][]){
      const tip=root===blue?stem(h):root===green?sign(h):raise(root,h)
      const end=(i:number,p:P):P=>[p[0]+r*Math.cos(i*Math.PI/4),p[1],p[2]+r*Math.sin(i*Math.PI/4)]
      for(let i=0;i<8;i++){
        const a=end(i,root),b=end(i+1,root)
        t.wall(raise(a,-.126),raise(b,-.126),end(i+1,tip),end(i,tip),0x8c8479)
      }
    }
    return
  }
  buttresses(m,banyan[0],banyan[2],10.2,(x,z)=>[x,banyan[1]-.026,z])
  buttresses(m,near[0],near[2],4.73,(x,z)=>at(x,z,.008))
  // The whitewashed stems on the north side overlap in f0624–26.
  // The sloping fern bed reaches east of the press forecourt.
  for(let i=0;i<157;i++){
    const x=-1072.73+7.68*m.rand(),z=centre(x)-3.93-1.327*m.rand()
    m.plant(at(x,z),.384+.315*m.rand(),i%3?0:2)
    if(i%27===0)fronds(m,at(x,z,.016),.99)
  }
  for(const d of [-1,1]){
    const low:P=[near[0]+d*.17,near[1]-.048,near[2]]
    const collar:P=[near[0]+d*.148,near[1]+1.31,near[2]-.021]
    const fork:P=[near[0]+d*.268,near[1]+3.49,near[2]+d*.163]
    m.pipe(low,collar,.176,0xd3d2c5,8,true)
    m.pipe(collar,fork,.163,0x493e39,9,true)
    m.pipe(fork,raise([fork[0]+d*1.208,fork[1],fork[2]+.83],2.83),.123,0x4b4039,7,true)
  }
  buttresses(m,oldTree[0],oldTree[2],8.3,(x,z)=>t.ground(x,z,.012))
  for(let i=0;i<13;i++){
    const a=i*2.4,cs=Math.cos(a),sn=Math.sin(a)
    const v=(d:number,h:number):P=>[banyan[0]+cs*d,banyan[1]+h,banyan[2]+sn*d]
    const r=.672+.354*m.rand(),w=.117+.093*m.rand()
    const collar=v(.91*r,1.086+.094*m.rand()),fork=v(.78*r,2.948+.614*m.rand())
    m.pipe(v(r,-.063),collar,w+.036,i%2?0xd1d0c3:0xc0c1b8,7,true)
    m.pipe(collar,fork,w,i%2?0x534039:0x433933,7,true)
    const arm=v(1.314+1.29*m.rand(),5.294+1.56*m.rand())
    m.pipe(fork,arm,w*.88,0x51463d,7,true)
    if(sn<0){
      // Slender aerial roots in front of the fork cast narrow shadows
      // over the flared limewashed foot, visible beside the fingerpost.
      const upper=v(1.123,3.64),knee=v(1.077,1.107)
      m.pipe(upper,knee,.054,0x4f403b,5)
      m.pipe(knee,v(1.18,-.079),.068,0xccc9bd,5)
      m.pipe(upper,arm,.079,0x493d39,6)
    }
  }
  for(const p of [oldTree,banyan])for(const side of [-1,1]){
    const x=p[0]-.986,z=p[2]+1.286*side
    fronds(m,p===banyan?[x,p[1]-.022,z]:t.ground(x,z,.028),1.083)
  }
  m.pipe(pole,raise(pole,2.49),.038,0x939791,8,true)
  m.box(raise(pole,2.174),.058,.586,.384,0xb9bbb7)
  // Independent foot, colour break and elbow tracks in f0611–22.
  // The stem leans toward the near kerb and carries a curved return.
  m.pipe(stem(-.098),blue,.126,0x686965,10,true)
  m.pipe(blue,stem(.978),.068,0x273c7c,10)
  m.pipe(stem(.978),stem(6.35),.056,0xdadcd7,10)
  m.pipe(stem(.952),stem(.978),.069,0x364d82,10,true)
  m.pipe(blue,stem(.073),.081,0x27376b,10,true)
  // In f0611–19 the head projects obliquely up the road. Its short
  // return lies in the same vertical plane as the arm.
  const pivot=stem(6.35)
  const arm=(d:number,h=.214*d):P=>[pivot[0]-.795*d,pivot[1]+h,pivot[2]-.607*d]
  m.pipe(pivot,arm(1.07),.042,0xdadcd7,8)
  const loop=(i:number)=>arm(-.296*Math.sin(i*Math.PI/12),.24*(Math.cos(i*Math.PI/12)-1))
  for(let i=0;i<12;i++)m.pipe(loop(i),loop(i+1),.051,0xd4d5d0,6)
  m.beam(arm(.885),arm(1.255),.232,.095,0xaeb4b1)
  m.beam(raise(arm(.911),-.054),raise(arm(1.232),-.054),.178,.025,0xe1e2d9)
  m.pipe(stem(5.274),stem(5.324),.078,0x8e8c83,9,true)
  m.pipe(raise(green,-.18),green,.089,0xd4d6cf,9,true)
  m.pipe(green,sign(2.9),.053,0xe6e7dc,9,true)
  for(const [dx,dz,h] of [[-.28,.53,2.68],[.29,-.51,2.39],[-.52,-.16,2.13]]){
    const tip=sign(h,dx,dz)
    m.beam(sign(h),tip,.046,.158,0x226245)
    m.beam(sign(h+.078),raise(tip,.078),.048,.013,0xdde3ce)
    m.beam(sign(h-.078),raise(tip,-.078),.048,.013,0xdde3ce)
    m.box(tip,.058,.163,.059,0xe4dfc9)
  }
}
export function build(s:SurfaceData,lot:Lots,place?:Place){
  const fork=new Strip(s,lot([-1069.76,1,-166.21],'扬子江路 · 教二东侧岔口弯脚'))
  forkWalk(fork)
  fork.attach('fork',place)
  const [entry,works]=pads(s)
  const lab=new Strip(s,lot([-1039.71,3.118,-177.71],'扬子江路 · 36-1 号楼门前树池与砖围墙'))
  apron(lab,entry)
  gate(lab)
  frontGarden(lab)
  lab.attach('lab',place)
  const print=new Strip(s,lot([-1097.76,2.817,-183.57],'扬子江路 · 印刷厂前车坪和蕨丛'))
  apron(print,works)
  verge(print)
  print.attach('print',place)
  const wood=new Strip(s,lot([-1150.828,3.378,-187.7],'扬子江路 · 木材基地白脚榕树坡'))
  earthwork(wood)
  wood.attach('wood',place)
  const west=new Strip(s,wood.m)
  westVerge(west)
  west.attach('west',place)
}
export function pavement(s:SurfaceData,x:number,z:number){
  if(x< -1175||x> -1025||z> -153||z< -192)return
  return s.levels(x,z).find(v=>v.id.startsWith('surface.hs2-canopy-')&&v.id.includes('-deck'))?.y
}
