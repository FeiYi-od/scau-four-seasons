// SPDX-License-Identifier: MIT
import {returnView,returnMeshes,returnTrees} from './huashanReturnView'
import {circuit,sections} from '../content/hs2Route'
import {yardFittings} from '../content/xiyuanYard'
import {slopeFittings,rampLamp,rampUnderlay} from '../content/xiyuanRampTurn'
import {stoneToe} from '../content/huashanToe'
import {westService} from '../content/xiyuanService'
// Published Huashan meshes stay registered with their original source IDs.
// Only the three road and street-furniture buffers follow the local regrade.
import * as T from 'three'
import {sportsMesh} from './huashanSportsView'
import {sportsLanding} from '../content/huashanSports'
import {fieldDrive} from '../content/huashanAthletics'
import type {SiteFit} from '../content/siteFit'
import {quayWeight,eastArea,endPoint,forkPost,lakeLip,lakeSegments,lip,lipRail,plantedBank,railLevel,shoreSection,uphill,westEnds} from '../content/huashanLake'
import {westGable} from './huashanGable'
import {hall12,hall12Trees,shortenPlinth} from './huashanHall12'
import {hallLamp} from '../content/huashanTwelve'
import {serviceMeshes} from './huashanServiceMesh'
import {apronJoin} from './huashanApronJoin'
import {bayModel} from '../content/huashanCycleBay'
import {coveredParking,rackFront} from './huashanCycleStandsView'
import {arcadeFittings} from './xiyuanArcade'
import {courtShelter} from '../content/huashanShelter16'
import {arcadeNotices,curbScooters} from '../content/xiyuanKerb'
import {standVisuals} from '../content/xiyuanStand'
import {stairApron,stairGarden,stairMove} from '../content/xiyuanStair'
import {courtWellTiles,courtWellTrees} from '../content/xiyuanCourtWells'
import {landingGallery} from '../content/xiyuanLanding'

// These two page hashes contain the original V11 steel rail and its
// landing posts. Use the middle viewing distance for those six chunks.
export function stairSteel(page:string){
  if(page==='1ecca4385c3d9ad7')return [52,66,69,70]
  if(page==='935ae8debb20fb43')return [10,11]
}
import {approachBank,forkApron,subgrade} from './huashanFork'
import {walkFrontages,walkPost,walkTrees} from '../content/huashanLakeWalk'
import {gardenY,inEntry,islandY,limit,paved,stairBankLift,streetY,waterside} from '../content/huashanFork'
import {bookLamp} from '../content/huashanBookTurn'
import {front14View,front14Meshes} from './huashanFront14View'
import {bookPavement} from './huashanBookPaving'
import {bookshopStop} from './huashanStopView'
import {entryShoulder,stadiumSteel,stadiumTrees,stadiumVerge} from './huashanStadiumView'
import {nearGate,fenceX,flights,gateReturn,gatePoint,gateApron,innerApron,gateRail,gateRailHeights} from '../content/huashanGate'
import {avenueFrame,longBank,onRoad} from '../content/huashanAvenue'
import {northTurn} from './huashanNorthTurn'
import {avenueUnderlay,avenueWorks} from '../content/huashanMain'
import {hall14Meshes,hall14Frontage} from '../content/huashanFourteen'
import {dormitoryFrontages} from '../content/huashanBalconies'
import {avenueObject,avenueLamp} from '../content/huashanBench'
import {quayPanels,quayVertex} from '../content/huashanQuay'
import {lakesideFrontages,lakesideMeshes} from '../content/huashanLakeside'
import {spurMeshes,spurPaving} from './huashanSpurView'
import {parcelWalk,parcelBend,parcelTrees} from './huashanParcelWalk'
import {eastHalls,eastUpper,eastSeven} from './huashanEastHalls'
import {eastMeshes} from './huashanEastMeshes'
import {eastX} from '../content/huashanEastSetback'
import {dorm19,dorm19Finish} from './huashanNineteen'
import {concrete} from './huashanPaving'
import {avenue,avenues,eastBend,northShore} from './huashanStreet'
import {blend,left,right,station,stoneHeight,xz,type Point,type WestGrade} from '../content/xiyuanWest'
type Entry=SiteFit['frontages'][number]
type P=Point
const between=(v:number,a:number,b:number)=>v>=a&&v<=b
const moved=new WeakSet<T.BufferGeometry>()
const banks=new WeakMap<WestGrade,ReturnType<typeof longBank>>()
export function gradeFurnishings(root:T.Group,grade:WestGrade){
  hall14Meshes(root,grade)
  if(grade.court)coveredParking(root)
  // Duplicate the court's two-wheelers before relocating their originals.
  spurMeshes(root,grade)
  eastMeshes(root,grade)
  if(grade.court)serviceMeshes(root)
  if(grade.court)apronJoin(root,grade.surface)
  curbScooters(root,grade.surface)
  standVisuals(root)
  dorm19Finish(root)
  lakesideMeshes(root,grade)
  const bank=banks.get(grade)??longBank(grade.surface)
  banks.set(grade,bank)
  const material=concrete(grade.surface)
  const north=onRoad(grade.surface,'613986274.0')
  root.traverse(o=>{
    if(o instanceof T.Mesh&&sportsMesh(o,grade,moved))return
    if(grade.cycleRise&&bayModel(o.name)&&o instanceof T.Mesh){
      const g=o.geometry as T.BufferGeometry
      if(moved.has(g))return
      const p=g.getAttribute('position')
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i)
        // The porcelain-tiled pier and its sign are stored with the
        // cycle rack. Move them rigidly to the setback of the gallery.
        if(o.name==='hscourtyard-hs1113-court-2'&&x> -1084.05&&x< -1083.5&&z> -364.03&&z< -363.6){
          p.setXYZ(i,x,p.getY(i)+.835,z-1.542)
          continue
        }
        const dy=grade.cycleRise(x,z)
        if(dy)p.setY(i,p.getY(i)+dy)
      }
      p.needsUpdate=true
      g.computeBoundingBox()
      g.computeBoundingSphere()
      moved.add(g)
      return
    }
    if(grade.court&&o.name==='hs17-part-14-square'&&o instanceof T.Mesh){
      if(!moved.has(o.geometry))shortenPlinth(o.geometry)
      moved.add(o.geometry)
      return
    }
    if(!(o instanceof T.Mesh)||!(/^(hsbank|hslake|hsnorth|hsyard|hsporch|hstrack|hslane)-(road_mesh|lamp|verge)-0$/.test(o.name)||
      o.name==='hsyard-west-bank'||o.name==='hslane-streets-0'||o.name==='hsreturns-lake-17'||o.name==='hsreturns-hs1113-gallery-0'||
      o.name==='hsnorth-entries-mesh'||o.name==='hsyard-entries-mesh'||
      o.name==='hsyard-lake-mesh'||o.name==='hsyard-lake-scene'))return
    const g=o.geometry as T.BufferGeometry
    if(moved.has(g))return
    const p=g.getAttribute('position'),n=g.getAttribute('normal'),c=g.getAttribute('color')
    const lamp=o.name.includes('-lamp-'),road=o.name.includes('-road_mesh-')
    let changed=false
    for(let k=0;k<p.count;k++){
      const x=p.getX(k),z=p.getZ(k)
      if(lamp){
        if(o.name==='hsporch-lamp-0'&&p.count===1800&&k<360&&Math.abs(x+1311.55)<1.4&&Math.abs(z+279.98)<1.71){
          const [u,h,v]=bookLamp(grade.surface,x,p.getY(k),z)
          p.setXYZ(k,u,h,v)
          if(n){
            const a=n.getX(k),b=n.getZ(k)
            n.setXYZ(k,.808*a-.589*b,n.getY(k),.589*a+.808*b)
          }
          if(c&&c.getX(k)<.15)c.setXYZ(k,.762,.766,.731)
          changed=true
          continue
        }
        const q=(o.name==='hslake-lamp-0'?rampLamp(grade.surface,x,p.getY(k),z):undefined)??avenueLamp(x,p.getY(k),z,false,grade.court)
        if(q){
          p.setXYZ(k,q[0],q[1],q[2])
          if(c)c.setXYZ(k,.785,.786,.761)
          changed=true
          continue
        }
      }
      if(o.name==='hslane-streets-0'){
        const red=c?Math.round(c.getX(k)*255):0
        if(red===104&&x> -1134&&x< -1127&&z>=-410&&z< -405){
          // A section of the original one-metre lane grid continues
          // across the foot of the steps, behind the new kerb.
          p.setY(k,Math.min(p.getY(k),streetY(grade.surface,x,z)-.215))
          changed=true
          continue
        }
        // The survey kerb and redundant grilles are now under the
        // parking pavers and embankment. Never move a road vertex.
        if(x> -1068.5&&x< -1038.1&&z> -337.7&&z< -302.01&&
          (red===154||red===74||red===17||red===55)){
          const y=p.getY(k)
          p.setY(k,Math.min(y,grade.surface.height(x,z)+.043))
          changed=true
          continue
        }
        const q=quayVertex(grade.surface,x,p.getY(k),z,red)
        if(q!==undefined){p.setY(k,q);changed=true;continue}
      }
      if(o.name==='hslake-road_mesh-0'&&c&&rampUnderlay(x,z,Math.round(c.getX(k)*255))){
        p.setY(k,Math.min(p.getY(k)+grade.delta(x,z),grade.surface.height(x,z)-.102))
        changed=true
        continue
      }
      const ay=avenueObject(o.name,x,p.getY(k),z,grade)
      if(ay!==undefined){p.setY(k,ay);changed=true;continue}
      if(lamp&&c&&walkPost(x,z)&&c.getX(k)<.15){
        const lum=.58+1.7*c.getX(k)
        c.setXYZ(k,lum,lum+.005,lum-.025)
        changed=true
      }
      if(road&&c&&x> -1250&&x< -1190&&z> -394&&z< -360){
        const {s,t}=north.project(x,z),red=Math.round(c.getX(k)*255)
        if(s>77.8&&s<134.1&&t> -2.094&&t<2.055&&[32,48,106,172,177,217,7,27].includes(red)){
          const y=grade.surface.height(x,z)
          p.setY(k,Math.min(p.getY(k)+grade.delta(x,z),y+(red===48?-.72:.035)))
          material(x,z,c,k)
          changed=true
          continue
        }
      }
      if(road&&c&&material(x,z,c,k))changed=true
      // Keep both native lamp housings and collision posts. The pair
      // flanking the north foot of the arch have a pale enamel stem.
      if(lamp&&c&&(o.name==='hslake-lamp-0'&&Math.abs(x+1219.24)<1.3&&Math.abs(z+375.27)<2.24||
         o.name==='hsbank-lamp-0'&&Math.abs(x+1247.8)<1.8&&Math.abs(z+363.9)<2.4)&&c.getX(k)<.15){
        const t=.49+2.08*c.getX(k)
        c.setXYZ(k,t,t+.008,t-.025)
        changed=true
      }
      // The old fork was a few six-metre triangles. After straightening
      // the kerbs both tips of several faces sit outside the new lane.
      // Retire the complete old strips, including the pale side band.
      if(o.name==='hsyard-lake-mesh'&&x> -1125&&x< -1102&&z> -412&&z< -402&&
        c&&[104,145].includes(Math.round(c.getX(k)*255))){
        p.setY(k,Math.min(p.getY(k),streetY(grade.surface,x,z)-.235))
        changed=true
        continue
      }
      if(o.name==='hsyard-lake-mesh'&&![142,104].includes(c?Math.round(c.getX(k)*255):0)||o.name==='hsyard-lake-scene'){
        const [a,b]=stairMove(x,p.getY(k),z)
        if(o.name==='hsyard-lake-scene'&&a> -1117&&a< -1104&&b< -408&&b> -414.33&&
          c&&[17,22,30,47].includes(Math.round(c.getX(k)*255))&&paved(a,b)){
          p.setXYZ(k,a,Math.min(p.getY(k),streetY(grade.surface,a,b)-.18),b)
          changed=true
          continue
        }
        // The bank turf and its grass cards use green vertex colours.
        const rise=c&&c.getX(k)<.20&&c.getY(k)>c.getX(k)&&c.getZ(k)<.075?stairBankLift(a,b):0
        if(a!==x||b!==z||rise){
          p.setXYZ(k,a,p.getY(k)+rise,b)
          changed=true
          continue
        }
      }
      if(o.name==='hsreturns-hs1113-gallery-0'){
        // Soil returns are in the gallery buffer, the top is in lake-17.
        // The perimeter vertices are paired by position, including the
        // edge against the sloping entry. Keep the buried heels below it.
        const r=c&&Math.round(c.getX(k)*255)
        if(grade.court&&(r===32||r===61)&&x< -1105.87&&x> -1118.6&&z> -402.34&&z< -389.05&&p.getY(k)> -3){
          p.setY(k,grade.grass(x,z,p.getY(k)))
          changed=true
        }
        continue
      }
      if(o.name==='hsreturns-lake-17'){
        // The additional turf triangles in the authored return are also
        // the collision faces of hsreal-1113-gallery-floor.
        if(x> -1105.6&&x< -1080&&z> -422&&z<= -405.41){
          p.setY(k,grade.surface.height(x,z)+.016)
          changed=true
        }else if(z<= -398.77&&x> -1122.1&&x< -1106.02&&z> -409.4){
          p.setY(k,grade.grass(x,z,p.getY(k)));changed=true
        }else if(z> -405.5&&z<=-402.27&&x> -1115&&x< -1101.4){
          p.setY(k,Math.min(-.904,grade.surface.height(x,z)-.143));changed=true
        }else if(grade.court&&z> -402.27&&z< -389.05&&x< -1105.87){
          p.setY(k,grade.grass(x,z,p.getY(k)))
          changed=true
        }else if(z<=-402.27&&x> -1124&&x< -1093&&z> -422){
          const u=uphill(x,z),was=grade.surface.height(x,z)-grade.delta(x,z)
          const d=p.getY(k)-was
          if(u.weight&&Math.abs(d)<1.59){
            p.setY(k,p.getY(k)+grade.delta(x,z))
            changed=true
          }
        }
        continue
      }
      if(grade.court&&o.name==='hslane-lamp-0'){
        const at=hallLamp(grade.surface,x,p.getY(k),z)
        if(at){
          p.setXYZ(k,at[0],at[1],at[2])
          if(n&&at[3]<0)n.setXYZ(k,-n.getX(k),n.getY(k),-n.getZ(k))
          if(c){
            const value=Math.round(255*c.getX(k))
            if(value!==237)c.setXYZ(k,value===105?.46:.765,value===105?.453:.764,value===105?.408:.726)
          }
          changed=true
          continue
        }
      }
      if(o.name==='hslake-lamp-0'&&x> -1165.1&&x< -1164.1&&z> -404.08&&z< -401.78){
        p.setXYZ(k,x+15.53,p.getY(k)+.113,z-.10)
        if(c)c.setXYZ(k,.72,.73,.708)
        changed=true
        continue
      }
      if(o.name==='hsyard-lamp-0'&&x> -1121&&x< -1117.9&&z> -404&&z< -401.5){
        // Reuse the original lamp on the dry apex. Scale around the foot,
        // including the support registered in WestGrade.contacts().
        const [a,b]=forkPost
        const y=islandY(grade.surface,a,b)+.714*(p.getY(k)+2.84)
        p.setXYZ(k,a+.39*(x+1118.45),y,b-.21*(z+402.24)+.146*blend((y+1.71)/4.1))
        if(c)c.setXYZ(k,.755,.748,.696)
        changed=true
        continue
      }
      if(road&&c&&x> -1126&&x< -1055&&z> -341&&z< -285){
        const {s,t,d}=bank.project(x,z),w=bank.weight(s,t)
        const r=Math.round(c.getX(k)*255)
        if(d<2.36&&w>0&&(r===32||r===48||r===106||r===172||r===177||r===7||r===27)){
          const h=r===48?-.76:r===106?.109:r===32?.068:r===7||r===27?.092:.094
          p.setY(k,bank.at(s,t,h)[1])
          if(n&&n.getY(k)>.66)n.setXYZ(k,0,1,0)
          changed=true
        }
      }
      if(road&&c&&x> -1198&&x< -1076&&z< -428&&z> -538){
        const [m,d]=avenueFrame(x,z),r=Math.round(c.getX(k)*255)
        if(avenueUnderlay(m,d,r)){
          p.setY(k,grade.surface.height(x,z)+(r===48?-.73:.053))
          changed=true
          continue
        }
        if(m>5&&m<134&&d> -2.32&&d<7.45){
          // Existing zebra bars and arrows use another ink and stay white.
          if(r===172&&(d>3.83||d< -1.15)){
            c.setXYZ(k,.842,.567,.092)
            changed=true
          }else if((r===172||r===106)&&d>.2&&d<3.82&&m<77.4){
            c.setXYZ(k,32/255,36/255,38/255)
            p.setY(k,grade.surface.height(x,z)+.069)
            changed=true
          }
        }
      }
      if(o.name.startsWith('hstrack-')&&x< -1426){
        p.setY(k,p.getY(k)+grade.delta(x,z));changed=true
        continue
      }
      if(nearGate(x,z)){
        // The surveyed path carried a narrow skew rail all the way to
        // the track. The replacement has its own stairs and both rails.
        if(!lamp&&x<=-1327.40&&z>=-293.10&&z<=-285.46&&
           (o.name.startsWith('hsporch-')||o.name.startsWith('hstrack-'))){
          const red=c?Math.round(c.getX(k)*255):-1
          if(o.name.includes('-verge-')&&red===14||road&&(red===114||red===123||red===72||red===106&&x< -1328.53)){
            p.setY(k,Math.min(p.getY(k),-5.53))
            changed=true
          }
        }
        continue
      }
      if(!between(x,-1252,-1068)||!between(z,-521,-342))continue
      if(road&&c&&x>=-1186.38&&x< -1143.2&&z> -410.18&&z< -390.52&&
        (o.name==='hsyard-road_mesh-0'||o.name==='hslake-road_mesh-0')&&
        (inEntry(x,z,.75)||x>=-1146&&paved(x,z))){
        const r=Math.round(c.getX(k)*255)
        if(r===32||r===106||r===172||r===48){
          const f=blend((x+1186.38)/1.42)
          const y=p.getY(k)+grade.delta(x,z)
          const base=streetY(grade.surface,x,z)
          p.setY(k,y+f*(Math.min(y,base-(r===48?.91:.142))-y))
          changed=true
          continue
        }
      }
      let dy=lamp?grade.lamp(x,z):grade.delta(x,z)
      if(eastArea(x,z)&&o.name==='hslane-streets-0'&&uphill(x,z).weight<.035){
        const section=shoreSection(x,z)
        const y=p.getY(k),rgb=c?Math.round(c.getX(k)*255):0
        const below=rgb===74&&y<grade.surface.height(x,z)-grade.delta(x,z)-.48
        const curb=rgb===154||rgb===74
        const lift=below?-1.55:curb?.194:rgb===55||rgb===17?.124:rgb===64?.11:.102
        // At the outer kerb some corners of the survey cell are water.
        // Seat the deck on the designed section, not the submerged toe.
        const newY=section.y+lift
        dy=(newY-y)*Math.max(section.weight,quayWeight(x,z,section.edge,section.r))
      }
      if(dy){
        p.setY(k,p.getY(k)+dy)
        if(road&&n&&n.getY(k)>.82){
          const dx=(grade.delta(x+.05,z)-grade.delta(x-.05,z))*10
          const dz=(grade.delta(x,z+.05)-grade.delta(x,z-.05))*10
          const a=n.getX(k)-dx*n.getY(k),b=n.getY(k),f=n.getZ(k)-dz*b
          const d=Math.hypot(a,b,f)
          n.setXYZ(k,a/d,b/d,f/d)
        }
        changed=true
      }
      if(road&&c&&x>=-1161&&eastArea(x,z)&&z> -409.1){
        // Continue the unmarked cast-in-place concrete through the bend.
        const r=Math.round(c.getX(k)*255),w=blend((x+1159)/8)*blend((-1120-x)/4)
        if(w>0&&(r===32||r===172||r===106)){
          p.setY(k,p.getY(k)*(1-w)+(grade.surface.height(x,z)+(r===106?.102:r===32?.076:.082))*w)
          const f=c.getX(k)*(1-w)+.40*w
          c.setXYZ(k,f,c.getY(k)*(1-w)+.377*w,c.getZ(k)*(1-w)+.319*w)
          changed=true
        }
      }
      if((road||o.name==='hslane-streets-0'||o.name==='hsyard-lake-mesh')&&x> -1147&&x< -1103&&z> -415&&z< -379){
        const y=subgrade(grade,x,z,p.getY(k))
        if(y!==p.getY(k)){
          p.setY(k,y);changed=true
        }
        if(x< -1114.4&&z>limit(lakeLip,x)){
          const d=z-limit(lakeLip,x)
          p.setY(k,Math.min(y,streetY(grade.surface,x,z)-.413-.43*d))
          changed=true
        }
      }
      if(!road||!c||x> -1161)continue
      const [s,t]=station(x,z)
      const fade=blend((s+3)/7)*blend((123-s)/13)*blend((2.7-Math.abs(t))/.48)
      const apron=blend((s+6)/4)*blend((8-s)/4)*blend((18-Math.abs(t))/8)
      const factor=Math.max(fade,apron)
      if(factor===0)continue
      const rgb=Math.round(255*c.getX(k))*65536+Math.round(255*c.getY(k))*256+Math.round(255*c.getZ(k))
      if(rgb!==0x202426&&rgb!==0xaca58e&&rgb!==0x6a6252)continue
      const light=rgb===0x6a6252?.251:rgb===0xaca58e?.263:.257
      c.setXYZ(k,c.getX(k)*(1-factor)+light*.97*factor,c.getY(k)*(1-factor)+light*factor,c.getZ(k)*(1-factor)+light*1.025*factor)
      changed=true
    }
    if(changed){
      if(o.name==='hsreturns-lake-17'||o.name==='hsreturns-hs1113-gallery-0'||o.name==='hsyard-west-bank'||o.name==='hsyard-lake-mesh')g.computeVertexNormals()
      p.needsUpdate=true
      if(c)c.needsUpdate=true
      if(n)n.needsUpdate=true
      g.computeBoundingBox();g.computeBoundingSphere()
    }
    moved.add(g)
  })
  returnMeshes(root,grade)
  front14Meshes(root,grade)
  if(grade.court)for(const part of sections)part.meshes?.(root,grade)
}
function shade(hex:number,k:number){
  const slot=(v:number)=>Math.max(0,Math.min(255,Math.round((v&255)*k)))
  return (slot(hex>>16)<<16)|(slot(hex>>8)<<8)|slot(hex)
}
const add=(a:P,b:P):P=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const sub=(a:P,b:P):P=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross=(a:P,b:P):P=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
function unit(a:P):P{const d=Math.hypot(...a)||1;return [a[0]/d,a[1]/d,a[2]/d]}
const lift=(p:P,h:number):P=>[p[0],p[1]+h,p[2]]
const lerp=(a:P,b:P,t:number):P=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
export class Lot{
  rubble(start:number,end:number,at:(s:number,y:number,d:number)=>P,high:(s:number)=>number,tone=1){
    rubble(this,start,end,at,high,tone)
  }
  finishKind=92
  private bytes:number[]=[]
  private plants:number[]=[]
  private seed:number
  constructor(readonly grade:WestGrade,readonly pivot:P,seed:number){this.seed=seed}
  rand(){return (this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0)/4294967296}
  private put(buf:number[],p:P){
    for(let j=0;j<3;j++){
      const k=Math.round((p[j]-this.pivot[j])*500)
      if(k< -32768||k>32767)throw Error('Xiyuan frontage out of bounds')
      buf.push(k&255,(k>>8)&255)
    }
  }
  plant(p:P,size:number,slot:number){
    this.put(this.plants,p)
    this.plants.push(Math.min(255,Math.round(size*200)),slot,Math.floor(3*this.rand()),Math.floor(256*this.rand()))
  }
  finish(id:string,name:string,source='huashan/860508658.0',hosts=['district.hsroads.lake','district.hsroads.north']):Entry{
    const faces=this.bytes.length/22,clumps=this.plants.length/10
    if(faces>65536||clumps>=4096)throw Error('Over-budget Xiyuan apron')
    const data=new Uint8Array(this.bytes.length+this.plants.length)
    data.set(this.bytes);data.set(this.plants,this.bytes.length)
    return {spec:{id,name,source,hosts,origin:this.pivot,faces,clumps,contacts:0},data}
  }
  tri(a:P,b:P,c:P,ink:number,k=this.finishKind){
    this.put(this.bytes,a);this.put(this.bytes,b);this.put(this.bytes,c)
    this.bytes.push(ink>>16,(ink>>8)&255,ink&255,k)
  }
  quad(a:P,b:P,c:P,d:P,ink:number,k=this.finishKind){
    this.tri(a,b,c,ink,k);this.tri(a,c,d,ink,k)
  }
  beam(a:P,b:P,width:number,height:number,ink:number){
    const dir=sub(b,a),d=Math.hypot(dir[0],dir[2])
    const x=d?dir[0]*width/(2*d):0,z=d?dir[2]*width/(2*d):width/2
    const u=(p:P,f:number,h:number):P=>[p[0]+z*f,p[1]+h*height*.5,p[2]-x*f]
    this.solid([u(a,-1,-1),u(a,1,-1),u(b,1,-1),u(b,-1,-1)],height,ink)
  }
  box(p:P,w:number,h:number,d:number,ink:number){
    this.beam([p[0]-w/2,p[1],p[2]],[p[0]+w/2,p[1],p[2]],d,h,ink)
  }
  solid(a:P[],h:number,ink:number){
    const b=a.map(p=>lift(p,h))
    this.quad(a[3],a[2],a[1],a[0],shade(ink,.64))
    this.quad(b[0],b[1],b[2],b[3],shade(ink,1.06))
    for(let i=0;i<4;i++){const j=(i+1)%4;this.quad(a[i],a[j],b[j],b[i],shade(ink,i%2?.94:.86))}
  }
  pipe(a:P,b:P,r:number,ink:number,sides=7,cap=false){
    const n=unit(sub(b,a)),u=unit(cross(n,Math.abs(n[1])>.97?[1,0,0]:[0,1,0])),v=cross(n,u)
    const ring=(i:number):P=>{
      const t=i*2*Math.PI/sides,co=Math.cos(t)*r,si=Math.sin(t)*r
      return [co*u[0]+si*v[0],co*u[1]+si*v[1],co*u[2]+si*v[2]]
    }
    let prev=ring(0)
    for(let i=1;i<=sides;i++){
      const curr=ring(i),a0=add(a,prev),b0=add(b,prev),a1=add(a,curr),b1=add(b,curr)
      const l=1+(prev[1]+curr[1])*.093/r
      this.quad(a0,a1,b1,b0,shade(ink,l))
      if(cap){this.tri(a0,a,a1,ink);this.tri(b0,b1,b,ink)}
      prev=curr
    }
  }
}
// A deterministic irregular stone face. Cells are clipped against their
// Voronoi neighbours in the wall plane, then inset and bevelled in depth.
type UV=[number,number]
function rubble(m:Lot,start:number,end:number,at:(s:number,y:number,d:number)=>P,high=stoneHeight,tone=1){
  const cells:UV[][]=[],sy=.365,sx=.5,n=Math.ceil((end-start)/sx)
  for(let i=-2;i<=n+2;i++){
    const column:UV[]=[]
    for(let j=-2;j<=14;j++)column.push([start+sx*(i+.12+.76*m.rand()),sy*(j+.12+.76*m.rand())])
    cells.push(column)
  }
  function clip(poly:UV[],nx:number,ny:number,c:number){
    const q:UV[]=[]
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],d=a[0]*nx+a[1]*ny-c,e=b[0]*nx+b[1]*ny-c
      if(d<=0)q.push(a)
      if(d*e<0){const t=d/(d-e);q.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}
    }
    return q
  }
  for(let i=1;i<=n+2;i++)for(let j=1;j<15;j++){
    const [x,y]=cells[i][j]
    if(y>high(x)+.4)continue
    const h=high(x)-.013
    let poly:UV[]=[[start,-.14],[end,-.14],[end,h+.35],[start,h+.35]]
    for(let l=Math.max(0,i-2);l<=Math.min(n+4,i+2);l++)for(let k=j-1;k<=j+2;k++){
      if(i===l&&j===k)continue
      const [a,b]=cells[l][k]
      poly=clip(poly,a-x,b-y,(a*a+b*b-x*x-y*y)*.5)
    }
    const slope=(high(x+.5)-high(x-.5))
    poly=clip(poly,-slope,1,h-slope*x)
    if(poly.length<3)continue
    const twiceArea=poly.reduce((sum,a,i)=>{
      const b=poly[(i+1)%poly.length]
      return sum+a[0]*b[1]-b[0]*a[1]
    },0)
    if(Math.abs(twiceArea)<.0002)continue
    const center=poly.reduce<UV>((r,a)=>[r[0]+a[0]/poly.length,r[1]+a[1]/poly.length],[0,0])
    const color=shade([0xc0bfb6,0xb7b7af,0xb8b4ab,0x96968e,0xccc8ba,0xadaea5,0xa8a69c][Math.floor(7*m.rand())],tone*(.88+.29*m.rand()))
    const deep=.018+.022*m.rand()
    const corners=(scale:number,depth:number)=>poly.map(a=>{
      const f=scale*(.96+.04*m.rand())
      return at(center[0]+(a[0]-center[0])*f,center[1]+(a[1]-center[1])*f,depth+.006*m.rand())
    })
    const base=corners(.934,.005),rim=corners(.81,deep),p=at(center[0],center[1],deep+.007)
    for(let k=0;k<poly.length;k++){
      const l=(k+1)%poly.length
      m.quad(base[k],base[l],rim[l],rim[k],shade(color,.75+.27*m.rand()))
      m.tri(p,rim[k],rim[l],shade(color,.89+.18*m.rand()))
    }
  }
}
function lakesideStone(m:Lot){
  m.finishKind=104
  const s=m.grade.surface
  const before=waterside.filter(a=>a[0]<lakeLip[0][0])
  const path=[...before,...lakeLip.slice(0,lipRail[1]+2)]
  const distance=[0]
  for(let i=1;i<path.length;i++)distance.push(distance[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]))
  function point(t:number,d:number,h:number):P{
    let i=0
    while(i<path.length-2&&distance[i+1]<t)i++
    const f=(t-distance[i])/(distance[i+1]-distance[i])
    if(i>=before.length)return lip(i-before.length,f,d,h)
    return approachBank(s,path[i][0]+f*(path[i+1][0]-path[i][0]),d,h)
  }
  const end=distance[distance.length-1]
  // Close the lateral faces where the native bank resumes. Drop only
  // the bottom corners so the coping, tree strip and water never move.
  for(const t of [0,end]){
    const a=point(t,2.91,-.52),b=stoneToe(a)
    const low=(u:P):P=>[u[0],-7.18,u[2]]
    if(t===end)m.quad(a,b,low(b),low(a),0x76786d,88)
    else m.quad(b,a,low(a),low(b),0x76786d,88)
  }
  // Lay the stones along the actual slope. Their backs sit in a darker
  // mortar bed down to the waterline. The narrow cap is kept exposed.
  rubble(m,0,end,(t,v,k)=>{
    const f=(3.91-v)/4.05
    return stoneToe(point(t,2.91,-.52),f,.021+k)
  },()=>3.91)
  for(let i=0;i<1050;i++){
    const t=m.rand()*end,d=.28+m.rand()*2.54
    if(t>52&&d<1.6)continue
    const h=d<1.72?.06-.307*(d-.026)/1.694:-.247-(d-1.72)*.273/1.19
    const p=point(t,d,h-.012)
    m.plant(p,.067+.124*m.rand(),i%4===1?2:5)
  }
}
function wall(m:Lot,start:number,end:number){
  m.finishKind=104
  const at=(s:number,y:number,d:number):P=>{
    const [x,z]=xz(s,left(s)+d)
    return [x,m.grade.p(s,left(s))[1]+y,z]
  }
  const top=(s:number,d=0,h=0)=>at(s,stoneHeight(s)+h,d)
  for(let a=start;a<end-.001;a+=.65){
    const b=Math.min(end,a+.65)
    m.quad(at(a,-.42,0),at(b,-.42,0),top(b),top(a),shade(0xf1f0e9,.955+.042*m.rand()))
    m.quad(at(a,-.42,-.65),at(b,-.42,-.65),top(b,-.65),top(a,-.65),0x676961)
    m.quad(top(a),top(b),top(b,-.68),top(a,-.68),0x969388)
    m.beam(top(a,-.28,.09),top(b,-.28,.09),.66,.195,0xd8d6cd)
    const bank=(s:number,offset:number,rise:number):P=>{
      const [x,z]=xz(s,left(s)-offset)
      return [x,Math.max(m.grade.surface.height(x,z)-.022,top(s)[1]+rise),z]
    }
    m.quad(top(a,-.56),top(b,-.56),bank(b,3,-.14),bank(a,3,-.14),0x5a6739)
    m.quad(bank(a,3,-.14),bank(b,3,-.14),bank(b,5.2,-5),bank(a,5.2,-5),0x646d3d)
    for(let k=0;k<3;k++){
      const s=a+m.rand()*(b-a)
      m.plant(top(s,-.51-1.4*m.rand(),-.08),.7+.56*m.rand(),m.rand()<.65?2:5)
    }
  }
  for(const s of [start,end])m.quad(at(s,-.42,0),at(s,-.42,-.65),top(s,-.65),top(s),0x82837b)
  rubble(m,start,end,at)
  m.finishKind=105
  const count=Math.round((end-start)/3.45)
  const post=(s:number,h:number)=>top(s,-.21,h)
  for(let j=0;j<=count;j++){
    const s=start+(end-start)*j/count
    if(j===count&&end<121)continue
    m.box(post(s,1.015),.222,1.69,.238,shade(0xbebdb2,.86+.14*m.rand()))
    m.box(post(s,1.875),.262,.07,.278,0x9b9c94)
    if(j===count)continue
    const t=start+(end-start)*(j+1)/count
    for(const h of [.32,1.61,1.75])m.beam(post(s,h),post(t,h),.047,.047,0x434744)
    const bars=Math.round((t-s)/.149)
    for(let k=1;k<bars;k++){
      const b=s+(t-s)*k/bars
      m.box(post(b,1.032),.023,1.49,.024,shade(0x454844,.76+.28*m.rand()))
    }
  }
}
function handrail(m:Lot,start:number,end:number){
  const n=Math.ceil((end-start)/2.05)
  for(let i=0;i<=n;i++){
    const s=start+i*(end-start)/n,p=m.grade.p(s,right(s))
    const tint=s<15?0xd3c5b6:s<34?0xcacbc2:0xa9a896
    if(i!==n||end>=105.4||end<34){
      m.pipe(lift(p,.14),lift(p,1.183),.032,tint,8,true)
      m.box(lift(p,.143),.11,.029,.126,0x727875)
    }
    if(i===n)continue
    const t=start+(i+1)*(end-start)/n,q=m.grade.p(t,right(t))
    m.beam(lift(p,.041),lift(q,.041),.152,.182,shade(0x97968d,.91+.14*m.rand()))
    for(const h of s>=34?[.341,.611,.885,1.185]:[.39,.772,1.185])m.pipe(lift(p,h),lift(q,h),h===1.185?.036:.0215,s>=34&&h===1.185?0xa19f90:tint,8,true)
  }
}
function details(m:Lot){
  const p=(s:number,t:number,h:number)=>m.grade.p(s,t,h+(s>8&&s<35 ? .065 : 0))
  for(const s of [8.55,10.34]){
    for(let k=0;k<7;k++){
      const a=.042+k*.266,b=a+.263,c=k%2===1?0xe5ba50:0x393a39
      const ys=[.003,.031,.049,.05,.032,.003]
      for(let i=0;i<5;i++){
        const u=s+(i-2.5)*.068,v=u+.068
        m.quad(p(u,a,ys[i]),p(v,a,ys[i+1]),p(v,b,ys[i+1]),p(u,b,ys[i]),c)
      }
      if(k%2===0)for(const x of [a+.055,b-.055])m.pipe(p(s,x,.051),p(s,x,.055),.014,0x89877c,7,true)
    }
  }
  const grate=(s:number,t:number)=>p(s,t,.012)
  m.quad(grate(34,-2.02),grate(34,2),grate(34.21,2),grate(34.21,-2.02),0x444542)
  for(let i=0;i<88;i++)m.beam(grate(34,-1.98+i*.045),grate(34.21,-1.98+i*.045),.019,.012,0x787872)
  const base=p(7.57,3.605,0)
  const post=(lo:number,hi:number,r:number,k:number)=>m.pipe(lift(base,lo),lift(base,hi),r,k,12,true)
  post(-.18,.14,.124,0x635c50);post(.14,.765,.089,0xc63727)
  for(const h of [.154,.295,.61,.765])post(h,h+.035,.114,0x932b22)
  post(.80,.88,.079,0xc34930);post(.88,.926,.045,0x963122)
  m.pipe(add(base,[-.165,.55,0]),add(base,[.165,.55,0]),.069,0xaa3226,12,true)
  for(const u of [-.16,.16])m.pipe(add(base,[u-.018,.55,0]),add(base,[u+.018,.55,0]),.086,0x97291e,12,true)
  for(let i=0;i<56;i++){
    const s=8.074+m.rand()*2.186,t=3.84+1.36*m.rand()
    m.plant(p(s,t,0),.68+.33*m.rand(),3)
  }
}
export function westTrees(grade:WestGrade){
  const trees:{p:Point;radius:number;h:number;code:number;white:number}[]=[]
  const surface=grade.surface
  // The two leading stems and four trunks beside the shore can be tracked
  // separately through the turn. Use the kerb as their common height datum.
  for(const [x,z,radius,h,code,white,drop] of [
    [-1165.05,-400.77,4.04,10.53,1,.87,.172],[-1162.33,-401.07,4.04,10.53,1,.87,.172],
    [-1158.16,-401.58,4.57,9.41,0,.98,.175],[-1154.69,-401.93,4.16,10.04,1,.86,.175],
    [-1150.97,-402.04,3.84,10.67,0,.90,.175],[-1147.52,-401.93,4.32,11.30,1,.83,.175]
  ]){
    const edge=limit(waterside,x)
    trees.push({p:[x,streetY(surface,x,edge)-drop-.175*(z-edge),z],radius,h,code,white})
  }
  // Five white collars on the triangular verge. The outer two are at
  // the foot of the bank. The close pair behind them follows the same soil.
  for(const [x,z,radius,h,code,white,drop] of [
    [-1129.07,-408.14,4.45,11.53,1,1.12,.13],[-1125.23,-408.29,5.02,14.18,1,1.10,.15],
    [-1129.15,-410.18,2.95,10.24,0,1.12,.13],[-1128.34,-410.09,3.19,10.75,1,1.12,.13],
    [-1125.19,-410.00,4.75,11.86,0,1.12,.13]
  ]){
    trees.push({p:[x,gardenY(surface,x,z)-drop,z],radius,h,code,white})
  }
  // At No. 13 the central trunk is already part of the campus forest.
  for(const [x,z,radius,h] of [[-1113.18,-402.44,3.74,16.87],[-1108.01,-391.62,5.79,11.75]]){
    const y=surface.height(x,z)-.09
    trees.push({p:[x,grade.court?grade.grass(x,z,y)-.22:y,z],radius,h,code:1,white:1.10})
  }
  // The first of three distinct trunks at No. 12 is also a native tree.
  for(const [x,z,radius,h,code] of [[-1093.70,-372.125,4.40,17.0,0],[-1089.85,-368.26,4.63,16.0,0]]){
    trees.push({p:[x,surface.height(x,z)-.044,z],radius,h,code,white:1.17})
  }
  // One trunk at the crest can be tracked past the dormitory corner.
  const x=-1115.25,z=-418.78
  const bank=surface.levels(x,z).find(v=>v.id.includes('hsreal-east-steps'))
  if(bank)trees.push({p:[x,bank.y-.12,z],radius:6.53,h:11.19,code:0,white:0})
  // The service gate separates the tree at the left pier from two
  // whitewashed roots on the smaller bank. Verified in frames 153–157.
  for(const [x,z,radius,h,code,white] of [
    [-1334.193,-269.868,3.58,8.35,1,1.07],
    [-1333.931,-279.729,3.16,5.76,0,1.04],
    [-1335.864,-282.913,1.68,3.84,0,.96]
  ]){
    const y=grade.surface.height(x,z)-.059
    trees.push({p:[x,y,z],radius,h,code,white})
  }
  stadiumTrees(grade.surface,trees)
  courtWellTrees(trees)
  avenues(grade,trees)
  walkTrees(grade.surface,trees)
  returnTrees(grade,trees)
  hall12Trees(grade,trees)
  parcelTrees(grade,trees)
  if(grade.court)for(const part of sections)part.crowns?.(surface,trees)
  return trees
}
// West faces of the existing hs17 plinths as seen on the lake walk.
// Keep the slabs and the upper galleries in the published model. The
// metalwork and reveals are recessed behind the outer faces of the piers.
function endElevation(m:Lot,e:typeof westEnds[number]){
  const p=(s:number,y:number,d=.06)=>endPoint(e,s,y,d)
  const band=(a:number,b:number,lo:number,hi:number,d:number,ink:number,k=106)=>{
    m.quad(p(a,lo,d),p(b,lo,d),p(b,hi,d),p(a,hi,d),ink,k)
  }
  const w=e.width,b=e.base,l=4.21,t=2.82
  const tile=0xba8977,glaze=0xf1ede2
  m.finishKind=105
  band(-.01,w+.01,-4.23,b+.396,.071,0x788988)
  band(0,w,b+.395,t,.046,tile)
  // Return tiles under each projecting slab, keeping the lower lane open.
  for(const s of [-.016,w+.016])for(const [lo,hi,col] of [[-4.24,b+.4,0x748281],[b+.4,t,0xb67969]]){
    const d=-e.depth-.14
    m.quad(p(s,lo,.08),p(s,hi,.08),p(s,hi,d),p(s,lo,d),col,106)
  }
  for(const s of [l-.48,w-.315]){
    const radius=s>w/2?.348:.523
    const a=p(s-radius,-3.39,.018),c=p(s+radius,-3.39,.018)
    m.solid([a,c,p(s+radius,-3.39,.246),p(s-radius,-3.39,.246)],6.395,glaze)
    band(s-radius,s+radius,-3.31,2.99,.248,glaze)
  }
  for(const [y,h,ink] of [[2.708,.29,glaze],[2.891,.103,0x65766a],[3.012,.155,glaze]]){
    m.beam(p(-.052,y,.128),p(w+.084,y,.128),.398,h,ink)
    for(const s of [0,w])m.beam(p(s,y,.119),p(s,y,-e.depth-.1),.293,h,ink)
  }
}
function eastShore(m:Lot){
  westGable(m)
  hall12(m)
  if(!m.grade.court)endElevation(m,westEnds[1])
  const berm=(x:number,z:number):P=>[x,m.grade.surface.height(x,z)-.026,z]
  forkApron(m)
  // Carry the planted strip around the western return of No. 12, keeping
  // the sloping courtyard entrance behind the return clear.
  if(!m.grade.court)for(let x=-1097.5;x<-1087.52;x+=.5)for(let z=-377.5;z< -365.5;z+=.5){
    if(z>(x+1108.48)*1.077-385.28)continue
    const a=berm(x,z),b=berm(x+.5,z),c=berm(x,z+.5),d=berm(x+.5,z+.5)
    m.quad(a,c,d,b,0x92ad58,4)
    if(m.rand()>.28)m.plant(c,.25+.38*m.rand(),m.rand()<.5?3:2)
  }
  const [ax,az]=forkPost
  const foot:P=[ax,islandY(m.grade.surface,ax,az)+.014,az]
  m.finishKind=105
  m.box(add(foot,[-.085,2.61,.092]),.148,.315,.24,0xe6e6dd)
  m.box(add(foot,[-.029,3.746,.259]),.16,.094,.267,0x413a2e)
  m.pipe(lift(foot,3.87),lift(foot,4.23),.042,0xe4e4de)
  for(const dir of [-1,1]){
    const base=add(foot,[.057,-.07,dir*.471])
    m.pipe(base,lift(base,.534),.132,0xaca699,10,true)
    m.pipe(lift(base,.298),lift(base,.324),.134,0x403f39,10)
    m.pipe(lift(base,.448),lift(base,.466),.134,0x403f39,10)
  }
  m.finishKind=105
  lakeSegments((i,a,b,guard)=>{
    const p=(d:number,h:number)=>lip(i,a,d,h),q=(d:number,h:number)=>lip(i,b,d,h)
    // Cover just the join between the stepped apron and the original
    // curved road. Retain the concrete expansion joints beyond it.
    const band=(u:number,v:number,h:number,k:number,kind=92)=>
      m.quad(p(u,h),p(v,h),q(v,h),q(u,h),k,kind)
    const pad=i<2?.087:i<lipRail[1]?.069:.086
    if(i>=2)band(i<lipRail[1]?-.62:-1.8,.045,pad,0xb9b7ae)
    m.quad(p(.04,pad),q(.04,pad),q(.04,-.49),p(.04,-.49),0x8f8a7c)
    const toe=(f:number):P=>lip(i,f,1.72,-.247)
    m.quad(p(.026,.06),q(.026,.06),toe(b),toe(a),0x92a462,4)
    if(i<=lipRail[1]){
      m.quad(toe(a),toe(b),q(2.91,-.52),p(2.91,-.52),0x909e5b,4)
      m.quad(p(2.91,-.52),q(2.91,-.52),stoneToe(q(2.91,-.52)),stoneToe(p(2.91,-.52)),0x75776d,88)
      m.beam(p(2.91,-.50),q(2.91,-.50),.186,.118,0x9a998a)
    }
    m.quad(p(.022,.10),q(.022,.10),q(.022,-4.16),p(.022,-4.16),0x858378,88)
    if(i<=lipRail[1]){
      const cap=p(-.08,.125),next=q(-.08,.125)
      m.beam(cap,next,.21,.193,shade(0xaaa99e,.90+.11*m.rand()))
      const w=i<4?0:3+Math.floor(m.rand()*3)
      for(let j=0;j<w;j++){
        const f=m.rand(),t=lerp(lip(i,a+(b-a)*m.rand(),.13,.02),lerp(toe(a),toe(b),f),.12+.5*m.rand())
        m.plant(t,.25+.24*m.rand(),j%2?3:2)
      }
    }
    if(guard&&i>=5)for(let j=0;j<3;j++){
      const q=lip(i,a+(b-a)*m.rand(),.29+m.rand()*.29,-.09)
      m.plant(q,.34+.38*m.rand(),2)
    }
  })
  for(let i=lipRail[0];i<lipRail[1];i++){
    const [x,z]=lakeLip[i],[u,v]=lakeLip[i+1]
    const n=Math.ceil(Math.hypot(u-x,v-z)/2.13)
    const p=(j:number,h:number)=>lip(i,j/n,-.077,h+Math.min(1,h/1.29)*(railLevel(i,j/n)-1.29))
    for(let j=0;j<=n;j++){
      if(j<n||i===lipRail[1]-1){
        m.pipe(p(j,.078),p(j,1.275),.031,0xc4c3b8,12,true)
        m.box(p(j,.181),.11,.06,.11,0x97988e)
          if(i===lipRail[0]&&j===0){
            const foot=lip(i,.52,-.226,.185)
            m.pipe(p(0,.73),foot,.021,0xb4b3ab,10,true)
            m.box(foot,.094,.061,.097,0x989587)
          }
      }
      if(j<n)for(const h of [.36,.61,.909,1.29])m.pipe(p(j,h),p(j+1,h),h>1?.035:.016,0xb4b3ab,12,true)
    }
  }
  for(const i of [2]){
    const p=(a:number,d:number,h:number)=>lip(i,a,d,h+(i===2?.142:.143))
    m.quad(p(.19,-.32,0),p(.19,-.75,0),p(.4,-.75,0),p(.4,-.32,0),0x303130)
    for(let j=0;j<14;j++)m.beam(p(.19+.016*j,-.32,.004),p(.19+.016*j,-.75,.004),.019,.009,0x98958c)
  }
}
// Service fittings on the original wall and the tiled kitchen return.
function service(m:Lot,start:number,end:number){
  m.finishKind=105
  const q=(s:number,y:number,d=0):P=>{
    const [x,z]=xz(s,4.35+(s-54)*.005-d)
    return [x,y,z]
  }
  for(const s of [52.8,55.85,56.84,57.83,58.82,59.81,60.8,61.79,62.78]){
    if(s<start||s>=end)continue
    const y=1.98,ivory=shade(0xeeeae0,.91+m.rand()*.11)
    const unit=(ds:number,h:number,d:number)=>q(s+ds,y+h,d)
    const twin=s>55,stack=twin?.618:0
    m.box(unit(0,stack/2,.37),.43,.74+stack,.89,ivory)
    m.box(unit(.305,stack/2,.596),.03,.704+stack,.018,0xbdbeb8)
    for(const a of [-.337,.337]){
      m.beam(unit(a,-.418,-.42),unit(a,-.418,.677),.056,.071,0x7f817a)
      m.beam(unit(a,-.789,-.24),unit(a,-.427,.586),.042,.047,0x7d7f7c)
    }
    for(const offset of twin?[0,stack]:[0]){
      m.pipe(unit(-.068,offset,.586),unit(-.068,offset,.606),.286,0x626665,18,true)
      for(let i=-7;i<=7;i++){
        const h=i*.036,r=Math.sqrt(.079-h*h)
        m.pipe(unit(-.068-r,h+offset,.613),unit(-.068+r,h+offset,.613),.006,0xbebfb9,4)
      }
      m.pipe(unit(-.068,offset,.61),unit(-.068,offset,.625),.048,0xc5c4bb,10,true)
    }
    m.box(unit(.365,.215,.597),.025,.055,.078,0xacc6d1)
    m.pipe(unit(.255,-.4,.26),unit(.255,-.655,.26),.018,0xededdf)
    m.pipe(unit(.255,-.655,.26),unit(.38,-.707,-.31),.017,0xe3e2d6)
  }
  for(const s of [51.8,55.04,94.6]){
    if(s<start||s>=end)continue
    const ink=s===51.8?0x7facc3:0xc1c2b9
    m.pipe(q(s,-1.99,.235),q(s,9.13,.235),.069,ink,7)
    for(let i=-1;i<=8;i+=1.45){
      m.pipe(q(s,i,.235),q(s,i+.054,.235),.079,0x888983,8)
      m.pipe(q(s,i+.02,-.28),q(s,i+.02,.235),.042,0x93928d,6)
    }
  }
  westService(m,start,end,xz)
  const lo=Math.max(86,start),hi=Math.min(104,end)
  if(lo<hi){
    const gold=0xefc64c
    for(const h of [.786,1.106])m.pipe(q(lo,h,.395),q(hi,h,.395),.073,gold,8,true)
    for(let s=lo+.6;s<hi;s+=2.55)m.pipe(q(s,1.035,-.32),q(s,1.035,.48),.045,0xd3aa36,6,true)
    if(hi===104)m.pipe(q(104,.786,.395),q(104,1.687,.395),.073,gold,8,true)
  }
}
// Pack the alpha runs into the same frontage as their plate. UI fonts
// never enter the authoritative terrain, scene definition or saved game.
function inscription(m:Lot,text:string,at:(u:number,v:number)=>P,ink:number,vertical=false){
  if(typeof document==='undefined')return
  const r=40,c=document.createElement('canvas')
  c.width=c.height=r
  const g=c.getContext('2d',{willReadFrequently:true})
  if(!g)return
  g.textAlign='center';g.textBaseline='middle'
  g.font='bold 36px "Microsoft YaHei","PingFang SC",sans-serif'
  for(let i=0;i<text.length;i++){
    g.clearRect(0,0,r,r);g.fillText(text[i],20,21)
    const data=g.getImageData(0,0,r,r).data
    const p=(x:number,y:number)=>at(x/r-.5+(vertical?0:i),y/r+(vertical?i:0))
    for(let y=0;y<r;y++)for(let x=0;x<r;){
      if(data[4*(x+y*r)+3]<110){x++;continue}
      const left=x
      while(x<r&&data[4*(x+y*r)+3]>=110)x++
      m.quad(p(left,y),p(x,y),p(x,y+1),p(left,y+1),ink,105)
    }
  }
}
// Vertical sign on the right and the notice panel on the left of frame 78.
function gateSign(m:Lot){
  const q=gatePoint
  const plate=(x:number,w:number,y:number,h:number,c:number,s=7.221)=>
    m.quad(q(s,x-w/2,y),q(s,x+w/2,y),q(s,x+w/2,y+h),q(s,x-w/2,y+h),c)
  plate(2.83,.72,.61,1.58,0x8a7759)
  plate(2.83,.683,.632,1.534,0x292724,7.209)
  plate(-2.83,1.08,1.585,.858,0x363d36)
  plate(-2.83,1.027,1.61,.805,0xb7d1bb,7.21)
  plate(-2.83,1.022,1.61,.248,0x699154,7.207)
  const panel=(d:number,y:number)=>q(7.192,d-2.83,1.65+y)
  // Keep the printed ring in the plane of the left sign. A beam
  // aimed vertically collapses when frontage coordinates are packed.
  const ring=(angle:number,inset:number)=>
    panel(.19+(.215-inset)*Math.cos(angle),.24+(.155-inset)*Math.sin(angle))
  for(let j=0;j<19;j++){
    const a=j*Math.PI*2/19,b=(j+1)*Math.PI*2/19
    m.tri(panel(-.28,.555),panel(-.28+.077*Math.cos(a),.555+.077*Math.sin(a)),panel(-.28+.077*Math.cos(b),.555+.077*Math.sin(b)),0xe1c44c)
    m.quad(ring(a,0),ring(b,0),ring(b,.012),ring(a,.012),0xfdf9dc)
  }
  for(const h of [.11,.16,.21])m.beam(panel(-.5,h),panel(.49,h+.174),.013,.016,0xe4f1d3)
  // F0893–0895. The timetable hangs on the rear leaf, not on the fascia.
  plate(-.884,.545,1.359,.446,0xd3ccc2,7.89)
  plate(-.884,.517,1.375,.415,0x692944,7.884)
  for(let i=1;i<8;i++)plate(-.884,.487,1.376+.048*i,.004,0x926079,7.88)
  inscription(m,'华山区运动中心',(u,v)=>q(7.196,2.83+u*.24,2.10-v*.206),0xb83d32,true)
}
// Only the street-side stair climbs. The turnstiles and the apron
// behind them open directly onto the level track.
function athletics(m:Lot){
  fieldDrive((x,z)=>m.grade.surface.height(x,z),m)
  const q=gatePoint
  const sheet=(a:number,b:number,u:number,v:number,c:number,h=.055)=>
    m.quad(q(a,u,h),q(a,v,h),q(b,v,h),q(b,u,h),c,88)
  const lip=(t:number)=>gateApron(t,(x,z)=>m.grade.surface.height(x,z))
  for(let j=0;j<32;j++){
    const a=-4.04+j*.2525,b=a+.2525,l=lip(a),r=lip(b)
    const u=q(flights[0].a,a,.055),v=q(flights[0].a,b,.055)
    // A flush row of kerbstones along the patterned approach. Each
    // joint in F0892–93 runs from the top down to the asphalt.
    const ledge=(p:P,w:P)=>lerp(p,w,.132/Math.hypot(w[0]-p[0],w[2]-p[2]))
    const c=ledge(l,u),d=ledge(r,v)
    m.quad(c,d,v,u,0xb2aea0,88)
    const ink=shade(0xc7c3b7,.94+m.rand()*.06)
    const edge=(p:P,w:P,s:P,t:P,color:number)=>{
      m.quad(p,w,t,s,color,105)
      m.quad(p,w,lift(w,-.42),lift(p,-.42),shade(color,.88),105)
    }
    if(j%2){
      const p=lerp(l,r,.97),w=lerp(c,d,.97)
      edge(l,p,c,w,ink)
      edge(p,r,w,d,0x655f54)
    }else edge(l,r,c,d,ink)
    if(j===0||j===31){
      const p=j? r:l,w=j?v:u
      m.quad(p,w,lift(w,-.58),lift(p,-.58),0x82847b)
    }
  }
  sheet(flights[0].b,8.28,-4.04,4.04,0xb6b4a7)
  for(let j=0;j<2;j++){
    const a=j/2,b=(j+1)/2
    m.quad(innerApron(-4.04,a,.055),innerApron(4.04,a,.055),
      innerApron(4.04,b,.055),innerApron(-4.04,b,.055),j%2?0xbebbae:0xc4c0b6,88)
  }
  for(const side of [-1,1]){
    for(let j=0;j<12;j++){
      const a=3.04+j*.436,b=a+.436
      const bank=(s:number,t:number)=>{
        const [x,,z]=q(s,t*side)
        return [x,m.grade.surface.height(x,z)-.028,z] as P
      }
      const edge=(s:number)=>q(s,side*4.025,-.06)
      m.quad(edge(a),edge(b),bank(b,6.37),bank(a,6.37),0x91a658,4)
    }
    const a=innerApron(side*4.04,1,.055),b=q(flights[0].b,side*4.04,.055)
    m.quad(a,b,lift(b,-1.64),lift(a,-1.64),0x928876,88)
  }
  for(const {a,b,floor,top,n,half} of flights){
    const h=(top-floor)/n,length=(b-a)/n
    for(let i=0;i<n;i++){
      const lo=a+i*length,hi=lo+length
      const t=(s:number,d:number,rise=0):P=>{
        const p=q(s,d)
        return [p[0],floor+(i+1)*h+.055+rise,p[2]]
      }
      const color=shade(0xc8c5b9,.95+.05*m.rand())
      m.quad(t(lo,-half),t(lo,half),t(hi,half),t(hi,-half),color,88)
      m.quad(t(lo,-half,-h),t(lo,half,-h),t(lo,half),t(lo,-half),0x504c43)
      if(h>0)for(let k=0;k<72;k++){
        const l=half*(k/36-1),r=l+half/36
        m.quad(t(lo-.003,l+.009,-h+.014),t(lo-.003,r-.009,-h+.014),t(lo-.003,r-.009,-.012),t(lo-.003,l+.009,-.012),shade(0xdbd6c8,.91+.09*m.rand()),105)
      }
      for(let j=0;j<3;j++){
        const s=lo+.032+j*.028
        m.quad(t(s,-half,.004),t(s,half,.004),t(s+.012,half,.004),t(s+.012,-half,.004),0x464841)
      }
      for(const side of [-half,half]){
        m.quad(t(lo,side),t(hi,side),t(hi,side,-1.54),t(lo,side,-1.54),0x868576,88)
        const l=side<0?side:side-.167,r=l+.167
        m.quad(t(lo,l,.006),t(lo,r,.006),t(hi,r,.006),t(hi,l,.006),0xc3c1b7,88)
      }
    }
  }
  // F0896–97. A double upright at mid-flight and four small tubes
  // beneath the continuous top rail. The last two posts stand level.
  for(const sign of [-1,1]){
    const [foot,bend,end]=gateRail(sign)
    for(const h of gateRailHeights){
      const r=h>.8?.027:.014
      m.pipe(lift(foot,h),lift(bend,h),r,0xd9dbd4,8,true)
      m.pipe(lift(bend,h),lift(end,h),r,0xd9dbd4,8,true)
    }
    const top=gateRailHeights[gateRailHeights.length-1]
    const post=(p:P,base:P)=>{
      m.pipe(lift(base,-.037),lift(p,top),.025,0xcbcec3,8,true)
      m.pipe(lift(base,.003),lift(base,.028),.048,0xa9aca6,8,true)
    }
    post(foot,foot)
    const fourth=(flights[0].floor+flights[0].top)*.5+.055
    for(const u of [.473,.527]){
      const p=lerp(foot,bend,u)
      post(p,[p[0],fourth,p[2]])
    }
    post(bend,bend)
    for(const u of [.5,1]){
      const p=lerp(bend,end,u)
      post(p,p)
    }
  }
  for(const sign of [-1,1]){
    const pier=(t:number,height:number)=>{
      const block=(a:number,b:number,r:number,y:number,h:number,color:number)=>{
        const corner=(s:number,d:number)=>q(s,t+d,y)
        m.solid([corner(a,-r),corner(a,r),corner(b,r),corner(b,-r)],h,color)
      }
      block(7.31,7.98,.247,-1.48,height+1.48,0xc58d73)
      block(7.28,8.01,.26,height,.054,0xe3d5b4)
      block(7.27,8.02,.269,-.15,.29,0x998975)
      for(const d of [-.165,-.082,0,.082,.165])
        m.quad(q(7.301,t+d,.1),q(7.301,t+d+.011,.1),q(7.301,t+d+.011,height),q(7.301,t+d,height),0x714936)
      for(let j=0;j<21;j++){
        const y=.17+j*.116
        if(y>=height-.02)break
        m.quad(q(7.303,t-.25,y),q(7.303,t+.25,y),q(7.303,t+.25,y+.011),q(7.303,t-.25,y+.011),0x704b3b)
      }
      m.box(q(7.296,t,1.21),.08,.208,.168,0xd6c7aa)
    }
    pier(sign*2.45,2.49);pier(sign*3.21,2.49)
    const a=q(7.68,sign*2.67),b=q(7.68,sign*3.01)
    for(const h of [.35,2.02,2.21])m.beam(lift(a,h),lift(b,h),.072,.062,0x333939)
    for(let j=1;j<7;j++){
      const p=lerp(a,b,j/7)
      m.box(lift(p,1.24),.031,2.02,.031,0x45433b)
    }
    const path=gateReturn(sign)
    for(let i=1;i<path.length;i++){
      const edge=path[i-1],end=path[i]
      m.quad(lift(edge,.02),lift(end,.02),lift(end,-2.65),lift(edge,-2.65),0x8c694f,89)
      m.beam(lift(edge,.165),lift(end,.165),.32,.46,0x9b634a)
      for(const h of [.39,1.67,1.82])m.beam(lift(edge,h),lift(end,h),.045,.047,0x333833)
      const n=Math.ceil(Math.hypot(...sub(edge,end))/.155)
      for(let k=0;k<n;k++)m.box(lift(lerp(edge,end,(k+.5)/n),1.11),.023,1.62,.023,0x5c615d)
      if(i===1||i===2&&sign>0)m.box(lift(end,1.08),.093,1.85,.093,0x414738)
    }
    // Keep the shrubs off the extended flat landing and out of the rail.
    for(let k=0;k<12;k++){
      const [x,,z]=q(7.57+2.59*m.rand(),sign*(4.57+.67*m.rand()+.43*m.rand()))
      m.plant([x,m.grade.surface.height(x,z)-.02,z],.45+.34*m.rand(),3)
    }
  }
  m.finishKind=105
  const steel=0xbabfb8
  for(const t of [-2.17,-.56,2.17])m.beam(q(7.38,t,1.25),q(7.93,t,1.25),.051,2.45,steel)
  // The canopy projects beyond the three turnstile lanes. Its two rows
  // of four panels are visible from the stair, with a thin tie above the
  // open half. Keep every upright on the original contact bank.
  const roof=(s:number,t:number,h=0)=>q(s,t,2.454-.038*(s-7.02)+h)
  for(let j=0;j<=4;j++){
    const t=-2.256+j*.637
    m.beam(roof(7.02,t),roof(8.464,t),.046,.058,0x777870)
    if(j<4)m.quad(roof(7.02,t,.017),roof(7.02,t+.637,.017),
      roof(8.464,t+.637,.017),roof(8.464,t,.017),j%2?0xdcdcd0:0xe0dfd4,105)
  }
  for(const s of [7.02,7.742,8.464])
    m.beam(roof(s,-2.279),roof(s,.315),.049,.058,0x979a90)
  m.beam(q(7.58,.293,2.431),q(7.58,2.21,2.431),.042,.045,0x9c9f95)
  // Grille ends flush with the turnstile bank. Only the blue notice
  // and its pale rules can be resolved on the original oblique view.
  for(let i=0;i<=10;i++){
    const s=7.18+i*.092
    m.beam(q(s-.011,-.55,1.242),q(s+.011,-.55,1.242),.035,2.329,0x63645f)
  }
  for(const h of [.109,.928,2.392])m.beam(q(7.18,-.55,h),q(8.10,-.55,h),.04,.045,0x767970)
  const notice=(a:number,b:number,lo:number,hi:number,t:number,ink:number)=>
    m.quad(q(a,t,lo),q(b,t,lo),q(b,t,hi),q(a,t,hi),ink,105)
  notice(7.265,8.04,.206,1.926,-.525,0xced1c9)
  notice(7.29,8.015,.231,1.901,-.521,0x1f4771)
  for(let j=0;j<28;j++){
    const y=1.803-j*.054
    notice(7.33,j%5===4?7.792:7.973,y,y+(j===0?.018:.007),-.517,0x7d98ad)
  }
  for(const h of [1.03,2.37])m.beam(q(7.88,-2.17,h),q(7.88,-.56,h),.05,.041,steel)
  stadiumSteel(m)
  gateSign(m)
  // Open pedestrian passage between the existing fence ends.
  for(const t of [-2.04,-1.56,-1.08,-.60]){
    const f=(s:number,d:number)=>q(s,t+d,.048)
    m.solid([f(7.18,-.076),f(7.18,.076),f(8.1,.076),f(8.1,-.076)],.946,steel)
    for(let j=0;j<8;j++){
      const edge=(k:number,h:number)=>q(7.18-.077*Math.sin(k*Math.PI/8),t-.076*Math.cos(k*Math.PI/8),h)
      m.quad(edge(j,.048),edge(j+1,.048),edge(j+1,.994),edge(j,.994),
        [0xbabbb6,0x9d9f9b,0x878a86,0xb4b7b3,0xd6d7cd,0xc9ccc5,0x969992,0x838681][j],105)
      m.tri(q(7.18,t,.994),edge(j,.994),edge(j+1,.994),0x666963)
    }
    m.beam(q(7.195,t,1.01),q(8.1,t,1.01),.171,.044,0x535e60)
    m.beam(q(7.25,t,1.15),q(7.39,t,1.15),.118,.21,0x2b302f)
  }
  // Brick coping returns under the existing athletics fence.
  for(const [start,finish] of [[-331,-300.37]]){
    const p=(z:number,off:number):P=>{
      const x=fenceX(z)+off
      return [x,off===0?sportsLanding:m.grade.surface.height(x,z)-.043,z]
    }
    for(let z=start;z<finish-.001;z+=.46){
      const b=Math.min(z+.46,finish)
      m.quad(p(z,0),p(b,0),lift(p(b,0),-3.09),lift(p(z,0),-3.09),0x806551,89)
      if(start< -300)continue
      m.quad(p(z,0),p(b,0),p(b,2.32),p(z,2.32),0x99b761,4)
      for(let k=0;k<3;k++)m.plant(lift(p(z,.63+.96*m.rand()),-.01),.22+.45*m.rand(),m.rand()<.7?3:5)
    }
  }
}
export function westFrontages(grade:WestGrade){
  const entries:Entry[]=[]
  const breaks=[3.55,24,44,65,86,105.4,121.2]
  for(let i=0;i<breaks.length-1;i++){
    const start=breaks[i],end=breaks[i+1]
    const m=new Lot(grade,grade.p((start+end)*.5,0),60307+i*491)
    wall(m,start,end)
    service(m,start,end)
    if(start<105.4)handrail(m,Math.max(5.6,start),Math.min(105.4,end))
    m.finishKind=92
    if(i===0)details(m)
    entries.push(m.finish('xywest'+i,'华山 · 西园西侧坡道 '+(i+1)))
  }
  const slope=new Lot(grade,[-1198,-1,-428],91613)
  slopeFittings(slope)
  entries.push(slope.finish('xyramp','华山 · 西园西坡湖边回转口','huashan/860508658.0',['district.hsroads.yard','district.hsroads.lake','district.hsroads.north']))
  const yard=new Lot(grade,[-1202,1,-514],91896)
  yardFittings(yard)
  entries.push(yard.finish('xyyard','华山 · 西园后勤院','huashan/860508658.0',['district.hsroads.yard','district.hsroads.north']))
  const apron=new Lot(grade,[-1129,-2.8,-398],519122)
  eastShore(apron)
  // Only the dry sloping verge. The native street already owns the edge
  // and line joints. Keep this patch short of the surveyed water polygon.
  const quay=new Lot(grade,[-1096,-2,-362],36127)
  // The original east basin bends back behind the far road. Put the
  // stone courses just inland of the surveyed water polygon.
  const bankFace=new Lot(grade,[-1081,-5,-316],63424)
  const wetEdge=[[-1102.4,-332],[-1093.6,-326],[-1089.9,-323.5],[-1082.5,-317],
    [-1076.2,-310.6],[-1073.5,-307.9],[-1070,-304.3],[-1066.3,-300.6],[-1062.7,-298.8]]
  for(let i=1;i<wetEdge.length;i++){
    const [x,z]=wetEdge[i-1],[u,v]=wetEdge[i]
    const n=Math.ceil(Math.hypot(u-x,v-z)/.58)
    const p=(f:number,h:number,o:number):P=>[x+(u-x)*f/n-o,h,z+(v-z)*f/n+o]
    bankFace.quad(p(0,-6.52,.048),p(n,-6.52,.048),p(n,-5.22,.048),p(0,-5.22,.048),0x605e55,88)
    for(let j=0;j<5;j++)for(let k=0;k<=n;k++){
      const f=k-(j%2?.48:0)
      if(f>=n)continue
      const a=Math.max(0,f)+.016,b=Math.min(n,f+1)-.016
      const y=-6.49+j*.254
      const tint=[0x969283,0x858676,0xa19c89,0x77796f,0xa7a494][(i+3*k+2*j)%5]
      bankFace.quad(p(a,y,.019),p(b,y,.019),p(b,y+.235,.019),p(a,y+.235,.019),tint,88)
    }
  }
  entries.push(bankFace.finish('hsquaytoe','华山 · 湖东驳岸','huashan/852603772.0',['district.hsroads.lane','district.hsroads.lake']))
  let course=0
  quayPanels(grade.surface,(a,b,c,d,j)=>{
    if(j===6)course++
    if(j<7){
      const u=lerp(a,d,.024),v=lerp(b,c,.024)
      quay.quad(a,b,v,u,course%5===0?0x979286:0xbbb6a6,88)
      quay.quad(u,v,c,d,0xbbb6a6,88)
      return
    }
    if(j<=9){
      const shade=course%6===0?0xb9b5a8:0xc3bfb2
      const ink=j===8?shade:j===7?0x929184:0xa5a194
      const u=lerp(a,d,.025),v=lerp(b,c,.025)
      quay.quad(a,b,v,u,course%2===0?0x747367:ink,90)
      quay.quad(u,v,c,d,ink,90)
      return
    }
    quay.quad(a,b,c,d,j===10?0x92915d:j===11?0x9ca863:0x86975b,j===10?88:4)
  },false)
  entries.push(quay.finish('hsquayedge','华山 · 11、12 栋沿湖路缘','huashan/852603772.0',['district.hsroads.lane','district.hsroads.lake']))
  const facing=new Lot(grade,[-1148,-3,-395],61228)
  lakesideStone(facing)
  entries.push(facing.finish('xystone','华山 · 西湖护坡','huashan/852603772.0',['district.hsroads.lake']))
  stairApron((a,b,c,d)=>apron.quad(a,b,c,d,0xefe4d0,80))
  const edge=new Lot(grade,[-1118,-2,-416],29112)
  // Cast-iron lid in the forecourt, clear of the first riser.
  const lid=(a:number,b:number,h:number):P=>[-1124.18+.82*a+.572*b,-2.87+h,-414.262-.572*a+.82*b]
  edge.finishKind=105
  edge.pipe(lid(0,0,-.02),lid(0,0,.008),.355,0x66675f,36,true)
  edge.pipe(lid(0,0,.008),lid(0,0,.013),.327,0x383936,36,true)
  for(let i=-5;i<=5;i++){
    const a=i*.054,b=Math.sqrt(.305**2-a*a)
    edge.beam(lid(a,-b,.016),lid(a,b,.016),.014,.005,0x777973)
    edge.beam(lid(-b,a,.016),lid(b,a,.016),.014,.005,0x777973)
  }
  edge.finishKind=104
  stairGarden((a,b,c,d)=>{
    edge.quad(a,b,c,d,0x768642,4)
    edge.quad(a,d,lift(d,-.29),lift(a,-.29),0x75705a,104)
    edge.beam(lift(a,-.083),lift(d,-.083),.193,.235,0x95917e)
    edge.beam(lift(a,.043),lift(d,.043),.201,.031,0xb8b4a6)
    const n=Math.ceil(Math.hypot(d[0]-a[0],d[2]-a[2])*22)
    for(let i=0;i<n;i++){
      const f=edge.rand(),p=lerp(lerp(a,d,f),lerp(b,c,f),.15+.85*edge.rand())
      edge.plant(lift(p,-.042),.17+.18*edge.rand(),i%3?2:5)
    }
  })
  // A low, uneven groundcover layer up the first half of the bank.
  for(let j=0;j<1040;j++){
    const x=-1121.27+10.98*edge.rand(),z=-413.12-7.68*edge.rand()
    if(x< -1120.93+Math.max(0,-415.62-z)*.255||z> -414.42+(x+1121)*.405)continue
    const layer=grade.surface.levels(x,z).filter(v=>v.y<2.01).sort((a,b)=>b.y-a.y)[0]
    if(!layer||layer.y< -2.84||(!layer.id.includes('.land.')&&!layer.id.includes('hsreal-east-steps')))continue
    const size=.176+.23*edge.rand()
    edge.plant([x,layer.y-.033,z],size,j%8===0?3:j%3?5:2)
  }
  entries.push(edge.finish('xybank','华山 · 西园楼梯旁的植被','huashan/613986274.0',['district.hsroads.yard']))
  // One missing tile behind the freestanding sign at the top entrance.
  apron.tri([-1117.024,2.128,-433.990],[-1116.383,2.121,-434.133],[-1116.638,2.128,-434.671],0xefe4d0,0)
  const ac=new Lot(grade,[-1149,3,-424],892204)
  arcadeFittings(ac)
  landingGallery(ac)
  courtWellTiles(ac)
  arcadeNotices(ac)
  entries.push(ac.finish('xyfittings','华山 · 西园湖侧外机','huashan/613986274.0',['district.hsroads.yard']))
  entries.push(apron.finish('xyshore','华山 · 西园台阶东侧湖岸','huashan/852603772.0',['district.hsroads.lake']))
  const gate=new Lot(grade,[-1334,-4.6,-295],3519)
  athletics(gate)
  entryShoulder(gate)
  stadiumVerge(gate)
  bookshopStop(gate,inscription)
  bookPavement(gate)
  entries.push(gate.finish('hsgate','华山 · 运动中心东口','huashan/hs.path.track-gate',['district.hsroads.track']))
  const bend=new Lot(grade,[-1092,-3,-318],826421)
  eastBend(bend)
  entries.push(...walkFrontages(grade,Lot))
  entries.push(bend.finish('hslip','华山 · 三栋湖岸','huashan/613986272.0',['district.hsroads.lane']))
  const beds=new Lot(grade,[-1250,-5,-367],22087)
  northShore(beds)
  northTurn(beds,rubble)
  entries.push(beds.finish('hsflowers','华山 · 湖岸花带','huashan/613986274.0',['district.hsroads.bank','district.hsroads.arch']))
  const dorm=new Lot(grade,[-1294,1,-366],19091)
  dorm19(dorm,inscription)
  entries.push(dorm.finish('hs19front','华山 · 19 栋北岸','huashan/614119145',['district.hsroads.bank']))
  const main=new Lot(grade,[-1133,2,-483],24126)
  avenue(main)
  avenueWorks(main,inscription)
  courtShelter(main)
  entries.push(main.finish('hsavenue','华山路 · 分道花箱','huashan/871201137.0',['district.hsroads.north','district.hsroads.yard']))
  entries.push(...dormitoryFrontages(grade,Lot,inscription))
  entries.push(hall14Frontage(grade,Lot))
  entries.push(...lakesideFrontages(grade,Lot,inscription))
  const eastWing=new Lot(grade,[-1037,4,-310],931884)
  eastHalls(eastWing,inscription)
  if(grade.court)rackFront(eastWing)
  entries.push(eastWing.finish('hseastwing','华山 · 九至十一栋弧廊','huashan/614119150',['district.hsroads.courts','district.hsroads.gallery','district.hsroads.terrace']))
  const seven=new Lot(grade,[-1079,4,-274],931903)
  eastSeven(seven,inscription,rubble)
  entries.push(seven.finish('hseastseven','华山 · 七栋石墙弧廊','huashan/693341424',['district.hsroads.lane','district.hsroads.courts']))
  const spur14=new Lot(grade,[-1037,5,-417],614014)
  front14View(spur14,rubble)
  entries.push(spur14.finish('hsfront14','华山 · 14 栋前弯道','huashan/613986269.0',['district.hsroads.apron','district.hsroads.yard']))
  const corner=new Lot(grade,[-985,6,-361],62129)
  parcelBend(corner,rubble)
  entries.push(corner.finish('hsparcelbend','华山 · 坡顶横道与环路石墙','huashan/613986269.0',['district.hsroads.apron','district.hsroads.courts','district.hsroads.parcel']))
  for(const n of [10,11] as const){
    const upper=new Lot(grade,[n===10?-1010:-1024,10,n===10?-307:-334],931910+n)
    eastUpper(upper,n)
    entries.push(upper.finish('hseastlevel'+n,'华山 · '+n+'栋全长外廊','huashan/614119150',['district.hsroads.courts','district.hsroads.gallery','district.hsroads.terrace']))
  }
  const square=new Lot(grade,[-1016,3,-291],62103)
  parcelWalk(square,eastX,inscription)
  spurPaving(square)
  entries.push(square.finish('hsparcelwalk','华山 · 9、10 栋间广场','huashan/693383719.0',['district.hsroads.courts','district.hsroads.parcel','district.hsroads.quay']))
  const back=new Lot(grade,[-1095,1,-417],613273)
  returnView(back,inscription)
  entries.push(back.finish('hsreturn','华山路口至西湖下坡','huashan/613986273.0',['district.hsroads.yard','district.hsroads.lake','district.hsroads.north']))
  if(grade.court){
    for(const [name,way,hosts,part] of circuit){
      const lots:[Lot,string][]=[]
      const add=(pivot:Point,label:string)=>{
        const lot=new Lot(grade,pivot,Math.round(pivot[0]*319+pivot[2]*4831)>>>0)
        lots.push([lot,label])
        return lot
      }
      part.build(grade.surface,add,undefined,inscription)
      for(const [i,[lot,label]] of lots.entries()){
        const page=lot.finish('hs2-'+name+'-'+i,label,'huashan/'+way,hosts.map(h=>'district.hsroads.'+h))
        if(page.spec.faces||page.spec.clumps)entries.push(page)
      }
    }
  }
  return entries
}
