// SPDX-License-Identifier: MIT
// Huanghe West Road and Yangzijiang Road. The 04:19–04:23.5 sequence
// shows three flights, two rests, a left rail and a planted right cheek.
// Runs, stone module and the bronze profile are estimates from the film.
// The old school (HS-031) supplies the 19-bay grid and the 4.31 m sill.
import type {ContactPage,SurfaceData} from './surface'
import type {RoadRefinement} from './roadRefinement'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {Place} from './huashanGate'
import type {Lot} from '../view/xiyuanWest'
import type {lakeParking} from './huashanParking'
import type {Group,Mesh,BufferGeometry} from 'three'

type Make=(pivot:P,label:string)=>Lot|undefined
type Write=(m:Lot,text:string,at:(u:number,v:number)=>P,ink:number,vertical?:boolean)=>void
type Frame=(u:number,d:number,h:number)=>P
const lerp=(a:number,b:number,r:number)=>a+(b-a)*r
const up=([x,y,z]:P,h:number):P=>[x,y+h,z]
const mix=(a:P,b:P,r:number):P=>[lerp(a[0],b[0],r),lerp(a[1],b[1],r),lerp(a[2],b[2],r)]
const slope=2.282/80.742,c=1/Math.hypot(1,slope),sn=slope*c
// u runs east along the long elevation. d is positive towards the door.
// This datum is on the old approach. The first riser is 1.27 m beyond it.
const A:Frame=(u,d,h)=>[-820.26+c*u+sn*d,h,-143.35+sn*u-c*d]
const door=5.673*c-35.633*sn,face=35.633*c+5.673*sn
// W04K, f0517–0526. Keep the window fit independent of the three
// flights, statue and display. Both end stones constrain the 15 m span.
const west=.142,first=1.27,foot=.227,upper=2.566,sill=4.31
const eastRail=west+15,bed=1.12,courtWest=-4.1,statueU=5.585,statueD=17.798
const noteU=16.601,noteD=3.75,roundU=2.56,roundD=22.41
const run=2.014,rest=3.946,end=first+run*3+rest*2,third=(upper-foot)/3,courtEnd=21.18
// The two rails are parallel. Their common bearing is just over two
// degrees off the normal to the entrance. Keep the clear width at 15 m.
const drift=(d:number)=>-.0369*Math.max(0,Math.min(end,d)-first)
const flight:Frame=(u,d,h)=>A(u+drift(d),d,h)
const westEdge=(d:number)=>lerp(west+drift(d),courtWest,Math.max(0,Math.min(1,(d-end)/(courtEnd-end))))
const frontRail=(x:number,y:number,z:number)=>x>=-816.64&&x<=-812.665&&
  y>4.15&&y<5.31&&z> -176.91&&z< -176.61
const noteBase=foot+third+.475
// F0520–0522. Intersect the three mid-height sight lines at the
// grass return. The near pole leaves the image by F0523.
const lampX=-804.862,lampZ=-140.603,lampY=.368
const lampShift:P=[lampX+817.545,lampY+1.466,lampZ+139.145]
const lampPoint=(x:number,y:number,z:number)=>x> -817.762&&x< -817.392&&
  z> -139.263&&z< -138.034&&y>=-1.493&&y<=4.632
// HS-031's west approach now runs under the old streetlight. Seat its
// 13 cm shaft on the strip between the landing edge and road 884012014,
// retaining the measured longitude, arm span and height above the street.
const entryLampZ=.588
const entryLamp=(x:number,y:number,z:number)=>Math.abs(x+819.385)<.174&&
  z> -175.46&&z< -174.29&&y>1.19&&y<7.29
// Match the pillar footprints and four slab corners in plan. The
// registered entry fit moves the display shell west 2.14 and south .14
// before draping. Contacts can already be in either coordinate set.
const twoPorch=(x:number,z:number)=>x> -1162.67&&x< -1156.28&&z> -177.03&&z< -173.73&&(
  Math.abs(x+1162.626)<.033&&Math.abs(z+176.536)<.033||
  Math.abs(x+1162.44)<.033&&Math.abs(z+173.816)<.033||
  Math.abs(x+1156.54)<.033&&Math.abs(z+176.952)<.033||
  Math.abs(x+1156.35)<.033&&Math.abs(z+174.23)<.033||
  Math.abs(x+1161.845)<.22&&Math.abs(z+175.94)<.29||
  Math.abs(x+1157.237)<.22&&Math.abs(z+176.253)<.29)
const twoCanopy=(x:number,z:number)=>twoPorch(x,z)||twoPorch(x+2.14,z-.14)
const worksCanopy=(x:number,z:number)=>x> -1044.322&&x< -1037.78&&z> -177.746&&z< -174.014&&(
  Math.abs(x+1044.27)<.033&&Math.abs(z+176.774)<.033||
  Math.abs(x+1043.865)<.033&&Math.abs(z+174.077)<.033||
  Math.abs(x+1038.238)<.033&&Math.abs(z+177.681)<.033||
  Math.abs(x+1037.833)<.033&&Math.abs(z+174.983)<.033||
  Math.abs(x+1043.23)<.24&&Math.abs(z+174.821)<.31||
  Math.abs(x+1038.66)<.24&&Math.abs(z+175.511)<.31)

// Station u follows 613986267.0 west, d is positive on the activity
// centre side. Keep the measured 7.2 m running width and both crossfalls.
const heading=Math.atan2(8.84,39.62),cx=Math.cos(heading),sz=Math.sin(heading)
const B:Frame=(u,d,y)=>[-920.15-cx*u+sz*d,y,-151.87-sz*u-cx*d]
const station=(x:number,z:number)=>-(x+920.15)*cx-(z+151.87)*sz
const offset=(x:number,z:number)=>(x+920.15)*sz-(z+151.87)*cx
const clamp=(a:number)=>Math.max(0,Math.min(1,a))

// The west leg of the teaching block joins 693294862.0 on the
// surveyed 2 m grid.  The fine corrections here belonged to the old
// depressed grid at the T.  They are in centimetres, just like the
// base roadbed data.  Keep the neighbouring street's half of the seam.
const cornerAxis=(x:number)=>x<=-1202.92?-180.59-(x+1202.92)*14.32/53.99:
  x<=-1187.98?-182.96-(x+1187.98)*2.37/14.94:-182.96+(x+1187.98)*1.24/64.35
export function teachArea(x:number,z:number){
  return x> -1204.5&&x<=-1174&&z>=-189&&z<=-174
}
export function teachFine(x:number,z:number,old:number){
  if(x< -1204||x> -1176)return old
  const width=Math.abs(z-cornerAxis(x))
  return Math.round(old*clamp((width-4.18)/1.6))
}
// Cross sections in centimetres, westwards from the level approach
// at x=-1176.  Match the original crest then run out into the T at
// x=-1204.  The old north tree bank stays up behind the kerb.
const crest=[277,279,281,283,285,286,287,288,289,289,289,289,289,289,289]
function crossSection(x:number,z:number){
  const i=(-1176-x)*.5,j=Math.floor(i),h=lerp(crest[j],crest[j+1]??crest[j],i-j)
  return h+clamp(Math.min(i,10-i))*clamp((cornerAxis(x)-z)/3)
}
export function grade(x:number,z:number,old:number){
  if(x> -1176||x< -1204||z> -176||z< -186)return old
  const edge=cornerAxis(x)-z
  if(edge< -5.04||edge>4.9)return old
  return .01*crossSection(x,z)
}
// The last pavement edge falls inside a 2 m cell whose opposite
// vertex holds up the banyans. Trim just the 50 cm subdivisions
// between the kerb and the lane, leaving that high corner in place.
export function teachRim(data:SurfaceData,detail:RoadRefinement,changes:[number,number,number][]){
  const {cols,shape}=data,stride=(cols-1)*4+1
  const used=new Map(changes.map(row=>[row[0],row]))
  for(let x=-1204;x<=-1176;x+=.5)for(let z=-187;z<=-176;z+=.5){
    const d=Math.abs(cornerAxis(x)-z)
    if(d>4.53)continue
    const a=(x-shape.x)/2,b=(z-shape.z)/2
    if(Number.isInteger(a)&&Number.isInteger(b))continue
    const k=(b*stride+a)*4
    const old=detail.offset(Math.floor(b)*cols+Math.floor(a),a%1,b%1)
    const bed=data.height(x,z)*100-old
    const trim=(crossSection(x,z)-bed)*clamp((4.53-d)/.39)
    const next=Math.abs(trim)<.84?0:Math.round(trim)
    const row=used.get(k)
    if(row)row[2]=next
    else if(next!==old)changes.push([k,old,next])
  }
  for(let i=changes.length-1;i>=0;i--)if(changes[i][1]===changes[i][2])changes.splice(i,1)
  changes.sort((a,b)=>a[0]-b[0])
}
const pitch=2.716,firstBay=7.526,stall=(n:number)=>firstBay+n*pitch
const crossfall=.008,centre=10.554
function bayLevel(s:SurfaceData,u:number){
  const [x,,z]=B(u,centre,0)
  return s.height(x,z)+.11
}
// The five consecutive vehicles and empty end bays are seen in 04:38.5.
// Each bay is a plane so all four wheel patches match its triangles.
export function parking(s:SurfaceData):ReturnType<typeof lakeParking>{
  const row=[
    ['fastback',1,0xb6acac,1.837,4.838,1.438,1.36,.7735],
    ['wagon',2,0xeaeae6,1.938,4.841,1.799,1.3605,.8025],
    ['wagon',3,0x85837d,1.938,4.841,1.799,1.3605,.8025],
    ['sedan',4,0x21242b,1.853,5.008,1.465,1.393,.7815],
    ['sedan',5,0x171a22,1.853,5.008,1.465,1.393,.7815]
  ] as const
  return row.map(([asset,k,color,width,length,height,axle,w])=>{
    const i=k+2
    const u=stall(i+.5),a=bayLevel(s,stall(i)),b=bayLevel(s,stall(i+1))
    const y=(a+b)/2,roll=(a-b)/pitch,[x,,z]=B(u,centre,y)
    const point=(f:number,r:number)=>B(u-r,centre+f,y+crossfall*f+roll*r-.15)
    const f=length*.478,r=width*.478,h=.88*height+.15,hull:number[]=[]
    const ring=[point(f,-r+.273),point(f,r-.273),point(f-.25,r),point(-f+.25,r),
      point(-f,r-.273),point(-f,-r+.273),point(-f+.25,-r),point(f-.25,-r)]
    for(let k=0;k<ring.length;k++){
      const l=ring[k],v=ring[(k+1)%ring.length]
      hull.push(...l,...v,...up(v,h),...l,...up(v,h),...up(l,h))
    }
    return {asset,x,y,z,color,width,length,axle,w,hull,yaw:-heading,tilt:Math.atan(crossfall),roll:Math.atan(roll)}
  })
}

// The generic east end of 693341414 crowds the kerb. Ease just its
// projecting corner back from the road. Preserve the existing entrance
// at z >= -146.9, the roof grid and the west end of the wing.
const inset=(x:number,z:number)=>x< -958.3||x> -938.52||z< -153.08||z>=-146.95?0:
  Math.min(3.4,(-146.95-z)*.63)*clamp((x+958.28)/17.15)

// Both 05:23 and 05:29 follow the parapet to the corner. The older
// massing placed two more full rows of workshops above the screen,
// and ran the six-storey rear teaching block right out to the kerb.
// Reuse two storeys, with a separate third storey on the south wing.
// The matched ribs in 05:27, 05:28 and 05:29 place the gate behind
// the footway and the windows six metres farther back than the survey.
const frontTwo=(x:number)=>-171.707-.06851*(x+1193.923)
const setTwo=6.03
const northTwo=(x:number)=>frontTwo(x)+setTwo
const isTwo=(x:number,z:number)=>x> -1195.14&&x< -1122.53&&z> -178.261&&z< -125.22
const moveTwo=(x:number,z:number)=>{
  const t=z-frontTwo(x)
  if(t< -1.78&&!(x> -1167.19&&x< -1156.5&&t> -3.91))return 0
  return setTwo*clamp((15.84-t)/13.15)
}
const recessTwo=(x:number,z:number)=>{
  const d=frontTwo(x)-z
  return x> -1184.47&&x< -1132.59&&d>.371&&d<1.61&&(x< -1164.81||x> -1150.4)?
    (d-.371)*.94:0
}
function eaves(x:number,y:number,z:number){
  if(y<10.16)return y
  if(x> -1176.21&&x< -1130.49&&z> -222.32&&z< -190.34)
    return 10.16+Math.min(.294,(y-10.16)*.032)
  if(isTwo(x,z))return Math.min(y,10.277+Math.max(0,Math.min(.368,(y-10.277)*.0185)))
  return y
}

// The long sill and the two triangles of the continuous front wall
// belong to different source cells. Trim both at the very same jamb.
const jambX=-971.084
function openHall(p:Float32Array){
  for(let k=0;k<p.length;k+=9){
    const x0=Math.min(p[k],p[k+3],p[k+6]),x1=Math.max(p[k],p[k+3],p[k+6])
    const z0=Math.min(p[k+2],p[k+5],p[k+8]),z1=Math.max(p[k+2],p[k+5],p[k+8])
    const low=Math.min(p[k+1],p[k+4],p[k+7])
    if(low>5.54)continue
    if(z0> -206.46&&z1< -206.12&&x0<jambX&&x1>jambX){
      for(let j=k;j<k+9;j+=3)p[j]=Math.max(jambX,p[j])
    }else if(z0> -206.46&&z1< -206.12&&x0> -977.55&&x1<=jambX||
      x0> -975.81&&x1< -975.39&&z0>=-218.17&&z1< -212.11||
      x0> -981.67&&x1<= -975.49&&z0> -212.49&&z1< -212.19){
      for(let j=k+1;j<k+9;j+=3)p[j]=p[j]>6?p[j]:5.619+.108*(p[j+1]-z0)+.034*(p[j]-low)
    }
  }
}

// Retain the lateral steps of 614119192, including both longitudinal
// rails. Only the short, crosswise barrier in front of the door goes.
export function contact(row:ContactPage,p:Float32Array){
  if(row.key==='surface.wall-urban_near.-26.-6'){
    for(let i=0;i<p.length;i+=3)
      if(entryLamp(p[i],p[i+1],p[i+2]))p[i+2]+=entryLampZ
    return
  }
  if(row.key==='surface.wall-urban_near.-26.-5'){
    for(let i=0;i<p.length;i+=3)if(lampPoint(p[i],p[i+1],p[i+2])){
      p[i]+=lampShift[0];p[i+1]+=lampShift[1]+(p[i+1]>4.31?.46:0);p[i+2]+=lampShift[2]
    }
    return
  }
  // Remove the two generic porch boxes, including the white pier
  // through the centre of the real door, but retain both signed stairs.
  if(row.kind==='wall-walls'&&row.x>=-1184&&row.x<=-1024&&row.z===-192){
    const test=row.x< -1100?twoCanopy:worksCanopy
    for(let i=0;i<p.length;i+=9){
      if(test(p[i],p[i+2])&&test(p[i+3],p[i+5])&&test(p[i+6],p[i+8]))
        for(let j=i+1;j<i+9;j+=3)p[j]-=6.817
    }
  }
  if(row.kind==='wall-ground'&&row.x>=-992&&row.x<=-928&&row.z>=-256&&row.z<=-192){
    for(let i=0;i<p.length;i+=3){
      const x=p[i],y=p[i+1],z=p[i+2]
      if(x< -981.76||x> -923.28||z< -226.17||z> -192.14||y<15.91||y>16.92)continue
      // The north stair tower still rises above the new parapet.
      if(z< -218.04&&x>=-977.25&&x<=-972)continue
      p[i+1]=z> -205.62&&x< -977?13.06:14.421
    }
  }
  if(row.x>=-1216&&row.x<=-1120&&row.z>=-224&&row.z<=-128&&
    (row.kind==='wall-ground'||row.kind==='wall-walls'||row.kind==='wall-districts'||row.kind==='building'||
      row.kind.startsWith('architecture-roof-')||row.kind.startsWith('architecture-edge-')||
      row.kind==='architecture-entry-2-362332924')){
    for(let k=0;k<p.length;k+=3){
      const x=p[k],z=p[k+2]
      p[k+1]=eaves(x,p[k+1],z)
      if(isTwo(x,z))p[k+2]+=moveTwo(x,z)+(row.kind==='wall-districts'?recessTwo(x,z):0)
    }
    return
  }
  if(/^surface\.wall-(ground|walls)\.-3[01]\.-7$/.test(row.key)){
    openHall(p)
    return
  }
  if(row.key==='surface.wall-ground.-30.-5'||row.key==='surface.wall-walls.-30.-5'){
    for(let i=0;i<p.length;i+=3)p[i+2]+=inset(p[i],p[i+2])
    return
  }
  if(row.kind==='architecture-steps-way-884012015-0'){
    for(let i=1;i<p.length;i+=3)p[i]-=.68
    return
  }
  if(row.key!=='surface.wall-ground.-26.-6')return
  for(let i=0;i<p.length;i+=9){
    if(frontRail(p[i],p[i+1],p[i+2])&&frontRail(p[i+3],p[i+4],p[i+5])&&frontRail(p[i+6],p[i+7],p[i+8])){
      for(let j=i+1;j<i+9;j+=3)p[j]-=1.65
    }
  }
}

// 852603769.0 has a long diagonal across the workshop
// front. Unlike the western apron these panels do not share the break
// in grade near x=-1135. Re-seat their neighbours on the survey first.
// WestGrade applies the change to the new surface once, after this pass.
const looseLeaves=new Set([0x4e3822,0x714c24,0x533a18,0xb09b49,0x875b2a,0x967238,0x64682c,
  0x787368,0x56534a,0x3d3524,0x50412c,0x645644])
const oldKerb=new Set([0x5c5954,0x938f87,0x88847d,0x98948c,0x96938d,0x9d9992,0xa39f96,0x9a9690,0xa09c94])
function streetSkin(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  const survey=s.west?.survey??s
  for(let k=0,j=0;k<p.length;k+=9,j+=12){
    const kind=ink[j+3]
    if(kind!==5&&kind!==0&&kind!==4)continue
    const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2],asphalt=rgb===0x747775||rgb===0x797b77
    // A second pavement layer in the shell of 852603769.0 runs from
    // the road axis all the way to both planting edges. At 05:32 it
    // cuts across the centre paint and the three transverse warnings.
    // Retain the surveyed outer edge. Start the two concrete returns
    // at the kerb instead of crossing the running surface beneath it.
    if(kind===0&&rgb===0xa39f93&&band<=1){
      const x=ox+q*p[k]
      if(x< -1188||x> -1145.97)continue
      const side=(i:number)=>oz+q*p[i+2]-cornerAxis(ox+q*p[i])
      const a=side(k),b=side(k+3),d=side(k+6)
      if(Math.min(Math.abs(a),Math.abs(b),Math.abs(d))>.49)continue
      const end=Math.max(a,b,d)>4.45?1:Math.min(a,b,d)<-4.45?-1:0
      for(let i=k;i<k+9;i+=3){
        const x=ox+q*p[i]
        if(Math.abs(side(i))>.49||x< -1185.5||x> -1145.97)continue
        const z=cornerAxis(x)+3.628*end
        if(end)p[i+2]=Math.round((z-oz)/q)
        p[i+1]=Math.round((s.height(x,z)+(end?.002:-.082)-oy)/q)
      }
      continue
    }
    if(kind===4){
      // At the page edge a strip of buried lawn shares the same seam.
      if(rgb!==0x99b761)continue
      for(let i=k;i<k+9;i+=3){
        const x=ox+q*p[i],z=oz+q*p[i+2]
        if(x>=-1149&&x<=-1145.95&&Math.abs(z-cornerAxis(x))<3.96)
          p[i+1]=Math.min(p[i+1],Math.round((survey.height(x,z)-.046-oy)/q))
      }
      continue
    }
    if(kind===0){
      // The old coping continues diagonally into the lane at the west
      // end. Only the stones replaced by the new sidewalk are recessed.
      if(band!==0&&oldKerb.has(rgb)){
        for(let i=k;i<k+9;i+=3){
          const x=ox+q*p[i],z=oz+q*p[i+2],d=z-cornerAxis(x)
          if(x>=-1196.29&&x< -1174.75&&d>3.39&&d<4.94)
            p[i+1]=Math.min(p[i+1],Math.round((s.height(x,z)-.048-oy)/q))
        }
        continue
      }
      // The individual curled leaves beside the amber inlay are
      // independent props. They do not receive the asphalt correction.
      if(band!==2||!looseLeaves.has(rgb))continue
      for(let i=k;i<k+9;i+=3){
        const x=ox+q*p[i],y=oy+q*p[i+1],z=oz+q*p[i+2]
        if(x>=-1204&&x< -1174&&Math.abs(z-cornerAxis(x))<3.72&&y>2.84&&y<3.04)
          p[i+1]=Math.round((s.height(x,z)+.006+.061*(y-2.89)-oy)/q)
      }
      continue
    }
    const bump=band===2&&ox===-1188&&oy===3&&(oz===-188||oz===-180)&&
      (rgb===0x7e7c74||rgb===0xcf9e47||rgb===0xd5a24b||rgb===0xe5b653||rgb===0xa68b54)
    const crack=band===2&&rgb===0x48463e
    if(!asphalt&&!bump&&!crack)continue
    const long=asphalt&&band===0&&Math.max(p[k],p[k+3],p[k+6])-Math.min(p[k],p[k+3],p[k+6])>20/q
    for(let i=k;i<k+9;i+=3){
      const x=ox+q*p[i],y=oy+q*p[i+1],z=oz+q*p[i+2]
      if(x> -1122||x< -1204||Math.abs(z-cornerAxis(x))>3.79||y<2.01||y>3.34)continue
      const h=survey.height(x,z)
      if(Math.abs(h-y)>.51)continue
      const extra=bump?.001+(y-2.89)*.084:crack?.004:long?-.084:-.003
      p[i+1]=Math.round((h+extra-oy)/q)
    }
  }
}

export function drape(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  const span=32768*q
  if(ox+span> -1204&&ox-span< -1122&&oz+span> -187&&oz-span< -176)
    streetSkin(s,p,ink,ox,oy,oz,q,band)
  if(ox+span> -1163&&ox-span< -1037&&oz+span> -178&&oz-span< -173){
    for(let i=0,j=0;i<p.length;i+=9,j+=12){
      // The step cheeks (kinds 40 and 41) share the porch footprint
      // after the old site fit. Only the generic wall shell comes off.
      if(ink[j+3]!==0)continue
      const x=ox+p[i]*q,z=oz+p[i+2]*q
      if(z< -177.75||z> -173.59)continue
      const test=x< -1100?twoCanopy:worksCanopy
      if(test(x,z)&&test(ox+p[i+3]*q,oz+p[i+5]*q)&&test(ox+p[i+6]*q,oz+p[i+8]*q))
        for(let n=i+1;n<i+9;n+=3)p[n]=Math.max(-32768,p[n]-Math.round(6.817/q))
    }
  }
  if(ox+span> -1196&&ox-span< -1122&&oz+span> -223&&oz-span< -125){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const x=ox+p[i]*q,z=oz+p[i+2]*q,y=oy+p[i+1]*q,to=eaves(x,y,z)
      const kind=ink[j+3]
      if(isTwo(x,z)&&kind!==4&&kind!==5&&kind!==3){
        const paving=kind===0&&y<2.93&&[0xa39f93,0xacafae,0xaeaa99,0xb5ad99].includes(ink[j]*65536+ink[j+1]*256+ink[j+2])
        const dz=paving?0:moveTwo(x,z)+(kind===0&&y<10.68?recessTwo(x,z):0)
        if(dz)p[i+2]=Math.min(32767,p[i+2]+Math.round(dz/q))
        if(kind===11||kind===0&&(ink[j]===175&&ink[j+1]===82||ink[j]===164&&ink[j+1]===71)){
          ink[j]=231;ink[j+1]=227;ink[j+2]=219;ink[j+3]=106
        }
        if(kind===6){
          ink[j]=Math.round(ink[j]*.61+35);ink[j+1]=Math.round(ink[j+1]*.53+38);ink[j+2]=Math.round(ink[j+2]*.47+39)
        }
      }
      if(to===y)continue
      if(oy-32768*q>to){
        // A high-only equipment chunk cannot encode the lower level.
        // Retire its complete face, never stretch one outside the page.
        const k=i-i%9
        for(let n=k+3;n<k+9;n++)p[n]=p[k+n%3]
        i=k+6;j=(k+6)/3*4
        continue
      }
      p[i+1]=Math.max(-32768,Math.round((to-oy)/q))
      if(ink[j+3]===2)continue
      ink[j]=202;ink[j+1]=197;ink[j+2]=185;ink[j+3]=107
    }
  }
  if(ox+span> -981&&ox-span< -912&&oz+span> -170&&oz-span< -146){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const x=ox+p[i]*q,z=oz+p[i+2]*q,dy=inset(x,z)
      if(ink[j+3]===5&&ink[j]===121&&ink[j+1]===123&&ink[j+2]===119){
        const u=station(x,z)
        if(u> -4&&u<57&&Math.abs(offset(x,z))<3.851){
          const k=Math.min(clamp((u+4)/8),clamp((57-u)/10))
          ink[j]=Math.round(85+35*k);ink[j+1]=Math.round(90+34*k);ink[j+2]=Math.round(95+31*k)
        }
      }
      if(!dy)continue
      const kind=ink[j+3],y=oy+p[i+1]*q
      const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
      const condenser=rgb===0xbfc8c5||rgb===0x566264||rgb===0x9da6a2
      const pier=rgb===0xe2ddd0&&x> -941.51&&x< -940.98&&z> -152.71&&z< -152.28
      if(kind!==6&&kind!==11&&kind!==2&&!(kind===0&&(condenser||[141,177,198,216,223,226].includes(ink[j]))))continue
      if(y<1.34&&kind!==11&&!pier&&!(ink[j]===141&&ink[j+1]===134))continue
      p[i+2]=Math.min(32767,p[i+2]+Math.round(dy/q))
    }
  }
  if(ox+span> -884&&ox-span< -773&&oz+span> -229&&oz-span< -160){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const x=ox+p[i]*q,z=oz+p[i+2]*q,y=oy+p[i+1]*q
      if(x< -883.23||x> -773.21||z< -229.1||z> -160.89)continue
      const kind=ink[j+3],r=ink[j],g=ink[j+1],rgb=r*65536+g*256+ink[j+2]
      if(kind===11&&rgb===0x953d2d){
        ink[j]=213;ink[j+1]=210;ink[j+2]=201;ink[j+3]=105
      }
      if(y<3.45)continue
      if(kind===0&&[0xd8c4b7,0xd8beb0,0xdabfaf,0xd4b7aa,0xd9bbae,0xceb3a7,0xc7baae].includes(rgb)){
        const d=rgb===0xc7baae?26:g===196?0:7
        ink[j]=230-d;ink[j+1]=227-d;ink[j+2]=220-d;ink[j+3]=105
      }
      if(kind===6){
        ink[j]=Math.round(r*.49+47);ink[j+1]=Math.round(g*.49+45);ink[j+2]=Math.round(ink[j+2]*.49+42)
      }
    }
  }
  if(band>2||ox+span< -828||ox-span> -812||oz+span< -178||oz-span> -138)return
  for(let i=0,j=0;i<p.length;i+=9,j+=12){
    const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
    if((rgb===0x565e5f||rgb===0xa9afad||rgb===0xf3f1e8)&&
      entryLamp(ox+p[i]*q,oy+p[i+1]*q,oz+p[i+2]*q)){
      for(let k=i+2;k<i+9;k+=3)p[k]+=Math.round(entryLampZ/q)
      continue
    }
    // In 04:21–04:23 there is a single, flush soffit over all door
    // leaves. The narrow survey canopy projected 26 cm below it.
    // Lift only that slab inside the new canopy, clear of the columns.
    if(rgb===0xe2ddd0&&ink[j+3]===0){
      let slab=true
      for(let k=i;k<i+9;k+=3){
        const x=ox+p[k]*q+814.587,z=oz+p[k+2]*q+178.983,y=oy+p[k+1]*q
        if(Math.abs(Math.abs(x*c+z*sn)-3.05)>.022||y<7.098||y>7.397||
          z*c-x*sn<-.004||z*c-x*sn>2.745){slab=false;break}
      }
      if(slab)for(let k=i+1;k<i+9;k+=3)p[k]+=Math.round(.295/q)
      continue
    }
    if((rgb===0x565e5f||rgb===0xa9afad||rgb===0xf3f1e8)&&
      lampPoint(ox+p[i]*q,oy+p[i+1]*q,oz+p[i+2]*q)){
      for(let k=i;k<i+9;k+=3){
        const arm=rgb===0x565e5f?0:Math.max(0,oz+p[k+2]*q+139.142)*.226
        p[k]+=Math.round(lampShift[0]/q)
        p[k+1]+=Math.round((lampShift[1]+arm+(oy+p[k+1]*q>4.31?.46:0))/q)
        p[k+2]+=Math.round(lampShift[2]/q)
      }
      if(rgb===0x565e5f)for(let k=j;k<j+12;k+=4){ink[k]=198;ink[k+1]=201;ink[k+2]=194}
      continue
    }
    const rail=rgb===0x515b5c&&ink[j+3]===0
    if(!rail&&!(rgb===0xa29e94&&ink[j+3]===40||rgb===0x4e5051&&ink[j+3]===42))continue
    let ok=true
    for(let k=i;k<i+9;k+=3){
      const x=ox+q*p[k],y=oy+q*p[k+1],z=oz+q*p[k+2]
      if(!(rail?frontRail(x,y,z):z>=-166.31&&z<=-141.44&&Math.abs(x+826.36+.044*(z+135.18))<1.35)){
        ok=false;break
      }
    }
    if(ok)for(let k=i+1;k<i+9;k+=3)p[k]=Math.max(-32768,p[k]-Math.round((rail?1.65:.68)/q))
  }
}

// The inserted activity building has closed office partitions and two
// sets of blue doors across the covered through-walk. Keep the ground
// slab, the round hall and the north stair tower. In 04:51 there are
// two window ranks above the portico. Keep the third storey's actual
// roof slab and bring the capped parapet down by one floor pitch.
// The painted line on the south side moves from lane to chem at the
// first bend. Both fragments use identical lifts at their common edge.
function linework(node:Mesh,s:SurfaceData){
  const g=node.geometry,p=g.getAttribute('position'),c=g.getAttribute('color')
  if(!p||!c)return
  let changed=false
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),r=Math.round(c.getX(i)*255)
    if(r!==177&&r!==217)continue
    const nearBar=node.name==='hsactivity-road_mesh-0'&&x>=-933.39&&x<=-930.98&&Math.abs(offset(x,z))<.58
    if(!nearBar&&(x< -1204||x> -1122||Math.abs(z-cornerAxis(x))>3.74))continue
    const h=s.height(x,z)
    if(Math.abs(p.getY(i)-h)>.34)continue
    p.setY(i,h+(nearBar?.005:r===177?.013:.014))
    changed=true
  }
  if(changed){
    p.needsUpdate=true
    g.computeBoundingBox()
    g.computeBoundingSphere()
  }
}
const hallChanges=new WeakSet<BufferGeometry>()
export function meshes(root:Group,grade:WestGrade){
  root.traverse(o=>{
    const node=o as Mesh
    if(!node.isMesh)return
    if(/^hs(lane|porch|engineering|chem|activity)-road_mesh-0$/.test(node.name)){
      linework(node,grade.surface)
      return
    }
    if(!/^hsactivity-614119144-[12]$/.test(node.name))return
    const g=node.geometry,ix=g.getIndex(),p=g.getAttribute('position')
    if(!ix||hallChanges.has(g))return
    hallChanges.add(g)
    // The source face ordinals are also used for inspection and picking.
    // Retire only the affected triangles without renumbering the others.
    let altered=false
    for(let i=0;i<ix.count;i+=3){
      const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2)
      const l=Math.min(p.getX(a),p.getX(b),p.getX(c)),r=Math.max(p.getX(a),p.getX(b),p.getX(c))
      const n=Math.min(p.getZ(a),p.getZ(b),p.getZ(c)),s=Math.max(p.getZ(a),p.getZ(b),p.getZ(c))
      const h=Math.max(p.getY(a),p.getY(b),p.getY(c)),y=Math.min(p.getY(a),p.getY(b),p.getY(c))
      const through=r> -977.48&&l<jambX&&l> -978.29&&r< -967.97&&
        n> -218.225&&s< -205.47&&h>2.61&&h<=6.152&&y<5.713
      const glass=l> -977.4&&r< -969.15&&n> -206.35&&s< -205.27&&y>=2.41&&h<5.75
      const gallery=l> -978.29&&r< -969.08&&n> -218.16&&s< -205.47&&y>=6.13&&h<9.857
      const elbow=l> -981.62&&r> -979.48&&r<=-975.36&&n> -212.62&&s< -209.21&&h>2.565&&y<5.612
      const fourth=l> -982&&((y>=13.71&&y<16.89&&h>13.79)||Math.abs(h-16.9125)<.001||
        node.name.endsWith('-1')&&y>17.29)
      if(through||glass||gallery||elbow||fourth){
        ix.setX(i+1,a);ix.setX(i+2,a);altered=true
      }
    }
    if(altered)ix.needsUpdate=true
    if(node.name.endsWith('-2')){
      const c=g.getAttribute('color')
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        if(x> -982&&y>=16.89)p.setY(i,y-3.722)
        if(x> -974.38&&x< -970.803&&z> -203.12&&z< -187.426&&c&&Math.round(c.getX(i)*255)===20){
          const low=z< -199?2.45:z< -192?2.105:2.02
          p.setY(i,low+.182*(y-low))
        }
      }
      p.needsUpdate=true
      g.computeBoundingBox()
      g.computeBoundingSphere()
    }
  })
}

// Move existing survey rows with the standard forest rebucketing hook.
// The left pair of slender trees and the round canopy behind the plinth
// are visible in 04:20–04:23.5. Keep the opening to the service drive.
const roadTrees=[
  [-928,-160.7,9.58,4.714,6.92,14.5,1,.08],
  [-936.5,-162.6,18.29,4.714,6.89,14.8,1,.08],
  [-944.9,-164.5,26.91,4.714,6.37,14.1,1,.08],
  [-926.8,-171.1,4.093,4.714,5.95,13.5,1,.08],
  [-945.7,-193.7,18.984,-5.352,4.69,10.78,0,.443],
  [-919.5,-158.8,26.113,-5.555,5.61,12.45,0,.833],
  [-980,-148.5,34.11,-5.668,5.82,11.93,0,.804],
  [-964.9,-154.7,43.55,-5.709,5.69,12.71,1,.743]
]
const moves=[
  [-818.7,-141.8,-831.1,-143.44,3.41,10.1,0],
  [-818.1,-153.9,-828.592,-155.131,3.62,16.9,1],
  [-820.8,-166.3,-827.758,-160.371,3.12,15.7,1],
  [-810,-141.4,-824.9,-141.6,8.009754,15.400939,1,-.026],
  [-804.8,-157.7,-801.25,-157.43,5.19,15.18,0],
  [-812.1,-166.2,-817.068,-165.679,3.92,9.3,0,1.57],
  [-829,-165.3,-822.31,-165.83,3.61,6.25,1,1.6]
]
export function tree(x:number,z:number):[number,number,number,number,number,number?]|undefined{
  if(x> -981&&x< -912&&z>=-197&&z< -142){
    for(const [a,b,u,d,r,h,code,raise]of roadTrees)if(Math.abs(a-x)<.035&&Math.abs(b-z)<.035){
      const [tx,,tz]=B(u,d,0)
      return [tx,tz,r,h,code,raise]
    }
  }
  // Original row 672 is planted in the high strip by building 7.
  if(Math.abs(x+931)<.035&&Math.abs(z+147.2)<.035)return [x,z,5.52,11.4,0,.646]
  if(Math.abs(x+975.3)<.035&&Math.abs(z+181.2)<.035)return [x,z,2.56,11.36,0]
  if(Math.abs(x+967.1)<.035&&Math.abs(z+181.6)<.035)return [-974.07,-175.52,3.29,11.42,0,.098]
  if(Math.abs(x+970.5)<.035&&Math.abs(z+170.1)<.035)return [-977.24,-175.782,3.6,11.94,0]
  // The lane fit has already moved these survey roots before this pass.
  if(Math.abs(x+1125.59)<.04&&Math.abs(z+188.89)<.04)return [-1127.136,-188.672,6.34,12.54,1,.257]
  if(Math.abs(x+1127.58)<.04&&Math.abs(z+207.44)<.04)return [-1121.04,-199.604,2.22,8.14,0]
  if(Math.abs(x+1124.94)<.04&&Math.abs(z+214.67)<.04)return [-1120.93,-214.883,2.612,10.42,0]
  if(Math.abs(x+1150.91)<.04&&Math.abs(z+177.7)<.04)return [-1137.225,-178.11,3.262,10.26,1]
  if(Math.abs(x+1159.97)<.04&&Math.abs(z+177.83)<.04)return [-1131.67,-177.889,3.412,10.743,1]
  if(Math.abs(x+1168.06)<.04&&Math.abs(z+177.97)<.04)return [-1186.16,-174.194,6.41,11.409,1]
  if(x< -834||x> -800||z< -171||z> -138)return
  for(const [a,b,u,v,r,h,t,dy]of moves)if(Math.abs(a-x)<.035&&Math.abs(b-z)<.035)return [u,v,r,h,t,dy]
}

// At 04:19–04:22.5 the smooth pale trunks beyond the handrail fork
// high above the first landing. Their crown bases are above the roof
// line in the close view. The little round tree grows from one bed.
const paleTrees=[[-821.49,-146.57,5.046,21.34],[-821.73,-150.47,4.932,20.82]]
export function crowns(s:SurfaceData,trees:{p:P;radius:number;h:number;code:number;white:number}[]){
  for(const [x,z,radius,h] of paleTrees)
    trees.push({p:[x,s.height(x,z)-.062,z],radius,h,code:0,white:16.1})
  const base=A(roundU,roundD,2.657)
  trees.push({p:[base[0]+.232,base[1],base[2]+.204],radius:2.818,h:4.084,code:1,white:0})
  trees.push({p:[base[0]-.232,base[1],base[2]-.177],radius:2.946,h:6.938,code:0,white:0})
}

// Use the signed pedestrian and service routes on the new paving.
// At the wood workshop the road is the low apron below the landing.
export function pavement(s:SurfaceData,x:number,z:number){
  if(z< -227||z> -122||x< -1196||x> -794)return
  if(!(x> -830||x< -1120||x> -1053&&x< -1028||x> -988&&x< -911))return
  // The original entrance platform takes over at the last riser.
  // Its coincident edge wins the support query where the slabs meet.
  const hits=s.levels(x,z)
  const face=hits.find(q=>q.id.startsWith('surface.hs2-teach-')&&q.id.includes('-deck')||
    q.id.startsWith('surface.architecture-entry-2-614119192.'))
  if(face&&!(face.id.startsWith('surface.hs2-teach-two-')&&face.y>7))return face.y
  // At Teaching 2, levels() coalesces the new granite and the old
  // 3.11 m sill (4 mm apart). Keep that support when its original ID
  // wins, including the narrow joint where a 2.94 m tread lies below.
  if(x> -1164&&x< -1159&&z<northTwo(x)&&z>northTwo(x)-1.51)
    return hits.find(q=>q.id.startsWith('surface.architecture-entry-2-362332924.')&&Math.abs(q.y-3.11)<.005)?.y
}

// The old metre grid takes a diagonal through the east planter from
// every flight. Keep the landings open across their full usable width,
// and let the walk turn east only after it has reached the cross drive.
export function linkTeaching(s:SurfaceData){
  const g=s.roads
  if(!g)return
  const drive=g.meta.roads.find(q=>q[0]==='884012014.0')?.[4]
  if(drive?.[0]?.[0]!==-824.73||drive[0][1]!==-172.22||
    !s.levels(-816,-154).some(q=>q.id.startsWith('surface.hs2-teach-one-deck')))return
  const {cols}=g.meta,stride=(cols-1)/8,touched=new Set<number>()
  const change=(k:number,value:number)=>{
    if(g.cost[k]===value)return
    g.cost[k]=value
    const i=k%cols,j=Math.floor(k/cols)
    if(i%8===0||i%8===7)touched.add(2*(Math.round(i/8)+Math.floor(j/8)*stride))
    if(j%8===0||j%8===7)touched.add(2*(Math.floor(i/8)+Math.round(j/8)*stride)+1)
  }
  const rebuilt=s.layers?.cuts?.sites.some(c=>c.asset==='hs031')
  for(let x=-829;x<=-800;x++)for(let z=-178;z<=-140;z++){
    const u=(x+820.26)*c+(z+143.35)*sn,d=(x+820.26)*sn-(z+143.35)*c
    const k=g.cell(x,z)
    if(k<0||s.isWet(x,z)||g.bridge(x,z)||rebuilt&&d>25.54)continue
    // Stone cheeks, the stepped plinth, the tree bed and the corner
    // at the end of the shoulder. Include each walker's turning radius.
    const left=westEdge(d)
    if(d>first-.93&&d<30.97&&u>left-.88&&u<left+.52||
        d>first-.58&&d<courtEnd+.68&&u>eastRail+drift(d)-.52&&u<eastRail+drift(d)+bed+.78||
        d>first-.58&&d<6.51&&u>=eastRail+bed&&u<19.51||
        Math.abs(u-statueU)<2.51&&Math.abs(d-statueD)<2.26||
        Math.abs(u-roundU)<1.53&&Math.abs(d-roundD)<1.54||
        Math.abs(u+2.68)<.77&&Math.abs(d-22.41)<.77||
        Math.abs(d-courtEnd)<.76&&u>=11&&u<eastRail+bed+.76||
        d>courtEnd&&d<26.64&&Math.abs(u-11.6)<.76||
        Math.abs(d-26)<.69&&u>=11.6&&u<13.7||
        d>30.27&&d<33.54&&Math.abs(Math.abs(u-door)-1.92)<.82||
        d>30.35&&d<31.27&&u<door-1.92&&u>left||
        Math.hypot(x-lampX,z-lampZ)<.89){
      change(k,64)
      continue
    }
    // Only reinstate old tree sockets on the actual new stone tread.
    // Preserve the surveyed drive costs at the stair's upper junction.
    if((d>=-3.24&&d<26&&u>left&&u<(d<courtEnd?eastRail:11.6)||
        d>30.63&&d<35.51&&Math.abs(u-door)<1.21)&&pavement(s,x,z)!==undefined)
      change(k,128|15)
  }
  // Recompute only the affected eight-metre routing borders.
  const weight=(k:number)=>(g.cost[k]&63)||255
  for(const edge of touched){
    const cell=edge>>1,north=edge&1
    const start=8*(cell%stride+Math.floor(cell/stride)*cols)
    let best=255
    for(let i=0;i<8;i++){
      const k=start+i*(north?1:cols)
      best=Math.min(best,Math.max(weight(k),weight(k-(north?cols:1))))
    }
    g.portals[edge]=best
  }
}

class Site{
  deck:number[]=[]
  walls:number[]=[]
  constructor(readonly s:SurfaceData,readonly m:Lot|undefined,readonly id:string){}
  close(place?:Place){
    if(this.deck.length)place?.('hs2-'+this.id+'-deck',this.deck,true)
    if(this.walls.length)place?.('hs2-'+this.id+'-wall',this.walls)
  }
  top(a:P,b:P,c:P,d:P,ink=0xc9c7be,kind=107){
    if(this.m)this.m.quad(a,b,c,d,ink,kind)
    else this.deck.push(...a,...b,...c,...a,...c,...d)
  }
  wall(a:P,b:P,c:P,d:P,ink=0xa8a69c,solid=true){
    if(this.m)this.m.quad(a,b,c,d,ink,105)
    else if(solid)this.walls.push(...a,...b,...c,...a,...c,...d)
  }
  ground([x,,z]:P,h=0):P{return [x,this.s.height(x,z)+h,z]}
  skirt(a:P,b:P,high=0,ink=0xaca89b,solid=true){
    this.wall(this.ground(a,-.18),this.ground(b,-.18),up(b,high),up(a,high),ink,solid)
  }
  panel(a:P,b:P,c:P,d:P,cols:number,rows:number,inks=[0xcac8be,0xc6c4ba,0xcecbc1]){
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const p=(u:number,v:number)=>mix(mix(a,b,u/cols),mix(d,c,u/cols),v/rows)
      this.top(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),inks[(i+3*j+i*j)%inks.length])
    }
  }
  // On the broad three-flight approach use the actual tread planes.
  // Shorter stairs retain their continuous walking grade.
  stair(f:Frame,l:number,r:number,a:number,b:number,y:number,h:number,n:number){
    const {m}=this
    if(!m&&(this.id!=='teach-one'||a>=end)){this.top(f(l,a,y),f(r,a,y),f(r,b,h),f(l,b,h));return}
    for(let j=0;j<n;j++){
      const d=lerp(a,b,j/n),e=lerp(a,b,(j+1)/n)
      const low=lerp(y,h,j/n),high=lerp(y,h,(j+1)/n)
      const front=(u:number,t:number)=>f(u,d,t)
      if(!m){this.top(front(l,high),front(r,high),f(r,e,high),f(l,e,high));continue}
      m.quad(front(l,low),front(r,low),front(r,high),front(l,high),j%2?0xd4d1c8:0xd7d5ce,105)
      m.quad(front(l,high),front(r,high),f(r,e,high),f(l,e,high),[0xdddcd5,0xd5d5cd,0xdfdcd5][j%3],107)
      m.beam(f(l,d-.004,high-.018),f(r,d-.004,high-.018),.026,.018,0x9e9c93)
      for(let u=l+1.38-(j%2)*.69;u<r-.08;u+=1.38){
        m.quad(f(u,d-.008,low),f(u+.011,d-.008,low),f(u+.011,d-.008,high),f(u,d-.008,high),0x99988d)
        m.quad(f(u,d,high+.004),f(u+.011,d,high+.004),f(u+.011,e,high+.004),f(u,e,high+.004),0xadaba0)
      }
    }
  }
}

// Shallow, uneven mortar joints on the retaining faces of both stairs.
// Clip stones against the sloping coping and the visible soil line.
function facing(site:Site,l:P,r:P){
  const {m}=site
  if(!m)return
  type UV=[number,number]
  const dx=r[0]-l[0],dz=r[2]-l[2],w=Math.hypot(dx,dz)
  const base=(p:P)=>Math.max(site.ground(p,-.073)[1],p[1]-1.479)
  const bottom=base(l),h0=l[1]-bottom-.026,h1=r[1]-base(r)-.026
  if(Math.min(h0,h1)<.01)return
  const cols=Math.ceil(w/.348),rows=Math.ceil(Math.max(h0,h1)/.296)
  const seeds:UV[]=[]
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)
    seeds.push([(i+.117+.746*m.rand())*w/cols,(j+.098+.81*m.rand())*.296])
  for(const [x,y]of seeds){
    let cell:UV[]=[[0,-h0],[w,-h1],[w,0],[0,0]]
    for(const [u,v]of seeds){
      const a=u-x,b=y-v
      if((a===0&&b===0)||a*a+b*b>.85)continue
      const d=(u*u+v*v-x*x-y*y)*.5,next:UV[]=[]
      for(let i=0;i<cell.length;i++){
        const p=cell[i],q=cell[(i+1)%cell.length]
        const f=p[0]*a+p[1]*b-d,g=q[0]*a+q[1]*b-d
        if(f<=0)next.push(p)
        if(f*g<0)next.push([lerp(p[0],q[0],f/(f-g)),lerp(p[1],q[1],f/(f-g))])
      }
      cell=next
      if(cell.length<3)break
    }
    if(cell.length<3)continue
    const [s,t]=cell.reduce<UV>((v,p)=>[v[0]+p[0]/cell.length,v[1]+p[1]/cell.length],[0,0])
    const at=(a:number,b:number,d:number):P=>[l[0]+(dx*a+dz*d)/w,lerp(l[1],r[1],a/w)+b-.029,l[2]+(dz*a-dx*d)/w]
    const edge=cell.map(([a,b])=>at(lerp(s,a,.925),lerp(t,b,.925),.007))
    const p=at(s,t,.012+.011*m.rand())
    const color=[0xbcb5a9,0xbfb8a8,0xc1baae,0xb7afa1,0xc5bdae][Math.floor(m.rand()*5)]
    for(let k=0;k<edge.length;k++)m.tri(edge[(k+1)%edge.length],edge[k],p,color,105)
  }
}

// At the highway the paving first crosses the verge, then meets the
// three horizontal steps-and-rests sections. There is no kerb across it.
function approach(site:Site){
  const {m}=site
  // Both ends share every edge point with the boulevard footway.
  // Inside the opening a single surface rises to the first tread.
  const drops=[0,.188,1.32,2.53,2.67,3.57,4.69],lip=[.129,.129,.035,.035,.153,.153,.153]
  const turf=[0,0,.146,.137,.088,0,0],grassStart=-807.248
  const strip=(x:number,j:number)=>{
    const z=-135.18+3*(x+826.36)/72.86-4.95
    // Wrap the narrow grass nose around the base, keeping both ends
    // fixed at the adjoining footway section.
    const inset=drops[j]-(j===2?.19*clamp(1-Math.abs(x-lampX)/1.5):0)
    const outer=site.ground([x,0,z-inset],lip[j])
    const toe=A((x+820.26-sn*first)/c,first,foot)
    const inner=mix(site.ground([x,0,z],.129),toe,inset/4.69)
    const q=mix(outer,inner,Math.min(1,(x+822)/.64,(-803-x)/1.21))
    // A narrow grass return surrounding the lamp socket, 04:18–04:20.
    return up(q,turf[j]*clamp((x-grassStart)/1.82)*clamp((-803-x)/1.75))
  }
  const leftToe=A(west-1.015,first,foot)
  const cuts=[-822,leftToe[0],A(west,first,foot)[0],grassStart,lampX,A(eastRail,first,foot)[0],-804.21,-803]
  for(let k=1;k<cuts.length;k++){
    const a=cuts[k-1],b=cuts[k],n=Math.ceil((b-a)/.814)
    for(let i=0;i<n;i++){
      const u=lerp(a,b,i/n),v=lerp(a,b,(i+1)/n)
      for(let j=0;j<6;j++){
        const lawn=u>=grassStart&&j>=1&&j<=3
        const color=lawn?0x858d55:i%3===0?0xc4c3b9:0xc9c8bf
        site.top(strip(u,j),strip(v,j),strip(v,j+1),strip(u,j+1),color,lawn?4:107)
      }
      site.skirt(strip(u,0),strip(v,0),0,0xa8a69c,false)
      if(k===1||k>5)site.skirt(strip(u,6),strip(v,6),0,0xb4b0a4,false)
    }
  }
  if(m){
    // In 04:19 the pole has two swept arms over a ring. The retained
    // survey mesh provides the carriageway lamp and collision socket.
    const bulb=(d:number,h:number):P=>[lampX-.041*d,lampY+h+(h>5?.46:0),lampZ+d]
    const white=0xe2e2db
    m.pipe(bulb(0,.031),bulb(0,.468),.129,0xabb0ab,9,true)
    m.pipe(bulb(0,.461),bulb(0,1.292),.108,white,10,true)
    m.pipe(bulb(0,1.292),bulb(0,5.991),.094,white,11,true)
    m.pipe(bulb(0,5.932),bulb(-1.272,6.361),.047,white)
    m.beam(bulb(-1.051,6.289),bulb(-1.511,6.431),.194,.077,0xdcdcd5)
    m.beam(bulb(-1.077,6.221),bulb(-1.468,6.347),.146,.064,0xfcfaef)
    const ring=(i:number)=>bulb(.239*Math.cos(i*Math.PI/8),5.586+.222*Math.sin(i*Math.PI/8))
    for(let k=0;k<16;k++)m.pipe(ring(k),ring(k+1),.029,white,5)
  }
  if(!m)for(const [x,z,r]of paleTrees){
    const point=(k:number):P=>[x+r*.045*Math.cos(k*Math.PI/4),site.s.height(x,z)-.12,z+r*.045*Math.sin(k*Math.PI/4)]
    for(let k=0;k<8;k++){
      const a=point(k),b=point(k+1)
      site.wall(a,b,up(b,7.8),up(a,7.8))
    }
  }
  // At the foot the stainless cap turns towards the path, above a
  // short stone return. The first riser itself stays on the survey line.
  const abut=A(west,first,foot),far=strip(leftToe[0],5)
  site.skirt(leftToe,abut)
  for(const [a,b]of [[abut,leftToe],[leftToe,far]]){
    if(m){
      m.beam(up(a,.848),up(b,.848),.098,.082,0xc9c9bf)
      m.beam(up(a,.78),up(b,.78),.043,.032,0x797d78)
      m.beam(up(a,.052),up(b,.052),.134,.111,0xa8a799)
      for(let i=1;i<=7;i++){
        const v=mix(a,b,i/7)
        m.pipe(up(v,.071),up(v,.819),i===7?.023:.013,0x7d8580,5)
      }
    }else site.wall(a,b,up(b,.889),up(a,.889))
  }
  // Clipped two-row hedges. The outside cut follows the slanted slab,
  // with a level return behind the small burgundy sign.
  const hedge=(a:P,b:P,c:P,d:P,height:number)=>{
    if(!m)return
    const pt=(u:number,v:number)=>mix(mix(a,b,u),mix(d,c,u),v)
    const n=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/.286)
    for(let i=0;i<n;i++){
      const t=(i+.5)/n
      for(const k of [.216,.5,.784]){
        const root=pt(t,k)
        if(k===.5)m.pipe(up(root,-.03),up(root,height*.79),.021,0x705442,4)
        m.plant(up(root,.023),height*(.698+.104*m.rand()),i%2?2:3)
        m.plant(up(root,height*.394),height*(.578+.063*m.rand()),(i+Math.round(k*7))%3?3:2)
      }
    }
  }
  // A thin metal guard on the west and a stone-faced bed on the east.
  const side=(d:number,e:number,y:number,h:number)=>{
    const r=eastRail
    const a=A(westEdge(d),d,y),b=A(westEdge(e),e,h)
    site.skirt(a,b)
    if(!m){
      site.walls.push(...a,...b,...up(b,.891),...a,...up(b,.891),...up(a,.891))
    }else{
      m.beam(up(a,.045),up(b,.045),.162,.114,0xb5b2a7)
      m.beam(up(a,.848),up(b,.848),.103,.086,0xc8ccc7)
      m.beam(up(a,.789),up(b,.789),.054,.039,0x5e6462)
      const count=Math.ceil((e-d)/.154)
      for(let i=0;i<count;i++){
        const p=mix(a,b,i/count)
        m.pipe(up(p,.048),up(p,.811),i%7?.013:.026,0x616865,5)
      }
    }
    const a0=flight(r,d,y+.67),b0=flight(r,e,h+.67),a1=flight(r+bed,d,y+.67),b1=flight(r+bed,e,h+.67)
    for(const [p,q] of [[a0,b0],[a1,b1]]){
      site.skirt(p,q,0,p===a0?0x9c978a:0xb5afa2)
      m?.beam(p,q,.216,.104,0xd2cfc5)
    }
    if(d===first)site.skirt(a0,a1)
    if(m){
      facing(site,a0,b0)
      m.quad(a0,a1,b1,b0,0x73744c,4)
      if(d<first+run+rest)hedge(mix(a0,a1,.113),mix(b0,b1,.113),mix(b0,b1,.887),mix(a0,a1,.887),d===first?.691:.632)
      else for(let j=0;j<2;j++)for(let k=0;k<7;k++){
        const t=(k+.25+.4*m.rand())/7
        const p=mix(mix(a0,a1,.32+.36*j),mix(b0,b1,.32+.36*j),t)
        m.plant(up(p,.006),.312+.17*m.rand(),j?3:2)
      }
    }
  }
  for(let i=0;i<3;i++){
    const a=first+i*(run+rest),b=a+run,lo=foot+i*third,hi=lo+third
    site.stair(flight,west,eastRail,a,b,lo,hi,7)
    side(a,b,lo,hi)
    if(i===2)continue
    site.panel(flight(west,b,hi),flight(eastRail,b,hi),flight(eastRail,b+rest,hi),flight(west,b+rest,hi),12,4)
    side(b,b+rest,hi,hi)
  }
  side(end,courtEnd,upper,upper)
  site.skirt(flight(eastRail,courtEnd,upper+.67),flight(eastRail+bed,courtEnd,upper+.67))
  const join=eastRail+bed,y=foot+third+.67
  const a=flight(join,4.28,y),b=A(18.87,4.28,y),corner=A(18.87,5.81,y),d=flight(join,5.81,y)
  for(const [l,r]of [[a,b],[b,corner],[corner,d]]){
    site.skirt(l,r,0,0xa19a86)
    m?.beam(l,r,.171,.101,0xd2cbbd)
  }
  m?.quad(a,b,corner,d,0x6f713f,4)
  hedge(mix(a,d,.123),mix(b,corner,.123),mix(b,corner,.872),mix(a,d,.872),.691)
  const hedgeFoot=foot+.588,hedgeBack=foot+third+.395
  const front=A(join,first,hedgeFoot),endBed=A(18.87,first,hedgeFoot)
  const back=flight(join,4.28,hedgeBack),rear=A(18.87,4.28,hedgeBack)
  site.top(front,endBed,rear,back,0x8a955b,4)
  site.skirt(front,endBed)
  site.skirt(endBed,rear)
  if(!m){
    const l=A(noteU-.338,noteD,noteBase-.114),r=A(noteU+.338,noteD,noteBase-.114)
    site.wall(l,r,up(r,1.244),up(l,1.244))
  }
}

function upperCourt(site:Site){
  const {m}=site
  const left=courtWest,right=eastRail+drift(end),widen=11.6,flat=courtEnd,back=face-2.32
  const lane=26,top=30.63,high=2.856
  const rebuilt=site.s.layers?.cuts?.sites.some(c=>c.asset==='hs031')
  const l=door-1.92,r=door+1.92
  // The established arrival on 884012014.0 lies at u=14.515,
  // d=26.571. Meet the service lane before that point, with a full
  // standing width on its original grade. The sloping shoulder starts
  // at the stair cheek so there is no sudden drop at the lane.
  const toe=13.82
  const ramp=(u:number,d:number)=>mix(A(r,d,high),site.ground(A(toe,d,0)),(u-r)/(toe-r))
  const section=(l:number,r:number,a:number,b:number,y:number,h:number)=>{
    site.panel(A(l,a,y),A(r,a,y),A(r,b,h),A(l,b,h),Math.ceil((r-l)/1.26),Math.ceil((b-a)/1.33))
  }
  site.panel(flight(west,end,upper),A(right,end,upper),A(right,flat,upper),A(left,flat,upper),15,5)
  if(rebuilt){
    // The new portal opens onto the transverse lane. Finish the raised
    // statue terrace at the tree wells and return to grade BEFORE the lane.
    const lip=23.52,edge=25.54,h=lerp(upper,high,(lip-flat)/(lane-flat))
    section(left,widen,flat,lip,upper,h)
    for(let i=0;i<14;i++){
      const a=lerp(left,widen,i/14),b=lerp(left,widen,(i+1)/14)
      const toe=(u:number)=>site.ground(A(u,edge,0),.014)
      site.top(A(a,lip,h),A(b,lip,h),toe(b),toe(a),0x87915b,4)
    }
    for(const u of [left,widen]){
      site.skirt(A(u,flat,upper),A(u,lip,h))
      site.skirt(A(u,lip,h),site.ground(A(u,edge,0),.014))
    }
  }else{
    section(left,r,flat,lane,upper,high)
    site.panel(A(r,flat,upper),A(widen,flat,upper),ramp(widen,lane),ramp(r,lane),6,5)
  }
  if(m){
    // A low stone rim follows the grade under the round canopy.
    const treeBed=(u:number,d:number)=>A(roundU+u,roundD+d,lerp(upper,high,(roundD+d-flat)/(lane-flat))+.067)
    const edges=[treeBed(-.81,-.81),treeBed(.81,-.81),treeBed(.81,.81),treeBed(-.81,.81)]
    m.quad(edges[0],edges[1],edges[2],edges[3],0x756947,4)
    for(let i=0;i<4;i++)m.beam(edges[i],edges[(i+1)%4],.106,.139,0xd3d0c4)
    for(let i=0;i<14;i++){
      const t=Math.PI*i/7
      m.plant(treeBed(.59*Math.cos(t),.59*Math.sin(t)),.29+.113*m.rand(),3)
    }
  }
  site.skirt(A(right,flat,upper),A(widen,flat,upper))
  if(rebuilt)return
  site.skirt(A(widen,flat,upper),ramp(widen,lane))
  site.skirt(A(left,flat,upper),A(left,lane,high))
  section(left,r,lane,top,high,high)
  const row=(i:number)=>i<=6?lerp(r,widen,i/6):lerp(widen,toe,(i-6)/3)
  for(let j=0;j<6;j++){
    const a=lerp(lane,top,j/6),b=lerp(lane,top,(j+1)/6)
    for(let i=0;i<9;i++){
      const p=row(i),q=row(i+1)
      site.top(ramp(p,a),ramp(q,a),ramp(q,b),ramp(p,b),0xbcbab1)
      if(i>=6&&!j)site.skirt(ramp(p,a),ramp(q,a))
      if(i>=6&&j===5)site.skirt(ramp(p,b),ramp(q,b))
    }
  }
  site.skirt(A(left,lane,high),A(left,top,high))
  // The original portal is west of the foot of the side stair. Keep
  // its east route usable by letting the return path drop to that foot.
  site.stair(A,l,r,top,back,high,sill,9)
  section(l,r,back,face-2.244,sill,sill)
  for(const side of [l,r]){
    const a=A(side,top,high),b=A(side,back,sill)
    site.skirt(a,b)
    m?.beam(up(a,.02),up(b,.02),.16,.16,0xbebbb1)
  }
  site.skirt(A(left,top,high),A(l,top,high))
  const sideFoot=(u:number)=>A(u,back,lerp(high,1.894,(u-r)/(widen-r)))
  const sideShoulder=(u:number)=>ramp(u,top)
  site.panel(sideShoulder(r),sideShoulder(widen),sideFoot(widen),sideFoot(r),6,3)
  site.skirt(sideShoulder(widen),sideFoot(widen))
  site.skirt(sideFoot(r),sideFoot(widen))
}

export function build(s:SurfaceData,lot:Make,place?:Place,write?:Write){
  const m=lot(A(0,16,4),'黄河西路 · 教一南台阶和丁颖像')
  const site=new Site(s,m,'teach-one')
  if(m)m.finishKind=105
  approach(site)
  upperCourt(site)
  monument(site,write)
  if(m&&!s.layers?.cuts?.sites.some(c=>c.asset==='hs031')){
    portal(m,write)
    westReturn(lot)
  }
  site.close(place)
  seven(s,lot,place,write)
  boulevard(s,lot,place)
  activity(s,lot,place,write)
  brickWorks(s,lot,place,write)
  teachTwo(s,lot,place,write)
  wood(s,lot,place)
}

function boulevard(s:SurfaceData,lot:Make,place?:Place){
  const m=lot(B(21,3,4),'扬子江路 · 七号楼绿坡与活动中心树阵停车坪')
  const site=new Site(s,m,'teach-boulevard')
  if(m)m.finishKind=105
  const parkingPoint=(u:number,d:number)=>B(u,d,bayLevel(s,u)+(d-centre)*crossfall)
  const edge=7.872,back=13.236
  const west=(d:number)=>(31.365+d*sz)/cx
  const terrain=(u:number,d:number,h:number)=>site.ground(B(u,d,0),h)
  const border=(u:number,d:number)=>terrain(u,d,.096)
  const apron=(u:number,d:number)=>d===back?parkingPoint(u,d):border(u,d)
  const bed=(u:number,d:number)=>terrain(u,d,.119+.113*clamp((u-1.02)/2.155))
  const at=(i:number,d:number)=>i===-2?1.02:i===-1?4.12:i===10?west(d):stall(i)
  const to=(d:number)=>at(10,d)
  const near=3.763
  // The pavement sits above the parking row on one side and the
  // running lane on the other. A lowered entry remains at its east end.
  const trunks=[4.093,9.58,18.29,26.91]
  const breaks=[1.02,2.31,stall(0),stall(9),...trunks.flatMap(a=>[a-1.02,a+1.02])]
  for(let u=1.13;u<stall(9);u+=1.104)if(!breaks.some(a=>Math.abs(a-u)<.26))breaks.push(u)
  breaks.sort((a,b)=>a-b)
  const walk=[near,5.661,6.604,edge]
  for(let i=0;i<breaks.length;i++){
    const a=breaks[i]
    for(let j=1;j<walk.length;j++){
      const d=walk[j-1],e=walk[j],b=breaks[i+1]??to(d),c=breaks[i+1]??to(e)
      const nearL=bed(a,d),nearR=bed(b,d),farL=bed(a,e),farR=bed(c,e)
      const soil=j===1&&trunks.some(u=>Math.abs(u-(a+b)/2)<1.019)
      if(!soil)site.top(nearL,farL,farR,nearR,0xcac5b9,j===2?90:88)
      if(j===1){
        site.skirt(nearL,nearR,0,0xa4a296,false)
        if(m)m.beam(nearL,nearR,.157,.077,0xb9b5a9)
      }
      if(j===3){
        site.skirt(farL,farR,0,0xa29e93,false)
        if(m)m.beam(farL,farR,.169,.084,0xbeb8af)
      }
      if(soil&&m){
        m.beam(farL,farR,.118,.084,0xb9b5a9)
        for(const k of [a,b])if(trunks.some(u=>Math.abs(Math.abs(k-u)-1.02)<.002))
          m.beam(bed(k,d),bed(k,e),.114,.089,0xc2bcb0)
        for(let k=0;k<13;k++)m.plant(terrain(lerp(a,b,m.rand()),lerp(d+.119,e-.112,m.rand()),.027),.345+.174*m.rand(),k%2?0:1)
      }
      if(m&&j===2)for(let k=0;k<3;k++){
        const t=.23+.064*k
        m.beam(up(mix(nearL,farL,t),.013),up(mix(nearR,farR,t),.013),.034,.015,0xaca99f)
      }
    }
  }
  if(m)for(const u of trunks){
    const p=terrain(u,4.714,.021)
    for(let j=0;j<9;j++){
      const t=j*Math.PI*2/9,r=.274+.17*m.rand()
      m.pipe(up(B(u+r*Math.sin(t),4.714+r*Math.cos(t),p[1]),.012),
        B(u+.134*Math.sin(t),4.714+.134*Math.cos(t),p[1]+1.13+.227*m.rand()),.104,0xddd9c9,6)
    }
  }
  for(let i=0;i<9;i++){
    const a=stall(i),b=stall(i+1)
    site.top(parkingPoint(a,edge),parkingPoint(a,back),parkingPoint(b,back),parkingPoint(b,edge),0x958d80,89)
    if(m)for(const u of i?[b]:[a,b])m.beam(up(parkingPoint(u,edge),.009),up(parkingPoint(u,back),.009),.065,.012,0xe2dacf)
    if(m){
      m.beam(up(parkingPoint(a,back),.009),up(parkingPoint(b,back),.009),.075,.012,0xded6ca)
      for(let k=0;k<2;k++){
        const u=a+.324+1.452*k
        m.beam(up(parkingPoint(u,8.856),.064),up(parkingPoint(u+.613,8.856),.064),.141,.129,0x6d6a5c)
      }
    }
  }
  for(let i=-2;i<10;i++){
    const fill=(d:number,e:number)=>{
      const p=apron(at(i,d),d),q=apron(at(i+1,d),d),r=apron(at(i+1,e),e),t=apron(at(i,e),e)
      site.top(p,t,r,q,0xb3ada1,107)
      if(i===-2)site.skirt(p,t,0,0xa39d92,false)
      if(e===20.62)site.skirt(t,r,0,0xaaa093,false)
    }
    if(i<0||i>=9){
      const l=parkingPoint(at(i,edge),edge),r=parkingPoint(at(i+1,edge),edge)
      site.top(l,parkingPoint(at(i,back),back),parkingPoint(at(i+1,back),back),r,0xb4aea0)
    }
    fill(back,15.721);fill(15.721,18.175);fill(18.175,20.62)
  }
  // The two opposed lane arrows and segmented black/yellow cushion
  // are on the existing surveyed road. Preserve the signed centre line.
  if(m){
    const paint=(u:number,d:number)=>terrain(u,d,.039)
    for(const [u,d,dir]of [[7.22,1.695,1],[16.874,1.695,1],[22.47,-1.695,-1]]){
      const p=(a:number,b:number)=>paint(u+a*dir,d+b)
      m.quad(p(-1.52,-.082),p(-1.52,.082),p(.56,.082),p(.56,-.082),0xdfdcd0,107)
      m.tri(p(.398,-.393),p(.398,.393),p(1.359,0),0xe0ded5,107)
    }
  }
  // Centre the bevel on the same transverse bar as in 04:40. Approach
  // both ends at grade, including the return beside each white line.
  const bump=(i:number,d:number)=>terrain(12.465+(i-11)*.12,d,
    .023*Math.sin(i*Math.PI/22)**2*clamp((3.192-Math.abs(d))/.532))
  for(let j=0;j<12;j++)for(let i=0;i<22;i++){
    const a=-3.192+j*.532,b=a+.532
    const strip=i>=9&&i<13
    site.top(bump(i,a),bump(i,b),bump(i+1,b),bump(i+1,a),
      strip?(j%2?0xd6b65b:0x4c4b47):0x797b77,strip?107:5)
  }
  site.close(place)
}

// 05:01–05:07. The roundel reads 36-1. The departmental assignment
// is ambiguous, so preserve only the number and the four barred bays.
function brickWorks(s:SurfaceData,lot:Make,place?:Place,write?:Write){
  const m=lot([-1041.31,4.71,-177.18],'扬子江路 · 36-1 号楼砖墙与长窗')
  const site=new Site(s,m,'teach-workshop')
  const q:Frame=(u,d,y)=>[-1032.63+.98891*u+.14854*d,y,-178.51-.14854*u+.98891*d]
  const tip=2.696,high=4.084
  const base=[q(-.051,.207,.268),q(tip,.207,.268),q(tip,-.192,.268),q(-.051,-.192,.268)]
  for(let i=0;i<4;i++){
    const a=base[i],b=base[(i+1)%4]
    site.wall(a,b,up(b,high-.268),up(a,high-.268),0xa7675d)
  }
  // Retain the opening at the original door. The footway is against
  // the roadway, with a straight tactile strip and tapered end joints.
  const edge=(x:number)=>{
    const z=x< -1047.94?-168.56+(x+1047.94)*2.95/15.54:
      x< -1037.17?-169.24-(x+1037.17)*.68/10.77:-169.24+(x+1037.17)*.94/25.2
    return z-3.738
  }
  const point=(x:number,d:number)=>{
    const fade=Math.min(clamp((x+1051.83)/1.62),clamp((-1033.56-x)/1.42))
    return site.ground([x,0,edge(x)-d],.048+.101*fade)
  }
  for(let i=0;i<18;i++){
    const x=lerp(-1051.83,-1033.56,i/18),r=lerp(-1051.83,-1033.56,(i+1)/18)
    const a=point(x,0),b=point(r,0),u=point(r,2.303),v=point(x,2.303)
    site.top(a,b,u,v,i%3?0xbdb7ac:0xc4beb1)
    site.skirt(a,b,0,0xbab6ab,false)
    site.skirt(v,u,0,0xb2ac9f,false)
    if(m){
      m.beam(a,b,.151,.04,0xc8c2b8)
      for(let k=0;k<5;k++){
        const t=.141+.024*k
        m.beam(up(mix(a,v,t),.007),up(mix(b,u,t),.007),.024,.013,0x98978c)
      }
    }
  }
  if(m){
    m.finishKind=105
    const plane=(u:number,h:number,d:number)=>q(u,.362+d,h)
    const side=(u:number,h:number,d:number)=>q(.196+d,-u,h)
    const tile=(p:Frame,a:number,b:number,l:number,h:number,d:number,k:number,mat=105)=>
      m.quad(p(a,l,d),p(b,l,d),p(b,h,d),p(a,h,d),k,mat)
    const brick=(p:Frame,a:number,b:number,l:number,h:number)=>{
      tile(p,a,b,l,h,0,0xb9786c,106)
      for(let j=1;j<(h-l)/.143;j++){
        const y=l+.143*j
        tile(p,a,b,y,y+.008,.005,0x936758)
        for(let x=a+.126+.204*(j%2);x<b-.388;x+=.424){
          const shade=m.rand()
          if(shade<.42)tile(p,x,x+.382,y-.115,y-.015,.007,
            shade<.106?0xd7b9a1:shade<.232?0xcb9686:shade<.312?0xb57066:0xba877a)
        }
      }
    }
    brick(plane,-17.52,.195,3.704,8.616)
    brick(plane,-17.52,-10.952,.096,3.712)
    brick(plane,-6.433,.195,.096,3.712)
    brick(side,-.361,8.822,.096,8.616)
    m.beam(plane(-17.534,8.678,.026),plane(.234,8.678,.026),.394,.174,0xe4dabf)
    m.beam(side(-.391,8.678,.023),side(8.895,8.678,.023),.394,.174,0xe4dabf)
    for(const u of [.539,8.16])m.pipe(side(u,.217,.081),side(u,8.745,.081),.091,0xc5b9a2,8)
    for(let j=0;j<4;j++){
      const x=-16.909+4.228*j,u=x+3.499
      for(const k of [0,1]){
        if(!k&&(j===1||j===2))continue
        const y=k?5.486:1.653,h=k?7.755:3.804
        tile(plane,x-.064,u+.064,y-.069,h+.066,.017,0x746a5a)
        tile(plane,x,u,y,h,.031,k?0x3b4c46:0x2f413b)
        for(let i=0;i<22;i++){
          const a=lerp(x,u,i/22)
          if(i%3===1)tile(plane,a,a+.152,y+.03,h-.03,.042,0x536059)
          tile(plane,a,a+.023,y,h,.112,0x878777)
        }
        for(const h0 of [y+.79,h-.53])tile(plane,x,u,h0,h0+.043,.123,0x989686)
        m.beam(plane(x-.129,y-.046,.082),plane(u+.124,y-.046,.082),.225,.075,0xb99683)
      }
    }
    m.beam(plane(-17.373,7.948,.08),plane(.189,7.948,.08),.301,.266,0xddd1bf)
    m.beam(plane(-17.463,3.993,.08),plane(.218,3.993,.08),.442,.119,0x988e7f)
    m.beam(q(0,0,4.091),q(tip,0,4.091),.466,.087,0xb78575)
    for(let i=0;i<21;i++){
      const ring=(k:number,r:number,d:number)=>q(1.656+r*Math.cos(2*k*Math.PI/21),d,3.349+r*Math.sin(2*k*Math.PI/21))
      for(const [r,d,k]of [[.392,.232,0xd9cead],[.353,.244,0x203d72]])
        m.tri(q(1.656,d,3.349),ring(i,r,d),ring(i+1,r,d),k)
    }
    write?.(m,'36-1',(u,v)=>q(1.656+(u-1.5)*.146,.262,3.519-.316*v),0xf4eddb)
  }
  site.close(place)
}

// Reuse the aperture of the three long asphalt faces in
// 994f1c998812d374/3. Resolve the crest at the same grid resolution
// as the supporting ground. At the western bend a narrow base under
// the inlaid warning strip keeps it continuous even in the far view.
function approachPaint(s:SurfaceData,m:Lot){
  const asphalt=0x747775,ochre=0xd8b969
  const road=(x:number,z:number,h=-.003):P=>[x,s.height(x,z)+h,z]
  const panel=(west:P,east:P,sw:P,se:P,n:number)=>{
    const position=(i:number,j:number)=>{
      const [x,,z]=mix(mix(west,east,i/n),mix(sw,se,i/n),j/8)
      return road(x,z)
    }
    for(let i=0;i<n;i++)for(let j=0;j<8;j++)
      m.quad(position(i,j),position(i,j+1),position(i+1,j+1),position(i+1,j),asphalt,5)
  }
  panel([-1146,0,-185.772],[-1123,0,-185.3],[-1146,0,-178.558],[-1124.6,0,-178.1],24)
  m.tri(road(-1146,-182.138),road(-1146.744,-178.564),road(-1146,-178.558),asphalt,5)
  panel([-1188.814,0,-186.58],[-1187.018,0,-186.58],[-1188.954,0,-179.16],[-1187.156,0,-179.342],4)
  // 05:32–05:36. Three transverse warnings, then the combined
  // straight / left arrow. All four marks follow the running surface.
  const mark=(u:number,d:number)=>{
    const x=-1183.28-u+.019267*d
    return road(x,cornerAxis(x)-d,.012)
  }
  for(const x of [-4.067,-3.55,-3.033])for(let i=0;i<12;i++){
    const a=-3.024+.504*i,b=a+.504
    m.quad(mark(x,a),mark(x,b),mark(x+.154,b),mark(x+.154,a),ochre,107)
  }
  const light=0xe3e0d4
  m.quad(mark(-1.419,1.515),mark(-1.419,1.718),mark(.731,1.718),mark(.731,1.515),light,107)
  m.tri(mark(.585,1.194),mark(.585,2.039),mark(1.478,1.617),light,107)
  m.quad(mark(-.561,1.543),mark(-.31,1.543),mark(.135,1.051),mark(-.081,1.051),light,107)
  m.tri(mark(-.481,1.106),mark(.417,1.106),mark(-.024,.582),light,107)
}

// 05:27–05:29. The north-facing centre of teaching building 2 is the
// gap between the original two runs of white tile and red pilasters.
// The paved court is continuous with the gate in the three close views.
function teachTwo(s:SurfaceData,lot:Make,place?:Place,write?:Write){
  const m=lot([-1158,6,-175],'扬子江路 · 教二北面弧窗与栅门')
  if(m)approachPaint(s,m)
  if(m)m.finishKind=105
  const site=new Site(s,m,'teach-two')
  const wall=northTwo
  const point=(x:number,d:number,h:number):P=>[x,h,wall(x)-d]
  // f0653–59. The last bow returns towards the street. The four
  // western fins on the sloping verge are on a separate bearing.
  // Keep the drive, the sill and the previously surveyed east wing.
  const westFin=-1180.54
  const fold=[[-1184.17,7.68],[westFin,7.32],[-1176.21,6.84],[-1172.23,5.52],
    [-1170.35,4.4],[-1166.81,2.2],[-1160.93,0]]
  const forward=(x:number)=>{
    if(x>=-1160.93||x< -1184.17)return 0
    for(let i=1;i<fold.length;i++){
      const [a,l]=fold[i-1],[b,r]=fold[i]
      if(x<=b)return lerp(l,r,(x-a)/(b-a))
    }
    return 0
  }
  // f0653–59. Fin tops triangulate to 13.05–13.39 m on the west
  // return. The bow and its narrower neighbour have a lower parapet.
  // Keep the sill, driveway and fence on their original street datum.
  const crown=(x:number)=>x<=-1172.23?13.21:x<=-1166.81?
    lerp(13.21,12.65,(x+1172.23)/5.42):x<=-1160.93?lerp(12.65,12.24,(x+1166.81)/5.88):
      x<=-1153.45?12.24:lerp(12.24,10.704,clamp((x+1153.45)/8.24))
  const course=(x:number,y:number)=>{
    const rise=crown(x)-10.704
    if(y<=6.06)return y
    if(y<=7.39)return y+.19*rise*(y-6.06)/1.33
    return y+rise*(.19+.81*clamp((y-7.39)/3.314))
  }
  // The new cheek and flat roof close the space behind the return.
  // Stop at the original drive jamb; the recessed entrance stays open.
  for(let j=1;j<fold.length;j++){
    const a=fold[j-1][0],b=fold[j][0]
    const edge=(x:number,h:number)=>point(x,forward(x)+.608,h)
    const l=edge(a,crown(a)-.056),r=edge(b,crown(b)-.056)
    if(m)m.quad(l,r,point(b,-.12,crown(b)-.056),point(a,-.12,crown(a)-.056),0xbab6ac)
    if(j===1)site.wall(edge(a,1.84),point(a,-.12,1.84),point(a,-.12,crown(a)-.056),l,0xe2dfd6)
    const end=Math.min(b,-1163.816)
    if(end>a){
      const u=edge(a,1.84),v=edge(end,1.84)
      site.wall(u,v,edge(end,6.18),edge(a,6.18),0xd6d2c9)
      // Below the two low outdoor units the plinth follows the
      // falling ground. Keep the granite walk on its own datum.
      if(j<=3){
        const toe=(x:number)=>site.ground(point(x,forward(x)+.776,0),.073)
        const n=Math.ceil((end-a)/.54)
        for(let i=0;i<n;i++){
          const x=lerp(a,end,i/n),y=lerp(a,end,(i+1)/n)
          const l=toe(x),r=toe(y)
          site.skirt(l,r,0,0xaaa396,false)
          m?.beam(l,r,.154,.05,0xc4bdaf)
        }
      }
      if(end===-1163.816)site.wall(v,point(end,0,1.84),point(end,0,6.18),edge(end,6.18),0xb7b2a6)
    }
  }
  const black=0x303332
  {
  const point=(x:number,d:number,h:number):P=>[x,course(x,h),wall(x)-forward(x)-d]
  const bar=(x:number,u:number,d:number,y:number,h:number,w:number,col:number)=>
    m?.beam(point(x,d,y),point(u,d,y),w,h,col)
  const ivory=0xecebe5,maroon=0x7b2839
  if(m){
    const pane=(x:number,r:number,d:number,y:number,h:number,ink:number,k=105)=>
      m.quad(point(x,d,y),point(r,d,y),point(r,d,h),point(x,d,h),ink,k)
    // Red fins run from sill to parapet. The central door and apron
    // stay in the surveyed gap, lower glazing is recessed under the bays.
    // f0653–663: the last two bays share one red fin. Keep the
    // measured 1.192 span ratio in the sill, pane and header layout.
    for(const [x,d]of [[-1184.17,1],[westFin,1],[-1176.21,1],[-1172.23,1.738],[-1166.81,2.408],
      [-1160.93,.814],[-1155.19,.93],[-1153.45,.96],[-1149.86,2.258],[-1145.21,1],[-1141.08,1]]){
      const low=x===-1160.93?point(x,d,5.846):site.ground(point(x,d,0),-.082)
      m.pipe(low,point(x,d,10.704),.169,maroon,11,true)
    }
    for(const [a,b]of [[-1184.17,westFin],[westFin,-1176.21],[-1176.21,-1172.23],[-1172.23,-1170.35],[-1170.35,-1166.81],[-1166.81,-1163.816],
      [-1159.02,-1155.19],[-1155.19,-1153.45],[-1153.45,-1149.86],[-1149.86,-1145.21],[-1145.21,-1141.08],[-1141.08,-1136.95]]){
      pane(a,b,.633,2.113,6.22,ivory,106)
      const count=Math.ceil((b-a)/.66)
      for(let k=0;k<count;k++){
        const x=lerp(a+.153,b-.153,k/count),r=lerp(a+.153,b-.153,(k+1)/count)
        pane(x+.026,r-.026,.688,3.183,6.032,[0x455a56,0x566861,0x3f555b][k%3])
        pane(x+.021,r-.021,.704,5.321,5.383,0xc5c5bb)
        for(let j=0;j<5;j++){
          const l=lerp(x,r,.11+j*.135)
          pane(l,l+.049,.722,3.25,5.294,j%2?0x768682:0x81958c)
        }
      }
      if(b<=-1170.35||a>=-1145.21){
        pane(a,b,.674,6.159,10.657,ivory,106)
        pane(a+.168,b-.162,.696,7.303,9.539,0x43585d)
        pane(a+.42,b-.44,.715,6.784,7.219,0x853e41,106)
        pane(a+.46,b-.46,.711,2.108,3.071,0x823d40,106)
        for(let i=1;i<7;i++){
          const x=lerp(a,b,i/7)
          pane(x-.033,x+.033,.708,7.306,9.54,0xc7c5b8)
        }
        pane(a+.18,b-.163,.718,8.191,8.25,0xc9c6ba)
        for(const x of [a+.271,b-.272])bar(x-.079,x+.079,.872,6.587,1.522,.419,ivory)
      }
      bar((a+b)/2-.31,(a+b)/2+.31,.706,3.109,.086,.161,0xcdcbc1)
    }
    for(const [a,b]of [[-1160.93,-1158.91],[-1155.19,-1153.45]]){
      pane(a,b,.613,6.076,10.659,ivory,106)
      pane(a+.039,b-.037,.634,7.32,9.573,0x455860)
      pane(a+.04,b-.04,.649,8.178,8.244,0xc1c3b7)
      for(let j=1;j<4;j++)bar(lerp(a,b,j/4)-.022,lerp(a,b,j/4)+.022,.689,8.421,2.236,.07,0xd2caba)
    }
    const fan=(x:number,d:number,y:number)=>{
      bar(x-.402,x+.402,d,y,.701,.433,0xe0dbcc)
      bar(x-.421,x+.421,d,y-.37,.051,.493,0x7c7768)
      m.pipe(point(x+.064,d+.221,y),point(x+.064,d+.238,y),.26,0x4f5756,15,true)
      m.pipe(point(x+.064,d+.239,y),point(x+.064,d+.249,y),.055,0xbab7ac,7,true)
      for(let j=-2;j<=2;j++)bar(x-.158,x+.28,d+.25,y+j*.082,.013,.021,0x919692)
    }
    // The double units on the curved bays have one slim casing apiece.
    // Their wall plates and drain lines follow the local brick curve.
    const pair=(x:number,d:number,y:number)=>{
      bar(x-.331,x+.331,d,y,.956,.433,0xd5d6cf)
      for(const h of [y-.222,y+.222]){
        m.pipe(point(x+.052,d+.221,h),point(x+.052,d+.236,h),.214,0x4c5857,14,true)
        m.pipe(point(x+.052,d+.237,h),point(x+.052,d+.245,h),.039,0xa7aeaa,6,true)
        for(let k=-2;k<=2;k++)bar(x-.113,x+.219,d+.243,h+k*.061,.01,.012,0x748081)
      }
      for(let i=-5;i<=5;i++)bar(x+.314,x+.344,d,y+i*.076,.039,.342,0x767c78)
      for(const t of [x-.254,x+.254]){
        m.beam(point(t,d-.532,y-.528),point(t,d+.274,y-.528),.041,.052,0x817f76)
        m.pipe(point(t,d-.493,y-.917),point(t,d+.177,y-.545),.023,0x747972,5)
      }
      bar(x-.356,x+.347,d+.223,y-.549,.033,.043,0x747976)
    }
    pair(-1153.187,1.351,6.615)
    pair(-1161.962,1.775,6.863)
    pair(-1167.443,2.489,6.986)
    fan(-1149.137,2.542,6.832)
    for(const x of [-1171.825,-1170.928])for(const y of [3.52,4.44])fan(x,1.864,y)
    // At 05:29.5–05:31 two smaller units sit under the first two
    // west-wing windows. Both have a bracket above the planted verge.
    for(const [x,y]of [[-1175.438,3.447],[-1179.627,3.078]]){
      const h=Math.max(y,site.ground(point(x,1.114,0),.414)[1])
      fan(x,1.145,h)
      m.pipe(point(x-.432,1.184,h),point(x-.432,1.184,h+.581),.021,0x55524c,5)
      m.pipe(point(x-.432,1.184,h+.581),point(x-.641,.86,h+.667),.021,0x55524c,5)
    }
    for(let i=0;i<8;i++){
      const wire=(k:number)=>point(-1161.747+.102*k,1.838-.114*k,6.455+.436*k/8-.22*Math.sin(k*Math.PI/8))
      m.pipe(wire(i),wire(i+1),.018,0x423831,5)
      const drain=(k:number)=>point(-1167.592-.198*k,2.475-.218*k,6.512-.531*k/8-.257*Math.sin(k*Math.PI/8))
      m.pipe(drain(i),drain(i+1),.018,0x928b7d,5)
    }
    for(const x of [-1155.6,-1158.52]){
      bar(x-.113,x+.113,-2.069,11.071,1.212,.224,maroon)
      bar(x-.173,x+.173,-2.067,11.712,.071,.27,0xcdccc2)
    }
    bar(-1158.534,-1155.62,-2.233,11.062,.956,.267,0xd7d4c9)
    for(let i=0;i<3;i++)bar(-1158.548,-1155.583,-2.147,11.748+i*.118,.023,.025,0x8c918a)
  }
  for(const [x,u,reach,n]of [[-1170.35,-1160.93,1.536,18],[-1158.91,-1155.19,1.32,12],[-1153.45,-1145.21,1.391,16]]){
    if(!m)break
    const depth=(f:number)=>.84+reach*(n===12?Math.sqrt(Math.max(0,4*f*(1-f))):4*f*(1-f))
    const bay=(k:number,y:number,d=0)=>point(lerp(x,u,k/n),depth(k/n)+d,y-.172)
    for(let i=0;i<n;i++){
      const panel=(a:number,b:number,d:number,ink:number)=>{
        m.quad(bay(i,a,d),bay(i+1,a,d),bay(i+1,b,d),bay(i,b,d),ink,105)
      }
      panel(6.231,7.561,0,ivory)
      panel(7.561,9.692,-.067,[0x47575b,0x655e56,0x7c8a89,0x536469][(i*3)%4])
      if(n===12){
        panel(9.27,9.673,-.059,0x968375)
        panel(8.796,8.906,-.058,0x989992)
        panel(8.736,8.769,-.052,0xd7d5cf)
        panel(7.612,8.176,-.061,i%2?0x92867b:0x7d7c73)
      }
      panel(9.692,10.832,0,ivory)
      for(const [a,b]of [[6.23,7.56],[9.69,10.83]])for(let j=1;j<7;j++){
        const y=lerp(a,b,j/7)
        panel(y,y+.01,.01,0xa5a699)
      }
      for(let j=0;j<7;j++){
        const k=i+j/7
        for(const [a,b]of [[6.236,7.547],[9.705,10.819]])
          m.quad(bay(k,a,.015),bay(k+.016,a,.015),bay(k+.016,b,.015),bay(k,b,.015),0xbdbeb6)
      }
      if(n!==12&&(i+1)%3!==1)for(let j=0;j<4;j++){
        const k=i+.042+j*.193
        m.quad(bay(k,7.631,-.046),bay(k+.161,7.631,-.046),bay(k+.161,9.632,-.046),bay(k,9.632,-.046),j%2?0x7e8e90:0x89979b)
      }
      for(const y of [7.562,8.352,9.68])m.beam(bay(i,y),bay(i+1,y),.08,.053,0xc3c5bd)
      m.pipe(bay(i,7.553),bay(i,9.683),.027,0xaaa99f,5)
      for(const y of [6.23,10.83]){
        m.quad(bay(i,y),bay(i+1,y),point(lerp(x,u,(i+1)/n),.052,y-.172),point(lerp(x,u,i/n),.052,y-.172),y<8?0xa6a79d:ivory)
      }
    }
    for(const t of [x,u]){
      m.beam(point(t,.692,5.901),point(t,.692,10.681),.272,.512,maroon)
      for(const [a,b]of [[6.241,7.568],[7.568,9.692],[9.692,10.83]])
        m.quad(point(t,0,a-.172),point(t,.819,a-.172),point(t,.819,b-.172),point(t,0,b-.172),a===7.568?0x4e626a:ivory)
    }
  }
  }
  const bar=(x:number,u:number,d:number,y:number,h:number,w:number,col:number)=>
    m?.beam(point(x,d,y),point(u,d,y),w,h,col)
  // The vehicle entrance stays open on its original axis. In f0654–8
  // the end jamb and the white tiled pier step forward by different
  // amounts. They do not share the bearing of the building.
  const fence=5.161
  const front=(x:number)=>point(x,fence,2.932)
  const outer=(x:number)=>{
    const entry=clamp(Math.min((x+1165.06)/1.19,(-1155.94-x)/1.68))
    return site.ground([x,0,cornerAxis(x)+3.818],(.131-.102*entry)*clamp((x+1195.93)/2.718))
  }
  const apron=(x:number,z:number)=>{
    const a=outer(x),b=front(x)
    return mix(a,b,clamp((z-a[2])/(b[2]-a[2])))
  }
  const eastJamb=apron(-1153.2,-176.37),nearJamb=apron(-1159.22,-174.48)
  const tileEnd=apron(-1150.34,-174.14),tileStart=front(-1148.17)
  const corner=apron(-1163.85,-174.07),outerPost=apron(-1169.194,-172.84)
  for(const [p,q]of [[outerPost,corner],[nearJamb,eastJamb],[eastJamb,tileEnd]]){
    const n=Math.ceil(Math.hypot(q[0]-p[0],q[2]-p[2])/.137)
    if(m){
      for(const h of [.063,1.592,1.888])m.beam(up(p,h),up(q,h),.04,.049,black)
      m.beam(up(p,1.772),up(q,1.772),.046,.048,black)
      for(const a of [p,q])m.pipe(up(a,-.048),up(a,2.068),.054,black,7,true)
      for(let i=0;i<=n;i++){
        const a=mix(p,q,i/n)
        m.pipe(up(a,-.044),up(a,i%9===0?1.97:1.88),i%9===0?.034:.013,black,5)
      }
    }else site.wall(up(p,-.12),up(q,-.12),up(q,1.9),up(p,1.9))
  }
  if(m)for(const side of [-1,1]){
    const leaf=(t:number):P=>{
      const q=side<0?mix(corner,outerPost,t/5.344):mix(nearJamb,eastJamb,t/6.02)
      return [q[0],q[1],q[2]-.117]
    }
    const b=leaf(3.546),p=leaf(0)
    for(const h of [.048,1.747,1.925])m.beam(up(p,h),up(b,h),.061,.059,black)
    m.beam(up(p,.065),up(b,1.879),.048,.065,black)
    for(let j=0;j<=23;j++){
      const l=mix(p,b,j/23)
      m.pipe(l,up(l,1.929),j%23?.017:.037,black,5)
    }
  }
  // The low tile return ends at a narrow personnel gate on the left.
  const l=tileEnd,r=tileStart
  if(!m){
    site.wall(up(l,-.092),up(r,-.092),up(r,2.286),up(l,2.286))
  }else{
    const wall=(t:number,d:number,h:number):P=>{
      const p=mix(l,r,t)
      return [p[0]+.598*d,p[1]+h,p[2]-.802*d]
    }
    m.solid([wall(0,-.142,-.08),wall(1,-.142,-.08),wall(1,.142,-.08),wall(0,.142,-.08)],1.264,0xe9e7df)
    for(let i=1;i<8;i++){
      const y=i*.148
      m.quad(wall(0,.145,y),wall(1,.145,y),wall(1,.145,y+.011),wall(0,.145,y+.011),0x98988e)
    }
    for(let i=1;i<48;i++){
      const t=i/48
      m.quad(wall(t,.146,.01),wall(t+.002,.146,.01),wall(t+.002,.146,1.178),wall(t,.146,1.178),0xb1aea0)
    }
    for(let j=0;j<=20;j++){
      const a=mix(l,r,j/20)
      m.pipe(up(a,1.174),up(a,j%10?2.176:2.286),j%10?.017:.044,black,5)
    }
    for(const h of [1.218,1.989,2.157])m.beam(up(l,h),up(r,h),.05,.055,black)
    bar(-1163.762,-1159.493,.372,5.936,.217,.272,0xe0dcd0)
    bar(-1163.762,-1159.493,.413,5.712,.214,.186,0x364641)
    bar(-1163.762,-1159.493,.515,5.818,.047,.043,0x93958f)
    for(let j=0;j<5;j++){
      const x=-1163.671+.821*j
      m.quad(point(x,.314,3.156),point(x+.785,.314,3.156),point(x+.785,.314,5.478),point(x,.314,5.478),
        j%2?0x415150:0x374444)
      bar(x,x+.043,.36,4.335,2.364,.039,0xacaeaa)
      bar(x,x+.785,.366,4.933,.042,.04,0xc9c5b8)
    }
  }
  // In 05:27–05:29 the court runs to the entrance as one surface.
  // The generic entry model put its lowest tread 332 mm below the
  // adjacent paving. Carry the gate level up to the original 3.11 m
  // sill, covering the buried treads without a slot at either cheek.
  const paving=(x:number,d:number)=>{
    const approach=clamp(Math.min((x+1169.31)/5.384,(-1154.11-x)/5.28))
    return point(x,d,2.932+.182*approach*clamp((fence-d)/(fence-1.472)))
  }
  const joints=[-1171.685,-1169.31,-1163.926,-1159.39,-1154.11,-1148.17]
  for(let i=1;i<joints.length;i++){
    const a=joints[i-1],b=joints[i],cols=Math.ceil(b-a)
    for(const [l,r,n]of [[.16,1.472,2],[1.472,fence,6]])
      site.panel(paving(a,l),paving(b,l),paving(b,r),paving(a,r),cols,n)
  }
  for(const x of [joints[0],joints[5]])site.skirt(front(x),paving(x,.16),0,0xb5ad9c,false)
  const rim=outer
  const lip=(x:number)=>{
    const t=clamp((x+1153.2)/5.03)
    const p=mix(outer(x),front(x),lerp(.16,1,t*t*(3-2*t)))
    return up(p,.096*clamp(t*6)*clamp((1-t)*4))
  }
  const bays=[-1171.685,-1165.06,-1163.87,-1157.62,-1155.94,-1153.2,-1150.34,-1148.17]
  for(let i=1;i<bays.length;i++){
    const x=bays[i-1],u=bays[i],n=Math.ceil((u-x)/.711)
    for(let j=0;j<n;j++){
      const a=lerp(x,u,j/n),b=lerp(x,u,(j+1)/n)
      const l=rim(a),r=rim(b),left=front(a),right=front(b)
      const garden=x>=-1153.2
      const p=garden?lip(a):left,q=garden?lip(b):right
      site.top(p,q,r,l,j%2?0xc0bcaf:0xcac5bc)
      site.skirt(l,r,0,0xada69a,false)
      if(garden){
        // Use a single ground sheet on either side of the kerbstone.
        // At the east end the two edges coincide with the cross walk.
        if(b===-1148.17){
          if(m)m.tri(p,q,left,0x81965c,4)
          else site.deck.push(...p,...q,...left)
        }else site.top(p,q,right,left,0x81965c,4)
        m?.beam(up(p,.022),up(q,.022),.121,.089,0xd8d5c8)
      }
      if(m)for(let k=0;k<4;k++)m.beam(up(mix(l,p,.116+.018*k),.003),up(mix(r,q,.116+.018*k),.003),.036,.013,0x9d9d91)
    }
  }
  // 05:30–05:32. The curb continues beyond the gate, with the lower
  // wing falling away beside it. Follow the road bend on the same
  // cross section, then meet the transverse walk beside the banyans.
  const tail=(x:number)=>{
    const t=clamp((x+1175.581)/3.896)
    const edge=site.ground([x,0,cornerAxis(x)+5.614],.142*clamp((x+1195.93)/2.718))
    return mix(edge,front(x),t)
  }
  const westEdge=[-1195.93,-1193.212,-1187.98,-1175.581,-1171.685]
  for(let i=1;i<westEdge.length;i++){
    const a=westEdge[i-1],b=westEdge[i],n=Math.ceil((b-a)/.791)
    for(let j=0;j<n;j++){
      const l=lerp(a,b,j/n),r=lerp(a,b,(j+1)/n)
      const left=tail(l),right=tail(r),p=rim(l),q=rim(r)
      site.top(left,right,q,p,j%2?0xc0bcaf:0xcac5bc)
      site.skirt(p,q,0,0xada69a,false)
      site.skirt(right,left,0,0xb5ad9c,false)
      m?.beam(up(mix(p,left,.041),.003),up(mix(q,right,.041),.003),.089,.016,0xd0cbc0)
    }
  }
  // 05:18–05:22: the same raised paving passes the end wall and
  // broadens at the tiled return. Use the surveyed change of bearing
  // at -1123.63, including a vertex on both sides of that joint.
  const eastEnd=-1121.14,bend=-1123.63
  const walk=(x:number,inside:boolean):P=>{
    const z=x<=bend?cornerAxis(x):-181.72+(x-bend)*10.21/60.15
    const fade=clamp((eastEnd-x)/2.56)
    if(!inside)return site.ground([x,0,z+3.818],.131*fade)
    const back=site.ground([x,0,z+6.118],.146*fade)
    const t=clamp((x+1148.17)/5.868)
    return mix(front(x),back,t*t*(3-2*t))
  }
  for(const [start,end,n]of [[-1148.17,bend,32],[bend,eastEnd,4]]){
    for(let i=0;i<n;i++){
      const l=lerp(start,end,i/n),r=lerp(start,end,(i+1)/n)
      const a=walk(l,false),b=walk(r,false),c=walk(r,true),d=walk(l,true)
      site.top(a,b,c,d,i%2?0xc8c6ba:0xc4c3b9)
      site.skirt(a,b,0,0xaaa89d,false)
      const verge=(p:P)=>{
        const z=Math.min(northTwo(p[0])-1.69,p[2]+2.527)
        const soil=site.ground([p[0],0,z],.04*clamp((eastEnd-p[0])/2.56))
        return mix([p[0],2.932,z],soil,clamp((p[0]+1148.17)/4.29))
      }
      const f=verge(c),g=verge(d)
      site.top(c,d,g,f,0x899453,4)
      site.skirt(f,g,0,0xb6b2a9,false)
      if(!m)continue
      m.quad(up(a,.004),up(b,.004),up(mix(b,c,.072),.004),up(mix(a,d,.072),.004),0xd2d0c4,105)
      m.quad(up(d,.004),up(c,.004),up(mix(c,b,.053),.004),up(mix(d,a,.053),.004),0xcfcec5,105)
      m.beam(up(mix(a,b,.012),.004),up(mix(d,c,.012),.004),.015,.009,0x97968e)
    }
  }
  eastTwo(site)
  rearTwo(site,write)
  site.close(place)
}

// At 05:19.5–05:21 the same wing is seen end-on. The pale return
// starts at the round red pier. The two shallow louvres lie below
// a short green-tiled roof; the steel grille faces the tree bed.
function eastTwo(site:Site){
  const {m}=site,wall=0xe4e1d7,trim=0xd2cfc4,wine=0x7a303c
  const p:Frame=(u,d,h)=>[-1124.219+u*.106+d,h,-171.322+u-d*.106]
  const low=2.358,high=10.679,end=11.719
  const a=p(0,0,low),b=p(end,0,low),c=p(end,-.869,low)
  // Four successive red uprights remain visible from 05:20.5
  // to 05:22. Each side of the projecting wing has three bays.
  const west:P=[-1136.95,low,northTwo(-1136.95)-1.046]
  const upper=(p:P)=>up(p,high-low)
  for(const [l,r]of [[a,b],[b,c],[west,a]])site.wall(l,r,upper(r),upper(l),wall)
  site.top(upper(a),upper(p(0,-.869,low)),upper(c),upper(b),0xc8c3b7)
  if(!m)return
  const panel=(l:number,r:number,d:number,y:number,h:number,k:number,kind=106)=>
    m.quad(p(l,d,y),p(r,d,y),p(r,d,h),p(l,d,h),k,kind)
  const beam=(l:number,r:number,d:number,y:number,w:number,h:number,k:number)=>
    m.beam(p(l,d,y),p(r,d,y),w,h,k)
  panel(0,end,.013,low,high,wall)
  m.pipe(a,upper(a),.216,wine,12,true)
  // f0620–624: fine horizontal courses carry across the end pier.
  // The dark grille sits in a pale reveal with a recessed panel above.
  for(let i=1;i<44;i++){
    const y=low+i*.184
    panel(.212,4.024,.019,y,y+.012,0xcacac4,105)
    panel(4.324,8.551,.019,y,y+.012,0xccccca,105)
  }
  panel(.268,1.863,.027,6.376,7.066,0xd4d1cb,105)
  for(const y of [6.458,6.613,6.768,6.923])
    panel(.271,1.859,.032,y,y+.018,0xbabbb6,105)
  for(const u of [.258,1.824])
    panel(u-.034,u+.034,.087,3.907,6.048,0xdcdcd6)
  for(const y of [3.916,6.008])beam(.225,1.858,.089,y,.139,.079,0xe1e1da)
  panel(.292,1.788,.028,3.971,5.972,0x425254,105)
  for(let i=0;i<=14;i++)panel(.293+i*.106,.314+i*.106,.055,3.962,5.988,0x989d93,105)
  beam(.28,1.807,.065,5.147,.086,.071,0xc2beb6)
  for(const t of [.864,1.431])beam(t-.027,t+.027,.061,4.983,.069,2.002,0xc4c3bc)
  // Relative to the end rib, the grille, fan and upper louvre
  // start at 0.28, 3.79 and 4.33 m in the same 05:18–05:21 view.
  for(const t of [4.024,8.887]){
    beam(t-.297,t+.297,.156,6.118,.339,7.317,trim)
    for(const y of [3.217,6.917])panel(t-.283,t+.283,.337,y,y+.584,0xc0b2aa)
  }
  for(const h of [3.517,6.684]){
    panel(4.309,8.609,.041,h-.243,h+.263,0x8f9c99,105)
    for(let i=0;i<42;i++)panel(4.314+i*.103,4.334+i*.103,.053,h-.235,h+.259,0xb4bcb3,105)
    for(const y of [h-.314,h+.353])beam(4.266,8.655,.171,y,.383,.159,0xd9d7cd)
  }
  beam(3.147,9.773,.245,9.245,.506,.969,wall)
  m.quad(p(3.147,.5,9.717),p(9.773,.5,9.717),p(9.773,-.104,10.421),p(3.147,-.104,10.421),0x6e8b83)
  for(let j=0;j<60;j++){
    const t=3.15+j*.112
    m.pipe(p(t,.515,9.723),p(t,-.089,10.457),.038,0x658079,5)
    m.pipe(p(t,-.089,10.432),p(t,-.09,10.716),.04,0x395a56,5)
  }
  for(const t of [3.147,9.773])m.beam(p(t,.536,9.726),p(t,-.11,10.657),.097,.123,wall)
  beam(3.421,4.125,.55,4.019,.456,.513,0xd5d2c7)
  m.pipe(p(3.866,.781,4.018),p(3.866,.796,4.018),.187,0x58625f,11,true)
  beam(3.384,4.176,.453,3.732,.683,.062,0x8f8881)
  beam(.173,3.495,.069,3.254,.066,.033,0xa69e8d)
  m.pipe(p(3.495,.069,3.254),p(3.495,.069,3.779),.022,0xa69e8d,5)
  const q=(t:number,d:number,h:number):P=>[lerp(a[0],west[0],t/1.5),h,lerp(a[2],west[2],t/1.5)-d]
  for(const t of [0,.5,1]){
    const panel=(l:number,r:number,y:number,h:number,d:number,k:number,kind=105)=>
      m.quad(q(t+l,d,y),q(t+r,d,y),q(t+r,d,h),q(t+l,d,h),k,kind)
    panel(.008,.498,low,high,.044,wall,106)
    for(const [y,h]of [[3.054,5.666],[7.327,9.36]]){
      panel(.047,.457,y,h,.081,0x495956)
      for(let j=0;j<8;j++)panel(.052+.056*j,.058+.056*j,y,h,.117,0xbcbdb6)
      panel(.047,.457,h-.631,h-.582,.126,0xb7bdb7)
    }
    for(const h of [2.703,6.681]){
      panel(.085,.427,h-.251,h+.256,.283,0x814445,106)
      for(const k of [.026,.42]){
        const l=q(t+k,-.02,h-.343),r=q(t+k+.049,-.02,h-.343)
        m.solid([l,r,q(t+k+.049,.366,h-.343),q(t+k,.366,h-.343)],.956,wall)
      }
    }
    m.pipe(q(t+.497,.113,low),q(t+.497,.113,high),.174,wine,10)
    for(const x of t===0?[.31]:t===.5?[.783,.889]:[]){
      const h=t===0?5.862:5.962
      m.beam(q(x-.049,.377,h),q(x+.049,.377,h),.42,.563,0xdfddd2)
      m.beam(q(x-.053,.421,h-.312),q(x+.053,.421,h-.312),.672,.058,0x81837d)
      m.pipe(q(x,.59,h),q(x,.603,h),.195,0x606763,9,true)
    }
  }
}

// Building 35 has a second, quite different, elevation. The university's
// teaching-building survey shows three storeys, an arched glazed pediment,
// a blue name belt and a grille in the recess of the south entrance.
// Retain the entry-1 step, the two side projections and the north court.
function rearTwo(site:Site,write?:Write){
  const {m}=site
  const c=.997626,s=.068865
  const p=(u:number,d:number,h:number):P=>[-1155.402+c*u+s*d,h,-128.958-s*u+c*d]
  const lo=10.514,hi=14.173,w=22.627,back=-14.448
  const v=[p(-w,0,lo),p(w,0,lo),p(w,back,lo),p(-w,back,lo)]
  for(let k=0;k<4;k++){
    const a=v[k],b=v[(k+1)%4]
    site.wall(a,b,up(b,hi-lo),up(a,hi-lo),0xd8d4cb)
  }
  site.top(p(-w,0,hi),p(w,0,hi),p(w,back,hi),p(-w,back,hi),0xbdb8aa)
  for(const side of [-1,1]){
    const a=p(4.36*side,1.313,2.506),b=p(5.027*side,1.313,2.506)
    if(!m){
      site.wall(a,b,up(b,4.879),up(a,4.879))
      for(const q of [a,b]){
        const b=p((q===a?4.36:5.027)*side,.017,2.506)
        site.wall(q,b,up(b,4.879),up(q,4.879))
      }
    }
  }
  if(!m)return
  const ivory=0xe7e4da,red=0x8a4647
  const bar=(x:number,r:number,d:number,y:number,z:number,h:number,col:number)=>
    m.beam(p(x,d,y),p(r,d,y),z,h,col)
  const panel=(x:number,r:number,d:number,a:number,b:number,col:number,kind=105)=>
    m.quad(p(x,d,a),p(r,d,a),p(r,d,b),p(x,d,b),col,kind)
  for(const d of [back-.046,.048]){
    const dir=d>0?1:-1
    bar(-w,w,d,14.083,.279,.268,ivory)
    for(let j=0;j<12;j++){
      const x=(j-5.5)*3.725
      panel(x-1.554,x+1.554,d,11.108,13.282,0x3d5657)
      for(let k=0;k<=5;k++)bar(x-1.471+k*.589,x-1.435+k*.589,d+.071*dir,12.21,.054,2.126,0xb8bbb3)
      bar(x-1.549,x+1.549,d+.072*dir,12.499,.066,.057,0xc8c6be)
      bar(x-1.583,x+1.583,d+.07*dir,11.055,.28,.109,ivory)
      if(j%2===1)bar(x+1.633,x+1.861,d+.075*dir,12.327,.222,3.216,red)
    }
  }
  for(const side of [-1,1]){
    const x=4.685*side
    bar(x-.336,x+.336,.681,5.827,1.354,6.736,ivory)
    bar(x-.23,x+.23,1.376,6.017,.11,7.51,red)
    for(let i=0;i<4;i++){
      const u=(7.177+4.274*i)*side
      panel(u-2.171,u+2.171,.647,2.461,10.641,ivory,106)
      for(let j=0;j<2;j++){
        const a=3.438+3.87*j
        panel(u-1.821,u+1.821,.686,a,a+2.217,0x465b5a)
        for(let k=-3;k<=3;k++)bar(u+k*.552-.02,u+k*.552+.02,.739,a+1.12,.069,2.219,0xc3c5bd)
        bar(u-1.834,u+1.834,.741,a+1.454,.087,.077,0xcccbc4)
        bar(u-1.866,u+1.866,.766,a-.027,.323,.109,0xccc7be)
      }
      bar(u-1.722,u+1.722,.705,6.039,.072,.486,red)
      bar(u+1.979*side-.113,u+1.979*side+.113,.756,6.454,.289,8.142,red)
    }
  }
  // The arched south window runs through the two levels over the
  // entrance. Mount the blue faculty board on the retained door beam.
  panel(-4.972,4.972,.712,5.924,14.127,ivory,106)
  const cap=(u:number)=>8.809+4.214*Math.sqrt(Math.max(0,1-u*u/21.16))
  for(let j=0;j<20;j++){
    const a=lerp(-4.6,4.6,j/20),b=lerp(-4.6,4.6,(j+1)/20)
    m.quad(p(a,1.413,6.315),p(b,1.413,6.315),p(b,1.413,cap(b)),p(a,1.413,cap(a)),
      [0x516969,0x3d5457,0x405f61,0x5a6e68][j%4])
    m.beam(p(a,1.452,cap(a)),p(b,1.452,cap(b)),.382,.291,ivory)
    bar(a-.023,a+.023,1.458,(6.281+cap(a))/2,.048,cap(a)-6.281,0xb6bcb6)
    m.quad(p(a,1.43,cap(a)),p(b,1.43,cap(b)),p(b,.688,cap(b)),p(a,.688,cap(a)),0xc6c2b9)
  }
  for(const y of [7.612,8.786,9.966,11.146,12.326]){
    const w=y<=8.809?4.612:4.6*Math.sqrt(1-((y-8.809)/4.214)**2)
    bar(-w,w,1.481,y,.079,y===9.966?.197:.056,0xb7bbb5)
  }
  for(const side of [-1,1]){
    const x=4.756*side
    bar(x-.193,x+.193,1.368,7.573,.394,2.605,ivory)
    bar(x-.204,x+.204,1.304,11.455,.401,5.078,red)
  }
  bar(-5.05,5.05,1.391,6.209,2.726,.26,0xd8d2c6)
  bar(-5.063,5.063,2.861,6.102,.193,.793,0x315986)
  write?.(m,'水利与土木工程学院',(u,v)=>p((u-4)*.964,2.978,6.371-.551*v),0xe4d6a2)
  bar(-5.062,5.062,1.097,13.924,.799,1.137,ivory)
  write?.(m,'第二教学大楼',(u,v)=>p((u-2.5)*1.153,1.523,14.291-.69*v),0x534c42)
  for(const side of [-1,1]){
    const l=side*2.083,r=side*4.342
    panel(l,r,1.011,3.056,5.987,0x283738)
    for(let j=0;j<15;j++){
      const x=lerp(l,r,j/14)
      bar(x-.016,x+.016,1.078,4.473,.046,2.951,0x8e9490)
    }
    for(const y of [3.232,4.039,5.652])bar(l,r,1.086,y,.059,.048,0xa6aaa2)
  }
}

// The red-and-pale brick corner and exterior flight seen at 05:23.5
// belong to 371878330, across the road. A return wall at the upper
// landing avoids inventing a passable interior behind the signed shell.
function wood(s:SurfaceData,lot:Make,place?:Place){
  const m=lot([-1129,5,-193],'扬子江路 · 木材教学实践基地东南外梯')
  if(m)m.finishKind=105
  const site=new Site(s,m,'teach-wood')
  // At 05:23–05:25.5 the flight enters the shadow of the arcade
  // almost at the first tread. Six bays of open brick frame its return.
  const low=3.092,high=6.573,left=-.82,right=.82
  const corner=-1124.246,edge=-191.59,red=0x935344
  const centre=-193.36,south=-190.87,north=-197.8
  const west=-1125.976,east=-1122.539
  const p:Frame=(u,d,y)=>[-1123.51-d,y,centre-u]
  const approach=(u:number,r:number)=>{
    const x=lerp(west,east,u)
    const z=-181.72+.169742*(x+1123.63)-3.91
    return mix(site.ground([x,0,z],.119),[x,low,south],r)
  }
  for(let i=0;i<7;i++){
    const l=i/7,r=(i+1)/7
    site.panel(approach(l,0),approach(r,0),approach(r,1),approach(l,1),1,5)
  }
  // Soil on both sides meets the ramp. The outer verge drops onto the
  // old lawn beyond the two trees rather than exposing a concrete fin.
  for(const side of [0,1]){
    const bank=(u:number,d:number)=>{
      const p:P=d<=1?approach(side,d):[east,low,lerp(south,north,d-1)]
      const q=site.ground([p[0]+(side?3.235:-2.437),0,p[2]-.338],.048)
      return mix(up(p,-.021),q,u)
    }
    for(let k=0;k<(side?16:8);k++){
      const a=k/8,b=(k+1)/8
      const l=bank(0,a),r=bank(0,b),v=bank(1,b),u=bank(1,a)
      if(side)site.top(l,u,v,r,0x849452,4)
      else site.top(u,l,r,v,0x859156,4)
      m?.beam(l,r,.077,.082,0xb5b1a6)
      if(m)for(let j=0;j<8;j++)
        m.plant(bank(.114+.821*m.rand(),lerp(a,b,m.rand())),.216+.219*m.rand(),j%3?0:1)
    }
    if(!side){
      const base=bank(.324,.151)
      const sign:Frame=(u,d,h)=>[base[0]+u*.986-d*.168,base[1]+h,base[2]+u*.168+d*.986]
      if(m){
        m.beam(sign(-.431,-.098,-.043),sign(.431,-.098,-.043),.311,.291,0x782338)
        mapLectern(m,sign)
      }
      else{
        const a=sign(-.428,.081,0),b=sign(.428,.081,0)
        site.wall(a,b,up(b,1.12),up(a,1.12))
      }
    }
  }
  const apron=(x:number,z:number):P=>[x,low,z]
  site.panel(apron(-1131.95,south),apron(east,south),apron(east,north),apron(-1131.95,north),9,6)
  for(const [x,z,u,v]of [[-1131.95,south,west,south],[-1131.95,north,east,north]])
    site.skirt(apron(x,z),apron(u,v))
  const run=7.416,landing=8.44
  site.stair(p,left,right,0,run,low,high,22)
  site.top(p(left,run,high),p(right,run,high),p(right,landing,high),p(left,landing,high),0xb2aba0)
  for(const u of [left,right]){
    const a=p(u,0,low),b=p(u,run,high),c=p(u,landing,high)
    site.wall(a,b,up(b,.786),up(a,.786),0xe0dbd1)
    site.wall(b,c,up(c,.786),up(b,.786),0xe0dbd1)
    if(m){
      m.beam(up(a,.793),up(b,.793),.156,.093,0xc4c3bb)
      m.beam(up(b,.793),up(c,.793),.156,.093,0xc4c3bb)
      m.beam(up(a,-.098),up(b,-.098),.134,.213,0xb6b1a8)
      for(let k=1;k<=5;k++)m.beam(up(a,k*.133),up(b,k*.133),.044,.012,0xb6afa5)
    }
  }
  // Flights have visible soffits and an upper deck on each side of the
  // opening. The flat paving below stays continuous under the head.
  for(const [a,b]of [[0,run],[run,landing]]){
    const lower=(u:number,d:number)=>p(u,d,lerp(low,high,Math.min(1,d/run))-.166)
    site.wall(lower(left,a),lower(right,a),lower(right,b),lower(left,b),0xaaa89f)
  }
  const point=(z:number,y:number,d=0):P=>[corner+d,y,z]
  const top=10.467,end=-220.281
  const leftEdge=(z:number):P=>[-1132.241-(z+191.59)*.0208,top,z]
  const roofA=point(-191.573,top),roofB=point(end,top)
  if(m){
    m.quad(roofA,roofB,leftEdge(end),leftEdge(-191.573),0xc9c5b9,107)
    m.quad(point(end,1.487),roofB,leftEdge(end),up(leftEdge(end),1.487-top),red,106)
    m.quad(point(-197.798,1.487),point(-197.798,high),up(leftEdge(-197.798),high-top),up(leftEdge(-197.798),1.487-top),red,106)
  }else for(const [a,b]of [[point(-197.8,1.22),point(end,1.22)],[point(end,1.22),up(leftEdge(end),1.22-top)],
    [up(leftEdge(-197.8),1.22-top),point(-197.8,1.22)]])site.wall(a,b,up(b,top-1.22),up(a,top-1.22))
  const hood=(x:number,z:number):P=>[x,high,z]
  for(const [a,b]of [[-191.58,centre-left],[centre-right,north]]){
    const l=hood(-1131.95,a),r=hood(corner,a),q=hood(corner,b),v=hood(-1131.95,b)
    site.top(l,r,q,v,0xbfb7aa)
    m?.quad(up(l,-.143),up(v,-.143),up(q,-.143),up(r,-.143),0xa39b8b)
    m?.beam(up(l,-.068),up(r,-.068),.09,.154,0xb4ab9b)
    m?.beam(up(v,-.068),up(q,-.068),.09,.154,0xb4ab9b)
  }
  if(!m){
    const a=hood(-1131.61,centre-right-.025),b=hood(-1131.61,centre-left+.025)
    site.wall(a,b,up(b,2.53),up(a,2.53))
  }
  for(const z of [-191.87,-197.55]){
    const l=apron(corner-.294,z+.206),r=apron(corner+.294,z+.206)
    const a=up(l,0),b=up(r,0)
    a[2]-=.412;b[2]-=.412
    if(m){
      m.solid([l,r,b,a],high-low,red)
      for(let k=0;k<20;k++){
        const c=up(k%2?l:r,k*.18+.067)
        m.box(up(c,.015),.263,.055,.059,0xd3bc9f)
      }
      // The brick returns curve into the soffit on both faces of the pier.
      const haunch=(p:Frame)=>{
        const rim=(t:number,d:number)=>p(.45*(1-Math.cos(t)),d,high-.588+.433*Math.sin(t))
        const cap=(t:number,d:number)=>p(.45*(1-Math.cos(t)),d,high-.119)
        for(let i=0;i<8;i++){
          const a=i*Math.PI/16,b=(i+1)*Math.PI/16
          m.quad(rim(a,0),rim(b,0),cap(b,0),cap(a,0),red,106)
          m.quad(rim(a,.276),rim(b,.276),cap(b,.276),cap(a,.276),red,106)
          m.quad(rim(a,0),rim(a,.276),rim(b,.276),rim(b,0),i%2?0x996053:0x863f31,106)
        }
      }
      if(z> -193)haunch((u,d,h)=>[corner-.294-u,h,z+.206-d])
      haunch((u,d,h)=>[corner+.294-d,h,z+(z> -193?-1:1)*(.206+u)])
    }else for(const [u,v]of [[l,r],[r,b],[b,a],[a,l]])site.wall(u,v,up(v,high-low),up(u,high-low))
  }
  if(m){
    // 05:24. Cane-coloured headers and dark red stretchers wrap the
    // ground floor. The upper ribbon returns as a white tiled balcony.
    const field=(a:number,b:number,l:number,h:number,d:number,col:number,k=105)=>
      m.quad(point(a,l,d),point(b,l,d),point(b,h,d),point(a,h,d),col,k)
    field(-197.8,end,1.243,6.538,0,0x894d42,106)
    for(let i=0;i<20;i++)for(let j=0;j<47;j++){
      const z=-197.876-j*.475-(i%2)*.235
      field(z,z-.219,2.904+i*.17,2.983+i*.17,.014,(i+j)%5?0xd2b5a3:0xb99883)
    }
    for(const [l,h]of [[6.438,7.638],[9.387,top]])
      field(-197.8,end,l,h,.233,0xd5d3ca,106)
    field(-197.8,end,7.638,9.387,-.173,0x53605c)
    for(let i=0;i<5;i++){
      const z=-198.081-i*4.413
      for(let k=0;k<2;k++){
        const a=z-.481-k*1.752,b=a-1.066
        field(a+.052,b-.052,3.394,5.163,.029,0xbdb6a6)
        field(a,b,3.453,5.092,.043,0x3f4a49)
        for(let p=0;p<8;p++){
          const t=lerp(a,b,(p+.5)/8)
          field(t,t-.021,3.414,5.127,.068,0x969d99)
        }
        for(let p=0;p<3;p++)field(a,b,3.928+p*.387,3.961+p*.387,.079,0x9d9b90)
      }
      for(let k=0;k<23;k++){
        const t=z-.187*k
        field(t,t-.025,7.63,9.41,.182,0xa3a6a0)
      }
      for(let k=1;k<5;k++)field(z,z-4.291,7.616+k*.358,7.649+k*.358,.194,0xbbbbb0)
      field(z+.113,z-.173,7.635,9.403,.147,0xa18b77)
      m.pipe(point(z,2.189,.166),point(z,6.321,.166),.058,0xbdb9b0,7)
      m.pipe(point(z,6.321,.166),point(z,6.648,.414),.061,0xbab9b1,7)
      m.pipe(point(z,6.648,.414),point(z,10.515,.414),.058,0xbfbbb0,7)
      if(i===1||i===2||i===4){
        m.box(point(z-1.942,5.714,.257),.457,.682,.968,0xd5d3c9)
        m.pipe(point(z-2.09,5.714,.493),point(z-2.09,5.714,.509),.241,0x606562,11,true)
        for(let n=0;n<6;n++)field(z-1.851,z-2.327,5.529+n*.077,5.544+n*.077,.514,0xa1a39a)
      }
    }
    // Red wall and metal entrance grille behind, not across, the stair.
    m.box([-1131.523,4.512,-194.679],.104,3.792,5.854,0x6c4739)
    m.box([-1131.46,4.077,-194.612],.054,2.692,3.716,0x565f5d)
    for(let i=0;i<26;i++)m.box([-1131.422,4.224,-196.374+i*.141],.042,2.381,.022,0x909a93)
    for(const h of [3.123,4.367,5.343])m.box([-1131.401,h,-194.64],.087,.049,3.631,0x867e6e)
    // Alternating pale runners around the white openwork screen.
    const brick=(x:number,y:number,z:number,ink:number)=>m.box([x,y,z],.24,.078,.05,ink)
    for(const h of [6.91,10.01]){
      m.box([-1128.125,h,edge-.086],8.24,.913,.372,red)
      for(let j=0;j<5;j++)for(let k=0;k<19;k++)brick(-1132.087+k*.427+(j%2)*.175,h-.344+j*.17,edge+.116,0xd0b59d)
    }
    for(const x of [-1131.98,corner])m.box([x,8.442,edge-.15],.482,2.30,.417,red)
    for(let i=0;i<=42;i++)m.box([-1131.759+i*.1735,8.448,edge-.092],i%7?.041:.082,2.255,.164,0xdedbd0)
    for(let i=0;i<=13;i++)m.box([-1128.115,7.351+i*.169,edge-.091],7.294,.04,.166,0xe7e3d6)
    // The upper east face is white tile with a recessed barred opening.
    for(const [y,h]of [[7.046,1.078],[9.929,1.068]])
      m.box([corner,y,-194.668],.503,h,6.291,0xe0ddd2)
    for(let j=0;j<36;j++)m.box([corner+.119,8.49,-197.72+j*.174],.034,1.87,.024,0x9b9c98)
    for(let j=0;j<4;j++)m.box([corner+.137,7.776+j*.406,-194.688],.041,.023,6.182,0xb7b6ad)
    m.box([-1131.731,7.82,centre],.108,2.54,1.704,0x52453c)
    m.box([-1131.662,8.119,centre],.054,1.51,1.524,0x344547)
    m.box([-1131.619,7.83,centre],.037,2.49,.047,0x806555)
    for(const [x,z]of [[-1132.08,-191.54],[corner-.138,-197.777]])
      m.pipe([x,low,z],[x,10.4,z],.047,0xb9b8b1,7)
  }
  site.close(place)
}

// 04:48.5–04:52.5. Extend the existing wing paving to the kerb.
// The south doors, east drive (860508655.0), stairs and old tree rows
// remain on their own footprints. Gaps in the pavers are tree wells.
function activity(s:SurfaceData,lot:Make,place?:Place,write?:Write){
  const m=lot([-974,5,-187],'扬子江路 · 华山学生活动中心南广场')
  const site=new Site(s,m,'teach-activity')
  const rim=(x:number)=>x< -977.28?-168.44+(x+977.28)*3.28/21.5:
    -160.71+(x+959.77)*(x< -959.77?3.82/17.51:8.84/39.62)-3.91
  const rear=-186.235
  const point=(x:number,z:number):P=>{
    const drive=Math.max(0,Math.min(1,(Math.abs(x+959.77-.0729*(z+160.71))-2.16)/.74))
    const r=Math.max(0,Math.min(1,(z-rear)/1.65))
    // The original arrival sits on the drive. Let the pavers meet
    // the service road before the doorway and lift the pedestrian
    // apron outside that lane.
    const edge=clamp((z+181.25)/7.45)
    return [x,s.height(x,z)+lerp(.012+.068*edge,lerp(.059,.153,r),drive),z]
  }
  const wells=[[-979.4,-171.9],[-980.85,-178.97],[-977.24,-175.782],[-975.3,-181.2],[-974.07,-175.52],
    [-955.5,-182.5],[-954.9,-173.8],[-953.4,-166.4]]
  const corners=(a:number,b:number,n:number,k:number)=>{
    const list=k?[a,b,-181.66,-184.17]:[a,b,-983.51,-977.32]
    for(const p of wells)for(const v of [-.812,.812])list.push(p[k]+v)
    for(let i=1;i<n;i++){
      const y=lerp(a,b,i/n)
      if(!list.some(x=>Math.abs(y-x)<.241))list.push(y)
    }
    return [...new Set(list)].sort((a,b)=>a-b)
  }
  const xs=corners(-986.94,-951.515,26,0),zs=corners(rear,-162,18,1)
  const well=(x:number,z:number)=>wells.some(([u,v])=>Math.abs(x-u)<.81&&Math.abs(z-v)<.81)
  for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
    const x=xs[i-1],u=xs[i],a=zs[j-1],b=zs[j],left=rim(x),right=rim(u)
    const back=x< -983.51?-181.66:x< -977.32?-184.17:rear
    if(a<back)continue
    if(a>=right||well((x+u)/2,(a+b)/2))continue
    const l=point(x,Math.min(b,left)),r=point(u,Math.min(b,right))
    const p=point(u,a),q=point(x,a)
    const z=(a+b)/2,xc=(x+u)/2
    const drive=Math.abs(xc+959.77-.0729*(z+160.71))<2.42
    const ink=drive?0xb1a398:xc< -982.22||z>rim(xc)-4.49?0xbfbbae:
      [0xbd9d8a,0xb99480,0xbe9d8a,0xc09f8c][(i+j*3)%4]
    if(a>=left){
      const h=point(lerp(x,u,(a-left)/(right-left)),a)
      if(m)m.tri(h,r,p,ink,107)
      else site.deck.push(...h,...r,...p)
    }else if(b>left&&b<right){
      const h=point(lerp(x,u,(b-left)/(right-left)),b)
      site.top(h,r,p,q,ink)
      if(m)m.tri(q,l,h,ink,107)
      else site.deck.push(...q,...l,...h)
    }else site.top(l,r,p,q,ink)
    if(m){
      if(well(x-.012,z))m.beam(q,l,.128,.09,0xaea99b)
      if(well(u+.012,z))m.beam(r,p,.128,.09,0xaea99b)
      if(well(xc,a-.012))m.beam(p,q,.128,.09,0xaea99b)
      if(well(xc,b+.012))m.beam(l,r,.128,.09,0xaea99b)
      if(i===1)m.quad(l,q,up(q,-.26),up(l,-.26),0x9d978b)
      if(a===back&&back!==rear)m.quad(p,q,up(q,-.26),up(p,-.26),0x9d978b)
      if(i===xs.length-1)m.quad(r,p,up(p,-.26),up(r,-.26),0x9d978b)
    }
  }
  for(let j=1;j<xs.length;j++){
    const a=xs[j-1],b=xs[j]
    site.skirt(point(a,rim(a)),point(b,rim(b)),0,0xaaa590,false)
  }
  // The lectern and the nearest trees share a small planted island.
  const island=[[-972.213,-176.42],[-972.124,-175.052],[-972.815,-174.39],[-975.39,-173.19],[-976.41,-172.969],[-978.31,-173.68],
    [-979.04,-175.43],[-979.36,-176.19],[-979.1,-176.726],[-978.04,-177.03],
    [-976.94,-177.287],[-973.356,-176.82],[-972.786,-176.706]].map(([x,z])=>up(point(x,z),.114))
  const center=up(point(-975.78,-175.782),.123)
  for(let i=0;i<island.length;i++){
    const a=island[i],b=island[(i+1)%island.length]
    if(m){
      m.beam(up(a,-.015),up(b,-.015),.159,.205,0xb8b5aa)
      m.tri(center,b,a,0x898058,4)
      for(let j=0;j<5;j++)m.plant(mix(center,mix(a,b,m.rand()),.63+.27*m.rand()),.182+.136*m.rand(),j%2?1:3)
    }else site.deck.push(...center,...b,...a)
  }
  // 29 centre sightings in f0579–0585. Use each XZ intersection but
  // seat the base and the matching collision cylinder on the local apron.
  for(const [x,z]of [[-971.625,-176.08],[-970.318,-176.244],[-968.731,-176.404],
      [-967.073,-176.545],[-965.804,-176.621],[-964.548,-176.865]]){
    const p=point(x,z)
    const at=(j:number,h:number,r:number):P=>[x+r*Math.cos(j*Math.PI/5),p[1]+h,z+r*Math.sin(j*Math.PI/5)]
    if(m)m.pipe(up(p,-.019),up(p,.072),.186,0x807d77,10,true)
    for(let j=0;j<10;j++){
      if(!m){
        const a=at(j,0,.189),b=at(j+1,0,.189)
        site.wall(a,b,up(b,.428),up(a,.428))
      }else{
        const ring=(j:number,k:number)=>at(j,.256-.216*Math.cos(k*Math.PI/7),.216*Math.sin(k*Math.PI/7))
        for(let k=1;k<6;k++)m.quad(ring(j,k),ring(j+1,k),ring(j+1,k+1),ring(j,k+1),k<3?0x82847e:0xa6a8a2)
        m.tri(ring(j,6),ring(j+1,6),up(p,.472),0xb9bab3)
      }
    }
  }
  // The tilted display faces diagonally out across the new entrance.
  // Its right fold and the lamp finial are observed independently.
  const desk=up(point(-972.596,-175.142),.116)
  const lectern:Frame=(u,v,h)=>[desk[0]+.9225*u+.675*v,desk[1]+h,desk[2]-.84375*u+.738*v]
  const pole=point(-972.26,-175.756)
  const lamp=(u:number,h:number):P=>[pole[0]+u,pole[1]+h,pole[2]+u*.534]
  if(m){
    mapLectern(m,lectern)
    const iron=0x52463e
    m.pipe(lamp(0,.085),lamp(0,3.105),.044,iron,8,true)
    m.pipe(lamp(0,.118),lamp(0,.414),.089,iron,7,true)
    m.pipe(lamp(0,2.996),lamp(.437,2.996),.038,iron,7,true)
    m.pipe(lamp(.437,3.03),lamp(.437,2.889),.023,iron,6)
    for(const [a,b,r,k]of [[2.615,2.665,.091,iron],[2.665,2.842,.119,0xddd4c4],[2.842,2.889,.142,iron]])
      m.pipe(lamp(.437,a),lamp(.437,b),r,k,8,true)
  }else{
    const block=(p:P[],h:number)=>{
      for(let i=0;i<p.length;i++){
        const a=p[i],b=p[(i+1)%p.length]
        site.wall(a,b,up(b,h),up(a,h))
      }
    }
    block([lectern(-.461,-.34,0),lectern(.461,-.34,0),lectern(.461,.382,0),lectern(-.461,.382,0)],1.409)
    block([[-.084,-.084],[.084,-.084],[.084,.084],[-.084,.084]].map(([a,b])=>[pole[0]+a,pole[1],pole[2]+b]),3.105)
  }
  if(m){
    for(const [x,z,y]of [[-971.97,-188.6,2.043],[-973.21,-196.36,2.132],[-973.21,-201.95,2.497]]){
      for(let i=0;i<36;i++){
        const r=.929*Math.sqrt(m.rand()),a=i*2.4
        m.plant([x+r*Math.cos(a),y,z+r*Math.sin(a)],.224+.175*m.rand(),i%2?2:3)
      }
    }
    for(const [x,z]of wells)for(let j=0;j<10;j++){
      if(x===-977.24||x===-974.07)continue
      const t=j*Math.PI/5
      m.plant(site.ground([x+.56*Math.cos(t),0,z+.56*Math.sin(t)],.015),.257+.078*m.rand(),j%2?2:3)
    }
    activityDetails(m,write)
  }
  activityBay(site)
  hallPassage(site)
  activityArcade(site)
  site.close(place)
}

// Pass through the covered ground storey, then turn toward the exterior
// stair at the north-west corner. Retain the original broad entry steps.
function hallPassage(site:Site){
  const {m}=site
  const q=(x:number,z:number,h=2.616):P=>[x,h,z]
  const front=-206.275,turn=-212.54,back=-217.964,edge=-975.546,west=-977.297
  const floor=(l:number,r:number,a:number,b:number)=>
    site.panel(q(l,a),q(r,a),q(r,b),q(l,b),Math.ceil((r-l)/1.122),Math.ceil((a-b)/.998),[0xc9c4b8,0xcecbc1,0xc2bcad])
  const turnX=-978.921
  site.panel(q(west,front),q(jambX,front),q(jambX,turn),q(turnX,turn),6,6)
  floor(edge,jambX,turn,back)
  floor(-977.36,edge,turn,back)
  const end=-216.862
  // 08:57.5 confirms the tower is solid. Daylight comes through the
  // opening west of it, alongside the foot of the outdoor return stair.
  const over=q(-977.36,end),apron=q(-979.58,end,2.405)
  const exit=q(-982.02,end,2.38714),corner=q(-982.02,-213.254,2.502)
  site.panel(q(turnX,turn),q(-977.36,turn),over,apron,2,4)
  const join=[exit,q(-981.8825,end,2.38902),q(-981.115,end,2.39531),q(-980.3475,end,2.40063),apron]
  const start=join.map(p=>mix(corner,q(turnX,turn),(p[0]-exit[0])/(apron[0]-exit[0])))
  for(let i=1;i<join.length;i++)site.panel(start[i-1],start[i],join[i],join[i-1],1,4)
  site.skirt(corner,exit,0,0x978c78,false)
  site.skirt(corner,q(turnX,turn))
  site.skirt(q(-977.36,back),over)
  const lining=(a:P,b:P,top:number,ink:number)=>{
    const h=top-a[1]
    site.wall(a,b,up(b,h),up(a,h),ink)
    m?.beam(up(a,.122),up(b,.122),.105,.257,0x837264)
  }
  lining(q(jambX,front),q(jambX,back),5.779,0xad6b62)
  lining(q(west,front),q(turnX,turn),5.775,0xb2796f)
  lining(q(-977.36,back),q(jambX,back),5.775,0xad6c61)
  for(const x of [-976.27,-972.38]){
    const p=(i:number):P=>q(x+.238*Math.sin(i*Math.PI/4),-205.135+.238*Math.cos(i*Math.PI/4),2.152)
    if(!m)for(let i=0;i<8;i++)site.wall(p(i),p(i+1),up(p(i+1),3.73),up(p(i),3.73))
  }
  if(!m)return
  m.box([-974.23,4.164,back+.026],3.96,1.912,.058,0xddd5c9)
  m.box([-974.23,4.164,back+.071],3.811,1.788,.054,0x365f50)
  for(let i=0;i<=4;i++)m.box([-976.139+.9545*i,4.164,back+.125],.065,1.882,.041,0xc4c1b5)
  // The soffit, beams and bridge are independent of the retained roof.
  m.box([-974.23,5.952,-212.142],6.23,.352,11.816,0xc9c4b6)
  for(let i=0;i<5;i++)m.box([-974.23,5.702,-206.728-2.62*i],6.29,.186,.235,0xaaa396)
  for(let j=0;j<3;j++){
    const z=-208.09-j*3.61
    m.box([-974.309,5.733,z],1.123,.073,.194,0xece8d4)
    m.box([jambX-.051,4.204,z],.066,1.883,2.068,0xddd8c9)
    m.box([jambX-.09,4.204,z],.031,1.755,1.954,0x2b443d)
    m.box([jambX-.122,4.204,z],.048,1.807,.055,0xada494)
  }
  const z=-205.913
  for(const [l,r]of [[-977.586,-971.048],[-971.134,-969.78]]){
    m.box([(l+r)/2,6.858,z],r-l,1.174,.535,0xb47770)
    m.box([(l+r)/2,9.344,z],r-l,.714,.603,0xe0dbce)
    for(let i=0;i<5;i++){
      const u=lerp(l,r,i/5),v=lerp(l,r,(i+1)/5)
      m.beam(q(u,z-2.906,8.223),q(v,z-2.906,8.223),.185,1.564,0x242b28)
      m.beam(q(u,z-.076,8.864),q(u,z-2.95,8.864),.113,.168,0x908076)
    }
  }
  m.box([-970.646,8.952,z+.223],.612,12.688,.533,0xa86460)
  m.box([-970.646,14.101,z+.223],.623,.403,.552,0xd5cbb8)
  m.box([-970.646,14.461,z-4.026],.562,1.575,8.474,0xb57e74)
  m.box([-969.469,14.01,z+.087],2.164,.444,.612,0xd5cbb8)
  m.box([-970.651,6.29,z+.254],.714,.584,.574,0xe1d6ca)
}

// 04:37 and 04:38.5. The green curved glazing belongs to the east
// wing at the point of the angled plan, behind the five parked cars.
function activityBay(site:Site){
  const {m}=site
  const axis=-936.141
  const at=(u:number,d:number,h:number):P=>[axis+u,h,-192.29+d]
  const bow=(u:number,h:number,d=0)=>at(u,Math.sqrt(7.54*7.54-u*u)-2.913+d,h)
  const jamb=(u:number)=>-Math.abs(u)*.991
  const centre=6.133,high=13.733,span=6.108
  for(const x of [-5.124,0,5.124]){
    const p=bow(x,1.519,-.791)
    const low=site.ground(p,-.182),h=centre-low[1]
    if(m){
      m.pipe(low,up(low,h),.281,0xb2776d,11,true)
      m.pipe(up(low,.32),up(low,.415),.311,0x9f8577,11)
    }else for(let i=0;i<8;i++){
      const point=(j:number):P=>[low[0]+.284*Math.sin(j*Math.PI/4),low[1],low[2]+.284*Math.cos(j*Math.PI/4)]
      const l=point(i),r=point(i+1)
      site.wall(l,r,up(r,h),up(l,h))
    }
  }
  if(!m)return
  const top=20
  for(let i=0;i<top;i++){
    const a=lerp(-span,span,i/top),b=lerp(-span,span,(i+1)/top)
    const panel=(l:number,r:number,d:number,ink:number,k=106)=>
      m.quad(bow(a,l,d),bow(b,l,d),bow(b,r,d),bow(a,r,d),ink,k)
    panel(centre,7.148,.048,0xb17470)
    panel(7.148,9.717,0,[0x1d4d3e,0x305d4e,0x286045,0x355b51][(i*7)%4],105)
    panel(9.717,10.485,.048,0xb67872)
    panel(10.485,12.925,0,[0x30584b,0x2f624b,0x315d4f][i%3],105)
    panel(12.925,high,.048,0xb2756f)
    m.quad(bow(a,centre),bow(b,centre),at(b,jamb(b),centre),at(a,jamb(a),centre),0xbdb3a2,104)
    m.quad(bow(a,high),bow(b,high),at(b,jamb(b),high),at(a,jamb(a),high),0xc5bdb1,104)
    for(const [l,r]of [[7.147,9.718],[10.484,12.926]]){
      m.pipe(bow(a,l,.033),bow(a,r,.033),.027,0xc0bdb1,5)
      for(const h of [l,l+1.29,r])m.beam(bow(a,h,.021),bow(b,h,.021),.092,.049,0xd7d0c3)
    }
  }
  for(const u of [-span,span]){
    const p=bow(u,centre),q=at(u,jamb(u),centre)
    m.quad(p,q,up(q,high-centre),up(p,high-centre),0xb87a72,106)
    m.pipe(up(p,-.011),up(p,high-centre+.023),.119,0xa76861,7)
    m.beam(up(p,.262),up(q,.262),.083,.368,0xd1c8bb)
  }
  for(const [a,b]of [[-span,-.15],[.15,span]]){
    const front=(u:number,y:number)=>at(u,jamb(u)+.411,y)
    m.quad(front(a,1.27),front(b,1.27),front(b,centre),front(a,centre),0xb7776d,106)
    for(let i=0;i<3;i++){
      const l=lerp(a,b,(i+.26)/3),r=l+.771
      const glass=(u:number,y:number)=>at(u,jamb(u)+.443,y)
      m.quad(glass(l,3.26),glass(r,3.26),glass(r,5.21),glass(l,5.21),0x23473d,105)
    }
  }
}

// The bridge soffit and the colonnade are at different depths. The
// first three columns follow the measured dogleg in f0578–0584.
const hallPiers=[[-978.701,-195.592],[-972.817,-198.341],[-966.36,-199.285],
  [-959.69,-200.27],[-952.96,-201.26]]
function activityArcade(site:Site){
  const m=site.m
  // The west cheek is visible below the bridge. Keep the route into
  // the through-passage open between this return and the east jamb.
  for(const [l,r,a,b,top] of [
    [-976.765,-976.331,-206.185,-201.499,5.719],
    [-972.486,-965.608,-206.151,-203.277,6.423]
  ]){
    const corners=[[l,b],[r,b],[r,a],[l,a]].map(([x,z])=>site.ground([x,0,z],-.083))
    const low=Math.min(...corners.map(p=>p[1]))
    if(m){
      m.box([(l+r)/2,(top+low)/2,(a+b)/2],r-l,top-low,b-a,0xb5827b)
      m.box([(l+r)/2,3.014,b+.033],r-l,.326,.124,0x9b8378)
    }else for(let i=0;i<4;i++){
      const p=corners[i],q=corners[(i+1)%4]
      site.wall(p,q,up(q,top-q[1]),up(p,top-p[1]))
    }
  }
  for(const [x,z] of hallPiers){
    const base=site.ground([x,0,z],-.08)
    // Continue the stem through the existing stair nosing to its foot.
    const h=5.91-base[1]
    if(m){
      m.box([x,base[1]+h/2,z],.476,h,.536,0xe6e1d6)
      m.box([x,5.797,z],.559,.209,.617,0xf0e9dc)
      m.box([x,base[1]+.263,z],.533,.504,.598,0xa49b8e)
      m.box([x,4.22,z+.271],.037,2.788,.012,0xcac6ba)
    }else{
      const corners=[[-.238,-.268],[.238,-.268],[.238,.268],[-.238,.268]]
        .map(([a,b]):P=>[x+a,base[1],z+b])
      for(let i=0;i<4;i++){
        const a=corners[i],b=corners[(i+1)%4]
        site.wall(a,b,up(b,h),up(a,h))
      }
    }
  }
  if(!m)return
  // A deep exterior return separates the two open gallery bays.
  // The existing walking surface and north-west exit remain continuous.
  m.box([-976.548,10.456,-203.842],.434,9.489,4.686,0xb7827d)
  m.box([-972.705,10.295,-204.414],.416,8.805,3.808,0xe2d2c5)
  for(const y of [6.919,10.825,14.543]){
    m.box([-974.579,y,-204.472],3.939,.241,4.647,0xcebbb0)
    m.box([-974.579,y-.119,-202.236],3.967,.239,.309,0xe1d7c7)
    for(const z of [-205.713,-204.227,-202.752])
      m.box([-974.579,y-.211,z],3.925,.211,.234,0x9f8b80)
  }
  for(const y of [7.352,11.207])
    m.box([-974.579,y,-202.31],3.861,.607,.231,0xc0988c)
  // A low bridge, with daylight above it on the drum side.
  m.box([-978.501,9.732,-202.923],3.835,.349,3.372,0xb5a69e)
  m.box([-978.501,10.134,-201.225],3.835,.627,.193,0xd1b7a8)
  for(let i=0;i<6;i++)
    m.box([-978.501,9.518,-201.465-.535*i],3.797,.193,.174,0x76645d)
  for(let i=0;i<13;i++)
    m.box([-980.316+.301*i,10.756,-201.221],.028,.692,.034,0x655e53)
  m.box([-978.501,11.103,-201.221],3.835,.053,.061,0x7d7468)
}

function activityDetails(m:Lot,write:Write|undefined){
  m.finishKind=105
  // Honour the observed column line, including the kink next to the
  // drum. End the portico at the return of the eastern wing.
  const lintel=(x:number)=>x< -972.817?-198.341-(x+972.817)*.4672:
    -198.341-(x+972.817)*.1465
  const frieze=(x:number,y:number,d=0):P=>[x,y,lintel(x)+d]
  for(const [i,[x,z]] of hallPiers.entries()){
    const x1=hallPiers[i+1]?.[0]??-950.452
    m.beam(frieze(x,6.246),frieze(x1,6.246),.536,.955,0xece6d8)
    m.beam(frieze(x,5.748),frieze(x1,5.748),.596,.066,0xb2a599)
    m.beam(frieze(x,6.745),frieze(x1,6.745),.572,.079,0xf2ecdf)
    m.beam([x,5.983,z],[x,5.983,-205.817],.31,.342,0xd1c4b2)
    const b=i ? .284 : .312
    for(let k=1;k<6;k++){
      const y=5.771+k*.158
      m.beam(frieze(x,y,b),frieze(x1,y,b),.009,.009,0xcfc6bb)
    }
    for(let k=1;k<24;k++){
      const a=lerp(x,x1,k/24)
      m.box(frieze(a,6.246,b),.012,.947,.012,0xd3ccbf)
    }
    if(i<4)for(const [k,ch] of [...['崇高理想','家国情怀','过硬本领','务实精神'][i]].entries())
      write?.(m,ch,(u,v)=>frieze(lerp(x,x1,.102+.208*k+.125*u),6.641-.773*v,b+.029),0xa8263c)
  }

  // The first sill is 2.18 m wide. The other bays repeat on a 3.91 m
  // pitch. The pink tiled returns cast real reveals around each light.
  const left=-972.634,right=-951.915,wall=-202.824
  const p=(x:number,y:number,d=0):P=>[x,y,wall+d]
  const strip=(a:number,b:number,l:number,h:number,d:number,depth:number,col:number)=>
    m.box(p((a+b)/2,(l+h)/2,d-depth/2),b-a,h-l,depth,col)
  strip(left,right,6.413,14.534,-.21,3.27,0xbe8c87)
  for(const [y,h] of [[6.571,.31],[10.48,.289],[14.346,.391]]){
    strip(left,right,y-h/2,y+h/2,.138,.425,0xe6ddce)
    strip(left,right,y-h/2-.069,y-h/2,.114,.395,0xa17f75)
  }
  for(let i=0;i<5;i++){
    const x=-970.835+i*3.91
    for(let j=0;j<=2;j++){
      const y=[4.061,7.798,11.851][j],t=[5.625,9.737,13.739][j]
      const d=j ? .035 : i<2 ? -.309 : -2.854
      const box=(a:number,b:number,l:number,h:number,z:number,depth:number,col:number)=>
        strip(x+a,x+b,y+l,y+h,d+z,depth,col)
      const span=t-y
      if(!j){
        // Keep both doorways in the existing ground-floor wall.
        if(i===2||i===4)continue
        box(-1.266,1.266,-.159,span+.148,.018,.548,0xdccdc2)
      }else{
        box(-1.806,1.814,-.791,-.046,0,.281,0xbf8e86)
        box(-1.806,1.814,span+.055,span+.489,0,.281,0xc69a90)
        for(const a of [-1.806,1.129])
          box(a,a+.677,-.048,span+.055,.03,.299,0xc3978f)
      }
      box(-1.159,1.159,-.049,span+.059,.038,.244,0xf0e5d6)
      for(let k=0;k<2;k++){
        const a=-1.081+k*1.097
        box(a,a+1.062,.031,span-.028,.056,.028,
          [0x496957,0x44604f,0x315845,0x56705a,0x3b5448][(i*2+j+k)%5])
        if((i+j+k)%4===1)
          for(let r=0;r<8;r++)box(a+r*.073,a+r*.073+.068,.043,span-.052,.068,.012,r%2?0x809077:0x6f846a)
        box(a,a+1.059,span-.342,span-.316,.077,.025,0xbcbfb1)
      }
      for(const a of [-1.116,-.018,1.081])box(a,a+.039,.018,span-.011,.091,.064,0xe2ded3)
      box(-1.239,1.239,-.14,-.043,.202,.381,0xe3dace)
      box(-1.225,1.225,-.194,-.139,.144,.29,0xa48277)
      if(!j&&i===1)for(let k=0;k<18;k++)
        box(-1.069+.124*k,-1.048+.124*k,.018,span-.021,.127,.019,0xc3c7b6)
      if(j&&i%2===1){
        box(1.182,2.731,.02,span-.035,.046,.238,0x756c61)
        for(let k=0;k<15;k++)box(1.185,2.726,.05+.121*k,.103+.121*k,.122,.094,0xd4cabe)
      }
      if(j===1&&(i===0||i===3||i===4)||j===2&&(i===2||i===4)||!j&&!i){
        const u=j?-.346:1.597,h=span+.389
        box(u-.462,u+.462,h-.289,h+.287,.382,.474,0xe0ddd0)
        m.pipe(p(x+u+.107,y+h,d+.391),p(x+u+.107,y+h,d+.418),.222,0x696c63,12,true)
        for(let a=-2;a<=2;a++)box(u+.096+.076*a,u+.114+.076*a,h-.158,h+.158,.43,.021,0xb7b5a7)
      }
    }
  }
  for(const x of [-972.482,-969.026,-961.242,-953.555]){
    m.box(p(x,14.385,-.046),.354,1.132,.444,0xba847d)
    m.box(p(x,14.943,-.046),.401,.105,.503,0xd8cbba)
  }
  m.box(p(-962.268,14.605,-.988),20.796,.161,2.713,0xe3d9c9)
  // In 04:52 the vertical brass lettering occupies an otherwise blank
  // bay on the southeast quadrant of the drum. Keep it tangent to the arc.
  const arc=(angle:number,r:number,y:number):P=>[-995.51+r*Math.cos(angle),y,-200.5+r*Math.sin(angle)]
  const band=(l:number,r:number,a:number,b:number,radius:number,col:number,finish=106)=>{
    const count=Math.ceil((r-l)/.057)
    for(let i=0;i<count;i++){
      const u=lerp(l,r,i/count),v=lerp(l,r,(i+1)/count)
      m.quad(arc(u,radius,a),arc(v,radius,a),arc(v,radius,b),arc(u,radius,b),col,finish)
    }
  }
  const l=.48,r=2.08,ang=.948
  band(l,r,5.913,6.68,18.93,0xe1d9ca)
  band(l,r,6.675,10.795,18.79,0xb17a76)
  band(l,r,10.79,11.52,18.79,0xe1d9ca)
  band(l,r,11.51,12.39,18.79,0x5a7270)
  band(l,r,12.385,12.998,18.94,0xd6d1c4)
  for(let i=0;i<32;i++){
    const a=l+.05*i,b=l+.05*(i+1)
    for(const [y,rad]of [[5.913,18.938],[12.395,18.947],[12.998,18.947]])
      m.quad(arc(a,18.15,y),arc(b,18.15,y),arc(b,rad,y),arc(a,rad,y),0xbbb5a7,104)
  }
  for(const t of [.54,.691,1.29,1.627,1.91]){
    band(t-.029,t+.029,7.614,9.332,18.832,0xe5e0d3,105)
    band(t-.025,t+.025,7.699,9.245,18.851,0x313c3e,105)
    band(t-.023,t+.023,7.739,9.205,18.865,0x1e453b,105)
    m.beam(arc(t-.031,18.874,7.625),arc(t+.031,18.874,7.625),.151,.055,0xddd1bd)
  }
  band(.784,1.184,2.728,5.913,18.66,0xab6c6b)
  for(const t of [.784,1.184]){
    m.pipe(arc(t,18.798,2.411),arc(t,18.798,12.968),.167,0xa96565,9)
    m.pipe(arc(t-.017,18.974,2.411),arc(t-.017,18.974,12.968),.056,0xe5d9cd,7)
  }
  for(const [i,ch]of [...'华山学生活动中心'].entries())
    write?.(m,ch,(u,v)=>arc(ang-.025*u,18.983,10.819-.613*i-.519*v),0x866437)
}

function mapLectern(m:Lot,p:Frame){
  const panel=(u:number,v:number)=>p(u,-.344+.721*v,1.409-.703*v)
  const stripe=(a:number,b:number,lo:number,hi:number,h:number,ink:number)=>
    m.quad(up(panel(a,lo),h),up(panel(b,lo),h),up(panel(b,hi),h),up(panel(a,hi),h),ink)
  m.beam(p(-.431,-.098,.288),p(.431,-.098,.288),.311,.382,0x853446)
  for(const d of [-.315,-.091])
    m.quad(p(-.431,d,.464),p(.431,d,.464),p(.431,d+.463,.706),p(-.431,d+.463,.706),0x782338)
  for(const u of [-.429,.429])
    m.quad(p(u,-.315,.462),p(u,-.091,.462),p(u,.372,.706),p(u,.148,.706),0x692534)
  stripe(-.47,.47,0,1,0,0x823147)
  stripe(-.189,.399,.081,.894,.019,0xd3cbaf)
  stripe(-.176,.386,.102,.875,.027,0x738573)
  for(let j=0;j<6;j++)stripe(-.421,-.256+.022*(j%2),.171+j*.073,.189+j*.073,.013,0xd8cbbb)
  for(const u of [-.472,.472])m.beam(panel(u,0),panel(u,1),.048,.079,0x682c39)
  for(const v of [0,1])m.beam(panel(-.473,v),panel(.473,v),.088,.065,0x71273b)
}

// 04:40–04:42.5. This is the east return of 693341414 (academic
// building 7), looking over a right-angle stair, not the dormitories.
function seven(s:SurfaceData,lot:Make,place?:Place,write?:Write){
  const m=lot([-935,4,-149],'扬子江路 · 七号楼东山墙与折梯')
  if(m)m.finishKind=105
  const site=new Site(s,m,'teach-seven')
  // f0560–0568. The outer coping follows the curb past the turn
  // for about 6.1 m. Keep its front face outside the 7.2 m road.
  // The inner edge still meets the old flight and the planted bank.
  const q:Frame=(u,d,h)=>[-932.154-d,h,-150.688-u-.223*d]
  const lo=.244,hi=1.236,turn=1.896,back=4.366
  const coping=.438-.223*.154,width=2.18+coping
  const a=q(0,0,lo),b=q(0,turn,hi),c=q(0,back,hi)
  const e=q(-width,turn,hi),f=q(-width,back,hi)
  site.stair(q,-width,0,0,turn,lo,hi,6)
  site.panel(e,b,c,f,3,3)
  const front=(u:number,y:number):P=>q(0,-u,y)
  const rail=(l:P,r:P,left=.954,right=left)=>{
    const n=Math.ceil(Math.hypot(r[0]-l[0],r[2]-l[2])/.137)
    if(m){
      m.pipe(up(l,left),up(r,right),.036,0xaaa99d,7,true)
      m.pipe(up(l,.119),up(r,.119),.022,0x92938d,6)
      for(let i=0;i<=n;i++){
        const p=mix(l,r,i/n)
        m.pipe(up(p,i%7?.114:-.038),up(p,lerp(left,right,i/n)-.005),i%7?.014:.028,0x979a96,6)
      }
    }else site.wall(l,r,up(r,right+.014),up(l,left+.014))
  }
  const rough=(l:P,r:P)=>{
    site.skirt(l,r,0,0x9f988b)
    if(!m)return
    m.beam(l,r,.161,.062,0xd3cbbe)
    if(l[0]>r[0])facing(site,r,l)
    else facing(site,l,r)
  }
  rough(a,b);rough(b,c)
  rail(a,b,.918,.762);rail(b,c,.762)
  site.skirt(q(-width,0,lo),e)
  // The last part of the rail runs across the front of a tree bed.
  // The stair turns into the building before the end post. Give the
  // narrow masonry cap its own return, leaving the soil under tree 8675.
  const toe=B(19.44,-4.16,.876),rear=B(19.44,-6.414,1.12)
  const lip=B(19.44,-3.768,1.296),heel=up(toe,lip[1]-toe[1])
  const inner=q(-coping,back,hi),soil=q(-coping,back,1.12),root=up(f,1.12-hi)
  site.skirt(inner,f)
  rough(c,lip)
  rail(c,lip,.762)
  site.top(c,lip,heel,inner,0xc1bab1)
  site.wall(soil,toe,heel,inner,0x9f988b)
  site.skirt(lip,heel)
  site.top(soil,toe,rear,root,0x89965b,4)
  site.skirt(rear,root)
  if(m)for(let k=0;k<25;k++){
    const p=mix(mix(soil,toe,.13+.75*m.rand()),mix(root,rear,.09+.795*m.rand()),.08+.80*m.rand())
    m.plant(p,.206+.132*m.rand(),k%2?0:3)
  }
  // 04:44–04:47. The white guard is on a second wall, uphill of
  // the grass. The front curb drops gradually to the west after it.
  const curb=(u:number)=>{
    const p=site.ground(B(u,-4.16,0))
    const h=lerp(.876,p[1]+.543,clamp((u-19.44)/4))
    return up(p,lerp(h-p[1],.065,clamp((u-43)/9)))
  }
  const crest=(u:number)=>{
    const p=site.ground(B(u,-6.414,0))
    const h=lerp(hi,p[1]+1.147,clamp((u-19.44)/3.83))
    return up(p,lerp(h-p[1],.072,clamp((u-42.67)/9.33)))
  }
  for(let k=0;k<18;k++){
    const u=lerp(19.44,52,k/18),v=lerp(19.44,52,(k+1)/18)
    const a=curb(u),b=curb(v),p=crest(u),r=crest(v)
    site.top(p,a,b,r,0x879355,4)
    rough(b,a)
    if(k<14){
      const t=up(p,.327),w=up(r,.327)
      site.skirt(t,w,0,0xb4a997)
      m?.beam(t,w,.18,.091,0xcec7b8)
      rail(t,w)
      const path=(u:number,p:P)=>B(u,-7.21,p[1])
      site.top(path(u,t),t,w,path(v,w),0xb5ad9f)
      site.skirt(path(u,t),path(v,w))
      if(!k)site.skirt(path(u,t),t)
      if(k===13)site.skirt(path(v,w),w)
    }
    if(m)for(let j=0;j<12;j++){
      const q=m.rand()
      m.plant(mix(mix(a,b,q),mix(p,r,q),.12+.785*m.rand()),.179+.157*m.rand(),j%3?0:1)
    }
  }
  const g:P=[-934.05,1.12,-142.87],h:P=[-936.99,1.12,-142.87]
  const i:P=[-934.05,1.12,-140.03],j:P=[-936.82,1.12,-140.03]
  // Approach the surviving east flight on its 1.12 m bottom tread.
  site.panel(e,f,h,g,3,6)
  site.panel(g,h,j,i,3,3)
  site.skirt(f,h);site.skirt(e,g);site.skirt(g,i);site.skirt(i,j)
  rail(f,h);rail(e,g)
  const outer=(r:number)=>site.ground(front(r,0),.83)
  const wall=(u:number):P=>{const [x,y,z]=outer(u);return [x,y,z+width]}
  const turf=(u:number):P=>{const [x,,z]=wall(u);return site.ground([x,0,z+2.64],.05)}
  const strip:P=[e[0],1.12,e[2]+2.64]
  site.top(wall(0),up(e,1.12-hi),strip,turf(0),0x83924f,4)
  rough(e,wall(0))
  if(m)for(let i=0;i<19;i++)m.plant(mix(mix(e,wall(0),m.rand()),mix(strip,turf(0),m.rand()),m.rand()),.216+.077*m.rand(),0)
  const length=9.614
  for(let k=0;k<11;k++){
    const a=length*k/11,b=length*(k+1)/11
    const verge=(u:number,t:number)=>{
      const [x,,z]=q(-t*width,-u,0)
      const y=s.height(x,z)+.144
      return [x,lerp(lo,y,Math.min(1,u/2.8)),z] as P
    }
    site.top(verge(a,0),verge(a,1),verge(b,1),verge(b,0),k%2?0xc1beb4:0xcac6ba)
    site.skirt(verge(a,0),verge(b,0),0,0x9d9b91,false)
    rough(wall(a),wall(b))
    // A planted slope returns to the existing tree 672 beside the stair.
    site.top(wall(b),wall(a),turf(a),turf(b),0x87965a,4)
  }
  if(m){
    const at=(u:number,v:number,y:number):P=>[-940.597+.06983*u+v,y,-148.987+.737*u-.09475*v]
    const panel=(l:number,r:number,d:number,y:number,h:number,col:number)=>
      m.quad(at(l,d,y),at(r,d,y),at(r,d,h),at(l,d,h),col,105)
    // The white end bay with its blue roundel sits between brick ribs.
    m.beam(at(.025,.336,5.833),at(4.37,.336,5.833),.648,11.956,0xe4ded2)
    m.beam(at(4.37,.336,3.311),at(7.89,.336,3.311),.648,6.912,0xe1ded4)
    panel(.04,4.37,.669,1.73,11.81,0xe5e1d9)
    panel(4.37,7.89,.669,1.73,6.76,0xe6e3d9)
    panel(.045,7.89,.679,-.138,1.73,0xb9b3a8)
    panel(4.63,7.22,.691,4.87,6.725,0xece9e0)
    for(let i=0;i<2;i++){
      const u=4.69+1.261*i
      panel(u,u+1.218,.706,4.943,6.684,i?0x455359:0x425056)
      panel(u+.016,u+1.207,.711,6.143,6.177,0xdedcd4)
    }
    for(let k=0;k<10;k++)panel(6.31+k*.081,6.381+k*.081,.715,4.951,6.673,k%2?0x7b9a91:0x859e94)
    m.beam(at(4.609,.754,4.862),at(7.24,.754,4.862),.179,.068,0xccc8ba)
    for(const u of [.273,4.134,7.77]){
      m.beam(at(u-.226,.406,6.46),at(u+.226,.406,6.46),.825,9.53,0xa3574d)
      for(let k=0;k<53;k++)panel(u-.227,u+.227,.836,1.79+k*.176,1.805+k*.176,0xba8470)
    }
    m.beam(at(.04,.485,1.7),at(7.98,.485,1.7),.417,.102,0xd4cabc)
    m.pipe(at(1.18,.773,1.69),at(1.18,.773,11.51),.023,0x867c70,7)
    for(let k=0;k<12;k++){
      const wire=(i:number)=>at(.17+i*.604,.862,3.986-.27*Math.sin(i*Math.PI/12))
      m.pipe(wire(k),wire(k+1),.009,0x554c43,4)
    }
    for(let j=0;j<23;j++){
      const end=(t:number,r:number,d:number)=>at(2.244+r*Math.sin(t)/.737,d,4.447+r*Math.cos(t))
      for(const [r,d,k]of [[.295,.695,0xefeee6],[.274,.704,0x15437f]]){
        m.tri(at(2.244,d,4.447),end(j*2*Math.PI/23,r,d),end((j+1)*2*Math.PI/23,r,d),k)
      }
    }
    write?.(m,'7',(u,v)=>at(2.244-u*.616,.724,4.675-v*.446),0xf4f4ee)
    // Exposed brick ribs continue along the set-back north wall.
    for(let k=0;k<6;k++){
      const x=-940.896-k*3.304,z=-152.38-.0935*(x+940.85)
      const y=1.42+.039*k
      const p=(u:number,h:number):P=>[x-u,h,z+inset(x,z)-.232-.106*u]
      m.beam(p(-.173,(y+20.16)/2),p(.173,(y+20.16)/2),.351,20.16-y,0xa0675b)
      for(let j=0;j<89;j++)m.quad(up(p(-.173,y+.194*j),0),p(.173,y+.194*j),
        p(.173,y+.194*j+.014),p(-.173,y+.194*j+.014),0xc19987,106)
    }
    // Low green direction panel in the planted strip (04:42.5).
    const p=(u:number,y:number,d=0):P=>[-933.04-.816*u+.578*d,y,-147.238-.578*u-.816*d]
    for(const u of [-.324,.324])m.pipe(p(u,.165),p(u,2.762),.027,0xc6c9bf,6)
    m.beam(p(-.438,2.355),p(.438,2.355),.072,1.144,0x39643e)
    write?.(m,'普通话培训',(u,v)=>p((u-2)*.153,2.558-.155*v,.049),0xe0e8d6)
    write?.(m,'测试站',(u,v)=>p((u-1.76)*.149,2.266-.154*v,.049),0xe0e8d6)
    for(const [x,y,u,v]of [[.164,1.893,.351,2.087],[.351,2.087,.161,2.283],[.161,2.283,.277,2.276],[.161,2.283,.167,2.165]])
      m.pipe(p(x,y,.051),p(u,v,.051),.028,0xe3e8df,5)
    const blue=(u:number,y:number,d=0):P=>[-930.11-.882*u+.47*d,y,-147.25-.47*u-.882*d]
    m.pipe(blue(0,.129),blue(0,3.173),.047,0xb6c0bc,7)
    m.beam(blue(-.866,3.126),blue(.866,3.126),.075,.422,0x25589e)
    m.beam(blue(-.866,2.863),blue(.866,2.863),.074,.121,0xdedfd5)
    write?.(m,'华农扬子江路',(u,v)=>blue((u-2.5)*.249,3.328-.233*v,.048),0xf5f2e5)
    write?.(m,'HUANONG YANGZIJIANG LU',(u,v)=>blue((u-10.5)*.073,3.065-.11*v,.048),0xfffbed)
    const fascia=(u:number,d:number,y:number):P=>[-926.93-u+.218*d,y,-146.83-.223*u-d]
    for(const u of [-1.73,1.73])m.pipe(site.ground(fascia(u,0,0),-.13),fascia(u,0,1.164),.047,0x737779,6)
    m.beam(fascia(-2.246,-.051,1.772),fascia(2.246,-.051,1.772),.112,.731,0x875046)
    m.beam(fascia(-2.119,0,1.176),fascia(2.119,0,1.176),.186,.514,0x164177)
    write?.(m,'人文与法学学院',(u,v)=>fascia((u-3)*.466,.113,1.399-.402*v),0xe5e0d1)
    write?.(m,'人文与法学学院',(u,v)=>fascia((u-3)*.578,.022,2.063-.623*v),0xd8cfb8)
  }
  site.close(place)
}

// The film resolves the pose, stepped red stone base and flower ring.
// Use faceted bronze volumes rather than a portrait texture.
function monument(site:Site,write?:Write){
  const {m}=site
  // F0520–0525. Keep the plinth on the landing. The top course
  // rises 242 mm, carrying the bust without stretching the figure.
  const p=(u:number,v:number,h:number)=>A(statueU+.88*u,statueD+v,
    upper+.908*h+.149*Math.max(0,h-2.18)+.242*Math.max(0,Math.min(1,(h-.415)/1.69)))
  const slab=(w:number,t:number,y:number,h:number,ink:number)=>{
    const q=[p(-w,-t,y),p(w,-t,y),p(w,t,y),p(-w,t,y)]
    const rise=p(0,0,y+h)[1]-q[0][1]
    m?.solid(q,rise,ink)
    if(!m)for(let i=0;i<4;i++){
      const a=q[i],b=q[(i+1)%4]
      site.wall(a,b,up(b,rise),up(a,rise))
    }
  }
  slab(2.06,1.55,0,.245,0xd3d1c4)
  slab(.896,.827,.245,.17,0x70433b)
  slab(.761,.691,.415,1.69,0x9d554e)
  slab(.779,.706,2.105,.075,0x85483e)
  if(!m)return
  m.beam(p(-.76,-.696,1.164),p(.76,-.696,1.164),.014,.013,0xc5957d)
  m.beam(p(-.274,-.713,.642),p(.274,-.713,.642),.04,.242,0xe1d8c2)
  write?.(m,'丁颖教授像',(u,v)=>p((u-2)*.132,-.708,1.739-.134*v),0xe9d4b1)
  for(let j=0;j<32;j++){
    const t=2*Math.PI*j/32
    m.plant(p(1.79*Math.cos(t),1.29*Math.sin(t),.228),.29+.07*m.rand(),j%2?2:3)
  }
  const bronze=[0xb78646,0xd2a157,0xdcb46b,0x9c6930,0xe6c281,0xb57c3d]
  // Cross sections from folded shirt to shoulders, chin and swept hair.
  const profile=[
    [0,.02,2.18,.62,.399],[0,.018,2.35,.58,.387],[-.035,-.033,2.63,.445,.284],
    [-.026,-.052,2.98,.49,.317],[.019,-.025,3.267,.481,.246],
    [.03,-.067,3.364,.291,.177],[.044,-.075,3.381,.125,.136],
    [.018,-.095,3.478,.128,.136],[-.044,-.13,3.547,.168,.189],
    [-.028,-.125,3.719,.208,.215],[-.018,-.097,3.898,.193,.207],
    [-.024,-.078,3.963,.142,.168],[-.05,-.066,4.002,.034,.066]
  ]
  const ring=(i:number,j:number)=>{
    const [x,z,h,w,r]=profile[i],t=j*Math.PI/6
    return p(x+w*Math.cos(t),z+r*Math.sin(t),h)
  }
  const shade=[0,5,3,3,5,0,1,2,2,1,1,0]
  for(let i=1;i<profile.length;i++)for(let j=0;j<12;j++){
    const k=i>=11?(j<6?3:0):i===8?0:shade[j]
    m.quad(ring(i-1,j),ring(i-1,j+1),ring(i,j+1),ring(i,j),bronze[k])
  }
  m.pipe(p(-.052,-.068,3.991),p(-.052,-.068,4.002),.076,0x97622e,9,true)
  const limb=(u:P,v:P,r:number,k:number)=>m.pipe(p(...u),p(...v),r,bronze[k],8,true)
  limb([-.382,-.03,3.198],[-.562,-.078,2.786],.121,1)
  limb([-.562,-.078,2.786],[-.66,-.263,2.327],.082,2)
  limb([.399,-.026,3.225],[.706,-.132,2.851],.128,0)
  limb([.706,-.132,2.851],[.46,-.241,2.675],.083,2)
  limb([.445,-.241,2.693],[.328,-.264,2.611],.067,1)
  limb([-.09,-.304,3.762],[-.132,-.351,3.671],.035,1)
  limb([-.204,-.21,3.389],[.023,-.366,3.003],.022,4)
  limb([.024,-.366,3.003],[.236,-.195,3.365],.027,4)
  for(let j=0;j<5;j++){
    const x=-.34+.155*j
    limb([x,-.253,2.689],[x-.123,-.335,2.229],.024,1)
    const u=.008+.036*j
    m.tri(p(-.42,-.214,2.88-u),p(.315,-.253,2.704-u),p(.12,-.335,2.742-u),bronze[j])
  }
  limb([.056,-.358,2.988],[.008,-.331,2.706],.012,5)
  limb([-.11,-.32,3.769],[.048,-.304,3.76],.012,0)
  limb([-.186,-.239,3.753],[-.137,-.301,3.767],.012,4)
  // Raised folds, cuffs and facial planes stay attached to the casting.
  const facet=(a:P,b:P,c:P,t:number)=>m.tri(p(...a),p(...b),p(...c),bronze[t])
  facet([-.19,-.228,3.39],[.025,-.37,3.004],[-.062,-.32,3.265],4)
  facet([.225,-.21,3.36],[.116,-.327,3.264],[.02,-.37,3.004],2)
  for(const k of [-1,1]){
    const ax=.381*k
    facet([ax,-.217,3.211],[ax*.66,-.329,2.854],[ax*.69,-.295,3.132],k>0?2:0)
    facet([ax,-.217,3.211],[ax*.97,-.293,2.959],[ax*.66,-.329,2.854],k>0?0:4)
  }
  limb([-.545,-.062,2.877],[-.577,-.11,2.747],.134,2)
  limb([.613,-.101,2.979],[.702,-.14,2.847],.137,2)
  limb([-.646,-.247,2.391],[-.612,-.309,2.242],.073,0)
  for(let i=0;i<4;i++){
    const f=.022*i
    limb([.338+f,-.277,2.662],[.311+f,-.301,2.554+.013*i],.019,i%2?1:2)
    limb([-.656+f,-.348,2.323],[-.618+f,-.357,2.221+.01*i],.018,i%2?2:1)
  }
  const tip:P=[-.132,-.383,3.669]
  facet([-.101,-.34,3.776],tip,[-.066,-.337,3.654],4)
  facet([-.101,-.34,3.776],[-.166,-.29,3.669],tip,0)
  facet([-.166,-.29,3.669],[-.066,-.337,3.654],tip,3)
  limb([-.152,-.293,3.611],[-.068,-.325,3.606],.009,3)
  limb([-.081,-.347,3.74],[-.009,-.345,3.735],.012,3)
  limb([-.192,-.27,3.738],[-.146,-.306,3.744],.009,3)
  limb([.167,-.136,3.748],[.158,-.144,3.644],.036,0)
  for(let j=0;j<6;j++){
    const x=-.16+.048*j
    limb([x,-.218-.058*Math.cos(10*x),3.88],[x+.027,-.153,3.978-.029*Math.abs(j-3)],.021,j%2?1:5)
  }
  // Freestanding burgundy information panel in the right-hand bed.
  const note=(x:number,d:number,y:number)=>A(noteU+.645*x,noteD-d,noteBase+(y-1.04)*1.032)
  for(const x of [-.524,.524]){
    m.pipe(note(x,0,.697),note(x,0,2.136),.026,0xcccdc6,6)
    m.beam(note(-.509,0,1.563+x),note(.509,0,1.563+x),.042,.036,0x632338)
  }
  m.beam(note(-.488,0,1.563),note(.488,0,1.563),.046,1.046,0x70243d)
  write?.(m,'丁颖教授',(u,v)=>note((u-1.5)*.096,.034,1.936-.086*v),0xe3d8ce)
  for(let j=0;j<13;j++){
    const y=1.788-.046*j
    m.quad(note(-.429,.031,y),note(.43-(j%4===3?.184:0),.031,y),note(.43-(j%4===3?.184:0),.031,y-.01),note(-.429,.031,y-.01),0xc5a6a7)
  }
}

// The lower court reveals the base of the west wing. Keep the main
// south entrance plus four upper window rows exactly as in the film;
// the additional level is down under the wing, on the falling ground.
function westReturn(lot:Make){
  const m=lot([-868,10,-181],'教一 · 西翼侧院及下层')
  if(!m)return
  m.finishKind=105
  const wall=(l:P,r:P,n:number,a:number,h:number,d:number)=>{
    const len=Math.hypot(r[0]-l[0],r[2]-l[2]),normal=[(l[2]-r[2])/len,(r[0]-l[0])/len]
    const p=(t:number,y:number,w:number):P=>[lerp(l[0],r[0],t)+normal[0]*w,y,lerp(l[2],r[2],t)+normal[1]*w]
    const face=(u:number,v:number,y:number,b:number,w:number,k:number)=>
      m.quad(p(u,y,w),p(v,y,w),p(v,b,w),p(u,b,w),k)
    face(0,1,a,h,d,0xada993)
    for(let i=0;i<n;i++){
      const x=(i+.121)/n,r=(i+.879)/n
      face(x,r,a+.19,h-.181,d+.022,0x3d4d4c)
      for(let j=0;j<5;j++){
        const t=lerp(x,r,j/4)
        face(t-.023/len,t+.023/len,a+.147,h-.146,d+.056,0xb6bcb3)
      }
      for(const y of [a+.169,h-.672,h-.167])m.beam(p(x,y,d+.053),p(r,y,d+.053),.099,.061,0xccc8b9)
    }
    m.beam(p(0,h,d+.059),p(1,h,d+.059),.279,.145,0xccc7b8)
  }
  wall([-873.332,0,-192.59],[-868.39,0,-192.45],2,2.236,3.653,.062)
  wall([-868.39,0,-192.45],[-868.55,0,-187.19],2,2.216,3.653,.062)
  wall([-868.71,0,-181.42],[-868.55,0,-187.19],2,1.979,3.653,-.085)
  wall([-872.49,0,-179.14],[-882.33,0,-179.41],3,2.273,3.653,.082)
  // The left return has long pale concrete bands, not brick.
  for(let k=0;k<5;k++){
    const y=4.618+k*3.83
    m.beam([-854.837,y,-179.811],[-855.362,y,-161.39],.301,.419,0xd7d3c9)
    m.beam([-855.482,y,-161.207],[-882.819,y,-161.974],.292,.417,0xd7d3c9)
  }
}

function portal(m:Lot,write?:Write){
  const p=(u:number,v:number,y:number)=>A(door+u,face-v,y)
  const bar=(x:number,w:number,d:number,t:number,y:number,h:number,k:number)=>
    m.beam(p(x-w/2,d,y),p(x+w/2,d,y),t,h,k)
  const pane=(l:number,r:number,d:number,a:number,b:number,ink:number)=>
    m.quad(p(l,d,a),p(r,d,a),p(r,d,b),p(l,d,b),ink,105)
  // Reuse the wall, five bands of windows and two real canopy piers.
  // The darker transom sits just in front of the original door plane.
  bar(0,13.08,1.492,2.35,7.697,.416,0xd3cabe)
  bar(0,13.146,2.66,.116,7.745,.52,0xd2cdc3)
  bar(0,13.169,2.701,.143,8.021,.062,0x8a877b)
  bar(0,13.091,2.613,.099,7.49,.078,0x817a6e)
  // Staining follows the lip above the two signboards. Leave the
  // numbered disc forward of both fascia layers.
  for(let k=0;k<121;k++){
    const u=-6.519+.107*k
    const h=.055+.194*(.5+.5*Math.cos(u*2.3))*(.25+.75*m.rand())
    pane(u,u+.099,2.775,7.984-h,7.998,k%4?0xb0ab9e:0x918f82)
  }
  for(let j=0;j<54;j++){
    const x=-6.519+.241*j
    pane(x,x+.236,2.768,7.887-.09*m.rand(),7.989,j%3===1?0xa6a398:0xbab4a7)
  }
  // The inner pair of timber doors and their transom sit behind
  // the freestanding plaques. Extend the shadow back to the wall.
  bar(0,13.24,2.815, .342,7.494,.178,0xb2aca1)
  bar(0,13.25,2.929,.115,7.382,.056,0x817f76)
  bar(0,13.125,1.533,2.629,7.367,.061,0xa6a195)
  for(let k=0;k<14;k++){
    const x=-6.059+.917*k
    bar(x,.029,2.921,.045,7.498,.203,0x8e8b82)
  }
  bar(0,13.164,2.973,.077,7.388,.074,0xa19d8f)
  for(const dir of [-1,1]){
    const x=dir*6.134
    bar(x,.209,1.249,.923,5.861,3.004,0xd0ccc1)
    bar(x,.237,1.746,.147,6.954,.566,dir<0?0xcccbc0:0x913b40)
  }
  pane(5.79,6.534,1.852,6.642,7.171,0x94403e)
  for(let i=0;i<2;i++)for(let j=0;j<4;j++){
    const x=5.842+j*.163,y=6.753+i*.243
    pane(x,x+.107,1.869,y,y+.127,0xe4cbb7)
  }
  pane(-1.91,1.91,.748,4.31,7.418,0x3e4e47)
  for(let i=0;i<4;i++){
    const u=-1.85+.927*i
    pane(u+.04,u+.87,.76,4.47,6.574,i%2?0x405855:0x465a59)
    pane(u,u+.059,.777,4.31,6.647,0x7b4032)
    pane(u+.869,u+.922,.777,4.31,6.647,0x6d362d)
    pane(u,u+.924,.777,4.31,4.466,0x6a3429)
    const x=u+(i%2?.116:.811)
    m.pipe(p(x,.817,5.16),p(x,.817,5.438),.024,0xcbbfaa,6,true)
      pane(x-.036,x+.036,.825,5.213,5.43,0xe7e3d6)
  }
  bar(0,3.838,.79,.101,6.65,.104,0x6c4232)
  bar(0,3.838,.79,.101,7.373,.061,0x795444)
  for(let i=-2;i<=2;i++)pane(i*.927-.023,i*.927+.023,.802,6.7,7.369,0x755847)
  for(const side of [-1,1]){
    const x=2.3*side
    const end=side*6.094
    pane(2.532*side,end,.742,4.31,7.359,0x3c4b47)
    for(let j=0;j<4;j++){
      const a=(2.57+j*.877)*side,b=a+.857*side
      pane(a,b,.758,4.394,6.613,0x59665f)
      pane(a,a+.076*side,.783,4.345,7.382,0x763f32)
      pane(a,b,.783,4.366,4.514,0x693128)
      pane(a,b,.783,6.575,6.676,0x76402e)
      pane(a+.082*side,b-.087*side,.791,5.191,5.338,0xe1deca)
      m.pipe(p(b-.091*side,.827,5.153),p(b-.091*side,.827,5.526),.022,0xded7c4,6)
    }
    bar(x,.431,1.975,.851,5.915,3.183,0xc8c4b9)
    pane(x-.217,x+.217,2.405,4.384,7.42,0xbbb9ab)
    pane(x-.17,x+.17,2.413,4.555,7.21,0xd6d7cb)
    write?.(m,side<0?'海洋学院':'第一教学大楼',(u,v)=>p(x+.281*u,2.424,6.879-.329*v),0x414238,true)
    for(let k=2;k<=5;k++){
      const mid=4.218*k*side
      pane(mid-1.663,mid+1.663,.526,5.007,7.369,0x727f7c)
      for(let j=0;j<4;j++){
        const u=mid-1.606+j*.81
        pane(u,u+.731,.541,5.067,7.269,j%3?0x576964:0x424f4f)
        for(let n=0;n<11;n++){
          const y=5.119+n*.194
          pane(u+.014,u+.713,.549,y,y+.062,n%3?0x889893:0xa1aba1)
        }
        pane(u-.066,u,.573,5.006,7.356,0xd2d1c6)
      }
      for(const y of [5.013,6.559,7.344])bar(mid,3.407,.604,.139,y,.058,0xd0cec5)
      bar(mid,3.526,.577,.345,4.982,.128,0xd5d0c3)
    }
  }
  // Between the measured 11.21 m lintel and 12.64 m sill. Individual
  // plaques keep the square glyphs separate from the wider bay spacing.
  for(const [i,ch]of [...'教學大樓'].entries()){
    const x=(i-1.5)*1.398
    bar(x,1.054,.419,.358,11.921,.992,0x9b978b)
    bar(x,1.044,.54,.182,11.964,.989,0xe0dcd1)
    pane(x-.489,x+.489,.642,11.498,12.416,0xf0eee4)
    write?.(m,ch,(u,v)=>p(x+.802*u,.666,12.357-.804*v),0x6b7a70)
  }
  // Drapes sit just behind the mullions. Open centres vary by bay.
  for(let j=-4;j<=4;j++)for(let level=0;level<4;level++){
    if(!j&&level===1)continue
    const y=8.884+3.83*level,x=j*4.218-.011
    for(const side of [-1,1]){
      const n=1+Math.abs(4*j+level*7+side*5)%6
      for(let i=0;i<n;i++){
        const a=x+side*(1.583-.211*i),b=a-side*.112
        pane(a,b,.151,y+.011,y+2.217,level%2?0xb5bfbb:0xc2c9c4)
        pane(b,a-side*.211,.155,y+.018,y+2.218,level%2?0x9aadae:0xb3bebc)
      }
      if(n>1)pane(x+side*1.59,x+side*(1.59-.21*n),.159,y+1.605,y+1.658,0xdcded6)
    }
  }
  for(let k=0;k<20;k++){
    const a=k*Math.PI/10,b=(k+1)*Math.PI/10
    for(const [r,d,ink]of [[.302,3.031,0xdedfd8],[.263,3.042,0x22538e]]){
      const point=(t:number)=>p(r*Math.cos(t),d,7.81+r*Math.sin(t))
      m.tri(p(0,d,7.81),point(a),point(b),ink)
    }
  }
  write?.(m,'8',(u,v)=>p(.41*u,3.059,8.025-.421*v),0xf3f4ed)
  // Thin roof guard and repeated air-conditioners in the central bays.
  bar(0,80.67,.583,.44,23.286,.304,0xc8c3b8)
  bar(0,80.69,.72,.33,23.478,.107,0x938f86)
  for(let u=-40;u<=40;u+=1.25){
    m.pipe(p(u,.357,23.47),p(u,.357,24.655),.028,0xc8c9c3,5)
    if(Math.abs(u)%5===0)bar(u,.145,.343,.247,24.046,1.113,0xccc8bd)
  }
  for(let j=0;j<4;j++)bar(0,80.08,.359,.048,24.122+j*.176,.041,0xe1e1da)
  for(const [x,h]of [[-10.44,15.54],[-10.44,16.203],[-5.9,16.157],[-2.27,16.24],[-1.13,16.24],
    [0,16.24],[1.14,16.24],[6.34,16.224],[6.42,12.074],[-7.62,19.72],[10.43,15.637],[10.43,16.313],
    [-14.625,15.527],[-14.625,16.203],[-13.89,11.994],[-12.761,11.994],[9.872,8.042]]){
    bar(x,.9,.887,.562,h,.634,0xc6c7c0)
    bar(x,.923,.862,.612,h-.351,.052,0x837f73)
    m.pipe(p(x-.088,1.172,h),p(x-.088,1.195,h),.226,0x787d78,10,true)
    m.pipe(p(x-.088,1.198,h),p(x-.088,1.209,h),.073,0xb9b9b1,6,true)
    for(let i=-2;i<=2;i++)bar(x-.088,.4,1.211,.026,h+i*.074,.014,0xb5b8b0)
    for(let i=0;i<5;i++)bar(x+.291,.137,1.183,.024,h+.084*(i-2),.018,0x999f98)
    if(h<16||x> -9&&x<8)for(const dir of [-1,1]){
      const t=x+dir*.332
      m.pipe(p(t,.482,h-.706),p(t,1.083,h-.364),.022,0x807e6f,5)
      m.pipe(p(t,.488,h-.692),p(t,.488,h-.32),.022,0x77766c,5)
    }
  }
  const wire=(a:P,b:P,sag:number)=>{
    const at=(t:number)=>up(mix(p(...a),p(...b),t),-4*sag*t*(1-t))
    for(let j=0;j<8;j++)m.pipe(at(j/8),at((j+1)/8),.019,0x4e4e47,4)
  }
  wire([-.036,1.032,15.937],[.511,.478,14.226],.334)
  wire([1.187,1.096,15.924],[.511,.478,14.226],.269)
  wire([-10.037,1.053,15.36],[-9.573,.465,18.246],.468)
  wire([10.849,1.11,15.577],[9.315,.511,15.164],.157)
  wire([6.579,.463,23.577],[7.078,.546,21.991],.376)
  for(const x of [6.966,7.154])m.pipe(p(x,.546,22.963),p(x,.537,11.878),.024,0x5b5951,5)
  m.pipe(p(6.615,.48,11.789),p(6.639,.412,8.078),.044,0x8a867a,5)
}
