// SPDX-License-Identifier: MIT
// Huashan dorms 4–7. Outbound 07:47–08:37, opposite view 09:41–10:30.
// Metres along 613986271.0 and 852603770.0, positive offset on the
// dormitory side. The two service streets keep their native running beds.
import type {Group,Mesh,BufferGeometry} from 'three'
import type {SurfaceData,ContactPage} from './surface'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'
import type {Place} from './huashanGate'
import type {ParkedCar} from './huashanParking'
import {endSeven} from './huashanEastSetback'
import {roadFillets} from './hs2Pool'
import {engineeringFork,outerRelief} from './hs2StreetGrade'
import {condenser,core,drying,screen,sixBay,sixCollectors,sixLip,sixRoundel,trimDormEnds} from './hs2OuterDorm'

type LotAt=(pivot:P,label:string)=>Lot|undefined
type XZ=[number,number]
type Plane=(u:number,d:number,y:number)=>P
const mix=(a:number,b:number,t:number)=>a+t*(b-a)
const sat=(a:number)=>Math.min(1,Math.max(0,a))
const fade=(a:number)=>{const b=sat(a);return b*b*(3-2*b)}
const ramp=(t:number,a:number,b:number,k=1)=>fade((t-a)/k)*fade((b-t)/k)
const up=([x,y,z]:P,h:number):P=>[x,y+h,z]
const between=(a:P,b:P,t:number):P=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const strip=(a:P,b:P,c:P,d:P,out:number[])=>out.push(...a,...b,...c,...a,...c,...d)
const barrier=(a:P,b:P,h:number,out:number[])=>strip(up(a,-.16),up(b,-.16),up(b,h),up(a,h),out)
const line:XZ[]=[[-1353.31,-202.07],[-1324.21,-200.2],[-1300.24,-205.06],[-1275.06,-213.98],
  [-1267.42,-219.75],[-1243.11,-237.36],[-1202.17,-254.04],[-1164.45,-258.79],[-1129.67,-255.88],
  [-1090.57,-248.68],[-1069.03,-238.27],[-1057.99,-237.09],[-1049,-242.4]]
const fillet=roadFillets(line,[4.52,3.62,3.18,2.41,4.18,16.1,19.7,17.4,15.9,3.32,2.66],(j,d)=>{
  // F1181–1221: the joint turns continuously. Ease out across
  // each footway, leaving stair heads, rails and bridge ends fixed.
  if(j<5||j>8)return 0
  // F0990–92. Carry the long radius across the bank kerb at Six.
  // In the signed bend frame the bank is on the positive side.
  if(j===5&&d>0)return fade((5.98-d)/4.58)
  return fade((3.68-Math.abs(d))/2.28)
})
const seg=line.slice(1).map(([u,v],i)=>{
  const [x,z]=line[i],l=Math.hypot(u-x,v-z)
  return {x,z,l,dx:(u-x)/l,dz:(v-z)/l,t:0}
})
for(let i=1;i<seg.length;i++)seg[i].t=seg[i-1].t+seg[i-1].l
// Offset intersection at each bend. Both pieces end on one section.
const normals=line.map((_,i)=>{
  const a=seg[Math.max(i-1,0)],b=seg[Math.min(i,seg.length-1)]
  const div=1+a.dx*b.dx+a.dz*b.dz
  return [(a.dz+b.dz)/div,-(a.dx+b.dx)/div]
})
const surveyPoint:Plane=(t,d,y)=>{
  let i=0
  while(i<seg.length-1&&t>seg[i+1].t)i++
  const a=seg[i],l=t-a.t,u=normals[i],v=normals[i+1]
  return [a.x+l*a.dx+d*mix(u[0],v[0],l/a.l),y,a.z+l*a.dz+d*mix(u[1],v[1],l/a.l)]
}
const point:Plane=(t,d,y)=>{
  const [a,,b]=surveyPoint(t,d,y)
  const [x,z]=fillet(a,b)
  return [x,y,z]
}
function project(x:number,z:number):XZ{
  let best=1e9,t=0,d=0
  for(const a of seg){
    const dx=x-a.x,dz=z-a.z,s=a.l*sat((dx*a.dx+dz*a.dz)/a.l)
    const r=(dx-a.dx*s)**2+(dz-a.dz*s)**2
    if(r>=best)continue
    best=r;t=a.t+s;d=Math.sign(dx*a.dz-dz*a.dx)*Math.sqrt(r)
  }
  return [t,d]
}
// The imported strip uses perpendicular footpoints. The kerbs share
// mitred sections. Recover the section before sampling the flare, or
// Seven's outside slab expands half a metre too late.
function course(x:number,z:number,t:number,d:number,reach=1):XZ{
  for(let j=0;j<=10;j++){
    const a=seg[j]
    if(t<a.t-reach||t>a.t+a.l+reach)continue
    const m=normals[j],n=normals[j+1],dx=x-a.x,dz=z-a.z
    const cross=dx*a.dz-dz*a.dx
    const p=m[0]*a.dx+m[1]*a.dz,q=n[0]*a.dx+n[1]*a.dz
    const station=(dx*a.dx+dz*a.dz-cross*p)/(1+cross*(q-p)/a.l)
    if(station>=0&&station<=a.l)return [a.t+station,cross]
  }
  return [t,d]
}
// The two imported road meshes either side of the junction have
// half widths 2.20 and 2.15 m. Exclude the 2.20 m door spurs on
// the eastern run. Cover the gap under the upstand between samples.
function roadPoint(x:number,z:number,t:number,d:number):XZ{
  if(t<=13.5||t>=301.53||Math.abs(d)>=(t<81?2.24:2.18))return fillet(x,z)
  const [at,cross]=course(x,z,t,d)
  const half=at<seg[3].t?2.2:2.15
  const span=curbWidth(at,cross)+.076*ramp(t,13.5,301.53,1.6)
  const [u,,v]=point(at,cross*span/half,0)
  return [u,v]
}
const terrain=(s:SurfaceData,[x,,z]:P)=>s.height(x,z)
const street=(s:SurfaceData,t:number,sign=1)=>terrain(s,point(t,sign*1.91,0))
const guardRuns=[
  [68.97,82.17],
  [94,109.54],[113.28,138.1],[141.88,155.3],
  [169.25,190.1],[193.84,205.62],[209.58,230.04],
  [240.92,249.05],[253.02,283.77]
]
const wells=(t:number)=>{
  let f=0
  for(const [a,b] of guardRuns)if(t>a&&t<b)f=ramp(t,a,b,2.37)
  return f
}
// F1022–27 and F1171–79: the parked row sits in a short flare on
// Seven's side. Bring both kerb and flags back before the side walk.
const sevenFlare=(t:number)=>fade((t-293.08)/2.82)*fade((301.48-t)/2.27)
const shoulder=(t:number)=>4.16+.43*ramp(t,61,282,10)-.034*ramp(t,34,55,4)+.983*sevenFlare(t)
const sevenKerb=(t:number,side:number)=>side<0?.264*ramp(t,287.5,297.3,4.6):
  .224*fade((t-287.5)/5.5)*fade((301.48-t)/2.27)+1.212*sevenFlare(t)
// At F0940–42 the pale joint above the hydrant is still at full
// height. The bank runs out just beyond it, beside the forked tree.
const stoneTop=(t:number)=>2.22+.09*fade((t-20)/9)-1.73*fade((t-31.47)/3.34)-.58*fade((t-58)/14)
const bendWall=(t:number)=>mix(.485+.067*t,stoneTop(t),fade((t-10.4)/7.4))
// W08K, F0941–43. The bank of office windows and the blue 4 are
// behind the western staircase. Keep the rear parapet and both ends
// fixed. The through section is common to the shell and its contacts.
const officeDepth=6.65
function officeZ(x:number,z:number){
  if(x<=-1324.74||x>=-1292.95||z<=-223.94||z>=-205.75)return z
  const west=sat((x+1324.74)/3.76),east=sat((-1292.95-x)/9.93)
  return z-officeDepth*west*east*sat((z+223.94)/10.04)
}
const officeFloor=(x:number,z:number)=>-1.16+.058*(x+1324)+.013*(z+208)
// Opposite Four's west stair a remnant of the old raised planter
// extended into the southbound wheel path. The masonry has its own
// foundation, so ease out the old half-metre residual on the kerb only.
export const outerArea=(x:number,z:number)=>x> -1338&&x< -1329&&z> -206&&z< -201
export function outerFine(x:number,z:number,old:number){
  return Math.round(old*(1-ramp(x,-1338,-1329,1.5)*ramp(z,-206,-201,1)))
}
// The grass between road and buildings is a separate grade. Stop short
// of all original doorway treads and leave the 346/347/348 paths intact.
export function grade(x:number,z:number,old:number){
  if(x< -1351||x> -1051||z< -269||z> -182)return old
  // Carry the level of the side road to the return below No.4. The
  // high terrace behind the retaining wall has its own independent cap.
  if(x> -1340&&x< -1325&&z> -227.7&&z< -218.5){
    const w=fade((x+1340)/2.45)*fade((-1325-x)/5.3)*fade((z+227.7)/3.7)*fade((-218.5-z)/1.84)
    const apron=-3.333+.05*(z+224)+.03*(x+1335)
    old=mix(old,Math.min(old,apron),w)
  }
  if(x> -1075&&x< -1062&&z> -235.1&&z< -209.6){
    // The bank continues beyond the landing. Taper the soil beneath
    // the connector into the original approach, clear of the cabinets.
    const axis=-1069.03+(z+238.27)*.083
    const weight=fade((z+235.1)/1.15)*fade((4.12-Math.abs(x-axis))/2.64)
    const h=1.01+.567*sat((z+234.39)/3.88)
    return mix(old,Math.max(old,h),weight*(1-fade((z+227.65)/14.5)))
  }
  if(x> -1098.2&&x< -1068.8&&z> -261.4&&z< -247.37){
    // Cut the grass below Seven's white flight, down to the sheltered
    // court. Keep the existing wall and door landing at their own levels.
    const [station,d]=project(x,z)
    const run=ramp(x,-1098.2,-1070,1.88)*ramp(z,-261.4,-250.65,1.63)*fade((d-4.11)/1.19)
    const west=ramp(x,-1098.2,-1086.26,1.82)*ramp(z,-261.4,-253.32,1.55)*fade((d-3.87)/.79)
    const corridor=ramp(station,282.4,291.18,2.15)*ramp(z,-259,-247.37,1.45)
    const y=.396+.624*sat((z+255.7)/7)
    // Carry the cut under the last pier. The original door and the
    // stair head at Z=-260 keep their surveyed levels.
    const pier=ramp(x,-1073.5,-1068.8,1.16)*ramp(z,-261.23,-253,1.15)
    // Leave clearance at the low corner of the ramp footing where the
    // coarse terrain triangle also spans the much higher east approach.
    const footing=.086*pier*ramp(z,-257.5,-253.6,1.14)
    return mix(old,Math.min(y-footing-.067*west,old),Math.max(run,corridor,pier,west))
  }

  const [t,d]=project(x,z)
  if(outerArea(x,z)){
    const h=-2.025+.068*(x+1336)+.012*(z+204)
    old=mix(old,h,ramp(x,-1338,-1329,1.5)*ramp(z,-206,-201,1))
  }
  if(t>27&&t<114&&d> -25&&d<19){
    // Continue the fork over the side streets, releasing the grade
    // before the office floor, the inner street and Engineering.
    const [station,side]=course(x,z,t,d,5)
    const apron=ramp(station,51,109,18)
    const bank=fade((side+10+14*apron)/(5+14*apron))
    const dorm=fade((10+9*apron-side)/(5+9*apron))
    old+=outerRelief(station)*bank*dorm*fade((-188-z)/7)
  }
  if(d< -4.45&&d> -16){
    const wall=stoneTop(t)*ramp(t,6,72,5)
    const bank=1.13*ramp(t,89,297,19)+1.29*ramp(t,123,297,26)
    // F0984–1001, F1207–1216: the toe starts just behind the outer
    // edging. Keep the crown of the ridge and the return grade intact.
    const toe=4.45+.069*ramp(t,144,281,13)*ramp(t,138,198,12)
    // The toe under the whitewashed cluster is a gentler shelf.
    // Its rear grade still meets the ridge beyond the bent trunks.
    const rise=mix(5.4,3.68,ramp(t,138,198,12))+1.19*ramp(t,158,183,7)
    const slope=fade((-d-toe)/rise)*fade((16+d)/5.4)
    // A higher, continuous crest sits behind the whitewashed row in
    // f0985–93. Drop back to the registered heights at the next grove.
    const ridge=(.91*ramp(t,139,169,7)+.72*ramp(t,177,195,5))*ramp(-d,8.04,14,2.32)
    return old+Math.max(wall*ramp(-d,4.45,15,2.6)*sat((15+d)/7),bank*slope+ridge)
  }
  if(x> -1324.8&&x< -1299&&z> -221.9&&z< -204.22){
    // The lawn continues level with the footway under the projecting
    // offices. Return to the existing bank before the rear gallery.
    // F0947–53 and the return F1244–49. At the bend, a cut bounded
    // only in world coordinates crosses the joint and pulls the dorm
    // wheel track down towards the offices. Start it behind the kerb.
    const w=fade((x+1324.8)/3.4)*fade((-1299-x)/5.1)*
      fade((-204.22-z)/2.16)*fade((z+221.9)/4.25)*fade((d-2.94)/2.06)
    old=mix(old,Math.min(old,officeFloor(x,z)-.086),w)
  }
  if(d<=3.22||d>=11.5)return old
  if(t>8&&t<72){
    const y=-3.21+.0683*t
    old=mix(old,Math.min(old,y+.049),ramp(t,8,72,5)*ramp(d,3.22,10.7,2.48))
  }
  const depth=t<156?.94:t<235?1.09:.83
  return old-depth*wells(t)*ramp(d,4.13,10.95,2.68)
}
// Six real tree rows formerly occupied the stair approach, upper walk
// or parked ranks. The outbound and return views put the tall crowns on
// the bank. Move the existing roots, including the registered trunks.
const treeRows=[
  [-1329.07,-203.67,34.91,-4.64,5.84,13.05,1,.465],[-1280,-217.7,67.2,-6.34,4.86,13.08,0],
  [-1255.7,-233.5,111.14,-5.52,5.08,11.81,2],[-1151.8,-262.1,201.45,-5.66,3.14,12.44,1],
  [-1116.82,-256.77,239.88,-5.46,5.13,12.23,0],[-1098.33,-253.97,260.43,-5.17,5.26,11.82,2]
]
// F1029–33. The two near stems behind the white post have separate,
// narrow white collars. Reuse the stock trees and their trunk contacts.
const eastRow=[
  [12138,-1060.7,-229.8,-1062.39,-226.54,3.76,11.62,0],
  [4547,-1052.39,-223.59,-1055.37,-224.72,3.09,9.62,1],
  [8579,-1048.4,-229.5,-1044.87,-226.8,3.21,10.33,0]
]
const eastSaplings=[
  [-1061.79,-220.36,3.01,10.83],[-1058.85,-222.86,2.51,9.46],
  [-1050.21,-224.89,3.57,9.89],[-1048.26,-221.01,2.65,10.2],
  [-1039.44,-226.13,2.86,10.61]
]
export function tree(x:number,z:number):[number,number,number,number,number,number?]|undefined{
  if(x> -1062&&x< -1048&&z> -231&&z< -222)
    for(const [,a,b,u,v,r,h,code] of eastRow)
      if(Math.abs(x-a)<.025&&Math.abs(z-b)<.025)return [u,v,r,h,code]
  // The raised bank above the height field carries 8313 and 11821.
  // Retain 124 and 176 mm of cover at the axes for the downhill edges.
  if(Math.abs(x+1317.7)<.025&&Math.abs(z+195.1)<.025)return [x,z,7.62,17.57,1,.142]
  if(x< -1330||x> -1098||z< -263||z> -203)return
  for(const [a,b,t,d,r,h,kind,root] of treeRows)if(Math.abs(x-a)<.025&&Math.abs(z-b)<.025){
    const [u,,v]=point(t,d,0)
    return root===undefined?[u,v,r,h,kind]:[u,v,r,h,kind,root]
  }
}
// Gaps between the surveyed stems on the bank. Positions in the
// occluded stretches interpolate the row visible on both passes.
const bankTrees=[
  [94.8,1.21],[101.3,.84],[106.2,1.14],[116.4,.91],[121.8,1.31],[128.65,.78],
  [140.56,1.32],[146.48,1.61],[152.53,1.58],[155.52,1.59],[162.55,1.89],
  [166.704,1.93],[174.67,1.58],[180.57,1.82],[187.31,1.33],[191.94,1.64],
  [206.56,1.21],[212.43,.76],[217.11,1.15],[225.84,.94],[232.1,1.54],
  [246.67,.91],[253.28,1.13],[266.22,.87],[272.73,1.04],[278.48,.93]
]
const bankRoot=(s:SurfaceData,t:number,gap:number)=>{
  // Preserve the surveyed offset where the trunk clears the edging.
  const setback=Math.max(bankLine(t)+gap,pathEnd(t,-1)+.114+.045*bankRadius(t))
  const p=point(t,-setback,0)
  p[1]=terrain(s,p)-.093
  return p
}
// The younger trees opposite Six have a high, slender stem and
// separated crowns. Use the same radius to size the trunk collider.
const bankRadius=(t:number)=>mix(4.24+.45*Math.cos(t),2.27+.283*Math.cos(t)+1.36*ramp(t,143,202,7),ramp(t,119,231,17))
export function crowns(s:SurfaceData,trees:{p:P;radius:number;h:number;code:number;white:number}[]){
  const stems=[
    [-1336.27,-220.77,4.36,10.64,1,1.02],[-1331.87,-221.38,4.65,11.75,0,1.1],
    [-1341.76,-207.66,4.71,10.65,1,.67],[-1346.04,-194.26,6.68,12.6,0,1],
    [-1351.54,-192.63,6.31,13.6,1,.91],[-1356.48,-180.85,5.44,11.2,2,0]
  ]
  for(const [x,z,radius,h,code,white]of stems)
    trees.push({p:[x,s.height(x,z)-.093,z],radius,h,code,white})
  for(const [x,z,radius,h]of eastSaplings)
    trees.push({p:[x,s.height(x,z)-.086,z],radius,h,code:0,white:1.21})
  for(const [t,gap] of bankTrees){
    const p=bankRoot(s,t,gap)
    trees.push({p,radius:bankRadius(t),h:11.81+1.23*Math.sin(t*.65)-2.11*ramp(t,147,188,7),
      code:t>135&&t<200?Number(gap>1.6):Math.round(t)%2,white:1.24+.11*Math.sin(t)})
  }
}

export function paint(s:SurfaceData,heights:Map<number,number>){
  if(!s.west?.court)return
  const a=s.trees
  for(const [id,,,x,z] of eastRow)
    if(Math.hypot(a[6*id]-x,a[6*id+2]-z)<.04)heights.set(id,1.18)
  // F1021–25. The leaning trunk just beyond Seven's east flight
  // has a limewashed foot. Retain its mapped root and collision.
  const eastStairTree=8580
  if(Math.hypot(a[6*eastStairTree]+1071.85,a[6*eastStairTree+2]+255.27)<.04)
    heights.set(eastStairTree,1.064)
  for(let i=0;i<a.length;i+=6){
    const x=a[i],z=a[i+2]
    if(x< -1345||x> -1070||z< -260||z> -187||a[i+4]<5)continue
    const [t,d]=project(x,z)
    if(d< -3.68&&d> -11.64&&t>16&&t<290)heights.set(i/6,1.231+.093*Math.sin(t*.838))
  }
}
const planterDrop=(x:number,z:number)=>.765*fade((x+1344.4)/5.85)*fade((z+209.46)/2.81)
// On the western end of Seven the four red courses terminate one bay
// earlier than the elevated, five-course east wing. Keep the tower and
// east undercroft. The cutting line is the surveyed first roof return.
const sevenCap=15.27
const sevenSetback=(z:number)=>-1119.59+(z+262.1)*.45/13.28
const sevenWest=(x:number,z:number)=>x-sevenSetback(z)
function trimSeven(g:BufferGeometry){
  const p=g.getAttribute('position'),c=g.getAttribute('color'),n=g.getAttribute('normal'),ix=g.index
  if(!ix||p?.count!==38033||!c||!n||Math.abs(p.getX(0)+1115.949)>.012)return
  // Preserve all original attributes and indices on the retained bays.
  // Only the triangles straddling the terrace need extra intersection
  // vertices. Reuse the slots vacated by the removed row of windows.
  const src=(i:number)=>[p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),
    c.getX(i),c.getY(i),c.getZ(i),c.getW(i)]
  const extra:number[][]=[]
  const row=(i:number)=>i<0?extra[-1-i]:src(i)
  const cut=(v:number[],side:(p:number[])=>number)=>{
    const out:number[]=[]
    for(let i=0;i<v.length;i++){
      const l=v[i],r=v[(i+1)%v.length],a=row(l),b=row(r),u=side(a),w=side(b)
      if(u>=0)out.push(l)
      if(u*w<0)out.push(-extra.push(a.map((x,j)=>mix(x,b[j],u/(u-w)))))
    }
    return out
  }
  const faces:number[]=[],used=new Uint8Array(p.count)
  const add=(v:number[])=>{
    for(let j=1;j+1<v.length;j++)faces.push(v[0],v[j],v[j+1])
  }
  for(let i=0;i<ix.count;i+=3){
    const a=ix.getX(i),b=ix.getX(i+1),d=ix.getX(i+2)
    if(Math.max(p.getY(a),p.getY(b),p.getY(d))<=sevenCap+.0001||
      (sevenWest(p.getX(a),p.getZ(a))>=0&&sevenWest(p.getX(b),p.getZ(b))>=0&&sevenWest(p.getX(d),p.getZ(d))>=0)){
      faces.push(a,b,d)
      continue
    }
    const v=[a,b,d]
    add(cut(v,q=>sevenCap-q[1]))
    add(cut(cut(v,q=>q[1]-sevenCap),q=>sevenWest(q[0],q[2])))
  }
  for(const i of faces)if(i>=0)used[i]=1
  const ids=new Map<number,number>()
  let next=0
  for(const id of faces)if(id<0&&!ids.has(id)){
    while(next<p.count&&used[next])next++
    if(next>=p.count)return
    ids.set(id,next++)
  }
  for(const [id,i] of ids){
    const [x,y,z,a,b,d,r,v,w,k]=row(id),l=Math.hypot(a,b,d)||1
    p.setXYZ(i,x,y,z)
    n.setXYZ(i,a/l,b/l,d/l)
    c.setXYZW(i,r,v,w,k)
  }
  for(let i=0;i<faces.length;i++)if(faces[i]<0)faces[i]=ids.get(faces[i])!
  g.setIndex(faces)
  p.needsUpdate=n.needsUpdate=c.needsUpdate=true
  g.computeBoundingBox()
  g.computeBoundingSphere()
}
function sevenFaces(row:ContactPage,p:Float32Array){
  const slab=row.kind==='architecture-balcony-693341424'
  const guard=row.kind==='architecture-guard-693341424'
  const upright=row.kind==='wall-walls'||row.kind==='wall-ground'
  if(!slab&&!guard&&!upright)return
  for(let i=0;i<p.length;i+=9){
    const high=Math.max(p[i+1],p[i+4],p[i+7])
    if(high<=sevenCap)continue
    const west=Math.min(p[i],p[i+3],p[i+6])
    if(west< -1127||west> -1119.31||Math.min(p[i+2],p[i+5],p[i+8])< -277.66||
      Math.max(p[i+2],p[i+5],p[i+8])> -258.66)continue
    const broad=Math.max(p[i],p[i+3],p[i+6])-west>7
    for(let j=i;j<i+9;j+=3){
      const x=p[j],y=p[j+1],z=p[j+2]
      if(upright){
        // These survey walls used to be tall straight rectangles.
        // Continue the two upper steps separately on the setback line.
        if(y>23)p[j+1]=sevenCap+1.02
      }else if(broad&&high>18){
        // The projected balcony slabs use one long rectangular pair of
        // triangles per span. Retract both edges on the original axes.
        const rear=z< -267
        const slope=rear?.14076:.12595
        const depth=high>20?6.46:0
        const u=(depth-sevenWest(x,z))/(1-.45/13.28*slope)
        if(u>0){p[j]=x+u;p[j+2]=z+slope*u}
      }else if(guard&&y>sevenCap){
        // Short post courses now lie inside the solid terrace parapet.
        p[j+1]=sevenCap+(y-sevenCap)*.116
      }
    }
  }
}
// One plan adjustment for the installed shell, the lower walls and
// the generated galleries. Never shear an upper floor in elevation.
// Hide the old square return inside the replacement stone coping. Move
// both its stepped base and the matching physics vertices as one unit.
function cornerBase(x:number,y:number,z:number){
  return x> -1344.77&&x< -1342.52&&z> -212.82&&z< -206.94&&y<-.67
}
// The old 2.2 m planter lip cuts across the walk at Four. The new
// planted edge follows the outside of the flags (F0943–0947).
const oldLip=(x:number,z:number)=>x> -1320.32&&x< -1318.03&&z> -205.1&&z< -204.27
function fourCorner(x:number,z:number):XZ{
  const k=fade((-1328-x)/9)*fade((-211.9-z)/9.8)*fade((z+229)/4.7)
  return [x+2.73*k,z+2.76*k]
}
// Original lamp sockets and stations on the rebuilt road. F0988–0992
// and F0993/0996/0998 respectively track the two lights by Six.
// Keep every translated socket in its original 32 m contact tile.
const lights=[
  [-1260.84,1.92,-228.44,100.33],[-1236.9,2.07,-236.46,113],
  [-1208.19,2.16,-248.15,168.92],[-1178.75,2.27,-253.78,193.4],
  [-1151.58,2.46,-254.52,215.97],[-1118.17,2.4,-250.53,249.33],
  [-1088.78,1.45,-244.28,280.33]
]
const sixLights=lights.slice(2,4)
// F0966–0969 and F1221–1225 put the post beside the red basket
// bicycle on the grass behind the path, still in its original tile.
const socket=(t:number)=>point(t,t===113?-4.876:t===168.92?-5.584:t===193.4?-5.12:
  t>110?-bankLine(t)-.78:edgeWidth(t)+.29,0)
function lampPoint(s:SurfaceData,x:number,y:number,z:number,visual=false):P|undefined{
  for(const [a,h,b,t] of lights)if(Math.abs(x-a)<1.95&&Math.abs(z-b)<2.13){
    const bank=t>110
    const p=socket(t)
    // Fit the lamp head and post separately, and bed the square
    // concrete socket below the soil. The shaft starts inside it.
    const shaft=bank&&Math.hypot(x-a,z-b)<.34
    const six=t===168.92||t===193.4
    const width=shaft?(six?.47:.58):t===168.92?.715:1
    // The long arm is normal to the road after the bend. Rotate the
    // complete fixture with its post, using the same axis for contact.
    const angle=t===168.92?.274:0,cs=Math.cos(angle)*width,sn=Math.sin(angle)*width
    const lift=t===193.4?1.04*fade((y-h-1)/4):0
    const height=visual&&shaft&&y<h+.25?y-h-(six?.326:.237):y-h+lift
    return [p[0]+cs*(x-a)-sn*(z-b),(bank?terrain(s,p):walkY(s,t))+height,p[2]+sn*(x-a)+cs*(z-b)]
  }
}
export function contact(row:ContactPage,p:Float32Array,grade:WestGrade){
  if(row.kind.endsWith('-693341427')){
    for(let i=0;i<p.length;i+=3)p[i+2]=officeZ(p[i],p[i+2])
  }
  if(row.kind==='wall-ground'&&row.z===-224&&(row.x===-1344||row.x===-1312)){
    // The long wall is split between two collision pages at its diagonal.
    for(let i=0;i<p.length;i+=9){
      if(Math.abs(Math.max(p[i+1],p[i+4],p[i+7])-20.83)>.015)continue
      for(let j=i;j<i+9;j+=3)p[j+2]=officeZ(p[j],p[j+2])
    }
  }
  if(row.key==='surface.wall-ground.-42.-7'){
    for(let i=0;i<p.length;i+=9){
      if(oldLip(p[i],p[i+2])&&oldLip(p[i+3],p[i+5])&&oldLip(p[i+6],p[i+8])){
        p[i+1]-=.8;p[i+4]-=.8;p[i+7]-=.8
      }
    }
    return
  }
  if(row.kind==='hsreal-lamp'){
    for(let i=0;i<p.length;i+=3){
      const pole=lampPoint(grade.surface,p[i],p[i+1],p[i+2])
      if(pole)p.set(pole,i)
    }
    return
  }
  if(row.z===-288&&(row.x===-1152||row.x===-1120))sevenFaces(row,p)
  if(row.kind!=='hsreal-wall'||row.x< -1376||row.x> -1312||row.z!==-224)return
  for(let i=0;i<p.length;i+=3){
    const x=p[i],z=p[i+2]
    if(cornerBase(x,p[i+1],z)){
      p[i]+=2.16
      continue
    }
    if(x> -1344.75&&x< -1328&&z> -223.87&&z< -211.9){
      const [u,v]=fourCorner(x,z);p[i]=u;p[i+2]=v
    }
    if(x> -1344.6&&x< -1325.5&&z> -212.8&&z< -205.07&&p[i+1]<.6)p[i+1]-=planterDrop(x,z)
  }
}
const touched=new WeakSet<BufferGeometry>()
// The old WSP kerb is separate from both the road GLB and the new
// flagstones. Its two bands cross the outer wheels near the western
// bend. The two iron covers remain visible, flush with the concrete.
export function drape(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  if(ox===-1320&&oz===-217||ox===-1321&&oz===-203){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const k=ink[j+3]
      if((k===40||k===41)&&oldLip(ox+p[i]*q,oz+p[i+2]*q))p[i+1]-=Math.round(.8/q)
    }
  }
  // Retire only the brown apron below the new approach at No. 5.
  // Keep the existing steps (kind 40) and the walk beyond them.
  if(band===0&&ox===-1262&&oz===-218||band===1&&ox===-1272&&oz===-232){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      if(ink[j]!==170||ink[j+1]!==148||ink[j+2]!==122||ink[j+3]!==0)continue
      const x=ox+p[i]*q,z=oz+p[i+2]*q
      if(x< -1274.55||x> -1267.8||z< -228.6||z> -221.22)continue
      const h=Math.round((s.height(x,z)-.057-oy)/q)
      if(Math.abs(h)<32768)p[i+1]=Math.min(p[i+1],h)
    }
  }
  // The 4 m old verge patch ran across the new corner walk. The
  // concrete, bedding and turf have independent paint ids in the WSP.
  const pad=32768*q
  if(ox+pad> -1345.2&&ox-pad< -1326.7&&oz+pad> -227.63&&oz-pad< -209.4){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const x=ox+p[i]*q,z=oz+p[i+2]*q,y=oy+p[i+1]*q
      const elbow=x> -1339.5&&x< -1326.7&&z> -227.63&&z< -220.07
      if(!elbow&&(x< -1345.2||x> -1334.2||z< -224.4||z> -209.4)||y>1.54)continue
      const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2],mat=ink[j+3]
      if(mat>=100&&mat<=103||mat===5&&rgb===0x797b77||
         mat===0&&(rgb===0xaeaa99||rgb===0xb5ad99||rgb===0x8d867a)){
        const dy=Math.round((s.height(x,z)-.327-oy)/q)
        if(Math.abs(dy)<32768)p[i+1]=Math.min(p[i+1],dy)
      }
    }
  }
  const lip=band===1&&((ox===-1337&&oz===-203)||(ox===-1321&&oz===-203))
  const grate=band===2&&((ox===-1333&&oz===-199)||(ox===-1316&&oz===-206))
  if(q!==.0005||!lip&&!grate)return
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const k=ink[j+3],color=(ink[j]<<16)|(ink[j+1]<<8)|ink[j+2]
    const edge=k===40&&color===0x99958a||k===41&&color===0x7e776a
    const lid=k===0&&(color===0x515b5c||color===0x8f9494)
    if(!edge&&!lid)continue
    const x=ox+p[i]*q,z=oz+p[i+2]*q,[t,d]=project(x,z)
    if(t<6.36||t>74.64||Math.abs(d)>2.81)continue
    const h=Math.round((s.height(x,z)+(lid?.069:-.056)-oy)/q)
    if(h>=-32768&&h<32768)p[i+1]=Math.min(p[i+1],h)
  }
}
const hedgeColors=[13,17,23,25,31]
const planterColors=[21,24,33,44,53,59,72]
export function meshes(root:Group,grade:WestGrade){
  root.traverse(o=>{
    const node=o as Mesh,g=node.geometry,k=node.name
    if(!node.isMesh||touched.has(g))return
    if(k==='hslane-693341424-0'||k==='hslane-693341425-0'){
      const seven=k==='hslane-693341424-0'
      if(seven)trimSeven(g)
      trimDormEnds(g,seven)
      touched.add(g)
      return
    }
    if(k==='hslane-entries-mesh'){
      // Only the old d07.3 strip, including its two orange edging
      // courses. Its beveled toe ran across the footway into road 167.
      const p=g.getAttribute('position'),ix=g.index
      if(!ix||p?.count!==13266||Math.abs(p.getX(1558)+1068.964)>.01||Math.abs(p.getZ(1558)+240.432)>.01)return
      const out:number[]=[]
      for(let j=0;j<ix.count;j+=3){
        const i=ix.getX(j)
        if(i<1558||i>=2386)out.push(i,ix.getX(j+1),ix.getX(j+2))
      }
      if(out.length<ix.count)g.setIndex(out)
      touched.add(g)
      return
    }
    const ground=/^hs(porch|lake|lane)-road_mesh-0$/.test(k)
    const lamp=/^hs(porch|lake|lane)-lamp-0$/.test(k)
    const four=k==='hsporch-693341427-0'
    const turf=/^hs(porch|lake|lane)-verge-0$/.test(k)
    if(!ground&&!lamp&&!four&&!turf)return
    const p=g.getAttribute('position'),c=g.getAttribute('color')
    if(!p||!c)return
    const hide=new Set<number>()
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if(x< -1354||x> -1047.52||z< -266||z> -192)continue
      const r=Math.round(c.getX(i)*255)
      if(k==='hsporch-road_mesh-0'){
        const fork=engineeringFork(x,z)
        if(fork!==undefined&&fork>=2.27){
          // The porch GLB was mounted at the previous fork elevation.
          // Seat the road, lines, low kerb and gully independently.
          const curb=r===106
          if(r===32||r===172||r===177||r===7||r===27||curb||r===48){
            const road=grade.surface.height(x,z)+.068
            const skirt=r===48||curb&&y<grade.survey.height(x,z)-.4
            const lift=r===32?0:skirt?-.75:curb?.037:r===7?.011:.006
            p.setY(i,road+lift)
            continue
          }
        }
      }
      if(four){
        const shifted=officeZ(x,z)
        if(shifted!==z){
          p.setZ(i,shifted)
          continue
        }
        // The old short planter end occupied the new through footway.
        if(cornerBase(x,y,z)){
          p.setXYZ(i,x+2.16,y,z)
          continue
        }
        if(x< -1330.9&&z< -211.4&&z> -224&&y<1.96&&(r===128||r===100)){
          hide.add(i)
        }
        // The corner downpipe terminates on the planter cap, not on
        // the lower track pavement in front of the retaining wall.
        if(r===233&&x< -1341.12&&z< -222.03&&y<=1.941){
          p.setXYZ(i,-1341.194+.47*(x+1341.194),Math.max(y,-1.314),-222.247+.54*(z+222.247))
        }
        if(x< -1328&&z< -211.9&&z> -223.87){
          const [u,v]=fourCorner(p.getX(i),p.getZ(i))
          p.setXYZ(i,u,Math.max(p.getY(i),-.48),v)
        }
        if(y<1&&z> -212.8&&z< -205.07&&x< -1325.45){
          if(hedgeColors.includes(r))hide.add(i)
          if(planterColors.includes(r)){
            p.setY(i,y-planterDrop(x,z))
            const gray=r===21?.138:r===72?.387:.212+r*.0015
            c.setXYZ(i,gray,gray*.978,gray*.916)
          }
        }
        continue
      }
      const [t,d]=project(x,z)
      if(t<.01||t>lastStation)continue
      if(turf){
        if(x> -1339.6&&x< -1326.7&&z> -227.6&&z< -220.06){
          p.setY(i,Math.min(y,grade.surface.height(x,z)-.145))
          continue
        }
        const lowerCourt=x> -1092&&x< -1068.8&&z> -261.4&&z< -247.37
        if(lowerCourt||d>2.03&&d<11.6)p.setY(i,Math.min(y+grade.delta(x,z),grade.surface.height(x,z)-.026))
        continue
      }
      if(Math.abs(d)>4.29)continue
      if(lamp){
        const pole=lampPoint(grade.surface,x,y,z,true)
        // The two lamps at Six have a round return behind the post,
        // not the long diagonal stay on the other imported fixtures.
        if(pole&&sixLights.some(([a,h,b])=>
          Math.hypot(x-a,z-b)<.06&&y-h>5.01&&y-h<5.1))hide.add(i)
        if(pole)p.setXYZ(i,...pole)
        if(r<160)c.setXYZ(i,.69,.702,.68)
      }else if(t>271.84&&t<273.6&&r===106&&d>2.5&&d<3.6){
        // The old spur at Seven terminates beneath the wider street.
        p.setY(i,Math.min(y,grade.surface.height(x,z)+.025))
      }else if(Math.abs(d)<2.33){
        // The original lane has repeated zebra fans and white edge
        // paint. Both film directions show plain jointed concrete.
        if(r===172||r===177)hide.add(i)
        if(r===32||r===106&&Math.abs(d)>1.88){
          const f=fade((t-4.23)/5.6)
          const [u,v]=roadPoint(x,z,t,d)
          const worn=.081*widen(t)*fade((310-t)/12)
          c.setXYZ(i,mix(.219,.161,f)+worn,mix(.213,.171,f)+worn,mix(.202,.186,f)+.72*worn)
          const y=grade.surface.height(u,v)
          if(r===32||p.getY(i)>y-.42)p.setXYZ(i,u,y+bedLift(t)+(r===106?.003:0),v)
        }
      }
    }
    if(hide.size&&g.index){
      const ix=g.index,out:number[]=[]
      for(let j=0;j<ix.count;j+=3){
        const a=ix.getX(j),b=ix.getX(j+1),c=ix.getX(j+2)
        if(!hide.has(a)&&!hide.has(b)&&!hide.has(c))out.push(a,b,c)
      }
      if(out.length<ix.count)g.setIndex(out)
    }
    p.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere()
    if(ground||lamp||four)c.needsUpdate=true
    touched.add(g)
  })
}


const ends=[6.4,74.6,85.7,158.8,235.5,296.3,317.73]

// Original concrete is 68 mm above the survey grid. Sample the same
// crowned cross section for vehicle queries and physical contact. No
// second visible street is drawn on top of the imported road.
const lastStation=seg[seg.length-1].t+seg[seg.length-1].l
const bedLift=(t:number)=>.068*fade((lastStation-t)/3.75)
// The entry is square to the building, while the road bends to the
// east. Match every footway station at the toe, including midpoints.
const sevenLip=[268.3,269,293.08,295.9,299.21,301.53,301.72,302.35,302.98,303.61,304.24,304.43]
// Use the same corner stations on both sides of the road-to-curb seam.
function sections(start:number,end:number){
  const anchors=[start,...seg.map(q=>q.t),...sevenLip,...ends,end]
    .filter(v=>v>=start&&v<=end).sort((a,b)=>a-b)
  const cuts:number[]=[]
  for(let i=1;i<anchors.length;i++){
    const a=anchors[i-1],b=anchors[i]
    const n=Math.ceil((b-a)/(a>=268.3&&b<=301.53?.235:.719))
    for(let k=1;k<=n;k++)cuts.push(mix(a,b,k/n))
  }
  return cuts
}
function bed(s:SurfaceData,start:number,end:number,deck:number[]){
  if(start===ends[0])start=0
  if(end===ends[ends.length-1])end=lastStation
  // Near the court cut the grade changes within the last 20 cm.
  const fractions=end===296.3?[-1,-.568,0,.25,.5,.75,.94,1]:
    start===0?[-1,-.75,-.5,-.25,0,.25,.5,.75,1]:[-1,-.568,0,.568,1]
  const row=(t:number)=>fractions.map(f=>{
    const p=point(t,f*curbWidth(t,f),0)
    p[1]=terrain(s,p)+bedLift(t)
    return p
  })
  let a=row(start)
  for(const t of sections(start,end)){
    const b=row(t)
    for(let k=0;k<fractions.length-1;k++)strip(a[k],b[k],b[k+1],a[k+1],deck)
    a=b
  }
}
export function pavement(s:SurfaceData,x:number,z:number){
  if(x< -1354||x> -1047.51||z< -265||z> -194)return
  if(x> -1279.5&&x< -1267.4&&z> -236.8&&z< -222){
    const y=s.levels(x,z).find(p=>p.id.startsWith('surface.architecture-steps-way-865860588-')||
      p.id.startsWith('surface.hs2-outer-3-deck'))?.y
    if(y!==undefined)return y
  }
  // The west turn at No. 7 crosses its sunken court twice, on
  // different floors. Use the upper platform or tread where present.
  if(x> -1096.62&&x< -1071.61&&z> -260.45&&z< -247.39){
    let y:number|undefined
    for(const p of s.levels(x,z)){
      const entry=p.id.startsWith('surface.architecture-entry-2-693341424.')&&Math.abs(p.y-2.67)<.024
      if((entry||p.id.startsWith('surface.hs2-outer-5-deck-'))&&
         (y===undefined||p.y>y))y=p.y
    }
    if(y!==undefined)return y
  }
  if(x> -1071.62&&x< -1064.1&&z> -260.09&&z< -241.98){
    const y=s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-outer-6-deck'))?.y
    if(y!==undefined)return y
  }
  const [t,d]=project(x,z)
  if(t>lastStation||d< -5.22||d>9.16)return
  if(d>5.22&&!doors.some(([u])=>Math.abs(t-u)<1.68))return
  const h=s.height(x,z)
  return s.levels(x,z).find(q=>q.y>=h-.025&&q.y<h+.88&&
    q.id.startsWith('surface.hs2-outer-')&&q.id.includes('-deck'))?.y
}

const openAt=(t:number)=>Math.min(...[89.9,164.13,237.05].map(c=>Math.abs(t-c)))
// Paired grates at the bridge (F0960–63, F1228–32) measure
// 5.43–5.56 m centre to centre. Use kerb feet as the road limits,
// keep the track entrance and ease into the parking flare at Seven.
// The middle reach interpolates where parked wheels hide the lip.
const widen=(t:number)=>fade((t-13.5)/10.2)
const extraHalfWidth=(t:number)=>{
  const half=.575+.185*fade((150-t)/21)-.112*fade((95-t)/26)+.117*ramp(t,173,285,11)
  return half*widen(t)*fade((296.08-t)/8.86)
}
const edgeWidth=(t:number)=>2.145+.046*fade((80-t)/6)+extraHalfWidth(t)
// f0985–92: the outside edge starts turning ahead of the centreline.
// Open the carriageway on the bank side, keeping the dorm bays fixed.
const bankCurve=(t:number)=>.106*ramp(t,140,172,8)
const curbWidth=(t:number,side:number)=>edgeWidth(t)+(side<0?bankCurve(t):0)+sevenKerb(t,side)
const bankLine=(t:number)=>3.79+.575*ramp(t,144,281,13)
// Keep the bank walk independent of the planted row. The low
// wall steps back with the paving except at Four's forked trunk.
const forkBed=(t:number)=>ramp(t,30.7,38.5,2.8)
const pathEnd=(t:number,side:number)=>{
  if(side>0)return shoulder(t)
  const gain=.575+.16*fade((153-t)/18)-.297*fade((95-t)/22)
  const room=.161*ramp(t,12.5,34.5,7)+.189*ramp(t,34.5,84.3,7)
  // On the open runs at Five and Seven the back edge can be seen
  // over the low stone sill in both passes. Ease out ahead of the
  // tree cluster and bring the verge in before the stair.
  const paved=.088*ramp(t,87,136,9)+.105*ramp(t,228,275,9)
  return 3.79+paved+gain*widen(t)*fade((297.35-t)/8.96)+room-.112*forkBed(t)
    +.142*ramp(t,150,217,14)+.474*ramp(t,147,178,14)+.102*ramp(t,266,283,7)
}
// The nearest approach to Seven is just 1.35 m long. Start the dip on
// the rear half of the footway instead of inserting an extra high riser.
const backDrop=(t:number)=>.153*ramp(t,249.05,253.02,.61)+.062*ramp(t,205.62,209.58,.61)
const walkY=(s:SurfaceData,t:number,side=1)=>{
  const f=side<0?ramp(t,6.4,74.6,2.6)+ramp(t,85.7,317.73,3)*fade((Math.abs(t-301.31)-1.77)/1.35):
    ramp(t,6.4,317.73,2.36)*fade((openAt(t)-.79)/1.27)*fade((Math.abs(t-302.98)-.96)/1.25)
  return street(s,t,side)+.109+.087*f
}
const flags=(s:SurfaceData,t:number,side:number)=>{
  const back=point(t,side*pathEnd(t,side),walkY(s,t,side)+.006)
  if(side>0)back[1]-=backDrop(t)
  if(side>0&&t>296.3)back[1]=Math.max(back[1],terrain(s,back)+.057)
  return back
}
// F0960–63 and F1228–32 show the same pair of lids and kerb
// drains. Keep these flush over the crown without adding a new deck.
function concrete(s:SurfaceData,t:number,d:number,lift:number){
  const p=point(t,d,0)
  p[1]=terrain(s,p)+bedLift(t)+lift
  return p
}
function drains(s:SurfaceData,m:Lot,a:number,b:number){
  for(const [t,inset] of [[91.04,.183],[256.2,.204],[282.8,.191]]){
    if(t<a||t>=b)continue
    for(const side of [-1,1]){
      const at=(u:number,v:number,h=.009)=>{
        const d=side*(curbWidth(t+u,side)-inset)+v
        return concrete(s,t+u,d,h)
      }
      m.quad(at(-.306,-.158),at(.306,-.158),at(.306,.158),at(-.306,.158),0x54534e,104)
      for(let j=0;j<10;j++){
        const u=-.281+j*.058,v=u+.036
        m.quad(at(u,-.137,.012),at(v,-.137,.012),at(v,.137,.012),at(u,.137,.012),0x222525,104)
      }
    }
  }
  for(const [t,d] of [[87.28,.82],[89.42,-.5]]){
    if(t<a||t>=b)continue
    const at=(r:number,j:number,h:number)=>{
      const angle=Math.PI*j/12
      return concrete(s,t+r*Math.cos(angle),d+r*Math.sin(angle),h)
    }
    for(let i=0;i<24;i++){
      m.tri(at(0,0,.009),at(.349,i,.009),at(.349,i+1,.009),0x585957,104)
      for(const r of [.17,.304,.349])
        m.quad(at(r-.017,i,.012),at(r,i,.012),at(r,i+1,.012),at(r-.017,i+1,.012),0x383934,104)
    }
  }
}
function walkway(s:SurfaceData,m:Lot|undefined,start:number,end:number,side:number,deck:number[]){
  const cuts=sections(start,end),count=cuts.length
  const row=(t:number)=>{
    const lip=side*curbWidth(t,side),d=side*pathEnd(t,side)
    // At Seven's east entrance the side path rises behind the lowered
    // kerb. Let the outer flags follow that rise across their width.
    const y=walkY(s,t,side),back=flags(s,t,side)
    const row=[point(t,lip,street(s,t,side)-.18),point(t,lip,y-.017),point(t,lip+.017*side,y),
      point(t,lip+.181*side,y),back,point(t,d,Math.min(terrain(s,back),y)-.36)]
    if(side>0&&Math.abs(t-89.9)<1.82){
      // The lowered entry to the No. 5 stairs is on a crossfall. Take
      // the entrance from the actual lip, then grade the flags back to
      // their original rear edge instead of dropping at the gutter.
      const f=fade((1.82-Math.abs(t-89.9))/.99)
      const h=concrete(s,t,lip,.002)[1]
      for(let k=1;k<=3;k++)row[k][1]=mix(row[k][1],h+(k===3?.007:0),f)
    }
    if(side<0&&t>74.6&&t<85.7){
      // At the drivable mouth the crossfall comes from the branch.
      // The two flags meet the asphalt without a second raised kerb.
      for(let k=1;k<=4;k++){
        const p=row[k]
        p[1]=mix(p[1],terrain(s,p)+.058,ramp(t,74.6,85.7,2.34))
      }
    }
    if(side<0&&t<4.8){
      // F0835–38. At the pool fork the bank walk lands flush with
      // the flared concrete apron. Carry its drop through the back row.
      for(let k=1;k<=4;k++){
        const p=row[k]
        p[1]=mix(terrain(s,p)+.076,p[1],fade((t-1.43)/3.37))
      }
    }
    return row
  }
  let a=row(start)
  for(let i=1;i<=count;i++){
    const t=cuts[i-1],prev=i===1?start:cuts[i-2],b=row(t)
    for(const j of [1,2,3])strip(a[j],b[j],b[j+1],a[j+1],deck)
    const fine=side<0&&t>85.7&&t<=269
    if(fine){
      // The narrow upstand is beyond the paving, at the foot of the
      // bank. Taper it into the soil at each end of the planted run.
      const sill=(v:number,q:P)=>{
        const y=q[1]+.012+.071*ramp(v,92,269,2.15)
        return [up(q,y-q[1]),point(v,-pathEnd(v,-1)-.106,y)]
      }
      const [l,r]=sill(prev,a[4]),[u,v]=sill(t,b[4])
      strip(l,u,v,r,deck)
      if(m){
        m.quad(a[4],b[4],u,l,0x917861,104)
        m.quad(l,u,v,r,i%4===0?0xb69d81:0xb9a991,104)
        m.quad(r,v,up(v,-.394),up(r,-.394),0x847566,104)
      }
    }
    if(m){
      const curb=i%4===0?0xa4a29b:0xb7b6ad
      m.quad(a[0],b[0],b[1],a[1],0x87857d,104)
      m.quad(a[1],b[1],b[2],a[2],0xdddcd3,105)
      m.quad(a[2],b[2],b[3],a[3],curb,104)
      // F0988–0996 and F1207–1216: two raised walks. On the bank
      // side a stone edging separates the pale slabs from the soil.
      const brick=side<0&&t>286.4,bank=side<0&&!brick
      const inner=(q:P[])=>bank?between(q[3],q[4],.924):q[4]
      const u=inner(a),v=inner(b)
      if(fine){
        // Square flags, with a darker, damp course at the tree-side edge.
        const tones=[0xb6b2a5,0xc7c2b6,0xbebbae,0xb5b4ac,0xc7c3b9,0xc2bbac,0xcbc7b7]
        const count=t-prev>.47?2:1
        const at=(j:number,k:number)=>between(between(a[3],b[3],j/count),between(u,v,j/count),k/4)
        for(let j=0;j<count;j++)for(let k=0;k<4;k++){
          const tone=tones[(i*5+j*3+k*2+i*k)%tones.length]-(k===3?0x100f0e:0)
          m.quad(at(j,k),at(j+1,k),at(j+1,k+1),at(j,k+1),tone,80)
        }
      }else if(side>0&&t>146&&t<234){
        // F0990 and F1201–13. The paved walk continues behind the
        // parked wheels. Keep its joints on the existing tilted flags.
        m.quad(a[3],b[3],v,u,[0x999890,0x9e9c94,0xa4a299,0x9d9b95][i%4],80)
        const joint=(q:P[],f:number)=>up(between(q[3],q[4],f),.004)
        for(const f of [.25,.5,.75])
          m.quad(joint(a,f-.004),joint(b,f-.004),joint(b,f+.004),joint(a,f+.004),0x6f6c65)
        const d=Math.min(.059,.016/(t-prev))
        for(const f of (t-prev>.48?[.5,1]:[1])){
          const lo=(k:number)=>between(joint(a,k),joint(b,k),f-d)
          const hi=(k:number)=>between(joint(a,k),joint(b,k),f)
          m.quad(lo(0),hi(0),hi(1),lo(1),0x726f68)
        }
      }else m.quad(a[3],b[3],v,u,brick?i%3===0?0xac8373:0xb28b7c:
        bank?i%5===0?0xb6b3a8:0xc3bfb4:i%5===0?0xa4a196:0xada99e,80)
      if(bank){
        m.quad(u,v,b[4],a[4],i%3===0?0xa09c90:0xaba99e,104)
        const tiles=fine?4:2,lines=fine&&t-prev>.47?2:1
        const joint=(q:P[],k:number)=>up(between(q[3],inner(q),k),.004)
        for(let j=1;j<=lines;j++){
          const along=(f:number)=>a.map((p,k)=>between(p,b[k],f))
          const end=j===lines?b:along(j/lines),n=along(j/lines-Math.min(.08,(fine?.017:.012)/(t-prev)))
          m.quad(joint(n,0),joint(end,0),joint(end,1),joint(n,1),fine?0x665f52:0x918d84)
          if(fine&&j===lines)m.quad(up(n[2],.004),up(b[2],.004),up(b[3],.004),up(n[3],.004),0x756e61,104)
        }
        for(let j=1;j<tiles;j++){
          const k=j/tiles
          const d=fine?.006:.004
          m.quad(joint(a,k-d),joint(b,k-d),joint(b,k+d),joint(a,k+d),fine?0x756e60:0x99968d)
        }
      }
      if(side<0&&t>14&&t<=301.53){
        // The longitudinal seam continues through the side junction
        // and past the last parked row. Its colour is darker at Seven.
        const seam=(u:number,d:number)=>concrete(s,u,d,.006)
        m.quad(seam(prev,-.011),seam(t,-.011),seam(t,.011),seam(prev,.011),t>269?0x565656:0x626363,104)
        if(i%6===0&&t<=269){
          const edge=curbWidth(t,-1),left=curbWidth(t,1)
          for(const [x,z] of [[-edge,-edge/2],[-edge/2,0],[0,left/2],[left/2,left]])
            m.quad(seam(t-.014,x),seam(t,x),seam(t,z),seam(t-.014,z),0x61605e,104)
        }
      }
      if(brick){
        const n=row(t-.013)
        m.quad(up(n[3],.004),up(b[3],.004),up(b[4],.004),up(n[4],.004),0x816f64)
      }
      if(side>0&&t>269&&t<=301.53){
        // The paving is jointed even in the gap between the parked
        // groups. The central concrete seam continues round the bend.
        for(const k of [.334,.666]){
          const joint=(q:P[],r:number)=>up(between(q[3],q[4],r),.004)
          m.quad(joint(a,k-.005),joint(b,k-.005),joint(b,k+.005),joint(a,k+.005),0x88857a)
        }
        const n=row(t-.016)
        m.quad(up(n[3],.004),up(b[3],.004),up(b[4],.004),up(n[4],.004),0x88857a)
      }
      m.quad(a[4],b[4],b[5],a[5],side>0?0x949088:0x99957e,104)
      if(i%2===0){
        const c=row(t-.018)
        m.quad(up(c[2],.003),up(b[2],.003),up(b[3],.003),up(c[3],.003),0x736e66)
      }
      if(i===1||i===count){
        const c=i===1?a:b
        m.quad(c[1],c[4],c[5],c[0],0x918e84)
      }
    }
    a=b
  }
}
const railPoint=(s:SurfaceData,t:number,h:number)=>point(t,shoulder(t)-.098,walkY(s,t)+h)
function rail(s:SurfaceData,m:Lot|undefined,a:number,b:number,walls:number[]){
  const p=(t:number,h:number)=>railPoint(s,t,h)
  // The tall fence ends beside the head of Seven's west stair. A
  // low masonry edging continues past the red cupboard (F1178–82).
  if(b===283.77){
    for(let i=0;i<9;i++){
      const u=mix(276.42,b,i/9),v=mix(276.42,b,(i+1)/9)
      barrier(p(u,-.48),p(v,-.48),.695,walls)
      if(m){
        m.beam(p(u,.021),p(v,.021),.19,.349,0xa9a79e)
        m.beam(p(u,.193),p(v,.193),.216,.053,0xddd9cc)
      }
    }
    b=276.42
  }
  const count=Math.ceil((b-a)/1.46)
  for(let i=0;i<count;i++){
    const u=mix(a,b,i/count),v=mix(a,b,(i+1)/count)
    barrier(p(u,-.63),p(v,-.63),1.73,walls)
    if(!m)continue
    m.beam(p(u,.074),p(v,.074),.196,.151,0xb9b6ac)
    m.beam(p(u,.155),p(v,.155),.198,.025,0xe2dfd7)
    m.beam(p(u,1.103),p(v,1.103),.06,.053,0xbec1bb)
    m.beam(p(u,.952),p(v,.952),.028,.029,0x82847e)
    for(const t of i===0?[u,v]:[v])m.box(p(t,.62),.043,.939,.046,0x777b77)
    for(let j=1;j<10;j++){
      const t=mix(u,v,j/10)
      m.quad(p(t-.014,.161),p(t+.014,.161),p(t+.014,.952),p(t-.014,.952),j%3===2?0x96988f:0x71756d)
    }
    if(i===0||i===count-1){
      const t=i===0?u:v,base=walkY(s,t),e=(d:number,h:number)=>point(t,shoulder(t)-.098+d,base+h)
      barrier(e(0,-.48),e(.85,-.48),1.58,walls)
      for(const h of [.15,.96,1.1])m.beam(e(0,h),e(.85,h),.05,.039,0xa9aaa4)
      for(let j=1;j<=6;j++)m.box(e(.85*j/6,.629),.027,.92,.027,0x898c85)
    }
  }
}
// Sheltered side in the return view. The high dark wall loses height
// uphill, and changes to a grassy cut opposite Nos. 5–7.
function rock(m:Lot,q:(t:number,f:number)=>P,a:number,b:number,rows:number,course=false){
  const rowsize=(b-a)/Math.ceil((b-a)/(course?.329:.5))
  const cell=(i:number,j:number):XZ=>{
    const seed=(i+13.21)*37.717+(j+4.65)*137.034+a*38.1
    return [i+.5+.317*Math.sin(seed),j+.5+.294*Math.cos(seed*2.41)]
  }
  // Bed joints follow an irregular fieldstone bond. Clip each stone
  // against adjacent centres and trim to the top of the sloping wall.
  const count=Math.round((b-a)/rowsize)
  for(let i=-1;i<=count;i++)for(let j=-1;j<=rows;j++){
    const [x,z]=cell(i,j)
    let poly:XZ[]=[[0,0],[0,rows],[count,rows],[count,0]]
    for(let u=i-1;u<=i+1&&poly.length;u++)for(let v=j-1;v<=j+1;v++){
      if(u===i&&v===j)continue
      const [X,Z]=cell(u,v),dx=X-x,dz=Z-z
      const f=([a,b]:XZ)=>dx*(a-(x+X)*.5)+dz*(b-(z+Z)*.5)
      const res:XZ[]=[]
      for(let k=0;k<poly.length;k++){
        const p=poly[k],r=poly[(k+1)%poly.length],l=f(p),h=f(r)
        if(l<=0)res.push(p)
        if(l*h<0)res.push([mix(p[0],r[0],l/(l-h)),mix(p[1],r[1],l/(l-h))])
      }
      poly=res
    }
    if(poly.length<3)continue
    const ink=(course?[0x605f5c,0x535653,0x797b79,0x636360,0x858782,0x464844]:
      [0x7d786f,0x616361,0x93928c,0x77746e,0x85837a,0x5a5b58])[Math.floor(m.rand()*6)]
    // Boundary cells can have their original centre outside the wall.
    // Inset towards the clipped stone and discard sub-grid slivers.
    const cx=poly.reduce((n,p)=>n+p[0],0)/poly.length,cz=poly.reduce((n,p)=>n+p[1],0)/poly.length
    const verts=poly.map(([u,v])=>q(a+mix(u,cx,.077)*rowsize,mix(v,cz,.077)/rows))
    const grid=verts.map(p=>p.map((n,j)=>Math.round((n-m.pivot[j])*500)))
    for(let k=1;k<verts.length-1;k++){
      const [x,y,z]=grid[0],[u,v,w]=grid[k],[l,h,r]=grid[k+1]
      if((u-x)*(h-y)===(v-y)*(l-x)&&(u-x)*(r-z)===(w-z)*(l-x)&&(v-y)*(r-z)===(w-z)*(h-y))continue
      m.tri(verts[0],verts[k],verts[k+1],ink,104)
    }
  }
}
function embankment(s:SurfaceData,m:Lot|undefined,walls:number[],deck:number[]){
  const top=(t:number)=>walkY(s,t,-1)+bendWall(t)
  // Reduce the rake around the paired trunks. Their raised bed
  // stays at the survey height and does not cut into the clear walk.
  const crest=(t:number)=>mix(pathEnd(t,-1)+.585,4.375,forkBed(t))
  const q=(t:number,f:number,r=0)=>{
    const face=pathEnd(t,-1)+.235-.171*forkBed(t)
    return point(t,-mix(face,crest(t),f)+r,mix(walkY(s,t,-1)-.055,top(t),f))
  }
  // The low retaining wall continues opposite the bend. Its short
  // return finishes behind the lowered kerb at the track entrance.
  const start=point(0,-2.52,walkY(s,0,-1)),corner=q(0,0),cap=q(0,1)
  // F0918–32: both posts follow the rear edge of the paving.
  // The lamp is east of the sign throughout the turn.
  for(const t of [7.54,9.22]){
    const offset=-3.695,p=point(t,offset,walkY(s,t,-1)+.002),lamp=t>9
    const r=lamp?.064:.044,h=lamp?5:2.32
    barrier([p[0]-r,p[1],p[2]],[p[0]+r,p[1],p[2]],h,walls)
    barrier([p[0],p[1],p[2]-r],[p[0],p[1],p[2]+r],h,walls)
    if(!m)continue
    m.pipe(up(p,-.083),up(p,h),r,0xd7d5c9,10,true)
    if(lamp){
      const end=point(t+.85,offset+.184,p[1]+h+.271)
      m.beam(up(p,h),end,.071,.068,0xc8c9bf)
      m.box(end,.456,.091,.15,0x9c9a94)
    }else for(const dir of [-1,1]){
      const y=p[1]+1.852+dir*.178
      m.beam(point(t-.52,offset+.074,y),point(t+.52,offset+.074,y),.064,.174,0x226856)
      m.beam(point(t-.29,offset+.117,y),point(t+.31,offset+.117,y),.012,.024,0xd3dccb)
    }
  }
  barrier(start,corner,.18,walls)
  m?.quad(up(start,-.23),up(corner,-.23),cap,up(start,.18),0x817f73,104)
  for(let i=-7;i<64;i++){
    const a=Math.max(0,6.8+i),b=7.8+i
    strip(up(q(a,0),-.16),up(q(b,0),-.16),up(q(b,1),.08),up(q(a,1),.08),walls)
    const meet=(t:number)=>{
      const n=point(t,-7.41,0)
      n[1]=terrain(s,n)+.034
      return n
    }
    const back=(t:number)=>point(t,.005-crest(t),top(t))
    // Split the top at the abrupt grade change behind the west end.
    const sections=i===2?[a,a+.65,b]:[a,b]
    for(let j=1;j<sections.length;j++){
      const l=sections[j-1],r=sections[j],p=back(l),q=back(r),u=meet(r),v=meet(l)
      strip(p,q,u,v,deck)
      m?.quad(p,q,u,v,0x819a50,4)
    }
    if(!m)continue
    m.quad(q(a,0),q(b,0),q(b,1),q(a,1),0xaaa599,104)
    m.beam(q(a,1),q(b,1),.29,.078,0x969284)
    if(i===-7||i===63){
      const t=i===-7?a:b
      m.quad(q(t,0),q(t,1),meet(t),up(meet(t),-1),0x65645b)
    }
  }
  // F0937–42: the hydrant is on the lip of the bend. The shorter
  // lamp at the back of the path lines up with it briefly in F0941.
  for(const [t,d,h] of [[31.535,-4.14,4.99],[64.82,-4.225,5.63]]){
    const y=walkY(s,t,-1),p=(offset:number,lift:number)=>point(t,d+offset,y+lift)
    barrier(p(-.067,0),p(.067,0),h,walls)
    if(!m)continue
    m.pipe(p(0,-.24),p(0,h),.067,0xe1e0dc,8,true)
    m.pipe(p(0,h-.07),p(1.42,h+.25),.044,0xdeddd7,6)
    m.beam(p(1.38,h+.23),p(1.9,h+.22),.246,.092,0xdfded4)
  }
  const hydrantT=28.76,hydrantY=walkY(s,hydrantT,-1)
  const p=(h:number,d=0,t=0)=>point(hydrantT+t,d-3.237,hydrantY+h)
  barrier(p(0,-.17),p(0,.17),.794,walls)
  barrier(p(0,0,-.13),p(0,0,.13),.794,walls)
  if(!m)return
  const stone=(t:number,f:number)=>q(t,f,.018)
  for(const [a,b,r] of [[0,6.8,6],[6.8,21.8,6],[21.8,26.8,7],[26.8,31.5,7],[31.5,34.8,5],[34.8,60.8,2],[60.8,67.8,1]])rock(m,stone,a,b,r)
  m.beam(q(31.5,.016,.045),q(31.5,.988,.045),.036,.036,0xc6c5b5)
  m.pipe(p(-.035),p(.738),.089,0xa22b31,10,true)
  for(const h of [.065,.582,.728])m.pipe(p(h-.025),p(h+.025),.119,0xc3443d,10,true)
  m.pipe(p(.75),p(.794),.049,0x9b3434,6,true)
  m.pipe(p(.437,-.17),p(.437,.17),.061,0xac3034,8,true)
  m.pipe(p(.492,0,-.129),p(.492,0,-.075),.074,0x922330,10,true)
  m.pipe(p(.492,0,-.143),p(.492,0,-.128),.047,0xbc4443,6,true)
}

type Face={a:XZ,b:XZ,count:number}
type Dorm={n:number,y:number,levels:number,parts:Face[]}
const part=(x:number,z:number,u:number,v:number,count:number):Face=>({a:[x,z],b:[u,v],count})
// Source wall coordinates, before the phase-one adjustment at the east
// tip of seven. Each bowed span covers two rooms, except for the short
// ends. The roof and the other three elevations remain the original GLB.
const dorms:Dorm[]=[
  {n:4,y:1.94,levels:6,parts:[
    part(-1342.454,-211.776,-1325.11,-210.852,5),
    part(-1320.694,-208.321-officeDepth,-1303.337,-210.204-officeDepth,5),
    part(-1304.30,-213.785-officeDepth,-1292.923,-218.676,3),
    part(-1292.923,-218.676,-1280.307,-225.265,4)]},
  {n:5,y:2.67,levels:6,parts:[
    part(-1268.951,-233.107,-1242.25,-247.78,8),part(-1242.01,-247.885,-1212.477,-256.951,8)]},
  {n:6,y:2.78,levels:6,parts:[
    part(-1198.858,-261.204,-1184.22,-265.60,4),part(-1184.05,-265.64,-1167.68,-268.18,4),
    part(-1167.41,-268.20,-1149.13,-267.132,5),part(-1149.01,-267.12,-1135.841,-265.058,3)]},
  {n:7,y:2.67,levels:7,parts:[
    part(-1126.021,-262.909,-1106.145,-260.406,5),part(-1106.145,-260.406,-1079.962,-260.717,7),
    part(-1079.962,-260.717,-1061.35,-265.10,5)]}
]
const frame=(a:XZ,b:XZ,seven=false)=>{
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length
  const p:Plane=(u,d,y)=>{
    const x=a[0]+dx*u-dz*d,z=a[1]+dz*u+dx*d
    const k=seven?endSeven(x,z):0
    return [x-1.53*k,y,z+2.14*k]
  }
  return {length,p}
}
const enamel=0xeeeae2,shadow=0xaaa89f,metal=0x555752

// F0943 shows 4 below the office windows. 5 appears on the east gable
// in F1212. F1189 shows a second disc on the east return of 6.
function numberPlate(m:Lot,p:Plane,n:number,u:number,d:number,y:number){
  const q=(x:number,h:number,z=.059)=>p(u+x,d+z,y+h)
  const ring=(j:number,r:number,b:number)=>q(r*Math.cos(j*Math.PI/12),r*Math.sin(j*Math.PI/12),b)
  for(let j=0;j<24;j++){
    m.quad(ring(j,.331,0),ring(j+1,.331,0),ring(j+1,.331,.038),ring(j,.331,.038),0x646c68)
    m.quad(ring(j,.331,.038),ring(j+1,.331,.038),ring(j+1,.297,.049),ring(j,.297,.049),enamel)
    m.tri(q(0,0,.049),ring(j,.297,.049),ring(j+1,.297,.049),n===4?0x226486:0x4987a1)
  }
  const outline=[
    [[.071,-.188],[.071,.175],[.036,.175],[-.117,-.064],[.126,-.064]],
    [[.093,.159],[-.089,.159],[-.102,.009],[-.034,.037],[.061,.027],[.102,-.033],[.086,-.129],[.034,-.167],[-.052,-.16],[-.102,-.107]],
    [[.087,.113],[.021,.17],[-.064,.142],[-.099,.071],[-.106,-.078],[-.062,-.152],[.027,-.165],[.097,-.109],[.094,-.012],[.031,.035],[-.031,.032],[-.097,-.018]],
    [[-.123,.162],[.119,.162],[.027,.011],[-.044,-.173]]
  ][n-4]
  for(let j=1;j<outline.length;j++){
    const [x,h]=outline[j-1],[a,b]=outline[j],r=.027/Math.hypot(a-x,b-h),U=r*(b-h),V=r*(x-a)
    m.quad(q(x-U,h-V),q(x+U,h+V),q(a+U,b+V),q(a-U,b-V),enamel)
  }
}
// Each original end steps in twice at the top. The first four (five
// on Seven) storeys turn around a full-width gable. The two shorter
// storeys above keep their source roof terraces and service rooms.
const roofEnd=[
  [[-1335.83,-211.42,-1338.22,-222.44,-1286.19,-222.19,-1288.45,-232.6],
    [-1329.2,-211.07,-1331.71,-222.62,-1292.07,-219.12,-1294.37,-229.71]],
  [[-1265.59,-234.95,-1270.04,-245.5,-1216.98,-255.57,-1222.3,-268.16],
    [-1259.87,-238.1,-1264.51,-249.1,-1223.23,-253.65,-1228.66,-266.51]],
  [[-1194.59,-262.48,-1195.41,-275.77,-1140.02,-265.71,-1140.83,-279.06],
    [-1187.51,-264.61,-1188.35,-278.29,-1147.3,-266.85,-1148.13,-280.45]],
  [[-1119.59,-262.1,-1120.04,-275.38,-1067.7,-263.61,-1068.12,-275.96],
    [-1113.16,-261.29,-1113.61,-274.47,-1074.05,-262.11,-1074.48,-274.91]]
]
function roofReturns(m:Lot,d:Dorm){
  const eaves=d.y+3.15*(d.levels-2)
  for(const [i,row] of roofEnd[d.n-4].entries()){
    const low=eaves+i*3.15,high=low+(i?3.82:3.15)
    for(const j of [0,4]){
      const a:XZ=[row[j],row[j+1]],b:XZ=[row[j+2],row[j+3]]
      const {p,length}=j===0?frame(b,a,d.n===7):frame(a,b,d.n===7)
      const band=(l:number,r:number,y:number,h:number,k:number,ink:number)=>
        m.quad(p(l,k,y),p(r,k,y),p(r,k,h),p(l,k,h),ink,106)
      band(.016,length-.016,low+.045,high-.118,.053,0xe9e6dd)
      band(.214,length-.214,low+.156,high-.526,.069,0xb98c83)
      band(.036,length-.036,high-.536,high-.236,.086,0x879a98)
      m.beam(p(-.121,.195,high-.13),p(length+.121,.195,high-.13),.527,.148,enamel)
      m.beam(p(-.013,.398,high+.367),p(length+.013,.398,high+.367),.087,.299,0x809492)
      m.beam(p(-.084,.397,high+.627),p(length+.084,.397,high+.627),.236,.181,enamel)
      if(i===1&&d.n===6&&j===4)sixCollectors(m,p,length,high+.718)
    }
  }
}

function sides(m:Lot,d:Dorm,opposite=false){
  const {n,parts,y}=d
  if(n===4){
    // Thin tiled cap over the open, lower service rooms.
    for(const k of [0,1]){
      const {p,length}=frame(parts[k].a,parts[k].b)
      const nose=k===1?.329:.75
      m.beam(p(.021,nose,y-.237),p(length-.021,nose,y-.237),2*nose+.024,.371,0xedece3)
      const wall=(u:number,v:number,d:number,h:number,H:number,ink:number)=>
        m.quad(p(u,d,h),p(v,d,h),p(v,d,H),p(u,d,H),ink,106)
      wall(.024,length-.024,.307,1.886,4.687,0xb7897f)
      for(const u of [.024,length-.024])m.quad(p(u,0,1.886),p(u,.307,1.886),p(u,.307,4.687),p(u,0,4.687),0xb2847a)
      for(let j=0;j<5;j++){
        const u=k===1?[1.547,4.372,7.32,10.69,14.934][j]:length*(j+.5)/5
        wall(u-1.104,u+1.104,.322,2.914,4.427,0x4b5151)
        for(const l of [-1.116,-.381,.342,1.078])wall(u+l,u+l+.039,.341,2.896,4.45,0xc9c7be)
        for(const h of [2.892,4.061,4.413])wall(u-1.112,u+1.117,.344,h,h+.041,0xcbc9bc)
      }
      // F0941–43: the number sits below the left light of the pair
      // between the broad tiled pier and the small blue door plate.
      if(k===1){
        numberPlate(m,p,4,7.32,.355,2.24)
        wall(5.727,6.17,.361,2.416,2.608,0x1d3959)
        for(const u of [5.811,5.904,6.031])wall(u,u+.053,.367,2.482,2.541,0xe3e3d9)
      }
    }
  }
  const gables:XZ[]=[[-1275.58,-241.89],[-1202.45,-273.04],[-1122.87,-275.78]]
  const west=n===5?opposite:n!==4&&!opposite
  const {p,length}=west?frame(gables[n-5],parts[0].a):n===4?frame(parts[3].b,[-1284.403,-234.679]):
    n===5?frame(parts[1].b,[-1215.94,-269.81]):frame(parts[3].b,[-1136.72,-278.63])
  const panel=(l:number,r:number,b:number,h:number,z:number,ink:number)=>
    m.quad(p(l,z,b),p(r,z,b),p(r,z,h),p(l,z,h),ink,106)
  const courses=n===7?4:d.levels-2
  const fiveEast=n===5&&!west
  const inset=fiveEast?.614:.283
  const height=y+courses*3.15
  m.solid([p(0,.019,y-.84),p(length,.019,y-.84),p(length,.426,y-.84),p(0,.426,y-.84)],height-y+1.277,0xefece3)
  for(let j=0;j<courses;j++){
    const h=y+j*3.15
    const top=h+(fiveEast?2.391:2.475)
    panel(inset,length-.318,h+.071,top,.44,n===5?0xc29388:0xb88983)
    for(let k=1;k<22;k++){
      const h0=h+.07+k*.109
      panel(inset,length-.318,h0,h0+.009,.446,0x9f766e)
    }
    panel(inset,length-.318,top-.006,top+.017,.447,0x9e8d84)
    if(fiveEast||n===6||n===7){
      // The close pass resolves the narrow upright joints between
      // the horizontal tile courses. Keep the white slab ends clear.
      for(let u=inset+.113;u<length-.329;u+=.113)
        panel(u,u+.006,h+.071,top,.448,0xac7f75)
      m.beam(p(inset,.459,h+.031),p(length-.318,.459,h+.031),.092,.032,0xd7d0c6)
    }
  }
  panel(.235,length-.257,height-.027,height+.245,.449,0x899e9c)
  m.beam(p(-.015,.373,height+.421),p(length+.015,.373,height+.421),.258,.241,enamel)
  // F0985–989 and F1208. Return the tiled end wall to the outer
  // edge of the balcony, enclosing the exposed stub of the old slab.
  const face=west?parts[0]:parts[parts.length-1]
  const edge=frame(face.a,face.b,n===7)
  const at=(u:number,d:number)=>edge.p(west?-u:edge.length+u,d,y-.083)
  const depth=n===6&&west?1.397*sixLip(0):1.397
  const l=p(west?length:0,.426,y-.083),r=at(.188,depth)
  m.solid([l,r,at(-.128,depth),at(-.128,-.045)],height-y+.549,0xfbfaf4)
  m.beam(up(l,height-y+.193),up(r,height-y+.193),.029,.272,0x899e9c)
  if(!opposite)roofReturns(m,d)
  // f0975–1007 and f1206–1211. The end-wall numbers are offset
  // toward the street corner. The west end of 5 is a different face.
  const fraction=n===4?.386:n===5?(west?.469:.366):n===6?(west?.678:.463):.74
  numberPlate(m,p,n,length*fraction,.454,y+(fiveEast?2.026:n===6&&west?2.171:2.103))
  if(n===6&&west){
    // F0982–88. A small left arrow sits just above the white plinth,
    // much lower and closer to the corner than the round number plate.
    const u=length*.934,v=y+.384
    panel(u-.273,u+.273,v-.198,v+.198,.464,0x3d514b)
    panel(u-.258,u+.258,v-.184,v+.184,.469,0x216349)
    panel(u-.079,u+.257,v-.163,v+.032,.475,0xe3e4d9)
    panel(u-.167,u-.074,v-.092,v-.047,.476,enamel)
    m.tri(p(u-.245,.477,v-.069),p(u-.138,.477,v-.154),p(u-.138,.477,v+.017),enamel)
    for(const [dy,w] of [[-.037,.263],[-.109,.171]])
      panel(u-.032,u-.032+w,v+dy-.018,v+dy+.018,.48,0x4e5555)
  }
  if((n===5||n===6)&&!opposite){
    sides(m,d,true)
    if(n===5){
      const f=parts[0],{p,length}=frame(f.a,f.b)
      numberPlate(m,p,n,length*.787,1.579,y+3.072)
    }
  }
}

// Standing at the lower terrace on approach, the top of the fourth
// red band is followed by a broad tiled parapet and a narrow green line.
// The two returns remain level. Neither runs into the raised east wing.
function sevenTerrace(m:Lot|undefined,deck:number[],walls:number[]){
  const a:P=[-1126.369,sevenCap,-261.58],b:P=[sevenSetback(-260.73),sevenCap,-260.73]
  const c:P=[sevenSetback(-276.64),sevenCap,-276.64],d:P=[-1122.954,sevenCap,-277.056]
  strip(a,b,c,d,deck)
  for(const [l,r] of [[a,b],[c,d],[d,a]]){
    barrier(l,r,1.102,walls)
    if(m){
      const band=(lo:number,hi:number,color:number)=>m.quad(up(l,lo),up(r,lo),up(r,hi),up(l,hi),color,106)
      band(-.17,.387,0xedeae2)
      band(.387,.843,0x829694)
      band(.843,1.095,0xf1eee6)
      m.beam(up(l,1.065),up(r,1.065),.193,.121,enamel)
      m.beam(up(l,.36),up(r,.36),.062,.045,0xd4d5ce)
    }
  }
  barrier(b,c,3.15,walls)
  for(const [l,r,s] of [[b,[-1113.16,18.42,-261.29],[-1106.1,21.57,-260.4]],
    [c,[-1113.61,18.42,-274.47],[-1093.8,21.57,-271.7]]] as [P,P,P][]){
    barrier(up(l,1.02),up(r,-2.13),5.28,walls)
    barrier(up(r,-2.13),up(s,-5.28),9.1,walls)
  }
  if(!m)return
  m.solid([a,b,c,d].map(q=>up(q,-.187)),.18,0xbbb7ab)
  m.quad(a,b,c,d,0xb7b3a9,104)
  m.quad(b,c,up(c,3.158),up(b,3.158),0xeae7df,106)
  const l=between(c,b,.097),r=between(c,b,.902)
  l[0]-=.014;r[0]-=.014
  m.quad(up(l,.623),up(r,.623),up(r,2.772),up(l,2.772),0xb98c83,106)
}
function frontage(m:Lot,d:Dorm){
  const {n,y,levels,parts}=d
  for(let k=0;k<parts.length;k++){
    const f=parts[k],{p:wall,length}=frame(f.a,f.b,n===7),w=length/f.count
    // Arc depth follows the original extents with an additional tile
    // facing, one drip below the white fascia and a steel handrail.
    const arc=(t:number)=>{
      const i=Math.max(0,Math.min(f.count-1,Math.floor(t/w)))
      const single=i===f.count-1&&i%2===0
      const r=single?(t/w-i):(t/w-2*Math.floor(i/2))/2
      const d=1.353+(single?.071:.224)*4*r*(1-r)
      return n===6&&k===0?d*sixLip(t):d
    }
    if(n===6&&k===1)sixRoundel(m,wall,length,y+3.15,arc,at=>numberPlate(m,at,n,0,0,0))
    for(let level=0;level<levels;level++){
      const h=y+level*3.15
      const lowerSix=n===6&&k===0&&level>0&&level<4
      const p:Plane=lowerSix?(u,d,y)=>wall(sixBay(u),d,y):wall
      const slab=(u:number,h:number,d=0)=>p(u,arc(u)+d,h)
      const roof=roofEnd[n-4][level-levels+2]
      const lowRoof=n===7&&k===0&&level===levels-3?roofEnd[3][0]:roof
      const lo=lowRoof&&k===0?Math.hypot(lowRoof[0]-f.a[0],lowRoof[1]-f.a[1]):0
      const hi=roof&&k===parts.length-1?length-Math.hypot(roof[4]-f.b[0],roof[5]-f.b[1]):length
      const above=roofEnd[n-4][level-levels+3]
      const nextLeft=n===7&&k===0&&level===levels-4?roofEnd[3][0]:above
      const nextLo=nextLeft&&k===0?Math.hypot(nextLeft[0]-f.a[0],nextLeft[1]-f.a[1]):0
      const nextHi=above&&k===parts.length-1?length-Math.hypot(above[4]-f.b[0],above[5]-f.b[1]):length
      const lower=level===0&&(n===4||n===7&&k===2||n!==4&&k===0&&f.count<6)
      for(let i=0;i<f.count;i++){
        const a=Math.max(i*w,lo),b=Math.min((i+1)*w,hi),mid=(a+b)*.5
        if(b-a<.515)continue
        const [x,,z]=p(mid,1.36,h)
        // The office windows occupy this full bay. A continuation of
        // the balcony here would cover the blue number and its sill.
        if(n===7&&level===0&&x> -1096.34&&x< -1072.18)continue
        const [t]=project(x,z)
        const doors=level===0&&[111.34,139.99,191.94,207.6,251.1,272.8].some(a=>Math.abs(a-t)<2.78)
        // Uninterrupted tiled piers flanking the central run, not
        // more balcony bays. The uppermost floor steps back again.
        const stair=n===5?(k===0?i===4:i===3):n===6&&(k===1&&i===1||k===2&&i===3)
        const lobby=n===5&&x> -1256&&x< -1226||n===6&&x> -1181&&x< -1152
        const porch=doors||lower&&(n===4||n===7&&k===2||i>1)||level===0&&lobby
        if(stair&&level>=1&&level<levels-1){
          if(level===1)core(m,p,a,b,h-.414,h+3.15*(levels-2)+.35,n===6)
          continue
        }
        const cap=h+(level===levels-1?3.82:3.15)
        const pier=(u:number)=>{
          const foot=porch?Math.min(h-.08,terrain(m.grade.surface,p(u,1.24,h))-.28):h-.066
          const inner=!porch&&i%2===1&&u===a&&a>lo+.08
          const z=Math.max(.187,arc(u)-(inner?.354:.134)),r=inner?.102:.146
          m.beam(p(u-r,z,(foot+cap)/2),p(u+r,z,(foot+cap)/2),.342,cap-foot,0xf9f7ef)
          if(!porch){
            m.quad(p(u,.103,h),p(u,z+.04,h),p(u,z+.04,cap),p(u,.103,cap),0xba887e,106)
          }else{
            for(const at of [.23,.47,.71,.95]){
              const Y=mix(foot,cap,at)
              m.quad(p(u-.144,z+.176,Y),p(u+.144,z+.176,Y),p(u+.144,z+.176,Y+.013),p(u-.144,z+.176,Y+.013),0xa9a6a0)
            }
          }
        }
        const office=n===4&&k===1&&level===0
        // The two office windows over the open arcade share a span.
        // The pier is to the west of the number.
        if(office){
          if(i===0)for(const u of [0,4.21,12.295,15.983])pier(u)
        }else pier(a)
        if(hi-b<.515)pier(b)
        if(porch){
          if(n===6&&k===0){
            // Keep the underside inside the swept-back upper fascia.
            for(let j=0;j<4;j++){
              const l=mix(a,b,j/4),r=mix(a,b,(j+1)/4),y=cap-.44
              m.quad(p(l,.041,y),p(r,.041,y),slab(r,y,-.037),slab(l,y,-.037),0xb9b5ab)
              m.quad(slab(l,y,-.037),slab(r,y,-.037),slab(r,y+.046,-.037),slab(l,y+.046,-.037),0xe4dfd3)
            }
          }else m.beam(p(a+.08,.81,cap-.364),p(b-.08,.81,cap-.364),1.41,.155,0xe4dfd3)
          if(lobby){
            m.quad(p(a,.027,cap-.47),p(b,.027,cap-.47),p(b,1.51,cap-.47),p(a,1.51,cap-.47),0xa5a194)
            if(!doors){
              const l=a+.323,r=b-.323
              m.quad(p(l,.327,h+.565),p(r,.327,h+.565),p(r,.327,h+2.39),p(l,.327,h+2.39),0x3d4545)
              for(let j=0;j<=12;j++){
                const u=mix(l,r,j/12),w=j%4===0?.052:.017
                m.quad(p(u,.344,h+.55),p(u+w,.344,h+.55),p(u+w,.344,h+2.4),p(u,.344,h+2.4),0xc0beb2)
              }
              for(const y0 of [.55,1.991,2.371])
                m.quad(p(l,.352,h+y0),p(r,.352,h+y0),p(r,.352,h+y0+.043),p(l,.352,h+y0+.043),0xb9b8ae)
            }
          }
          continue
        }
        for(let step=0;step<4;step++){
          const x0=mix(a,b,step/4),x1=mix(a,b,(step+1)/4)
          const band=(lo:number,hi:number,dist:number,ink:number)=>
            m.quad(slab(x0,h+lo,dist),slab(x1,h+lo,dist),slab(x1,h+hi,dist),slab(x0,h+hi,dist),ink)
          band(-.411,.339,0,0xf6f4ee)
          if(n>=6)band(-.41,-.373,.008,0xb7b4ac)
          band(-.145,-.112,.012,0x93958f)
          band(.292,.332,.012,0xd6d5cd)
          m.quad(slab(x0,h-.411),slab(x1,h-.411),p(x1,.047,h-.411),p(x0,.047,h-.411),0xd5d1c6)
          m.quad(slab(x0,h+.339),slab(x1,h+.339),slab(x1,h+.339,-.158),slab(x0,h+.339,-.158),0xe8e4dc)
          if(level===levels-1||x1<=nextLo+.01||x0>=nextHi-.01){
            const top=cap-h
            band(top-.416,top+.26,.014,0xf6f4ee)
            band(top+.215,top+.278,.026,0xdfded5)
            m.quad(slab(x0,cap-.416,.014),slab(x1,cap-.416,.014),p(x1,.015,cap-.416),p(x0,.015,cap-.416),0xcecdc2)
          }
          if(level===0)m.quad(p(x0,.045,h),p(x1,.045,h),slab(x1,h),slab(x0,h),0xb8b3aa)
          const steel=n===7?0xa2a49c:0x403837
          band(1.061,1.106,.008,steel)
          band(1.085,1.099,.018,n===7?0xd0d1c8:0x736461)
          band(.885,.913,.008,steel)
          band(.425,.452,.008,steel)
          const brace=(x:number,lo:number,v:number,hi:number)=>
            m.quad(slab(x-.013,h+lo,.012),slab(x+.013,h+lo,.012),slab(v+.013,h+hi,.012),slab(v-.013,h+hi,.012),steel)
          if(n===7)for(const t of [.549,.724])band(t,t+.019,.008,steel)
          for(let j=0;j<2;j++){
            const u=mix(x0,x1,j/2),v=mix(x0,x1,(j+1)/2)
            brace(u,.336,u,1.068)
            if(n!==7){
              const mid=(u+v)/2
              brace(u+.029,.454,mid,.834)
              brace(mid,.834,v-.029,.454)
            }
          }
        }
        if(lobby&&level===1)screen(m,p,a,b,h,arc)
        if(b-a>2.51&&(level+i+2*k)%9!==1)drying(m,p,mid,h,b-a,n>=6?arc:undefined)
        // F0988 shows single units at the room dividers interleaved
        // with vertical pairs on the main supports.
        if(b-a>1.76&&a>lo+.47){
          const u=lowerSix?sixBay(a):a
          condenser(m,wall,u,h+(lowerSix?.887:1.047),arc(a),n>=6)
          if(i%2===0)condenser(m,wall,u,h+(lowerSix?1.671:1.831),arc(a),n>=6)
        }
      }
    }
  }
}


// Two changes of direction occur behind the handrail. The upper return
// is level even on the falling grades beside the outer two buildings.
function flight(s:SurfaceData,m:Lot|undefined,deck:number[],walls:number[],a:XZ,b:XZ,
  base:number,top:number,count:number,reach:number,side:number,light=false){
  const {length,p}=frame(a,b),half=.754,tread=(length-1.04)/count
  // The street string of Seven's west flight projects beyond the
  // colonnade. Widen that side within the low court. Keep the inside
  // handrail and both surveyed centreline landings in place.
  const west=light&&side===1,outside=west?1.59:half
  const rise=(top-base)/count,first=Math.ceil(count*.5)
  const steel=light?0x898c88:0x554943
  const stair=(lo:number,hi:number,y:number,h:number)=>{
    const a=p(lo,-outside,y),b=p(lo,half,y),c=p(hi,half,h),d=p(hi,-outside,h)
    strip(a,b,c,d,deck)
    if(!m)return
    if(h>y){
      m.quad(a,b,up(b,h-y),up(a,h-y),0xbab6af,105)
      m.quad(up(a,h-y),up(b,h-y),c,d,0xe0ded3,88)
      m.quad(p(lo+.023,-outside,h+.003),p(lo+.023,half,h+.003),p(lo+.043,half,h+.003),p(lo+.043,-outside,h+.003),0x89887e)
    }else m.quad(a,b,c,d,0xd4d2c7,88)
    m.quad(up(a,-.182),up(b,-.182),up(c,-.182),up(d,-.182),shadow)
    for(const sign of [-1,1]){
      const d=sign<0?-outside:half
      const x=p(lo,d,y),z=p(hi,d,h)
      m.quad(up(x,-.195),up(z,-.195),up(z,.081),up(x,.081),enamel)
      if(h>y)m.tri(up(x,.079),up(x,h-y),up(z,.079),enamel)
      if(light){
        // F1022–24 and F1178–82: small white tiles wrap both strings
        // and the landing below the stainless rail. Joint pitch estimated.
        const tile=(t:number,f:number)=>p(mix(lo,hi,t),d+sign*.004,mix(y,h,t)+f)
        const count=Math.ceil((hi-lo)/.098)
        for(let j=0;j<count;j++){
          const a=j/count,b=a+.006/(hi-lo)
          m.quad(tile(a,-.193),tile(b,-.193),tile(b,.078),tile(a,.078),0xa39f96,106)
        }
        for(const f of [-.108,-.016])m.quad(tile(0,f),tile(1,f),tile(1,f+.006),tile(0,f+.006),0xb5b0a7,106)
        if(sign===side){
          const inset=d-sign*.152
          m.quad(p(lo,inset,h+.008),p(hi,inset,h+.008),p(hi,d,h+.008),p(lo,d,h+.008),0x9e444d)
          if(h>y)m.quad(p(lo-.004,inset,y),p(lo-.004,inset,h),p(lo-.004,d,h),p(lo-.004,d,y),0x8c303e)
        }
      }
    }
  }
  const screen=(a:P,b:P)=>{
    barrier(a,b,.993,walls)
    if(!m)return
    m.beam(up(a,.092),up(b,.092),.123,.176,enamel)
    for(const h of light?[.288,.467,.639,.817,.981]:[.319,.837,.986])m.beam(up(a,h),up(b,h),.035,h>.9?.045:.028,steel)
    const len=Math.hypot(b[0]-a[0],b[2]-a[2]),n=Math.ceil(len/.71)
    for(let j=0;j<=n;j++){
      const q=between(a,b,j/n)
      m.box(up(q,.553),.041,.89,.041,steel)
      if(!light&&j<n){
        const r=between(a,b,(j+1)/n)
        m.beam(up(q,.335),up(r,.814),.024,.024,steel)
        m.beam(up(q,.814),up(r,.335),.024,.024,steel)
      }
    }
  }
  const landing=first*tread,mid=base+first*rise
  for(let i=0;i<count;i++){
    const f=i*tread+(i>=first?1.04:0),y=base+i*rise
    stair(f,f+tread,y,y+rise)
  }
  stair(landing,landing+1.04,mid,mid)
  for(const sign of [-1,1]){
    const d=sign<0?-outside:half
    screen(p(0,d,base),p(landing,d,mid))
    screen(p(landing,d,mid),p(landing+1.04,d,mid))
    screen(p(landing+1.04,d,mid),p(length,d,top))
  }
  const u=p(length,-outside*side,top),v=p(length+1.4,-outside*side,top)
  const l=p(length+1.4,reach*side,top),r=p(length,reach*side,top)
  strip(u,v,l,r,deck)
  screen(u,v);screen(v,l)
  if(reach>half+.1)screen(p(length,half*side,top),west?p(length,2.65,top):r)
  if(m)m.solid([u,v,l,r].map(a=>up(a,-.196)),.196,0xe4e1d9)
  if(west){
    // Turn east onto the original first-floor slab of entry 2. The
    // front of this opening clears the last of its four short risers.
    const door=[p(length,2.7,top),p(length-.32,2.7,top),p(length-.32,reach,top),r]
    strip(door[0],door[1],door[2],door[3],deck)
    if(m)m.solid(door.map(q=>up(q,-.196)),.196,enamel)
    screen(l,r)
    // F1180–1184. The top landing has a much deeper tiled edge
    // than either string, with two red bins under its overhang.
    if(m){
      const edge=(t:number,h:number)=>p(length+t,-outside-.084,top+h)
      m.beam(p(length,-outside-.014,top-.184),p(length+1.4,-outside-.014,top-.184),.128,.534,enamel)
      for(let i=0;i<14;i++){
        const x=.1*i
        m.quad(edge(x,-.447),edge(x+.006,-.447),edge(x+.006,.082),edge(x,.082),0xaaa99e,106)
      }
      for(const h of [-.34,-.231,-.122,-.013])m.beam(edge(0,h),edge(1.4,h),.007,.006,0xcac6bc)
    }
    for(const t of [.451,.958]){
      const q=(u:number,h:number,d=0)=>p(length+t+u,-.583+d,base+h)
      for(const s of [-1,1]){
        barrier(q(-.217,0,s*.212),q(.217,0,s*.212),.673,walls)
        barrier(q(s*.217,0,-.212),q(s*.217,0,.212),.673,walls)
      }
      if(!m)continue
      m.box(q(0,.337),.419,.657,.415,0xa51f33)
      m.box(q(0,.682),.464,.055,.458,0xc13948)
      m.beam(q(-.177,.612,-.213),q(.177,.612,-.213),.026,.049,0x630f1c)
    }
  }
  for(const f of [landing+.532,length+1.16]){
    const foot=p(f,.32*side,0),h=(f>length?top:mid)-.09,bottom=Math.min(h-.34,terrain(s,foot)-.28)
    if(m)m.box(up(foot,(h+bottom)/2),.24,h-bottom,.232,0xd9d7cf)
    barrier(p(f-.12,.32*side,bottom),p(f+.12,.32*side,bottom),h-bottom,walls)
  }
}
// The grade break at the west return is buried behind the low lawn.
// Keep the original kerb collision, but open the sightline under the
// clipped crowns and continue the soil to the sheltered column line.
function hedge(m:Lot,base:P,r:number){
  const stem=(f:number,k:number):P=>[base[0]+.345*k*f,base[1]+.743*f,base[2]-.094*f*k]
  for(const k of [-1,0,1])m.pipe(stem(-.063,k),stem(.778,k),.037,0x554c39,4)
  m.plant(up(base,.227),Math.min(1.19,r*1.46),3)
  for(let j=0;j<9;j++){
    const a=j*2.396,rad=r*(.455+.183*m.rand())
    const q:P=[base[0]+rad*Math.cos(a),base[1]+.268+.136*m.rand(),base[2]+.84*rad*Math.sin(a)]
    m.plant(q,r*(.674+.17*m.rand()),3)
  }
}
function fourGarden(s:SurfaceData,m:Lot|undefined,deck:number[]){
  const turns:P[]=[[-1343.27,-1.393,-208.53],[-1342.21,-1.23,-207.26],[-1340.83,-1.178,-206.53],
    [-1339.41,-1.015,-206.16],[-1336.409,-.84,-205.979],[-1332.306,-.54,-205.767],
    [-1328.573,-.308,-205.581],[-1325.713,-.264,-205.524]]
  const edge=turns.map(([x,y,z]):P=>[x,y-planterDrop(x,z),z])
  const inner=edge.map(([x,y,z],j):P=>[Math.max(-1342.31,x),y-.034,z-(j<3?.61:2.408)])
  for(let i=1;i<edge.length;i++){
    const a=edge[i-1],b=edge[i],c=inner[i],d=inner[i-1]
    strip(a,b,c,d,deck)
    if(!m)continue
    m.quad(a,b,c,d,0x748b47,4)
    m.quad(c,d,up(d,-.84),up(c,-.84),0x807869)
    if(i>=4){
      const n=i===5?3:2
      for(let j=0;j<n;j++){
        const u=(j+.51)/n,l=between(a,b,u),h=between(d,c,u)
        hedge(m,between(l,h,.405+.074*m.rand()),.707+.095*m.rand())
      }
    }
  }
  if(m)for(const t of [34.75,36.64,38.47,40.14,42.21,44.15,46.023,47.91,49.84,57.29]){
    const a=point(t,shoulder(t)+.94,0)
    // Match the finished soil on top of the wall, above the cut bank.
    a[1]=Math.max(terrain(s,a)+.087,walkY(s,t)-.026)
    hedge(m,a,.844+.106*m.rand())
  }
}

// F0912–26. The inside radius belongs to the edge of the paving.
// The retaining wall ends earlier and is not a constant offset of it.
const trackJoin=12.73
function trackReturn(s:SurfaceData,m:Lot|undefined,deck:number[],walls:number[]){
  // F0924–26 and F1265 view this kerb from opposite ends. The wider
  // course is outside the bollards. Keep the rear edge on the stone wall.
  const curb=[
    [-1340.46,-203.44,-1340.34,-205.4],[-1342.57,-203.59,-1341.016,-206.296],
    [-1343.84,-204.02,-1342.436,-207.026],[-1344.74,-204.88,-1343.06,-207.62],
    [-1345.207,-206.12,-1343.557,-208.18],[-1345.49,-207.59,-1343.94,-209.48],
    [-1345.60,-209.08,-1343.73,-210.24],[-1345.50,-210.56,-1343.47,-210.98],
    [-1345.13,-211.97,-1343.02,-212.47],[-1344.64,-213.33,-1342.37,-213.61],
    [-1343.58,-215.04,-1341.44,-215.36],[-1342.14,-217.24,-1340.31,-217.36],
    [-1340.91,-218.87,-1339.46,-218.91],[-1339.64,-220.07,-1338.84,-219.82],
    [-1338.56,-220.83,-1338.5,-220.06],[-1337.55,-221.39,-1337.93,-220.21],
    [-1336.46,-221.85,-1336.59,-220.29],[-1335.38,-222.13,-1335.18,-220.38]
  ]
  const origin=point(trackJoin,edgeWidth(trackJoin),walkY(s,trackJoin))
  const knots=curb.map(([x,z],i):P=>i?[x,s.height(x,z)+.174,z]:origin)
  const inner=curb.map(([, ,x,z],i):P=>i?
    [x,knots[i][1]+.016,z]:flags(s,trackJoin,1))
  // Chord-length tangents avoid a flat on the apex and share the last
  // tangent with the first straight kerb block beyond the junction.
  const len=(a:P,b:P)=>Math.hypot(a[0]-b[0],a[2]-b[2])
  function sample(i:number,t:number):P{
    const a=knots[i-1],b=knots[i]
    const p=knots[i-2]??point(trackJoin+1,edgeWidth(trackJoin+1),origin[1])
    const q=knots[i+1]??[-1334.27,b[1],-222.32]
    const h=len(a,b),u=t*(1-t)
    const at=(k:number)=>mix(a[k],b[k],t*t*(3-2*t))+h*u*((1-t)*(b[k]-p[k])/(h+len(p,a))-t*(q[k]-a[k])/(h+len(b,q)))
    const x=at(0),z=at(2)
    return [x,at(1),z]
  }
  const back=inner
  const paving=(a:P,b:P,c:P,d:P,ink:number,kind:number)=>{
    strip(a,b,c,d,deck)
    m?.quad(a,b,c,d,ink,kind)
  }
  for(let i=1;i<knots.length;i++){
    const n=Math.ceil(len(knots[i-1],knots[i])/.312)
    for(let j=0;j<n;j++){
      const a=sample(i,j/n),b=sample(i,(j+1)/n)
      const c=between(inner[i-1],inner[i],(j+1)/n),d=between(inner[i-1],inner[i],j/n)
      const inset=(p:P,q:P,w:number)=>between(p,q,Math.min(1,w/len(p,q)))
      const e=inset(a,d,.148),f=inset(b,c,.148)
      paving(a,b,f,e,j%2?0xaca99f:0xb8b6ac,104)
      paving(e,f,c,d,(i+j)%4?0x99998d:0xa3a39a,80)
      // Back the lip with the continuous road base, including the old
      // cut-out at the junction. Do not carry this over the walk.
      const bed=(p:P):P=>{
        const x=p[0]-(i<7?4.37:1.87),z=p[2]
        return [x,s.height(x,z)+.038,z]
      }
      const toe=(p:P):P=>[p[0],terrain(s,p)+.038,p[2]]
      if(!m)continue
      m.quad(toe(a),toe(b),bed(b),bed(a),0x817f7a,5)
      m.quad(a,b,up(b,-.394),up(a,-.394),0x78766e,104)
      m.quad(c,d,up(d,-.634),up(c,-.634),0x7c7c6e)
      // Give the joint a physical width even on short end tiles. The
      // former fractional inset could round to zero on the 2 mm grid.
      const seam=(p:P,q:P,r:P,t:P)=>m.quad(up(p,.003),up(q,.003),up(inset(q,r,.008),.003),up(inset(p,t,.008),.003),0x77776d,104)
      seam(a,d,c,b);seam(e,f,c,d)
      for(let k=1;k<4;k++)seam(between(e,d,k/4),between(f,c,k/4),c,d)
    }
  }
  // The two granite bollards in F0924–27 stand abreast on the
  // diagonal paving course before the kerb turns south.
  for(const f of [.377,.601]){
    const p=between(knots[3],back[3],f)
    barrier([p[0]-.089,p[1],p[2]],[p[0]+.089,p[1],p[2]],.482,walls)
    barrier([p[0],p[1],p[2]-.089],[p[0],p[1],p[2]+.089],.482,walls)
    if(m){
      m.pipe(p,up(p,.481),.091,0x727873,9,true)
      m.pipe(up(p,.386),up(p,.426),.093,0xa9aaa1,9,true)
    }
  }
  // The northern stone course continues behind the drainpipe and
  // returns below the overhung balconies, short of the inner walkway.
  {
    const grid=back[17]
    for(let k=0;k<4;k++){
      const a:P=[grid[0]+1.28*k,grid[1]+.041*k,grid[2]-.081*k]
      const b:P=[a[0]+1.28,a[1]+.041,a[2]-.081]
      const c:P=[b[0],-.264,b[2]],d:P=[a[0],-.264,a[2]]
      strip(up(a,-.32),up(b,-.32),c,d,walls)
      if(!m)continue
      m.quad(up(a,-.32),up(b,-.32),c,d,0xa6a59f,104)
      rock(m,(u,h)=>{const t=between(between(a,b,u/1.28),between(d,c,u/1.28),h);t[2]-=.019;return t},0,1.28,7,true)
      m.beam(up(c,.08),up(d,.08),.245,.183,enamel)
    }
  }
  // Close the wedge between the rounded end and the side-street lip.
  // The planting bed terminates at the paving instead of crossing it.
  const patch=(x:number,z:number):P=>[x,s.height(x,z)+.047,z]
  const knotsEnd=knots[17],root=back[17]
  for(let i=0;i<24;i++){
    const x=knotsEnd[0]+i*.375
    const lip=(x:number)=>mix(knotsEnd[2],-222.63,fade((x-knotsEnd[0])/3.8))
    const end=(x:number)=>mix(root[2],-220.704,sat((x-root[0])/5.12))
    const toe=(x:number):P=>up(patch(x,lip(x)),.127)
    const rear=(x:number):P=>up(toe(x),.016)
    const a=toe(x),b=toe(x+.375)
    const c=rear(x+.375),d=rear(x)
    d[2]=end(x);c[2]=end(x+.375)
    if(i===0)d[0]=root[0]
    paving(a,b,c,d,0x99998d,80)
    if(m){
      m.quad(a,b,up(b,-.43),up(a,-.43),0x77766d,104)
      m.quad(c,d,up(d,-.75),up(c,-.75),0x77766d,104)
      m.quad(a,d,between(d,c,.022),between(a,b,.022),0x77766d,104)
    }
  }
  // Clip the grass to the curved throat instead of a large slanted
  // triangle. The far end eases back into the original surveyed bank.
  const rim:XZ[]=[[-1338.859,-225.34],[-1337.5,-226.45],[-1335.9,-227.148],
    [-1334,-227.42],[-1331,-227.444],[-1328,-227.47],[-1326.48,-227.54]]
  const field:XZ[]=[[-1339.91,-219.29],[-1338.47,-220.52],[-1336.27,-221.736],
    [-1334,-222.186],[-1331,-222.58],[-1328,-222.58],[-1326.48,-222.58]]
  for(let k=1;k<rim.length;k++){
    const pos=(u:number,v:number)=>{
      const axis=(i:number)=>mix(mix(rim[k-1][i],rim[k][i],u),mix(field[k-1][i],field[k][i],u),v)
      const x=axis(0),z=axis(1),p=patch(x,z)
      const w=fade((x+1338.86)/1.11)*fade((z+227.49)/1.3)*fade((-222.23-z)/.82)
      p[1]+=w*(.148+.047*Math.sin(x*1.3))
      return p
    }
    for(let i=0;i<6;i++)for(let j=0;j<9;j++){
      const a=pos(i/6,j/9),b=pos((i+1)/6,j/9),c=pos((i+1)/6,(j+1)/9),d=pos(i/6,(j+1)/9)
      if(k>=2)paving(a,b,c,d,0x687c3e,4)
      else m?.quad(a,b,c,d,0x817f7a,5)
    }
  }
  // F1270–73. A low, clipped shrub is visible beyond the painted
  // fan palm. Its outer leaves stay behind the uphill kerb.
  if(m){
    const x=-1330.91,z=-226.76,h=s.height(x,z)+.154
    for(let i=0;i<6;i++){
      const a=i*2.4,u=.53*Math.cos(a),v=.265*Math.sin(a)
      m.pipe([x+.24*u,h-.12,z+.24*v],[x+u,h+.83,z+v],.034,0x5d5340,5)
    }
    for(let i=0;i<28;i++){
      const r=Math.sqrt(i/28),a=i*2.4
      m.plant([x+.793*r*Math.cos(a),h+.939-.325*r*r,z+.334*r*Math.sin(a)],.444+.045*(i%4),3)
    }
  }
  // Close the stone end below the former planter, set back from the
  // arc of the kerb. There is no projecting pier on the pavement.
  const end=back[5],tail:P=[-1343.27,end[1],-208.53]
  const tip=up(end,-1.68-end[1]),lip=up(tail,-1.393-tail[1])
  strip(up(end,-.28),up(tail,-.28),lip,tip,walls)
  if(m){
    m.quad(up(end,-.28),up(tail,-.28),lip,tip,0x77736b,104)
    m.beam(tip,lip,.159,.098,0xb9b7ac)
  }
  const cap=back.slice(13).map(([x,,z],i):P=>[x,-.30+.008*i,z])
  for(let i=1;i<cap.length;i++){
    const a=up(back[i+12],-.164),b=up(back[i+13],-.164),c=cap[i],d=cap[i-1]
    strip(a,b,c,d,walls)
    const flank=(p:P):P=>[p[0]+.025,p[1],-219.07]
    const e=flank(c),f=flank(d)
    strip(c,d,f,e,deck)
    if(!m)continue
    m.quad(a,b,c,d,0xaba79b,104)
    const length=Math.hypot(c[0]-d[0],c[2]-d[2])
    rock(m,(u,h)=>{
      const p=between(between(a,b,u/length),between(d,c,u/length),h)
      return [p[0]-.006,p[1],p[2]-.012]
    },0,length,5)
    m.quad(c,d,f,e,0x73843e,4)
    m.beam(up(c,.037),up(d,.037),.242,.127,enamel)
    m.beam(up(c,.162),up(d,.162),.143,.148,0xe0c3b7)
    if(i>=3)hedge(m,between(between(c,d,.4),between(e,f,.4),.442),.53)
  }
}

// Two crossed strips give the narrow gallery rails a readable edge
// from below as well as from the street, without hidden end caps.
function ironwork(m:Lot,a:P,b:P,end?:P){
  const iron=0x493e39
  const bar=(p:P,q:P,w:number,ink=iron)=>{
    const d=Math.hypot(q[0]-p[0],q[2]-p[2])
    const x=.5*w*(p[2]-q[2])/d,z=.5*w*(q[0]-p[0])/d
    const side=(a:P,t:number):P=>[a[0]+t*x,a[1],a[2]+t*z]
    m.quad(up(p,-.5*w),up(q,-.5*w),up(q,.5*w),up(p,.5*w),ink)
    m.quad(side(p,-1),side(q,-1),side(q,1),side(p,1),ink)
  }
  bar(up(a,-.113),up(b,-.113),.067,0xbfbbae)
  for(const h of [.387,.876,1.052])bar(up(a,h),up(b,h),.033)
  if(!end)return
  for(let i=0;i<2;i++){
    const v=(x:number,y:number):P=>[a[0]+(i===0?x:0),a[1]+y,a[2]+(i===1?x:0)]
    m.quad(v(-.022,.248),v(.022,.248),v(.022,1.061),v(-.022,1.061),iron)
  }
  bar(up(a,.401),up(end,.873),.027)
  bar(up(end,.401),up(a,.873),.027)
}

// F0941–45: the sloping, paved gap behind the clipped shrubs runs
// through to the office piers. Keep its ends open to both flights.
function officeCourt(s:SurfaceData,m:Lot|undefined,deck:number[],walls:number[]){
  const face=dorms[0].parts[1],{p,length}=frame(face.a,face.b)
  const apron=(u:number,f:number)=>{
    const a=p(u,.046,0),[t]=project(a[0],a[2])
    const b=point(t,shoulder(t)+1.364,0)
    a[1]=Math.max(terrain(s,a)+.056,officeFloor(a[0],a[2]))
    b[1]=Math.max(terrain(s,b)+.098,walkY(s,t)-.071)
    const q=between(a,b,f)
    q[1]=Math.max(q[1],terrain(s,q)+.044)
    return q
  }
  for(let j=0;j<24;j++){
    const l=length*j/24,r=length*(j+1)/24
    for(let k=0;k<7;k++){
      const a=apron(l,k/7),b=apron(r,k/7),c=apron(r,(k+1)/7),d=apron(l,(k+1)/7)
      strip(a,b,c,d,deck)
      if(m){
        m.quad(a,b,c,d,k<2?0xb0ada1:0xbebcb2,80)
        if(j===0)m.quad(d,a,up(a,-.48),up(d,-.48),0x918f85)
        if(j===23)m.quad(b,c,up(c,-.48),up(b,-.48),0x918f85)
      }
    }
  }
  for(const u of [0,4.21,12.295,15.983,length]){
    const foot=p(u,1.29,0),base=terrain(s,foot)-.046
    for(const k of [-.163,.163]){
      barrier(p(u-.156,1.29+k,base),p(u+.156,1.29+k,base),5.09-base,walls)
      barrier(p(u+k,1.134,base),p(u+k,1.446,base),5.09-base,walls)
    }
    if(!m)continue
    const at=(h:number)=>p(u,1.304,h)
    m.box(at(base+.31),.347,.78,.373,0x8b8d8a)
    if(u===4.21||u===12.295){
      m.pipe(p(u-.182,1.456,base+.087),p(u-.182,1.456,4.65),.038,0xbabdb6,7)
      m.beam(p(u-.155,1.497,2.154),p(u+.155,1.497,2.154),.019,.222,0x215677)
      for(const v of [-.094,0,.094])m.box(p(u+v,1.513,2.154),.039,.066,.01,enamel)
    }
  }
  if(!m)return
  for(const u of [2.03,5.21,8.51,11.39,14.34]){
    const foot=apron(u,0)[1]
    const panel=(l:number,r:number,z:number,y:number,h:number,ink:number)=>
      m.quad(p(u+l,z,y),p(u+r,z,y),p(u+r,z,h),p(u+l,z,h),ink)
    panel(-1.28,1.28,.063,foot-.21,1.437,0x413e3a)
    panel(-1.136,.929,.078,foot-.17,1.33,0x252729)
    panel(.938,1.131,.09,foot-.15,1.33,0xaaa79b)
    panel(-1.28,1.28,.122,1.297,1.455,0xb7b2a2)
    m.beam(p(u-.14,.875,1.467),p(u+.14,.875,1.467),.157,.081,0xd7d4c8)
  }
}
function fourEnd(s:SurfaceData,m:Lot|undefined,deck:number[],walls:number[]){
  trackReturn(s,m,deck,walls)
  fourGarden(s,m,deck)
  officeCourt(s,m,deck,walls)
  // Northern streetside retaining wall below the semicircular galleries.
  const xy:XZ[]=[[-1338.84,-219.82],[-1339.46,-218.91],[-1340.31,-217.36],
    [-1341.44,-215.36],[-1342.37,-213.61],[-1343.02,-212.47],
    [-1343.47,-210.98],[-1343.94,-209.48],[-1343.34,-208.42]]
  for(let i=1;i<xy.length;i++){
    const a=xy[i-1],b=xy[i],{length,p}=frame(a,b)
    const q=(u:number,h:number,o=0)=>{
      const [x,,z]=p(u,o,0)
      const crown=-.30-.55*sat((z+219.82)/6.44)-.83*fade((z+213.38)/4.96)
      return [x,mix(s.height(x,z)-.18,crown,h),z] as P
    }
    const lo=q(0,0),hi=q(length,0),l=q(0,1),r=q(length,1)
    strip(lo,hi,r,l,walls)
    const left:P=[a[0]+1.58,l[1],a[1]+.18]
    const right:P=[b[0]+1.58,r[1],b[1]+.18]
    strip(l,r,right,left,deck)
    if(!m)continue
    m.quad(lo,hi,r,l,0xa29e93)
    rock(m,(t,f)=>q(t,f,.023),0,length,i<5?8:5,true)
    m.quad(l,r,right,left,0x80924d,4)
    m.beam(l,r,.236,.133,enamel)
    m.beam(up(l,.153),up(r,.153),.115,.18,0xdec6bc)
    if(i===3||i===5)hedge(m,q(length*.46,1,-.595),.73)
    for(let j=0;j<2;j++){
      const u=up(l,.132*j+.022),v=up(r,.132*j+.022)
      m.beam(u,v,.252,.118,0xedeae1)
      const n=Math.ceil(length/.091)
      for(let k=0;k<n;k++){
        const a=between(u,v,k/n),b=between(u,v,(k+.058)/n)
        m.beam(a,b,.255,.119,0xbab7af)
      }
    }
  }
  // F0918 / F1255: rounded end returning from the west face into the
  // long south wing, with dark diagonal inserts between black posts.
  const west=-1341.166,apex=-213.81,radius=1.842
  const curve=(t:number,h:number,d=0):P=>{
    const a=t*Math.PI*.5,r=radius+d
    return [west-r*Math.cos(a),h,apex+r*Math.sin(a)]
  }
  const col=(x:number,z:number,y0:number,y1:number,w=.465)=>{
    const p:P=[x,(y0+y1)/2,z]
    barrier([x-w*.5,y0,z],[x+w*.5,y0,z],y1-y0,walls)
    if(!m)return
    m.box(p,w,y1-y0,w,enamel)
    for(let u=y0+.102;u<y1-.002;u+=.102)
      m.box([x,u,z],w+.006,.006,w+.006,0xc5c2b9)
    for(let j=1;j<5;j++){
      const t=w*(j/5-.5)
      m.box([x+t,p[1],z],.006,y1-y0,w+.009,0xc2c0b9)
      m.box([x,p[1],z+t],w+.009,y1-y0,.006,0xc2c0b9)
    }
    m.box([x,y1-.1,z],w+.125,.2,w+.125,enamel)
  }
  // Set the service openings back under the floor. The two visible
  // bays close onto the return wall, with a lintel and shadow recess.
  const lower:XZ[]=[[-1331.37,-220.78],[-1337.49,-218.55],[-1340.87,-212.36],[-1342.46,-211.77]]
  for(let i=1;i<lower.length;i++){
    const {length,p}=frame(lower[i-1],lower[i])
    const face=(x:number,l:number,h:number,u:number,H:number,c:number)=>{
      if(m)m.quad(p(x,l,h),p(u,l,h),p(u,l,H),p(x,l,H),c)
    }
    const u=p(0,0,-2.03),v=p(length,0,-2.03)
    strip(u,v,up(v,3.73),up(u,3.73),walls)
    face(0,0,-2.03,length,1.704,0x403a35)
    face(0,-.09,1.283,length,1.67,0x8d877c)
    const n=Math.max(1,Math.round(length/1.27))
    for(let j=0;j<n;j++){
      const l=j*length/n,r=(j+1)*length/n
      face(l+.015,-.08,-.56,r-.015,1.185,j%2?0x2d383a:0x263134)
      face(l,-.095,-.55,l+.05,1.27,0xbebbb1)
      face(l,-.095,.821,r,.858,0x94918b)
    }
    if(m){
      m.beam(p(0,-.28,1.427),p(length,-.28,1.427),.52,.341,0xd2cfc4)
      m.quad(p(0,-2.15,-.34),p(length,-2.15,-.34),p(length,0,-.34),p(0,0,-.34),0x66645b)
    }
  }
  for(const [x,z]of [[-1341.368,-214.53],[-1339.237,-218.36],[-1336.17,-219.95],[-1332.35,-220.34]])
    col(x,z,-.87,1.646)
  if(m){
    const c:P=[-1341.368,1.486,-214.53]
    m.beam(c,[west-radius+.1,1.486,apex-.38],.232,.258,0xe2dfd4)
    m.beam(c,[-1340.97,1.486,-215.65],.182,.256,0xd7d6cc)
    m.pipe([west-.976,1.572,apex-.8],[west-.976,1.63,apex-.8],.125,0xaea997,16,true)
    m.pipe([west-.976,1.55,apex-.8],[west-.976,1.573,apex-.8],.116,0xeae7db,16,true)
  }
  for(let level=0;level<=dorms[0].levels-2;level++){
    const y=1.94+level*3.15
    const roof=level===dorms[0].levels-2
    const railing=(m:Lot,a:P,b:P,end?:P)=>{
      if(!roof){ironwork(m,a,b,end);return}
      m.quad(up(a,.259),up(b,.259),up(b,.562),up(a,.562),0x8c9e9e,106)
      m.quad(up(a,.562),up(b,.562),up(b,.708),up(a,.708),enamel,106)
    }
    const north=(j:number):P=>{
      const a=j*Math.PI/20
      const [x,z]=fourCorner(-1338.341-2.904*Math.sin(a),-222.44-.736*Math.cos(a))
      return [x,y,z]
    }
    const hub:P=[-1335.66,y,-219.68]
    for(let j=0;j<10;j++){
      const a=north(j),b=north(j+1)
      deck.push(...hub,...a,...b)
      barrier(a,b,roof?.708:1.08,walls)
      if(!m)continue
      m.tri(hub,a,b,0xe2ded2)
      m.tri(up(hub,-.312),up(a,-.312),up(b,-.312),0xcfcabf)
      m.quad(up(a,-.312),up(b,-.312),up(b,.267),up(a,.267),enamel,106)
      railing(m,a,b,j%2?undefined:north(j+2))
    }
    // From the opposite direction the same round end is visible on
    // the east gable, set back from the stairs between Nos. 4 and 5.
    const e=frame(dorms[0].parts[3].b,[-1284.403,-234.679])
    const origin=e.p(e.length-1.69,.434,y)
    const bow=(j:number)=>e.p(e.length-1.69-1.669*Math.cos(Math.PI*j/10),.434+1.693*Math.sin(Math.PI*j/10),y)
    for(let j=0;j<10;j++){
      const a=bow(j),b=bow(j+1)
      deck.push(...a,...b,...origin)
      barrier(a,b,roof?.708:1.08,walls)
      if(!m)continue
      m.tri(a,b,origin,0xe0ddd5)
      m.tri(up(a,-.277),up(b,-.277),up(origin,-.277),0xcac7bd)
      m.quad(up(a,-.277),up(b,-.277),up(b,.301),up(a,.301),enamel,106)
      railing(m,a,b,b)
    }
    const centre:P=[west,y,apex]
    const gallery=(j:number):P=>{
      if(j<=12){
        const t=j/12
        return [-1338.516-1.566*t-1.084*t*t,y,-219.685+4.033*(2*t-t*t)]
      }
      const a=(j-12)*Math.PI/32
      return [west-radius*Math.sin(a),y,apex-radius*Math.cos(a)]
    }
    const soffit=(a:P,b:P)=>{
      if(!m)return
      const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)
      const outer=(p:P,k:number,v:number):P=>[p[0]-dz*k/len,p[1]+v,p[2]+dx*k/len]
      for(const h of [-.327,.187]){
        const a0=outer(a,.042,h),b0=outer(b,.042,h)
        m.quad(a0,b0,up(b0,.073),up(a0,.073),0xf5f2ee,106)
        m.quad(outer(a,0,h),outer(b,0,h),b0,a0,0xc6c4ba)
      }
      for(const h of [-.218,-.123,-.028,.067,.162])
        m.quad(outer(a,.004,h),outer(b,.004,h),outer(b,.004,h+.005),outer(a,.004,h+.005),0xbcb9b4)
      const n=Math.max(1,Math.round(len/.093))
      for(let j=0;j<n;j++){
        const q=between(a,b,j/n),r=between(a,b,(j+.053)/n)
        m.quad(outer(q,.006,-.267),outer(r,.006,-.267),outer(r,.006,.184),outer(q,.006,.184),0xb3b0ab)
      }
    }
    if(m&&!roof){
      const {p,length}=frame([-1338.63,-219.3],[-1342.35,-211.87])
      for(let i=0;i<4;i++){
        const start=i*length*.25+.21,end=(i+1)*length*.25-.17
        const pane=(l:number,r:number,b:number,t:number,o:number,c:number)=>
          m.quad(p(l,o,y+b),p(r,o,y+b),p(r,o,y+t),p(l,o,y+t),c)
        pane(start,end,.19,2.41,.105,0xb4afa7)
        pane(start+.065,end-.065,.24,2.358,.114,i%2?0x394446:0x293639)
        pane(start,end,1.928,1.978,.128,0xdcd6ce)
        pane(mix(start,end,.5),mix(start,end,.5)+.041,.19,2.37,.13,0xccc7bf)
      }
      col(-1341.368,-214.53,y,y+2.835,.383)
      col(-1339.237,-218.36,y,y+2.835,.377)
    }
    for(let j=0;j<28;j++){
      const a=gallery(j),b=gallery(j+1)
      if(j<12){
        const inner=(t:number):P=>[-1338.19-1.48*t,y,-219.49+5.68*t]
        const c=inner((j+1)/12),d=inner(j/12)
        strip(a,b,c,d,deck)
        m?.quad(a,b,c,d,0xd8d5ca)
        m?.quad(up(a,-.313),up(b,-.313),up(c,-.313),up(d,-.313),0xd5d1c6)
        if(j===11){
          deck.push(...b,...c,...centre)
          m?.tri(b,c,centre,0xddd9cc)
          m?.tri(up(b,-.313),up(c,-.313),up(centre,-.313),0xd5d1c6)
        }
      }else{
        deck.push(...a,...b,...centre)
        m?.tri(a,b,centre,0xddd9cc)
        m?.tri(up(a,-.313),up(b,-.313),up(centre,-.313),0xd5d1c6)
      }
      barrier(a,b,roof?.708:1.08,walls)
      if(!m)continue
      m.quad(up(a,-.313),up(b,-.313),up(b,.266),up(a,.266),enamel,106)
      soffit(a,b)
      if(j>=3&&j<11&&!roof){
        m.quad(up(a,.262),up(b,.262),up(b,.942),up(a,.942),0xbb877d,106)
        m.beam(up(a,.978),up(b,.978),.172,.103,enamel)
      }else railing(m,a,b,j%2?undefined:gallery(j+2))
    }
    for(let j=0;j<12;j++){
      const a=curve(j/12,y),b=curve((j+1)/12,y)
      deck.push(...a,...b,...centre)
      barrier(a,b,roof?.708:1.08,walls)
      if(!m)continue
      m.tri(a,b,centre,0xdfdcd0)
      m.tri(up(a,-.313),up(b,-.313),up(centre,-.313),0xc8c4b7)
      m.quad(up(a,-.313),up(b,-.313),up(b,.266),up(a,.266),enamel)
      soffit(a,b);railing(m,a,b,j%2?undefined:curve((j+2)/12,y))
    }
  }
}
// The blue three-wheel carrier is stationary by the office on both
// passes. Leave the path to each flight clear on the back of its bed.
function serviceTrike(m:Lot|undefined,walls:number[]){
  const p:Plane=(u,d,h)=>[-1077.562+u,.637+h,-255.692+d-.058*u]
  const rim=[p(-1.237,-.118,0),p(-1.237,.119,0),p(.123,.451,0),p(1.28,.451,0),p(1.28,-.451,0),p(.123,-.451,0)]
  for(let j=0;j<rim.length;j++)barrier(rim[j],rim[(j+1)%rim.length],1.061,walls)
  if(!m)return
  const blue=0x285787,rubber=0x292b2e,aluminium=0xabb0aa
  for(const [u,d] of [[-.961,0],[.693,-.405],[.693,.405]]){
    const hub=p(u,d,.244)
    const q=(j:number,z:number,r:number)=>p(u+r*Math.sin(j*Math.PI/6),d+z,.244+r*Math.cos(j*Math.PI/6))
    for(let j=0;j<12;j++){
      m.quad(q(j,-.058,.244),q(j,.058,.244),q(j+1,.058,.244),q(j+1,-.058,.244),rubber)
      for(const side of [-.058,.058])m.quad(q(j,side,.244),q(j+1,side,.244),q(j+1,side,.154),q(j,side,.154),rubber)
      m.tri(q(j,0,.154),q(j+1,0,.154),hub,j%2?0x747976:aluminium)
    }
    m.pipe(p(u,d-.09,.244),p(u,d+.09,.244),.063,aluminium,6,true)
  }
  const beam=(u:number,v:number,d:number,h:number,w:number,b:number,c=blue)=>m.beam(p(u,d,h),p(v,d,h),w,b,c)
  beam(-.739,.987,0,.255,.376,.087)
  beam(-.453,.097,0,.444,.445,.341)
  beam(-.493,-.021,0,.664,.487,.119,rubber)
  beam(-.123,1.315,0,.544,.96,.096)
  for(const d of [-.465,.465]){
    beam(-.123,1.315,d,.714,.044,.271)
    beam(-.123,1.315,d,.869,.052,.068)
    for(let j=0;j<6;j++)m.box(p(j*.275-.085,d,.705),.041,.34,.079,0x376597)
    for(let j=0;j<3;j++)beam(.12+j*.434,.311+j*.434,d*1.06,.744,.023,.072,aluminium)
    m.pipe(p(-.079,d*.88,.754),p(-.233,d*.88,1.531),.017,aluminium,5)
  }
  for(const u of [-.106,1.282])m.beam(p(u,-.46,.724),p(u,.46,.724),.058,.315,blue)
  for(const side of [-1,1]){
    m.pipe(p(-.961,side*.073,.24),p(-.723,side*.073,1.04),.025,aluminium,5)
    m.pipe(p(-.824,side*.371,.6),p(-.91,side*.394,1.497),.017,aluminium,5)
    m.pipe(p(-.824,side*.371,.6),p(-.681,side*.095,.519),.018,aluminium,5)
    m.pipe(p(-.726,side*.284,1.044),p(-.813,side*.397,1.215),.012,aluminium,4)
    m.beam(p(-.813,side*.397,1.215),p(-.816,side*.477,1.228),.029,.093,rubber)
  }
  m.beam(p(-.798,0,.312),p(-.656,0,.812),.223,.114,blue)
  m.beam(p(-.468,0,.289),p(-.759,0,.482),.179,.118,blue)
  for(let j=-3;j<3;j++){
    const f=(a:number,d:number)=>p(-.961+.296*Math.sin(.414*a),d,.244+.296*Math.cos(.414*a))
    m.quad(f(j,-.087),f(j,.087),f(j+1,.087),f(j+1,-.087),blue)
  }
  beam(-1.071,-.062,0,1.514,.965,.047,0xdfdfd0)
  m.beam(p(-.726,-.371,1.046),p(-.726,.371,1.046),.049,.037,rubber)
  m.pipe(p(-.794,0,.907),p(-.949,0,.886),.077,0xede8d0,7,true)
  for(const u of [.191,.521,.847])for(const d of [-.186,.183])m.box(p(u,d,.783),.294,.368,.341,0xb8b09d)
}

// F1173–79. Two slender broadleaf trees between the street and the
// low court. The first rises from the last row of flags, the second
// from the planted edge in front of the blue utility trike.
function sevenTrees(s:SurfaceData,m:Lot|undefined,walls:number[]){
  for(const [t,d,h,reach] of [[284.97,3.78,4.633,1.01],[292.87,5.112,4.026,.906]]){
    const behind=d>shoulder(t)
    const base=walkY(s,t)+.006
    const p:Plane=(u,v,y)=>point(t+u,d+v,base+y)
    const a=p(-.449,-.175,0),b=p(.449,-.175,0),c=p(.449,.175,0),q=p(-.449,.175,0)
    if(behind){
      const l=p(-1.707,shoulder(t-1.707)-d,0),r=p(1.707,shoulder(t+1.707)-d,0)
      const u=p(1.707,.625,0),v=p(-1.707,.625,0)
      barrier(l,r,.134,walls)
      if(m){
        const lawn=[l,r,u,v]
        m.solid(lawn.map(p=>up(p,-.49)),.59,0xbebaae)
        m.quad(up(l,.105),up(r,.105),up(u,.105),up(v,.105),0x798643,4)
        m.beam(up(l,.124),up(r,.124),.116,.041,enamel)
      }
    }
    barrier(a,b,.134,walls)
    barrier(q,c,.134,walls)
    barrier(p(-.084,0,0),p(.084,0,0),h,walls)
    barrier(p(0,-.084,0),p(0,.084,0),h,walls)
    if(!m)continue
    if(!behind){
      m.solid([a,b,c,q].map(p=>up(p,-.063)),.127,0xb7b3a5)
      m.quad(p(-.404,-.139,.067),p(.404,-.139,.067),p(.404,.139,.067),p(-.404,.139,.067),0x746a4e)
    }
    const stem=(k:number)=>p(-.133*k,-.157*k,h*k)
    m.pipe(stem(0),stem(.719),.072,0x867866,7)
    m.pipe(stem(.719),stem(1),.045,0x84785f,6)
    for(let j=0;j<18;j++){
      const y=.312+.039*j,theta=t+j*2.399,dx=Math.cos(theta),dz=Math.sin(theta)
      const span=reach*(.568+.313*Math.cos(3.17*j)+.177*y)
      const end=p(span*dx-.133*y,span*dz-.157*y,h*y+.277)
      m.pipe(stem(y),end,.018,0x747151,4)
      for(let k=0;k<11;k++){
        const phi=k*2.4+theta,w=.27+.146*Math.cos(phi*4.38)
        const x=Math.cos(phi),z=Math.sin(phi)
        const leaf=(r:number,d:number):P=>[end[0]+x*w*r-z*d,end[1]+.343*r-.459*r*r-.4*Math.abs(d),end[2]+z*w*r+x*d]
        for(const side of [-1,1]){
          const c=[0x688633,0x556b23,0x487027,0x8a9b38,0x728939][(j+k)%5]
          m.quad(leaf(0,0),leaf(.39,.119*side),leaf(.85,.086*side),leaf(1.18,0),c)
          m.tri(leaf(.39,.119*side),leaf(.263,.201*side),leaf(.747,.095*side),c)
        }
      }
    }
  }
}

// A pair of cut-leaved saplings flank the front of the east flight.
function saplings(m:Lot|undefined,walls:number[]){
  const p:Plane=(u,d,h)=>[-1075.928+u,.637+h,-255.57+d-.06*u]
  barrier(p(-.067,0,0),p(2.081,0,0),.183,walls)
  for(const [u,h] of [[.294,2.81],[1.873,3.71]]){
    barrier(p(u-.072,0,.056),p(u+.072,0,.056),h,walls)
    if(!m)continue
    m.pipe(p(u,0,.097),p(u-.193,.099,h),.056,0x8a8066,6)
    for(let j=0;j<16;j++){
      const a=j*2.395,w=Math.sin(a),v=Math.cos(a),length=.671+.36*m.rand()
      const q=(k:number,d:number)=>p(u-.193+k*w*length-d*v,.099+k*v*length+d*w,
        h-.481+.041*j+.497*k-.539*k*k-.454*Math.abs(d))
      m.pipe(q(0,0),q(.421,0),.011,0x8d9761,4)
      for(const side of [-1,1])for(const k of [.41,.615,.812]){
        const ink=[0x53712c,0x758844,0x5e8337,0x7b9856][j%4]
        m.tri(q(k,0),q(k+.273,side*(.236-.053*k)),q(k+.231,0),ink)
      }
    }
  }
  if(m){
    m.beam(p(-.141,0,.064),p(2.271,0,.064),.655,.164,0xc6c3b6)
    m.beam(p(-.064,0,.145),p(2.205,0,.145),.524,.023,0x747e45)
  }
}

// The east access (d07.3) starts at the BACK of the flags. At its
// upper end both paving edges terminate on the existing first riser.
// The last two western edge points also locate the low court's return.
const wingFoot:P=[-1069.72,1.833,-255.32],wingHead:P=[-1071.498,1.997,-259.702]
function sevenWalk(s:SurfaceData,m:Lot|undefined,deck:number[],walls:number[]){
  const knots:[P,P][]=[
    [[-1067.21,1.302,-243.14],[-1064.85,1.302,-242.96]],
    [[-1066.75,1.352,-244.08],[-1064.542,1.352,-244.13]],
    [[-1066.89,1.403,-245.21],[-1064.87,1.403,-245.731]],
    [[-1068.19,1.616,-250.14],[-1066.17,1.616,-250.672]],
    [wingFoot,[-1067.54,1.833,-255.889]],
    [wingHead,[-1069.309,1.997,-260.05]]
  ]
  let prev=sevenLip.map(t=>flags(s,t,1))
  const low=(p:P)=>up(p,Math.min(-.49,terrain(s,p)-p[1]-.288,.29-p[1]))
  for(const [j,[west,east]] of knots.entries()){
    const base=prev
    const n=Math.ceil(Math.hypot(west[0]-base[0][0],west[2]-base[0][2])/.422)
    const end=[0,.065,.2825,.5,.7175,.935,1].map(t=>between(west,east,t))
    for(let i=1;i<=n;i++){
      const next=end.map((p,k)=>between(base[k],p,i/n))
      for(let k=0;k<next.length-1;k++){
        const a=prev[k],b=prev[k+1],c=next[k+1],d=next[k]
        strip(a,b,c,d,deck)
        if(m)m.quad(a,b,c,d,k===0||k===5?0xb19480:0xc6bdb0,80)
      }
      if(m){
        for(const k of [0,6]){
          const a=prev[k],b=next[k]
          m.quad(a,b,low(b),low(a),0xa89f90,104)
        }
        if(i%3===0&&i<n)m.quad(up(next[1],.002),up(next[5],.002),
          up(between(next[5],prev[5],.032),.002),up(between(next[1],prev[1],.032),.002),0x93897e)
      }
      prev=next
    }
    if(j===knots.length-1){
      // Close the west side even below the landing under the flight.
      strip(low(wingFoot),low(wingHead),wingHead,wingFoot,walls)
      if(m)m.quad(west,east,low(east),low(west),0x9a9186,104)
    }
  }
}

// The last stair opens into a low paved court. Its landing remains on
// the horizontal gallery datum. The glazing and the stairwell return
// sit behind the tiled colonnade, clear of the first and last treads.
function sevenCourt(s:SurfaceData,m:Lot|undefined,deck:number[],walls:number[]){
  const front=(u:number,h=.637):P=>[u,h,-254.861-.062*(u+1077)]
  const rear=(u:number,h=.637):P=>[u,h,-259.639-.028*(u+1077)]
  const left=-1089.52,right=-1072.058
  const a=front(left),b=front(right),c=rear(right),d=rear(left)
  const toe:P=[wingFoot[0],.637,wingFoot[2]],heel:P=[wingHead[0],.637,wingHead[2]]
  strip(a,b,c,d,deck)
  // f1176–82 put the stair to the west of the office, beyond the
  // red cabinet. The apron under the flight joins the existing court.
  const westFront:P=[-1096.65,.637,-255.143],westBack=rear(-1096.65)
  strip(westFront,a,d,westBack,deck)
  barrier(westBack,d,1.98,walls)
  if(m){
    m.solid([westFront,a,d,westBack].map(q=>up(q,-.302)),.292,0xb6b0a7)
    m.quad(westFront,a,d,westBack,0xa9a397,80)
    m.quad(westBack,d,up(d,1.994),up(westBack,1.994),0xdad3c9,106)
    m.quad(up(westBack,4.236),up(d,4.236),up(d,5.153),up(westBack,5.153),0xbb9086,106)
    m.beam(up(westFront,-.057),up(a,-.057),.126,.165,enamel)
  }
  strip(b,toe,heel,c,deck)
  barrier(c,heel,1.6,walls)
  if(m){
    m.solid([a,b,c,d].map(q=>up(q,-.253)),.242,0xb6b0a7)
    m.quad(a,b,c,d,0xa9a397,80)
    m.solid([b,toe,heel,c].map(q=>up(q,-.63)),.619,0xb6b0a7)
    m.quad(b,toe,heel,c,0xa9a397,80)
    m.quad(c,heel,up(heel,1.88),up(c,1.88),0xd8d3c8)
    m.beam(up(c,.106),up(heel,.106),.085,.23,0xa6a093)
    m.beam(front(left,.629),front(-1081.56,.629),.129,.099,enamel)
  }
  // F1023–24. The first two office windows share a flush brick mullion.
  // The next post projects a full tile bay ahead of the number disc.
  const piers=[-1088.75,-1084.669,-1081.312,-1078.138,-1075.397,-1072.291]
  const service=(x:number,h:number,d:number):P=>[x,h,-259.643-.028*(x+1077)+d]
  barrier(service(piers[0],.616,.021),service(piers[piers.length-1],.616,.021),2,walls)
  const counter=service(piers[1]+1.826,.635,.932)
  const rim=[[-.678,-.259],[.678,-.259],[.678,.259],[-.678,.259]]
    .map(([x,z]):P=>[counter[0]+x,counter[1],counter[2]+z])
  for(let i=0;i<4;i++)barrier(rim[i],rim[(i+1)%4],.815,walls)
  for(let i=0;i<piers.length;i++){
    const x=piers[i],p=(u:number,h:number):P=>[x+u,h,(i===2?-257.897:-258.931)-.031*(x+1077)]
    const w=i===2?.316:.184
    if(i!==1)barrier(p(-w,.534),p(w,.534),5.249,walls)
    if(!m)continue
    if(i===1)m.beam(service(x,5.433,.021),service(x,5.433,1.583),.248,.252,enamel)
    else{
      m.box(p(0,3.109),2*w,5.194,.451,enamel)
      m.box(p(0,.867),2*w+.015,.463,.468,0xc8c8be)
      // Square tile courses continue to the underside of the balcony.
      const tile=(u:number,h:number,d=.23):P=>[x+u,h,p(0,h)[2]+d]
      for(let j=0;j<34;j++){
        const h=1.112+j*.133
        m.quad(tile(-w,h),tile(w,h),tile(w,h+.006),tile(-w,h+.006),0xc6c1b6,106)
      }
      for(let u=-w+.105;u<w-.025;u+=.105)
        m.quad(tile(u,1.108),tile(u+.005,1.108),tile(u+.005,5.617),tile(u,5.617),0xc6c1b6,106)
      if(i===2){
        m.beam(service(x,5.457,.01),tile(0,5.457),.423,.308,enamel)
        m.pipe(tile(-.249,.651,.284),tile(-.249,5.548,.284),.039,0xc9c8c0,8)
        for(const h of [1.147,2.51,3.067,4.707])
          m.pipe(tile(-.249,h,.284),tile(-.249,h+.033,.284),.052,metal,8)
        m.box(tile(.012,3.611,.255),.476,.174,.039,0x1e638d)
        for(let j=0;j<5;j++)m.box(tile(-.131+j*.071,3.607,.278),.045,.047,.009,enamel)
      }
    }
    if(i<piers.length-1){
      const length=piers[i+1]-x
      const q=(u:number,h:number,d=.012)=>service(x+u,h,d)
      const panel=(t:number,k:number,y:number,h:number,d:number,ink:number)=>
        m.quad(q(t,y,d),q(k,y,d),q(k,h,d),q(t,h,d),ink)
      panel(0,length,.596,2.624,.021,i===1?0xefeadd:0xd8d3c8)
      panel(0,length,.639,.696,.035,0x702e33)
      if(i===1){
        // The doorway and small counter sit within the white colonnade,
        // one bay further west than the outbound stair (08:31.5).
        panel(.327,1.546,.642,2.268,.029,0xaca79a)
        for(const u of [.385,.952]){
          panel(u,u+.512,1.264,2.196,.043,0x6c726c)
          panel(u,u+.512,.713,1.177,.043,0xc5c0b2)
        }
        // The short service opening is flush with the tiled lintel.
        // Its two narrow returns enclose the original drainpipes.
        panel(1.711,length-.111,.655,2.337,.293,0xe3dfd3)
        for(const u of [1.711,length-.111])m.quad(q(u,.655,.012),q(u,.655,.293),q(u,2.337,.293),q(u,2.337,.012),0xd1cabd)
        panel(1.874,length-.287,.872,2.175,.306,0x928574)
        for(let k=0;k<3;k++)panel(1.957+.468*k,2.392+.468*k,1.346,2.102,.319,0x777975)
        m.box(up(counter,.389),1.356,.772,.517,0xe4e3da)
        for(const h of [.058,.776])m.box(up(counter,h),1.386,.075,.544,0x8fa371)
      }else if(i>=2){
        panel(.291,length-.312,.792,2.222,.029,0xbdbdb3)
        panel(.335,length-.348,1.283,2.183,.04,0x686962)
        for(const u of [.398,length*.5,length-.491])panel(u,u+.058,1.273,2.207,.051,0xc4c3b8)
      }
      const offset=.281
      panel(0,length,2.328,2.669,.042+offset,enamel)
      panel(0,length,2.669,3.126,.042+offset,enamel)
      {
        // Project the tiled window wall past the original corner post.
        // The top of the service recess forms its continuous soffit.
        m.quad(q(.03,2.328,.015),q(length-.03,2.328,.015),
          q(length-.03,2.328,.042+offset),q(.03,2.328,.042+offset),0xe0dbd0)
        panel(0,length,3.126,5.576,.031+offset,0xbe9185)
        panel(0,length,5.576,5.628,.039+offset,enamel)
        const l=i===0?1.801:.431,r=length-.461
        panel(l,r,3.868,5.551,.054+offset,0x464641)
        for(let k=0;k<=4;k++){
          const t=mix(l-.028,r-.015,k/4)
          panel(t,t+(k===2?.082:.046),3.837,k%2===0?5.565:5.101,.062+offset,0xd7d8ce)
        }
        for(const y of [3.835,5.071,5.534])panel(l-.023,r+.031,y,y+.043,.063+offset,enamel)
        if(i===1){
          numberPlate(m,(u,d,h)=>q(u,h,d),7,1.626,.091+offset,3.502)
          panel(-.173,.173,3.512,3.652,.074+offset,0x225376)
          for(let j=0;j<5;j++)panel(-.142+j*.059,-.114+j*.059,3.587,3.624,.081+offset,enamel)
          for(let j=0;j<3;j++)panel(-.072+j*.059,-.042+j*.059,3.536,3.565,.081+offset,enamel)
        }
      }
      if(i===0){
        panel(.249,.987,4.834,5.414,.357,0xd4c7b9)
        panel(.281,.941,4.877,5.373,.368,0x343438)
        panel(.916,1.688,.639,2.153,.054,0x982533)
        panel(.995,1.617,.853,1.971,.067,0x863637)
        for(const u of [.985,1.30,1.593])panel(u,u+.037,.65,2.077,.081,0xb0393e)
        for(let j=0;j<21;j++)panel(1.756,2.843,.713+j*.07,.761+j*.07,.052,0xd3cec2)
      }
    }
  }
  // Plain tiled screen on the west of the access flight, seen edge-on
  // on the outbound run and almost broadside in the return view.
  const {p,length}=frame([-1096.781,-260.45],[-1096.616,-254.995])
  const body=[p(0,-.65,.407),p(length,-.65,.407),p(length,-.043,.407),p(0,-.043,.407)]
  for(let i=0;i<4;i++)barrier(body[i],body[(i+1)%4],24.124,walls)
  if(!m)return
  m.solid(body,24.124,enamel)
  const panel=(u:number,v:number,y:number,h:number,z:number,ink:number)=>
    m.quad(p(u,z,y),p(v,z,y),p(v,z,h),p(u,z,h),ink,106)
  panel(.111,length-.183,.677,24.47,-.654,0xbe9087)
  for(let j=1;j<142;j++){
    const y=.849+j*.161
    panel(.111,length-.183,y,y+.007,-.662,0x9e7e74)
  }
  // The small blue landing marker is independent of the two large
  // building numbers. Its strip sits above the west handrail.
  m.beam(p(.093,-.712,3.94),p(length-.095,-.712,3.94),.149,.093,0xd2c5b8)
  const marker=length-.729
  m.pipe(p(marker,-.662,4.132),p(marker,-.691,4.132),.155,0x374d71,16,true)
  m.beam(p(marker-.062,-.703,4.201),p(marker+.056,-.703,4.201),.014,.026,enamel)
  m.beam(p(marker-.056,-.702,4.201),p(marker+.032,-.702,4.052),.019,.023,enamel)
  const face=frame([-1096.616,-254.995],[-1096.01,-255.013])
  m.quad(face.p(0,.01,.68),face.p(face.length,.01,.68),face.p(face.length,.01,24.36),face.p(0,.01,24.36),0xc79d8e,106)
  const lip=front(-1088.94)
  const h=terrain(s,lip)
  if(h<lip[1]-.17)m.quad(lip,front(left),front(left,h-.161),up(lip,h-lip[1]-.161),0xb8b2a6)
}

// The branch at No. 5 connects to the existing upper tread of
// 865860588. Its visual WSP and centimetre contact mesh round the
// leading edge differently. End just inside both versions of the tread.
function stairApron(s:SurfaceData,m:Lot|undefined,deck:number[]){
  const cuts=sections(ends[2],ends[3]).filter(t=>t>=88.45&&t<92.1)
  const a:P=[-1273.69,1.82,-226.794],b:P=[-1271.65,1.82,-228.174]
  const row=(t:number)=>[flags(s,t,1),between(a,b,(t-cuts[0])/(cuts[cuts.length-1]-cuts[0]))]
  let [l,r]=row(cuts[0])
  for(const t of cuts.slice(1)){
    const [u,v]=row(t)
    strip(l,u,v,r,deck)
    m?.quad(l,u,v,r,0xaa947a,80)
    if(m){
      const edge=t===cuts[1]?[l,r]:t===cuts[cuts.length-1]?[v,u]:undefined
      if(edge)m.quad(edge[0],edge[1],up(edge[1],-.59),up(edge[0],-.59),0x948975)
    }
    l=u;r=v
  }
}

function access(s:SurfaceData,m:Lot|undefined,deck:number[],walls:number[],j:number){
  if(j===3)stairApron(s,m,deck)
  if(j===1){
    fourEnd(s,m,deck,walls)
    const approach=(a:XZ,b:XZ,h:number,count:number,side:number,reach:number)=>{
      const {p}=frame(a,b),u=p(0,-side*.754,h),v=p(0,side*.754,h)
      const r=p(-1.25,-side*.754,h),w=p(-1.25,side*.754,h)
      const start=project(u[0],u[2])[0],end=project(r[0],r[2])[0]
      const sidewalk=(a:number)=>point(a,shoulder(a),walkY(s,a)+.006)
      const l=sidewalk(start),k=sidewalk(end)
      strip(l,k,r,u,deck);strip(u,r,w,v,deck)
      if(m){
        m.quad(l,k,r,u,0xd3cec4,80)
        m.solid([u,r,w,v].map(a=>up(a,-.17)),.17,0xd5d0c5)
        for(const [a,b] of [[l,u],[k,r]])m.quad(a,b,up(b,-.39),up(a,-.39),shadow)
      }
      flight(s,m,deck,walls,a,b,h,1.94,count,reach,side)
    }
    // F0940–42: the lower return reaches the left edge just as the
    // number comes into view. Keep the upper landing at the entrance.
    approach([-1323.98,-208.63],[-1330.427,-207.34],walkY(s,30.14)+.028,18,1,3.793)
    approach([-1301.64,-216.544],[-1298.31,-217.972],walkY(s,54.38)+.08,8,-1,3.532)
  }
  if(j===5){
    sevenCourt(s,m,deck,walls)
    sevenTrees(s,m,walls)
    serviceTrike(m,walls)
    saplings(m,walls)
    // The two opposing white flights flank the same entrance courtyard.
    // Keep both upper landings to the west of hs.walk.d07.3 (road 605).
    flight(s,m,deck,walls,[-1089.09,-256.65],[-1094.32,-256.43],.637,2.67,13,3.694,1,true)
    flight(s,m,deck,walls,[-1077.127,-257.104],[-1072.881,-257.267],.637,2.67,12,3.421,-1,true)
    const join=(t:number)=>point(t,shoulder(t),walkY(s,t)+.006)
    const front=(u:number):P=>[u,.637,-254.861-.062*(u+1077)]
    const a=front(-1081.56),b=front(-1074.36),l=join(284.62),r=join(288.97)
    strip(l,r,b,a,deck)
    if(m){
      m.quad(l,r,b,a,0xc0bbae,80)
      for(const [u,v] of [[l,a],[r,b]])m.quad(u,v,up(v,-.48),up(u,-.48),shadow)
    }
  }
}


// F0985–88 and F1215–20. White and cream step-throughs, a carrier,
// then bicycles in front of the red car. Station, offset, yaw, paint.
const fiveBays=[
  [142.69,1.366,-2.67,0xe6e3dc],[143.72,1.337,-2.69,0x393e41],
  [144.73,1.374,-2.61,0xb7b9b6],[145.72,1.357,-2.67,0x373738],
  [146.74,1.421,-2.62,0xe3d8ab],[147.83,1.452,-2.46,0xd6dad9],
  [150.08,1.637,2.225,0x292c2e],[151.52,1.629,2.258,0x373e41],
  [153.68,1.554,2.142,0x292c2e],[155.07,1.662,2.194,0xb9b8b0]
]
// The three isolated bicycles opposite Five follow the road side of
// the kerb. Their handlebars must clear the lip as well as their tyres.
const fiveCycles=[
  [117.51,2.571,1.542,0x4c5452],[119.66,2.567,-1.609,0x427984],
  [128.85,2.576,-1.548,0x393934]
]
// F0945–62 and F1230–51. Station, distance in from the kerb, yaw,
// paint and fittings. The shared yellow pair precedes the covered
// white scooter and dark bicycle. Keep the stair mouth at 54–56 m.
type FourBay=[number,number,number,number,'share'|'step'|'cover'|'box'|'cycle'|'basket']
const fourBays:FourBay[]=[
  [35.92,.612,2.249,0xe2ae32,'share'],
  [46.47,.689,2.468,0xe2ae32,'share'],[47.94,.748,2.716,0xe2ae32,'share'],
  [49.11,.768,2.862,0xddd5c6,'step'],[50.57,.751,2.758,0xf3efe7,'cover'],
  [51.65,.744,-2.513,0x253449,'cycle'],[52.91,.705,2.583,0x9eb9bd,'step'],
  [56.62,.772,2.897,0x323239,'box'],[57.98,.789,3.076,0x714d46,'cover'],
  // The red mountain bike and white basket face the flags on the
  // other side of the gap. Two dark bicycles finish the group.
  [60.43,.794,-2.653,0x9c2a43,'cycle'],[62.14,.783,-2.618,0xe3e0d5,'basket'],
  [63.19,.776,2.914,0xe2ae32,'share'],[64.27,.771,2.583,0x333d42,'basket'],
  [65.33,.771,2.583,0x555d5d,'cycle'],
  [68.62,.792,2.983,0xe2ae32,'share'],[69.52,.781,2.942,0xe2ae32,'share'],
  // On the turn, the short pair leans away from the returning rider.
  [77.57,.692,-2.485,0xe4cd83,'share'],[79.75,.652,-2.372,0xe2ae32,'share'],
  [81.02,.597,-2.22,0xe2ae32,'share'],[84.56,.707,2.531,0xe2ae32,'share']
]
const fourAt=new Map(fourBays.map(bay=>[bay[0],bay]))
function fourFittings(m:Lot,p:Plane,bay:FourBay){
  const [,,,hue,style]=bay
  if(style==='share'){
    // Yellow helmet in the wire basket and a pale two-piece saddle.
    const rim=(i:number,r:number,h:number)=>p(r*Math.cos(i*Math.PI/4),-.546+r*Math.sin(i*Math.PI/4),h)
    for(let i=0;i<8;i++){
      m.quad(rim(i,.116,.734),rim(i+1,.116,.734),rim(i+1,.093,.808),rim(i,.093,.808),0xe1ab47)
      m.tri(rim(i,.093,.808),rim(i+1,.093,.808),p(0,-.546,.841),0xf2c360)
    }
    m.beam(p(0,.086,.719),p(0,.487,.747),.294,.047,0xdedcd4)
    m.beam(p(-.123,.553,.717),p(.123,.553,.717),.032,.054,0xbab9ac)
  }else if(style==='cover'){
    // The cream quilt wraps the bars and folds down either side.
    const side=(s:number):[P,P,P,P]=>[p(.277*s,-.342,1.033),p(.298*s,-.113,.911),
      p(.229*s,.022,.374),p(.185*s,-.296,.48)]
    const l=side(-1),r=side(1)
    m.quad(...l,0xe9e3d9)
    m.quad(...r,0xf0ece3)
    m.quad(l[0],r[0],r[1],l[1],0xf8f5ec)
    m.quad(l[1],r[1],r[2],l[2],0xeee7de)
    m.beam(l[2],r[2],.021,.014,0xad7771)
  }else if(style==='basket'){
    const rim=hue===0xe3e0d5?0xb88155:0x343638
    const corner=(i:number,r:number,h:number)=>p((i===1||i===2?1:-1)*r,-.527+(i>=2?1:-1)*r*.77,h)
    for(let i=0;i<4;i++){
      const next=(i+1)%4,a=corner(i,.158,.899),b=corner(next,.158,.899)
      const l=corner(i,.119,.694),r=corner(next,.119,.694)
      m.beam(a,b,.013,.025,rim)
      m.beam(l,r,.012,.016,rim)
      for(let j=0;j<6;j++)m.beam(between(l,r,j/6),between(a,b,j/6),.012,.011,rim)
    }
    m.beam(p(0,-.513,.698),p(0,-.344,.704),.081,.027,0x454747)
  }
}
// f0948–1021, f1198–1220. The paved walk and rail are behind the
// wheels. Leave the cross streets, access bridges and stairheads open.
// Each group is [station, count, spacing, side]. Positive is hall-side.
const ranks=[
  [16.64,2,1.86,1],...fourBays.map(([t])=>[t,1,0,1]),
  [95.43,7,1.82,1],[114.35,21,1.13,1],
  [fiveBays[0][0],fiveBays.length,0,1],[fiveCycles[0][0],fiveCycles.length,0,-1],
  [170.56,20,.979,1],[194.54,12,.93,1],[210.19,21,.952,1],
  // F0997–1004: angled rows on both sides. Leave the bridge openings
  // clear at the rail and finish the bank row before the open bend.
  [186.62,14,1.187,-1],[203.75,16,1.208,-1],
  // F1011–21 and F1185–94 show a continuous bare kerb before
  // Seven. The last six bikes are with the rank facing the rail,
  // west of the white lamp. Keep the lone bike on the other bank.
  [240.96,6,1.036,1],[272.15,1,1.16,-1],
  [306.42,2,1.83,1],[313.03,2,1.824,1]
]
export function scooter(m:Lot,p:Plane,hue:number,rack:boolean,luggage:boolean){
  const tyre=0x272c2e,chassis=0x3b4042
  // Each section gives the longitudinal station, the underside, the
  // top and the half-width. The recessed step-through sits below the
  // seat bucket, leaving the rim and rear suspension visible.
  const shell=(nodes:number[][],ink:number,cap:number)=>{
    const at=([l,b,h,w]:number[])=>[p(-w,l,b),p(w,l,b),p(w*.855,l,h),p(-w*.855,l,h)] as const
    let a=at(nodes[0])
    m.quad(...a,ink)
    for(let i=1;i<nodes.length;i++){
      const b=at(nodes[i])
      for(let k=0;k<4;k++){
        const j=(k+1)%4
        m.quad(a[k],a[j],b[j],b[k],k===0?chassis:k===2?cap:ink)
      }
      a=b
    }
    m.quad(...a,ink)
  }
  shell([[-.476,.339,.457,.133],[-.325,.193,.259,.163],[.135,.192,.258,.147],[.32,.32,.374,.11]],chassis,0x555957)
  shell([[-.466,.342,.426,.117],[-.397,.416,.721,.149],[-.312,.301,.822,.128],[-.244,.24,.655,.101]],hue,chassis)
  shell([[.012,.227,.542,.117],[.069,.239,.614,.17],[.24,.287,.645,.183],[.378,.455,.658,.171],
    [.521,.487,.627,.135],[.582,.538,.592,.077]],hue,chassis)
  shell([[.018,.601,.63,.083],[.076,.601,.698,.162],[.347,.625,.732,.167],
    [.528,.628,.737,.131],[.59,.669,.719,.084]],tyre,hue===0xe2ae32?0xaaa79a:0x444541)
  for(const k of [-.502,.502]){
    const f=(a:number,d:number)=>p(d,k+.261*Math.sin(a),.219+.267*Math.cos(a))
    for(let j=-2;j<2;j++)m.quad(f(.56*j,-.089),f(.56*j,.089),f(.56*(j+1),.089),f(.56*(j+1),-.089),k<0?hue:chassis)
  }
  for(const x of [-.091,.091])m.quad(p(x,-.518,.22),p(x,-.472,.213),p(x,-.327,.683),p(x,-.36,.697),chassis)
  m.quad(p(-.107,.564,.582),p(.107,.564,.582),p(.111,.526,.624),p(-.111,.526,.624),0xab3437)
  m.pipe(p(-.101,.085,.212),p(-.257,.152,.012),.016,tyre,4)
  m.pipe(p(0,-.292,.867),p(0,-.381,.889),.079,hue,7)
  m.pipe(p(0,-.377,.889),p(0,-.388,.891),.068,0xe6e2cf,7,true)
  if(luggage){
    shell([[.54,.73,.865,.139],[.594,.715,.914,.185],[.744,.736,.905,.16]],0x464949,tyre)
    m.quad(p(-.129,.746,.795),p(.129,.746,.795),p(.127,.746,.827),p(-.127,.746,.827),0x862d27)
  }
  if(rack){
    const q=(a:number,b:number,h:number)=>p(a*(.138+h*.036),-.549-b*(.096+.036*h),.574+h*.185)
    for(const sign of [-1,1]){
      m.quad(q(sign,-1,1),q(sign,1,1),q(sign,1,.872),q(sign,-1,.872),tyre)
      m.quad(q(-1,sign,1),q(1,sign,1),q(1,sign,.872),q(-1,sign,.872),tyre)
      for(let i=0;i<6;i++){
        const x=2*i/5-1
        m.quad(q(sign,x,0),q(sign,x,1),q(sign,x+.094,1),q(sign,x+.094,0),chassis)
        m.quad(q(x,sign,0),q(x,sign,1),q(x+.094,sign,1),q(x+.094,sign,0),chassis)
      }
    }
    m.quad(q(-1,-1,0),q(1,-1,0),q(1,1,0),q(-1,1,0),chassis)
  }
}

// F0988–0991 and F1211–1215 show the red crossover facing west
// between the last scooters at Five and the white mast at the gate.
export function parking(s:SurfaceData):ParkedCar[]{
  // The high tailgate in the return view matches the taller wagon.
  // Use its actual axle centres to seat it on this crowned section.
  const station=158.28,[x,,z]=surveyPoint(station,1.27,0),{dx,dz}=seg[5]
  const length=4.841,width=1.938,axle=1.3605,w=.8025
  const road=(u:number,v:number)=>s.height(x-dx*u+dz*v,z-dz*u-dx*v)+bedLift(station)
  const lf=road(axle,-w),rf=road(axle,w),lr=road(-axle,-w),rr=road(-axle,w)
  const slope=(lf+rf-lr-rr)/(4*axle),cross=(rf+rr-lf-lr)/(4*w)
  const y=(lf+rf+lr+rr-Math.abs(lf+rr-rf-lr))*.25
  const a=length*.477,b=width*.479
  const ring=[[a,b-.265],[a-.24,b],[-a+.24,b],[-a,b-.265],
    [-a,-b+.265],[-a+.24,-b],[a-.24,-b],[a,-b+.265]]
    .map(([u,v]):P=>[x-dx*u+dz*v,y+slope*u+cross*v-.12,z-dz*u-dx*v])
  const hull:number[]=[]
  for(let i=0;i<8;i++){
    const l=ring[i],r=ring[(i+1)%8]
    strip(l,r,up(r,1.703),up(l,1.703),hull)
  }
  return [{asset:'wagon',crossover:true,inLane:true,color:0x70273e,x,y,z,yaw:Math.atan2(dx,dz),tilt:Math.atan(slope),
    roll:Math.atan(cross),hull,width,length,axle,w}]
}
// Seen in reverse order in F1022–27 and F1171–80. Keep the gap
// between the plain black scooter and the cream headlamp open.
// Station, distance from centreline, steering and body colour.
const sevenBays=[
  // F1022–26 and F1175–80. The first black scooter has a separate
  // pillion pad, then the mint basket and the grey step-through.
  // The round cream headlamp faces the oncoming rider from the west.
  [285.624,1.875,1.722,0x282a30],[289.739,1.51,1.921,0x95c4ae],[292.922,1.906,1.614,0xa7aaa6],
  [296.182,2.929,1.774,0xf2e9ce],[297.414,2.711,2.781,0x313137],[298.128,2.711,2.764,0x27282d],
  [298.864,2.732,2.717,0xd6d5ce],[299.593,2.525,2.766,0x71406e]
]
function twoWheelers(s:SurfaceData,m:Lot|undefined,walls:number[],start:number,end:number){
  const runs=start>=235?[...ranks,...sevenBays.map(([t],i)=>[t,1,1,1,i])]:ranks
  for(const [a,count,space,side,index] of runs){
    if(a<start||a>=end)continue
    const seven=sevenBays[index],cycles=a===fiveCycles[0][0],row=a===114.35
    const four=fourAt.get(a),style=four?.[4]
    for(let j=0;j<count;j++){
      const five=a===fiveBays[0][0]?fiveBays[j]:undefined
      const bay=four??seven??five??(cycles?fiveCycles[j]:undefined)
      const t=bay?bay[0]:a+j*space,across=side>0&&t>158&&t<270
      const diagonal=side<0&&t>185&&t<225
      const reverse=!bay&&!row&&(Math.floor(a)+j)%4===0?-1:1
      const skew=Math.sin(.239*t+j*1.15)
      // F1000–10, F1199–1212. The rank follows the fence around
      // the curve. Its tails leave room for a rider coming back
      // past Six, including where both rows are visible at once.
      const inside=across&&t<232
      const angle=.56+.37*ramp(t,169,223,7)+.025*skew
      const yaw=bay?bay[2]:row?-2.26+.035*skew:inside?angle:across?.33+.146*skew:diagonal?.916+.121*skew:Math.PI/2-.095-.061*skew
      const sin=Math.sin(yaw)*reverse,cos=Math.cos(yaw)*reverse
      // Both tyres have a vertex at their lowest point. Take
      // the two axle contacts from the crowned road, never the walk Y.
      const inset=row?.643-.012*skew:across?.888:diagonal?.668:.468
      // Use a rigid frame at the kerb. Interpolating both axles in
      // the original station frame stretches the scooter across the bend.
      const lip=(q:number):XZ=>{
        const [x,,z]=point(q,edgeWidth(q),0)
        return [x,z]
      }
      const rail=inside||four?frame(lip(t-.25),lip(t+.25)):undefined
      const xy=(u:number,v:number)=>{
        if(rail){
          const d=four?.[1]??(.66*Math.abs(cos)+.235*Math.abs(sin)+.06)
          return rail.p(.5*rail.length+u*cos+v*sin,d-v*cos+u*sin,0)
        }
        const l=t+u*cos+v*sin
        return point(l,side*((bay?bay[1]:edgeWidth(l)-inset)+v*cos-u*sin),0)
      }
      const axle=(v:number)=>terrain(s,xy(0,v))+bedLift(t+v*sin)
      const front=axle(-.502),back=axle(.502)
      const p=(u:number,v:number,h:number)=>{
        const pos=xy(u,v)
        pos[1]=mix(front,back,(v+.502)/1.004)+h+.003
        return pos
      }
      const bike=four?style==='cycle'||style==='basket':seven?index===7:five?j>=7:row?j===8||j===17:cycles||t>174&&(j+Math.round(a))%3===0
      // The tyre tips are narrower than the bars. A rectangular wall
      // at the full handlebar width cuts the return line on the bend.
      const tip=bike?.794:.716
      const c=four?[p(-.069,-tip,0),p(.069,-tip,0),p(.296,-.327,0),p(.186,.513,0),
        p(.071,tip,0),p(-.071,tip,0),p(-.186,.513,0),p(-.296,-.327,0)]:
        [p(-.235,-.66,0),p(.235,-.66,0),p(.235,.66,0),p(-.235,.66,0)]
      for(let i=0;i<c.length;i++)barrier(c[i],c[(i+1)%c.length],.956,walls)
      if(!m)continue
      const steel=0x353839,tyre=0x252628,hub=0x90918a
      const hue=bay?bay[3]:t>=77&&t<83?0x408794:t<103&&side===1?0xe2ae32:t<103?0x4c91ad:
        [0x3f494b,0xb1b3ad,0xdcd9ce,0x53575a,0x36393b,0xd1c9b2,0x607783][(j+Math.floor(a))%7]
      const R=bike?.297:.219
      for(const l of [-.502,.502]){
        const tread=(u:number,v:number)=>p(u,l+v,.007)
        m.quad(tread(-.055,-.099),tread(.053,-.099),tread(.073,.073),tread(-.073,.072),0x6f6a64)
        // Use an odd number of diameters so opposite spoke strips
        // stay distinct, while retaining the bottom contact vertex.
        const half=bike&&(four||five||t>=184&&t<202)?9:5
        const q=(i:number,r:number,x=0)=>p(x,l+r*Math.sin(i*Math.PI/half),R+r*Math.cos(i*Math.PI/half))
        const rim=bike?.276:.146
        for(let i=0;i<2*half;i++){
          const x=bike?.022:.055
          m.quad(q(i,R,-x),q(i,R,x),q(i+1,R,x),q(i+1,R,-x),tyre)
          for(const d of [-x,x])m.quad(q(i,R,d),q(i+1,R,d),q(i+1,rim,d),q(i,rim,d),tyre)
          if(!bike)m.tri(q(i,rim),q(i+1,rim),p(0,l,R),i%2?0x676963:hub)
          else if(i%2===0)m.quad(q(i,rim),q(i+.08,rim),q(i+half+.08,rim),q(i+half,rim),hub)
        }
      }
      const beam=(l:number,h:number,r:number,k:number,w:number,e:number,c:number)=>m.beam(p(0,l,h),p(0,r,k),w,e,c)
      beam(-.509,R,-.309,1.012,.061,.064,steel)
      beam(.502,R,.074,.373,.061,.072,steel)
      if(bike){
        beam(.513,R,.193,.718,.036,.043,steel)
        beam(.193,.798,.07,.361,.044,.051,steel)
        beam(-.357,.794,.068,.378,.062,.063,hue)
        beam(-.357,.794,.172,.702,.042,.04,hue)
        beam(.08,.809,.307,.809,.172,.087,tyre)
        if(bay){
          m.pipe(p(-.047,.072,.364),p(.047,.072,.364),.085,steel,10,true)
          m.pipe(p(-.067,.27,.297),p(-.195,.189,.006),.011,steel,6)
          for(const sign of [-1,1]){
            m.pipe(p(.049*sign,.502,R),p(.065*sign,.17,.718),.011,hue,5)
            m.pipe(p(.05*sign,.071,.364),p(.098*sign,.147,.364+sign*.096),.012,steel,5)
            m.beam(p(.098*sign,.147,.364+sign*.096),p(.179*sign,.147,.364+sign*.096),.048,.017,tyre)
          }
        }
      }else{
        const box=four?style==='box':row?j%3!==1:five?j===0||j===3||j===6:j%4===2&&t>103
        scooter(m,p,hue,four?style==='share'||style==='step':t<104&&j%3!==0||index===1||index===6,box)
        if(box&&(five||row)){
          const colour=row&&j%4===0?0xeae8e1:0x323739
          m.beam(p(0,.514,.89),p(0,.757,.89),.406,.175,colour)
          m.beam(p(0,.524,.976),p(0,.745,.976),.373,.054,colour)
          m.beam(p(-.143,.758,.868),p(.143,.758,.868),.009,.031,0xa33d39)
        }
        if(seven){
          const cream=index===3
          m.beam(p(-.101,.514,.866),p(.101,.514,.866),.091,.17,cream?0xddcba6:hue)
          m.pipe(p(0,.478,.689),p(0,.511,.889),.019,metal,5)
          if(index<4){
            // Rear reflector and plate below the passenger pad.
            m.beam(p(-.093,.591,.596),p(.093,.591,.596),.025,.035,0xa42f28)
            m.beam(p(-.092,.598,.52),p(.092,.598,.52),.021,.096,0xd8d7ca)
            if(index!==1){
              m.beam(p(0,.406,.737),p(0,.568,.747),.273,.064,cream?0xc9af8c:0x292b2e)
              m.pipe(p(0,.493,.882),p(0,.541,.882),.097,cream?0xd2b794:0x292b2e,10,true)
            }
            if(index===0||index===2){
              m.pipe(p(0,-.365,.889),p(0,-.405,.889),.092,0xe8e7dd,12,true)
              m.pipe(p(0,-.405,.889),p(0,-.411,.889),.067,0x464b4e,12,true)
            }
          }
          if(cream){
            m.beam(p(0,.095,.716),p(0,.338,.739),.281,.064,0xd8bc99)
            m.pipe(p(0,-.357,.897),p(0,-.431,.916),.12,0xcfb77f,12)
            m.pipe(p(0,-.431,.916),p(0,-.449,.921),.102,0xfff8d6,12,true)
          }
        }
      }
      m.beam(p(-.304,-.311,1),p(.304,-.311,1),.041,.037,tyre)
      if(four)fourFittings(m,p,four)
      if(!bike&&(four?style!=='share':seven?index>=2:j%3!==0))for(const sign of [-1,1]){
        m.beam(p(.212*sign,-.315,1),p(.307*sign,-.346,1.206),.018,.025,metal)
        m.beam(p(.264*sign,-.351,1.22),p(.366*sign,-.354,1.22),.045,.071,seven&&index===3?0xe6dbc6:tyre)
      }
    }
  }
}
// F0972–0975 and F1213–1218 resolve another straight-arm lamp
// between the basket bicycle and the post with the curved stay.
function fiveBankLamp(s:SurfaceData,m:Lot|undefined,walls:number[],a:number,b:number){
  const t=141.78,d=-4.786
  if(t<a||t>=b)return
  const h=terrain(s,point(t,d,0))
  const p=(x:number,z:number,y:number)=>point(t+x,d+z,h+y)
  barrier(p(-.093,0,0),p(.093,0,0),5.68,walls)
  barrier(p(0,-.093,0),p(0,.093,0),5.68,walls)
  if(!m)return
  const paint=0xe4e4db
  m.pipe(p(0,0,-.17),p(0,0,1.04),.091,paint,9)
  m.pipe(p(0,0,1.04),p(0,0,5.68),.059,paint,9,true)
  m.pipe(p(0,0,1.005),p(0,0,1.073),.099,0xbfbfb7,9,true)
  m.pipe(p(0,0,5.613),p(0,1.439,5.754),.033,paint,7)
  m.beam(p(0,1.336,5.747),p(0,1.86,5.747),.21,.098,0x9d9e98)
  m.beam(p(0,1.377,5.688),p(0,1.823,5.688),.173,.035,0xf4f1df)
}
// The two outer corners of the No. 5 court carry equipment poles.
// On the east approach the return shot also shows a divided refuse bin.
function equipment(s:SurfaceData,m:Lot|undefined,walls:number[],j:number){
  for(const t of j===1?[72.61]:j===3?[93.57]:[167.34]){
    const h=walkY(s,t)+.002,side=t<100?1:-1
    // F0990 and F1212 show the same short, capped three-camera arm.
    // Keep the foot on the flags even at the recessed opening.
    const east=side<0,top=east?3.932:4.676,arm=east?.832:1.422
    const p=(x:number,d:number,y:number)=>east?surveyPoint(t+x,2.892+d,h+y):point(t+x,edgeWidth(t)+.373+d,h+y)
    barrier(p(-.116,0,0),p(.116,0,0),top+.034,walls)
    barrier(p(0,-.104,0),p(0,.104,0),top+.034,walls)
    if(side<0){
      // The twin bin runs along the kerb. Its short side faces the
      // pole, leaving a clear run behind it to the gallery bridge.
      const bin=(u:number,v:number,y:number)=>p(v-1.107,-.648-u,y)
      const base=[bin(-.997,-.104,0),bin(-.538,-.104,0),bin(-.538,.859,0),bin(-.997,.859,0)]
      for(let k=0;k<4;k++)barrier(base[k],base[(k+1)%4],1.042,walls)
      if(m){
        m.solid(base,.944,0xa4a39b)
        for(const d of [.172,.614]){
          const strip=(a:number,b:number,c:number,ink:number)=>
            m.quad(bin(-.528,d-.191,a),bin(-.528,d+.191,a),bin(-.528,d+.191,b),bin(-.528,d-.191,b),ink,c)
          strip(.072,.688,105,0x2a4046)
          strip(.752,.907,105,0x262b29)
          m.pipe(bin(-.519,d,.508),bin(-.508,d,.508),.038,0xd3d0c1,6,true)
        }
        m.beam(bin(-.758,-.116,.984),bin(-.758,.879,.984),.483,.086,0xb1afa6)
      }
    }
    if(!m)continue
    const white=0xe0e1dc
    m.pipe(p(0,0,-.06),p(0,0,top),east?.063:.076,white,8,true)
    m.pipe(p(0,0,.012),p(0,0,.142),.119,white,8,true)
    m.pipe(p(0,0,3.788),p(0,arm,3.788),east?.033:.048,0xbec2bc,8,true)
    for(const y of east?[1.342,1.458,3.735,3.853]:[.926,1.18,3.732,3.934])
      m.pipe(p(0,0,y),p(0,0,y+.037),.084,0x8d9a96,8)
    if(east){
      m.pipe(p(0,0,0),p(0,0,.029),.155,white,8,true)
      for(const u of [-1,1])for(const v of [-1,1])
        m.tri(p(u*.043,v*.043,.031),p(u*.109,v*.109,.031),p(u*.043,v*.043,.197),white)
      m.beam(p(0,-.269,2.844),p(0,-.044,2.844),.259,.389,0x979d99)
      m.beam(p(0,-.307,3.049),p(0,-.031,3.049),.306,.028,0xc4c1b5)
      m.pipe(p(.043,-.218,2.517),p(.043,-.218,2.657),.016,metal,5)
    }else{
      m.beam(p(.02,-.246,2.353),p(.02,-.043,2.353),.352,.582,0xaaaead)
      m.beam(p(.02,-.278,2.659),p(.02,-.034,2.659),.391,.036,white)
    }
    for(let j=0;j<3;j++){
      const d=east?.238+.259*j:.39+.451*j,dx=(1-j)*side*.122,dz=.116*Math.abs(1-j)-.064
      const unit=(f:number)=>p(dx*f,d+dz*f,4.011-.078*f)
      m.pipe(p(0,d,3.781),p(0,d,3.962),.028,0x7b8583,5)
      m.beam(unit(-.815),unit(.646),.128,.108,white)
      m.pipe(unit(.639),unit(.772),.042,0x2a302e,7,true)
    }
  }
}

// The remaining bridges end at the first tread. Seven's second entry
// is reached from the west return, not across the lower stair flight.
const doors=[
  [111.41,-1255.70,-237.77,-1253.17,-239.15,2.16],
  [139.99,-1228.02,-249.77,-1225.24,-250.63,2.16],
  [191.97,-1176.88,-264.42,-1174.10,-264.86,2.27],
  [207.60,-1159.96,-265.46,-1156.92,-265.28,2.27],
  [251.03,-1116.16,-259.35,-1113.37,-259.00,2.16]
]
function bridges(s:SurfaceData,m:Lot|undefined,deck:number[],walls:number[],start:number,end:number){
  for(const [t,x,z,X,Z,toe] of doors){
    if(t<start||t>=end)continue
    const outer=(f:number)=>{
      const u=t+1.343*f
      return point(u,shoulder(u),walkY(s,u)+.006-backDrop(u))
    }
    const endPoint=(f:number)=>between([x,toe-.008,z],[X,toe-.008,Z],.5+f*.463)
    const bridge=[outer(-1),outer(1),endPoint(1),endPoint(-1)]
    strip(bridge[0],bridge[1],bridge[2],bridge[3],deck)
    if(m)m.solid(bridge.map(a=>up(a,-.238)),.238,0xcfc9b9)
    // Raised white-tile edging leaves the path and both door leaves free.
    for(const side of [-1,1]){
      const a=between(outer(side),endPoint(side),.056),b=between(outer(side),endPoint(side),.912)
      barrier(a,b,.582,walls)
      if(!m)continue
      m.beam(up(a,.161),up(b,.161),.234,.763,0xb3c0ba)
      m.beam(up(a,.544),up(b,.544),.247,.045,enamel)
      const n=Math.max(2,Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/.58))
      for(let j=0;j<n;j++)m.plant(up(between(a,b,(j+.5)/n),.556),.241+.109*m.rand(),j===1?2:3)
    }
  }
}

// Short side entrance on the return run (F1168). Keep the surveyed
// footway 693296582.0 centred between two stub flights. The slope
// and the four risers finish on a single pavement beside building 35-1.
// F1029–33. The short wall facing the steps is the service side of
// the red-tiled wing. Its raised vents, drains and air conditioners
// run past the old corner, returning above the whitewashed grove.
function eastWing(s:SurfaceData,m:Lot|undefined,walls:number[]){
  const {p,length}=frame([-1056.1,-215.3],[-1029.6,-219.3])
  const l=-2.64,r=length+.48,front=-.49,back=6.875,top=9.778
  const q:Plane=(u,d,y)=>p(u,front-d,y)
  const lamp:P=[-1063.48,s.height(-1063.48,-232.37),-232.37]
  if(!m){
    for(const [x,z,radius] of [...eastSaplings,[lamp[0],lamp[2],1.83]]){
      const y=s.height(x,z),a=radius*.045
      barrier([x-a,y,z],[x+a,y,z],4.65,walls)
      barrier([x,y,z-a],[x,y,z+a],4.65,walls)
    }
    for(const u of [l,r])barrier(p(u,front,-.55),p(u,back,-.55),top+.55,walls)
    barrier(p(l,front,-.55),p(r,front,-.55),top+.55,walls)
    barrier(p(l,back,-.55),p(.14,back,-.55),top+.55,walls)
    barrier(p(length-.14,back,-.55),p(r,back,-.55),top+.55,walls)
    return
  }
  const post=up(lamp,5.19),arm:P=[post[0]+.17,post[1]+.034,post[2]-1.17]
  m.pipe(up(lamp,-.123),up(lamp,.884),.081,0xe5e3d8)
  m.pipe(up(lamp,.873),up(post,.118),.054,0xf0eee4)
  m.pipe(post,arm,.034,0xeae9df)
  m.box(arm,.152,.075,.434,0xc5c5bb)
  m.box(up(arm,-.046),.135,.026,.391,0xf7f5eb)
  const red=0xa6685a
  for(const u of [l,r]){
    m.quad(p(u,front,-.55),p(u,back,-.55),p(u,back,top),p(u,front,top),0x935b50,106)
    m.beam(p(u,front,top),p(u,back,top),.176,.142,0xa28d81)
  }
  m.quad(q(l,0,-.55),q(r,0,-.55),q(r,0,top),q(l,0,top),red,106)
  // Retain the original windows on the far side. Return the cheek
  // walls into the masonry and close the gap beneath the raised cap.
  for(const [a,b,u] of [[l,.14,.14],[length-.14,r,length-.14]]){
    m.quad(p(a,back,-.55),p(b,back,-.55),p(b,back,top),p(a,back,top),red,106)
    m.quad(p(u,back,-.55),p(u,6.21,-.55),p(u,6.21,top),p(u,back,top),red,106)
  }
  m.quad(p(.14,6.21,7.64),p(length-.14,6.21,7.64),p(length-.14,6.21,top),p(.14,6.21,top),red,106)
  m.quad(p(l,front,top),p(r,front,top),p(r,back,top),p(l,back,top),0x8c8178,104)
  m.beam(q(l,0,top),q(r,0,top),.169,.141,0xb4a397)
  const panel=(u:number,h:number,w:number,v:number,d:number,c:number)=>
    m.quad(q(u-w,d,h-v),q(u+w,d,h-v),q(u+w,d,h+v),q(u-w,d,h+v),c,105)
  for(const u of [-2.32,10.04,17.47,25.03]){
    m.pipe(q(u,.094,-.18),q(u,.094,top),.057,0xdcd6c5)
    for(const h of [3.59,6.52,9.33])m.pipe(q(u,.094,h),q(u,.094,h+.069),.068,0x706d63)
  }
  for(let j=0;j<7;j++){
    const u=.27+4.034*j
    for(const h of [4.22,7.62]){
      const v=h>6?.718:.232
      panel(u,h,.505,v+.054,.019,0x60483e)
      panel(u,h,.456,v,.038,h>6?0x586566:0x505e5b)
      m.beam(q(u-.492,.079,h-v),q(u+.492,.079,h-v),.147,.056,0xb3aaa0)
      for(let k=-3;k<=3;k++)panel(u+.123*k,h,.011,v,.059,0x99988b)
      panel(u,h+v-.043,.47,.044,.071,0x3f4541)
    }
    panel(u-1.77,4.23,.125,.166,.024,0x442e29)
    m.beam(q(u-2.01,.107,5.57),q(u-1.29,.107,5.57),.171,.067,0x754638)
  }
  for(const u of [2.08,9.17]){
    condenser(m,q,u,3.34,0,true)
    m.pipe(q(u+.283,.093,3.56),q(u+.283,.093,5.58),.023,0xb6aa99,5)
  }
}

function eastWalk(s:SurfaceData,m:Lot|undefined,deck:number[],walls:number[]){
  const origin=(d:number)=>{
    const t=301.57+d
    return point(t,-3.79,walkY(s,t,-1)+.006)
  }
  const rise=.604,base=origin(0)[1],top=base+rise
  const p=(d:number,f:number,h:number):P=>{
    const a=origin(d)
    return [mix(a[0],-1068.416+d,f),h,mix(a[2],-230.51,f)]
  }
  // F1027–1031: successive grass-side nosings are .71, .68 and .72 m
  // apart. The return shows a level apron beyond the fourth tread.
  // Measure each run from the angled toe, not the upper landing line.
  const step=(d:number,i:number,h:number):P=>{
    const a=origin(d),b=p(d,1,top)
    return p(d,.70*i/Math.hypot(b[0]-a[0],b[2]-a[2]),h)
  }
  const head=(d:number)=>step(d,4,top)
  const left=origin(-.97),right=origin(.97)
  strip(left,right,head(.97),head(-.97),deck)
  m?.quad(left,right,head(.97),head(-.97),0xd1cfc3,80)
  for(const [a,b] of [[-1.981,-.97],[-.97,.97],[.97,1.981]]){
    const u=head(a),v=head(b),w=p(b,1,top),q=p(a,1,top)
    strip(u,v,w,q,deck)
    m?.quad(u,v,w,q,0xd5d1c8,80)
  }
  for(const side of [-1,1]){
    const a=side*.97,b=side*1.981
    for(let i=0;i<4;i++){
      const h=base+i*rise/4,k=h+rise/4
      const lo=i?step(a,i,h):origin(a),hi=i?step(b,i,h):origin(b)
      const u=step(a,i,k),v=step(b,i,k),w=step(b,i+1,k),q=step(a,i+1,k)
      strip(lo,hi,w,q,deck)
      if(!m)continue
      m.quad(lo,hi,v,u,0xb8b6ad,104)
      m.quad(u,v,w,q,0xd5d1c8,80)
      m.quad(u,v,up(between(v,w,.07),.003),up(between(u,q,.07),.003),0xeeeae0)
      for(const d of [a,b])m.quad(step(d,i,k),step(d,i+1,k),step(d,i+1,base-.31),step(d,i,base-.31),0xaba9a1)
    }
    m?.quad(head(b),p(b,1,top),p(b,1,base-.31),step(b,4,base-.31),0xaba9a1)
    const a0=p(1.776*side,1,top),a1=up(a0,.342)
    barrier(p(1.523*side,1,top),p(1.926*side,1,top),.369,walls)
    if(m){
      m.pipe(a0,a1,.104,0x888883,8,true)
      const a=p(1.94*side,1,top),b=p(2.167*side,1.38,top)
      m.beam(up(a,.169),up(b,.169),.267,.302,0xb3353e)
      m.beam(up(a,.171),up(b,.171),.274,.11,0xe8e5d6)
    }
  }
  const landing=[p(-2.14,1,top),p(2.14,1,top),p(2.14,1.71,top),p(-2.14,1.71,top)]
  strip(landing[0],landing[1],landing[2],landing[3],deck)
  const drive=(side:number,z:number):P=>{
    const x=-1069.03+(z+238.27)*.083+side*1.034
    return [x,s.height(x,z),z]
  }
  // F1027–31 and F1168–70 show the level top of the four steps.
  // Blend from this apron to both existing ground heights on the
  // same footway. Far grades beyond the visible apron are interpolated.
  const from=[p(-1.026,1.71,top),p(1.026,1.71,top)]
  const to=[drive(-1,-209.6),drive(1,-209.6)]
  let prev=from
  for(let i=1;i<=32;i++){
    const t=i/32
    const row=from.map((a,k)=>{
      const q=between(a,to[k],t)
      // Follow the residual crossfall over the last two metres and
      // feather the concrete down to zero reveal at the ground joint.
      q[1]=Math.max(mix(top,to[k][1],fade(t)),terrain(s,q)+.012*fade((1-t)/.04))
      return q
    })
    strip(prev[0],prev[1],row[1],row[0],deck)
    if(m){
      m.quad(prev[0],prev[1],row[1],row[0],0x928e85,80)
      for(const k of [0,1])m.quad(prev[k],row[k],up(row[k],-.38),up(prev[k],-.38),0x8a867f)
    }
    prev=row
  }
  if(!m)return
  m.solid(landing.map(a=>up(a,-.897)),.897,0xa49e92)
  const {p:q,length}=frame([-1099.42,-223.924],[-1072.653,-223.121])
  const h=terrain(s,q(length,0,0))
  m.solid([q(0,-.024,h-.625),q(length,-.024,h-.625),q(length,.175,h-.625),q(0,.175,h-.625)],4.243,0xd1ccba)
  m.beam(q(0,.192,h+3.607),q(length,.192,h+3.607),.337,.156,0x88877e)
  for(let j=0;j<9;j++){
    const x=length*(j+.531)/9,y=h+2.092
    // The approach sees the negative face of this wall (F1168–69).
    m.quad(q(x-.432,-.035,y),q(x+.432,-.035,y),q(x+.432,-.035,y+.953),q(x-.432,-.035,y+.953),0x3c403c)
    m.beam(q(x-.49,-.06,y),q(x+.49,-.06,y),.162,.072,0x89887d)
    for(let k=0;k<7;k++)m.box(q(x-.421+.139*k,-.055,y+.474),.029,.97,.021,0x67665f)
    for(let k=0;k<5;k++){
      const u=x+(m.rand()-.5)*2.3,b=h-.341,l=.38+1.38*m.rand()
      m.tri(q(u-.235,-.029,b),q(u+.228,-.029,b),q(u+.024,-.029,b+l),k%3===0?0xa9a597:0xb5ad9c)
    }
  }
  for(let k=0;k<3;k++){
    const z=-224.644+k*.98,h=terrain(s,[-1072,0,z])
    m.box([-1072.287,h+.671,z],.643,1.322,.96,0x8d9287)
    m.box([-1071.954,h+.706,z],.047,1.217,.896,0xa9ada1)
    m.box([-1071.924,h+.683,z+.336],.046,.237,.049,0x555c56)
  }
}

// Close the cuts visible below the lower rails and continue the
// sheltered strip to the tiled piers without crossing the door bridges.
function plantedEdges(s:SurfaceData,m:Lot|undefined,deck:number[],start:number,end:number){
  const bays=start<7?[[31.77,51.57],[57.08,68.97],guardRuns[0]]:guardRuns
  for(const [l,r] of bays){
    if(l<start||l>=end)continue
    const n=Math.ceil((r-l)/.689)
    const cross=(t:number)=>{
      const four=l<68.97
      const d=shoulder(t),y=walkY(s,t)+.006
      // At the landing the guard sits on a narrow retaining curb.
      // A full-depth planting bed here would bury the bins and string.
      const w=four?1.364:t<136?2.66:t<155?1.317:t<225?2.431:2.027-1.718*ramp(t,266.8,279.58,2.1)
      const section=(u:number)=>{
        const p=point(t,d+w*u,0),h=terrain(s,p)+.098
        p[1]=four?Math.max(h,y+.092-.169*u):Math.max(h,y-.932*u-.137)
        return p
      }
      // The first bay beside Five's middle bridge drops away from the
      // pavement on a shorter radius than the other planted cuttings.
      return [point(t,d-.009,y),section(0),section(l===113.28?.32:.5),section(1)]
    }
    let a=cross(l)
    for(let i=1;i<=n;i++){
      const t=mix(l,r,i/n),b=cross(t)
      for(const j of [1,2])strip(a[j],b[j],b[j+1],a[j+1],deck)
      if(m){
        if(l<68.97)m.beam(up(a[1],-.052),up(b[1],-.052),.143,.171,0xb6b2a5)
        for(let j=1;j<3;j++)m.quad(a[j],b[j],b[j+1],a[j+1],l<68.97?0x76944b:0x666a50,4)
        m.quad(a[3],b[3],up(b[3],-.717),up(a[3],-.717),0x655f54,104)
        m.quad(a[0],b[0],up(b[1],-.544),up(a[1],-.544),0x918d81,104)
        if(i===1||i===n){
          const q=i===1?a:b
          m.quad(q[1],q[3],up(q[3],-.667),up(q[1],-.667),0x6e695c)
        }
        if(i%3===0&&t>=73)m.plant(up(b[2],-.026),.198+.209*m.rand(),3)
      }
      a=b
    }
  }
}

const palms=[
  [19.6,5.97,5.3],[22.39,5.97,4.9],[59.28,5.67,5.4],[61.28,6.67,5.7],
  [98.61,6.83,5.78],[102.22,6.93,6.4],[107.32,6.76,6.05],[116.9,6.58,5.46],
  [128.26,6.16,5.32],[136.23,6.21,6.07],[147.22,5.81,4.67],
  [173.61,5.73,5.21],[181.42,6.16,5.25],[186.02,6.29,5.97],[197.77,6.56,5.86],
  [213.54,6.39,6.12],[223.39,6.36,6.31],[244.61,5.64,5.97],[254.3,5.89,6.06],
  [261.62,6.42,5.74],[266.38,6.53,6.46]
]
// f0986–94 and the reverse view separate the younger, leaning shoots
// from the registered mature trees. The groups share their high canopy.
function bankGrove(s:SurfaceData,m:Lot|undefined,walls:number[],start:number,end:number){
  if(end<115||start>250)return
  for(const [t,d,r,lean] of [
    [126.57,5.26,.082,-.64],[137.48,5.84,.103,.82],
    [152.97,6.62,.109,.427],[159.47,5.77,.172,-.77],
    [163.79,6.149,.069,.852],[164.59,6.44,.086,-.54],[165.38,6.73,.054,.17],
    [166.11,6.32,.064,.936],[170.49,5.616,.068,-.534],[172.73,6.62,.111,.518],
    [178.27,5.74,.063,-.27],[194.73,5.63,.087,-.443],[196.22,5.53,.109,.65],
    [198.43,6.34,.071,.864],[208.22,6.57,.078,-.85],[214.17,5.58,.07,.283],
    [221.73,5.96,.085,-.727],[236.65,5.79,.094,.274],[243.81,6.32,.058,-.8]
  ]){
    if(t<start||t>=end)continue
    const root=point(t,-d,0),floor=terrain(s,root),h=5.62+.91*Math.cos(t)
    const stem=(k:number)=>point(t+lean*k,-d+(t===159.47?1.06:.393)*k,floor+h*k)
    const a=stem(-.044),b=stem(.224),c=stem(1)
    if(!m){
      const p=(q:P,u:number,v:number):P=>[q[0]+u,q[1],q[2]+v]
      strip(p(a,-r,0),p(a,r,0),p(c,r,0),p(c,-r,0),walls)
      strip(p(a,0,-r),p(a,0,r),p(c,0,r),p(c,0,-r),walls)
      continue
    }
    const bark=r<.083?0x796d5a:0x685645
    m.pipe(a,b,r,t===159.47?0x766351:0xd5d3c5,7)
    if(t===159.47){
      // The near fork in f0988–989 is exposed bark right down to the
      // roots, ahead of the smaller whitewashed clump on the return.
      m.pipe(stem(.373),point(t+.47,-d+1.17,floor+4.1),.108,0x6d5948,8)
      m.pipe(point(t+.47,-d+1.17,floor+4.1),point(t+1.567,-d+1.652,floor+6.8),.081,0x645344,7)
    }
    m.pipe(b,c,r*.93,bark,7)
    for(const side of [-1,1]){
      const p=point(t+lean+side*1.185,-d+.647*side,floor+h+1.74)
      m.pipe(stem(side>0?.751:.936),p,r*.573,bark,5)
      m.pipe(p,point(t+lean+side*2.087,-d+side,floor+h+2.33),r*.315,bark,5)
    }
  }
  if(!m)return
  for(const [,,,t] of sixLights){
    if(t<start||t>=end)continue
    const p=socket(t),h=terrain(s,p)+(t===193.4?6.82:5.785)
    const loop=(a:number):P=>[p[0]+.036*Math.sin(a),h-.287*(1-Math.cos(a)),p[2]+.286*Math.sin(a)]
    for(let j=0;j<8;j++)m.pipe(loop(j*Math.PI/8),loop((j+1)*Math.PI/8),.021,0xe7e6dc,5)
  }
  for(let t=Math.max(start,115);t<Math.min(end,250);t+=.45){
    const gap=.277+1.415*m.rand(),p=point(t,-pathEnd(t,-1)-gap,0)
    p[1]=terrain(s,p)-.021
    m.plant(p,.121+.159*m.rand(),3)
  }
}
function planting(s:SurfaceData,m:Lot|undefined,start:number,end:number){
  if(!m)return
  for(const [t,d,h] of palms){
    if(t<start||t>=end)continue
    const base=point(t,d,0)
    base[1]=terrain(s,base)
    palmClump(m,base,h,t<66||t>270?3:2)
  }
  // The corner planter beside the track is above the pavement, on the
  // short round wall. The fronds fall across the white gallery in F0918.
  if(start<7){
    palmClump(m,[-1337.865,-.29,-219.83],2.38,3)
    palmClump(m,[-1338.74,-.44,-218.75],2.12,2)
  }
}
function palmClump(m:Lot,base:P,h:number,stems:number){
  for(let stem=0;stem<stems;stem++){
    const dx=(stem-(stems-1)*.5)*1.24+(m.rand()-.5)*.94,dz=(m.rand()-.5)*1.794
    const H=h*(.792+.368*m.rand())
    const p=(f:number):P=>[base[0]+dx*(.082+f+.082*Math.sin(f*Math.PI)),base[1]+H*f,base[2]+dz*(.082+f)]
    m.pipe(p(-.053),p(.54),.059,0x82765f,5)
    m.pipe(p(.54),p(.857),.051,0x918571,5)
    m.pipe(p(.857),p(1),.052,0x7f874e,5)
    const [x,y,z]=p(1)
    for(let j=0;j<8;j++){
      const phi=2.399*j+stem*.71,v=Math.cos(phi),u=Math.sin(phi),D=1.145+.873*m.rand()
      const leaf=(l:number,w=0):P=>[x+D*v*l-u*w,
        y+(1.04+j*.166)*l*(1.69-l)-1.48*l*l*l-Math.abs(w)*.78,z+D*u*l+v*w]
      // The lower pinnae droop while the centre of the frond rises.
      // A narrow rachis joins the individual leaflets at all distances.
      for(let k=0;k<4;k++){
        const a=k/4,b=a+.25
        m.quad(leaf(a,-.036),leaf(a,.036),leaf(b,.021),leaf(b,-.021),0x60703e)
        for(const side of [-1,1])for(let i=0;i<2;i++){
          const t=a+.125*i,w=.34*Math.sin((t+.023)*Math.PI)
          const ink=[0x536637,0x6b7f42,0x445d35,0x8a7d44,0x586f3e][(j+stem+side+1+i)%5]
          m.tri(leaf(t),leaf(t+.152),leaf(t+.189,(w+.038)*side),ink)
        }
      }
    }
  }
}

// F1212–20. The low palms are in the cuts behind Five's rail, in
// front of the columns. Leave the two white bridge returns exposed.
function fiveGarden(s:SurfaceData,m:Lot,j:number){
  if(j===3){
    for(const [t,d,h,n] of [
      [120.3,6.58,4.81,2],[124.29,6.43,4.57,2],[131.28,6.14,4.8,2],
      [133.89,6.28,4.42,2],[144.87,5.72,4.58,2],[150.83,5.69,3.78,2],[153.92,5.75,4.06,1]
    ]){
      const base=point(t,d,0)
      base[1]=terrain(s,base)
      palmClump(m,base,h,n)
    }
    for(const [a,b] of [[133.16,137.53],[142.46,145.37]]){
      for(let t=a;t<b;t+=.259){
        const d=shoulder(t)+.498,p=point(t,d,0)
        const y=Math.max(terrain(s,p)+.08,walkY(s,t)-.462)
        m.plant(point(t,d,y),.478+.201*m.rand(),2)
      }
    }
  }else if(j===4){
    // The clipped shrub below the 5 disc is distinct from the palms.
    const x=-1208.577,z=-260.035,h=s.height(x,z)
    m.pipe([x,h-.045,z],[x,h+.958,z],.041,0x756453,6)
    for(let i=0;i<13;i++){
      const a=i*2.399,r=i===12?0:i<7?.409:.306
      m.plant([x+r*Math.cos(a),h+.663+.038*i,z+r*Math.sin(a)],.571+.162*m.rand(),3)
    }
  }
}

export function build(s:SurfaceData,lot:LotAt,place?:Place){
  for(const d of dorms){
    const f=d.parts[0],g=d.parts[d.parts.length-1]
    const m=lot([(f.a[0]+g.b[0])/2,9,(f.a[1]+g.b[1])/2],'华山 '+d.n+' 栋 · 街侧弧廊')
    if(m){m.finishKind=105;frontage(m,d);sides(m,d)}
    if(d.n===7){
      const terrace:number[]=[],edge:number[]=[]
      sevenTerrace(m,terrace,edge)
      place?.('hs2-outer-seven-roof',terrace,true)
      place?.('hs2-outer-seven-rim',edge)
    }
  }
  for(let j=1;j<ends.length;j++){
    const a=ends[j-1],b=ends[j]
    const m=lot(point((a+b)/2,2,2),'华山 · 外路与路边停车带 '+j)
    if(m)m.finishKind=105
    const deck:number[]=[],walls:number[]=[]
    if(place)bed(s,a,b,deck)
    if(m)drains(s,m,a,b)
    walkway(s,m,j===1?trackJoin:a,b,1,deck)
    // The crossing at 74.6–85.7 m uses the lowered section of walkY.
    walkway(s,m,j===1?0:a,b,-1,deck)
    for(const [u,v] of guardRuns)if(u>=a&&u<b)rail(s,m,u,v,walls)
    if(j===1)embankment(s,m,walls,deck)
    if(place)for(const [t,gap] of bankTrees)if(t>=a&&t<b){
      const [x,y,z]=bankRoot(s,t,gap)
      const r=.045*bankRadius(t)
      barrier([x-r,y,z],[x+r,y,z],4.65,walls)
      barrier([x,y,z-r],[x,y,z+r],4.65,walls)
    }
    access(s,m,deck,walls,j)
    fiveBankLamp(s,m,walls,a,b)
    if(j===1||j===3||j===4)equipment(s,m,walls,j)
    if(j===6){
      eastWalk(s,m,deck,walls)
      eastWing(s,m,walls)
      sevenWalk(s,m,deck,walls)
    }
    if(j>=3&&j<=5)bridges(s,m,deck,walls,a,b)
    plantedEdges(s,m,deck,a,b)
    twoWheelers(s,m,walls,a,b)
    planting(s,m,a,b)
    bankGrove(s,m,walls,a,b)
    if(m&&(j===3||j===4))fiveGarden(s,m,j)
    if(place&&deck.length){
      for(let i=0;i<deck.length;i+=9){
        if((deck[i+3]-deck[i])*(deck[i+8]-deck[i+2])>(deck[i+5]-deck[i+2])*(deck[i+6]-deck[i])){
          for(let t=i+3;t<i+6;t++)[deck[t],deck[t+3]]=[deck[t+3],deck[t]]
        }
      }
      place('hs2-outer-'+j+'-deck',deck,true)
    }
    if(walls.length)place?.('hs2-outer-'+j+'-wall',walls)
  }
}
