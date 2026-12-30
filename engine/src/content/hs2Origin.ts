// SPDX-License-Identifier: MIT
// Both passes of the Huashan Road / Ziwei West fork. The four stone
// bowls, guard room, avenue and twin steps belong to the first survey.
// The seven boxes across the mouth and the sign belong to the checkpoint.
import {avenueFrame,onRoad,roadPoint} from './huashanAvenue'
import {approach,atEntry,brickCourses,eastBase,entryEdges,entryT,entryY,forestTrees,gateY,
  inApproach,interpolate,local,roadLevel,seatTrees,sheets,streetTrees,turn} from './hs2Survey'
import {scooter} from './hs2Outer'
import {entryLamps} from './huashanBench'
import {apronEdge,apronFoot,apronRise} from './hs2Apron'
import {gateSetback} from './hs2GateDatum'
import type {ContactPage,SurfaceData} from './surface'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {Group,Mesh,BufferGeometry} from 'three'
import type {Place} from './huashanGate'
import type {Lot} from '../view/xiyuanWest'

type Tree={p:P;radius:number;h:number;code:number;white:number}
type Lots=(pivot:P,label:string)=>Lot|undefined
type Label=(m:Lot,text:string,at:(u:number,v:number)=>P,color:number)=>void
type At=(u:number,t:number,h?:number)=>P
const up=([x,y,z]:P,h:number):P=>[x,y+h,z]
const mix=(a:number,b:number,k:number)=>a+(b-a)*k
const between=(a:P,b:P,k:number):P=>[mix(a[0],b[0],k),mix(a[1],b[1],k),mix(a[2],b[2],k)]
const smooth=(k:number)=>k<=0?0:k>=1?1:k*k*(3-2*k)

// The brick walk to halls 17/18 meets the rising Ziwei West carriageway.
// In the original survey its flared foot extends into the wheel track.
// Keep the entrance above the first three metres of the ramp unchanged.
const oldRamp=(x:number,z:number)=>x>=-1155&&x<=-1146&&z>=-562.5&&z<=-555.5
const forkRun=(x:number,z:number)=>17.612+(x+1180.4)*.98382-(z+557.37)*.17915
function subgrade(x:number,z:number){
  if(x> -1271&&x< -1211&&z> -668&&z< -599){
    // Both verges used to retain the old climb. Carry the cut across
    // the last terrain cell below the outer kerb and its tree wells.
    const u=.494598*(x+1258.885)+.869122*(z+664.865)
    const side=-.869122*(x+1258.885)+.494598*(z+664.865)
    if(u>1.79&&u<61&&side>eastBase(u-65.031)-2.04&&side<9.82+gateSetback(u))
      return gateY(u-65.031)-(side< -3.25?.142:.105)
  }
  if(!inApproach(x,z))return
  const [k,t]=approach(x,z)
  // End the lowered roadbed on the existing terrain before a junction.
  if(k< -13.8)return
  const u=.494598*(x+1258.885)+.869122*(z+664.865)
  if(u<20.85){
    // Keep the exterior cross street intact. Beyond the first terrain
    // cell, set the support below the surveyed skin across both lanes.
    if(u>1.8&&Math.abs(-.869122*(x+1258.885)+.494598*(z+664.865))<5.9)
      return gateY(u-65.031)-.105
    return
  }
  const v=forkRun(x,z)
  if(v>25.9&&z< -552)return
  // The service-door walk is 2–3 m east of the new road edge. Its
  // supporting earth must continue beneath the last 2 m terrain cell.
  if(u>=20.85&&u<=72){
    const cross=-.869122*(x+1258.885)+.494598*(z+664.865),s=u-65.031
    if(cross< -.8&&cross>eastBase(s)-2.66)return gateY(s)-.142
  }
  // Continue the buried bed below the parking entrance. The coarse
  // hillside otherwise rises through the dropped walk beside the shop.
  if(k< -1.5&&t>4.7&&t<9.4)return entryY(k)-.135+.155*Math.max(0,t-apronEdge)
  if(k>=-1.5&&k<=75.2&&t> -11.7&&t<13.9&&t<crest(k)+8.77){
    // Extend the sheet beneath both walks and the pair of stair flights,
    // leaving the adjacent residential apron unchanged behind the bank.
    if(t>crest(k)+1.8&&k>=14.4&&k<73.4){
      const depth=Math.max(0,t-crest(k)-1.8)
      return Math.min(turfY(k,depth)-.22,entryY(k)+.24+depth*.25)
    }
    return entryY(k)-.14
  }
  const y=roadLevel(x,z,1.82)
  if(y!==undefined)return y-.133
}
export const originArea=(x:number,z:number)=>oldRamp(x,z)||subgrade(x,z)!==undefined
const ziweiLength=Math.hypot(48.49,8.83)
const lateral=(x:number,z:number)=>((x+1180.4)*8.83+(z+557.37)*48.49)/ziweiLength
const weight=(x:number,t:number)=>smooth((x+1154.5)/1.5)*smooth(-1146-x)*smooth((6.75-t)/1.86)
export function originFine(x:number,z:number,old:number){
  if(!oldRamp(x,z))return 0
  return Math.round(old*(1-weight(x,lateral(x,z))))
}

// Survey stations 12, 16 and 20 are the median datums of the original
// bench. Three 2 m nodes still carry the diagonal brick edge which ran
// through the westbound lane before the double stair was installed.
export function grade(x:number,z:number,old:number){
  // A two-metre terrain cell crosses part of the measured kerb. Give
  // the installed road an independent, continuous bed below the surface.
  const bed=subgrade(x,z)
  if(bed!==undefined)return Math.min(old,bed)
  if(x>=-1174&&x<=-1172&&z>=-524&&z<=-522){
    const [u,t]=avenueFrame(x,z)
    if(t> -2.5){
      const centre=1.263+(u-16)*(u<16?.044:.042)/4
      return Math.min(old,centre-.0055*t)
    }
  }
  // At station 54.79, 1.65 m inside the west kerb, a single high
  // survey corner sits in the lane. Keep the 16 mm crossfall of the
  // preceding section without lowering the planting strip.
  if(x===-1144&&z===-496)return Math.min(old,1.78)
  if(oldRamp(x,z)){
    const t=lateral(x,z)
    if(t>2&&t<6.75){
      // The two intact centreline knots are (-1154,-562) at 4.32 and
      // (-1148,-562) at 4.72. Carry their grade past the buried kerb.
      const run=((x+1154)*48.49-(z+562)*8.83)/ziweiLength
      const y=4.32+run*.0667+.085*Math.max(0,t-3.97)
      return mix(old,Math.min(old,y),weight(x,t))
    }
  }
  return old
}

const ivory=0xe8e5d9,iron=0x424649,post=0xeeede6,pink=0xb97e74,slate=0x727773
const wall=(walls:number[],a:P,b:P,h:number)=>{
  const c=up(b,h),d=up(a,h)
  walls.push(...a,...b,...c,...a,...c,...d)
}
function hull(walls:number[],p:P,w:number,d:number,h:number){
  const [x,y,z]=p
  const pt=(i:number):P=>[x+(i<2?-w:w),y-.066,z+(i===1||i===2?d:-d)]
  for(let i=0;i<4;i++)wall(walls,pt(i),pt((i+1)%4),h+.066)
}

function seat(s:SurfaceData,u:number,t:number):P{
  const p=roadPoint(s,u,t)
  // Follow actual sloping triangles on the sidewalk and bike apron.
  for(const {id,y} of s.levels(p[0],p[2]))
    if((id.startsWith('surface.hs-avenue-')||id.startsWith('surface.hs2-origin-deck'))&&y>p[1]&&y<3.52)p[1]=y
  return p
}
export function crowns(_s:SurfaceData,trees:Tree[]){
  for(const [,x,y,z,radius,h,code,white] of streetTrees)
    trees.push({p:[x,y,z],radius,h,code,white})
}
// The two uphill locations are whitewashed broadleaf trunks in the
// reverse view. Reuse the two original records, including their feet.
export function tree(x:number,z:number):[number,number,number,number,number,number]|undefined{
  // B144–145: keep the palm at the shop-side end of the planter row,
  // clear of the resurveyed lane and the scooter access.
  if(Math.hypot(x+1127.2,z+487.4)<.05){
    const [a,,b]=local(-13.18,3.82,0)
    return [a,b,2.15,14.92,5,-.08]
  }
  if(x< -1167||x> -1158||z< -555||z> -552)return
  if(Math.hypot(x+1166.9,z+552.8)<.021)return [x,z,4.33,13.51,0,-.052]
  if(Math.hypot(x+1158.3,z+554.3)<.021)return [x,z,5.16,14.28,0,-.055]
}
// The slope at the foot of the fork is occupied by two of the existing
// trunks. Keep the roots and use the native whitewash pass in both LODs.
export function paint(s:SurfaceData,heights:Map<number,number>){
  for(const [id,x,,z,,,,white] of forestTrees)
    if(Math.hypot(s.trees[6*id]-x,s.trees[6*id+2]-z)<.026)heights.set(id,white)
  for(const [id,x,z,h] of [[324,-1175.4,-551.2,1.21],[4396,-1184,-549.7,1.20],
    [4440,-1158.3,-554.3,1.22],[12019,-1166.9,-552.8,1.18],[8479,-1151.2,-516,1.11]])
    if(Math.hypot(s.trees[6*id]-x,s.trees[6*id+2]-z)<.026)heights.set(id,h)
}

function garden(s:SurfaceData,m:Lot|undefined,walls:number[]){
  for(const [id,x,y,z,,,,] of streetTrees){
    const root:P=[x,y,z],r=.15
    if(!m){hull(walls,root,r,r,2.8);continue}
    if(id>63)continue
    const [u,t]=approach(x,z)
    const p=(a:number,b:number,h=0)=>atEntry(u+a,t+b,.135+h)
    const a=.61,b=.434
    m.quad(p(-a,-b,.008),p(a,-b,.008),p(a,b,.008),p(-a,b,.008),0x626341,4)
    for(const sign of [-1,1]){
      m.beam(p(-a,sign*b,.018),p(a,sign*b,.018),.05,.039,0xada99b)
      m.beam(p(sign*a,-b,.018),p(sign*a,b,.018),.051,.039,0xada99b)
    }
    for(let i=0;i<16;i++){
      const t=i*Math.PI/8
      m.plant(p(.452*Math.cos(t),.32*Math.sin(t),.011),.231+.165*m.rand(),i%5===1?5:0)
    }
  }
}


// Offset from the inside curb. The short service road and both signed
// streets have different bearings. Intersect offset tangents on the turn,
// so the grille, the kerb and the brick cheek turn about the same point.
function shoulder(s:SurfaceData):At{
  const north=onRoad(s,'871201136.0'),east=onRoad(s,'871350035.0')
  const bend=(a:P,b:P,c:P,d:P,f:number):P=>{
    const dx=c[0]-a[0],dz=c[2]-a[2],ex=d[0]-b[0],ez=d[2]-b[2]
    const k=((b[0]-a[0])*ez-(b[2]-a[2])*ex)/(dx*ez-dz*ex)
    const pole:P=[a[0]+dx*k,0,a[2]+dz*k]
    return between(between(a,pole,f),between(pole,b,f),f)
  }
  const edge=(u:number,t:number):P=>{
    if(u<=6)return roadPoint(s,6-u,-2.16-.37*u/6-t)
    if(u<=19){
      const f=(u-6)/13
      const a=roadPoint(s,0,-2.53-t),b=north.at(73.45,-3.6-t)
      const c=between(a,roadPoint(s,-1,-2.592-t),4.3),d=between(b,north.at(69.15,-3.6-t),-1)
      return between(between(between(a,c,f),between(c,d,f),f),between(between(c,d,f),between(d,b,f),f),f)
    }
    if(u<=23)return north.at(73.45-(u-19)*.9875,-3.6-t)
    if(u>=28)return east.at(u-19.5,3.6+t)
    return bend(north.at(69.5,-3.6-t),east.at(8.5,3.6+t),
      north.at(68.5,-3.6-t),east.at(9.5,3.6+t),(u-23)/5)
  }
  return (u,t,h=0)=>{
    const a=edge(u,t)
    a[1]=s.height(a[0],a[2])+h
    return a
  }
}
const width=(u:number)=>1.076+.522*smooth(u/6)+.402*smooth((u-13)/6)
const curb=(u:number)=>.11+.014*smooth((6-u)/6)-.11*smooth((u-61)/2.5)
const lip=(u:number)=>.42+.261*smooth((u-1)/9)-.46*smooth((u-22)/6)-.21*smooth((u-37)/5)
function paving(at:At,m:Lot|undefined,deck:number[],walls:number[]){
  const floor=(a:P,b:P,c:P,d:P,col:number,k=107)=>{
    if((b[0]-a[0])*(c[2]-a[2])>(b[2]-a[2])*(c[0]-a[0]))[d,b]=[b,d]
    if(m)m.quad(a,b,c,d,col,k)
    else deck.push(...a,...b,...c,...a,...c,...d)
  }
  const cross=(u:number)=>{
    const h=curb(u),w=width(u),a=at(u,0,h),b=at(u,.181,h),
      c=at(u,(w+.181)*.5,h),d=at(u,w,h),e=up(d,lip(u)),f=at(u,w+.162,h+lip(u))
    return {a,b,c,d,e,f}
  }
  let p=cross(47.5)
  for(let i=96;i<=127;i++){
    const u=i*.5,q=cross(u)
    floor(p.a,p.b,q.b,q.a,i%3?0xbdb9ab:0xc6c4b9,104)
    const shade=i%5?0xd1cec2:0xc9c6bc
    floor(p.b,p.c,q.c,q.b,shade)
    floor(p.c,p.d,q.d,q.c,shade)
    if(m){
      m.quad(p.a,q.a,up(q.a,-.188),up(p.a,-.188),0x949388,104)
      if(i%2===0)m.beam(up(q.b,.002),up(q.d,.002),.009,.006,0xb6b4a8)
    }
    if(u<=42){
      const tile=u<28
      if(!m)wall(walls,up(p.d,-.068),up(q.d,-.068),lip(u)+.07)
      else{
        m.quad(up(p.d,-.147),up(q.d,-.147),q.e,p.e,tile?pink:0xa7a499,tile?106:104)
        m.quad(p.e,q.e,q.f,p.f,tile?0xd49b89:0xc3beaa,106)
        if(tile&&i%5===1)m.pipe(q.d,q.e,.012,0x855b53,4)
        if(tile)for(const h of [.25,.5,.75]){
          const a=between(p.d,p.e,h),b=between(q.d,q.e,h)
          m.beam(a,b,.012,.009,0xcc988e)
        }
        const start=(v:number)=>at(v,width(v)+.162,-.084)
        m.quad(p.f,q.f,start(u),start(u-.5),tile?0x8c614e:0xa2a093,106)
      }
    }
    if(u<=21.5){
      // Return the earth directly to the existing grade and leave both
      // stair cheeks at No.18 untouched. Only the planted side rises.
      const turf=(v:number,side:P,k:number)=>{
        const depth=1.1+3.82*smooth(v/3.5)*smooth((21.5-v)/4)-.64*smooth((v-18)/3.5)
        const x=at(v,width(v)+.162+depth*k,-.023)
        x[1]=mix(side[1]-.022+.137*k,x[1],smooth((k-.32)/.68))
        return x
      }
      const a=(k:number)=>turf(u-.5,p.f,k),b=(k:number)=>turf(u,q.f,k)
      for(let j=0;j<4;j++)floor(a(j/4),b(j/4),b((j+1)/4),a((j+1)/4),0x77864b,4)
      if(m&&i%3!==1)m.plant(b(.067),.17+.135*m.rand(),0)
    }
    if(m&&u>=28.5&&u<=40.5){
      for(let j=0;j<4;j++){
        const v=u-.479+.138*j
        const b=at(v,2.23+.35*m.rand(),.012)
        m.plant(b,.52+.26*m.rand(),j===1?2:3)
      }
    }
    p=q
  }
}

export function pavement(s:SurfaceData,x:number,z:number){
  if(inApproach(x,z)){
    const [k,t]=approach(x,z)
    if(k>=-12.5&&k<13.66&&t>entryT(k,1)-.001&&t<=apronEdge+.43){
      const walk=s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-bike-walk.')||
        q.id.startsWith('surface.hs2-origin-deck-'))
      if(walk)return walk.y
    }
    if(k>=0&&k<=52.6&&t<entryT(k,-1)&&t>=-10.35){
      const walk=s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-origin-deck'))
      if(walk)return walk.y
    }
    const measured=roadLevel(x,z)
    if(measured!==undefined){
      if(x> -1178&&x< -1175&&z> -562&&z< -554){
        const strip=s.levels(x,z).find(p=>p.id.startsWith('surface.hs2-origin-hump'))
        if(strip)return Math.max(measured,strip.y)
      }
      // At the old shop join the seam can coincide within five millimetres
      // of the original road contact. Use the retained top in that overlap.
      if(x> -1135&&z> -485){
        const page=s.levels(x,z).find(p=>p.id.startsWith('surface.hs-avenue-')&&Math.abs(p.y-measured)<.005)
        if(page)return page.y
      }
      return measured
    }
    if(t< -23.99&&t>=-28.5&&k>=58.5&&k<=68.8){
      const hit=s.levels(x,z).find(q=>q.id.startsWith('surface.hs-avenue-service'))
      if(hit)return hit.y
    }
  }
  if(x< -1201||x> -1077||z< -563||z> -427)return
  const apron=x<=-1148&&z<=-503&&(z<=-523||x>=-1166)
  // The bank-side lane, the shop-side lane and the taper at each end
  // are one paved surface. Follow their actual triangles through the
  // seam instead of returning the old bed 111 mm below the wheels.
  const [u,t]=avenueFrame(x,z)
  const road=u>=2.99&&u<144&&t> -3.5&&t<7.3
  if(!apron&&!road)return
  const h=s.height(x,z)
  const levels=s.levels(x,z)
  for(let i=levels.length-1;i>=0;i--){
    const p=levels[i]
    if(p.y<=h)continue
    if(apron&&p.id.startsWith('surface.hs2-origin-deck'))return p.y
    if(road&&p.y-h<.15&&(p.id.startsWith('surface.hs-avenue-bank-')||
      p.id.startsWith('surface.hs-avenue-walk.')||p.id.startsWith('surface.hs-avenue-entry.')||
      p.id.startsWith('surface.hs-avenue-junction.')))return p.y
  }
}

export function contact(row:ContactPage,p:Float32Array){
  if(row.kind!=='hsreal-lamp'||row.length!==12)return
  const lamp=entryLamps.find(l=>l.key===row.key)
  if(!lamp)return
  // Each signed page is one closed box. Keep all twelve triangles and
  // their winding, including the portion below the new paving.
  const [x,y,z]=lamp.seat
  let a=Infinity,b=Infinity,c=Infinity
  for(let i=0;i<p.length;i+=3){
    a=Math.min(a,p[i]);b=Math.min(b,p[i+1]);c=Math.min(c,p[i+2])
  }
  for(let i=0;i<p.length;i+=3){
    p[i]+=x-.125-a;p[i+1]+=y-.12-b;p[i+2]+=z-.125-c
  }
}
const aligned=new WeakSet<BufferGeometry>()
export function meshes(root:Group,grade:WestGrade){
  root.traverse(obj=>{
    if(obj.name!=='hsnorth-road_mesh-0')return
    const g=(obj as Mesh).geometry
    if(!g||aligned.has(g))return
    const p=g.getAttribute('position'),ink=g.getAttribute('color')
    if(!p)return
    if(!ink)return
    // Bring the three GLB edge lines round the existing bend.
    const at=shoulder(grade.surface)
    const da=Math.hypot(4.93,10.98),db=Math.hypot(17.33,3.14),dc=Math.hypot(6.97,11.83)
    for(let i=0;i<p.count;i++){
      const px=p.getX(i),pz=p.getZ(i)
      const surface=roadLevel(px,pz,.085)
      if(surface!==undefined&&p.getY(i)<surface+.95){
        p.setY(i,Math.min(p.getY(i),surface-.08))
        continue
      }
      if(Math.round(ink.getX(i)*255)!==177)continue
      if(oldRamp(px,pz)&&Math.abs(lateral(px,pz)-3.26)<.059){
        // Match both ends of the retained GLB edge stripe (+19 mm).
        p.setY(i,grade.surface.height(px,pz)+.019)
        continue
      }
      const x=px+1197.73,z=pz+554.23
      if(x<3||x>12.22||z<1.36||z>19.56)continue
      const a=(4.93*x+10.98*z)/da,b=(17.33*x-3.14*z)/db
      const t=(10.98*x-4.93*z)/da,r=(3.14*x+17.33*z)/db
      const l=(6.97*(x-4.93)+11.83*(z-10.98))/dc
      const d=(11.83*(x-4.93)-6.97*(z-10.98))/dc
      let u:number,v:number
      if(a>3.99&&a<12.03&&Math.abs(t-3.26)<.059){
        u=a<8.05?25.5-2.5*(a-4)/4.05:23-4*(a-8.05)/3.926
        v=t-3.6
      }else if(b>3.99&&b<8.52&&Math.abs(r-3.26)<.059){
        u=25.5+2.5*(b-4)/4.5
        v=r-3.6
      }else if(l>-.03&&l<10&&Math.abs(d-1.66)<.061){
        u=19-(l-.06)*.947
        v=d-2
      }else continue
      p.setXYZ(i,...at(u,v,.047))
    }
    p.needsUpdate=true
    g.computeBoundingBox()
    g.computeBoundingSphere()
    aligned.add(g)
  })
}
// The old two-metre walking strip fans into the vehicle lane in the
// oblique 00:08 view. Match its exposed triangles to the adjacent WSP
// asphalt, leaving the level, the service entrance and the lamp intact.
export function drape(s:SurfaceData,p:Int16Array,ink:Uint8Array,x:number,y:number,z:number,q:number,band:number){
  const span=32768*q
  if(x+span>=-1264&&x-span<=-1110&&z+span>=-668&&z-span<=-462){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const a=x+q*p[i],b=z+q*p[i+2]
      if(!inApproach(a,b))continue
      const kind=ink[j+3],rgb=(ink[j]<<16)|(ink[j+1]<<8)|ink[j+2]
      if(kind!==5&&kind!==4&&kind!==9&&rgb!==0xe2dfa9&&rgb!==0xb5ad99&&rgb!==0xaeaa99)continue
      // The original lip is shared with the street outside the gate.
      if(a< -1250&&.494598*(a+1258.885)+.869122*(b+664.865)<.45)continue
      const u=.494598*(a+1258.885)+.869122*(b+664.865)
      const t=-.869122*(a+1258.885)+.494598*(b+664.865)
      const verge=u>1.1&&u<59&&t>eastBase(u-65.031)-.87&&t<8.45+gateSetback(u)
      let h=verge?gateY(u-65.031):roadLevel(a,b,.06)
      // At the twin stairs the old lawn and path share corners
      // behind the kerb. Both fans extend across the new asphalt.
      if(kind===4||rgb===0xaeaa99){
        const [k,side]=approach(a,b)
        const lawn=kind===4&&rgb===0x99b761&&k>30&&k<53&&side>0&&side<crest(k)+1.12
        const rear=h===undefined&&k>=47.1&&k<=53.12&&side>entryT(k,1)&&side<crest(k)
        if(lawn||rear)h=entryY(k)
      }
      if(h===undefined||y+q*p[i+1]>h+1.48)continue
      // Paint is held at its own elevation by the original WSP
      // pass. Only the terrain and paving receive a later grade delta.
      const delta=rgb===0xe2dfa9?0:s.west?.delta(a,b)??0
      // The same WSP triangles cover the last four metres of the
      // fork and the beginning of the climb. Their shared corners
      // must approach the surveyed plane before it ends at 28 m.
      const run=forkRun(a,b)
      const join=kind===5&&run>=24&&run<28&&Math.abs(lateral(a,b))<3.72&&
        Math.abs(y+q*p[i+1]+delta-h)<.38
      const old=Math.round((h-(join?.009:.091)-delta-y)/q)
      if(old>=-32768&&old<32768)p[i+1]=join?old:Math.min(p[i+1],old)
    }
  }
  // These WSP faces were drawn on the road tangent, below the former
  // walk. Rebase the shared corners before WestGrade applies its delta
  // once. Otherwise the old fill is subtracted twice at the tile seam.
  if(s.west&&x+span>=-1155&&x-span<=-1146&&z+span>=-562.5&&z-span<=-555.5){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const bed=ink[j+3]===5&&ink[j]===121&&ink[j+1]===123&&ink[j+2]===119
      const walk=ink[j+3]===0&&ink[j]===181&&ink[j+1]===173&&ink[j+2]===153
      if(!bed&&!walk)continue
      const a=x+q*p[i],b=z+q*p[i+2]
      if(!oldRamp(a,b)||lateral(a,b)>4.65||Math.abs(s.west.delta(a,b))<.001)continue
      const old=s.west.survey.height(a,b)
      if(Math.abs(y+q*p[i+1]-old)>.26)continue
      const h=Math.round((old-(bed?.004:.002)-y)/q)
      if(h>=-32768&&h<32768)p[i+1]=h
    }
  }
  if(!band||x+span< -1193||x-span> -1182||z+span< -552||z-span> -531)return
  for(let i=0,j=0;i<p.length;i+=9,j+=12){
    if(ink[j]!==181||ink[j+1]!==173||ink[j+2]!==153||ink[j+3]!==0)continue
    const a=x+q*(p[i]+p[i+3]+p[i+6])/3,b=z+q*(p[i+2]+p[i+5]+p[i+8])/3
    if(b< -551.9||b> -531||a< -1192.67||a> -1182||y+q*p[i+1]>2.36)continue
    if((a+1192.8)*.862-(b+543.25)*.508<1.28)continue
    for(let k=j;k<j+12;k+=4){ink[k]=121;ink[k+1]=123;ink[k+2]=119;ink[k+3]=5}
  }
}


// The roof of the first-survey guardhouse stops short of the newel of
// the west gate fence. Complete its short angled return, not the doorway.
function returnPanel(s:SurfaceData,m:Lot|undefined,walls:number[],deck:number[]){
  const n=onRoad(s,'871201136.0').at
  const a=n(72.54,6.18),b:P=[-1197.966,1.414,-539.148]
  const p=(t:number,h=0)=>{
    const q=between(a,b,t)
    q[1]=s.height(q[0],q[2])+h
    return q
  }
  const inner=n(72.5,3.6,.11),outer=n(72.5,5.994,.11)
  const c:P=[-1194.04,0,-539.88],d:P=[-1195.61,0,-539.474]
  const v:P=[-1197.78,0,-538.992]
  for(const q of [c,d,v])q[1]=s.height(q[0],q[2])+.114
  const j=between(inner,outer,.388)
  for(const [a,b,f,g] of [[inner,j,d,c],[j,outer,v,d]]){
    if(m){
      m.quad(a,b,f,g,0xcbc8bb,107)
      if(a===inner)m.quad(a,g,up(g,-.18),up(a,-.18),0x918d81,104)
    }else deck.push(...a,...b,...f,...a,...f,...g)
  }
  if(!m){wall(walls,a,p(1),2.72);return}
  for(const [h,w,b,col] of [[.231,.282,.448,0x8f5346],[.474,.332,.081,0xb07969],
    [.612,.054,.063,iron],[2.462,.061,.072,iron],[2.717,.068,.045,iron]])
    m.beam(p(0,h),p(1,h),w,b,col)
  for(let i=0;i<22;i++){
    const t=(i+.5)/22
    m.pipe(p(t,.493),p(t,i%2?2.737:2.496),.017,iron,5)
  }
  // A single sagging rope links the four original stone bowls.
  const bowl=(u:number,v:number):P=>{
    const k=134.55+.207*u+.97834*v-90.88,d=-1.36+.97834*u-.207*v
    const x=-1201.84-.0462661*k+.9989297*d,z=-478.64-.9989297*k-.0462661*d
    return [x,s.height(x,z)+.60,z]
  }
  for(let i=1;i<4;i++){
    const a=bowl(15.64,2.16+2.204*(i-1)),b=bowl(i===3?15.808:15.64,2.16+2.204*i)
    const pt=(t:number)=>up(between(a,b,t),-.326*t*(1-t))
    for(let k=0;k<5;k++)m.pipe(pt(k/5),pt((k+1)/5),.014,0xb6a375,4)
  }
}

// Perpendicular to the measured edge of the bend. Use the same samples
// for the walking strip, the bollards and the street furniture.
function bendWalk(i:number,d:number,h=0):P{
  const a=turn[Math.max(0,i-1)],b=turn[Math.min(turn.length-1,i+1)],p=turn[i]
  const u=b[0]-a[0],v=b[2]-a[2],m=Math.hypot(u,v)
  return [p[0]-v*d/m,p[1]+(i===turn.length-1?.11:.135)+h,p[2]+u*d/m]
}
function railing(at:At,m:Lot|undefined,walls:number[]){
  // From the tiled corner post to the camera cabinet and the high lawn
  // at 00:39–00:41. The service path at station 48 remains fully open.
  // f0013–0017: the first pier meets the end of the pink wall. The old
  // three-bay return crossed the planters and the carriageway beyond.
  const pier=[27.76,31.48,35.32,39.22,43.12,47.02,50.92]
  const pt=(u:number,h=0):P=>{
    if(u<=31.48){
      const a=atEntry(72.95,5.81,h),b=bendWalk(4,2.16,h-.135)
      return between(a,b,(u-27.76)/(31.48-27.76))
    }
    if(u<35.32)return between(bendWalk(4,2.16,h-.135),at(35.32,4.73,h),(u-31.48)/3.84)
    return at(u,4.73,h)
  }
  for(const [i,u] of pier.entries()){
    const a=pt(u),base=curb(u)+lip(u)
    if(!m){hull(walls,a,.145,.145,2.413);continue}
    m.box(up(a,1.136),.297,2.495,.32,pink)
    m.box(up(a,2.39),.331,.091,.361,0xcf9583)
    for(let h=base;h<2.38;h+=.228)m.box(up(a,h),.302,.012,.325,0xd29c8e)
    if(i===0)m.box(up(a,1.2),.216,.282,.331,0xddbd84)
  }
  for(let i=0;i<pier.length-1;i++){
    const a=pier[i],b=pier[i+1],n=i===1?11:5
    for(let j=0;j<n;j++){
      const x=mix(a,b,j/n),y=mix(a,b,(j+1)/n)
      const lo=(u:number)=>curb(u)+lip(u)+.031
      if(!m){wall(walls,pt(x),pt(y),2.34);continue}
      for(const h of [1.89,2.225])m.beam(pt(x,h),pt(y,h),.05,.052,iron)
      m.beam(pt(x,lo(x)),pt(y,lo(y)),.044,.038,iron)
      const bars=i===1?2:5
      for(let k=0;k<bars;k++){
        const t=mix(x,y,(k+.5)/bars)
        m.pipe(pt(t,lo(t)),pt(t,2.357),.014,0x494b49,4)
      }
    }
  }
}

function utility(s:SurfaceData,m:Lot|undefined,walls:number[],write?:Label){
  const j=onRoad(s,'871201136.0').at
  // The checkpoint pass seats the old white lamp on the new bend.
  // Both CCTV poles are separate, with the cabinets below the crossarms.
  const left=j(72.16,4.82,.11),right=atEntry(71.14,4.19,.135)
  for(const [i,p] of [left,right].entries()){
    // f0015–0018: the right camera's arm is 3.36 m above the walk.
    const d=i?-1:1,k=i?3.36/4.563:1
    if(!m){hull(walls,p,.058,.058,4.94*k);continue}
    const q=(t:number,h:number,z=0):P=>[p[0]+d*(.896*t+.447*z),p[1]+h*k,p[2]+d*(-.447*t+.896*z)]
    m.pipe(p,q(0,4.985),.055,post,8,true)
    m.pipe(p,q(0,.132),.078,0xb2b2a9,8,true)
    m.box(q(-.136,3.215),.324,.473,.318,0xcccac0)
    m.box(q(-.142,3.477),.379,.055,.367,ivory)
    m.pipe(q(0,4.563),q(.976,4.563),.032,post,6,true)
    m.pipe(q(.024,4.345),q(.427,4.564),.017,post,4)
    for(const t of [.385,.828]){
      m.pipe(q(t,4.553),q(t,4.719),.031,iron,5)
      m.beam(q(t,4.721,-.118),q(t,4.646,.186),.117,.107,post)
      m.beam(q(t,4.654,.176),q(t,4.642,.208),.093,.077,0x333b39)
    }
    for(const h of [2.875,3.562,4.575])m.pipe(q(0,h),q(0,h+.034),.067,slate,7)
  }
  // The cabinet is set back behind the kerb in the reverse pass. The
  // lamp and sign follow the measured bend at the 8th and 11th stations.
  const cabinet:P=[-1183.49,s.height(-1183.49,-547.56),-547.56]
  const lamp=bendWalk(8,1.10),sign=bendWalk(11,.48)
  for(const p of [j(70.86,4.019,.11),j(71.27,5.247,.11),atEntry(74.7,4.82,.135),bendWalk(4,1.16),
    atEntry(50.84,-6.58,.135),atEntry(16.04,3.46,.135)]){
    if(!m){hull(walls,p,.119,.119,.401);continue}
    m.pipe(up(p,-.018),up(p,.381),.144,0xa8a89f,10,true)
    m.pipe(up(p,.38),up(p,.398),.137,0xc6c3b9,10,true)
  }
  if(!m){
    hull(walls,up(cabinet,.045),.672,.476,1.92)
    hull(walls,lamp,.071,.071,5.94)
    hull(walls,sign,.043,.043,2.87)
    return
  }
  const wire=(a:P,b:P,h:number)=>{
    const c=(t:number)=>up(between(a,b,t),-4*t*(1-t)*h)
    for(let i=0;i<12;i++)m.pipe(c(i/12),c((i+1)/12),.013,0x323935,4)
  }
  // Three fine service cables tracked above the approach in both directions.
  const old:P=[-1168.938,7.891,-537.88]
  for(const k of [0,.235,.403]){
    wire(up(left,4.937-k),up(right,3.636-k),.146+k*.19)
    wire(up(right,3.636-k),up(old,-k),.372+.18*k)
  }
  m.box(up(cabinet,.983),1.414,1.93,.921,0xbab9ad)
  m.box(up(cabinet,1.993),1.497,.109,.992,0xd0cec3)
  const [x,y,z]=cabinet
  for(const d of [-.373,.334]){
    m.box([x+d,y+1.068,z-.471],.657,1.702,.041,0xc7c6b8)
    for(let j=0;j<4;j++)m.box([x+d,y+1.691-.043*j,z-.497],.28,.016,.028,slate)
    m.box([x+d,y+.742,z-.497],.089,.101,.023,0x2d6396)
  }
  const cone=bendWalk(6,.81)
  m.box(up(cone,.03),.338,.06,.338,0x313736)
  for(let i=0;i<8;i++)m.pipe(up(cone,.05+.093*i),up(cone,.146+.093*i),.107-.008*i,i%2?0x353535:0xf7db85,7,true)
  // The southbound light is across from the stock north-side lamp.
  const q=(t:number,h:number):P=>{
    return bendWalk(8,1.10-t,h)
  }
  m.pipe(lamp,q(0,5.78),.061,post,8)
  m.pipe(lamp,q(0,.16),.089,0xc8c7bc,8,true)
  m.pipe(q(0,5.78),q(1.612,6.027),.037,post,6)
  const curl=(j:number)=>q(-.261*Math.sin(j*Math.PI/9),5.521-.26*Math.cos(j*Math.PI/9))
  for(let j=0;j<9;j++)m.pipe(curl(j),curl(j+1),.032,post,6)
  m.beam(q(1.42,5.993),q(1.935,6.077),.179,.083,0xc7c7bc)
  m.beam(q(1.471,5.953),q(1.905,6.023),.13,.02,0x7c827b)
  const face=(t:number,h:number,k=0):P=>{
    return [sign[0]+.178*t-.984*k,sign[1]+h,sign[2]+.984*t+.178*k]
  }
  m.pipe(sign,face(0,2.845),.041,slate,6,true)
  const disk=(j:number,d:number,k:number)=>face(d*Math.cos(j*Math.PI/12),2.528+d*Math.sin(j*Math.PI/12),k)
  for(const [d,c,k] of [[.329,0x777d79,.042],[.325,0xb53146,.054],[.278,0x274e87,.061]])
    for(let j=0;j<24;j++)m.tri(face(0,2.528,k),disk(j,d,k),disk(j+1,d,k),c,105)
  for(const i of [-1,1])
    m.quad(face(-.213,2.528-i*.172,.066),face(-.171,2.528-i*.217,.066),
      face(.216,2.528+i*.171,.066),face(.171,2.528+i*.217,.066),0xbf3048,105)
  m.beam(face(-.293,2.083,.044),face(.293,2.083,.044),.037,.187,ivory)
  write?.(m,'全路段',(i,k)=>face((i-1)*.168,2.158-.149*k,.068),0x313637)
}


// The 18 and 17 blocks share parcel 584464449. Keep the GLB, the
// entrance paths and all its floor heights. The north facade seen in
// the return is an open corridor. The air conditioners, shutters and
// drying rails on the other face can be tracked on the outbound pass.
const axis=Math.hypot(48.41,8.19),dx=48.41/axis,dz=-8.19/axis
const dorm=(u:number,y:number,t:number):P=>[-1169.15+dx*u-dz*t,y,-539.5+dz*u+dx*t]
type Face=(x:number,y:number,d?:number)=>P
const floors=[5.8,8.95,12.1,15.25,18.4,22.22]
const brick=0x9b584c,render=0xe7e4da,shadow=0xa69d91,green=0x61796c
function section(m:Lot,p:Face){
  const face=(a:number,b:number,y:number,z:number,d:number,c:number,k=106)=>
    m.quad(p(a,y,d),p(b,y,d),p(b,z,d),p(a,z,d),c,k)
  const rib=(a:number,b:number,y:number,z:number,d:number,back:number,c:number)=>
    m.solid([p(a,y,back),p(b,y,back),p(b,y,d),p(a,y,d)],z-y,c)
  return {face,rib}
}
function badge(m:Lot,p:Face,u:number,h:number,write?:Label){
  const q=(i:number,r:number,d:number)=>p(u+r*Math.cos(i*Math.PI/16),h+r*Math.sin(i*Math.PI/16),d)
  for(let i=0;i<32;i++){
    m.tri(p(u,h,.03),q(i,.374,.03),q(i+1,.374,.03),0x2a4568,105)
    m.quad(q(i,.374,.03),q(i,.397,.03),q(i+1,.397,.03),q(i+1,.374,.03),post,105)
  }
  write?.(m,'18',(i,v)=>p(u+(i-.5)*.279,h+(.5-v)*.468,.039),post)
}
function condenser(m:Lot,p:Face,u:number,h:number){
  const {rib,face}=section(m,p)
  rib(u-.381,u+.381,h,h+.512,.344,-.037,0xd8d5c9)
  const center=(d:number)=>p(u-.082,h+.251,d)
  const fan=(k:number,r:number,d:number)=>p(u-.082+r*Math.cos(k*Math.PI/8),h+.251+r*Math.sin(k*Math.PI/8),d)
  for(let j=0;j<16;j++){
    m.tri(center(.351),fan(j,.198,.351),fan(j+1,.198,.351),0x4d5550,105)
    if(j%2===0)m.tri(fan(j,.052,.359),fan(j,.18,.359),fan(j+1,.117,.359),0x757971,105)
    m.quad(fan(j,.144,.362),fan(j,.155,.362),fan(j+1,.155,.362),fan(j+1,.144,.362),0xa2a296,105)
  }
  face(u+.17,u+.29,h+.381,h+.447,.353,0x877b66,105)
  for(const t of [-.27,.27])m.beam(p(u+t,h-.034,-.052),p(u+t,h-.034,.384),.041,.062,0x777975)
}
function northGallery(m:Lot,write?:Label){
  m.finishKind=106
  const west:Face=(u,y,d=0)=>dorm(-.084-d,y,u)
  const gable=section(m,west)
  // End wall seen past the angle of the fence. Its small dark medallion
  // sits just above the horizontal band. Keep the first-survey low windows.
  for(let i=0;i<5;i++){
    const y=floors[i],z=floors[i+1]
    gable.face(.029,9.348,y-.04,z+.015,.096,brick)
    gable.face(.029,9.348,y-.211,y+.35,.12,0xd7d3c8)
  }
  for(const u of [.009,8.999])gable.rib(u,u+.36,5.745,22.317,.166,-.111,render)
  badge(m,(u,y,d=0)=>west(u,y,.181+d),4.49,9.795,write)
  const north:Face=(u,y,d=0)=>dorm(u,y,-1.397-d)
  const {face,rib}=section(m,north)
  const start=1.215,end=47.711
  for(const [i,h] of floors.entries()){
    // Concentric slab and plinth, with a recessed shadow under the lip.
    rib(start,end,h-.473,h+.019,.422,-.243,render)
    face(start,end,h-.321,h-.265,.437,green,105)
    face(start,end,h-.483,h-.432,.438,shadow,105)
    face(start,end,h-.397,h-.368,.441,0xc3bfb1,105)
    const roof=i===floors.length-1
    const top=roof?.546:1.022
    const arc=(j:number,r:number,y:number)=>dorm(start-r*Math.sin(j*Math.PI/20),h+y,-r*Math.cos(j*Math.PI/20))
    for(let j=0;j<10;j++){
      for(const [a,b,r,c] of [[-.471,-.321,1.818,render],[-.321,-.265,1.818,green],
        [-.265,.019,1.818,render],[.019,.157,1.733,render],[.157,top-.112,1.733,brick],[top-.112,top,1.733,render]]){
        m.quad(arc(j,r,a),arc(j+1,r,a),arc(j+1,r,b),arc(j,r,b),c,106)
      }
      m.tri(arc(0,0,-.463),arc(j,1.818,-.463),arc(j+1,1.818,-.463),shadow,105)
      m.tri(arc(0,0,.018),arc(j+1,1.818,.018),arc(j,1.818,.018),render,106)
      m.quad(arc(j,1.733,top),arc(j+1,1.733,top),arc(j+1,1.57,top),arc(j,1.57,top),render,106)
    }
    // Red balustrades alternate with short open steel returns. Their
    // posts line up with the original windows rather than the road slope.
    const bay=(end-start)/13
    for(let k=0;k<13;k++){
      const a=start+bay*k,b=a+bay,c=b-(roof?0:.763)
      face(a,b,h+.015,h+.157,.336,render)
      face(a,c,h+.157,h+top-.123,.336,brick)
      face(a,c,h+top-.123,h+top,.345,render)
      m.beam(north(a,h+top-.029,.267),north(c,h+top-.029,.267),.163,.063,render)
      if(roof)continue
      for(const h1 of [.297,.527,.747,.986])
        face(c,b,h+h1-.021,h+h1+.022,.277,0xbec0b6,105)
      m.pipe(north(c,h,.282),north(c,h+top,.282),.025,slate,4)
      m.pipe(north(b,h,.282),north(b,h+top,.282),.025,slate,4)
      if(k%3===0)m.pipe(north(a+.15,h,-.037),north(a+.15,floors[i+1]-.465,-.037),.052,0x83756a,6)
    }
  }
}
function southGallery(m:Lot,write?:Label){
  m.finishKind=106
  const p:Face=(u,y,d=0)=>dorm(u,y,11.204+d)
  const {face,rib}=section(m,p)
  const start=.077,pitch=3.284,end=start+pitch*6
  for(const [j,y] of floors.entries()){
    rib(start,end,y-.501,y+.046,.236,-.613,render)
    face(start,end,y-.317,y-.251,.241,green,105)
    face(start,end,y-.5,y-.446,.242,shadow,105)
    if(j===floors.length-1)continue
    const upper=floors[j+1]
    for(let i=0;i<6;i++){
      const a=start+i*pitch,b=a+pitch,l=a+.246,r=b-.242
      rib(a-.186,a+.185,y-.06,upper-.139,.223,-.571,i%2?pink:render)
      if(i===5)rib(b-.176,b+.173,y-.06,upper-.139,.221,-.57,render)
      if(j===0){
        face(l,r,y+.046,y+.829,.19,0xd1be84)
        face(l,r,y+.829,y+.881,.193,ivory)
      }else{
        face(l,r,y+.05,y+.209,.182,render)
        for(const h of [.389,.603,.806,1.021])face(l,r,y+h-.02,y+h+.021,.147,0xc2c1b6,105)
        for(const u of [l,l+.94,r-.94,r])m.pipe(p(u,y+.193,.151),p(u,y+1.051,.151),.018,slate,4)
      }
      if(i%2===1){
        condenser(m,p,a,y+.136)
        condenser(m,p,a,y+.818)
      }
      // Thin rails sit in front of the retained glass. A few clothes
      // overlap the mullions on the upper floors in the outbound shot.
      if(j&&((j+i)%4!==0)){
        m.pipe(p(l,upper-.72,-.137),p(r,upper-.72,-.137),.015,slate,4)
        const colors=[0xe5e2d6,0xb5b6aa,0x655c5d,0x595766,0xdbc7b9]
        for(let v=0;v<4;v++){
          const u=l+.351+v*.652,z=upper-.734
          const color=colors[(j+v+i)%colors.length],d=.503+.51*m.rand()
          m.quad(p(u-.072,z,-.121),p(u+.065,z,-.121),p(u+.209,z-.134,-.101),p(u-.204,z-.134,-.102),color,105)
          m.quad(p(u-.152,z-.131,-.093),p(u+.166,z-.131,-.093),p(u+.133,z-d,-.141),p(u-.166,z-d,-.104),color,105)
        }
      }
    }
  }
  rib(start+pitch*2-.458,start+pitch*2+.458,8.36,11.69,.248,.164,render)
  badge(m,(u,y,d=0)=>p(u,y,.252+d),start+pitch*2,9.874,write)
  // Fill the undercroft return up to the high-level windows, leaving
  // the two existing approaches at the foot of the stairs unobstructed.
  for(let i=0;i<6;i++){
    const a=start+i*pitch,b=a+pitch
    rib(a-.153,a+.153,1.983,5.343,.201,-.677,0xdad7cb)
    face(a+.16,b-.16,2.044,3.39,-.324,0xad9080)
    face(a+.16,b-.16,3.394,5.281,-.312,0x434a47,105)
    for(let j=1;j<5;j++)face(a+j*.659,a+j*.659+.048,3.389,5.282,-.287,0xb9b5a8,105)
    face(a+.16,b-.16,4.916,4.973,-.281,0xbdbbad,105)
    m.beam(p(a+.134,3.374,-.278),p(b-.132,3.374,-.278),.22,.106,0xb9b7aa)
  }
}

// The old kitchen elevation starts at the second tree. Follow the
// 5.69 m bays of roadbed-facade, retaining the published glass, wall
// openings and curb. The lower transom has one dark vent at each end.
function kitchen(s:SurfaceData,m:Lot|undefined){
  const p:Face=(u,y,d=0)=>{
    const [x,,z]=roadPoint(s,u,8.89+(u-26.59)*.01872-d)
    return [x,y,z]
  }
  if(!m)return
  m.finishKind=106
  const {face,rib}=section(m,p)
  for(let i=0;i<7;i++){
    const a=27.255+5.692*i,b=a+4.358
    rib(a-.048,b+.047,3.308,3.374,.191,-.147,0xa9a99e)
    // Fine paired bars over the old metal casements and narrow vent lights.
    for(let k=0;k<7;k++){
      const t=mix(a,b,k/6)
      face(t-.018,t+.018,3.388,6.139,.158,0xb9bcb8,105)
      if(k<6){
        const end=mix(a,b,(k+1)/6)
        for(let n=1;n<8;n++){
          const x=mix(t,end,n/8)
          face(x-.007,x+.007,4.947,6.104,.161,0x898e8b,105)
        }
      }
    }
    for(const h of [4.882,5.552,6.102])face(a,b,h,h+.047,.168,0xb6b7b2,105)
    for(const x of [a+.04,b-.596]){
      face(x,x+.554,5.609,6.064,.176,0x30393a,105)
      for(let n=0;n<4;n++)face(x+.022,x+.529,5.649+n*.104,5.681+n*.104,.186,0x6f7874,105)
    }
    for(let k=0;k<6;k++)face(a-.606,b+.617,6.229+k*.108,6.24+k*.108,.091,0xb6b3a7)
    // The masonry strips align to the window reveals, not the road grade.
    for(let k=0;k<12;k++)face(a-.613,a-.065,2.912+k*.225,2.921+k*.225,.088,0xbcbcb3)
  }
  // The condenser stands close to the wall at the last occupied bay.
  condenser(m,p,50.144,2.178)
  condenser(m,p,40.492,2.194)
}

function slopeObjects(s:SurfaceData,m:Lot|undefined,walls:number[]){
  const bin=seat(s,28.68,-3.71),red=seat(s,45.76,-5.12)
  if(!m){
    hull(walls,bin,.302,.289,.919)
    hull(walls,red,.133,.137,.691)
    return
  }
  // The bin is outside the exposed end of the twin steps.
  const point=(u:number,t:number,h:number):P=>{
    const [x,,z]=roadPoint(s,28.68+u,-3.71+t)
    return [x,bin[1]+h,z]
  }
  const line=(h:number,w:number,d:number,y:number,c:number)=>m.beam(point(-w,0,h),point(w,0,h),d,y,c)
  line(.039,.289,.323,.085,0x686f6c)
  line(.433,.294,.357,.714,0xb1b3a8)
  line(.806,.302,.351,.074,0x4c524f)
  line(.925,.327,.382,.107,0xbfc1b8)
  for(const u of [-.301,.301,0])m.pipe(point(u,.178,.066),point(u,.178,.903),.015,slate,4)
  for(const u of [-.145,.145]){
    m.quad(point(u-.123,.182,.201),point(u+.123,.182,.201),point(u+.123,.182,.614),point(u-.123,.182,.614),0x6c7c79,105)
    m.beam(point(u-.052,.188,.54),point(u+.052,.188,.54),.012,.013,0xccccbe)
  }
  const fire=0xb34238
  for(const [lo,hi,r] of [[-.077,.236,.108],[.219,.284,.143],[.269,.647,.104],[.626,.709,.153],[.704,.811,.124],[.806,.859,.064]])
    m.pipe(up(red,lo),up(red,hi),r,fire,9,true)
  for(const d of [-1,1])m.pipe(up(red,.453),[red[0]+d*.226,red[1]+.453,red[2]],.074,fire,7,true)
  // Two green stays on the palm in the opening view. Their feet pick up
  // the two different elevations of the bank, not the pavement datum.
  const palm=seat(s,50.76,-6.38),anchor=up(palm,2.395)
  for(const u of [49.86,51.615])m.pipe(seat(s,u,-4.79),anchor,.027,0x2e7960,6)
  m.pipe(up(anchor,-.041),up(anchor,.037),.186,0x357860,8)
}

// Small group under the whitewashed trees, before the two grille bays.
// Use the same scooter body as the dormitory court. The rise between
// the two tyre centres sets the pitch of the whole frame.
function bikes(s:SurfaceData,m:Lot|undefined,walls:number[]){
  const dark=0x272d2c
  for(const [i,[u,t,yaw,hue]] of [
    [17.83,10.18,.29,0x555755],[18.88,10.16,.17,0xd2cdc1],[19.79,10.09,-.206,0x4b504e],
    [20.86,9.898,-.136,0x303435],[21.844,9.22,.086,0x563732],[22.811,8.813,.233,0x384143],
    [23.938,8.362,.21,0xcdc8bf],
    // Three silhouettes under the open end of the No.17 bike deck.
    [51.35,-11.38,.42,0x383938],[52.19,-11.45,.37,0x4f5151],[53.03,-11.48,.42,0x25282b]
  ].entries()){
    const c=Math.cos(yaw),d=Math.sin(yaw)
    const ground=(v:number)=>seat(s,u+d*v,t+c*v)[1]
    const front=ground(-.502),rear=ground(.502)
    const p=(x:number,v:number,h:number):P=>{
      const [a,,b]=roadPoint(s,u+x*c+v*d,t-x*d+v*c)
      return [a,mix(front,rear,.5+v/1.004)+h,b]
    }
    if(!m){
      const q=[p(-.207,-.648,0),p(.207,-.648,0),p(.207,.648,0),p(-.207,.648,0)]
      for(let k=0;k<4;k++)wall(walls,q[k],q[(k+1)%4],.91)
      continue
    }
    m.finishKind=105
    for(const l of [-.502,.502]){
      const q=(j:number,r:number,x=0)=>p(x,l+r*Math.sin(j*Math.PI/6),.219+r*Math.cos(j*Math.PI/6))
      for(let k=0;k<12;k++){
        m.quad(q(k,.219,-.052),q(k,.219,.052),q(k+1,.219,.052),q(k+1,.219,-.052),dark)
        for(const x of [-.052,.052])m.quad(q(k,.219,x),q(k+1,.219,x),q(k+1,.143,x),q(k,.143,x),dark)
        m.tri(q(k,.143),q(k+1,.143),p(0,l,.219),k%2?0x76766d:slate)
      }
    }
    m.beam(p(0,-.509,.219),p(0,-.309,1.012),.061,.064,iron)
    m.beam(p(0,.502,.219),p(0,.074,.373),.061,.072,iron)
    scooter(m,p,hue,i%3!==1,i===2||i===6)
    m.beam(p(-.304,-.311,1),p(.304,-.311,1),.041,.037,dark)
    if(i%3!==0)for(const sign of [-1,1]){
      m.pipe(p(.212*sign,-.315,1),p(.307*sign,-.346,1.206),.011,slate,4)
      m.beam(p(.264*sign,-.351,1.22),p(.366*sign,-.354,1.22),.045,.071,dark)
    }
  }
}

// Visible looking uphill at 00:41–00:43. The source dashes end at
// 8.34 m and resume at 23.61 m. Keep both ends and both edge lines.
function uphill(s:SurfaceData,m:Lot|undefined,walls:number[],write?:Label){
  const raw=onRoad(s,'871350035.0').at
  const r:At=(u,t,h=0)=>{
    const p=raw(u,t,h)
    p[1]=(roadLevel(p[0],p[2],.52)??p[1]-h)+h
    return p
  }
  const sign=bendWalk(7,1.12)
  if(!m){hull(walls,sign,.043,.043,2.63);return}
  const board=(t:number,h:number,d=0):P=>[sign[0]+.178*t-.984*d,sign[1]+h,sign[2]+.984*t+.178*d]
  m.pipe(sign,board(0,2.728),.04,slate,7,true)
  m.pipe(board(0,2.082),board(0,2.395),.044,0x375582,7)
  m.beam(board(-.639,2.58,.059),board(.639,2.58,.059),.044,.433,0x344960)
  m.beam(board(-.636,2.417,.084),board(.636,2.417,.084),.007,.091,ivory)
  write?.(m,'华农紫薇西路',(i,j)=>board((i-2.5)*.18,2.777-.153*j,.089),post)
  write?.(m,'HUANONG ZIWEI XILU',(i,j)=>board((i-8.5)*.056,2.596-.078*j,.092),post)
  const paint=(a:number,b:number,l:number,t:number,c:number)=>
    m.quad(r(a,l,.0025),r(b,l,.0025),r(b,t,.0025),r(a,t,.0025),c,105)
  for(let k=0;k<24;k++){
    const a=9.47+.514*k,b=a+.514
    for(const t of [-.161,.057])paint(a,b,t,t+.104,k%7===0?0xb9a171:0xcfb478)
  }
  for(let j=0;j<5;j++){
    const u=11.83+j*1.579
    for(let i=0;i<8;i++){
      const t=-3.149+i*.372
      paint(u,u+.225,t,t+.372,(j+i)%4===2?0xab9572:0xc1a778)
    }
  }
  const cover=(u:number,t:number)=>{
    const p=(j:number,d:number,h=.051)=>r(u+d*Math.sin(j*Math.PI/12),t+d*Math.cos(j*Math.PI/12),h)
    for(let i=0;i<24;i++){
      m.quad(p(i,.311),p(i+1,.311),p(i+1,.362),p(i,.362),0x696962,105)
      m.tri(p(0,0),p(i,.31),p(i+1,.31),0x454643,105)
    }
    for(let i=-2;i<=2;i++){
      const a=.267-.016*i*i
      m.beam(r(u-a,t+i*.082,.006),r(u+a,t+i*.082,.006),.022,.006,0x5d5f5a)
    }
  }
  cover(14.137,-1.319)
  cover(8.16,2.487)
}

// The pink retaining cheek continues from the bin to the high bank.
// Stop it at the first existing panel and leave the stepped landing open.
function binWall(s:SurfaceData,m:Lot|undefined,deck:number[],walls:number[]){
  const edge=(u:number)=>u<32?-2.77-.21*(u-26)/6:-2.98-.26*(u-32)/12
  const cross=(u:number)=>{
    const t=edge(u)-1.076
    const foot=roadPoint(s,u,t,.124),cap=roadPoint(s,u,t,.208+.34+.13*(45-u)/19)
    const back=roadPoint(s,u,t-.22,.208+.34+.13*(45-u)/19)
    return {foot,cap,back}
  }
  let a=cross(28.5)
  for(let j=1;j<=16;j++){
    const u=28.5+j*.5,b=cross(u)
    const f=(v:number,p:P,l:number)=>{
      const q=roadPoint(s,v,edge(v)-1.296-2.62*l,-.023)
      q[1]=mix(p[1]-.029+.08*l,q[1],smooth((l-.26)/.74))
      return q
    }
    if(m){
      m.quad(a.foot,b.foot,b.cap,a.cap,0xb98977,106)
      m.quad(a.cap,b.cap,b.back,a.back,0xd8ad97,106)
      if(j===1)m.quad(a.foot,a.cap,a.back,up(a.back,-.627),0xab7a69,106)
      if(j%3===0)m.pipe(b.foot,b.cap,.009,0xcda392,4)
    }else wall(walls,up(a.foot,-.113),up(b.foot,-.113),.617)
    for(let k=0;k<4;k++){
      const p=f(u-.5,a.back,k/4),q=f(u,b.back,k/4),r=f(u,b.back,(k+1)/4),t=f(u-.5,a.back,(k+1)/4)
      if(m)m.quad(p,q,r,t,0x7a8d4d,4)
      else deck.push(...p,...q,...r,...p,...r,...t)
    }
    a=b
  }
}

// The white piers at the open end of 17 meet the existing skew apron
// above the grass bank. There is no new floor or infill across the aisle.
function porch(m:Lot|undefined,walls:number[]){
  const p:Face=(x,y,d=0)=>[x,y,-507.02-.1704*(x+1143.77)+d]
  const a=-1143.689,b=-1140.271
  for(const x of [a,b]){
    const foot=p(x,3.441,2.121)
    if(!m){hull(walls,foot,.137,.141,1.947);continue}
    m.box(up(foot,.961),.288,1.932,.296,render)
    m.box(up(foot,.123),.306,.236,.312,0xb6b1a6)
    for(let i=1;i<=7;i++)m.box(up(foot,.231+.209*i),.29,.009,.302,0xc9c7bb)
  }
  if(!m)return
  const {face,rib}=section(m,p)
  rib(a-.157,b+.157,5.227,5.378,2.642,.637,ivory)
  face(a-.157,b+.157,5.275,5.321,2.651,green,105)
  for(const x of [a+.66,b-.66])m.beam(p(x-.34,5.196,1.84),p(x+.34,5.196,1.84),.108,.047,0xbab9ad)
  for(const x of [a,b]){
    m.beam(p(x,5.126,2.271),p(x,5.126,.638),.262,.212,render)
    for(const d of [-1,1]){
      const q=(t:number,h:number)=>p(x+d*t,h,2.263)
      m.quad(q(.128,5.196),q(.362,5.196),q(.243,5.123),q(.128,4.976),render,106)
    }
  }
}

// Preserve the original Forest indices, including holes left by retired
// trees. The survey grid and the visible cells use the same six-float stride.
function setForest(s:SurfaceData){
  for(const [id,x,y,z,r,h,c] of [...forestTrees,[323],[327],[4397]]){
    const i=6*id,t=s.trees
    if(!inApproach(t[i],t[i+2]))continue
    const before=s.cell(t[i],t[i+2])
    s.forest.set(before,(s.forest.get(before)??[]).filter(key=>key!==i))
    if(x===undefined)continue
    t[i]=x;t[i+1]=id===4444?5.90328:id===8482?5.271:y;t[i+2]=z;t[i+3]=r;t[i+4]=h;t[i+5]=c
    const after=s.cell(t[i],t[i+2])
    s.forest.set(after,[...(s.forest.get(after)??[]),i])
  }
}

const profile=brickCourses.flat()
const crest=(k:number)=>interpolate(profile,k,1)
const brickY=(k:number)=>interpolate(profile,k,2)
const turfY=(k:number,d:number)=>brickY(k)-.019+.48*Math.min(1,d/3.35)+
  .095*smooth((d-3.35)/1.4)+.13*smooth((k-34)/3.5)*smooth((51-k)/3.9)
function bankWorks(m:Lot|undefined,deck:number[],walls:number[]){
  const strip=(a:P,b:P,c:P,d:P,col:number,kind=107)=>{
    if((b[0]-a[0])*(c[2]-a[2])>(b[2]-a[2])*(c[0]-a[0]))[b,d]=[d,b]
    if(m)m.quad(a,b,c,d,col,kind)
    else deck.push(...a,...b,...c,...a,...c,...d)
  }
  const span=(keys:number[],f:(a:number,b:number)=>void)=>{
    const order=Array.from(new Set(keys)).sort((a,b)=>a-b)
    for(let i=1;i<order.length;i++){
      const a=order[i-1],b=order[i],n=Math.ceil((b-a)/.486)
      for(let j=0;j<n;j++)f(mix(a,b,j/n),mix(a,b,(j+1)/n))
    }
  }
  const curb=(k:number,side:number)=>{
    const crossing=smooth((k-28.35)/.91)*smooth((33.65-k)/.91)
    const t=entryT(k,side),h=.135-(side>0?.122*(1-smooth((k-13.65)/1.67)):.128*crossing)
    // The old strip ran through the rising parking ramp and underneath
    // the upper court. Stop exactly at the foot of the new sections.
    const blend=smooth((k-12.72)/.94)
    let outer=side<0?-10.35:mix(apronEdge,crest(k),blend)
    if(side>0&&k>=72.95)outer=interpolate([[72.95,5.81],[74.6,5.98],[76.3,6.36]],k,1)
    return [atEntry(k,t,h),atEntry(k,t+.181*side,h),atEntry(k,outer,side<0?.135:mix(apronRise(k),.135,blend))]
  }
  for(const side of [-1,1]){
    const end=side<0?51.49:76.3
    const knots=[...entryEdges,...profile].map(a=>a[0]).filter(k=>k>0&&k<end)
    span([0,end,...knots,28.35,29.26,32.74,33.65],(k,l)=>{
      const [a,b,c]=curb(k,side),[d,e,f]=curb(l,side)
      strip(a,b,e,d,0xbbb8ac,104)
      strip(b,c,f,e,0xc9c6bb)
      // Fill the short taper right up to the level gable wall.
      if(side>0&&l>12.72&&k<13.66){
        const rear=(s:number,h:number)=>local(s,apronEdge,h)
        if(k>12.72)strip(c,f,rear(l,f[1]),rear(k,c[1]),0xc9c6bb)
        else if(m)m.tri(c,rear(l,f[1]),f,0xc9c6bb,107)
        else deck.push(...c,...rear(l,f[1]),...f)
      }
      if(m){
        m.quad(a,d,up(d,-.23),up(a,-.23),0x888b85,104)
        m.beam(up(b,.001),up(c,.001),.008,.004,0xafada7)
        if(side<0||l<13.67||k>72.94)m.quad(c,f,up(f,-.58),up(c,-.58),0x928c82,104)
      }
    })
    if(side<0){
      const [a,b,c]=curb(end,side),t=entryT(end,side)
      const u=atEntry(52.6,t,.0004),v=atEntry(52.6,t-.181,.0004),w=atEntry(52.6,-10.35,.0004)
      strip(a,b,v,u,0xc5c1b5,104)
      strip(b,c,w,v,0xc9c6bb)
    }
  }
  for(const row of brickCourses){
    span(row.map(a=>a[0]),(k,l)=>{
      const a=atEntry(k,crest(k),.135),b=atEntry(l,crest(l),.135)
      const p=local(k,crest(k),brickY(k)),q=local(l,crest(l),brickY(l))
      if(m)m.quad(a,b,q,p,0xb58176,106)
      else walls.push(...a,...b,...q,...a,...q,...p)
      strip(p,q,local(l,crest(l)+.18,q[1]),local(k,crest(k)+.18,p[1]),0xd19f8e,106)
      const grass=(s:number,d:number)=>local(s,crest(s)+.18+d,turfY(s,d))
      const seq=[0,.68,1.47,2.43,3.35,4.75,5.8]
      for(let i=1;i<seq.length;i++){
        const u=seq[i-1],v=seq[i]
        strip(grass(k,u),grass(l,u),grass(l,v),grass(k,v),0x798752,4)
      }
      // The planted return beside the glazed room ended 26 cm above the
      // exposed ground. Feather the back edge into the existing hillside.
      if(k>=28.15&&l<=35.5){
        // A single profile runs into the ground behind the landing.
        // Fitting each corner to a different soil triangle leaves ridges.
        const back=(u:number)=>local(u,13.85,turfY(u,5.8)+.26)
        strip(grass(k,5.8),grass(l,5.8),back(l),back(k),0x798752,4)
      }
    })
  }
  // Two separate stairways share the planted spine and their foot levels.
  for(const [l,end] of [[37.5,41.2],[43.16,47.1]]){
    const r=end-.49,stairs=(s:number,d:number,i:number)=>
      local(s,crest(s)+d,mix(entryY(s)+.135,turfY(s,3.52),i/9))
    for(let j=0;j<9;j++){
      const a=j*3.7/9,b=(j+1)*3.7/9
      m?.quad(stairs(l,a,j),stairs(r,a,j),stairs(r,a,j+1),stairs(l,a,j+1),0xb4aa9a,104)
      strip(stairs(l,a,j+1),stairs(l,b,j+1),stairs(r,b,j+1),stairs(r,a,j+1),0xc6c0ae)
      strip(stairs(r,a,j),stairs(end,a,j),stairs(end,b,j+1),stairs(r,b,j+1),0xd5cfbf,104)
    }
    strip(stairs(l,3.7,9),stairs(end,3.7,9),stairs(end,5.98,9),stairs(l,5.98,9),0xc6c0ae)
  }
  // The measured inside arc has a shared tangent and elevation with Ziwei
  // West at station 28. Its retained walk on the east starts at u=47.5.
  for(let i=1;i<turn.length;i++){
    const a=bendWalk(i-1,0),b=bendWalk(i,0),c=bendWalk(i,.181),d=bendWalk(i-1,.181)
    strip(a,b,c,d,0xbab8ac,104)
    strip(c,d,bendWalk(i-1,1.63),bendWalk(i,1.63),0xc6c1b6)
    m?.quad(a,b,up(b,-.205),up(a,-.205),0x949388,104)
  }
}

// The revised entry sheet begins before station zero. Continue the
// footway to the shop end of the parking court, including the 13 mm lip.
function bikeWalk(m:Lot|undefined,place?:Place){
  const start=apronFoot(77).k,deck:number[]=[]
  const stations=[start,-10,-5,0]
  for(let i=1;i<stations.length;i++){
    const l=stations[i-1],r=stations[i],n=Math.ceil((r-l)/.48)
    for(let j=0;j<n;j++){
      const row=(a:number)=>{
        const k=mix(l,r,a/n),t=entryT(k,1)
        return [atEntry(k,t,.013),atEntry(k,t+.181,.013),atEntry(k,apronEdge,apronRise(k))]
      }
      const a=row(j),b=row(j+1)
      for(let t=0;t<2;t++){
        const p=a[t],q=a[t+1],v=b[t+1],w=b[t]
        if(m)m.quad(p,q,v,w,t?0xc9c6bb:0xbbb8ac,t?107:104)
        else deck.push(...p,...q,...v,...p,...v,...w)
      }
      m?.quad(a[0],b[0],up(b[0],-.205),up(a[0],-.205),0x888b85,104)
    }
  }
  if(deck.length)place?.('hs2-bike-walk',deck,true)
}

function markedRoad(s:SurfaceData,lot:Lots,place?:Place){
  const m=lot([-1159,2,-519],'华山路西园入口和转角铺装')
  const gate=lot([-1221,2,-610],'华山西门通行铺装')
  for(const sheet of sheets){
    const part=sheet.key==='gate'?gate:m
    const deck:number[]=[]
    for(const [a,b,c] of sheet.faces){
      if(part)part.tri(a,b,c,0x797b77,5)
      else deck.push(...a,...b,...c)
    }
    if(deck.length)place?.('hs-avenue-survey-'+sheet.key,deck,true)
  }
  const link:number[]=[]
  const ramp=(i:number,j:number):P=>{
    const k=58.5+10.3*i/16,t=-24-4.5*j/12
    const p=local(k,t,0),z=1.093-(k-58.5)*.157/10.3
    p[1]=mix(z,s.height(p[0],p[2]),smooth(j/12))
    return p
  }
  for(let i=0;i<16;i++)for(let j=0;j<12;j++){
    const a=ramp(i,j),b=ramp(i+1,j),c=ramp(i+1,j+1),d=ramp(i,j+1)
    if(m)m.quad(a,b,c,d,0xb6b1a7,107)
    else link.push(...a,...b,...c,...a,...c,...d)
  }
  if(link.length)place?.('hs-avenue-service',link,true)
  if(!m)return
  const stripe=(s:number,t:number,w:number)=>[atEntry(s,t-w*.5,.003),atEntry(s,t+w*.5,.003)]
  for(let j=0;j<249;j++){
    const a=j*.25,b=a+.25
    for(const side of [-1,0,1]){
      if(side<0&&a>=51.25)continue
      const offset=(k:number)=>side?entryT(k,side)-side*.17:
        interpolate([[0,-1.62],[14,-1.5],[25,-1.59],[37,-1.86],[48,-2.48],[56,-2.27],[64,-1.91]],k,1)
      const [l,r]=stripe(a,offset(a),.1),[L,R]=stripe(b,offset(b),.1)
      m.quad(l,r,R,L,side?0xe5e4dd:0xdcc176,105)
    }
  }
}

export function build(s:SurfaceData,lot:Lots,place?:Place,write?:Label){
  const walls:number[]=[],deck:number[]=[]
  const street=lot([-1156,2,-512],'西园旧窗和华山路树池')
  if(street)street.finishKind=105
  garden(s,street,walls)
  if(place)setForest(s)
  bankWorks(street,deck,walls)
  bikeWalk(street,place)
  kitchen(s,street)
  bikes(s,street,walls)
  porch(street,walls)
  const at=shoulder(s),m=lot([-1176,2,-546],'紫薇西路南缘和华山路弯道')
  if(m)m.finishKind=105
  paving(at,m,deck,walls)
  // The south planter beside Ziwei West rises above the old walk.
  const side=onRoad(s,'871350035.0').at
  const crown=[[26.15,3.53],[27.45,3.643],[32.57,4.069],[36.80,4.503],[42.22,5.091],[48,5.52],[56,6.126]]
  const bed=(u:number,t:number,dy:number):P=>{
    const q=side(u,t)
    q[1]=interpolate(crown,u,1)+dy
    return q
  }
  const surface=(a:P,b:P,c:P,d:P,col:number,k:number)=>{
    if((b[0]-a[0])*(c[2]-a[2])>(b[2]-a[2])*(c[0]-a[0]))[b,d]=[d,b]
    if(m)m.quad(a,b,c,d,col,k)
    else deck.push(...a,...b,...c,...a,...c,...d)
  }
  // f0086–0090. The alternating rubber panels continue across both
  // lanes beyond the drain. Follow the crossfall of the surveyed fork.
  const hump:number[]=[]
  const pad=(i:number,t:number)=>{
    const p=side(21.55+(i-4)*.099,t)
    const end=smooth((3.53-Math.abs(t))/.18)
    p[1]=(roadLevel(p[0],p[2])??p[1])+.024*end*Math.sin(i*Math.PI/8)
    return p
  }
  const cuts=[-3.53,-3.35,-3.02,-2.09,-1.53,-.81,-.05,.62,1.4,2.07,2.87,3.35,3.53]
  for(let j=1;j<cuts.length;j++)for(let i=0;i<8;i++){
    const a=pad(i,cuts[j-1]),b=pad(i,cuts[j]),c=pad(i+1,cuts[j]),d=pad(i+1,cuts[j-1])
    const yellow=j===1||j%2===0&&j<cuts.length-1
    if(m)m.quad(a,b,c,d,yellow?0xd6aa58:0x3d3b39,105)
    else hump.push(...a,...b,...c,...a,...c,...d)
  }
  if(hump.length)place?.('hs2-origin-hump',hump,true)
  // Keep the signed 17/18 brick walk between its original kerbs. The
  // raised bed finishes against both cheeks, clear of the full opening
  // retained in hsnorth-entries-mesh and its ground contact.
  for(const [start,end,t] of [[26.15,29.14,4.61],[32.975,47.26,3.812],[49.36,56,3.812]]){
    const n=Math.ceil((end-start)*3)
    for(let i=0;i<n;i++){
      const a=mix(start,end,i/n),b=mix(start,end,(i+1)/n)
      const p=bed(a,t,0),q=bed(b,t,0),r=bed(a,t+.34,0),w=bed(b,t+.34,0)
      const v=bed(a,8.25,.125),z=bed(b,8.25,.125)
      const top=side(a,t,-.117),bottom=side(b,t,-.117)
      if(m)m.quad(top,bottom,q,p,0x98948b,104)
      else walls.push(...top,...bottom,...q,...top,...q,...p)
      surface(p,q,w,r,0xc5bfad,104)
      surface(r,w,z,v,0x7a8954,4)
      surface(v,z,side(b,8.57,.033),side(a,8.57,.033),0x849455,4)
    }
  }
  for(const u of [47.26,49.36]){
    const edge=[bed(u,3.812,0),bed(u,4.152,0),bed(u,8.25,.125),side(u,8.57,.033)]
    if(u===49.36)edge.reverse()
    for(let j=1;j<edge.length;j++){
      const a=edge[j-1],b=edge[j]
      const toe=([x,,z]:P):P=>[x,s.height(x,z)-.117,z]
      const c=toe(b),d=toe(a)
      if(m)m.quad(a,b,c,d,0x98948b,104)
      else walls.push(...a,...b,...c,...a,...c,...d)
    }
  }
  const rise=side(31.84,3.6,.11)[1]
  for(let i=0;i<3;i++){
    const a=31.84+1.135*i/3,b=31.84+1.135*(i+1)/3
    const tread=(s:number,t:number):P=>{
      const p=side(s,t)
      p[1]=rise+.153*(i+1)
      return p
    }
    const p=tread(a,3.81),q=tread(a,5.57)
    m?.quad(up(p,-.153),up(q,-.153),q,p,0xa5a49a,104)
    surface(p,q,tread(b,5.57),tread(b,3.81),0xc6c2b9,104)
  }
  surface(bed(29.14,4.61,0),bed(29.14,8.25,.125),bed(32.975,8.25,.125),bed(32.975,5.57,0),0x7a8954,4)
  if(place)seatTrees(s.trees,deck,[372,8479,4443,4396,324,12019,4440,4441])
  const rail=lot([-1180,2,-548],'宿舍铁栏和路口设备')
  if(rail)rail.finishKind=105
  returnPanel(s,rail,walls,deck)
  railing(at,rail,walls)
  utility(s,rail,walls,write)
  uphill(s,rail,walls,write)
  const dom=lot([-1145,9,-538],'华山18栋外廊和白砖转角')
  if(dom){northGallery(dom,write);southGallery(dom,write)}
  markedRoad(s,lot,place)
  if(deck.length)place?.('hs2-origin-deck',deck,true)
  if(walls.length)place?.('hs2-origin-wall',walls)
}
