// SPDX-License-Identifier: MIT
// 45 号楼 · south return, equipment well and west scarp (12:07–12:20).
// The original survey keeps the rear entrance and roof. Distances u and v
// follow the west wall towards 14 栋 and outwards towards the carriageway.
import type {ContactPage,SurfaceData} from './surface'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {BufferGeometry,Group,Mesh} from 'three'
import {onRoad} from './huashanAvenue'
import {priorBed} from './huashanSpurProfile'
import {parcelTurf} from './huashanParcelGrade'
import type {Place} from './huashanGate'
import type {Lot} from '../view/xiyuanWest'

type Lots=(pivot:P,label:string)=>Lot|undefined
type Write=(m:Lot,text:string,at:(u:number,v:number)=>P,ink:number,vertical?:boolean)=>void
const sin=.1553,cos=Math.sqrt(1-sin*sin)
const at=(u:number,v:number,y:number):P=>[-977.17-sin*u-cos*v,y,-353.18-cos*u+sin*v]
const blend=(t:number)=>Math.min(1,Math.max(0,t))
const component=(x:number,z:number)=>-sin*(x+977.17)-cos*(z+353.18)
const out=(x:number,z:number)=>-cos*(x+977.17)+sin*(z+353.18)
const cream=0xece7da,pink=0xd7ad9c,tile=0xe6c6bc,ash=0x7f827f,shadow=0x473b36,rail=0xb7bbbb
const raised=8.45
// parcelGrade raises the original bank *after* the broad terrain pass.
// Cut the same stair profile into that final lift. The heel of the upper
// landing and the road lie outside the cut. Keep the one existing stem
// in its original place and at its original depth in the planted bank.
function seatSouth(s:SurfaceData){
  const i=605*6,t=s.trees
  const follow=Math.abs(t[i]+971.2)<.02&&Math.abs(t[i+2]+341.6)<.02
  const before=follow?s.height(t[i],t[i+2]):0
  const {step,x:x0,z:z0}=s.shape
  for(let z=-356;z<=-334;z+=step)for(let x=-990;x<=-962;x+=step){
    const u=component(x,z),v=out(x,z)
    // End the bank cut just beyond the 9.22 m stair toe. The next
    // terrain sample is already shared by the outbound wheel track.
    const weight=blend((u+16.5)/3.1)*blend((-2.7-u)/2.4)*blend((v+13.25)/3.2)*blend((9.55-v)/.52)
    if(!weight)continue
    const k=(z-z0)/step*s.cols+(x-x0)/step
    if(s.wet[k>>3]&(1<<(k&7))||s.roads?.bridge(x,z))continue
    const cut=Math.max(0,s.height(x,z)-southSoil(v))
    if(cut>0)s.grid[k]-=Math.round(cut*100*weight)
  }
  if(follow)t[i+1]+=s.height(t[i],t[i+2])-before
}
// The turf exported with the parcel bend stops along an open diagonal
// above the coarse WSP terrain. Continue its exact 2 m triangle lattice
// over the south lawn. Shared vertices on unraised cells have a -9 mm lip.
function southLawn(s:SurfaceData,m:Lot){
  const drawn=new Set<string>()
  const key=(a:P,b:P,c:P)=>[a,b,c].map(p=>p[0]*1000+p[2]).sort().join('/')
  parcelTurf(s,(a,b,c)=>drawn.add(key(a,b,c)))
  const p=(x:number,z:number):P=>[x,s.height(x,z)-.009,z]
  const face=(a:P,b:P,c:P)=>{
    if(!drawn.has(key(a,b,c)))m.tri(a,b,c,0x7c824b,4)
  }
  for(let x=-986;x< -962;x+=2)for(let z=-356;z< -334;z+=2){
    face(p(x,z),p(x,z+2),p(x+2,z))
    face(p(x+2,z),p(x,z+2),p(x+2,z+2))
  }
  const hem=(a:P,b:P)=>{
    const foot=(p:P):P=>[p[0],p[1]-.82,p[2]]
    m.quad(a,b,foot(b),foot(a),0x756746,8)
  }
  for(let z=-356;z< -334;z+=2){
    hem(p(-986,z),p(-986,z+2))
    hem(p(-962,z+2),p(-962,z))
  }
  for(let x=-986;x< -962;x+=2){
    hem(p(x+2,-356),p(x,-356))
    hem(p(x,-334),p(x+2,-334))
  }
}
function southSoil(v:number){
  const slope=5.41+.394*(9.22-v)
  const walk=7.53+.49*blend((3.236-v)/3.952)
  const crest=8.02+2.19*blend((-v-2.39)/4.63)
  return v>3.236?Math.min(slope,7.53):v> -2.39?walk:crest
}
export function grade(x:number,z:number,h:number){
  if(x< -999||x> -958||z< -395||z> -333)return h
  const u=component(x,z),v=out(x,z)
  if(u<=-18||u>=39||v<=-16.5||v>11.88)return h
  const bank=blend((u+11.2)/6)*blend((39-u)/7)*blend((v+16.5)/4)*
    blend((10.87+blend((u-2)/9)-v)/(u>2?6.48:6.1))
  // Expose a full storey on the courtyard side. Uphill, the wall buries
  // the lower room and its first run of services disappears behind the bank.
  const depth=blend((v+4.1)/3.5+blend((3.7-u)/4.6))
  const target=raised-.11*blend((u-26)/7)
  if(u<2.25&&u> -18&&v> -16.5&&v<10.3){
    // The planted bank follows the two flights and continues up to the
    // side passage. The cut stays below the *low* edge of each nosing.
    const bed=southSoil(v)
    const top=blend((u+18)/5.86)*blend((2.25-u)/3.3)*blend((v+16.5)/6.125)
    const cut=blend((u+14.96)/2.8)*blend((-3.71-u)/1.85)
    const shoulder=blend((10.3-v)/3.62)
    const soil=h+Math.max(0,target-h)*bank*depth
    const lifted=soil+Math.max(0,bed-soil)*top*shoulder
    return lifted-Math.max(0,lifted-bed)*cut*blend((10.3-v)/.82)
  }
  return h+Math.max(0,target-h)*bank*depth
}

// The archived hsapron-streets-9 carries both directions of Huashan
// Road. The paired survey lines run along the two lanes, not the kerbs.
const axes=new WeakMap<SurfaceData,ReturnType<typeof onRoad>>()
function streetAxis(s:SurfaceData){
  let road=axes.get(s)
  if(!road){road=onRoad(s,'613986269.0');axes.set(s,road)}
  return road
}
// A local crown in the old grass cuts across the slab east of the
// bend. Use a single crossfall for the tyre strip, the archived slabs
// and their paint. Keep the section of each kerb above that bed.
function laneBed(road:ReturnType<typeof onRoad>,u:number,v:number,y:number,prior?:SurfaceData){
  const ease=(t:number)=>blend(t)**2*(3-2*blend(t))
  const same=ease((u-100)/3.2)*ease((122-u)/3.4)*ease((v+1.8)/1.68)*ease((3-v)/.92)
  if(!same)return y
  // The archived GLB already follows the spur's signed cut. Read
  // both ends of the crossfall in the same pre-cut survey frame.
  const [x,h,z]=road.at(u,-1.88)
  const bed=(prior?priorBed(prior,x,z):h)+(v+1.88)*.00125
  return y+(bed-y)*same
}
function runningLane(s:SurfaceData,place:Place){
  const road=streetAxis(s),faces:number[]=[]
  // At 126–132.5 the archived contact tapers to earth but the asphalt
  // stays 116 mm above it. Run out on its first full-height row.
  const ease=(v:number)=>{const t=blend(v);return t*t*(3-2*t)}
  // The return axis draws away by up to 7 m at the bend. Carry
  // both 4.1 m lanes to the shoulder, then meet the junction inlet.
  const cut=(u:number)=>-8.13-1.04*ease((u-66)/11)+.65*ease((u-121)/12)
  const row=(u:number):P[]=>{
    const left=cut(u)
    const right=2.024
    const result:P[]=[]
    for(let i=0;i<=16;i++){
      const v=left+(right-left)*i/16
      const [x,y,z]=road.at(u,v)
      const crown=.066+.05*ease((u-39+2.4*ease((-v-1.7)/4.7))/12)
      // Spread the centimetre grid's rounding over two metres on each
      // side of a wheel. Keep the median split and the lab stairs fixed.
      const bed=laneBed(road,u,v,y)
      const smooth=blend((u-66)/6)*blend((118-u)/6)
      const next=(d:number)=>laneBed(road,u+d,v,road.at(u+d,v)[1])
      const h=smooth?bed+smooth*((next(1)+next(-1)-2*bed)*.25+(next(2)+next(-2)-2*bed)/12):bed
      result.push([x,h+crown,z])
    }
    return result
  }
  const strip=(prev:P[],next:P[])=>{
    for(let k=0;k<next.length-1;k++)
      faces.push(...prev[k],...prev[k+1],...next[k+1],...prev[k],...next[k+1],...next[k])
  }
  // The two 66 mm activity-centre carriageways flank an open median.
  // Follow the inside kerb returns and leave the planting strip unfilled.
  const split=(u:number,far:boolean):P[]=>{
    const start=-3.12-2.61*blend(u/2.24)-1.492*blend((u-2.24)/4.61)
      -1.603*blend((u-6.85)/7.88)+.495*blend((u-30)/2.07)
    const a=far?start:-2,b=far?-2-2.89*blend((u-10)/4.68)+.63*blend((u-29.8)/2.29):2
    const h=.066*ease((u+.24)/1.49)
    return Array.from({length:9},(_,i)=>road.at(u,a+(b-a)*i/8,h))
  }
  for(const far of [false,true]){
    let prev=split(0,far)
    for(let i=1;i<=79;i++){
      const next=split(i*.5,far)
      strip(prev,next)
      prev=next
    }
  }
  let prev=row(39.5)
  for(let i=1;i<=186;i++){
    const next=row(39.5+i*.5)
    strip(prev,next)
    prev=next
  }
  place('hs2-lab-road',faces,true)
  // At the north bend the outside of the blacktop is not parallel to
  // the survey. The old inlet ends inside the kerb. Share the measured
  // edge of hsapron-streets-9, keeping the raised footway above it.
  const seam:number[]=[]
  const border=[
    [-994.083,-370.423],[-994.194,-371.027],[-994.305,-371.632],
    [-994.417,-372.240],[-994.528,-372.848],[-994.641,-373.458],
    [-994.753,-374.070],[-994.867,-374.683],[-994.981,-375.297]
  ]
  const edge=(i:number):P[]=>{
    const [x,z]=border[i]
    // The outer course is 64 mm above the local terrain, dropping
    // slightly towards the gutter. Keep the sidewalk step untouched.
    return [0,.285].map((d):P=>{
      const a=x+.002-d,b=z+.18*d
      return [a,s.height(a,b)+.064+.006*d,b]
    })
  }
  for(let i=1;i<border.length;i++){
    const [a,b]=edge(i-1),[c,d]=edge(i)
    seam.push(...b,...a,...c,...b,...c,...d)
  }
  // South flight: the tiled strip is above the blacktop, not part of
  // the lane. Bridge only the outer edge of the existing running slab.
  const walk=(u:number):P[]=>[2.024,2.36].map((v):P=>{
    const [x,y,z]=road.at(u,v)
    return [x,laneBed(road,u,v,y)+.183,z]
  })
  for(let i=0;i<16;i++){
    const [a,b]=walk(106+i*.25),[c,d]=walk(106.25+i*.25)
    seam.push(...a,...b,...d,...a,...d,...c)
  }
  place('hs2-lab-kerb-toe',seam,true)
}
// Across the activity-centre junction the last row of the archived
// asphalt ends obliquely over coarse turf. Keep its surveyed plan line.
// Carry the 66 mm crown out to grade without changing the lane width.
function activityJoint(s:SurfaceData,lot:Lots,place?:Place){
  const m=lot([-916,2.2,-258],'活动中心路口 · 斜接缝')
  const deck:number[]=[]
  const p=(i:number,d:number):P=>{
    const x=-919.051+5.775*i/14,z=-258.948+1.195*i/14+d
    const t=blend(d/1.52),edge=blend((i-14)/3),heel=blend((-d-1.52)/1.52)
    return [x,s.height(x,z)+.066*(1-t*t*(3-2*t))*(1-edge*edge*(3-2*edge))*(1-heel*heel*(3-2*heel)),z]
  }
  const close=(a:P,b:P)=>{
    const foot=(q:P):P=>[q[0],q[1]-.62,q[2]]
    m?.quad(a,b,foot(b),foot(a),0x837e71,104)
  }
  for(let i=0;i<17;i++){
    for(let j=-16;j<8;j++){
      const a=p(i,j*.19),b=p(i,(j+1)*.19),c=p(i+1,(j+1)*.19),d=p(i+1,j*.19)
      deck.push(...a,...b,...c,...a,...c,...d)
      // Stop precisely on the archived edge. The inner rows are for
      // wheel contact only, the stone kerb remains untouched.
      if(j<0||i>=14)continue
      m?.quad(a,b,c,d,0x797b77,5)
      if(i===0)close(a,b)
      if(i===13)close(c,d)
      if(j===7)close(b,c)
    }
  }
  place?.('hs2-lab-joint',deck,true)
}
export function pavement(s:SurfaceData,x:number,z:number){
  if(x< -1083||x> -905||z< -441||z> -247)return
  const {s:u,t:v}=streetAxis(s).project(x,z)
  // The stone path from the kerb to the first landing crosses the cut
  // for the south stair. The old soil is up to 28 cm below the path.
  // Use only the measured landing and its matching paving, not the bank.
  const [centre,lip,,,level]=stairLine[0]
  // The paving overlaps the asphalt. Give it only the outer 12 cm
  // of the slab at the kerb so the through lane keeps its crossfall.
  if(v>1.9&&Math.abs(component(x,z)-centre)<.823&&out(x,z)>stairLine[1][1]-.3&&out(x,z)<lip+2){
    const path=s.levels(x,z).find(q=>Math.abs(q.y-level)<.035&&
      (q.id.startsWith('surface.hsreal-lower-paving.')||q.id.startsWith('surface.hs2-lab-stair-deck.')))
    if(path)return path.y
  }
  if(u>266.39||v< -9.67||v>2.65)return
  const hits=s.levels(x,z)
  const joint=hits.find(q=>q.id.startsWith('surface.hs2-lab-joint-'))
  const lane=hits.find(q=>q.id.startsWith('surface.hs2-lab-road-'))
  if(joint&&lane)return Math.max(joint.y,lane.y)
  if(joint)return joint.y
  if(lane)return lane.y
  const toe=hits.find(q=>q.id.startsWith('surface.hs2-lab-kerb-toe.'))
  if(toe)return toe.y
  // levels() coalesces surfaces closer than 5 mm. South of the white
  // crossing pole the pre-existing plate then owns the same crown.
  if(u>=36&&u<=133&&v>=-9.17&&v<=2.024){
    // At the last metre the inlet and the lane coincide. When the
    // lane has coalesced, do not climb the upper sidewalk plate.
    if(u>130){
      const inlet=hits.find(q=>q.id.startsWith('surface.xiyuan-junction-hill14-inlet.'))
      if(inlet&&Math.abs(inlet.y-s.height(x,z)-.116)<.008)return inlet.y
    }
    const base=s.height(x,z)
    // A second, lower plate of the planted verge passes below the
    // airborne survey strip at the turn. Use the asphalt at +116 mm.
    const skin=hits.filter(q=>q.id.startsWith('surface.hsreal-lower-paving.')&&q.y>=base-.003&&q.y<base+.176)
    if(skin.length)return skin.reduce((a,b)=>Math.abs(a.y-base-.116)<Math.abs(b.y-base-.116)?a:b).y
  }
  // The old margin function lost the last wheel before the painted
  // shoulder although an intact contact and its matching surface remain.
  if(u>=125.9){
    const bend=hits.find(q=>/^surface\.xiyuan-junction-hill14-([0-3]|inlet)\./.test(q.id))
    if(bend)return bend.y
    if(u>=137&&v> -7.48&&v<2.45){
      const bed=s.height(x,z)
      return hits.find(q=>q.id.startsWith('surface.hsreal-lower-paving.')&&q.y>bed+.026&&q.y<bed+.265)?.y
    }
  }
}
// hsapron-streets-9 and hsreal-lower-paving were measured against
// the same original road bed. Transfer their offsets just once.
function slabShift(grade:WestGrade,x:number,z:number){
  if(x< -1016||x> -934||z< -396||z> -280)return 0
  const s=grade.surface,road=streetAxis(s),{s:u,t:v}=road.project(x,z)
  if(u<58||u>154||v< -11.6||v>4.5)return 0
  const w=Math.min(blend((u-58)/6),blend((154-u)/6),blend((11.6+v)/2),blend((4.5-v)/1.5))
  return w*(laneBed(road,u,v,priorBed(s,x,z),s)-grade.survey.height(x,z))
}
export function contact(row:ContactPage,p:Float32Array,grade:WestGrade){
  if(row.kind!=='hsreal-lower-paving')return
  for(let i=0;i<p.length;i+=3)p[i+1]+=slabShift(grade,p[i],p[i+2])
}
// The red brick edging at the lower service entrance extends over
// the yellow lane paint. Return only that buried end below the asphalt.
const seated=new WeakSet<BufferGeometry>()
export function meshes(root:Group,grade:WestGrade){
  const s=grade.surface
  root.traverse(o=>{
    // The narrow tile returns on the median share the same contact
    // and must keep their authored kerb height through the grade change.
    const road=o.name==='hsapron-streets-9'||o.name==='hsmosaic-streets-18'
    if(!road&&o.name!=='hscourts-entries-mesh')return
    const g=(o as Mesh).geometry
    if(!g||seated.has(g))return
    seated.add(g)
    const p=g.getAttribute('position')
    if(!p)return
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if(road){
        let dy=slabShift(grade,x,z)
        // Only the original bitumen beneath the parcel crossing is
        // covered by the newer ramp. Preserve its kerbs and paint.
        if(o.name==='hsapron-streets-9'&&x> -970&&x< -963&&z> -303&&z< -297){
          const c=g.getAttribute('color')
          if(c&&c.getX(i)<.12&&c.getY(i)<.12&&c.getZ(i)<.12){
            const {s:u,t:v}=streetAxis(s).project(x,z)
            dy-=.024*blend((u-66)/1.3)*blend((71.6-u)/1.2)*blend((v+9.5)/.8)*blend((-6.65-v)/.75)
          }
        }
        if(dy)p.setY(i,y+dy)
        continue
      }
      if(x< -993||x> -978||z< -332||z> -313||y<4.9||y>6.1)continue
      const {s:u,t:v}=streetAxis(s).project(x,z)
      if(u<88||u>104||v< -9.66||v> -5.9)continue
      const h=s.height(x,z)
      if(y<h||y>h+.38)continue
      const t=blend((v+9.66)/1.744)
      p.setY(i,y-Math.max(0,y-h-.106)*t*t*(3-2*t))
    }
    p.needsUpdate=true
    g.computeBoundingBox();g.computeBoundingSphere()
  })
}

// These are existing forest instances, with the same tree identities.
const boles=[
  [-986.70,-356.30,5.16,11.89,0],[-987.07,-366.91,5.53,11.52,1],
  [-989.60,-373.20,4.81,13.36,0],
  [-971.2,-341.6,5.70,11.40,1]
]
export function tree(x:number,z:number):[number,number,number,number,number,number]|undefined{
  // 12:19. Keep the large crown on the bench, clear of both foot trees.
  if(Math.hypot(x+993.8,z+382)<.034)return [-991.5,-382.5,6.76,14.05,0,-.095]
  if(Math.hypot(x+989.7,z+395.7)<.034)return [-989.7,-395.7,4.97,12.53,1,2.035]
  if(x< -995||x> -970||z< -383||z> -340)return
  for(const [a,b,r,h,c] of boles)if(Math.abs(x-a)+Math.abs(z-b)<.035)return [x,z,r,h,c,a===-987.07?0:-.045]
}
export function paint(s:SurfaceData,heights:Map<number,number>){
  for(const i of [544,545,605,607,4662,8633,12194,12258]){
    const x=s.trees[6*i],z=s.trees[6*i+2]
    if(x> -997&&x< -966&&z> -411&&z< -340)heights.set(i,1.16+.031*(i%4))
  }
}

// Keep the original shell, turn the old repeating blue panes and bands
// back to the jamb on these three faces. No changes on the inner court.
export function drape(_s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  const r=q*32768
  if(ox-r> -963||ox+r< -988||oz-r> -340||oz+r< -392||band>1)return
  for(let k=0,j=0;k<p.length;k+=9,j+=12){
    const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
    // The bare earth beside the stair was exported as a building finish.
    // Use the same terrain transfer as the grassy bank sharing its vertices.
    if(band===0&&rgb===0xaa947a&&ink[j+3]===0){
      for(let i=0;i<3;i++){
        const a=k+i*3,b=j+i*4
        const x=ox+q*p[a],z=oz+q*p[a+2]
        if(x< -987||x> -975||z< -351||z> -340||oy+q*p[a+1]>7.6)continue
        // The two banks used different base heights at the common seam.
        if(Math.hypot(x+986.2,z+346.1)<.022||Math.hypot(x+985.4,z+343.6)<.022)
          p[a+1]-=Math.round(.421/q)
        ink[b]=153;ink[b+1]=183;ink[b+2]=97;ink[b+3]=4
      }
      continue
    }
    if(ink[j+3]!==6&&rgb!==0xb1bab7&&rgb!==0xe2ddd0&&rgb!==0xdfd2be&&rgb!==0x8d867a&&rgb!==0xd8bc99)continue
    const x=ox+q*(p[k]+p[k+3]+p[k+6])/3,z=oz+q*(p[k+2]+p[k+5]+p[k+8])/3
    const u=component(x,z),v=out(x,z),y=oy+q*(p[k+1]+p[k+4]+p[k+7])/3
    if(u< -.35||u>35.93||v>2||v< -12.66||y<6.39||y>24.97)continue
    const end=u<.35||u>35.23
    if(!end&&v< -1.02)continue
    const colour=rgb===0xd8bc99?0xb67e73:0xa87667
    for(let i=0;i<3;i++){
      const b=j+4*i
      ink[b]=colour>>16;ink[b+1]=colour>>8&255;ink[b+2]=colour&255;ink[b+3]=106
    }
  }
}

type Wall=(u:number,y:number,d:number)=>P
const west=(d:number):Wall=>(u,y,t)=>at(u,d+t,y)
const south:Wall=(u,y,t)=>at(-.275-t,-u,y)
const north:Wall=(u,y,t)=>at(35.88+t,-u,y)
function panel(m:Lot,w:Wall,a:number,b:number,l:number,h:number,d:number,c:number,k=105){
  m.quad(w(a,l,d),w(b,l,d),w(b,h,d),w(a,h,d),c,k)
}
function beam(m:Lot,w:Wall,a:number,b:number,y:number,d:number,width:number,height:number,c:number){
  m.beam(w(a,y,d),w(b,y,d),width,height,c)
}
function pipe(m:Lot,w:Wall,u:number,bottom:number,top:number,d:number,r:number,c:number){
  m.pipe(w(u,bottom,d),w(u,top,d),r,c,7)
  for(let h=bottom+.8;h<top-.1;h+=2.27){
    m.pipe(w(u,h,d),w(u,h+.036,d),r+.012,0x8a8884,7)
    m.pipe(w(u,h,.018),w(u,h,d),.014,ash,5)
  }
}
function unit(m:Lot,w:Wall,u:number,y:number,d:number,endView=false){
  beam(m,w,u-.447,u+.447,y,d+.214,.412,.563,0xdcd9c9)
  panel(m,w,u+.158,u+.383,y-.158,y+.171,d+.424,0xb3b3a8)
  panel(m,w,u+.197,u+.346,y+.085,y+.124,d+.428,0x6b7d80)
  if(endView){
    for(let i=0;i<12;i++)panel(m,w,u-.364+i*.032,u-.355+i*.032,y-.163,y+.182,d+.423,0x9b9d96)
  }else{
    m.pipe(w(u-.126,y,d+.414),w(u-.126,y,d+.446),.237,0xe5e3d6,12,true)
    m.pipe(w(u-.126,y,d+.446),w(u-.126,y,d+.451),.211,0x384144,12,true)
    for(let i=-3;i<=3;i++){
      const t=i*.051,a=Math.sqrt(.21*.21-t*t)
      panel(m,w,u-.126-a,u-.126+a,y+t-.005,y+t+.005,d+.455,0x999d97)
    }
  }
  for(const s of [u-.308,u+.304]){
    m.pipe(w(s,y-.308,d+.39),w(s,y-.308,d),.021,ash,5)
    m.pipe(w(s,y-.69,d),w(s,y-.313,d+.33),.018,ash,5)
  }
}
function bays(m:Lot,w:Wall,start:number,end:number,n:number){
  const pitch=(end-start)/n
  panel(m,w,start,end,5.9,24.82,0,pink,106)
  const northBays=start>20
  beam(m,w,start,end,13.84,.31,.77,.21,cream)
  beam(m,w,start,end,24.77,.225,.596,.21,cream)
  for(let i=0;i<n;i++){
    const a=start+pitch*i,b=a+pitch
    beam(m,w,a+.018,a+.25,11.09,.07,.179,5.62,0xb7786c)
    // 12:16.5–12:17.5. Four bays of green glazing below the tiled
    // gallery, with a visible tapered bearing under each white pier.
    if(northBays){
      const brace=(u:number)=>{
        const tip=(t:number,h:number)=>w(u+t,h,.665)
        const heel=(t:number,h:number)=>w(u+t,h,.066)
        for(const d of [-.098,.098])
          m.tri(heel(d,13.255),heel(d,13.747),tip(d,13.747),cream,106)
        m.quad(heel(-.098,13.255),heel(.098,13.255),tip(.098,13.747),tip(-.098,13.747),0xb9b6a9,106)
      }
      brace(a+.13)
      if(i===n-1)brace(b-.13)
      if(i===1||i===2){
        pipe(m,w,a+.16,8.71,13.31,.201,.036,0xa6a397)
        m.pipe(w(a+.16,13.31,.201),w(a+.107,13.48,.145),.037,0xc0bcb2,7)
        m.pipe(w(a+.107,13.48,.145),w(a-.091,13.48,.076),.037,0xc0bcb2,7)
        // f1472–1475. The two low condensers have a return into the
        // transom jamb. The blue riser is on the side nearest the tower.
        const conduit=[w(a+.323,10.50,.313),w(a+.281,10.75,.279),
          w(a+.28,12.61,.22),w(a+.22,12.795,.215),
          w(a+.092,12.908,.204),w(a-.079,12.942,.078)]
        for(let j=1;j<conduit.length;j++)
          m.pipe(conduit[j-1],conduit[j],.026,0xd4d1c2,7)
        if(i===1)pipe(m,w,a+.078,8.235,12.918,.211,.023,0x507295)
      }
    }
    const shade=northBays?[0x416d4d,0x426949,0x35573e,0x719365]:[0x325748,0x37594b,0x395948,0x546963]
    for(let j=0;j<4;j++){
      const lo=11.17+j*3.504,hi=lo+2.24
      const l=a+(j?.415:.24),r=b-(j?.415:.085)
      const panes=j&&northBays?3:4,k=(r-l)/panes
      panel(m,w,l-.065,r+.065,lo-.077,hi+.08,.033,shadow)
      for(let win=0;win<panes;win++){
        const d=l+k*win
        panel(m,w,d,d+k-.028,lo,hi,.056,j?[0x344544,0x263c39,0x39504b,0x273c39][(win+i+j)%4]:shade[(i*3+win)%4])
        if(!j&&northBays){
          // Four sliding lights under two wider, dark fanlights.
          if(win===1||win===2)
            panel(m,w,d+.048,d+k-.035,lo+.034,hi-.89,.064,win===1?0x263d35:0x233832)
          if(i===3&&win===0)
            for(let n=0;n<5;n++)panel(m,w,d+.08+n*.134,d+.095+n*.134,lo,hi-.468,.085,0x969888)
          panel(m,w,d,d+(win===2?.092:.043),lo,hi-.468,.078,0xd3d1c4)
        }else panel(m,w,d,d+.043,lo,hi,.078,0xe2dfd0)
      }
      if(!j&&northBays){
        const centre=(l+r)*.5
        panel(m,w,l,r,hi-.456,hi-.018,.069,0x222f2c)
        for(const u of [l,centre])panel(m,w,u,u+.043,hi-.468,hi,.078,0xaaa99f)
      }
      for(const y of [lo,hi-.468,hi])panel(m,w,l,r,y-.026,y+.026,.079,0xd3d6cb)
      panel(m,w,r-.049,r,lo,hi,.082,cream)
      beam(m,w,l-.03,r+.036,lo-.052,.087,.219,.092,j?cream:0xc0b6a6)
      if(j){
        beam(m,w,a,b,hi+.155,.157,.429,.325,cream)
        beam(m,w,a-.008,a+.347,(hi+lo)/2-.23,.158,.4,3.232,cream)
        if(i===n-1)beam(m,w,b-.35,b,(hi+lo)/2-.23,.158,.4,3.232,cream)
        beam(m,w,a,b,lo-.412,.068,.258,.652,0xaf786a)
        // Narrow louvres between the two tiled gallery bands. Only
        // the first row above the projecting lintel is clear of foliage.
        if(northBays&&j===1){
          panel(m,w,l,r,hi+.328,hi+.509,.055,0x323834)
          for(const h of [.37,.421,.472])panel(m,w,l,r,hi+h,hi+h+.016,.07,0x919087)
          panel(m,w,(l+r)/2-.015,(l+r)/2+.015,hi+.328,hi+.509,.078,cream)
        }
      }
    }
    if(northBays){
      if(i===1||i===2){
        unit(m,w,a+.774,10.523,.047,true)
        m.pipe(w(a+.344,10.504,.298),w(a+.178,10.161,.172),.028,0xc4c6b7,6)
      }
      if(i===0||i===2)unit(m,w,a+pitch*.64,14.869,.11,true)
    }else if(w===south){
      // Barred basement windows stop short of the high side landing.
      if(i<2){
        const l=a+.47,r=b-.42
        panel(m,w,l,r,8.742,9.915,.051,0x253934)
        for(let j=0;j<=20;j++)panel(m,w,l+j*(r-l)/20,l+.026+j*(r-l)/20,8.73,9.94,.103,0x97978a)
        for(const h of [8.733,9.317,9.935])beam(m,w,l,r,h,.11,.069,.041,0x9b9c91)
      }
      if(i===0||i===2)unit(m,w,a+pitch*.43,11.515,.125)
    }else if(i!==2){
      unit(m,w,b-.811,10.213,.047)
      m.pipe(w(b-.355,10.194,.298),w(b-.178,9.851,.172),.028,0xc4c6b7,6)
    }
  }
  pipe(m,w,start+.421,7.69,13.723,.193,.054,0xc3c4be)
  m.pipe(w(start+.421,9.36,.193),w(end-.434,9.36,.193),.039,0xb8b0a3,7)
}

// The two stacks are different. The 45 marker is below the narrow slots,
// to the north of the open cage. The south stack carries surface trunking.
function tower(m:Lot,write?:Write){
  const flank=west(.231),vent=west(1.86),well=west(1.747),ret=west(-.232)
  panel(m,flank,-.28,10.42,5.94,24.86,0,0xe0b7b0,106)
  panel(m,vent,14.23,18.49,6.38,25.044,0,tile,106)
  panel(m,ret,18.4,21.93,6.05,24.84,0,0xd9b0a0,106)
  for(const [u,d0,d1] of [[-.275,.231,.31],[10.45,.22,1.757],[14.23,1.74,1.85],[18.49,-.24,1.86],[21.94,-.235,1.637]]){
    m.quad(at(u,d0,6.09),at(u,d1,6.09),at(u,d1,24.87),at(u,d0,24.87),0xc18b82,106)
  }
  beam(m,vent,14.19,18.524,25.06,.018,.404,.098,cream)
  beam(m,flank,-.323,10.47,24.86,.007,.32,.147,cream)
  // F1468–70. The three visible slots are about 2.16 m across,
  // with a 3.3 m pitch. Keep the last one below the existing parapet.
  for(const h of [14.89,18.19,21.49,24.298]){
    const a=15.412,b=17.572
    panel(m,vent,a,b,h,h+.471,.014,0x3d4342)
    for(let i=1;i<6;i++)panel(m,vent,a,b,h+.079*i,h+.079*i+.022,.036,0x858580)
    // f1469–1472. A pale divider splits the two banks of louvres.
    // The small dark return to the left stops below the top of the slot.
    const centre=(a+b)/2
    panel(m,vent,centre-.023,centre+.023,h,h+.471,.055,0xc4c3b7)
    panel(m,vent,b+.054,b+.234,h+.02,h+.211,.025,0x393836)
    beam(m,vent,a-.024,b+.024,h-.021,.062,.141,.039,0xb0a193)
    beam(m,vent,a-.044,b+.074,h+.486,.139,.32,.068,0xc9b8a8)
  }
  for(const h of [13.431,16.95,20.469,23.988]){
    panel(m,flank,.88,7.98,h-.71,h-.043,.017,0x203035)
    for(let i=1;i<7;i++)panel(m,flank,.88+i*1.014,.918+i*1.014,h-.71,h-.043,.043,0x596265)
    unit(m,flank,5.34,h-.753,.115)
    unit(m,flank,3.71,h-.753,.115)
    m.pipe(flank(4.795,h-.68,.137),flank(4.795,h-.485,.137),.018,0xb5b3aa,6)
    if(h<23)unit(m,flank,1.4,h-1.003,.044)
  }
  // Lower runs and the two insulated verticals at the service well.
  pipe(m,flank,3.08,8.071,11.418,.195,.034,0x537da5)
  pipe(m,well,10.88,8.075,11.022,.173,.039,0xdcdbd2)
  for(const [s,d,r,c] of [[.203,.147,.066,ash],[2.77,.175,.031,ash],[4.607,.164,.051,ash],
    [5.86,.103,.023,0x594c45],[6.105,.145,.036,ash],[8.36,.171,.051,0x537ca4],[9.131,.171,.034,0xb1b0a9]]){
    pipe(m,flank,s,8.21,s===8.36?12.354:22.99,d,r,c)
  }
  m.pipe(flank(8.36,12.36,.17),flank(8.36,12.36,0),.058,0x6787ad,7)
  panel(m,well,10.44,14.245,7.9,10.63,0,tile,106)
  // F1469–71. The dark cage stops below the tiled sill. The upper
  // window and its four sliding lights sit behind the side returns.
  panel(m,well,10.45,14.233,10.63,13.92,0,0x182522)
  panel(m,well,10.45,14.233,13.92,24.76,0,0xc9d0c8,106)
  for(let j=0;j<4;j++){
    const h=10.63+j*3.5
    const lo=j?h+.56:h+.49,hi=j?h+1.82:h+2.823
    panel(m,well,11.18,13.637,lo,hi,.012,j?0x1e7167:0x284a3e)
    if(j){
      panel(m,well,11.18,13.637,hi-.209,hi,.024,0x1a4043)
      for(let i=0;i<=4;i++){
        const u=11.18+i*.61425
        panel(m,well,u-.018,u+.018,lo,hi-(i%2?.21:0),.045,cream)
      }
      for(const y of [lo,hi-.21,hi])panel(m,well,11.16,13.654,y-.018,y+.018,.049,cream)
    }
    beam(m,well,10.492,14.241,h+.192,.111,.362,.174,0x47514a)
  }
  for(let u=10.525;u<14.21;u+=.153){
    panel(m,well,u,u+.019,10.901,13.737,.182,0x68746a)
    m.pipe(well(u,13.737,.182),well(u,13.938,.45),.011,0x727a78,5)
  }
  for(const h of [10.91,12.51,13.54,13.737])
    panel(m,well,10.465,14.225,h,h+.024,.186,0x657067)
  beam(m,well,10.465,14.225,13.938,.45,.031,.033,0x737976)
  for(const x of [10.47,12.361,14.21])pipe(m,well,x,10.4,13.746,.188,.038,0x6a7672)
  pipe(m,well,10.73,14.84,24.83,.175,.127,0xb3b8b4)
  m.pipe(well(10.73,14.84,.175),well(10.73,14.64,.018),.127,0xb3b8b4,8)
  for(const u of [10.65,11.31,11.97,12.63,13.29,13.95])
    m.pipe(well(u,17.223,.022),well(u,17.223,1.25),.016,0x487077,5)
  for(const d of [.22,.56,.9,1.24])
    m.pipe(well(10.488,17.223,d),well(14.199,17.223,d),.015,0x497073,5)
  // The two units at the cage share a sill. The left fan is 0.47 m
  // above the end-on unit beside the blue riser.
  unit(m,well,13.414,11.006,.179)
  unit(m,well,11.05,11.006,.179,true)
  const drain=[well(10.68,10.83,.488),well(10.61,10.51,.39),well(10.48,10.44,.224),well(10.46,10.57,.035)]
  for(let j=1;j<drain.length;j++)m.pipe(drain[j-1],drain[j],.023,0xdad9cd,6)
  for(const x of [14.991,17.04,18.019])unit(m,vent,x,10.536,.139,true)
  pipe(m,vent,15.62,8.064,12.924,.172,.043,0x4779a5)
  m.pipe(vent(15.62,12.924,.172),vent(15.62,12.924,0),.043,0x4779a5,7)
  for(const u of [13.68,17.03]){
    const w=u<14?well:vent
    const run=[w(u,u<14?11.08:10.68,.32),w(u-.082,11.324,.209),w(u-.118,11.602,.117),w(u-.206,11.646,.016)]
    for(let j=1;j<run.length;j++)m.pipe(run[j-1],run[j],.028,0xddd9ce,7)
  }
  panel(m,ret,18.5,21.839,11.08,12.82,.04,0x324d41)
  for(let i=0;i<24;i++)panel(m,ret,18.532+i*.138,18.551+i*.138,11.08,12.82,.113,0xc5cbbb)
  beam(m,ret,18.41,21.93,12.92,.815,1.691,.085,0x8ea890)
  for(const x of [18.42,21.91])m.pipe(ret(x,12.877,1.56),ret(x,12.06,.16),.031,ash,7)
  unit(m,flank,1.317,10.135,.132,true)
  pipe(m,ret,21.21,8.05,24.623,.09,.051,0xd0c7b2)
  m.pipe(vent(16.47,13.104,.045),vent(16.47,13.104,.079),.298,0x456d93,20,true)
  write?.(m,'45',(a,b)=>vent(16.593-a*.254,13.265-b*.323,.091),0xf8f6f0)
}

// 12:08.5–12:12. The clear span between the two rails measures 1.49
// and 1.52 m at opposite ends. The first pair of runs is collinear;
// the head turns about 49 degrees towards the side of the laboratory.
// A station is [u,v,transverse u,transverse v,level,risers since previous].
// The two short landings are horizontal. The long connecting walk gains
// about half a metre. The actual count of obscured risers is estimated.
const stairLine=[
  [-6.62,10.073,.939,.161,5.833,0],
  [-6.62,9.22,.936,-.352,5.833,0],
  [-8.453,4.351,.936,-.352,7.91,13],
  [-8.873,3.236,.936,-.352,7.91,0],
  [-10.36,-.716,.936,-.352,8.407,0],
  [-10.642,-1.499,1,.052,8.407,0],
  [-10.197,-2.39,.894,.448,8.407,0],
  [-7.877,-7.02,.894,.448,10.602,14],
  [-7.318,-8.096,.538,.851,10.602,0],
  [-6.138,-8.39,0,1,10.602,0],
  [-3.951,-8.39,0,1.57,10.602,0],
  [-.266,-8.39,0,1.57,10.602,0]
] as const
function stair(s:SurfaceData,m:Lot|undefined,place?:Place){
  const deck:number[]=[],wall:number[]=[]
  const face=(a:P,b:P,c:P,d:P)=>wall.push(...a,...b,...c,...a,...c,...d)
  const down=([x,,z]:P):P=>[x,Math.min(s.height(x,z)-.22,5.46),z]
  for(let i=1;i<stairLine.length;i++){
    const a=stairLine[i-1],b=stairLine[i]
    const length=Math.hypot(a[0]-b[0],a[1]-b[1]),n=b[5]||Math.ceil(length/.607)
    const atT=(t:number,d:number,y:number)=>{
      const u=(1-t)*(a[0]+a[2]*d)+t*(b[0]+b[2]*d)
      const v=(1-t)*(a[1]+a[3]*d)+t*(b[1]+b[3]*d)
      return at(u,v,y)
    }
    const level=(t:number)=>a[4]+(b[4]-a[4])*t
    for(let j=0;j<n;j++){
      const t0=j/n,t1=(j+1)/n
      const y=level(t1),h=b[5]?y:level(t0)
      // A stone chamfer is part of the tread. Keep the same leading
      // edge under the foot and on the white front strip.
      const nose=b[5]?.047:0,top=t0+nose/length
      const l=atT(t0,-.823,h-nose),r=atT(t0,.823,h-nose),p=atT(t1,.823,y),q=atT(t1,-.823,y)
      const a=atT(top,-.823,h),b1=atT(top,.823,h)
      deck.push(...a,...q,...p,...a,...p,...b1)
      m?.quad(a,b1,p,q,j%2?0xa19b90:0xa6a196,107)
      if(nose){
        const l0=atT(t0,-.823,level(t0)),r0=atT(t0,.823,level(t0))
        m?.quad(l0,r0,r,l,0x736e66,104)
        deck.push(...l,...a,...b1,...l,...b1,...r)
        m?.quad(l,r,b1,a,0xc7c0b0,105)
        m?.tri(l,a,q,0x797871,104)
        m?.tri(r,p,b1,0x797871,104)
      }
      for(const [x,z] of [[l,q],[p,r]]){
        const base=down(x),foot=down(z)
        m?.quad(x,z,foot,base,0x797871,104)
        face(x,z,foot,base)
      }
      if(i===1&&j===0)m?.quad(l,r,down(r),down(l),0x807c72,104)
      if(i===stairLine.length-1&&j===n-1){
        m?.quad(p,q,down(q),down(p),0x847968,104)
        face(p,q,down(q),down(p))
      }
    }
    if(i===1)continue
    // The photographs show five narrow tubes below the continuous
    // polished handrail, with four to five posts along each flight.
    for(const d of [-.754,.754]){
      const post=(t:number,h:number)=>atT(t,d,level(t)+h)
      const n=Math.ceil(length/1.63)
      for(let j=i===2?0:1;j<=n;j++){
        const t=j/n
        m?.pipe(post(t,-.044),post(t,1.017),.026,rail,7,true)
        m?.pipe(post(t,-.026),post(t,.054),.038,ash,7,true)
      }
      for(const h of [.144,.311,.48,.647,.814,1.017])
        m?.pipe(post(0,h),post(1,h),h>1?.035:.015,h>1?0xd5d6cf:rail,7,true)
      face(post(0,0),post(1,0),post(1,1.017),post(0,1.017))
    }
  }
  place?.('hs2-lab-stair-deck',deck,true)
  place?.('hs2-lab-stair-wall',wall)
}

// Match the stems between the tower and the second flight, then the
// pair beyond the street railing as the parking shelter opens at 12:23.
const grove=[
  [-981.59,-350.16,5.14,14.6,0],[-984.32,-361.74,6.51,15.7,0],
  // F1474–81. The thick white-painted trunk is downhill of the
  // slender stem that passes in front of the upper landing.
  [-991.75,-380.22,6.16,15.19,1],[-986.52,-385.74,5.56,13.69,0],
  [-995.06,-401.92,6.15,14.84,1],
  [-998.83,-411.16,7.85,16.27,1],[-993.01,-406.10,5.24,13.51,0],
  // Separate trunks visible at 12:20.5 on the upper bank, and at
  // 12:23 in the gap behind the rail (including the feather palm).
  [-989.02,-386.35,2.48,11.92,0],[-995.48,-411.52,3.21,10.96,5],
  [-1003.64,-416.24,5.51,11.84,0],
  // F1478–81. The dark trunk above the stair has its own painted foot
  // on the slope, behind the narrower tree at the lower landing.
  [-987.82,-389.35,4.47,13.32,0]
]
function base(s:SurfaceData,x:number,z:number){
  return Math.max(s.height(x,z),...s.levels(x,z).filter(q=>q.id.startsWith('surface.hsreal-east-steps.')||
    q.id.startsWith('surface.xiyuan-junction-hill14-crest')||q.id.startsWith('surface.hs2-rise45-slope')).map(q=>q.y))
}
export function crowns(s:SurfaceData,trees:{p:P;radius:number;h:number;code:number;white:number}[]){
  for(const [x,z,radius,h,code] of grove)trees.push({p:[x,base(s,x,z)-.076,z],radius,h,code,white:1.23})
}
function bolesInBank(s:SurfaceData,place:Place){
  const walls:number[]=[]
  for(const [x,z,r,h] of grove){
    const y=base(s,x,z),radius=Math.min(r*.036,h*.0162)
    const p=(i:number,d:number):P=>[x+radius*Math.cos(i*Math.PI/4),y+d,z+radius*Math.sin(i*Math.PI/4)]
    for(let i=0;i<8;i++)walls.push(...p(i,-.28),...p(i+1,-.28),...p(i+1,3.28),...p(i,-.28),...p(i+1,3.28),...p(i,3.28))
  }
  place('hs2-lab-grove-wall',walls)
}

export function build(s:SurfaceData,lot:Lots,place?:Place,write?:Write){
  if(place){seatSouth(s);bolesInBank(s,place);runningLane(s,place)}
  activityJoint(s,lot,place)
  const m=lot([-979,14,-364],'45 号楼 · 实验室、百叶塔及设备井')
  if(m){
    m.finishKind=105
    southLawn(s,m)
    tower(m,write)
    bays(m,south,-.29,12.68,3)
    bays(m,west(1.646),21.93,35.883,4)
    bays(m,north,-1.645,10.735,3)
  }
  stair(s,m,place)
}
