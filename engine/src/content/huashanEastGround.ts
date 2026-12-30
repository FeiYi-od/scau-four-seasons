// SPDX-License-Identifier: MIT
// Surface, rendering and the contact table consume the same nosings and
// ramps. These are points on the eastern boundary of hslane-streets-0.
// The second coordinate is the authored road height, not the grass field.
import {courtSidewalk} from './huashanCourtStreet'
import {sevenCorner} from './huashanSeven'
import {courtFootings,gardenCourt,lowerGallery} from './huashanGarden'
import {wingStairs} from './huashanWingStair'
import type {SurfaceData} from './surface'
import type {Point as P} from './xiyuanWest'
type Quad=(a:P,b:P,c:P,d:P,ink:number,kind:number,hit?:'step'|'wall')=>void
const rim:P[]=[
  [-1059.813,-1.882,-339.395],
  [-1057.917,-1.75,-337.59],
  [-1056.02,-1.618,-335.784],
  [-1054.123,-1.486,-333.978],
  [-1052.859,-1.398,-332.774],
  [-1051.594,-1.31,-331.571],
  [-1050.33,-1.222,-330.367],
  [-1049.697,-1.178,-329.765],
  [-1049.229,-1.141,-329.001],
  [-1048.762,-1.104,-328.236],
  [-1047.826,-1.031,-326.707],
  [-1046.89,-0.957,-325.178],
  [-1046.423,-0.92,-324.413],
  [-1045.487,-0.846,-322.884],
  [-1044.552,-0.773,-321.355],
  [-1043.616,-0.699,-319.826],
  [-1042.68,-0.625,-318.297],
  [-1041.745,-0.552,-316.768],
  [-1041.277,-0.515,-316.003],
  [-1040.809,-0.478,-315.239],
  [-1040.653,-0.464,-314.304],
  [-1040.497,-0.451,-313.37],
  [-1040.34,-0.437,-312.436],
  [-1040.184,-0.424,-311.501],
  [-1040.028,-0.41,-310.567],
  [-1039.872,-0.397,-309.633],
  [-1039.715,-0.383,-308.698],
  [-1039.559,-0.369,-307.764],
  [-1039.403,-0.356,-306.83],
  [-1039.247,-0.342,-305.895],
  [-1039.09,-0.329,-304.961],
  [-1038.934,-0.315,-304.027],
  [-1038.778,-0.302,-303.092],
  [-1038.622,-0.288,-302.158],
  [-1038.841,-0.295,-301.177],
  [-1039.06,-0.301,-300.195],
  [-1039.279,-0.308,-299.214],
  [-1039.498,-0.315,-298.233],
  [-1039.717,-0.321,-297.251],
  [-1039.937,-0.328,-296.27],
  [-1040.156,-0.335,-295.288],
  [-1040.375,-0.341,-294.307],
  [-1040.594,-0.348,-293.326],
  [-1040.813,-0.355,-292.344],
  [-1041.033,-0.361,-291.363],
  [-1041.252,-0.368,-290.382],
  [-1043.489,-0.394,-288.324],
  [-1044.981,-0.412,-286.952],
  [-1046.473,-0.429,-285.581],
  [-1047.218,-0.438,-284.895],
  [-1049.281,-0.47,-283.364],
  [-1051.342,-0.503,-281.832],
  [-1053.405,-0.535,-280.301],
  [-1054.779,-0.556,-279.28],
]
const t=(k:number)=>Math.min(1,Math.max(0,k))
const mix=(x:number,y:number,r:number)=>x+(y-x)*r
export function edgeX(z:number){
  let i=1
  while(i<rim.length-1&&rim[i][2]<z)i++
  const a=rim[i-1],b=rim[i]
  return mix(a[0],b[0],t((z-a[2])/(b[2]-a[2])))
}
function along(x:number,y:number,z:number,g:SurfaceData){
  // A 110 mm step only on the raised pavement. Driveways run back to
  // the same wheels-on-paving plane as the parking rank and the plaza.
  const service=Math.min(t((z+300.51)/1.25),t((-294.312-z)/1.354))
  const corner=t((z+284.81)/2.978)
  const front=z> -302.77&&z< -289.51
  const lip=mix(mix(.108,.017,service),.117,corner)
  // The paved crossing merges into the other side's blockwork on one
  // common world-X line. The short wall ends before the lakeside turn.
  const slope=(edgeX(z+.25)-edgeX(z-.25))/.5
  const nx=1/Math.hypot(1,slope),nz=-slope*nx
  let width=1.686+.334*t((-301.177-z)/.981)
  if(front&&z> -299.55)width=Math.max(.162,(-1039.12-x)/nx)
  if(z>=-289.51)width=2.08
  width=mix(width,1.435,corner)
  const at=(u:number,dy:number):P=>{
    const s=u*width,a=x+s*nx,b=z+s*nz
    const second=front||z> -289.51?g.height(a,b)+.114:g.height(a,b)+.102
    const h=Math.max(g.height(a,b)+.104,mix(y+lip,second,t((s-.149)/(width-.149))))
    return [a,mix(h,y+.117+.017*t((s-.162)/1.273),corner)+dy,b]
  }
  return {at,width,lip}
}
export function eastSite(g:SurfaceData,put:Quad,garden:Quad=put){
  courtSidewalk(g,put)
  sevenCorner(g,put)
  const verge:P[]=[]
  for(let j=0;j+1<rim.length;j++){
    if(rim[j][2]<-302.158)continue
    if(rim[j][2]>=-281.833)break
    const a=rim[j],b=rim[j+1]
    const count=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/.895)
    const at=(i:number)=>along(mix(a[0],b[0],i/count),mix(a[1],b[1],i/count),mix(a[2],b[2],i/count),g)
    let l=at(0)
    for(let i=1;i<=count;i++){
      const r=at(i)
      const u=.143/l.width,v=.143/r.width
      const tint=(i+j)%5===1?0xb4b0a6:(i+j)%3===2?0xc7c3b6:0xc1bcae
      put(l.at(0,-.198),r.at(0,-.198),r.at(0,-.015),l.at(0,-.015),0x928f82,104)
      put(l.at(0,-.015),r.at(0,-.015),r.at(.018/r.width,0),l.at(.018/l.width,0),0xd5d2c3,105,'step')
      put(l.at(.018/l.width,0),r.at(.018/r.width,0),r.at(v,0),l.at(u,0),tint,104,'step')
      // Match the white-tile forecourt right through the road mouth.
      const z=(l.at(0,0)[2]+r.at(0,0)[2])*.5
      if(z> -284.895){
        if(!verge.length)verge.push(l.at(1,0))
        verge.push(r.at(1,0))
      }
      const forecourt=z>-299.54&&z< -281.83
      const tan=forecourt?0xe3dfd9:b[2]>-299.64?0xc3b4a1:b[2]< -328?0x9aaba0:0xc9bda8
      put(l.at(u,0),r.at(v,0),r.at(1,0),l.at(1,0),tan,forecourt?110:106,'step')
      // Thin grout lines stop at the pavement edge.
      const s=at(i-.022)
      put(s.at(0,.003),r.at(0,.003),r.at(v,.003),s.at(.143/s.width,.003),0x888578,105)
      l=r
    }
  }
  const box=(x:number,X:number,z:number,Z:number,y:number,Y:number,ink:number,kind:number,block=false)=>{
    const p:P[]=[[x,Y,z],[X,Y,z],[X,Y,Z],[x,Y,Z]]
    put(p[3],p[2],p[1],p[0],ink,kind,'step')
    for(let j=0;j<4;j++){
      const a=p[j],b=p[(j+1)%4]
      put([a[0],y,a[2]],[b[0],y,b[2]],b,a,ink,kind,block?'wall':undefined)
    }
  }
  nineVerge(g,put,verge.reverse())

  // Road-visible, rounded white tile border to the right of the SUV.
  const rail=(a:number,t:number):P=>[-1038.568-.536*Math.cos(a),t,-313.785+.536*Math.sin(a)]
  for(let i=0;i<14;i++){
    const a=i*Math.PI/14-Math.PI/2,b=a+Math.PI/14
    put(rail(a,-.761),rail(b,-.761),rail(b,-.173),rail(a,-.173),0xdcd9ca,106,'wall')
    put(rail(a,-.173),rail(b,-.173),[-1038.54,-.173,rail(b,0)[2]],[-1038.54,-.173,rail(a,0)[2]],0xf1ece2,106,'step')
  }
  box(-1038.569,-1034.326,-314.321,-313.249,-.86,-.214,0xdad6ca,106,true)
  box(-1038.565,-1034.31,-314.343,-313.237,-.214,-.173,0xe6e4d6,106)
  tenApron(g,put)
  gardenCourt(garden)
  wingStairs(put,lowerGallery)
}

// 11:34–11:38. The stone edging runs along the back of the walk and
// returns behind the blue scooters. Match the end of sevenCorner and
// the first cut in parcelParking. Keep the entire paved width clear.
function nineVerge(g:SurfaceData,put:Quad,path:P[]){
  const tip=path.pop()!
  const [x0,y0,z0]=path[path.length-1]
  const x1=-1045.12,z1=-282.055
  const parking=(x:number,z:number):P=>[x,g.height(x,z)+.108,z]
  // Round the planted nose. The two ends are tangent to the pavement
  // and to the straight bicycle edge, with a small flare of tiles inside.
  const slope=(tip[2]-z0)/(tip[0]-x0)
  const lerp=(a:P,b:P,u:number):P=>[mix(a[0],b[0],u),mix(a[1],b[1],u),mix(a[2],b[2],u)]
  const toe=(i:number)=>i<=4?lerp([x0,y0,z0],tip,i/4):lerp(tip,parking(x1,-283.33),(i-4)/4)
  for(let k=1;k<=8;k++){
    const a=path[path.length-1],p=toe(k),u=(p[0]-x0)/(x1-x0)
    const z=mix(z0,z1,u*u*(3-2*u))+slope*(x1-x0)*u*(1-u)*(1-u)
    const b:P=[p[0],mix(y0,g.height(x1,z1)+.108,u),z]
    if(k===1)put(a,b,lerp(b,p,.5),p,0xe3dfd9,110,'step')
    else put(a,b,p,toe(k-1),0xe3dfd9,110,'step')
    path.push(b)
  }
  for(let i=1;i<=21;i++)path.push(parking(x1+i*.566,z1))
  const row=([x,h,z]:P)=>{
    const lip=.087*t((-1033.22-x)/.84)
    const back=x+.081*t((-1046.8-x)/3.68)
    const end=Math.max(z+1.034,-281.019)
    const turf=(u:number):P=>{
      const v=mix(z+.127,end,u)
      const ground=g.height(back,v)-.038
      const bed=ground+.158*t((-281.55-v)/.45)
      return [back,Math.max(bed,mix(h+lip-.017,ground,u)),v]
    }
    return [[x,h-.074,z],[x,h+lip,z],[back,h+lip,z+.127],turf(0),turf(.48),turf(1)] as P[]
  }
  let a=row(path[0])
  for(let k=1;k<path.length;k++){
    const b=row(path[k])
    put(a[0],a[1],b[1],b[0],0x8e897f,104,'wall')
    put(a[1],a[2],b[2],b[1],k%4?0xb7b2a6:0xafa99e,104,'step')
    put(a[2],a[3],b[3],b[2],0x989488,104)
    for(let i=3;i<5;i++)put(a[i],a[i+1],b[i+1],b[i],0x92af5e,4,'step')
    a=b
  }
}
// The open pavement runs between the parking and the entrance. Grass
// continues around the gable and stops at the parcel plaza. Keep the
// paving gradient and the planted edge in the same height function.
function tenApron(g:SurfaceData,put:Quad){
  // Two metre deep public walk and a 1.57 m planting strip behind it.
  const at=(x:number,z:number,h=0):P=>[x,g.height(x,z)+.124+h,z]
  for(let i=0;i<10;i++){
    const x=-1034.286+i*.756,X=x+.756
    for(let j=0;j<6;j++){
      const z=-315.589+j*.496,Z=z+.496
      put(at(x,z),at(X,z),at(X,Z),at(x,Z),0xbcb9af,104,'step')
    }
  }
  const sections=[
    [-313.246,-1039.011,-1034.273],[-312.651,-1038.963,-1033.31],
    [-311.634,-1038.724,-1032.941],[-311.291,-1038.681,-1032.941],
    [-310.977,-1038.596,-1032.941],[-310.238,-1038.403,-1032.94],
    [-308.438,-1038.057,-1032.94],[-306.116,-1037.623,-1032.94],
    [-303.484,-1037.044,-1032.94],[-302.463,-1036.91,-1032.94],
    [-301.785,-1036.74,-1032.94],[-301.423,-1036.46,-1032.94],
    [-301.168,-1036.004,-1032.94],[-301.003,-1035.351,-1032.94]]
  for(let j=0;j+1<sections.length;j++){
    const row=(k:number,u:number,v:number):P=>{
      const [z,a,b]=sections[k],x=mix(a,b,u)
      const h=g.height(x,z)
      const slope=t((z+313.25)/2.42)
      return [x,Math.max(h+.196,mix(-.301+.011*(z+313),-.105+.023*slope,u)) + v,z]
    }
    const A=(u:number,v=0)=>row(j,u,v),B=(u:number,v=0)=>row(j+1,u,v)
    put(A(0,-.243),B(0,-.243),B(0,.015),A(0,.015),0x99978b,104,'wall')
    put(A(0,.015),B(0,.015),B(.031,.015),A(.031,.015),0xcac6b9,104,'step')
    for(let k=0;k<4;k++)put(A(k/4),B(k/4),B((k+1)/4),A((k+1)/4),0xa2ad65,4,'step')
    if(j<5){
      put(A(1,-.553),B(1,-.553),B(1),A(1),0xb3afa3,104,'wall')
      put(A(.98,.006),A(1,.006),B(1,.006),B(.98,.006),0xceccbf,104,'step')
    }
    for(const k of [0,sections.length-1])if(j===k||j+1===k){
      const p=k===0?A:B
      put(p(0,-.473),p(1,-.473),p(1),p(0),0xaaa798,104,'wall')
    }
  }
}
// The old grassy ridge passes through the new stone toe at 7. Only edit
// its interior land samples, inside both preserved carriageway margins.
function lowerGarden(g:SurfaceData){
  const h=g.shape
  const strip=[
    [-280,-.471,-.499,-.514,-.53,-.607],[-278,-.390,-.411,-.453,-.482,-.502],
    [-276,.215,.011,-.118,-.271,-.397]]
  for(const [z,...ys] of strip)for(let j=0;j<ys.length;j++){
    const x=-1072+j*2,i=(z-h.z)/h.step*g.cols+(x-h.x)/h.step
    if(g.wet[i>>3]&(1<<(i&7))||g.roads?.bridge(x,z))continue
    g.grid[i]=Math.min(g.grid[i],Math.round(ys[j]*100))
  }
  // Keep the original road samples beyond this row. The narrow verge
  // inside the seven wall now supplies the final walking surface.
  for(let z=-282;z<=-266;z+=2)for(let x=-1070;x<=-1060;x+=2){
    if(x< -1063.25-.74*Math.max(0,-276-z)||x> -1060.1-.55*Math.max(0,-276-z))continue
    const i=(z-h.z)/h.step*g.cols+(x-h.x)/h.step
    if(!(g.wet[i>>3]&(1<<(i&7)))&&!g.roads?.bridge(x,z))
      g.grid[i]=Math.min(g.grid[i],Math.floor(-58+3.8*(z+276)))
  }
  // Remove the old ridge in front of the lower parcel-room wall.
  // Keep both abutting roads and the upper court.
  for(let z=-280;z<=-268;z+=2)for(let x=-1046;x<=-1032;x+=2){
    const i=(z-h.z)/h.step*g.cols+(x-h.x)/h.step
    if(g.wet[i>>3]&(1<<(i&7))||g.roads?.bridge(x,z))continue
    const rise=t((z+274)/5.89),edge=t((x+1046)/14)
    // F1392–96. The flared roots below No. 9 stand on one low lawn.
    // The rise starts behind the tiled planting wall. Keep the existing
    // crossing at Z -266 and the ramp at the west end of the wall.
    const original=-.398+.445*edge+.018*(z+280)+rise*rise*(.201+2.009*edge)
    const toe=-.398+.445*edge+.018*(z+280)+.047*t((z+274)/4)
    const landing=z===-268?.604+.346*edge:toe
    const level=mix(original,landing,t((x+1046)/2)*t((-1031-x)/3))
    g.grid[i]=Math.min(g.grid[i],Math.round(level*100))
  }
  for(let i=0;i<g.trees.length;i+=6){
    const x=g.trees[i],z=g.trees[i+2]
    if(x>=-1073.9&&x< -1062.1&&z> -281.9&&z< -274.1)
      g.trees[i+1]=Math.min(g.trees[i+1],g.height(x,z)-.061)
    // The return tree was registered before this lawn was lowered.
    if(i===4550*6&&Math.abs(x+1045.27)<.012&&Math.abs(z+268.87)<.012)
      g.trees[i+1]=g.height(x,z)-.071
  }
}
export function eastSiteContact(g:SurfaceData,place:(kind:string,p:number[],support?:boolean,street?:[number,number])=>void){
  lowerGarden(g)
  courtFootings(g)
  const steps:number[]=[],walls:number[]=[]
  const collect:Quad=(a,b,c,d,_ink,_kind,hit)=>{
    if(hit)(hit==='step'?steps:walls).push(...a,...b,...c,...a,...c,...d)
  }
  // Preserve the original page and face order. Street routing reads the
  // garden's actual wall span, without picking a plane by coordinate.
  let span:[number,number]|undefined
  eastSite(g,collect,(...face)=>{
    span??=[walls.length,0]
    collect(...face)
    span[1]=walls.length
  })
  place('huashan-east-walk',steps,true)
  place('huashan-east-pier',walls,false,span)
}

// The last two rows of the lower-paving GLB and its contact page share
// the same lip. Preserve the original grade at the door and ramp ends.
export function nineToe(x:number,y:number,z:number){
  // At the west corner of No. 9 the last three 1 m paving columns
  // still climbed to the pre-setback wall, leaving a white triangular
  // fin in the lawn. Tie their buried ends to the surveyed garden grid.
  // The visible path and both wheels of the end scooter are at Z < -282.
  if(x>=-1033.001&&x<=-1030.999&&z>=-281.001&&z<=-278.999&&y<=1.532){
    const row=(a:number,b:number,c:number)=>x<=-1032?mix(a,b,x+1033):mix(b,c,x+1032)
    const h=row(-.045,.05,.445)
    const bed=z<=-280?mix(row(.165,.26,.315),h,z+281):mix(h,row(.035,.065,.46),z+280)
    return Math.min(y,bed-.057)
  }
  if(x< -1047||x> -1031.19||z< -282.031||z> -278.77||y>1.532)return y
  const u=t((x+1046)/14),mixing=t((z+282.031)/1.94)*t((-1031.19-x)/.81)*t((x+1047)/1.4)
  const floor=-.298+.445*u+.018*(z+280)
  return Math.min(y,mix(y,floor,mixing))
}
// The imported grass spans have open edges at both sides of the path.
// They cannot follow the shifted walls by translation alone. Lower ONLY
// the superseded soil fan; its replacement below reuses the exact support
// triangles of SurfaceData.height. Keep road decks, trees and stairs.
function garden(x:number,z:number){
  const near9=t((x+1051)/2.5)*t((-1030.92-x)/1.88)*t((z+281.56)/1.4)*t((-265.1-z)/2.32)
  const near7=t((x+1077.5)/2.82)*t((-1057.25-x)/2.13)*t((z+282.4)/2.48)*t((-263.5-z)/1.9)
  return Math.max(near7,near9)
}
export function eastDrape(surface:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  const span=32768*q
  if(band!==0||ox+span< -1077.5||ox-span> -1030.9||oz+span< -282.4||oz-span> -263.5)return
  for(let k=0,j=0;k<p.length;k+=3,j+=4){
    const x=ox+p[k]*q,z=oz+p[k+2]*q
    if(z<=-282.4||z>=-263.5||x<=-1077.5||x>=-1030.9)continue
    const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
    if(!(rgb===0x99b761&&ink[j+3]===4||rgb===0xaeaa99&&ink[j+3]>=100&&ink[j+3]<=103))continue
    const a=garden(x,z)
    if(!a)continue
    const h=surface.height(x,z)
    const depth=x< -1054?.859:1.264
    const next=Math.round((h-.069-depth*a-oy)/q)
    if(next>=-32768)p[k+1]=Math.min(p[k+1],next)
  }
}
export function dressedGround(g:SurfaceData,put:Quad){
  const at=(x:number,z:number):P=>[x,g.height(x,z)-.037+.021*garden(x,z),z]
  // A south-west to north-east diagonal matches the source grid exactly.
  for(const [x0,x1,z0,z1] of [[-1078,-1056,-283,-263],[-1052,-1030,-282,-265]]){
    for(let z=z0;z<z1;z++)for(let x=x0;x<x1;x++){
      const a=garden(x+.5,z+.5)
      if(!a)continue
      put(at(x+1,z),at(x+1,z+1),at(x,z+1),at(x,z),0x99b761,4)
    }
  }
}
