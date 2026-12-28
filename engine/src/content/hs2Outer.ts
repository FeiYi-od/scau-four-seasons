// SPDX-License-Identifier: MIT
// Huashan dorms 4–7. Outbound 07:47–08:37, opposite view 09:41–10:30.
// Metres along 613986271.0 and 852603770.0, positive offset on the
// dormitory side. The two service streets keep their native running beds.
import type {Group,Mesh,BufferGeometry} from 'three'
import type {SurfaceData,ContactPage} from './surface'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'
import type {Place} from './huashanGate'
import {endSeven} from './huashanEastSetback'
import {roadFillets} from './hs2Pool'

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
const fillet=roadFillets(line,[4.52,3.62,3.18,2.41,4.18,3.16,5.18,3.57,4.8,3.32,2.66])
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
const point:Plane=(t,d,y)=>{
  let i=0
  while(i<seg.length-1&&t>seg[i+1].t)i++
  const a=seg[i],l=t-a.t,u=normals[i],v=normals[i+1]
  const [x,z]=fillet(a.x+l*a.dx+d*mix(u[0],v[0],l/a.l),a.z+l*a.dz+d*mix(u[1],v[1],l/a.l))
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
const terrain=(s:SurfaceData,[x,,z]:P)=>s.height(x,z)
const street=(s:SurfaceData,t:number,sign=1)=>terrain(s,point(t,sign*1.91,0))
const guardRuns=[
  [68.97,82.17],
  [94,109.54],[113.28,138.1],[141.88,155.3],
  [169.25,190.1],[193.84,205.62],[209.58,230.04],
  [240.92,249.05],[253.02,270.73],[274.86,283.77]
]
const wells=(t:number)=>{
  let f=0
  for(const [a,b] of guardRuns)if(t>a&&t<b)f=ramp(t,a,b,2.37)
  return f
}
const shoulder=(t:number)=>4.16+.43*ramp(t,61,282,10)-.39*ramp(t,34,55,4)
const stoneTop=(t:number)=>2.22-1.64*fade((t-15)/18)-.58*fade((t-58)/14)
const bendWall=(t:number)=>mix(.485+.067*t,stoneTop(t),fade((t-10.4)/7.4))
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
  if(x> -1092&&x< -1068.8&&z> -261.4&&z< -247.37){
    // Cut the grass below Seven's white flight, down to the sheltered
    // court. Keep the existing wall and door landing at their own levels.
    const [station,d]=project(x,z)
    const run=ramp(x,-1092,-1070,2)*ramp(z,-261.4,-250.65,1.63)*fade((d-4.11)/1.19)
    const corridor=ramp(station,282.4,291.18,2.15)*ramp(z,-259,-247.37,1.45)
    const y=.396+.624*sat((z+255.7)/7)
    // Carry the cut under the last pier. The original door and the
    // stair head at Z=-260 keep their surveyed levels.
    const pier=ramp(x,-1073.5,-1068.8,1.16)*ramp(z,-261.23,-253,1.15)
    // Leave clearance at the low corner of the ramp footing where the
    // coarse terrain triangle also spans the much higher east approach.
    const footing=.086*pier*ramp(z,-257.5,-253.6,1.14)
    return mix(old,Math.min(y-footing,old),Math.max(run,corridor,pier))
  }

  const [t,d]=project(x,z)
  if(outerArea(x,z)){
    const h=-2.025+.068*(x+1336)+.012*(z+204)
    old=mix(old,h,ramp(x,-1338,-1329,1.5)*ramp(z,-206,-201,1))
  }
  if(d< -4.45&&d> -16){
    const wall=stoneTop(t)*ramp(t,6,72,5)
    const bank=1.13*ramp(t,89,297,19)+1.29*ramp(t,123,297,26)
    return old+Math.max(wall*ramp(-d,4.45,15,2.6)*sat((15+d)/7),bank*ramp(-d,4.45,16,5.4))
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
  [-1329.07,-203.67,28.1,-5.72,5.84,13.05,1],[-1280,-217.7,67.2,-6.34,4.86,13.08,0],
  [-1255.7,-233.5,111.14,-5.52,5.08,11.81,2],[-1151.8,-262.1,201.45,-5.66,5.32,12.44,1],
  [-1116.82,-256.77,239.88,-5.46,5.13,12.23,0],[-1098.33,-253.97,260.43,-5.17,5.26,11.82,2]
]
export function tree(x:number,z:number):[number,number,number,number,number]|undefined{
  if(x< -1330||x> -1098||z< -263||z> -203)return
  for(const [a,b,t,d,r,h,kind] of treeRows)if(Math.abs(x-a)<.025&&Math.abs(z-b)<.025){
    const [u,,v]=point(t,d,0)
    return [u,v,r,h,kind]
  }
}
// Whitewash belongs to the existing trunks. Use their final positions
// after the service-road relocation so no extra trunk geometry is needed.
export function crowns(s:SurfaceData,trees:{p:P;radius:number;h:number;code:number;white:number}[]){
  const stems=[
    [-1336.27,-220.77,4.36,10.64,1,1.02],[-1331.87,-221.38,4.65,11.75,0,1.1],
    [-1341.76,-207.66,4.71,10.65,1,.67],[-1346.04,-194.26,6.68,12.6,0,1],
    [-1351.54,-192.63,6.31,13.6,1,.91],[-1356.48,-180.85,5.44,11.2,2,0]
  ]
  for(const [x,z,radius,h,code,white]of stems)
    trees.push({p:[x,s.height(x,z)-.093,z],radius,h,code,white})
}

export function paint(s:SurfaceData,heights:Map<number,number>){
  if(!s.west?.court)return
  const a=s.trees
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
function fourCorner(x:number,z:number):XZ{
  const k=fade((-1328-x)/9)*fade((-211.9-z)/9.8)*fade((z+229)/4.7)
  return [x+2.73*k,z+2.76*k]
}
export function contact(row:ContactPage,p:Float32Array){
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
    if(k==='hslane-693341424-0'){
      trimSeven(g)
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
      if(four){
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
        if(r<160)c.setXYZ(i,.69,.702,.68)
      }else if(Math.abs(d)<2.33){
        // The original lane has repeated zebra fans and white edge
        // paint. Both film directions show plain jointed concrete.
        if(r===172||r===177)hide.add(i)
        if(r===32||r===106&&Math.abs(d)>1.88){
          const f=fade((t-4.23)/5.6)
          // Widen the original concrete in place, including its narrow
          // edge strip. Do not pull the old door spurs out of the wall.
          // The imported grid and the filleted kerb sample a bend at
          // different intervals. Tuck the last 65 mm under the upstand.
          const gain=Math.abs(d)<2.18?extraHalfWidth(t,.065)/2.15:0
          const [cx,,cz]=gain?point(t,0,0):[x,0,z]
          const [u,v]=fillet(x+gain*(x-cx),z+gain*(z-cz))
          c.setXYZ(i,mix(.219,.161,f),mix(.213,.171,f),mix(.202,.186,f))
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
    if(!lamp){p.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere()}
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
const sevenLip=[301.53,301.72,302.35,302.98,303.61,304.24,304.43]
// Use the same corner stations on both sides of the road-to-curb seam.
function sections(start:number,end:number){
  const anchors=[start,...seg.map(q=>q.t),...sevenLip,...ends,end]
    .filter(v=>v>=start&&v<=end).sort((a,b)=>a-b)
  const cuts:number[]=[]
  for(let i=1;i<anchors.length;i++){
    const a=anchors[i-1],b=anchors[i]
    const n=Math.ceil((b-a)/.719)
    for(let k=1;k<=n;k++)cuts.push(mix(a,b,k/n))
  }
  return cuts
}
function bed(s:SurfaceData,start:number,end:number,deck:number[]){
  if(start===ends[0])start=0
  if(end===ends[ends.length-1])end=lastStation
  const fractions=[-1,-.568,0,.568,1]
  const row=(t:number)=>fractions.map(f=>{
    const p=point(t,f*edgeWidth(t),0)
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
// F0991–1018 and F1209–1216. Both kerbs are visible between the
// parked rows. Use the low end of the width inferred from the local
// road plane. Ease back before the eastern stair and western bridge.
// The bank verge moves out with its kerb. The building-side rail,
// bridges and stairheads stay on their existing foundation line.
const extraHalfWidth=(t:number,underlap=0)=>(.575+underlap)*ramp(t,144,281,13)
const edgeWidth=(t:number)=>2.145+.046*fade((80-t)/6)+extraHalfWidth(t)
const pathEnd=(t:number,side:number)=>side>0?shoulder(t):3.79+extraHalfWidth(t)
// Outbound, the continuous flagstones are on the left, inside the
// dormitory rail. Opposite them only the narrow kerb is hard surfaced.
// Leave the track forecourt and the short brick apron at No. 35-1.
const bankVerge=(t:number)=>fade((t-22)/5)*fade((Math.abs(t-301.57)-2.12)/2.26)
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
  if(side<0)back[1]=mix(back[1],terrain(s,back)+.018,bankVerge(t))
  if(side>0)back[1]-=backDrop(t)
  if(side>0&&t>296.3)back[1]=Math.max(back[1],terrain(s,back)+.057)
  return back
}
function walkway(s:SurfaceData,m:Lot|undefined,start:number,end:number,side:number,deck:number[]){
  const cuts=sections(start,end),count=cuts.length
  const row=(t:number)=>{
    const lip=side*edgeWidth(t),d=side*pathEnd(t,side)
    // At Seven's east entrance the side path rises behind the lowered
    // kerb. Let the outer flags follow that rise across their width.
    const y=walkY(s,t,side),back=flags(s,t,side)
    return [point(t,lip,street(s,t,side)-.18),point(t,lip,y-.017),point(t,lip+.017*side,y),
      point(t,lip+.181*side,y),back,point(t,d,Math.min(terrain(s,back),y)-.36)]
  }
  let a=row(start)
  for(let i=1;i<=count;i++){
    const t=cuts[i-1],b=row(t)
    for(const j of [1,2,3])strip(a[j],b[j],b[j+1],a[j+1],deck)
    if(m){
      const curb=i%4===0?0xa4a29b:0xb7b6ad
      m.quad(a[0],b[0],b[1],a[1],0x87857d,104)
      m.quad(a[1],b[1],b[2],a[2],0xdddcd3,105)
      m.quad(a[2],b[2],b[3],a[3],curb,104)
      const verge=side<0&&bankVerge(t)>.5,brick=side<0&&!verge&&t>286.4
      if(verge){
        // Dip into the grass behind the coping, with the same section
        // as the physical surface. The lamp bases remain in the verge.
        m.quad(a[3],b[3],b[4],a[4],0x778450,4)
      }else m.quad(a[3],b[3],b[4],a[4],brick?i%3===0?0xac8373:0xb28b7c:i%5===0?0xa4a196:0xada99e,80)
      if(brick){
        const n=row(t-.013)
        m.quad(up(n[3],.004),up(b[3],.004),up(b[4],.004),up(n[4],.004),0x816f64)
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
  const count=Math.ceil((b-a)/1.46)
  const p=(t:number,h:number)=>railPoint(s,t,h)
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
  const q=(t:number,f:number,r=0)=>point(t,-4.025-.35*f+r,mix(walkY(s,t,-1)-.055,top(t),f))
  // The low retaining wall continues opposite the bend. Its short
  // return finishes behind the lowered kerb at the track entrance.
  const start=point(0,-2.52,walkY(s,0,-1)),corner=q(0,0),cap=q(0,1)
  // F0921–26: the white lamp and the green fingerpost are behind
  // the outside edge, on the far side of the through lane.
  for(const t of [8.09,9.69]){
    const p=point(t,-2.984,walkY(s,t,-1)+.002),lamp=t>9
    const r=lamp?.064:.044,h=lamp?4.71:2.31
    barrier([p[0]-r,p[1],p[2]],[p[0]+r,p[1],p[2]],h,walls)
    if(!m)continue
    m.pipe(up(p,-.083),up(p,h),r,0xd7d5c9,10,true)
    if(lamp){
      const end=point(t+.85,-2.8,p[1]+h+.271)
      m.beam(up(p,h),end,.071,.068,0xc8c9bf)
      m.box(end,.456,.091,.15,0x9c9a94)
    }else for(const dir of [-1,1]){
      const y=p[1]+1.852+dir*.178
      m.beam(point(t-.52,-2.91,y),point(t+.52,-2.91,y),.064,.174,0x226856)
      m.beam(point(t-.29,-2.867,y),point(t+.31,-2.867,y),.012,.024,0xd3dccb)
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
    const back=(t:number)=>point(t,-4.37,top(t))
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
  if(m){
    const stone=(t:number,f:number)=>q(t,f,.018)
    for(const [a,b,r] of [[0,6.8,6],[6.8,21.8,6],[21.8,26.8,4],[26.8,33.8,3],[33.8,60.8,2],[60.8,67.8,1]])rock(m,stone,a,b,r)
    // White mast with a small red hydrant in front, seen from both sides.
    for(const t of [27.7,64.82]){
      const y=walkY(s,t,-1),p=(d:number,h:number)=>point(t,d,y+h)
      m.pipe(p(-3.42,-.24),p(-3.42,5.63),.067,0xe1e0dc,8,true)
      m.pipe(p(-3.42,5.56),p(-2.16,5.88),.044,0xdeddd7,6)
      m.beam(p(-2.2,5.86),p(-1.68,5.85),.246,.092,0xdfded4)
    }
    const p=(h:number,d=-2.55)=>point(26.77,d,walkY(s,26.77,-1)+h)
    m.pipe(p(0),p(.738),.089,0xa22b31,8,true)
    for(const h of [.065,.582,.728])m.pipe(p(h-.025),p(h+.025),.119,0xc3443d,9,true)
    m.pipe(p(.437,-2.72),p(.437,-2.38),.061,0xac3034,8,true)
  }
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
    part(-1320.694,-208.321,-1303.337,-210.204,5),
    part(-1304.30,-213.785,-1292.923,-218.676,3),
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
function condenser(m:Lot,q:Plane,u:number,h:number){
  const p=(x:number,d:number,y:number)=>q(u+x,d,h+y)
  m.beam(p(-.404,1.712,0),p(.404,1.712,0),.382,.576,0xe1e0d8)
  for(const x of [-.292,.292]){
    m.quad(p(x,1.295,-.364),p(x,1.94,-.364),p(x,1.94,-.304),p(x,1.295,-.304),0x767970)
    m.quad(p(x-.019,1.37,-.593),p(x+.019,1.37,-.593),p(x+.019,1.87,-.343),p(x-.019,1.87,-.343),metal)
  }
  const fan=(j:number)=>p(-.059+.227*Math.cos(Math.PI*j/6),1.91,.227*Math.sin(Math.PI*j/6))
  for(let j=0;j<12;j++)m.tri(p(-.059,1.91,0),fan(j),fan(j+1),0x656967)
  for(let j=-3;j<=3;j++){
    const y=.054*j,w=Math.sqrt(.051-y*y)
    m.quad(p(-.059-w,1.915,y),p(-.059+w,1.915,y),p(-.059+w,1.915,y+.011),p(-.059-w,1.915,y+.011),0xc7c8bf)
  }
  m.quad(p(.269,1.914,.11),p(.366,1.914,.11),p(.366,1.914,.19),p(.269,1.914,.19),0x72929a)
}
function drying(m:Lot,q:Plane,u:number,y:number){
  const linen=[0xd6d3c8,0xf3ede3,0x566276,0x43474e,0x3f4843,0x938b85,0xcdc6b8,0x74625f]
  m.quad(q(u-1.36,.86,y+2.378),q(u+1.36,.86,y+2.378),q(u+1.36,.86,y+2.407),q(u-1.36,.86,y+2.407),0xc0c1b9)
  const count=2+Math.floor(m.rand()*4)
  for(let j=0;j<count;j++){
    const a=u-1.228+.39*j+.26*m.rand(),w=.222+.11*m.rand(),h=.566+.517*m.rand(),d=.82+.19*m.rand()
    const c=linen[Math.floor(m.rand()*linen.length)]
    const p=(t:number,f:number)=>q(a+t*w+.072*f,d+f*.095,y+2.352-h*f)
    m.quad(p(.045,0),p(.93,.028),p(1,.947),p(0,1),c)
    m.tri(p(0,1),p(.045,0),q(a-.045,d+.156,y+2.39-h),0x666661)
  }
}

// F0943 shows 4 below the office windows. 5 appears on the east gable
// in F1212. 6 and 7 occupy the opposite, west-facing tile courses.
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
    }
  }
}

function sides(m:Lot,d:Dorm,westFive=false){
  const {n,parts,y}=d
  if(n===4){
    // Thin tiled cap over the open, lower service rooms.
    for(const k of [0,1]){
      const {p,length}=frame(parts[k].a,parts[k].b)
      m.beam(p(.021,.75,y-.237),p(length-.021,.75,y-.237),1.524,.371,0xedece3)
      const wall=(u:number,v:number,d:number,h:number,H:number,ink:number)=>
        m.quad(p(u,d,h),p(v,d,h),p(v,d,H),p(u,d,H),ink,106)
      wall(.024,length-.024,.307,1.886,4.687,0xb7897f)
      for(const u of [.024,length-.024])m.quad(p(u,0,1.886),p(u,.307,1.886),p(u,.307,4.687),p(u,0,4.687),0xb2847a)
      for(let j=0;j<5;j++){
        const u=length*(j+.5)/5
        wall(u-1.104,u+1.104,.322,2.914,4.427,0x4b5151)
        for(const l of [-1.116,-.381,.342,1.078])wall(u+l,u+l+.039,.341,2.896,4.45,0xc9c7be)
        for(const h of [2.892,4.061,4.413])wall(u-1.112,u+1.117,.344,h,h+.041,0xcbc9bc)
      }
      if(k===1)numberPlate(m,p,4,5.762,.355,2.514)
    }
  }
  const gables:XZ[]=[[-1275.58,-241.89],[-1202.45,-273.04],[-1122.87,-275.78]]
  const {p,length}=n===4?frame(parts[3].b,[-1284.403,-234.679]):
    n===5&&!westFive?frame(parts[1].b,[-1215.94,-269.81]):frame(gables[n-5],parts[0].a)
  const panel=(l:number,r:number,b:number,h:number,z:number,ink:number)=>
    m.quad(p(l,z,b),p(r,z,b),p(r,z,h),p(l,z,h),ink,106)
  const courses=n===7?4:d.levels-2
  const height=y+courses*3.15
  m.solid([p(0,.019,y-.84),p(length,.019,y-.84),p(length,.426,y-.84),p(0,.426,y-.84)],height-y+1.277,0xefece3)
  for(let j=0;j<courses;j++){
    const h=y+j*3.15
    panel(.283,length-.318,h+.071,h+2.475,.44,n===5?0xb7867f:0xbb8e86)
    for(let k=1;k<22;k++){
      const h0=h+.07+k*.109
      panel(.283,length-.318,h0,h0+.008,.446,0xa27a72)
    }
    panel(.283,length-.318,h+2.469,h+2.492,.447,0x9e8d84)
  }
  panel(.235,length-.257,height-.027,height+.245,.449,0x899e9c)
  m.beam(p(-.015,.373,height+.421),p(length+.015,.373,height+.421),.258,.241,enamel)
  if(!westFive)roofReturns(m,d)
  // f0975–1007 and f1206–1211. The end-wall numbers are offset
  // toward the street corner. The west end of 5 is a different face.
  const fraction=n===4?.386:n===5?(westFive?.469:.29):n===6?.63:n===7?.74:.51
  numberPlate(m,p,n,length*fraction,.454,y+2.103)
  if(n===5&&!westFive)sides(m,d,true)
  if(n===6){
    const {p,length}=frame(parts[1].a,parts[1].b)
    numberPlate(m,p,6,length*.614,1.562,y+3.072)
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
    const f=parts[k],{p,length}=frame(f.a,f.b,n===7),w=length/f.count
    // Arc depth follows the original extents with an additional tile
    // facing, one drip below the white fascia and a steel handrail.
    const arc=(t:number)=>{
      const i=Math.max(0,Math.min(f.count-1,Math.floor(t/w)))
      const single=i===f.count-1&&i%2===0
      const r=single?(t/w-i):(t/w-2*Math.floor(i/2))/2
      return 1.331+(single?.044:.218)*4*r*(1-r)
    }
    const slab=(u:number,h:number,d=0)=>p(u,arc(u)+d,h)
    for(let level=0;level<levels;level++){
      const h=y+level*3.15
      const roof=roofEnd[n-4][level-levels+2]
      const lowRoof=n===7&&k===0&&level===levels-3?roofEnd[3][0]:roof
      const lo=lowRoof&&k===0?Math.hypot(lowRoof[0]-f.a[0],lowRoof[1]-f.a[1]):0
      const hi=roof&&k===parts.length-1?length-Math.hypot(roof[4]-f.b[0],roof[5]-f.b[1]):length
      const lower=level===0&&(n===4||n===7&&k===2||n!==4&&k===0&&f.count<6)
      for(let i=0;i<f.count;i++){
        const a=Math.max(i*w,lo),b=Math.min((i+1)*w,hi),mid=(a+b)*.5
        if(b-a<.515)continue
        const [x,,z]=p(mid,1.36,h)
        // The office windows occupy this full bay. A continuation of
        // the balcony here would cover the blue number and its sill.
        if(n===7&&level===0&&x> -1089.28&&x< -1072.18)continue
        const [t]=project(x,z)
        const doors=level===0&&[111.34,139.99,191.94,207.6,251.1,272.8].some(a=>Math.abs(a-t)<2.78)
        const porch=doors||lower&&(n===4||n===7&&k===2||i>1)
        const cap=h+(level===levels-1?3.82:3.15)
        const pier=(u:number)=>{
          const foot=porch?Math.min(h-.08,terrain(m.grade.surface,p(u,1.24,h))-.28):h-.066
          const z=arc(u)-.134
          m.beam(p(u-.146,z,(foot+cap)/2),p(u+.146,z,(foot+cap)/2),.342,cap-foot,enamel)
          if(!porch){
            m.quad(p(u,.103,h),p(u,z+.04,h),p(u,z+.04,cap),p(u,.103,cap),0xb68074)
          }else{
            for(const at of [.23,.47,.71,.95]){
              const Y=mix(foot,cap,at)
              m.quad(p(u-.144,z+.176,Y),p(u+.144,z+.176,Y),p(u+.144,z+.176,Y+.013),p(u-.144,z+.176,Y+.013),0xa9a6a0)
            }
          }
        }
        pier(a)
        if(hi-b<.515)pier(b)
        if(porch){
          m.beam(p(a+.08,.81,cap-.364),p(b-.08,.81,cap-.364),1.41,.155,0xe4dfd3)
          continue
        }
        for(let step=0;step<2;step++){
          const x0=mix(a,b,step/2),x1=mix(a,b,(step+1)/2)
          const band=(lo:number,hi:number,dist:number,ink:number)=>
            m.quad(slab(x0,h+lo,dist),slab(x1,h+lo,dist),slab(x1,h+hi,dist),slab(x0,h+hi,dist),ink)
          band(-.411,.339,0,0xf0ece4)
          band(-.178,-.12,.011,0xa3a79d)
          band(.255,.286,.011,0xd0cec6)
          m.quad(slab(x0,h-.41),slab(x1,h-.41),slab(x1,h-.41,-.35),slab(x0,h-.41,-.35),0xccc8bd)
          if(level===0)m.quad(p(x0,.045,h),p(x1,.045,h),slab(x1,h),slab(x0,h),0xb8b3aa)
          const steel=n===7?0x8d9088:0x504741
          band(1.061,1.106,.008,steel)
          band(.885,.913,.008,steel)
          band(.425,.452,.008,steel)
          const brace=(x:number,lo:number,v:number,hi:number)=>
            m.quad(slab(x-.013,h+lo,.012),slab(x+.013,h+lo,.012),slab(v+.013,h+hi,.012),slab(v-.013,h+hi,.012),steel)
          if(n===7)for(const t of [.549,.724])band(t,t+.019,.008,steel)
          for(let j=0;j<2;j++){
            const u=mix(x0,x1,j/2),v=mix(x0,x1,(j+1)/2)
            brace(u,.336,u,1.068)
            if(n!==7){brace(u+.042,.45,v-.042,.89);brace(v-.042,.45,u+.042,.89)}
          }
        }
        if(b-a>2.51&&(level+i+2*k)%5!==1)drying(m,p,mid,h)
        if(i%2===1&&b-a>1.76){
          condenser(m,p,a,h+1.047)
          if((level+i+k)%3!==0)condenser(m,p,a,h+1.81)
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
  const rise=(top-base)/count,first=Math.ceil(count*.5)
  const steel=light?0x898c88:0x554943
  const stair=(lo:number,hi:number,y:number,h:number)=>{
    const a=p(lo,-half,y),b=p(lo,half,y),c=p(hi,half,h),d=p(hi,-half,h)
    strip(a,b,c,d,deck)
    if(!m)return
    if(h>y){
      m.quad(a,b,up(b,h-y),up(a,h-y),0xbab6af,105)
      m.quad(up(a,h-y),up(b,h-y),c,d,0xe0ded3,88)
      m.quad(p(lo+.023,-half,h+.003),p(lo+.023,half,h+.003),p(lo+.043,half,h+.003),p(lo+.043,-half,h+.003),0x89887e)
    }else m.quad(a,b,c,d,0xd4d2c7,88)
    m.quad(up(a,-.182),up(b,-.182),up(c,-.182),up(d,-.182),shadow)
    for(const sign of [-1,1]){
      const x=p(lo,sign*half,y),z=p(hi,sign*half,h)
      m.quad(up(x,-.195),up(z,-.195),up(z,.081),up(x,.081),enamel)
      if(h>y)m.tri(up(x,.079),up(x,h-y),up(z,.079),enamel)
      if(light){
        // F1022–24 and F1178–82: small white tiles wrap both strings
        // and the landing below the stainless rail. Joint pitch estimated.
        const tile=(t:number,f:number)=>p(mix(lo,hi,t),sign*(half+.004),mix(y,h,t)+f)
        const count=Math.ceil((hi-lo)/.098)
        for(let j=0;j<count;j++){
          const a=j/count,b=a+.006/(hi-lo)
          m.quad(tile(a,-.193),tile(b,-.193),tile(b,.078),tile(a,.078),0xa39f96,106)
        }
        for(const f of [-.108,-.016])m.quad(tile(0,f),tile(1,f),tile(1,f+.006),tile(0,f+.006),0xb5b0a7,106)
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
    const d=sign*half
    screen(p(0,d,base),p(landing,d,mid))
    screen(p(landing,d,mid),p(landing+1.04,d,mid))
    screen(p(landing+1.04,d,mid),p(length,d,top))
  }
  const u=p(length,-half*side,top),v=p(length+1.4,-half*side,top)
  const l=p(length+1.4,reach*side,top),r=p(length,reach*side,top)
  strip(u,v,l,r,deck)
  screen(u,v);screen(v,l)
  if(reach>half+.1)screen(p(length,half*side,top),r)
  if(m)m.solid([u,v,l,r].map(a=>up(a,-.196)),.196,0xe4e1d9)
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
  const curb=[
    [-1340.46,-203.44,-1340.34,-205.4],[-1342.57,-203.59,-1341.016,-206.296],
    [-1343.84,-204.02,-1342.436,-207.026],[-1344.74,-204.88,-1343.06,-207.62],
    [-1345.207,-206.12,-1343.557,-208.18],[-1345.238,-207.59,-1343.94,-209.48],
    [-1344.968,-209.08,-1343.73,-210.24],[-1344.624,-210.56,-1343.47,-210.98],
    [-1344.216,-211.97,-1343.02,-212.47],[-1343.682,-213.33,-1342.37,-213.61],
    [-1342.65,-215.04,-1341.44,-215.36],[-1341.21,-217.24,-1340.31,-217.36],
    [-1340.12,-218.87,-1339.46,-218.91],[-1339.14,-220.07,-1338.84,-219.82],
    [-1338.35,-220.83,-1338.5,-220.06],[-1337.55,-221.39,-1337.93,-220.21],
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
      const seam=(p:P,q:P,r:P,t:P)=>m.quad(up(p,.003),up(q,.003),up(between(q,r,.022),.003),up(between(p,t,.022),.003),0x77776d,104)
      seam(a,d,c,b);seam(e,f,c,d)
      for(let k=1;k<4;k++)seam(between(e,d,k/4),between(f,c,k/4),c,d)
    }
  }
  for(const f of [.198,.692]){
    const p=between(knots[4],back[4],f)
    barrier([p[0]-.089,p[1],p[2]],[p[0]+.089,p[1],p[2]],.482,walls)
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

function fourEnd(s:SurfaceData,m:Lot|undefined,deck:number[],walls:number[]){
  trackReturn(s,m,deck,walls)
  fourGarden(s,m,deck)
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
  const piers=[-1088.75,-1085.74,-1082.317,-1078.718,-1075.397,-1072.291]
  const service=(x:number,h:number,d:number):P=>[x,h,-259.643-.028*(x+1077)+d]
  barrier(service(piers[0],.616,.021),service(piers[piers.length-1],.616,.021),2,walls)
  const counter=service(piers[2]+2.583,.635,.932)
  const rim=[[-.678,-.259],[.678,-.259],[.678,.259],[-.678,.259]]
    .map(([x,z]):P=>[counter[0]+x,counter[1],counter[2]+z])
  for(let i=0;i<4;i++)barrier(rim[i],rim[(i+1)%4],.815,walls)
  for(let i=0;i<piers.length;i++){
    const x=piers[i],p=(u:number,h:number):P=>[x+u,h,-258.931-.031*(x+1077)]
    barrier(p(-.185,.534),p(.185,.534),5.249,walls)
    if(!m)continue
    m.box(p(0,3.109),.368,5.194,.451,enamel)
    m.box(p(0,.867),.383,.463,.468,0xc8c8be)
    // F1176–80: square tile courses on the six gallery piers.
    const tile=(u:number,h:number):P=>[x+u,h,p(0,h)[2]+.23]
    for(let j=0;j<34;j++){
      const h=1.112+j*.133
      m.quad(tile(-.184,h),tile(.184,h),tile(.184,h+.006),tile(-.184,h+.006),0xc6c1b6,106)
    }
    for(const u of [-.065,.06])m.quad(tile(u,1.108),tile(u+.005,1.108),tile(u+.005,5.617),tile(u,5.617),0xc6c1b6,106)
    if(i<piers.length-1){
      const length=piers[i+1]-x
      const q=(u:number,h:number,d=.012)=>service(x+u,h,d)
      const panel=(t:number,k:number,y:number,h:number,d:number,ink:number)=>
        m.quad(q(t,y,d),q(k,y,d),q(k,h,d),q(t,h,d),ink)
      panel(.031,length-.031,.596,2.624,.021,i===2?0xefeadd:0xd8d3c8)
      if(i===2){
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
      }else if(i>2){
        panel(.291,length-.312,.792,2.222,.029,0xbdbdb3)
        panel(.335,length-.348,1.283,2.183,.04,0x686962)
        for(const u of [.398,length*.5,length-.491])panel(u,u+.058,1.273,2.207,.051,0xc4c3b8)
      }
      const offset=i>=1?.281:0
      panel(.031,length-.031,2.328,2.682,.042+offset,enamel)
      if(i===0){
        // The west stair faces a short, high opening beside the first
        // full-height office window, clearly exposed in F1180 and F1182.
        panel(.029,length-.019,2.682,5.348,.031,0xbe9185)
        panel(.029,length-.019,5.348,5.628,.039,enamel)
        panel(length-1.076,length-.403,4.424,4.994,.048,0xd4c7b9)
        panel(length-1.026,length-.453,4.467,4.953,.054,0x343438)
        m.beam(q(length-1.094,4.421,.094),q(length-.386,4.421,.094),.128,.046,0xd2c4b9)
      }
      if(i>=1){
        // Project the tiled window wall past the original corner post.
        // The top of the service recess forms its continuous soffit.
        m.quad(q(.03,2.328,.015),q(length-.03,2.328,.015),
          q(length-.03,2.328,.042+offset),q(.03,2.328,.042+offset),0xe0dbd0)
        panel(.029,length-.019,2.682,5.348,.031+offset,0xbe9185)
        panel(.029,length-.019,5.348,5.628,.039+offset,enamel)
        panel(.522,length-.531,3.434,4.99,.054+offset,0x576365)
        for(let k=0;k<4;k++){
          const t=mix(.496,length-.552,k/3)
          panel(t,t+.048,3.412,5.034,.062+offset,0xd7d8ce)
        }
        for(const y of [3.415,4.602,4.992])panel(.492,length-.511,y,y+.043,.063+offset,enamel)
        if(i===2)numberPlate(m,(u,d,h)=>q(u,h,d),7,length*.507,.091+offset,3.056)
      }
      if(i===1){
        panel(.212,.984,.639,2.153,.054,0x982533)
        panel(.291,.913,.853,1.971,.067,0x863637)
        for(const u of [.281,.596,.889])panel(u,u+.037,.65,2.077,.081,0xb0393e)
        for(let j=0;j<21;j++)panel(1.038,length-.147,.713+j*.07,.761+j*.07,.052,0xd3cec2)
      }
    }
  }
  // Plain tiled screen on the west of the access flight, seen edge-on
  // on the outbound run and almost broadside in the return view.
  const {p,length}=frame([-1089.411,-260.45],[-1089.246,-256.464])
  const body=[p(0,-.65,.589),p(length,-.65,.589),p(length,-.043,.589),p(0,-.043,.589)]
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
  const face=frame([-1089.246,-256.464],[-1088.64,-256.489])
  m.quad(face.p(0,.01,.68),face.p(face.length,.01,.68),face.p(face.length,.01,24.36),face.p(0,.01,24.36),0xc79d8e,106)
  const lip=front(-1088.94)
  const h=terrain(s,lip)
  if(h<lip[1]-.17)m.quad(lip,front(left),front(left,h-.161),up(lip,h-lip[1]-.161),0xb8b2a6)
}

function access(s:SurfaceData,m:Lot|undefined,deck:number[],walls:number[],j:number){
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
    approach([-1323.98,-206.993],[-1330.427,-207.34],walkY(s,30.14)+.028,18,1,3.793)
    approach([-1301.64,-210.962],[-1298.31,-212.39],walkY(s,54.38)+.08,8,-1,3.532)
  }
  if(j===5){
    sevenCourt(s,m,deck,walls)
    serviceTrike(m,walls)
    saplings(m,walls)
    // The two opposing white flights flank the same entrance courtyard.
    // Keep both upper landings to the west of hs.walk.d07.3 (road 605).
    flight(s,m,deck,walls,[-1082.08,-256.84],[-1087.116,-256.651],.637,2.67,13,3.694,1,true)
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


// f0948–1021, f1198–1214. The paved walk and rail are behind the
// wheels. Leave the cross streets, access bridges and stairheads open.
// Each group is [station, count, spacing, side]. Positive is hall-side.
const ranks=[
  [16.64,2,1.86,1],[33.45,2,1.82,1],[41.1,5,1.81,1],
  [64.15,4,1.81,1],[76.3,5,1.81,1],
  [95.43,7,1.82,1],[115.35,12,1.8,1],[145.81,5,1.84,1],
  [170.56,9,1.128,1],[182.54,7,1.062,1],[194.99,10,1.014,1],
  [210.13,10,1.052,1],[222.88,5,1.075,1],
  // The short ranks against the planted bank run lengthwise. They
  // disappear before the lamp and the open bend seen at f1011.
  [186.62,5,2.04,-1],[198.33,5,2.18,-1],[211.84,3,2.13,-1],[219.13,2,2.13,-1],
  [259.14,3,1.114,1],[267.53,3,1.15,1],[272.15,1,1.16,-1],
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

function parking(s:SurfaceData,m:Lot|undefined,walls:number[],start:number,end:number){
  for(const [a,count,space,side] of ranks){
    if(a<start||a>=end)continue
    for(let j=0;j<count;j++){
      const t=a+j*space,across=side>0&&t>158&&t<270
      const reverse=(Math.floor(a)+j)%4===0?-1:1
      const skew=Math.sin(.239*t+j*1.15)
      const yaw=across?.33+.146*skew:Math.PI/2-.095-.061*skew
      const sin=Math.sin(yaw)*reverse,cos=Math.cos(yaw)*reverse
      // Both ten-sided tyres have a vertex at their lowest point. Take
      // the two axle contacts from the crowned road, never the walk Y.
      const inset=across?.888:.468
      const xy=(u:number,v:number)=>{
        const l=t+u*cos+v*sin
        return point(l,side*(edgeWidth(l)-inset+v*cos-u*sin),0)
      }
      const axle=(v:number)=>terrain(s,xy(0,v))+bedLift(t+v*sin)
      const front=axle(-.502),back=axle(.502)
      const p=(u:number,v:number,h:number)=>{
        const pos=xy(u,v)
        pos[1]=mix(front,back,(v+.502)/1.004)+h+.003
        return pos
      }
      const c=[p(-.235,-.66,0),p(.235,-.66,0),p(.235,.66,0),p(-.235,.66,0)]
      for(let i=0;i<4;i++)barrier(c[i],c[(i+1)%4],.956,walls)
      if(!m)continue
      const steel=0x353839,tyre=0x252628,hub=0x90918a
      const bike=t>174&&(j+Math.round(a))%3===0
      const hue=t>=77&&t<83?0x408794:t<103&&side===1?0xe2ae32:t<103?0x4c91ad:
        [0x3f494b,0xb1b3ad,0xdcd9ce,0x53575a,0x36393b,0xd1c9b2,0x607783][(j+Math.floor(a))%7]
      const R=bike?.297:.219
      for(const l of [-.502,.502]){
        const tread=(u:number,v:number)=>p(u,l+v,.007)
        m.quad(tread(-.055,-.099),tread(.053,-.099),tread(.073,.073),tread(-.073,.072),0x6f6a64)
        const q=(i:number,r:number,x=0)=>p(x,l+r*Math.sin(i*Math.PI/5),R+r*Math.cos(i*Math.PI/5))
        const rim=bike?.276:.146
        for(let i=0;i<10;i++){
          const x=bike?.022:.055
          m.quad(q(i,R,-x),q(i,R,x),q(i+1,R,x),q(i+1,R,-x),tyre)
          for(const d of [-x,x])m.quad(q(i,R,d),q(i+1,R,d),q(i+1,rim,d),q(i,rim,d),tyre)
          if(!bike)m.tri(q(i,rim),q(i+1,rim),p(0,l,R),i%2?0x676963:hub)
          else if(i%2===0)m.quad(q(i,rim),q(i+.08,rim),q(i+5.08,rim),q(i+5,rim),hub)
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
      }else scooter(m,p,hue,t<104&&j%3!==0,j%4===2&&t>103)
      m.beam(p(-.304,-.311,1),p(.304,-.311,1),.041,.037,tyre)
      if(!bike&&j%3!==0)for(const sign of [-1,1]){
        m.beam(p(.212*sign,-.315,1),p(.307*sign,-.346,1.206),.018,.025,metal)
        m.beam(p(.264*sign,-.351,1.22),p(.366*sign,-.354,1.22),.045,.071,tyre)
      }
    }
  }
}
// The two outer corners of the No. 5 court carry equipment poles.
// On the east approach the return shot also shows a divided refuse bin.
function equipment(s:SurfaceData,m:Lot|undefined,walls:number[],j:number){
  for(const t of j===1?[72.61]:[93.57,156.91]){
    const h=walkY(s,t)+.002,side=t<100?1:-1
    const p=(x:number,d:number,y:number)=>point(t+x,2.518+extraHalfWidth(t)+d,h+y)
    barrier(p(-.116,0,0),p(.116,0,0),4.71,walls)
    barrier(p(0,-.104,0),p(0,.104,0),4.71,walls)
    if(side<0){
      const base=[p(-.997,-.104,0),p(-.538,-.104,0),p(-.538,.859,0),p(-.997,.859,0)]
      for(let k=0;k<4;k++)barrier(base[k],base[(k+1)%4],1.042,walls)
      if(m){
        m.solid(base,.944,0xa4a39b)
        for(const d of [.172,.614]){
          const strip=(a:number,b:number,c:number,ink:number)=>
            m.quad(p(-.528,d-.191,a),p(-.528,d+.191,a),p(-.528,d+.191,b),p(-.528,d-.191,b),ink,c)
          strip(.072,.688,105,0x2a4046)
          strip(.752,.907,105,0x262b29)
          m.pipe(p(-.519,d,.508),p(-.508,d,.508),.038,0xd3d0c1,6,true)
        }
        m.beam(p(-.758,-.116,.984),p(-.758,.879,.984),.483,.086,0xb1afa6)
      }
    }
    if(!m)continue
    const white=0xe0e1dc
    m.pipe(p(0,0,-.06),p(0,0,4.676),.076,white,8,true)
    m.pipe(p(0,0,.012),p(0,0,.142),.119,white,8,true)
    m.pipe(p(0,0,3.788),p(0,1.422,3.788),.048,0xbec2bc,8,true)
    for(const y of [.926,1.18,3.732,3.934])m.pipe(p(0,0,y),p(0,0,y+.037),.084,0x8d9a96,8)
    m.beam(p(.02,-.246,2.353),p(.02,-.043,2.353),.352,.582,0xaaaead)
    m.beam(p(.02,-.278,2.659),p(.02,-.034,2.659),.391,.036,white)
    for(let j=0;j<3;j++){
      const d=.39+.451*j,dx=(1-j)*side*.122,dz=.116*Math.abs(1-j)-.064
      const unit=(f:number)=>p(dx*f,d+dz*f,4.011-.078*f)
      m.pipe(p(0,d,3.781),p(0,d,3.962),.028,0x7b8583,5)
      m.beam(unit(-.815),unit(.646),.128,.108,white)
      m.pipe(unit(.639),unit(.772),.042,0x2a302e,7,true)
    }
  }
}

// Front edges of the six original flights. The bridge ends at the
// first tread. The remaining 17 cm rises and landings are mounted by
// architecture-entry-1/2 for 693341426, 693341425 and 693341424.
const doors=[
  [111.41,-1255.70,-237.77,-1253.17,-239.15,2.16],
  [139.99,-1228.02,-249.77,-1225.24,-250.63,2.16],
  [191.97,-1176.88,-264.42,-1174.10,-264.86,2.27],
  [207.60,-1159.96,-265.46,-1156.92,-265.28,2.27],
  [251.03,-1116.16,-259.35,-1113.37,-259.00,2.16],
  [272.795,-1094.22,-257.94,-1091.82,-257.96,2.02]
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
      const w=four?1.364:t<136?2.66:t<155?1.317:t<225?2.431:2.027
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
  [261.62,6.42,5.74],[266.38,6.53,6.46],[278.52,6.66,6.5]
]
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
    walkway(s,m,j===1?trackJoin:a,b,1,deck)
    if(j!==2)walkway(s,m,j===1?0:a,b,-1,deck)
    for(const [u,v] of guardRuns)if(u>=a&&u<b)rail(s,m,u,v,walls)
    if(j===1)embankment(s,m,walls,deck)
    access(s,m,deck,walls,j)
    if(j===1||j===3)equipment(s,m,walls,j)
    if(j===6){
      eastWalk(s,m,deck,walls)
      sevenWalk(s,m,deck,walls)
    }
    if(j>=3&&j<=5)bridges(s,m,deck,walls,a,b)
    plantedEdges(s,m,deck,a,b)
    parking(s,m,walls,a,b)
    planting(s,m,a,b)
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
