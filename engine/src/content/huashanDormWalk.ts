// SPDX-License-Identifier: MIT
// Pedestrian centre lines for the installed Huashan fronts. The old
// grid predates the east garden, the raised court at 16 and the moved
// lakeside doorways. Retain the way IDs used by the navigation archive.
import type {SurfaceData} from './surface'
import type {XZ} from './roads'
import {brickCourses,interpolate,local} from './hs2Survey'
import {aisle,apronFoot,apronBack} from './hs2Apron'
import {roadPoint} from './huashanAvenue'

import type {Vec} from './schema'
import {back,beds,lowerGallery,treeBox} from './huashanGarden'

const gardenSteps:XZ[]=[[-1034.11,-320.6],[-1031.53,-321.84],[-1031.53,-319.255],[-1030.72,-318.76],[-1029.62,-318.88],[-1029.62,-320.79]]

const northTurn:XZ=[-1029.62,-324.63]

const walks:Record<string,XZ[]>={
  'hs.path.d17-court':[[-1175.9971,-522.6529],[-1165,-518],[-1155,-520.5],[-1152.5,-523],[-1154.3,-529.11]],
  'hs.path.d17-s':[[-1143.199,-493.221],[-1133.5,-494.5],[-1129,-494.5],[-1117.72,-501.2],[-1118.13,-509.4]],
  'd02.1':[[-1205.6,-286.61],[-1205.75,-292],[-1208,-297.4],[-1208.68,-300.13]],
  'd03.1':[[-1170,-309],[-1163,-306.14],[-1151,-305.6],[-1148.98,-306.4]],
  'd03.2':[[-1113,-284],[-1110,-288],[-1105.3,-292.8],[-1103.2,-293.71]],
  'd07.3':[[-1069.03,-238.27],[-1065.6,-244.2],[-1068.4,-254.7],[-1070.11,-259.37]],
  'd10-11.3':[[-1048.44,-320.35],[-1042,-320.6],...gardenSteps,northTurn,[-1030.12,-326.35],[-1030.69,-327.43]],
  'd10-11.4':[[-1029.62,-320.79],[-1029.62,-318.88],[-1029.58,-315.73],[-1029.015,-314.703],[-1027.35,-314.6]],
  'd10-11.court':[[-1029.62,-320.79],[-1022.963,-320.765],[-1016.495,-320.813],[-1012.032,-320.836]],
  'd17-18.3':[[-1118.13,-509.4],[-1117.65,-506.48],[-1103,-512],[-1094.85,-513],[-1094.85,-521],[-1093,-527.8],[-1100.1,-530.1],[-1119.5,-528],[-1118.97,-524.61]],
  'd10-11.hallA':[[-998,-320.65],[-998.6,-316.2],[-1003.4,-316.2],[-1007.5,-316.2],[-1007.5,-320.6],[-1008.75,-320.6]],
  'd10-11.hallB':[[-998,-320.65],[-998.6,-325.12],[-1003.4,-325.12],[-1007.5,-325.12],[-1007.5,-320.6],[-1008.75,-320.6]],
  'parcel.stairs':[[-989.6,-290.56],[-988.5,-294.53],[-988.5,-298.25],[-984.12,-298.23],[-984.12,-309.3],[-983.58,-310.13],[-983.58,-312.5],[-984.45,-317],[-986.9,-320.65]],
  'd14-16.1':[[-1105.9063,-464.46192],[-1102.14738,-468.63984],[-1099.23221,-468.81497],[-1097.17056,-470.40372],[-1096.94681,-472.16562],[-1097.272,-473.834],[-1097.9243,-477.1813],[-1098.2017,-478.6045],[-1098.8,-481.69]],
  'd14-16.9':[[-1117.72,-501.2],[-1111,-509.17],[-1101.25,-509.17],[-1094.1773,-505.63893],[-1093.852,-503.9703],[-1093.1405,-500.319],[-1092.8631,-498.8958],[-1092.2,-495.5]]
}

// An upper lobby and its lower garden are separated by a retaining wall.
// Never snap the garden to the landing above it or to a tree-bed coping.
export function pedestrianFloor(s:SurfaceData,x:number,z:number){
  let take:RegExp,ceiling=Infinity
  if(x> -1045&&x< -1011.15&&z> -329&&z< -313){
    take=/^surface\.(huashan-east-walk|hsreal-lower-paving)\./
    ceiling=0
  }else if(x>=-1011.15&&x< -984.3&&z> -326&&z< -315.5){
    take=/^surface\.(hsreal-east-steps|hsreal-lower-paving)\./
    ceiling=6.06
  }else if(x> -1178&&x< -1088&&z> -531&&z< -463){
    take=/^surface\.(hs-avenue-apron|hs-avenue-walk|hs-avenue-bank-\d+|hs-lobby-decks)\./
  }else if(x> -991&&x< -965&&z> -305&&z< -278){
    take=/^surface\.hsreal-lower-paving\./
    ceiling=s.height(x,z)+1.5
  }else if(x> -1110&&x< -1093&&z> -388&&z< -379){
    take=/^surface\.(hsreal-1113-west-floor|huashan-quay-deck)\./
    ceiling=s.height(x,z)+1.5
  }else if(x> -1330&&x< -1258&&z> -374&&z< -354)take=/^surface\.d19-approaches\./
  else if(x> -1235&&x< -1221&&z> -380&&z< -366)take=/^surface\.huashan-north-concrete\./
  else if(x> -1310&&x< -1300&&z> -282&&z< -275)take=/^surface\.hs-lakeside-yard-1\./
  else return
  let y:number|undefined
  for(const q of s.levels(x,z)){
    if(!take.test(q.id)||q.y>=ceiling)continue
    y=Math.max(y??s.height(x,z),q.y)
  }
  return y
}

// The two No. 17 approaches cross both lanes at grade. Split the exact
// intersections after fitting, preserving every surveyed lane vertex.
// No proximity snapping, and no links to other streets or raised decks.
function crossAvenue(s:SurfaceData,walk:XZ[]){
  for(const id of ['1062376769.0','871201137.0']){
    const lane=s.roads?.meta.roads.find(q=>q[0]===id)?.[4]
    if(!lane)continue
    crossing:for(let i=1;i<walk.length;i++){
      const [x,z]=walk[i-1],dx=walk[i][0]-x,dz=walk[i][1]-z
      for(let j=1;j<lane.length;j++){
        const a=lane[j-1],b=lane[j],u=b[0]-a[0],v=b[1]-a[1]
        const det=dx*v-dz*u
        if(Math.abs(det)<1e-8)continue
        const t=((a[0]-x)*v-(a[1]-z)*u)/det,f=((a[0]-x)*dz-(a[1]-z)*dx)/det
        if(t<=0||t>=1||f< -1e-8||f>1+1e-8)continue
        const p:XZ=f<1e-8?a:f>1-1e-8?b:[a[0]+u*f,a[1]+v*f]
        if(p!==a&&p!==b)lane.splice(j,0,p)
        walk.splice(i,0,[...p])
        break crossing
      }
    }
  }
}

export function linkDormWalks(s:SurfaceData){
  const roads=s.roads
  if(!roads)return
  const fitted=s.west?.court??s.layers?.fit?.file.sha256==='de5e09c3a8095a6c2f332d2a9a5c59ab8fa8ecf42392033f1197da7b01cf70ba'
  for(const [id,,,,line] of roads.meta.roads){
    const key=id.startsWith('hs.walk.')?id.slice(8):id,points=walks[key]
    if(key==='parcel.arcade'&&line.length===25&&line[21][0]===-985.4){
      // The narrow opening is between the tricycle and the scooter.
      line.splice(21,3,[-983.96,-283.429],[-983.96,-286.43],[-983.96,-288.41])
    }
    if(points)line.splice(0,line.length,...points.map(([x,z]):XZ=>[x,z]))
    if(fitted&&(id==='hs.path.d17-s'||key==='d17-18.3')){
      // Both walks meet on the same tread. Start the return 16 cm
      // short of the riser so the standing capsule clears its edge.
      line[id==='hs.path.d17-s'?line.length-1:0]=[-1118.122,-509.24]
    }
    if(id==='hs.path.d17-court'&&fitted){
      // Stay on the nine surveyed treads, then round the glazed room.
      const at=(k:number,t:number):XZ=>{
        const [x,,z]=local(k,t,0)
        return [x,z]
      }
      const k=38.5,toe=interpolate(brickCourses.flat(),k,1)
      // Leave room to stand in front of the entrance frame at the far end.
      line.splice(2,line.length-2,at(k,1.81),at(k,toe-.206),
        ...Array.from({length:9},(_,i)=>at(k,toe+(i+.5)*3.7/9)),
        at(k,8.5),at(31,9.04),at(31,14.5),at(37.8,14.5),[-1153.787,-528.999])
      crossAvenue(s,line)
    }
    if(id==='hs.path.d17-s'&&fitted){
      const {t}=apronFoot(aisle)
      const at=(v:number):XZ=>{
        const [x,,z]=roadPoint(s,aisle,v)
        return [x,z]
      }
      // Sample inside each flat, clear of the separately quantised seams.
      line.splice(2,1,at(t+2.68),at(t+.22),at(apronBack-.27))
      crossAvenue(s,line)
    }
    // Mount after the 19 entrances and the avenue lanes have been fitted.
    // Restore only empty cells on the surveyed line, retaining old flags.
    const avenue=id==='1062376769.0'
    if(!avenue&&!/^hs\.(link\.d19\.|path\.d17-|walk\.d(10-11|14-16|17-18)\.)/.test(id))continue
    for(let i=1;i<line.length;i++){
      const [x,z]=line[i-1],dx=line[i][0]-x,dz=line[i][1]-z,n=Math.ceil(10*Math.hypot(dx,dz))
      for(let j=0;j<=n;j++){
        const a=x+dx*j/n,b=z+dz*j/n,k=roads.cell(a,b)
        if(k>=0&&!(roads.cost[k]&63)&&!s.isWet(a,b))roads.cost[k]|=avenue?10:(128|14)
      }
    }
  }
}

// The metre grid shortcuts over the raised tree bed. At that crossing
// keep the measured footway around its end and over the five steps.
// Return the first turn so a driver may stop before entering the footway.
export function gardenPassage(s:SurfaceData,line:Vec[],clear:(a:Vec,b:Vec)=>boolean){
  const [x,X,z,Z]=treeBox,mid=(x+X)*.5
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i]
    if(Math.min(a[0],b[0])>mid||Math.max(a[0],b[0])<mid||a[0]===b[0])continue
    const t=(mid-a[0])/(b[0]-a[0]),v=a[2]+(b[2]-a[2])*t
    if(v<z||v>Z||Math.abs(a[1]+(b[1]-a[1])*t-lowerGallery)>.15)continue
    const dir=Math.sign(b[0]-a[0])
    const turns=gardenSteps.map(([x,z]):Vec=>[x,s.roadHeight(x,z),z])
    if(dir<0)turns.reverse()
    const first=turns[0],last=turns.at(-1)!
    let from=i-1,to=i
    while(from>0&&(line[from][0]-first[0])*dir>0)from--
    while(to<line.length-1&&(line[to][0]-last[0])*dir<0)to++
    if((line[from][0]-first[0])*dir>.15||(last[0]-line[to][0])*dir>.15)continue
    const path=[line[from],...turns,line[to]]
    if(!path.every((q,j)=>!j||clear(path[j-1],q)))continue
    if(first[0]===line[from][0]&&first[2]===line[from][2])turns.shift()
    if(last[0]===line[to][0]&&last[2]===line[to][2])turns.pop()
    line.splice(from+1,to-from-1,...turns)
    return turns[0]===first?first:line[from]
  }
}

// Dismounting beside the bed often puts both feet in the vehicle's coarse
// road mask. Keep that mask. Join the apron only along a complete, live
// pedestrian sweep past the parked body, the tree and the five treads.
export function gardenDeparture(s:SurfaceData,p:Vec,to:Vec,clear:(a:Vec,b:Vec)=>boolean){
  const [x,y,z]=p,[toe,head]=gardenSteps,entry=gardenSteps.at(-1)!
  if(x<entry[0]||x>beds[0][1]||z<beds[0][3]||z>beds[1][2]||Math.abs(y-lowerGallery)>.12)return
  if(to[0]>=toe[0]&&to[0]<=back&&to[2]>=beds[0][2]&&to[2]<=beds[1][3])return
  const north:XZ[]=[[entry[0],head[1]],northTurn,[head[0],northTurn[1]],head,toe]
  for(const side of [gardenSteps.slice().reverse(),north]){
    const path=side.map(([u,v]):Vec=>[u,s.roadHeight(u,v),v])
    if(path.every((q,i)=>clear(path[i-1]??p,q)))return path
  }
}
