// SPDX-License-Identifier: MIT
import {artApproach} from './hs2East'
import {inReturn,returnBlend,returnLevel,returnContacts} from './huashanReturn'
import {routeContacts,routeCorrection,routeLevel,routeTree,sections} from './hs2Route'
import {thirdWallContacts} from './hs2Dorm'
import {clinicSkin} from './hs2StreetGrade'
import {contacts as poolContacts} from './hs2Pool'
import {teachRim} from './hs2Teaching'

import {yardContacts,yardReturn,yardSkin,yardTree} from './xiyuanYard'
import {rampLamp,rampTree,rampBayContacts,rampPostContact,rampPostInk,indexRampPost} from './xiyuanRampTurn'
import {formerShore} from './huashanToe'
import {cutBack12,hallContact,hallLamp,posts,poleLevel,quayPostContact} from './huashanTwelve'
import type {StreetPost} from './streetFixtures'
import {serviceWalls} from './huashanServiceReturn'
import {basement13Contacts,basement13Fit} from './huashanThirteen'
import {cycleBay,bayContacts,liftCourt,type Rise} from './huashanCycleBay'
import {standWalls,innerLampContact} from './huashanCycleStands'
import {kitchenSideContact,westStoneLift} from './xiyuanService'
// Huashan, service road 860508658.0. Distances are game metres, (+X east,
// +Y up, +Z south). Only apply to the checked campus survey and road fit.
// No offsets are accumulated as plates are paged back in.
import type {ContactPage,ContactRow,SurfaceData} from './surface'
import {bedAt,eastArea,eastLevel,forecourtLevel,quayWeight,endWalls,forkPost,lakeLip,lakeSegments,lip,plantedBank,railLevel,shoreSection,uphill,westYard} from './huashanLake'
import {divisions,RoadRefinement,type Refinement} from './roadRefinement'
import {front14Contacts,front14Drape,front14Pavement} from './huashanFront14'
import {turnContacts} from './huashanBookTurn'
import {stopContacts} from './huashanStop'
import {stadiumContacts} from './huashanStadium'
import {gateContacts,gateLevel,nearGate} from './huashanGate'
import {sportsGrade,sportsWeight,sportsContacts} from './huashanSports'
import {avenueContacts} from './huashanAvenue'
import {walkContacts} from './huashanLakeWalk'
import {spurContacts} from './huashanSpur'
import {drapeSpur} from './huashanSpurProfile'
import {parcelGrade} from './huashanParcelGrade'
import {avenueArea,avenueGrade,benchWeight,avenuePosts,avenuePole,avenueTree,avenueTurf,indexAvenueLamps} from './huashanBench'
import {quayContacts,quaySurface} from './huashanQuay'
import {dormitoryContacts} from './huashanBalconies'
import {replaceOldFlight} from './huashanGarden'
import {eastContact,eastExtras} from './huashanEastSetback'
import {eastDrape} from './huashanEastGround'
import {hall14Grade,hall14Install,hall14Contact,hall14Drape} from './huashanFourteen'
import {setback19,drape19} from './huashanNineteen'
import {avenueIndex,avenueRetrofit} from './huashanSetback'
import {avenueWorksContacts} from './huashanMain'
import {lakesideArea,lakesideContacts,lakesideLevel,lakesideTree,lakesideShells,lakesideDrape} from './huashanLakeside'
import {northContacts} from './huashanNorthEdge'
import {lakeParking} from './huashanParking'
import {stairApron,stairGarden,stairMove} from './xiyuanStair'
import {courtWellContacts} from './xiyuanCourtWells'
import {landingPanel} from './xiyuanLanding'
import {linkStreets} from './xiyuanNavigation'
import {linkDormWalks,pedestrianFloor} from './huashanDormWalk'
import {curbContacts} from './xiyuanKerb'
import {standContacts} from './xiyuanStand'
import {approachGround,approachMask,entrySlab,treeBed,stairBankLift,paved,streetY,islandY,limit,inner,outer,apex,waterside,junctionSlabs,north} from './huashanFork'
type Attach=(row:ContactRow,page:ContactPage)=>void
export type Point=[number,number,number]
const A=-1196.63,B=-387.91
const leg=Math.hypot(5.21,90.73)
const u=5.21/leg,v=90.73/leg
const u2=1.66/Math.hypot(1.66,35.84),v2=Math.sqrt(1-u2*u2)
const ramp=(t:number)=>t<0?0:t>1?1:t
export const blend=(t:number)=>{t=ramp(t);return t*t*(3-2*t)}
export function xz(s:number,t:number):[number,number]{
  return s<leg?[A-u*s+v*t,B-v*s-u*t]:[-1201.84-u2*(s-leg)+v2*t,-478.64-v2*(s-leg)-u2*t]
}
export function station(x:number,z:number){
  const dx=x-A,dz=z-B,a=-u*dx-v*dz
  return a<leg?[a,v*dx-u*dz]:[leg-u2*(x+1201.84)-v2*(z+478.64),v2*(x+1201.84)-u2*(z+478.64)]
}
// Integrate short transitions between grades. The film fixes the change
// of slope near the transverse drain much better than absolute elevations.
// The far corner, first-floor landing and the north bridge seat are fixed.
const toe=-4.84
const bend=(s:number,start:number,length:number)=>s<start?0:s<start+length?(s-start)**2/(2*length):s-start-length/2
export function laneY(s:number){
  // Pin the upper landing and kitchen while the additional climb stays
  // on the actual service ramp, beyond the turn seen in B109–111.
  return toe+(-3.27-toe)*blend(s/57)+.007*s+.057*bend(s,1.5,6)-.049*bend(s,30,8)+.004*bend(s,87,14)
}
export const left=(s:number)=>-2.045-.26*blend((8-s)/5)-.17*blend((s-106)/12)
export const right=(s:number)=>2.025+.22*blend((10-s)/5)
const benchHeight=(s:number)=>3.62-.64*blend((s-4)/21)-.79*blend((s-25)/29)-.92*blend((s-53)/41)-.7*blend((s-89)/30)
export const stoneHeight=(s:number)=>benchHeight(s)+westStoneLift(s)
const mix=(a:number,b:number,t:number)=>a+t*(b-a)
const northRun=(x:number,z:number)=>x> -1250&&x< -1196.63&&z> -397&&z< -357&&Math.abs(.38*(x+1196.63)+.925*(z+387.91))<9.6
const inside=(x:number,z:number)=>northRun(x,z)||inReturn(x,z)||(x>-1228&&x<-1164&&z>-520&&z<-372)||eastArea(x,z)||nearGate(x,z)||lakesideArea(x,z)||avenueArea(x,z)
// Preserve the original survey's window even as the second circuit
// extends north of the checkpoint and east to Yuehan Road.
const cols=496,rows=360,x0=-1538,z0=-668
const lampPoints=[[-1204.67,-469.34],[-1203.23,-444.38],[-1190.50,-388.05],[-1201.28,-410.44],[-1219.24,-375.27]]
// A short graded landing between the anchored lower entrance and the turn.
// Its cross section blends back into the existing lake bank, never the water.
function design(x:number,z:number,old:number){
  if(avenueArea(x,z))return avenueGrade(x,z,old)
  if(lakesideArea(x,z))return lakesideLevel(x,z,old)
  if(nearGate(x,z))return gateLevel(x,z,old)
  if(inReturn(x,z))return returnLevel(x,z,eastArea(x,z)?eastLevel(x,z,old):old)
  if(eastArea(x,z))return eastLevel(x,z,old)
  const [s,t]=station(x,z)
  const a=x-A,b=z-B
  const run=a<0?.925*a-.38*b:.859*a-.512*b
  const side=a<0?-.38*a-.925*b:-.512*a-.859*b
  const flankWeight=run<0?blend((side+5.95)/2.95)*blend((9.5-side)/4.25):blend((side+7.6)/4.4)*blend((12-side)/8)
  const onTurn=blend((run+55)/5)*blend((32-run)/5)*flankWeight
  let level=old
  if(onTurn>0){
    // B091–106. The bridge and all four cars share a near-level bed.
    // Restore the old bridge datum, then rise beyond the fourth car.
    const west=-5.146-.08*blend((run+55)/18)+.071*blend((run+32)/18)+
      (toe+5.155)*blend((run+15)/15)
    const tEast=ramp(run/31)
    const east=mix(toe,-2.92,.92*tEast+.08*blend(tEast))
    const road=run<0?west:east
    // Never pad under a building or a lake-facing terrace already at grade.
    const y=side>3&&t>5?Math.min(-2.89,road+.025*(side-3)):road
    level=mix(old,y,onTurn)
  }
  if(s< -3||s>131||t<-18||t>17)return level
  const start=blend((s+2)/6),end=blend((129-s)/48)
  const y=laneY(s)
  const west=t<0
  const flank=west?blend((t+15)/8):blend((Math.max(5.9,16-.36*s)-t)/Math.max(2.45,12.55-.36*s))
  // A supported ledge on the high side. The vertical difference is taken
  // up by the stone wall. Keep the road side of the two-metre grid flat.
  const ledge=west?blend((-t-3.65)/2.65)*benchHeight(s)*.90*blend((s-3.6)/5)*blend((122-s)/10):0
  let proposal=y+ledge
  if(!west&&t>3.2)proposal=mix(proposal,Math.max(old,-2.93),blend((t-3.2)/4.2)*blend((s-3)/12))
  // The two branches diverge here. Let the through road keep its own
  // grade past the ramp mouth instead of bending it down at the rail.
  const through=blend((t-1.64)/1.22)*(1-blend((s-.54*t-2.55)/4.5))
  return mix(level,proposal,start*end*flank*(1-through))
}
const underApron=(x:number,z:number)=>x> -1146&&x< -1128.25&&z>=-410.25&&z<limit(north,x)
export class WestGrade{
  // Rebuild the published relief fans with the original terrain samples.
  // Their face order, split anchors and shared seam vertices are authored
  // together. Only after that pass may the local survey move the surface.
  readonly survey:SurfaceData
  readonly edges=new Map<ContactPage,Float32Array>()
  readonly streetWalls=new WeakMap<ContactPage,Float32Array>()
  readonly court:boolean
  readonly cycleRise:Rise
  readonly parking:ReturnType<typeof lakeParking>
  // Shared bikes by the copy shop (46–48 s) and the Hall 2 stair
  // (52–53 s). Only the revised courtyards support these bays.
  get bikeBays():{id:string;asset:string;from:Point;p:Point;pitch:number;yaw?:number}[]{
    return this.court?[
      {id:'fleet.stock.172',asset:'yellow',from:[-1131.17819,-4.75506,-337.59349],p:[-1114.88125,-4.01492,-326.68389],pitch:-.03828,yaw:1.139},
      {id:'fleet.stock.173',asset:'yellow',from:[-1132.51098,-4.77512,-337.62773],p:[-1123.34344,-4.31291,-330.16996],pitch:0.0204,yaw:-1.755},
      {id:'fleet.stock.174',asset:'blue',from:[-1136.05336,-4.83422,-338.47838],p:[-1122.58804,-4.211,-324.10818],pitch:-.01104},
      {id:'fleet.stock.175',asset:'blue',from:[-1134.78473,-4.79917,-337.7148],p:[-1123.4106,-4.2306,-324.43477],pitch:-.01128},
      {id:'fleet.stock.184',asset:'yellow',from:[-1178.96243,-4.91045,-337.63024],p:[-1125.26527,-4.27503,-325.18815],pitch:-.01752},
      {id:'fleet.stock.185',asset:'yellow',from:[-1179.81376,-4.91022,-337.62851],p:[-1126.03968,-4.29629,-325.68886],pitch:-.0166},
      {id:'fleet.stock.186',asset:'blue',from:[-1181.37962,-4.89042,-337.50198],p:[-1128.23748,-4.34664,-326.42495],pitch:-.01655},
      {id:'fleet.stock.187',asset:'yellow',from:[-1182.17236,-4.8995,-337.57928],p:[-1129.04994,-4.36795,-326.88191],pitch:-.01688},
      {id:'fleet.stock.176',asset:'blue',from:[-1153.40827,-4.94987,-339.55944],p:[-1174.78,-4.59791,-324.35],pitch:-.00522},
      {id:'fleet.stock.177',asset:'blue',from:[-1155.39565,-4.95323,-339.54777],p:[-1175.67,-4.59753,-324.27],pitch:-.00513},
      {id:'fleet.stock.178',asset:'yellow',from:[-1156.20387,-4.96201,-339.57409],p:[-1177.48,-4.5984,-324.41],pitch:-.00555},
      {id:'fleet.stock.179',asset:'yellow',from:[-1157.78859,-4.95,-339.30013],p:[-1178.31,-4.59789,-324.31],pitch:-.00539}
    ]:[]
  }
  private offsets=new Int16Array(cols*rows)
  private reshaped=new Set<number>()
  private changedCell(x:number,z:number){
    return this.reshaped.has(Math.floor((x-x0)*.5)+Math.floor((z-z0)*.5)*cols)
  }
  private previous?:RoadRefinement
  private readonly lamps:number[]
  constructor(readonly surface:SurfaceData,attach:Attach){
    const data=surface,h=data.shape
    const bed=data.layers?.roadbed
    const layers=bed?Object.create(data.layers!,{
      roadbed:{value:Object.create(bed,{grade:{value:bed.grade}})}
    }):data.layers
    this.survey=Object.create(data,{
      west:{value:undefined},layers:{value:layers},grid:{value:data.grid.slice()},
      trees:{value:data.trees.slice()},forest:{value:new Map(data.forest)},
      pages:{value:new Map(Array.from(data.pages,([k,p])=>[k,p.slice()]))}
    })
    this.court=data.layers?.fit?.file.sha256==='de5e09c3a8095a6c2f332d2a9a5c59ab8fa8ecf42392033f1197da7b01cf70ba'
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const x=x0+2*i,z=z0+2*j
      const original=x<=-1058&&z>=-554&&z<=-92&&
        (inside(x,z)||approachMask(x,z)||sportsWeight(x,z))
      if(!original&&!this.court)continue
      const k=(z-h.z)/2*data.cols+(x-h.x)/2
      const from=data.grid[k],old=from*.01
      const base=original?sportsGrade(x,z,old,x<=-1346?old:approachGround(x,z,design(x,z,old))):old
      const datum=original?Math.round(100*base):from
      const y=this.court?Math.round(100*routeLevel(data,x,z,datum*.01)):datum
      if(y===from||data.wet[k>>3]&(1<<(k&7))||data.roads?.bridge(x,z))continue
      if(y!==datum){
        const cell=cols*j+i
        this.reshaped.add(cell);this.reshaped.add(cell-1)
        this.reshaped.add(cell-cols);this.reshaped.add(cell-cols-1)
      }
      this.offsets[cols*j+i]=y-from
      data.grid[k]=y
    }
    // The old roadbed samples are corrections to the old interpolation.
    // Fade them out by the same weight as the surface beneath the bend.
    if(bed?.spec.refine&&bed.grade){
      const width=(data.cols-1)*divisions+1,step=h.step/divisions
      // On releases carrying local street amendments, retain the other
      // districts' signed corrections. Older kits have only a base bed.
      const grade=bed.grade
      const revision:Pick<RoadRefinement,'offset'>&{
        revised?:(s:SurfaceData,samples:[number,number,number][])=>{grade:RoadRefinement}
      }=grade
      const rows:Refinement[]=[],changes:[number,number,number][]=[]
      for(const [k,delta] of bed.spec.refine){
        const x=h.x+(k%width)*step,z=h.z+Math.floor(k/width)*step
        const refine=this.court&&routeCorrection(data,x,z)
        if(!refine&&!eastArea(x,z)&&!inReturn(x,z)&&!avenueArea(x,z)&&!approachMask(x,z)){
          if(!revision.revised)rows.push([k,delta])
          continue
        }
        const a=(x-h.x)/h.step,b=(z-h.z)/h.step
        const prior=grade.offset(Math.floor(b)*data.cols+Math.floor(a),a%1,b%1)
        const profile=shoreSection(x,z)
        const dy=refine?refine(x,z,prior):avenueArea(x,z)?Math.round(prior*(1-benchWeight(x,z))):
          Math.round(prior*(1-approachMask(x,z))*(1-profile.weight)*(1-quayWeight(x,z,profile.edge,profile.r))*(1-westYard(x,z))*(1-uphill(x,z).weight)*(1-returnBlend(x,z).w))
        if(revision.revised){
          if(dy!==prior)changes.push([k,prior,dy])
        }else if(dy)rows.push([k,dy])
      }
      if(this.court&&revision.revised)teachRim(data,grade,changes)
      this.previous=grade
      if(!revision.revised)bed.grade=new RoadRefinement(data,rows)
      else if(changes.length)bed.grade=revision.revised(data,changes).grade
    }
    hall14Grade(data)
    const roadRoots=new Set<number>()
    for(let k=0;k<data.trees.length;k+=6){
      const t=data.trees,x=t[k],z=t[k+2]
      // Match the original trunks at halls 11, 10, 9 and 7 to the
      // consecutive views at 24–36 s. Their forest entries move with them.
      const revised=this.court?routeTree(x,z):undefined
      const shoreTree=revised??avenueTree(x,z)??lakesideTree(x,z)??(
        Math.hypot(x+1005.9,z+430.9)<.04?[-1008.49551,-416.58478,3.45,8.16,0]:
        Math.hypot(x+1058.8,z+297.2)<.04?[-1046.618,-309.604,4.47,10.55,0]:
        Math.hypot(x+1049.4,z+313.9)<.04?[-1050.106,-316.144,4.53,9.86,0]:
        Math.hypot(x+1050.1,z+300.2)<.04?[-1057.934,-325.882,3.97,11.09,0]:
        Math.hypot(x+1030.4,z+424.9)<.04?[-1034.24,-426.93,2.08,6.21,t[k+5]]:
        Math.hypot(x+1044.18,z+433.99)<.04?[-1061.95,-435.50,4.16,12.23,t[k+5]]:
        Math.hypot(x+1018,z+317.18)<.04?[-1030.569,-321.92,2.49,4.57,t[k+5]]:
        Math.hypot(x+1037.65,z+314.8)<.04?[-1049.60,-332.72,4.17,13.3,t[k+5]]:
        Math.hypot(x+1034.60,z+317.32)<.04?[-1036.18,-304.4,3.58,9,t[k+5]]:
        Math.hypot(x+1032.22,z+287.54)<.04?[x,z,2.08,7.78,t[k+5]]:
        Math.hypot(x+1069.90,z+282.30)<.04?[-1067.2,-278.1,3.28,8.21,t[k+5]]:null)
      if(shoreTree){
        if(revised)roadRoots.add(k/6)
        const [a,b,r,h,code]=shoreTree,old=data.cell(x,z),key=data.cell(a,b)
        data.forest.set(old,(data.forest.get(old)??[]).filter(i=>i!==k))
        t[k]=a;t[k+2]=b;t[k+1]=data.height(a,b)+(revised?(revised[5]??0):-.08)
        t[k+3]=r;t[k+4]=h;t[k+5]=code
        data.forest.set(key,[...(data.forest.get(key)??[]),k])
        continue
      }
      // The original inside-corner tree now sits behind the curved footway.
      if(Math.abs(x+1318.60)<.035&&Math.abs(z+282)<.035){
        const a=-1316.49,b=-287.32,old=data.cell(x,z),key=data.cell(a,b)
        data.forest.set(old,(data.forest.get(old)??[]).filter(i=>i!==k))
        t[k]=a;t[k+2]=b;t[k+1]=data.height(a,b)-.08
        data.forest.set(key,[...(data.forest.get(key)??[]),k])
        continue
      }
      const yard=rampTree(x,z)??yardTree(x,z)
      if(yard){
        const [a,b]=yard,old=data.cell(x,z),key=data.cell(a,b)
        data.forest.set(old,(data.forest.get(old)??[]).filter(i=>i!==k))
        t[k]=a;t[k+2]=b;t[k+1]=data.height(a,b)-.08
        data.forest.set(key,[...(data.forest.get(key)??[]),k])
        continue
      }
      // This mature tree occupied the turning point of the fork. Resite
      // the existing trunk in the strip in front of No. 13, with its cell.
      if(Math.abs(x+1122)<.03&&Math.abs(z+397.5)<.03||Math.abs(x+1120.5)<.03&&Math.abs(z+398.5)<.03){
        const old=data.cell(x,z),key=data.cell(-1116.63,-398.51)
        data.forest.set(old,(data.forest.get(old)??[]).filter(i=>i!==k))
        t[k]=-1116.63;t[k+2]=-398.51;t[k+1]=plantedBank(t[k],t[k+2],data.height(t[k],t[k+2]))
        data.forest.set(key,[...(data.forest.get(key)??[]),k])
      }else if(Math.abs(x+1099.46)<.1&&Math.abs(z+406.64)<.1){
        // Keep the trunk outside No. 13's north gallery and the last
        // bicycle bay. Preserve the original setback from the wall.
        const old=data.cell(x,z),key=data.cell(-1097.52,z)
        data.forest.set(old,(data.forest.get(old)??[]).filter(i=>i!==k))
        t[k]=-1097.52;t[k+1]=data.height(t[k],z)-.125
        data.forest.set(key,[...(data.forest.get(key)??[]),k])
      }else if(Math.abs(x+1126.9)<.08&&Math.abs(z+389.9)<.08||
               Math.abs(x+1104.2)<.08&&Math.abs(z+367.3)<.08){
        // The two trunks beside the rescue ring stand beyond the railing.
        // Use the same bank section as the turf. Keep their original rows
        // and physical trunks, including the move across the tile boundary.
        const [a,y,b]=x< -1120?lip(13,.204,.83,-.20):lip(12,.643,.76,-.20)
        const old=data.cell(x,z),key=data.cell(a,b)
        data.forest.set(old,(data.forest.get(old)??[]).filter(i=>i!==k))
        t[k]=a;t[k+2]=b;t[k+1]=y
        data.forest.set(key,[...(data.forest.get(key)??[]),k])
      }else if(Math.abs(x+1160.3)<.08&&Math.abs(z+397.4)<.08||
               Math.abs(x+1175.2)<.08&&Math.abs(z+390.9)<.08){
        // These two trunks had their heels outside the lake revetment.
        const a=x< -1170?-1176.1:-1169.12
        const b=limit(waterside,a)+1.34
        const old=data.cell(x,z),key=data.cell(a,b)
        data.forest.set(old,(data.forest.get(old)??[]).filter(i=>i!==k))
        t[k]=a;t[k+2]=b;t[k+1]=streetY(data,a,b-1.34)-.36
        data.forest.set(key,[...(data.forest.get(key)??[]),k])
      }else t[k+1]+=this.delta(x,z)
    }
    data.layers?.cuts?.relocateRoadRoots(roadRoots,data.trees)
    // The two films look both ways along these rows. Resize only mapped
    // trees identifiable against the pinned lamps and corners.
    for(const [id,radius,height] of [
      [16263,5.94,12.49],[16265,6.28,13.12],[16264,5.03,11.34],
      [11965,5.58,12.53],[11966,5.51,12.95],[11969,6.34,13.4],
      [16256,5.69,12.12],[16255,5.96,11.93],[16258,5.79,12.3],
      [12080,6.38,12.53],[8535,6.22,12.7],[8534,5.23,11.2],
      [12083,6.23,13.81],[12144,5.23,11.42],[12198,3.87,8.32],
      [607,5.16,11.89],[545,6.76,14.05],[544,8.52,16.05],
      [4602,4.47,10.65],[4552,5.77,11.6]
    ]){
      const i=id*6,x=data.trees[i],z=data.trees[i+2]
      if(x< -1340||x> -938||z< -542||z> -255||data.trees[i+5]===5)continue
      data.trees[i+3]=radius;data.trees[i+4]=height
    }
    this.lamps=lampPoints.map(([x,z])=>this.delta(x,z))
    const place=(kind:string,p:number[],support=false,street?:[number,number])=>{
      const xs=p.filter((_,j)=>j%3===0),zs=p.filter((_,j)=>j%3===2)
      const x0=Math.floor(Math.min(...xs)),x1=Math.ceil(Math.max(...xs))
      const z0=Math.floor(Math.min(...zs)),z1=Math.ceil(Math.max(...zs))
      const tx=Math.floor(x0/32),tz=Math.floor(z0/32)
      const row={key:'surface.'+kind+'.'+tx+'.'+tz,x:tx*32,z:tz*32,kind,length:p.length/9,offset:0,support}
      const vertices=new Float32Array(p)
      this.edges.set(row,vertices)
      if(street)this.streetWalls.set(row,vertices.subarray(...street))
      attach([tx,tz,kind,row.length,x0,z0,x1,z1],row)
    }
    const wall=(a:number,b:number,side:(s:number)=>number,height:(s:number)=>number,id:string)=>{
      for(let start=a;start<b;start+=22){
        const end=Math.min(start+22,b),p:number[]=[]
        for(let s=start;s<end;s+=1){
          const next=Math.min(s+1,end),lo=this.p(s,side(s),-.36),hi=this.p(s,side(s),height(s))
          const ll=this.p(next,side(next),-.36),hh=this.p(next,side(next),height(next))
          p.push(...lo,...ll,...hh,...lo,...hh,...hi)
        }
        place('xiyuan-'+id+'-'+Math.round(start),p,false,[0,p.length])
      }
    }
    wall(3.55,121.2,left,s=>stoneHeight(s)+1.45,'wall')
    wall(5.6,105.4,right,()=>1.17,'rail')
    const kitchen=kitchenSideContact(xz)
    place('xiyuan-kitchen-projection',kitchen,false,[0,kitchen.length])
    const deck:number[]=[],rail:number[]=[]
    lakeSegments((i,a,b,guard)=>{
      if(i<2)return
      // The submerged corners of a 2 m grid cell cannot support the lip.
      // A separate top stops at the dry kerb, leaving lake levels alone.
      const l=lip(i,a,-1.94),r=lip(i,a),n=lip(i,b,-1.94),t=lip(i,b)
      deck.push(...l,...r,...n,...n,...r,...t)
      if(guard){
        const u=lip(i,a,0,railLevel(i,a)),v=lip(i,b,0,railLevel(i,b))
        rail.push(...r,...t,...u,...u,...t,...v)
      }
    })
    place('xiyuan-shore',deck,true)
    place('xiyuan-shore-rail',rail)
    place('xiyuan-sill',endWalls(this.court?cutBack12:0))
    if(this.court){
      serviceWalls(data,this.edges,place)
      basement13Contacts(place)
      this.cycleRise=cycleBay(data)
      quayPostContact(place)
      bayContacts(data,place)
      standWalls(place)
    }
    const bedFaces:number[]=[]
    treeBed(data,(a,b,c,d)=>bedFaces.push(...a,...b,...c,...a,...c,...d))
    place('xiyuan-grove',bedFaces,true)
    const slab:number[]=[]
    entrySlab(data,(a,b,c,d)=>slab.push(...a,...b,...c,...a,...c,...d))
    place('xiyuan-approach',slab,true)
    junctionSlabs(data,place)
    quayContacts(data,place)
    const apron:number[]=[]
    stairApron((a,b,c,d)=>apron.push(...a,...b,...c,...a,...c,...d),-2.87)
    place('xiyuan-step-apron',apron,true)
    const verge:number[]=[]
    stairGarden((a,b,c,d)=>verge.push(...a,...b,...c,...a,...c,...d))
    place('xiyuan-step-verge',verge,true)
    setback19(data,this.edges,place)
    standContacts(data,this.edges,place)
    curbContacts(data,place)
    eastExtras(data,place)
    courtWellContacts(place)
    yardContacts(this,place)
    rampBayContacts(this.surface,place)
    indexRampPost(this.surface)
    if(this.court)indexAvenueLamps(data)
    linkStreets(data)
    returnContacts(data,place)
    // The source lamp moves across the -1152 tile boundary. Index the
    // same row on the other side so physics can still find its post.
    const lampPage=data.pages.get(data.cell(-1164.45,-402.08))?.find(p=>p.key==='surface.hsreal-lamp.-37.-13')
    const next=data.pages.get(data.cell(-1148.92,-402.18))
    if(lampPage&&next&&!next.includes(lampPage))next.push(lampPage)
    this.parking=lakeParking(data,this.edges)
    if(this.court)for(const part of sections){
      if(part.parking)for(const car of part.parking(data)){
        car.slab=true
        this.parking.push(car)
      }
    }
    // The one-metre network predates these bays. In particular the
    // engineering wagon and the crossover by the No. 5 bend extend
    // into mapped lanes. Use the same chamfered sides for both
    // planning and contact, including where a car spans two tiles.
    this.parking.forEach((car,j)=>place('xiyuan-parked-'+j,car.hull,false,
      car.atCourt||car.inLane?[0,car.hull.length]:undefined))
    northContacts(data,place)
    gateContacts(place,(x,z)=>data.height(x,z))
    stadiumContacts(data,place)
    front14Contacts(data,this.edges,place)
    stopContacts(data,place,this.court)
    turnContacts(data,this.edges,place)
    parcelGrade(data,place)
    avenueContacts(data,place)
    walkContacts(data,place)
    avenueWorksContacts(data,place)
    dormitoryContacts(data,place)
    hall14Install(data,place)
    avenueIndex(data)
    lakesideShells(data,this.edges)
    if(this.court)thirdWallContacts(this.edges)
    lakesideContacts((x,z)=>data.height(x,z),place)
    spurContacts(data,this.edges,(row,p)=>this.contacts(row,p))
    replaceOldFlight(data,this.edges)
    if(this.court)routeContacts(data,(kind,points,support)=>{
      // The survey graph predates the pool corner and the angled
      // parking at Halls 4–7.
      // Reuse the same compact walls for route planning and contact.
      const street=!support&&/^hs2-outer-[1-5]-wall/.test(kind)
      place(kind,points,support,street?[0,points.length]:undefined)
    })
    linkDormWalks(data)
  }
  delta(x:number,z:number){
    if(x<=x0||z<=z0||x>=x0+2*(cols-1)||z>=z0+2*(rows-1))return 0
    const i=(x-x0)/2,j=(z-z0)/2,k=Math.floor(i)+Math.floor(j)*cols
    const a=i%1,b=j%1,d=this.offsets
    let dy=d[k]+a*(d[k+1]-d[k])+b*(d[k+cols]-d[k])+Math.max(0,a+b-1)*(d[k]-d[k+1]-d[k+cols]+d[k+cols+1])
    if(this.previous&&(eastArea(x,z)||inReturn(x,z)||avenueArea(x,z)||approachMask(x,z)||(this.court&&routeCorrection(this.surface,x,z)))){
      const {shape,cols,layers}=this.surface
      const cell=Math.floor((x-shape.x)/2)+Math.floor((z-shape.z)/2)*cols
      dy+=(layers?.roadbed?.grade?.offset(cell,a,b)??0)-this.previous.offset(cell,a,b)
    }
    return dy*.01
  }
  lamp(x:number,z:number){
    const i=lampPoints.findIndex(([u,v])=>Math.abs(x-u)<2.45&&Math.abs(z-v)<2.45)
    return i<0?0:this.lamps[i]
  }
  // Resolve only the two signed lamp bases moved by hallLamp. Their
  // contact page identities stay the same, as do all other sockets.
  postBase(lamp:StreetPost):Point|undefined{
    if(!this.court||lamp.asset!=='hslane')return
    const [x,y,z]=lamp.base
    const p=posts.find(p=>Math.round(p.x*100)===x&&Math.round(p.y*100)===y&&Math.round(p.z*100)===z)
    if(p)return [p.u*100,poleLevel(this.surface,p)*100,p.v*100]
  }
  p(s:number,t:number,h=0):Point{
    const [x,z]=xz(s,t)
    return [x,this.surface.height(x,z)+.066+h,z]
  }
  // Preserve the signed travel pack and its save compatibility. Only a
  // map with the live survey installed can replace the old landing Y.
  travelFoot(id:string,x:number,z:number){
    // The widened pool lane now covers the original grass landing at
    // the engineering side steps. Keep its surveyed XZ and face the
    // same doorway, with the sole on the finished concrete.
    if(this.court&&id==='campus.engineering')
      return this.surface.levels(x,z).find(q=>q.id.startsWith('surface.hs2-pool-drive-deck-'))?.y
    // The bank, parcel apron and top turn share the installed paving.
    if(this.court&&(id==='huashan.apron'||id==='huashan.bank'||id==='huashan.bend'))
      return this.surface.levels(x,z).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))?.y
    if(!this.court||id!=='district.westgate.inside')return
    return this.surface.levels(x,z).find(q=>q.id.startsWith('surface.hs-avenue-survey-gate.'))?.y
  }
  pavement(x:number,z:number){
    if(this.court){
      for(const part of sections){
        const y=part.pavement?.(this.surface,x,z)
        if(y!==undefined)return y
      }
      const bend=front14Pavement(this.surface,x,z)
      if(bend!==undefined)return bend
    }
    const walk=pedestrianFloor(this.surface,x,z)
    if(walk!==undefined)return walk
    // The south turn is supported by the new surface over the old bed.
    if(x> -1326.5&&x< -1317.5&&z> -355.51&&z< -342){
      const road=this.surface.levels(x,z).find(s=>s.id.startsWith('surface.huashan-stadium-verge.'))
      if(road&&road.y>this.surface.height(x,z))return road.y
    }
    const deck=quaySurface(this.surface,x,z)
    if(deck!==undefined)return deck
    if(x>=-1111&&x<=-1077&&z>=-442&&z<=-401){
      const edge=this.surface.levels(x,z).find(q=>q.id.startsWith('surface.huashan-return-'))
      if(edge)return edge.y
    }
    if(x< -1186.38||x> -1107.49||z< -414.2||z> -380||!paved(x,z))return
    if(x> -1114.5&&z>limit(inner,x))return
    return streetY(this.surface,x,z)-.003
  }
  contacts(row:ContactPage,p:Float32Array){
    if(this.court&&row.kind.startsWith('art24-')){
      const revised=artApproach(row,p)
      if(revised)return revised
    }
    if(this.court)for(const part of sections)part.contact?.(row,p,this)
    hall14Contact(row,p)
    avenuePosts(row.kind,p,this.court)
    eastContact(row,p)
    avenueRetrofit(row,p)
    if((row.kind==='building'||row.kind==='floor'||row.kind==='footing'||row.kind==='retaining'||
        row.kind==='architecture-roof-317102401')&&
       row.x>=-1216&&row.x<=-1184&&row.z>=-544&&row.z<=-480){
      for(let i=0;i<p.length;i+=3){
        const a=yardReturn(p[i],p[i+1],p[i+2])
        if(a)p.set(a,i)
      }
    }
    if(this.court){
      hallContact(row.key,p)
      basement13Fit(row.key,p)
      liftCourt(row.key,p,this.cycleRise)
      innerLampContact(row.key,p)
    }
    const lamp=row.kind==='hsreal-lamp',land=row.kind==='land'
    if(row.x>=-1184&&row.x<=-1088&&row.z>=-448&&row.z<=-384&&
       (row.kind==='floor'||row.kind==='building'||row.kind==='wall-site'||row.kind==='hsreal-east-steps'||row.kind==='retaining'||land)){
      for(let j=0;j<p.length;j+=9){
        // The low paving is shared with the entire bow. It extends
        // underneath the last step and must stay tied to the forecourt.
        if(row.kind==='floor'&&Math.max(p[j+1],p[j+4],p[j+7])< -2.852)continue
        if(row.kind==='hsreal-east-steps'&&row.z===-416&&(row.x===-1152||j<36))continue
        for(let i=j;i<j+9;i+=3){
          if((land||row.kind==='retaining')&&p[i+2]>-409.55)continue
          const [x,z]=stairMove(p[i],p[i+1],p[i+2])
          if(row.kind==='hsreal-east-steps')p[i+1]+=stairBankLift(x,z)
          p[i]=x;p[i+2]=z
        }
      }
    }
    if(row.kind==='hsreal-1113-gallery-floor'&&row.x===-1120&&row.z===-416){
      for(let i=0;i<p.length;i+=3)
        p[i+1]=this.grass(p[i],p[i+2],p[i+1])
      return p
    }
    if(row.kind==='relief-kerb'&&(row.x===-1120||row.x===-1152)&&row.z===-416){
      for(let i=0;i<p.length;i+=3){
        const x=p[i],z=p[i+2]
        // Retire the same six-metre strips as hsyard-lake-mesh.
        // Their corners straddle both kerbs of the straightened road.
        const former=x> -1125&&x< -1097.8&&z> -414&&z< -402
        p[i+1]=former?streetY(this.surface,x,z)-.235:
          paved(x,z)?streetY(this.surface,x,z)-.083:p[i+1]+this.delta(x,z)
      }
      return p
    }
    if(row.x>=-1568&&row.x<=-1312&&row.z>=-448&&row.z<=-96){
      sportsContacts(row.kind,p)
      if(this.court)p=poolContacts(row,p)
    }
    if(!lamp&&!land&&row.kind!=='wall-ground'&&row.kind!=='retaining'&&row.kind!=='wall-urban_near')return p
    if(row.x< -1376||row.x> -1080||row.z< -576||row.z> -224){
      if(this.court&&land&&row.x>=-1440&&row.x<=-544&&row.z>=-704&&row.z<=64){
        for(let j=0;j<p.length;j+=3){
          const x=p[j],z=p[j+2]
          if(this.changedCell(x,z))p[j+1]+=this.delta(x,z)
        }
      }
      return p
    }
    for(let i=0;i<p.length;i+=3){
      const x=p[i],z=p[i+2],dy=lamp?this.lamp(x,z):this.delta(x,z)
      if(row.kind==='wall-ground'&&sportsWeight(x,z))continue
      if(row.kind==='wall-urban_near'){
        const post=rampPostContact(this.surface,x,p[i+1],z)
        if(post){
          p[i]=post[0];p[i+1]=post[1];p[i+2]=post[2]
          continue
        }
      }
      if(lamp){
        const pole=rampLamp(this.surface,x,p[i+1],z)
        if(pole){
          p[i]=pole[0];p[i+1]=pole[1];p[i+2]=pole[2]
          continue
        }
      }
      if(lamp&&this.court){
        const at=hallLamp(this.surface,x,p[i+1],z,true)
        if(at){
          p[i]=at[0];p[i+1]=at[1];p[i+2]=at[2]
          continue
        }
      }
      const moved=lamp&&Math.abs(x+1118.45)<.26&&Math.abs(z+402.24)<.26
      if(lamp&&Math.abs(x+1164.45)<.19&&Math.abs(z+402.08)<.19){
        p[i]+=15.53;p[i+1]+=.113;p[i+2]-=.10
        continue
      }
      if(moved||lamp&&Math.abs(x+1115.94)<.26&&Math.abs(z+402.04)<.26){
        p[i]+=forkPost[0]+(moved?1118.45:1115.94);p[i+2]+=forkPost[1]+(moved?402.24:402.04)
        p[i+1]=islandY(this.surface,...forkPost)-.05+.714*(p[i+1]+2.84)
        continue
      }
      // Keep the old land fan under the paving. The separate grove
      // triangles still carry the raised planter past the turning edge.
      if(land&&underApron(x,z)){
        p[i+1]=Math.min(p[i+1]+dy,forecourtLevel-.02)
        continue
      }
      if(land&&bedAt(x,z)){
        p[i+1]=this.surface.height(x,z)
        continue
      }
      if(!dy)continue
      const below=p[i+1]+dy-this.surface.height(x,z)
      if(lamp||land||below<.24&&below>-.80)p[i+1]+=dy
    }
    return p
  }
  grass(x:number,z:number,old:number){
    // The native turf fans cross the new rim. Keep their shared
    // vertices under the custom road and its narrow planted shoulder.
    if(x> -1122.1&&x< -1106.02&&z> -409.4&&z< -398.77&&
      (paved(x,z)||x>=apex&&z<limit(inner,x)+.68))return streetY(this.surface,x,z)-.31
    if(x>=apex&&x<=-1106.15&&z>=limit(inner,x)&&z<=limit(outer,x)){
      // The half-metre legacy turf triangles bridged the break at
      // the post, leaving a triangular fin over the new bollard pad.
      const d=limit(outer,x)-z,y=islandY(this.surface,x,z)
      if(x< -1114.5&&d<1.82){
        const width=1.29*blend((-1114.5-x)/1.36)
        return y-.27*blend((width+.53-d)/.34)
      }
      return y
    }
    return paved(x,z)?streetY(this.surface,x,z)-.109:plantedBank(x,z,old)
  }
  drape(p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
    if(this.court)for(const part of sections)part.drape?.(this.surface,p,ink,ox,oy,oz,q,band)
    eastDrape(this.surface,p,ink,ox,oy,oz,q,band)
    avenuePole(p,ink,ox,oy,oz,q,this.court)
    hall14Drape(this.surface,p,ink,ox,oy,oz,q)
    front14Drape(p,ink,ox,oy,oz,q)
    drape19(p,ink,ox,oy,oz,q,this.surface)
    // B019. The original terrain contains a second, full-height grey
    // retaining curtain. Keep its water edge and grade the dry bank.
    if(!band&&Math.abs(ox+1074)<65&&Math.abs(oz+315)<65){
      for(let k=0,j=0;k<p.length;k+=3,j+=4){
        if(ink[j]!==179||ink[j+1]!==171||ink[j+2]!==146)continue
        const x=ox+p[k]*q,y=oy+p[k+1]*q,z=oz+p[k+2]*q
        if(x< -1103||x> -1057||z< -333||z> -297||y> -1.7)continue
        const western=z-x>762.1
        const grass=ink[j+3]===88
        if(!grass&&ink[j+3]!==0)continue
        if(western){
          const move=.064+(grass?.57:0)*Math.max(0,Math.min(1,(y+5.74)/2.46))
          p[k]-=Math.round(move/q)
          p[k+2]+=Math.round(move/q)
        }
        const color=grass?(y< -5?0x6c8048:0x94aa63):0x807c71
        ink[j]=color>>16;ink[j+1]=color>>8;ink[j+2]=color;ink[j+3]=grass?4:88
      }
    }
    // A198. Two original paving triangles extend from the tactile ramp
    // over the uphill crossing. Return their shared tip below the ramp.
    if(ox===-1080&&oy===3&&oz===-428&&q===.0005){
      for(let k=0,j=0;k<p.length;k+=3,j+=4){
        if(p[k]!==-8800||p[k+2]!==-3800||ink[j]!==181||ink[j+1]!==173||ink[j+2]!==153)continue
        p[k]=Math.round((-1082.24-ox)/q)
        p[k+1]=Math.round((2.242-oy)/q)
        p[k+2]=Math.round((-429.13-oz)/q)
      }
    }
    const span=32768*q
    if(ox+span<x0||ox-span> -548||oz+span<z0||oz-span>50)return
    const original=ox-span<=-1068&&oz+span>=-554&&oz-span<=-230
    // WSP cut land, old road underlay, stone kerbs and posts. Do not
    // stretch the original hall, any imported windows or other architecture.
    for(let k=0,j=0;k<p.length;k+=3,j+=4){
      const x=ox+q*p[k],z=oz+q*p[k+2]
      const kind=ink[j+3],rgb=(ink[j]<<16)+(ink[j+1]<<8)+ink[j+2]
      if(this.court&&kind===5){
        const y=clinicSkin(this.surface,x,z)
        if(y!==undefined&&Math.abs(oy+q*p[k+1]-y)<.23){
          const to=Math.round((y-oy)/q)
          if(to>=-32768&&to<=32767){p[k+1]=to;continue}
        }
      }
      // Only the survey ground follows a new cut. A balcony or a roof
      // sharing its footprint must stay on the building's own datum.
      // The sports overlay owns the whole transition including its graded fringe.
      if(this.court&&this.changedCell(x,z)&&!sportsWeight(x,z)&&(!original||!inside(x,z))&&
          (kind===4||kind===5||rgb===0x99b761||rgb===0xb5ad99||rgb===0xb3ab92||rgb===0x797b77||rgb===0xaeaa99)){
        const to=p[k+1]+Math.round(this.delta(x,z)/q)
        if(to>=-32768&&to<=32767&&Math.abs(oy+to*q-this.surface.height(x,z))<.95)p[k+1]=to
        continue
      }
      if(!original)continue
      // The kitchen-side kerb spans the seam between land and ground.
      // Both borders of each long slab share the centreline crossfall.
      if(band===0&&rgb===0xb5ad99&&kind===0&&x>=-1198.81&&x<=-1197.19&&
         z>=-475.51&&z<=-463.99&&Math.abs(oy+q*p[k+1]-this.survey.height(x,z))<.2){
        p[k+1]=Math.round((this.surface.height(-1198,z)-oy)/q)
        continue
      }
      if(kind===0&&x< -1184.2&&z< -505.98&&z> -513.44){
        const a=yardSkin(x,oy+q*p[k+1],z,rgb,kind)
        if(a){
          const u=Math.round((a[0]-ox)/q),v=Math.round((a[1]-oy)/q),w=Math.round((a[2]-oz)/q)
          if(Math.min(u,v,w)>=-32768&&Math.max(u,v,w)<32768){
            p[k]=u;p[k+1]=v;p[k+2]=w
            continue
          }
        }
      }
      if(band>0&&rampPostInk(x,z,rgb)){
        p[k+1]=Math.max(-32768,p[k+1]-Math.round(8/q))
        continue
      }
      const av=avenueTurf(this.surface,x,z,oy+q*p[k+1],kind,rgb)
      if(av!==undefined){
        const h=Math.round((av-oy)/q)
        if(h>=-32768&&h<32768)p[k+1]=h
        continue
      }
      if(landingPanel(x,oy+q*p[k+1],z,band,rgb,kind))p[k+1]=Math.round((1.785-oy)/q)
      if(x> -1134&&x< -1105&&z> -434&&z< -408.32&&rgb!==0xd8cebc&&rgb!==0x695741&&
        !(rgb===0xefe4d0&&kind===80||rgb===0x9c9685||rgb===0xb5ad99||rgb===0xc9bfae||rgb===0x878781||rgb===0x525352||
         (rgb===0x959081||rgb===0x99b761)&&z> -409.55)){
        const [u,v]=stairMove(x,oy+q*p[k+1],z)
        if(u!==x||v!==z){
          const a=Math.round((u-ox)/q),b=Math.round((v-oz)/q)
          if(a>=-32768&&a<=32767&&b>=-32768&&b<=32767){
            p[k]=a;p[k+2]=b
          }
          continue
        }
      }
      const shore=formerShore(x,oy+q*p[k+1],z,kind,rgb)
      if(shore!==undefined){
        const y=Math.round((shore-oy)/q)
        if(y>=-32768&&y<=32767)p[k+1]=y
        continue
      }
      // One inherited turf vertex breaks through the concrete beside
      // the service tap. Its three copies belong to the same grass fan.
      if(band===0&&kind===4&&rgb===0x99b761&&Math.abs(x+1194.2)<.003&&
         Math.abs(z+525.1)<.003&&Math.abs(oy+q*p[k+1]-1.056)<.003){
        p[k+1]=Math.round((.781-oy)/q)
        continue
      }
      if(!inside(x,z)||sportsWeight(x,z)>0)continue
      const plaza=lakesideDrape(x,z,oy+q*p[k+1],kind,rgb)
      if(plaza!==undefined){
        const n=Math.round((plaza-oy)/q)
        if(n>=-32768&&n<=32767)p[k+1]=n
        continue
      }
      // The cap and riser of the two former curb lines are in a finer
      // WSP band than the paving. Their buried ends remain in the file.
      if(band>=1&&x> -1148.25&&x< -1127.11&&z> -408.45&&z< -402.22&&
         (kind===40&&rgb===0x99958a||kind===41&&rgb===0x7e776a)){
        p[k+1]=Math.min(p[k+1],Math.round((this.surface.height(x,z)-oy-.186)/q))
        continue
      }
      // The west service elevation is tiled. Select the existing painted
      // piers and bands by their source ink, never the glazing or lettering.
      if(kind===0&&(rgb===0xa5807e||rgb===0xf2eee4||rgb===0x959081)&&x< -1188&&z< -419){
        const [s,t]=station(x,z)
        if(t>3.79&&t<5.04&&s>32.4&&s<125.1){
          const color=rgb===0x959081?0xc7bfb0:rgb===0xa5807e?0xe4dbcb:0xf4f3eb
          ink[j]=color>>16;ink[j+1]=color>>8;ink[j+2]=color;ink[j+3]=106
        }
      }
      const lamp=band!==0&&(rgb===0x324a43||rgb===0x4f5a58)
      const soil=kind===4||kind===5||rgb===0x99b761||rgb===0xb5ad99||rgb===0xb3ab92||rgb===0x797b77||rgb===0xaeaa99
      // The dry outer bank of 860508658.0 shares original XYZ corners with
      // the turf. Carry both by the same survey delta, preserving the recess
      // at the retaining wall. Do not classify all kind 9 ground as lawn.
      const bank=band===0&&kind===9&&rgb===0x89936f&&x> -1228&&x< -1200&&z> -520&&z< -372&&
        !this.surface.isWet(x,z)&&!this.surface.roads?.bridge(x,z)&&!this.surface.roads?.nearDeck(x,z)
      if(!soil&&!lamp&&!bank)continue
      // Cover only the obsolete grass wedges under the loading porch.
      // The native ground, collision levels and avenue grade stay intact.
      if(soil&&z< -510&&x> -1201.8&&x< -1181.9&&oy+q*p[k+1]<3.12){
        const [s,t]=station(x,z)
        if(s>122.84&&s<129.57&&t>4.15&&t<19.02){
          const to=Math.round((this.surface.height(x,z)-oy-.19)/q)
          if(to>=-32768&&to<=32767)p[k+1]=Math.min(p[k+1],to)
          continue
        }
      }
      if(soil&&x> -1151&&x< -1114.92&&z> -403&&z< -378){
        const outward=z-limit(lakeLip,x)
        if(outward>-.46&&outward<6.27){
          const max=streetY(this.surface,x,z)-.312-Math.max(0,outward-.7)*.498
          const to=Math.round((max-oy)/q)
          if(to>=-32768&&to<=32767)p[k+1]=Math.min(p[k+1],to)
          if(outward>.09&&kind===0){
            ink[j]=151;ink[j+1]=169;ink[j+2]=91;ink[j+3]=4
          }
          continue
        }
      }
      // The old turf fan ends *inside* the forecourt. A face crosses
      // the new kerb even though one corner is behind the new lip.
      const apron=kind===4&&underApron(x,z)
      const post=kind===4&&x> -1120.2&&x< -1114&&z> -401&&z< -392&&z>limit(outer,x)-3.12
      if(soil&&(apron||post||x>=-1169&&x< -1104&&z>=-415&&z<=-379&&paved(x,z))){
        const to=Math.round((streetY(this.surface,x,z)-oy-.236)/q)
        // Keep already buried fragments below the new slab as well.
        if(to>=-32768&&to<=32767)p[k+1]=Math.min(p[k+1],to)
        continue
      }
      // Decimated apron triangles may have sampled the old flat top
      // metres away. Project their boundary onto the new ground itself.
      if(soil&&bedAt(x,z)){
        const to=Math.round((this.surface.height(x,z)-oy-.024)/q)
        if(to>=-32768&&to<=32767)p[k+1]=to
        if(rgb===0xaeaa99){
          ink[j]=153;ink[j+1]=183;ink[j+2]=97;ink[j+3]=4
        }
        continue
      }
      const dy=lamp?this.lamp(x,z):this.delta(x,z)
      if(!dy)continue
      const step=Math.round(dy/q),to=p[k+1]+step
      if(to<-32768||to>32767)continue
      if(lamp||Math.abs(oy+to*q-this.surface.height(x,z))<.95)p[k+1]=to
    }
    drapeSpur(this.surface,p,ink,ox,oy,oz,q)
  }
}
// Survey frame in scripts/inspection/hs1113/west.py. The native cover
// archive predates the lowered court and stairs. Only retire the old
// pavement and base inside the rebuilt outline, leaving the continuation
// underneath the tower and every upper gallery intact.
const courtCos=Math.cos(.003),courtSin=Math.sin(.003)
export function retiredCourtSlab(x:number,y:number,z:number){
  if(y<1.04||y>3.11||x< -1108||x> -1041||z< -393||z> -376)return false
  const u=(x+1106)*courtCos-(z+377.1)*courtSin-24*.935
  const v=-(x+1106)*courtSin-(z+377.1)*courtCos-8*.935
  if(u>=-.024&&u<41.79&&Math.abs(v)<7.48)return true
  return u>=-14*.935&&u<0&&Math.abs(v-.17)<(u< -10.85*.935?1.75:5.32)&&y<=2.72
}

export function xiyuanWest(s:SurfaceData,attach:Attach){
  const fit=s.layers?.fit?.file.sha256
  const native=fit==='f6a67b4a91fccc5acc2ced915ce5b1cd79476bbebdeea723078ceb825d15da5b'
  const court=fit==='de5e09c3a8095a6c2f332d2a9a5c59ab8fa8ecf42392033f1197da7b01cf70ba'
  if(s.shape.x!==-1600||s.shape.z!==-1152||s.shape.step!==2||s.shape.tile!==32||
     (!native&&!court)||
     !s.roads?.meta.roads.some(r=>r[0]==='860508658.0'))return
  const sample=(x:number,z:number)=>s.grid[(z+1152)/2*s.cols+(x+1600)/2]
  if(sample(-1196,-388)!==-490||sample(-1200,-442)!==-194||sample(-1204,-514)!==68)return
  return new WestGrade(s,attach)
}
