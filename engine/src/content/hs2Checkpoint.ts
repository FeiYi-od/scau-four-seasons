// SPDX-License-Identifier: MIT
// West gate, 00:00–00:40. The film runs *against* 871201136.0 up to
// 00:26, turns before the cabin and goes back to the Ziwei West fork.
// Station zero is 871201136's north node. Negative stations continue
// down the surveyed road to the original #27 华山西门. The last RiceCut
// panel beside the U-turn fixes this end much more tightly than the
// nominal end of the road graph. Do not model a second west entrance.
import {boothBase,eastBase,gateCos as ca,gateFoot,gatePoint,gateRails,gateSin as sa,gateT,gateY,interpolate,junctionBoxes,roadLevel,seatTrees,streetBoxes} from './hs2Survey'
import {onRoad} from './huashanAvenue'
import {gateCourse,gateDrop,gateReturn,gateSetback,gateWall,innerWell} from './hs2GateDatum'
import type {ContactPage,SurfaceData} from './surface'
import type {Point as P} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'
import type {Place} from './huashanGate'

type Letter=(m:Lot,text:string,p:(u:number,v:number)=>P,ink:number,vertical?:boolean)=>void
type At=(u:number,t:number,h?:number)=>P
type Faces={deck:number[],wall:number[]}
const lift=([x,y,z]:P,h:number):P=>[x,y+h,z]
const mix=(a:number,b:number,f:number)=>a+(b-a)*f
const ease=(n:number)=>n<=0?0:n>=1?1:n*n*(3-2*n)
const steel=0x393e42,white=0xecece5,red=0xb83a39
const firstPier=36.2-gateFoot
function northApproach(s:SurfaceData,road:At):At{
  return (u,t,h=0)=>{
    if(u>=0)return road(u,t,h)
    let [x,,z]=gatePoint(u,t,0)
    if(u> -4){
      const end=road(0,t),f=ease((u+4)/4)
      x=mix(x,end[0]-sa*u,f)
      z=mix(z,end[2]-ca*u,f)
    }
    return [x,s.height(x,z)+h,z]
  }
}
const westBase=(s:number)=>interpolate([[-28.831,8.4],[-8.276,5.50],[-2.916,6.30],
  [25.,6.19],[42.,6.13],[67.812,5.41],[72.108,5.5]],s,1)
// Original survey trees. Move 4345 behind the grille instead of
// through the pavement. 4402 and 11977 stand on the planted bank
// above the sign at 00:20. Retain their IDs, contacts and paint.
const bankTrees=[
  [-1240.7,-620.9,5.18,10.81,0,0,-1243.09,-619.54], // 4345
  [-1219.1,-629,6.15,13.37,0,1.781,-1227.541,-625.173], // 4402
  [-1213.4,-618.7,7.04,15.43,0,1.896,-1223.045,-618.526], // 11977
  [-1218.7,-608.3,6.38,13.51,0,1.706], // 11974
  [-1214.4,-600.7,5.24,10.73,0,1.713], // 8450
  [-1193.9,-562,5.14,10.2,2,1.002],    // 323
  [-1201.7,-577.5,5.25,11.36,0,1.722], // 327
  [-1189.72,-561.1,6.28,10.71,2,.11], // 4397, inset in the walk
  [-1210.1,-593.2,6.93,13.6,0,1.726],  // 8451
  [-1205.8,-585.6,7.85,15.36,1,1.726], // 8452
  [-1197.8,-569.8,5.49,11.93,0,1.652]  // 11975
]
export function tree(x:number,z:number):[number,number,number,number,number,number]|undefined{
  if(x< -1241||x> -1189||z< -630||z> -561)return
  for(const [a,b,r,h,c,dy,px=x,pz=z] of bankTrees)if(Math.abs(x-a)<.02&&Math.abs(z-b)<.02)return [px,pz,r,h,c,dy]
}

// White trunks on the stone bank (00:30–00:32), the return corner
// and the two trees beside the 00:00 approach. Reuse the paint pass.
export function paint(s:SurfaceData,heights:Map<number,number>){
  for(const [id,x,z,h] of [[372,-1139.56,-502.59,1.06],[4443,-1170.25,-526.8,1.17],
    [4402,-1227.541,-625.173,1.19],[11977,-1223.045,-618.526,1.15],
    [11974,-1218.7,-608.3,1.2],[8450,-1214.4,-600.7,1.19],[8451,-1210.1,-593.2,1.21],
    [8452,-1205.8,-585.6,1.15],[327,-1201.7,-577.5,1.13],[11975,-1197.8,-569.8,1.22],
    [323,-1193.9,-562,1.16],[4397,-1189.72,-561.1,1.20]]){
    if(Math.hypot(s.trees[id*6]-x,s.trees[id*6+2]-z)<.022)heights.set(id,h)
  }
}

// Keep the original lamp sockets, poles, lenses and contacts. Only the
// four dark WSP posts beside the booth and corner were painted white.
const posts=[[-1235.185,-631.938,6.736],[-1220.357,-605.869,7.365],[-1206.072,-580.386,7.433],[-1191.187,-550.497,7.721]]
// Move each complete WSP lamp and its eight contact faces on the same
// 32 m page. f0018–0023 leave the fork clear: the replacement position
// for the last stock lamp is estimated 52 cm behind the bend kerb.
const lampMoves=[
  {page:'surface.wall-urban_near.-39.-20',post:posts[0],delta:[4.013131,.15765-gateDrop(-24.69),-2.283786]},
  {page:'surface.wall-urban_near.-38.-18',post:posts[3],delta:[6.36818,.184,.79339]}
]
export function contact(row:ContactPage,p:Float32Array){
  if(row.kind==='gates-west-shell'||row.kind==='gates-west-floor'||row.kind==='gates-west-roof'){
    // Long, unsplit faces in the archived plinth, railing and cap have
    // no vertices at the gate. Trim *only* these; preserve the triangle
    // addresses and replace their front section with the contour below.
    const station=(i:number)=>-sa*(p[i]+1258.885)-ca*(p[i+2]+664.865)
    for(let j=0;j<p.length;j+=9){
      const a=station(j),b=station(j+3),c=station(j+6)
      const t=ca*(p[j]+1258.885)-sa*(p[j+2]+664.865)
      if(t<8.05||t>8.74||Math.abs(Math.min(a,b,c)-4.36)>.015||
          Math.abs(Math.max(a,b,c)-36.24)>.015)continue
      for(let i=j;i<j+9;i+=3){
        const u=station(i)
        if(u>5)continue
        p[i]-=sa*(gateReturn-u)
        p[i+2]-=ca*(gateReturn-u)
        p[i+1]+=gateCourse(gateReturn)
      }
    }
    for(let i=0;i<p.length;i+=3){
      const x=p[i]+1258.885,z=p[i+2]+664.865,u=-sa*x-ca*z
      const t=ca*x-sa*z,along=innerWell(u,t)
      const shift=t>0?gateSetback(u+along):0
      p[i]+=ca*shift-sa*along
      p[i+2]-=sa*shift+ca*along
      p[i+1]+=.065*along-gateDrop(u+along-gateFoot)
    }
    return
  }
  if(row.kind!=='wall-urban_near')return
  const move=lampMoves.find(m=>m.page===row.key)
  if(!move)return
  const [x,z]=move.post
  for(let i=0;i<p.length;i+=3){
    if(Math.abs(p[i]-x)>.1||Math.abs(p[i+2]-z)>.1)continue
    for(let d=0;d<3;d++)p[i+d]+=move.delta[d]
  }
}
export function drape(data:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  const span=32768*q
  if(ox+span< -1268||ox-span> -1189||oz+span< -669||oz-span> -548)return
  if(!band){
    // The old east verge crosses the wider gate walk. Its two fans share
    // corners between the asphalt, stone return and brick service wall.
    // Grade all copies of the near grass only. This WSP material carries
    // its own heights, independent of the terrain-delta pass.
    if(ox+span< -1268||ox-span> -1219||oz+span< -669||oz-span> -610)return
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      if(ink[j+3]!==9||ink[j]!==137||ink[j+1]!==147||ink[j+2]!==111)continue
      const x=ox+q*p[i]+1258.885,z=oz+q*p[i+2]+664.865
      const s=-sa*x-ca*z-gateFoot,t=ca*x-sa*z
      if(s< -65.25||s> -.4)continue
      // Match every copy of the coarse verge vertices, including the
      // corners behind the service wall shared by the long triangle fan.
      const left=t< -3.95&&t>=Math.min(-10.86,eastBase(s)-1.95)
      const right=s< -31&&t>3.3&&t<8.6+gateSetback(s+gateFoot)
      if(!left&&!right)continue
      // The last fan remains visible in the narrow seam under the
      // battered stone return. Match the 142 mm roadbed cut there.
      const y=Math.round((gateY(s)-.142-oy)/q)
      if(y>=-32768&&y<32768)p[i+1]=Math.min(y,p[i+1])
    }
    return
  }
  for(const {post:[a,b,top],delta} of lampMoves){
    if(Math.abs(ox-a)>=span+1||Math.abs(oz-b)>=span+1)continue
    const shift=delta.map(d=>Math.round(d/q))
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
      if(rgb!==0x565e5f&&rgb!==0x868982&&rgb!==0xa9afad&&rgb!==0xf3f1e8)continue
      const x=ox+q*p[i]-a,z=oz+q*p[i+2]-b,h=oy+q*p[i+1]-top
      if(x< -1.01||x>.19||z< -.19||z>.67||h< -6.146||h>.104)continue
      if(shift.some((v,k)=>p[i+k]+v< -32768||p[i+k]+v>32767))continue
      for(let d=0;d<3;d++)p[i+d]+=shift[d]
      if(rgb===0x565e5f){ink[j]=221;ink[j+1]=221;ink[j+2]=212}
    }
  }
  for(let i=0,j=0;i<p.length;i+=9,j+=12){
    const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
    if(rgb!==0xe2dfa9&&rgb!==0x565e5f)continue
    const x=ox+q*(p[i]+p[i+3]+p[i+6])/3,z=oz+q*(p[i+2]+p[i+5]+p[i+8])/3
    if(rgb===0x565e5f){
      if(posts.some(([a,b])=>Math.hypot(x-a,z-b)<1.27))
        for(let k=j;k<j+12;k+=4){ink[k]=221;ink[k+1]=221;ink[k+2]=212}
      continue
    }
    // The yellow splitter replaces only the old centre dashes. Leave
    // both edge stripes, the crossing and the rest of the street alone.
    const v=-sa*(x+1258.885)-ca*(z+664.865),t=ca*(x+1258.885)-sa*(z+664.865)
    // The two ends of the public-side dash were 9 mm above its road.
    if(v> -14.22&&v< -11&&t>1.63&&t<2.73){
      for(let k=i;k<i+9;k+=3)p[k+1]-=Math.round(.005/q)
    }
    // Keep the last exterior dash seated on the old bend.
    if(v> -7&&v< -3.5&&t>.4&&t<1.24){
      for(let k=i;k<i+9;k+=3){
        const s=-sa*(ox+q*p[k]+1258.885)-ca*(oz+q*p[k+2]+664.865)
        if(s> -6.8&&s< -3.6)p[k+1]-=Math.round(.007/q)
      }
    }
    if(v<0||v>44||Math.abs(t)>.22)continue
    for(let k=i;k<i+9;k+=3){
      const h=Math.round((data.height(ox+q*p[k],oz+q*p[k+2])-.091-oy)/q)
      if(h>=-32768&&h<32768)p[k+1]=h
    }
  }
}

function floor(m:Lot|undefined,f:Faces,a:P,b:P,c:P,d:P,ink:number,k=107){
  if((b[0]-a[0])*(c[2]-a[2])>(b[2]-a[2])*(c[0]-a[0]))[b,d]=[d,b]
  if(m)m.quad(a,b,c,d,ink,k)
  else f.deck.push(...a,...b,...c,...a,...c,...d)
}
function panel(f:Faces,a:P,b:P,c:P,d:P){
  f.wall.push(...a,...b,...c,...a,...c,...d)
}
function obstacle(f:Faces,a:P,b:P,h:number){
  panel(f,lift(a,-.17),lift(b,-.17),lift(b,h),lift(a,h))
}

// A walk or ride planned through the island must start on the same
// apron as the rendered wheels. Limit this lookup to its two street
// strips and ignore the old bed where the fill tapers below ground.
export function pavement(s:SurfaceData,x:number,z:number){
  if(x< -1271||x> -1170||z< -673||z> -540)return
  const h=s.height(x,z),levels=s.levels(x,z)
  for(let i=levels.length-1;i>=0;i--){
    const {y,id}=levels[i]
    if(y>h&&id.startsWith('surface.hs2-checkpoint-deck'))return y
  }
}

// Common .18 m coping and paved walk. The gate-side curb flares only
// into the space between the old pavement and the line of brick piers.
function footway(m:Lot|undefined,f:Faces,at:At,end:number,west=false,start=west?-47:-60){
  const outside=[
    [-70.5,-2.77,4.65,-3.71,5.63],[-69.5,-2.91,4.46,-4.08,5.97],
    [-68.5,-3.067,4.277,-4.94,6.921],[-67.5,-3.2,4.103,-5.794,7.862],
    [-66.5,-3.36,3.925,-6.126,8.315],[-66,-3.435,3.831,-5.89,8.346],
    [-65.5,-3.51,3.716,-5.56,8.29],[-65,-3.56,3.64,-5.56,8.222]
  ]
  const section=(u:number)=>{
    // Trace the original exterior bend back to its narrow pavement.
    // Keep a paved shoulder in front of both the plinth and the sign.
    const tie=u< -65
    const from=tie?interpolate(outside,u,west?2:1):gateT(u,west?1:-1)
    const to=tie?interpolate(outside,u,west?4:3):west?westBase(u)-.178+gateSetback(u+gateFoot):eastBase(u)
    const sign=west?1:-1
    const inner=from+.18*sign
    // The gate walk slopes down beside the blue sign and stays low
    // behind the steel rail. Keep the wall seat at the old foundation.
    const cut=west?.069*ease((u+46)/3)*ease((-26-u)/2.5):0
    // The two retained W01.TreeBed lips begin at t=6.40 and 6.57.
    // Bend the paving joint around them, leaving the rail-side path.
    const nearBeds=west?ease((u+46)/3)*ease((-31-u)/2.5):0
    const original=inner+Math.min(Math.abs(to-inner)*.69,1.59-.986*nearBeds)*sign
    const run=u+gateFoot
    const path=west&&run>11&&run<28?walkEdges(run):undefined
    const lane=path?mix(original,path.joint,ease((run-11)/1.5)*ease((28-run)/3)):original
    const camber=.0065*from*Math.max(0,(-63-u)*.5)
    const q=(t:number,h=0)=>{
      if(tie){
        const blend=ease((u+69)/2.65)
        const p=at(u,t)
        p[1]=mix(p[1]+.009,at(u,from)[1]+.11,blend)+h
        return p
      }
      // Roll down only the cycle-side kerb, after the end of the booth.
      const ramp=path ? .101*cycleExit(u)*
        (1-ease((t-inner)/(lane-inner))):0
      return at(u,t,h+.11-ramp-cut*Math.min(1,(t-to)/(lane-to))-(t===from?0:camber))
    }
    // Outside the throat the walkway turns across the foot of the
    // inscription plinth and the steel planter. End beneath the two
    // foundations, never in the driving surface.
    const apron=q(to)
    if(u> -70.5&&u<=-65.5){
      const edge=west?interpolate([[-70.5,5.63],[-70,7.38],[-69.5,10.9],[-68.5,14.15],[-65.5,14.15]],u,1)
        :interpolate([[-70.5,-3.71],[-70,-5.46],[-69.5,-7.19],[-68.5,-7.96],[-65.5,-7.96]],u,1)
      const outer=at(u,edge,.015)
      apron[0]=outer[0]
      apron[1]=Math.max(outer[1],apron[1]-.011*Math.abs(to-edge))
      apron[2]=outer[2]
    }
    return {a:q(from),b:q(inner),e:q(lane),c:q(to),apron,d:(k:number)=>q(mix(inner,to,.51)+k*sign,.009)}
  }
  let p=section(start)
  for(let i=start*2+1;i<=Math.ceil(end*2);i++){
    const q=section(Math.min(end,i*.5))
    floor(m,f,p.a,p.b,q.b,q.a,i%3===0?0xbab9af:0xcac9be)
    const low=west&&i<=-56&&i>=-90
    const surface=i%4===0?0xc8c6bd:0xd1cec4
    const channel=west&&i>=-104&&i<=-80
    floor(m,f,p.b,p.e,q.e,q.b,channel?0xabaaa3:low?i%4===0?0xabab9f:0xb0b0a6:surface)
    floor(m,f,p.e,p.c,q.c,q.e,surface)
    if(i<=-131){
      if(i===-140){
        const a=west?q.apron:q.c,b=west?q.c:q.apron
        if(m)m.tri(p.c,a,b,surface,107)
        else f.deck.push(...p.c,...a,...b)
      }else floor(m,f,p.c,p.apron,q.apron,q.c,surface)
      m?.quad(p.apron,lift(p.apron,-.49),lift(q.apron,-.49),q.apron,0x989688,105)
      if(i===-131)m?.quad(q.c,q.apron,lift(q.apron,-.49),lift(q.c,-.49),0x989688,105)
    }
    if(m){
      m.quad(p.a,q.a,lift(q.a,-.25),lift(p.a,-.25),0x9b998f,105)
      if(i> -131&&i<=-52)
        m.quad(p.c,lift(p.c,-.62),lift(q.c,-.62),q.c,0xa29e91,105)
      if((!west&&i> -94)||i> -50)for(const k of [-.088,0,.088])
        m.quad(p.d(k),q.d(k),q.d(k+.034),p.d(k+.034),0xb7b198,105)
      if(i%2===0){
        m.beam(lift(p.a,.003),lift(p.e,.003),.012,.007,0xaaa79e)
        m.beam(lift(p.e,.003),lift(p.c,.003),.012,.007,0xaaa79e)
      }
      if(channel||low)m.beam(lift(p.e,.003),lift(q.e,.003),channel?.076:.052,.007,channel?0xb59d67:0x898c82)
      if((start< -65&&i===start*2+1)||(end>0&&i===Math.ceil(end*2))){
        const q0=i===start*2+1?p:q
        m.quad(q0.a,q0.c,lift(q0.c,-.25),lift(q0.a,-.25),0xaca89e,105)
      }
    }
    p=q
  }
}

// The surveyed cross-street is oblique. Intersect its offset lines with
// the incoming ones, rounding the curb, tactile strip and battered stone
// face together. Rejoin the other author's first section at station 28.
function corner(data:SurfaceData,h:At,v:At):At{
  const start=55.5,end=61.5
  return (s,t,dy=0)=>{
    if(s<=start)return h(s,t,dy)
    if(s>=end){
      // Ease around existing tree 4397 instead of trapping the trunk
      // between the face of the wall and its coping.
      const pocket=.63*ease((2.58-Math.abs(s-64.61))/1.97)*ease((-t-3.8)/1.75)
      return v(s-start,t-pocket,dy)
    }
    const a=h(start,t),b=v(6,t),c=h(start+1,t),d=v(7,t)
    const dx=c[0]-a[0],dz=c[2]-a[2],ex=d[0]-b[0],ez=d[2]-b[2]
    const k=((b[0]-a[0])*ez-(b[2]-a[2])*ex)/(dx*ez-dz*ex)
    const f=(s-start)/(end-start)
    const bez=(a:number,b:number,n:number)=>mix(mix(a,a+k*n,f),mix(a+k*n,b,f),f)
    const x=bez(a[0],b[0],dx),z=bez(a[2],b[2],dz)
    return [x,(roadLevel(x,z,2.5)??data.height(x,z))+dy,z]
  }
}

// 00:13–00:23 and the close reverse view at 00:32. The rounded polygon
// joints run across the corner. Each course is set back a little more
// than the course below, with a continuous cap over the mortar bed.
const height=(u:number)=>1.55-.68*ease((u-59)/24.5)
function stoneFace(m:Lot|undefined,f:Faces,at:At,data:SurfaceData){
  const end=83.5
  const join=(s:number)=>ease((s-79.5)/4)
  const face=(u:number,k:number,depth=0):P=>{
    const b=at(u,eastBase(u)),p=at(u,eastBase(u)-.308*k*(1-join(u))+depth)
    p[1]=b[1]+mix(.11,height(u)-.062,k)
    return p
  }
  for(let i=-54;i<167;i++){
    const a=i*.5,b=a+.5,l=face(a,0),r=face(b,0),p=face(a,1),q=face(b,1)
    const top=(u:number)=>lift(face(u,1,.025*(1-join(u))),.062)
    const back=(s:number,j:number)=>{
      // Narrow the backslope on the inside of the N/W turn. Extending
      // the last course past the centre of curvature folds it under.
      const w0=.37-.098*ease((6-Math.abs(s-58.5))/3)
      const broad=ease((s+27)/7)*ease((54-s)/10)
      const width=mix(w0*j,[0,.85,1.86,3.86,5.45,7.47][j],broad)
      const p=at(s,eastBase(s)-.58-width),t=top(s),w=join(s)
      const relief=ease((s+27)/1.4)*ease((-17.5-s)/2.5)
      const rearY=data.height(p[0],p[2])+.039+.30*relief*ease((j+1)/3)
      const bed=mix(t[1],rearY,ease(j/5))
      const crestY=t[1]+[0,.24,.48,.85,.79,0][j]
      p[1]=Math.max(rearY,mix(bed,j===5?rearY:crestY,broad))
      if(!w)return p
      // Ziwei West's first section. Match the lawn too, all the way
      // over the ridge and back down to the original surveyed bed.
      const crest=at(s,-11.88,1.23),rear=at(s,-18.08,.04)
      const blend=(a:P,b:P,f:number):P=>[mix(a[0],b[0],f),mix(a[1],b[1],f),mix(a[2],b[2],f)]
      const seam=lift(blend(t,crest,.51),.068)
      const target=j<=2?blend(t,seam,(j+1)/3):j===3?crest:blend(crest,rear,(j-3)/2)
      return blend(p,target,w)
    }
    if(m){
      m.quad(lift(l,-.2),lift(r,-.2),q,p,0x888779,105)
      m.quad(p,q,top(b),top(a),0xbdb9ad,105)
      if(i%10===0)m.pipe(face(a,0,.043),face(a,1,.043),.024,0xa49d8a,4)
    }else panel(f,lift(l,-.18),lift(r,-.18),top(b),top(a))
    floor(m,f,top(a),top(b),back(b,0),back(a,0),0xc8c3b8)
    for(let j=0;j<5;j++){
      const p0=back(a,j),p1=back(b,j),p2=back(b,j+1),p3=back(a,j+1)
      const inVet=(q:P)=>q[0]> -1201&&q[0]< -1193&&q[2]> -588&&q[2]< -580
      if(!m&&(inVet(p0)||inVet(p1)||inVet(p2)||inVet(p3)))continue
      floor(m,f,p0,p1,p2,p3,0x849555,4)
    }
    if(m)m.quad(back(a,5),back(b,5),lift(back(b,5),-.21),lift(back(a,5),-.21),0x777e4d,4)
    if(m){
      const p=back(a,0)
      m.plant(lift(p,-.066),.39+.21*m.rand(),i%3?2:5)
      if(i%2===0)m.plant(lift(back(a,1),-.082),.77+.38*m.rand(),i%4?5:3)
      if(a> -21&&a<51){
        m.plant(lift(back(a,2),-.089),.58+.47*m.rand(),i%3?3:5)
        if(i%2)m.plant(lift(back(a,3),-.071),.89+.38*m.rand(),i%3?5:3)
      }
    }
  }
  if(!m)return
  // Staggered fitted cells with irregular shoulders. Cut the two partial
  // courses at each end instead of letting them spill over the joint.
  const palette=[0xbebbac,0xbab9ac,0xc2bfb1,0xbcb9aa,0xb7b4a7,0xbebcaf]
  for(let j=0;j<4;j++)for(let u=-27-(j%2)*.24;u<end;u+=.48){
    const a=Math.max(-27,u),b=Math.min(end,u+.48)
    if(b-a<.06)continue
    const cell=(d:number,k:number)=>{
      // Warp the shared mortar lines and knit the shoulders into the
      // neighbouring half-course. Clip the first and last course flat.
      const w=mix(a,b,d),v=j===0&&k<.25?.028:j===3&&k>.75?3.972:j+k
      const x=w+.044*Math.sin(v*3.36+w*5.13)*Math.min(1,5*(b-a))
      const y=v+.1*Math.cos(w*6.7-v*1.2)*Math.sin(Math.PI*v/4)
      return face(x,y/4,.029+.012*Math.sin(Math.PI*k))
    }
    const ring=[cell(.027,.216),cell(.465,-.122),cell(.557,-.116),cell(.973,.218),
                cell(.973,.782),cell(.548,1.124),cell(.446,1.119),cell(.027,.786)]
    const c=palette[Math.floor(m.rand()*palette.length)]
    const centre=cell(.5,.5)
    for(let k=0;k<8;k++)m.tri(centre,ring[k],ring[(k+1)%8],c,105)
  }
}

// 00:26.5–00:37.5. Brick seat, recessed green pier panels and two
// tiers of soldier courses. The original model owns the end pier at
// v=36.2, and the last cut-out rice panel ends against its north face.
function brickFence(m:Lot|undefined,f:Faces,at:At,ink?:Letter){
  const post=(u:number,h:number,t=0)=>at(u,westBase(u)+t,h+.11)
  // Seen behind the last two old rice panels and through the adjoining
  // ironwork at 00:26.5. Keep the stems outside the original fence.
  const bamboo=(lot:Lot,u:number)=>{
    const h=3.09+1.017*lot.rand()
    for(const bias of [-.31,.17,.365]){
      const base=post(u,-.238,.944)
      lot.pipe(base,post(u+bias,h,.86+bias),.02,0x646739,4)
      lot.pipe(post(u+bias*.766,-.232,1.12),post(u+bias*1.21,h+.16,1.18+bias),.014,0x756e50,4)
      lot.plant(post(u+bias,h-.674,.871+bias),.58+.293*lot.rand(),bias>0?3:5)
    }
    for(let k=0;k<2;k++)lot.plant(post(u,.27+k*1.91,.89+lot.rand()*.33),.54+.27*lot.rand(),k?3:2)
  }
  const count=22
  // The long bay seen broadside in f0056 ends at the green inset
  // behind the first sign. Its clear span differs from the uphill bays.
  const axis=(i:number)=>interpolate([[0,firstPier],[4,-8.276],[5,-2.916],[6,3.265],[7,8.65],
    [8,14.59],[9,19.27],[10,23.65],[12,31.52],[13,37.53],[21,67.812],[22,72.108]],i,1)
  for(let i=0;i<=count;i++){
    const a=axis(i)
    if(m&&i){
      const rise=i===4?.692:0
      const pier=(h:number,w:number,r:number,ink:number)=>{
        const left=a-w/2
        m.beam(post(left,h),post(a+w/2,h),w,r,ink)
      }
      pier(1.33+rise/2,.414,3.08+rise,0xae6856)
      pier(.214+rise/2,.478,.449+rise,0x985348)
      pier(2.904+rise,.553,.098,0xb36d56)
      pier(3.003+rise,.455,.125,0x9e5849)
      pier(3.094+rise,.543,.081,0xbe8067)
      pier(3.218+rise,.385,.168,0xad6850)
      for(let j=0;j<21;j++){
        const y=rise+.48+j*.113
        const q=(u:number,v:number)=>post(a+u,v,-.211)
        m.quad(q(-.205,y),q(.205,y),q(.205,y+.009),q(-.205,y+.009),0xc88d75)
      }
      const insets=i===4?[[1.56,2.061],[2.12,3.024],[3.083,3.352]]:
        i===5?[[.741,1.275],[1.334,2.343],[2.402,2.704]]:[[.58,1.11],[1.177,2.338],[2.397,2.692]]
      for(const [lo,hi] of insets){
        m.beam(post(a-.104,(lo+hi)*.5,-.216),post(a+.104,(lo+hi)*.5,-.216),.017,hi-lo,0x284b41)
        for(const u of [-.031,.038])m.pipe(post(a+u,lo,-.228),post(a+u,hi,-.228),.005,0x5b7165,4)
      }
      for(let j=-2;j<=2;j++)m.pipe(post(a+j*.072,3.143+rise,-.2),post(a+j*.072,3.3+rise,-.2),.011,0x834d3d,4)
    }
    if(i===count)break
    const b=axis(i+1),high=.407
    if(!m){
      obstacle(f,post(a,0,-.139),post(b,0,-.139),2.737)
      continue
    }
    m.beam(post(a,(high-.25)/2),post(b,(high-.25)/2),.328,high+.25,0x9f594a)
    m.beam(post(a,high),post(b,high),.393,.071,0xad6c56)
    for(let y=.061;y<high-.04;y+=.083){
      m.quad(post(a,y,-.167),post(b,y,-.167),post(b,y+.01,-.167),post(a,y+.01,-.167),0xc68670)
    }
    // Disc centres in f0056–0059 and f0067–0070. The plates sit
    // against the iron bars, away from the brick piers.
    for(const [c,level] of [[1.832,1.531],[12.897,1.498],[21.011,1.534],[34.03,1.49]]){
      if(c<a||c>=b)continue
      m.beam(post(c-.334,level-.062,-.043),post(c+.334,level-.062,-.043),.047,.505,0x8094a6)
      const mark=(x:number,h:number,t=-.079)=>post(c+x,h+level,t)
      const ring=(j:number,r:number,t:number)=>mark(Math.cos(j*Math.PI/12)*r,Math.sin(j*Math.PI/12)*r,t)
      for(const [r,t,color] of [[.15,-.079,red],[.131,-.085,white]])
        for(let j=0;j<24;j++)m.tri(mark(0,0,t),ring(j,r,t),ring(j+1,r,t),color)
      ink?.(m,'停',(u,v)=>mark(-u*.196,.1-v*.2,-.095),steel)
      m.beam(mark(.095,.106,-.103),mark(-.095,-.106,-.103),.008,.019,red)
      ink?.(m,'此处禁止停车',(u,v)=>mark((2.5-u)*.092,-.177-v*.09,-.088),white)
    }
    for(const h of [high+.143,2.482,2.724])m.beam(post(a,h),post(b,h),.044,.037,steel)
    for(let j=0;j<32;j++){
      const u=mix(a+.246,b-.246,j/31),top=j%4===0?2.72:2.49
      m.pipe(post(u,high+.034),post(u,top),.0175,steel,4)
    }
    for(let j=0;j<5;j++){
      const u=mix(a,b,(j+.5)/5)
      m.plant(post(u,-.245,.63),.84+.41*m.rand(),j%2?5:2)
      if(i<=8)bamboo(m,u)
    }
  }
  if(m)for(let u=firstPier-6.71;u<firstPier;u+=.763){
    m.plant(post(u,-.233,.749),1.221,3)
    bamboo(m,u)
  }
}

// Curl on the back of each lamp. Keep the stock east poles and lights.
function eastLoops(m:Lot){
  for(const post of posts){
    const move=lampMoves.find(q=>q.post===post)?.delta
    const x=post[0]+(move?.[0]??0),z=post[1]+(move?.[2]??0),y=post[2]+(move?.[1]??0)
    const arc=(j:number):P=>{
      const a=j*Math.PI/8,d=.27*Math.sin(a)
      return [x+d*.884,y-.27-.27*Math.cos(a),z-d*.466]
    }
    for(let j=0;j<8;j++)m.pipe(arc(j),arc(j+1),.036,white,5)
  }
}
function lamp(m:Lot|undefined,f:Faces,at:At,u:number,t:number,headY:number,ink?:Letter){
  const [x,y,z]=at(u,t,u< -28?.044:.11)
  const shaft=headY-y
  const q=(d:number,h:number,s=0):P=>{
    const [a,,b]=at(u+s,t-Math.sign(t)*d)
    return [a,y+h,b]
  }
  if(!m){
    obstacle(f,q(-.075,0),q(.075,0),shaft+.06)
    obstacle(f,q(0,0,-.075),q(0,0,.075),shaft+.06)
    return
  }
  m.pipe([x,y-.05,z],q(0,shaft),.064,white,8)
  m.pipe(q(0,0),q(0,.19),.094,0xd3d0c7,7,true)
  m.pipe(q(-.016,shaft),q(1.62,shaft+.271),.046,white)
  const arc=(k:number)=>q(-.269*Math.sin(k*Math.PI/8),shaft-.27-.27*Math.cos(k*Math.PI/8))
  for(let j=0;j<8;j++)m.pipe(arc(j),arc(j+1),.043,white,5)
  m.beam(q(1.42,shaft+.234),q(1.94,shaft+.316),.207,.087,0xd0cec1)
  m.beam(q(1.49,shaft+.187),q(1.91,shaft+.254),.172,.021,0x96978d)
  if(!ink)return
  for(const level of [4.135,4.754]){
    const h=level-y
    const spot=(j:number,r:number,s:number)=>q(r*Math.cos(j*Math.PI/12),h+r*Math.sin(j*Math.PI/12),s)
    for(const [r,c,s] of [[.307,0xb33b35,-.083],[.252,white,-.093],[.307,0x96948b,-.068]])
      for(let j=0;j<24;j++)m.tri(q(0,h,s),spot(j,r,s),spot(j+1,r,s),c,105)
    if(level<4.4)ink(m,'30',(i,j)=>q(.21*(.5-i),h+.159-.312*j,-.109),0x292d30)
    else ink(m,'慢',(i,j)=>q(-.357*i,h+.184-.358*j,-.109),0x292d30)
  }
}

// The four plinth corners and screen were triangulated independently.
function checkpoint(m:Lot|undefined,f:Faces,at:At,ink?:Letter){
  const q=(u:number,d:number,h:number):P=>{
    const a=(u-3.02)/2.52,b=(d+.665)/1.33
    const coord=(i:number)=>mix(mix(boothBase[2][i],boothBase[3][i],a),
      mix(boothBase[1][i],boothBase[0][i],a),b)
    const [x,,z]=at(coord(0),coord(1))
    return [x,1.346+h,z]
  }
  const corners=[q(3.02,-.665,0),q(5.54,-.665,0),q(5.54,.665,0),q(3.02,.665,0)]
  // f0049–0052: the red barrier sits on the asphalt in front of the
  // low stone sill. Keep the measured screen and glazing elevations.
  const ground=([x,,z]:P,h=0):P=>[x,(roadLevel(x,z)??1.18)+h,z]
  if(!m){
    for(let i=0;i<4;i++){
      const a=corners[i],b=corners[(i+1)%4]
      panel(f,ground(a,-.018),ground(b,-.018),lift(b,2.69),lift(a,2.69))
    }
  }else{
    const rim=(a:number,b:number,w:number,h:number,r:number,c:number,d=0)=>m.beam(q(a,d,h),q(b,d,h),w,r,c)
    const base=Math.max(...corners.map(p=>ground(p)[1]))-corners[0][1]
    const sill=base+.138
    const skirt=[q(3.02,-.665,sill),q(5.2,-.665,sill),q(5.2,.665,sill),q(3.02,.665,sill)]
    for(let j=0;j<4;j++){
      const a=skirt[j],b=skirt[(j+1)%4]
      m.quad(a,b,ground(b,-.018),ground(a,-.018),0x96958f,104)
    }
    rim(3.02,5.2,1.33,sill+.039,.078,0x8e8c82)
    rim(3.11,5.18,1.145,(1.167+sill+.078)/2,1.167-sill-.078,0xc6c9be)
    rim(3.104,5.186,1.16,sill+.178,.175,0x979f9b)
    rim(3.11,5.18,1.163,.984,.194,0x186348)
    rim(3.14,5.15,1.063,1.66,1.037,0x365259)
    rim(3.11,5.18,1.17,1.164,.076,0xe5e7db)
    for(const d of [-.556,.556]){
      for(const u of [3.135,4.06,4.341,5.153])rim(u-.034,u+.034,.067,1.66,1.014,white,d)
      for(const [a,b,c] of [[3.17,4.02,0x597578],[4.39,5.1,0x65878b]]){
        const p=(u:number,h:number)=>q(u,d,h)
        m.tri(p(a,2.121),p(b,2.121),p(b,1.311),c)
        m.tri(p(a,2.121),p(b,1.311),p(a,1.613),0x507079)
      }
      rim(3.15,5.19,.088,2.157,.065,white,d)
    }
    rim(5.161,5.2,.064,1.669,1.02,white)
    rim(3.071,5.22,1.236,2.331,.314,0x176747)
    rim(2.933,5.376,1.467,2.522,.094,white)
    rim(3.011,5.345,1.396,2.598,.075,0x969e98)
    // f0040–0052 resolve the two upper screen corners separately from
    // the canopy lip. Only the display sits back on the existing roof.
    rim(4.882,5.083,1.313,2.84,.534,white,.008)
    rim(5.082,5.107,1.233,2.84,.453,0x502c2e,.008)
    for(let j=0;j<6;j++)rim(5.108,5.121,1.185,2.671+j*.067,.009,0x914545,.008)
    // Green band and blue parking plate visible at 00:25. No guessed
    // sentence in the LED panel, nor on the temporary fee board.
    ink?.(m,'西门',(u,v)=>q(5.236,(.5-u)*.216,2.447-.218*v),0xe4eee1)
    rim(5.182,5.24,.362,1.367,.437,0x2e5887,.34)
    ink?.(m,'P',(u,v)=>q(5.254,.34-u*.366,1.544-.353*v),white)
    rim(5.201,5.544,1.214,(base+.681)/2,.681-base,0xad2e38)
    rim(5.204,5.542,1.204,base-.022,.057,0x602421)
    for(const sign of [-1,1]){
      const d=.541*sign
      const foot=ground(q(5.54,d,0),-.014)[1]-corners[0][1]
      rim(5.204,5.552,.092,(foot+.707)/2,.707-foot,0xe96b69,d)
      for(const h of [.142,.468,.809]){
        rim(5.206,5.564,.118,base+h,.115,0xe96b69,sign*.592)
        rim(5.564,5.57,.066,base+h,.053,0x772429,sign*.592)
      }
    }
    // The fee board stands on two folded tubular feet beyond the sill.
    // Use the local crossfall for each foot without extending the stand.
    const board=(d:number,h:number)=>q(5.717-.135*(h-base),d,h)
    m.quad(board(-.474,base+.259),board(.474,base+.259),board(.474,1.16),board(-.474,1.16),0xe6ede5)
    for(const d of [-.476,.476]){
      const toe=ground(q(5.717,d,0),.013)
      m.pipe(toe,board(d,1.173),.013,0x9aa4a6,6)
      m.pipe(toe,ground(q(5.55,d,0),.013),.013,0x9aa4a6,6,true)
    }
    for(const h of [base+.338,1.079])m.pipe(board(-.47,h),board(.47,h),.016,0x618b7f,5)
    for(const sign of [-1,1]){
      rim(3.09,3.414,.201,.562,1.03,0xb03b36,.603*sign)
      const arm=(r:number)=>q(3.249,sign*(.63+.413*r),1.008+r)
      m.pipe(q(3.11,.63*sign,1.008),q(3.411,.63*sign,1.008),.115,0x696661,8,true)
      for(let j=0;j<12;j++)m.pipe(arm(j*.236),arm((j+1)*.236),.042,j%2?white:red,4)
    }
  }
  // Two curb guards and the central separating rail have independent slopes.
  for(const line of gateRails){
    for(let j=1;j<line.length;j++){
      const [u,t]=line[j-1],[v,r]=line[j]
      const n=Math.ceil((v-u)/1.52)
      const p=(k:number,h:number)=>at(mix(u,v,k/n),mix(t,r,k/n),h)
      for(let i=0;i<n;i++){
        if(!m){
          obstacle(f,p(i,0),p(i+1,0),1.16)
          continue
        }
        m.pipe(p(i,0),p(i,1.16),.034,steel,6,true)
        m.pipe(p(i,0),p(i,.076),.073,0x898883,6,true)
        for(const h of [.13,.975,1.134])m.beam(p(i,h),p(i+1,h),.046,.048,steel)
        for(let t=1;t<=10;t++)m.pipe(p(i+t/11,.132),p(i+t/11,.978),.014,0x666b67,4)
      }
      if(!m||j<line.length-1)continue
      m.pipe(p(n,0),p(n,1.161),.035,steel,6,true)
      if(line===gateRails[2])continue
      // The west board projects forward from the final rail. Neither
      // gate width nor the line of footings changes at the sign.
      const west=line===gateRails[0]
      const g=(t:number,h:number,d=0)=>at(v+d+(west?.301:0),r+t+(west?.07:0),h+(west?.248:.077))
      if(west)m.beam(p(n,.998),g(0,.755),.038,.044,steel)
      m.beam(g(-.267,.755),g(.267,.755),.037,.328,0x719196)
      m.quad(g(-.016,.66,.024),g(.016,.66,.024),g(.016,.814,.024),g(-.016,.814,.024),white)
      m.tri(g(-.055,.795,.024),g(.055,.795,.024),g(0,.866,.024),white)
    }
  }
}

// The small brick service wall and its inset door stop at the change to
// grey render below the first planter. The raised letters are legible
// across the overlapping 00:20.5, 00:21.5 and 00:22.5 frames.
function service(m:Lot|undefined,f:Faces,at:At,ink?:Letter){
  const p=(u:number,h:number,d=0)=>at(u-22.74,eastBase(u-22.74)-.16+d,h+.11)
  for(const [a,b,h,c] of [[-17.67,-9,2.49,0xb58670],[-9,0,2.51,0xb9836e],
    [0,8.82,2.51,0xbb8973],[8.82,14,2.95,0x9e6955],[14,18.25,1.939,0x938f88]]){
    if(a>=14){
      // In the close view at 00:24.5 the render sits on the sloped
      // stonework, leaving its lower courses exposed right to the door.
      if(m){
        m.beam(p(a,1.653,-.283),p(b,1.653,-.283),.263,.604,c)
        m.beam(p(a,h,-.283),p(b,h,-.283),.387,.095,0xa7a092)
        m.beam(p(a,1.389,-.283),p(b,1.389,-.283),.325,.065,0x87837b)
      }else panel(f,p(a,1.351,-.151),p(b,1.351,-.151),p(b,h,-.151),p(a,h,-.151))
      continue
    }
    if(!m){obstacle(f,p(a,0,.14),p(b,0,.14),h);continue}
    m.beam(p(a,(h-.31)/2),p(b,(h-.31)/2),.263,h+.31,c)
    m.beam(p(a,h),p(b,h),.445,.094,0x918c81)
    for(let j=1;j*.104<h;j++){
      const z=j*.104
      m.quad(p(a,z,.14),p(b,z,.14),p(b,z+.012,.14),p(a,z+.012,.14),0xc29e89)
    }
  }
  // The slatted transom at 00:25 follows the little brick wall down
  // the footway, clear of the original monument and stock gate lamp.
  const end=-17.63
  const jamb=(t:number,h:number,u=0)=>p(end+u,h,t)
  for(const t of [0,1.97]){
    if(!m)obstacle(f,jamb(t-.108,0),jamb(t+.108,0),3.16)
    else{
      m.beam(jamb(t,1.513,-.161),jamb(t,1.513,.16),.221,3.26,0x925842)
      m.beam(jamb(t,.17,-.175),jamb(t,.17,.17),.294,.345,0x9b9a8e)
      m.beam(jamb(t,2.598,-.179),jamb(t,2.598,.172),.272,.463,0x87513c)
    }
  }
  if(!m)return
  for(const [h,w,t,c] of [[2.44,.348,.077,0x7b7468],[2.988,.421,.094,0x959386],[3.14,1.073,.113,0x686b65]]){
    m.beam(jamb(-.49,h),jamb(2.14,h),w,t,c)
  }
  for(let j=1;j<19;j++)m.pipe(jamb(j*.104,2.459),jamb(j*.104,2.964),.032,0xa9a89d,4)
  for(let j=0;j<16;j++){
    const u=-17.7+1.125*j
    m.pipe(p(u,-.34,-.97),p(u,2.09,-.852),.033,0x6b6d43,4)
    m.plant(p(u,-.18,-.944),1.27,3)
    m.plant(p(u,.804,-.91),1.23,2)
    m.plant(p(u,2.042,-.851),.83+.411*m.rand(),j%2?3:5)
  }
  // Close both returns of the roof over the painted inset door.
  for(const u of [8.82,14])m.beam(p(u,1.431,-1.51),p(u,1.431),.183,3.19,0x8f7569)
  m.beam(p(8.82,1.43,-1.532),p(14,1.43,-1.532),.114,3.21,0x847f73)
  m.beam(p(9.13,1.159,.168),p(10.48,1.159,.168),.073,2.323,0xd1cec2)
  m.beam(p(9.29,1.866,.221),p(10.33,1.866,.221),.049,.557,0x818884)
  m.beam(p(8.963,2.403,.168),p(10.56,2.403,.168),.257,.145,0x805447)
  m.beam(p(8.715,3.07,-.542),p(14.001,3.07,-.542),1.922,.077,0x666864)
  for(let i=0;i<17;i++)m.beam(p(8.8+i*.317,3.117,-1.51),p(8.8+i*.317,3.117,.425),.035,.031,0x898d88)
  if(!ink)return
  const name='华南农业大学科技园'
  const point=(u:number,y:number,t=0)=>{
    const [x,,z]=at(5.72+u*.655,-7.41+t)
    return [x,3.139+y,z] as P
  }
  for(let i=0;i<name.length;i++){
    m.pipe(point(i,-.291),point(i,1.092),.021,0x286349,5)
    m.pipe(point(i,1.06),point(i,-.219,-.613),.017,0x286349,5)
  }
  for(const y of [.476,1.02])m.beam(point(-.25,y),point(name.length-.75,y),.041,.044,0x236a50)
  ink(m,name,(x,y)=>point(x,1.088-y*.691,.072),0xbf9a64)
}

// Wall condensers on paired galvanized brackets, with a small fan
// behind a grille. The two white buildings have different window bays.
function condenser(m:Lot,p:(u:number,h:number,d:number)=>P,x:number,y:number){
  const q=(u:number,h:number,d:number)=>p(x+u,y+h,d)
  m.beam(q(-.401,0,.47),q(.401,0,.47),.386,.536,0xe2e1d5)
  const rim=(j:number)=>q(-.114+.2*Math.cos(j*Math.PI/6),.2*Math.sin(j*Math.PI/6),.668)
  for(let j=1;j<11;j++)m.tri(rim(0),rim(j),rim(j+1),0x8c948f)
  for(let j=-3;j<=3;j++){
    const r=Math.sqrt(.041-.0025*j*j)
    m.quad(q(-.114-r,j*.05,.675),q(-.114+r,j*.05,.675),q(-.114+r,j*.05+.018,.675),q(-.114-r,j*.05+.018,.675),0xc7c9bc)
  }
  for(const t of [-.29,.29]){
    m.beam(q(t,-.282,.191),q(t,-.282,.682),.048,.042,0x727974)
    m.pipe(q(t,-.296,.612),q(t,-.523,.196),.017,0x727974,4)
  }
}

// At 00:20 the white building is above the bank. At 00:25 it resolves
// into barred windows, paired AC units and brown projecting slabs. Keep
// both surveyed wall planes and the sloping parapet of the WSP shell.
function slopeHouse(m:Lot){
  const face=(ax:number,az:number,bx:number,bz:number,h0:number,h1:number,n:number)=>{
    const w=Math.hypot(bx-ax,bz-az),bay=w/n
    const p=(u:number,h:number,d=.128):P=>[ax+((bx-ax)*u-(bz-az)*d)/w,h,az+((bz-az)*u+(bx-ax)*d)/w]
    const panel=(a:number,b:number,lo:number,hi:number,d:number,c:number)=>
      m.quad(p(a,lo,d),p(b,lo,d),p(b,hi,d),p(a,hi,d),c,106)
    m.quad(p(0,2.1),p(w,2.1),p(w,h1),p(0,h0),0xe3ded0,106)
    for(let y=2.22;y<13.16;y+=.254)panel(0,w,y,y+.011,.145,0xcac2b5)
    for(let u=.27;u<w;u+=.27)panel(u-.009,u,2.11,13.13,.144,0xd5ccbd)
    for(const y of [4.906,7.496,10.091,12.692]){
      m.beam(p(.098,y,.218),p(w-.099,y,.218),.467,.139,0x997968)
      m.beam(p(.099,y+.094,.245),p(w-.095,y+.094,.245),.536,.078,0xe1d7c8)
    }
    for(let i=0;i<n;i++){
      const centre=(i+.5)*bay,edge=i*bay
      if(i%3===0)m.pipe(p(edge+.126,2.28,.543),p(edge+.126,13.11,.543),.059,0xb7ada0,6)
      for(let j=0;j<4;j++){
        const lo=2.96+j*2.593,hi=lo+1.61
        const half=(i+j)%5===0?.703:.934
        const l=centre-half,r=centre+half
        panel(l-.09,r+.09,lo-.092,hi+.095,.166,0x928578)
        panel(l,r,lo,hi,.183,(i+j)%3?0x4a5e61:0x697d7a)
        panel(l,r,hi-.121,hi,.188,0x354445)
        for(const u of [l,centre,r])panel(u-.023,u+.023,lo,hi,.197,0xc2c8bc)
        m.beam(p(l-.069,lo-.071,.282),p(r+.069,lo-.071,.282),.322,.082,0xd6cabb)
        for(let k=0;k<=10;k++){
          const u=mix(l,r,k/10)
          panel(u-.014,u+.014,lo,hi,.381,0xb8b9ab)
        }
        for(const y of [lo+.28,lo+.79,hi-.19])panel(l,r,y,y+.026,.389,0xd0d1c2)
        if(j===2&&i<n-1&&i%4!==1){
          condenser(m,p,edge+bay,lo+.467)
          if(i%3===0)condenser(m,p,edge+bay,lo+1.189)
        }
      }
    }
    m.beam(p(-.1,h0,.108),p(w+.1,h1,.108),.327,.134,0xb9a997)
  }
  face(-1233.3,-647.9,-1232.4,-635.2,14.216,13.206,4)
  face(-1232.4,-635.2,-1192.2,-637.9,13.206,15.096,12)
}

// Light tile, green slatted shades, window bars and wall condensers
// seen across the slope on the return. Follow HS-051's existing west
// plane and leave the original entrance, side walls and roof in place.
function frontage(m:Lot){
  const dx=17.459,dz=41.752,w=Math.hypot(dx,dz)
  const p=(u:number,h:number,d:number):P=>[-1201.807+(dx*u-dz*d)/w,h,-606.511+(dz*u+dx*d)/w]
  const slab=(a:number,b:number,y:number,h:number,t:number,thick:number,c:number)=>
    m.beam(p(a,y,t),p(b,y,t),thick,h,c)
  const wall=(a:number,b:number,lo:number,hi:number,d:number,c:number)=>
    m.quad(p(a,lo,d),p(b,lo,d),p(b,hi,d),p(a,hi,d),c,106)
  wall(0,w,3.17,13.94,.197,0xded8cc)
  for(let y=3.34;y<13.81;y+=.312)wall(0,w,y,y+.013,.211,0xc9c2b5)
  for(let i=0;i<=14;i++){
    const u=w*i/14
    slab(u-.05,u+.05,8.797,10.49,.222,.042,0xd2cabe)
    if(i===14)break
    const c=u+w/28
    for(const [k,bottom] of [4.161,7.59,11.037].entries()){
      const opening=k===0&&(i===3||i===6||i===7||i===10)
      const l=opening?3.57:bottom,r=bottom+1.499
      const wide=opening?1.194:k===2&&i%3===2?1.09:i%5===2?.73:.904
      wall(c-wide-.069,c+wide+.069,l-.07,r+.07,.239,0x867e74)
      wall(c-wide,c+wide,l,r,.261,(i+k)%3===1?0x3b515c:0x42545a)
      wall(c-wide,c+wide,r-.102,r,.263,0x2c393d)
      for(const x of [c-wide,c,c+wide])wall(x-.022,x+.022,l,r,.276,0xbdc2bd)
      slab(c-wide-.12,c+wide+.12,l-.058,.083,.319,.181,0xb8b4a7)
      if(!opening&&(k===0||i%4===2)){
        for(let j=-5;j<=5;j++){
          const x=c+wide*j/5.33
          wall(x-.011,x+.011,l,r,.306,0xb9bfba)
        }
        for(const h of [l+.33,r-.311])wall(c-wide,c+wide,h,h+.023,.311,0xc7c7b9)
      }
      if(k!==2||i%5===3)continue
      condenser(m,p,c+.62,10.647)
      if(i===1||i===4||i===6){
        condenser(m,p,c-.286,10.647)
        if(i===4)condenser(m,p,c-1.177,10.647)
      }
    }
  }
  for(const u of [2.07,14.14,27.919,39.03])m.pipe(p(u,3.36,.39),p(u,13.826,.39),.067,0xaaa397,7)
  for(const [a,b] of [[0,9.39],[13.317,20.117],[25.096,31.95],[36.473,w]]){
    slab(a,b,6.355,.74,.528,.626,0x808f7c)
    for(let i=0;i<8;i++)slab(a,b,5.973+i*.111,.073,.865,.082,i%2?0x619e78:0x75ae84)
    for(let u=a+.19;u<b;u+=1.616)slab(u-.021,u+.021,6.35,.886,.914,.026,0x488163)
  }
  for(const [a,b] of [[9.38,13.33],[20.1,25.13],[31.93,36.5]])slab(a,b,6.31,.8,.618,.819,0xd4ccbc)
  slab(-.229,w+.228,13.81,.221,.351,.664,0xebe4d5)
  slab(-.233,w+.237,14.09,.342,.484,.614,0x575452)
  for(let u=.01;u<w+.21;u+=.198)
    m.pipe(p(u,14.29,.155),p(u,13.978,.827),.067,0x675c55,5,true)
}

// Each surveyed container has four steel feet under a level rim.
function planterRow(m:Lot|undefined,f:Faces,boxes:number[][],ink?:Letter){
  for(const [x,y,z,a] of boxes){
    const c=Math.cos(a),s=Math.sin(a)
    const p=(u:number,v:number,h:number):P=>[x+c*u-s*v,y+h,z-s*u-c*v]
    const rim=(w:number,d:number,h:number)=>[p(-w,-d,h),p(-w,d,h),p(w,d,h),p(w,-d,h)]
    const bottom=rim(.565,.255,.042),top=rim(.59,.27,.442)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      if(!m){obstacle(f,bottom[i],bottom[j],.415);continue}
      m.quad(bottom[i],bottom[j],top[j],top[i],i%2?0xe3e3dd:0xd9d8cf)
      m.beam(top[i],top[j],.03,.016,0x9a9ea0)
      const foot=p(i<2?-.448:.448,i===0||i===3?-.199:.199,0)
      foot[1]=boxes===streetBoxes?y-.048:(roadLevel(foot[0],foot[2])??y)-.023
      m.beam(foot,lift(foot,y+.068-foot[1]),.085,.095,steel)
    }
    if(!m)continue
    m.solid(rim(.548,.229,.372),.032,0x564939)
    for(let j=0;j<13;j++){
      const x=(j-6)*.079,z=.239*(m.rand()-.5),h=.684+.259*m.rand()
      m.plant(p(x,z,.398),.237+.226*m.rand(),j%4?2:5)
      if(j%2)continue
      m.pipe(p(x,z,.384),p(x,z,h),.011,0x5f713b,4)
      for(const side of [-1,1]){
        const a=.091*side,b=.13*Math.sin(j+side)
        m.tri(p(x,z,h-.128),p(x+a,z+b,h-.071),p(x+a*.43,z+.044*side,h-.053),0x93a057,93)
      }
      for(let i=0;i<5;i++){
        const a=i*Math.PI*.4
        m.tri(p(x,z,h),p(x+.046*Math.cos(a),z+.046*Math.sin(a),h+.044),
              p(x+.05*Math.cos(a+1.257),z+.05*Math.sin(a+1.257),h+.044),j%4?0xcc4b56:0xedb66a,93)
      }
    }
  }
  if(boxes!==junctionBoxes)return
  const c=Math.cos(.581718+Math.PI),s=Math.sin(.581718+Math.PI)
  const x=-1189.966717-c*.027+s*.062,z=-543.274342+s*.027+c*.062
  const floor=roadLevel(x,z)??1.59,mid=(floor+.084+2.788911)/2
  const board=(u:number,h:number,v=0):P=>[x+c*u-s*v,mid+h,z-s*u-c*v]
  if(!m){obstacle(f,board(-.395,floor-mid),board(.395,floor-mid),2.789-floor);return}
  for(const t of [-.366,.366]){
    m.pipe(board(t,floor-mid),board(t,2.789-mid),.017,steel,4)
    m.beam(board(t,floor-mid+.023,-.144),board(t,floor-mid+.023,.094),.034,.034,steel)
  }
  m.beam(board(-.395,0),board(.395,0),.038,2.705-floor,steel)
  // f0016–0019 show the pale reverse and its horizontal brace.
  m.beam(board(-.377,0,.021),board(.377,0,.021),.006,2.661-floor,0xe3e4de)
  m.beam(board(-.377,-.012,.026),board(.377,-.012,.026),.005,.023,0x92958f)
  m.beam(board(-.373,0,-.021),board(.373,0,-.021),.006,2.661-floor,0x307787)
  ink?.(m,'欢迎您',(i,j)=>board((i-1)*.183,.35-j*.13,-.027),white)
  m.beam(board(-.276,-.406,-.026),board(.276,-.406,-.026),.004,.155,0xc2b469)
  for(const t of [-.137,.137]){
    m.pipe(board(t,-.105,-.027),board(t,-.105,-.03),.084,red,12)
    m.pipe(board(t,-.105,-.03),board(t,-.105,-.032),.069,white,12)
    m.beam(board(t-.038,-.104,-.033),board(t+.038,-.104,-.033),.002,.031,steel)
  }
  const a=(u:number,h:number)=>board(u,h,-.033)
  m.quad(a(.03,.019),a(.066,.019),a(.066,.148),a(.03,.148),white)
  m.quad(a(-.091,.112),a(.062,.112),a(.062,.148),a(-.091,.148),white)
  m.tri(a(-.176,.13),a(-.07,.079),a(-.07,.181),white)
}

// The camera sees both approaches. Split the stripes at grade breaks.
// Outside the existing checkpoint, the two short pedestrian guards
// end well before the long divider. Retain the gap at the old lamp.
// Distances measured inward from the mouth. Allow three metres for the
// two pedestrian gates to converge, then five to recover the 1.50 m walk.
// The normal allowance prevents the bend squeezing the clear width.
function walkEdges(u:number){
  const k=Math.min(1,Math.max(0,(u-15.68)/5))
  const side=mix(8.46,6.39,ease(k))
  const tangent=2.07*6*k*(1-k)/5
  const width=(1+.5*ease((u-18.12)/2.56))*Math.hypot(1,tangent)
  const edge=mix(10.33,side,ease((u-13.52)/2.16))
  const joint=mix(7.834,side-width-.038,ease((u-12.68)/3))
  return {edge,joint}
}

// Stations shared by the two ends of the kerb guards and the dropped kerb.
// The walking strip has a flush paving joint, not a fence down its middle.
const exitStart=-47.5,exitEnd=-44.5
const cycleExit=(s:number)=>ease(s-exitStart)*ease(exitEnd-s)

function gateWalk(m:Lot|undefined,f:Faces,at:At){
  const dark=0x344345
  const section=(u:number)=>{
    const {edge,joint}=walkEdges(u)
    const s=u-gateFoot
    const cut=.069*ease((s+46)/3)
    const q=(t:number,h=0)=>at(s,t,.11+h-cut*Math.min(1,(t-gateWall(u)-.13)/(joint-gateWall(u)-.13)))
    return {lip:q(edge),rim:q(edge+.097),back:q(gateWall(u)+.05)}
  }
  // Match the kerb strip in footway, including every half-metre grade
  // break. Keep the first post past the booth and stop at the old guard.
  const guard=(a:number,b:number,join=false)=>{
    const path:P[]=[]
    const station=(s:number)=>{
      const cut=.069*ease((s+46)/3)*ease((-26-s)/2.5)
      const end=join&&s===b
      const [u,t]=gateRails[0][0]
      return end?at(u,t,0):at(s,gateT(s,1)+.1,.11-cut)
    }
    path.push(station(a))
    for(let i=Math.floor(a*2)+1;i/2<b-.01;i++)path.push(station(i/2))
    path.push(station(b))
    const pole=(p:P)=>{
      if(!m)return
      m.pipe(lift(p,-.02),lift(p,1.025),.036,dark,8,true)
      m.pipe(lift(p,-.006),lift(p,.076),.052,dark,8,true)
    }
    pole(path[0])
    for(let i=1;i<path.length;i++){
      const p=path[i-1],q=path[i]
      if(!m){obstacle(f,p,q,1.025);continue}
      const last=i===path.length-1
      for(const h of [.135,.89,1.005])
        m.pipe(lift(p,h),lift(q,h),h>.95?.026:.018,dark,7)
      const count=Math.ceil(Math.hypot(q[0]-p[0],q[2]-p[2])/.17)
      const full=i%3===0||last
      if(full&&!(join&&last))pole(q)
      for(let j=1;j<=(full?count-1:count);j++){
        const v:P=[mix(p[0],q[0],j/count),mix(p[1],q[1],j/count),mix(p[2],q[2],j/count)]
        m.pipe(lift(v,.135),lift(v,.89),.012,dark,5)
      }
    }
  }
  guard(-51.25,exitStart)
  guard(exitEnd,gateRails[0][0][0],true)
  let p=section(12.68)
  for(let i=1;i<=80;i++){
    const u=12.68+i*.15,q=section(u)
    const bed=i>6&&i<=66
    if(bed){
      if(!m)obstacle(f,p.lip,q.lip,.154)
      else{
        const a=lift(p.lip,.154),b=lift(q.lip,.154)
        const r=lift(p.rim,.154),s=lift(q.rim,.154)
        m.quad(p.lip,q.lip,b,a,0x91553b,105)
        m.quad(a,b,s,r,0xaa6e4b,105)
        m.quad(r,s,lift(s,-.052),lift(r,-.052),0x754030,105)
        m.quad(lift(r,-.052),lift(s,-.052),lift(q.back,.102),lift(p.back,.102),0x514532,105)
        if(i===7||i===66){
          const v=i===7?p:q
          m.quad(v.lip,v.back,lift(v.back,.154),lift(v.lip,.154),0x8c5138,105)
        }
      }
    }
    p=q
  }
}

function outerGate(m:Lot|undefined,f:Faces,at:At){
  const dark=0x303f42,trim=0x87908d,wood=0x804937
  for(const [u,v,d,n] of [[-63.8,-56.6,-1,5],[-59.3,-54.55,1,4]]){
    const p=(i:number,h:number):P=>{
      const s=mix(u,v,i/n)
      return at(s,gateT(s,d)+d*.109,h+.11)
    }
    for(let i=0;i<=n;i++){
      if(m){
        m.pipe(p(i,-.018),p(i,1.019),.038,dark,8,true)
        m.pipe(p(i,-.006),p(i,.069),.078,dark,8,true)
        m.pipe(p(i,.984),p(i,1.035),.048,trim,8,true)
      }
      if(i===n)break
      if(!m){obstacle(f,p(i,0),p(i+1,0),1.02);continue}
      for(const h of [.11,.776,.952])m.beam(p(i,h),p(i+1,h),.043,.042,dark)
      for(let j=1;j<11;j++)m.pipe(p(i+j/11,.11),p(i+j/11,.775),.013,dark,5)
    }
  }

  // Low canopy on the lettered pier side. The roof is horizontal
  // while each foot meets its own station on the rising sidewalk.
  const level=(s:number,t:number,h:number):P=>gatePoint(s,t,gateY(-58)+.11+h)
  const post=(u:number,t:number,a:number,b:number,w:number,c:number)=>{
    const mid=(a+b)*.5
    m?.beam(gatePoint(u-w*.5,t,mid),gatePoint(u+w*.5,t,mid),w,b-a,c)
  }
  for(const u of [-60.2,-56.35])for(const t of [-5.395,-3.922]){
    const a=at(u,t,.1),b=level(u,t,2.72)
    if(m){
      post(u,t,a[1],b[1],.098,wood)
      post(u,t,a[1],a[1]+.112,.17,steel)
    }else obstacle(f,at(u,t-.05,.1),at(u,t+.05,.1),b[1]-a[1])
  }
  if(m){
    m.beam(level(-60.57,-4.655,2.812),level(-56.01,-4.655,2.812),2.081,.053,0xa5aaab)
    m.beam(level(-60.54,-4.655,2.73),level(-56.04,-4.655,2.73),2.046,.122,steel)
    for(const u of [-60.12,-58.29,-56.47])
      m.beam(level(u,-5.6,2.635),level(u,-3.71,2.635),.078,.084,trim)
  }

  // Slim white post visible against the planter in the broad elevation.
  const marker=(h:number,t=6.57)=>gatePoint(-65.31,t,at(-65,3.64,.109)[1]+h)
  if(!m)obstacle(f,marker(0,6.506),marker(0,6.634),4.84)
  else{
    m.pipe(marker(-.05),marker(4.788),.043,white,9,true)
    m.pipe(marker(-.01),marker(.122),.086,white,9,true)
    m.pipe(marker(4.77),marker(4.973),.109,0xd9dace,8,true)
    m.pipe(marker(4.957),marker(5.014),.116,white,8,true)
    m.beam(marker(4.534,6.501),marker(4.534,6.639),.123,.069,0x92938b)
  }

  // The white twin-arm post is in the rail setback, outside the clear
  // walk. Its ring and bracket are centred on the same shaft.
  const lampAt=(t:number,h:number)=>at(-55.81,3.91+t,h+.11)
  if(!m)obstacle(f,lampAt(-.064,0),lampAt(.064,0),4.65)
  else{
    m.pipe(lampAt(0,0),lampAt(0,4.65),.053,0xdfdfd8,8,true)
    m.pipe(lampAt(0,-.01),lampAt(0,.176),.109,0x999c97,8,true)
    for(const d of [-1,1]){
      m.pipe(lampAt(0,4.58),lampAt(d*.81,4.982),.033,0xe3e3da,7)
      m.beam(lampAt(d*.675,4.918),lampAt(d*1.171,5.103),.147,.079,0xdadbd4)
    }
    const ring=(theta:number)=>lampAt(.212*Math.cos(theta),4.3+.212*Math.sin(theta))
    for(let i=0;i<16;i++)m.pipe(ring(i*Math.PI/8),ring((i+1)*Math.PI/8),.021,white,5)
  }

  // Outside looking in: one cycle gate beside the booth, then a pair
  // of pedestrian gates sharing a centre reader. The two types have
  // separate housings; close the small space between them.
  // Rebuild the plinth up to the joint of the original long footing.
  // The inner face is also the stop for the last speed-gate cabinet.
  const line=[4.36,4.75,5.5,6.5,7.22,8,9,10,11,12,13,14,15,16,17,17.46,18,19,20,21,22,gateReturn]
  const footing=(u:number,d:number,h:number)=>gatePoint(u-gateFoot,gateWall(u)+d,
    -1.543+gateCourse(u)-gateDrop(u-gateFoot)+h)
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i]
    if(!m){
      obstacle(f,footing(a,0,0),footing(b,0,0),3.02)
      obstacle(f,footing(b,.61,0),footing(a,.61,0),3.02)
      continue
    }
    for(const d of [0,.61])m.quad(footing(a,d,-.9),footing(b,d,-.9),footing(b,d,0),footing(a,d,0),0x544c42,105)
    m.quad(footing(a,0,0),footing(b,0,0),footing(b,.61,0),footing(a,.61,0),0x655c51,105)
  }
  const reader=-53.13
  // Set outwards from the iron fence. Clear widths are taken between
  // the innermost surfaces of the folded leaves, including hinge radii.
  const cycleEdge=.114+.028,pedEdge=.083+.028
  const walkPitch=.9+2*pedEdge
  const last=gateWall(reader+gateFoot)-.082
  const first=last-2*walkPitch
  const second=first-.34
  const sides=[second-1.5-2*cycleEdge,second,first,first+walkPitch,last]
  const base=gateY(reader)+.11
  const cross=(u:number,t:number,h:number)=>gatePoint(reader+u,t,base+h)
  if(m){
    for(const h of [.18,.81])m.beam(cross(0,sides[1],h),cross(0,sides[2],h),.083,.054,steel)
  }else obstacle(f,cross(0,sides[1],-.03),cross(0,sides[2],-.03),.87)
  for(const [i,v] of sides.entries()){
    const unit=(u:number,d:number,h:number)=>cross(u,v+d,h)
    const cycle=i<2
    const width=cycle?cycleEdge:pedEdge
    const length=cycle?.784:.61
    if(!m){
      const height=cycle?1.36:1.04
      for(const d of [-width,width])obstacle(f,unit(-length,d,-.03),unit(length,d,-.03),height)
      for(const u of [-length,length])obstacle(f,unit(u,-width,-.03),unit(u,width,-.03),height)
      continue
    }
    if(cycle){
      // Tall card reader at the entry and a folded tubular swing arm.
      const sign=i===0?1:-1
      for(const u of [-.647,.671]){
        const top=u<0?1.34:1.04
        const w=u<0?.232:.174
        post(reader+u,v,base-.04,base+.075,w+.027,steel)
        post(reader+u,v,base+.075,base+top-.12,w,0xb1babb)
        post(reader+u,v,base+top-.12,base+top,w+.003,0x243437)
        m.beam(unit(u,-w*.51,top-.121),unit(u,w*.51,top-.121),w+.006,.032,0x65d6a1)
      }
      m.beam(unit(-.767,-.092,1.027),unit(-.767,.092,1.027),.019,.307,0x1d3036)
      m.beam(unit(-.779,-.056,1.1),unit(-.779,.056,1.1),.01,.044,0x72e7af)
      for(const h of [.185,.897])m.pipe(unit(-.65,0,h),unit(.67,0,h),.036,steel,8)
      const d=sign*.114
      for(const h of [.33,.79])m.pipe(unit(-.51,d,h),unit(.484,d,h),.028,trim,8)
      for(const u of [-.506,.483])m.pipe(unit(u,d,.33),unit(u,d,.79),.028,trim,8)
      for(let j=0;j<5;j++){
        const u=-.35+j*.168
        m.pipe(unit(u,d,.33),unit(u,d,.79),.013,trim,6)
      }
      continue
    }
    const body=(u:number,w:number,h:number,z:number,c:number)=>m.beam(unit(-u,0,h),unit(u,0,h),w,z,c)
    body(.61,.159,.036,.108,steel)
    body(.592,.151,.505,.884,0x9a9f9f)
    body(.603,.164,.952,.052,0x606c6c)
    body(.582,.148,.991,.037,0x213136)
    for(const u of [-.594,.594]){
      m.beam(unit(u,-.073,.796),unit(u,.073,.796),.018,.188,0x1d2c2c)
      m.beam(unit(u,-.047,.817),unit(u,.047,.817),.024,.031,0x76c5a2)
    }
    for(const d of [-1,1]){
      if((d<0&&i===2)||(d>0&&i===4))continue
      const edge=d*.083
      // Park the swing leaves alongside the cabinet, not across the lane.
      m.pipe(unit(-.325,edge,.211),unit(-.325,edge,.918),.028,steel,8)
      m.beam(unit(-.32,edge,.582),unit(.124,edge,.582),.025,.593,0x667f82)
      m.beam(unit(-.32,edge,.782),unit(.124,edge,.782),.036,.05,0xbdd4cd)
    }
  }
  // Seen from outside, place the booth at the kerb and keep all three
  // open channels to its right, never discharging into the booth door.
  const a=-54.284,b=-51.428,t=3.739,r=sides[0]-cycleEdge-.083
  const p=(u:number,v:number,h:number)=>gatePoint(u,v,gateY(b)+.084+h)
  if(!m){
    const corners=[p(a,t,-.26),p(b,t,-.26),p(b,r,-.26),p(a,r,-.26)]
    for(let i=0;i<4;i++)obstacle(f,corners[i],corners[(i+1)%4],3.054)
    return
  }
  const mid=(t+r)*.5
  for(const [h,w,c] of [[.321,1.087,0x90877b],[1.487,1.245,0x324043],[2.34,.462,0x787872]])
    m.beam(p(a,mid,h),p(b,mid,h),r-t,w,c)
  for(const v of [t,r]){
    for(let i=0;i<=4;i++){
      const u=mix(a,b,i/4)
      post(u,v,p(u,v,-.183)[1],p(u,v,2.59)[1],.082,i%4===0?wood:steel)
    }
    for(const h of [.857,1.824,2.111])m.beam(p(a,v,h),p(b,v,h),.097,.046,trim)
  }
  for(const u of [a,b]){
    for(const v of [mid-.463,mid,mid+.463])post(u,v,p(u,v,.862)[1],p(u,v,2.11)[1],.057,trim)
    for(const h of [.857,1.824,2.111])m.beam(p(u,t,h),p(u,r,h),.081,.048,trim)
  }
  // Recessed metal door, vertical louvres and a projecting sill on
  // the road-facing window. No freestanding fixtures in the walkway.
  m.beam(p(a-.017,t+.122,1.074),p(a-.017,r-.122,1.074),.065,2.121,0x273035)
  m.beam(p(a-.059,t+.173,1.494),p(a-.059,r-.173,1.494),.024,1.072,0x53666b)
  m.beam(p(a-.075,t+.184,.98),p(a-.075,t+.353,.98),.047,.03,trim)
  for(let i=0;i<15;i++){
    const u=mix(a+.078,b-.078,i/14)
    post(u,t-.026,p(u,t,2.14)[1],p(u,t,2.527)[1],.037,0xadafa9)
  }
  m.beam(p(a+.085,t-.078,.825),p(b-.085,t-.078,.825),.19,.057,0xaeaaa1)
  m.beam(p(a-.28,mid-.061,2.634),p(b+.28,mid-.061,2.634),r-t+.376,.153,steel)
  m.beam(p(a-.25,mid-.061,2.716),p(b+.25,mid-.061,2.716),r-t+.348,.038,trim)
}

function markings(m:Lot,at:At,outer:Lot){
  const q=(u:number,t:number)=>at(u,t,.0025)
  const yellow=0xe2c889
  // Short transverse bars at the public end, on the existing curved street.
  for(let i=0;i<5;i++){
    const u=-67.74-i*.724
    const p=(d:number,t:number)=>at(u+d,t-.152*d,.004)
    const offset=.106*i+.22
    outer.quad(p(-.165,-2.919+offset),p(-.165,-.12+offset),
      p(.165,-.12+offset),p(.165,-2.919+offset),white)
  }
  const stripe=(row:number[][],w:number,c:number)=>{
    for(let i=1;i<row.length;i++){
      const [a,t]=row[i-1],[b,v]=row[i],n=Math.ceil((b-a)*2)
      const p=(j:number,d:number)=>q(mix(a,b,j/n),mix(t,v,j/n)+d*w)
      const part=a< -47?outer:m
      for(let j=0;j<n;j++)part.quad(p(j,-.5),p(j,.5),p(j+1,.5),p(j+1,-.5),c)
    }
  }
  // The thin ochre line outside the screen wall continues to the
  // island. The white inbound dashes stop before the speed bars.
  stripe([[-65,0],[-54,0],[-51,-.022],[-49,-.083],[-47,-.219],[-45,-.431],
    [-43,-.695],[-41,-1.029],[-39,-1.438],[-37,-1.974],[-35.4,-2.435],
    [-20,-2.478],[-13.6,-2.504]],.11,yellow)
  for(const d of [-1,1]){
    const row:number[][]=[]
    for(let u=-65;u<=-36;u+=.5)row.push([u,gateT(u,d)-d*(.34+.17*ease((u+50)/11))])
    stripe(row,.102,d<0?yellow:white)
  }
  for(const u of [-64.55,-61.74,-58.93,-56.12,-50.5,-47.69,-44.88])
    stripe([[u,1.95],[u+1.24,1.95]],.096,white)
  for(const u of [-54.33,-53.82,-53.31])
    outer.quad(q(u,.105),q(u,3.185),q(u+.113,3.185),q(u+.113,.105),yellow)
  stripe([[-9.264,-1.772],[-7.12,-1.415],[-4,-1.01],[0,-.469],[2,-.246],[5,-.058],[10,0],[18,.014],[30.794,-.018],[42,-.053],[50.711,-.139]],.121,yellow)
  for(const d of [-1,1])stripe([[-14.01,-2.512+d*.834],[-13.62,-2.509+d*.834],[-11.48,-2.086+d*.824],[-10.813,-1.984+d*.787],[-9.224,-1.761+d*.054]],.093,yellow)
  // The white line follows the shallow reverse curve alongside the stone bank.
  const east=[[-36,-7.33],[-20,-6.553],[-11.48,-6.087],[-8.07,-5.82],[-7.12,-5.686],[-5,-5.021],[-3,-4.47],[0,-3.76],[3,-3.358],[5,-3.205],[8,-3.016],
    [13,-2.885],[17,-2.803],[21,-2.742],[26,-2.67],[30.794,-2.637],[35,-2.672],[40,-2.779],[45,-2.92],[50,-3.048],[53,-2.996],[54.88,-2.922]]
  stripe(east,.109,white)
  stripe([[-36,2.46],[-35,2.434],[-21,2.577],[-11.48,2.75],[-8.07,2.811],[-4,2.864],[0,2.78],[12,2.723],[26,2.728],[30.794,2.741],[49,2.812],[61.41,2.803],[66,2.861],[68.76,2.944]],.108,white)
  // f0054–0055. The worn bicycle stencil lies between the thin
  // return line and the kerb at the first pair of green insets.
  const cycle=(u:number,t:number)=>at(-2.545+u,3.138+t,.005)
  const stroke=(x:number,z:number,u:number,v:number)=>{
    const k=.014/Math.hypot(u-x,v-z),a=(z-v)*k,b=(u-x)*k
    m.quad(cycle(x-a,z-b),cycle(x+a,z+b),cycle(u+a,v+b),cycle(u-a,v-b),0xdad9cd,105)
  }
  for(const hub of [-.32,.32])for(let j=0;j<16;j++){
    const a=j*Math.PI/8,b=a+Math.PI/8
    stroke(hub+.174*Math.cos(a),.09+.125*Math.sin(a),hub+.174*Math.cos(b),.09+.125*Math.sin(b))
  }
  stroke(-.32,.09,-.143,-.105);stroke(-.32,.09,.017,.087);stroke(.017,.087,-.143,-.105)
  stroke(-.143,-.105,.173,-.105);stroke(.173,-.105,.017,.087);stroke(.32,.09,.126,-.17)
  stroke(.126,-.17,.244,-.17);stroke(-.215,-.132,-.081,-.132)
  for(const u of [-8.073,-7.591,-7.109,7.85,8.83,9.99,44.19,44.84,45.49]){
    const [a,b]=u<0?[interpolate(east,u,1)+.09,2.69]:u<20?[interpolate(east,u,1)+.084,-.089]:[.092,2.706]
    m.quad(q(u,a),q(u,b),q(u+.127,b),q(u+.127,a),yellow)
  }
  for(let j=0;j<6;j++)stripe([[53.104-.138*j,2.238-.938*j],[55.966-.138*j,2.059-.938*j]],.384,white)
  for(const [s,t,sign] of [[-61.19,-1.608,-1],[-61.19,.971,1],[14.2,-1.538,-1],[14.2,1.724,1],[48.141,-1.411,-1]]){
    const p=(u:number,v:number)=>q(s+sign*u,t+sign*v)
    const part=s< -47?outer:m
    part.quad(p(-1.188,-.096),p(-1.188,.096),p(.539,.096),p(.539,-.096),white)
    part.tri(p(.539,-.306),p(.539,.306),p(1.26,0),white)
  }
  const p=(u:number,v:number)=>q(48.027+u,1.634+v)
  m.quad(p(-1.319,-.095),p(-1.319,.095),p(.366,.095),p(.366,-.095),white)
  m.quad(p(.186,-.465),p(.186,-.095),p(.366,-.095),p(.366,-.465),white)
  m.tri(p(-.078,-.465),p(.275,-1.024),p(.652,-.465),white)
  for(const [u,t] of [[27.33,-3.461],[51.328,3.441]]){
    const g=(a:number,d:number)=>at(u+a,t+d,.004)
    m.quad(g(-.219,-.122),g(-.219,.122),g(.219,.122),g(.219,-.122),0x4c5253)
    for(let j=-4;j<=4;j++)m.beam(g(j*.047,-.122),g(j*.047,.122),.023,.012,0xa5a398)
  }
}

export function build(s:SurfaceData,lot:(pivot:P,label:string)=>Lot|undefined,place?:Place,ink?:Letter){
  const raw=northApproach(s,onRoad(s,'871201136.0').at),side=onRoad(s,'871350035.0').at
  const street:At=(u,t,h=0)=>{
    const q=raw(u,t,h)
    if(u>=-65)q[1]=(roadLevel(q[0],q[2])??gateY(u))+h
    return q
  }
  const ramp:At=(u,t,h=0)=>{
    const p=side(u,t,h)
    if(u<28)p[1]=(roadLevel(p[0],p[2],2.5)??p[1]-h)+h
    return p
  }
  const east=corner(s,street,ramp),f:Faces={deck:[],wall:[]}
  const west=lot([-1221,2,-591],'华山路西侧红砖花栏')
  if(west)west.finishKind=105
  footway(west,f,street,72.5,true)
  brickFence(west,f,street,ink)
  planterRow(west,f,junctionBoxes,ink)
  // The junctions of the white shafts and curled arms are independently
  // visible in the outbound and return views. Retain the pavement sockets.
  // At station 64 the foot is on the coping (f0074, f0076 and f0078).
  // Leave the 94 mm collar completely behind the 3.60 m kerb face.
  for(const [u,t,head] of [[-10.89,3.626,7.842],[13.025,4.304,8.031],[39.486,4.402,7.987],[64.088,3.714,8.045],
    [-10.20,-7.232,7.671],[13.189,-4.274,7.924],[40.047,-4.056,7.887]])lamp(west,f,street,u,t,head,u===39.486?ink:undefined)
  const booth=lot([-1223,2,-607],'华山路西门岗亭')
  if(booth){
    booth.finishKind=105
    slopeHouse(booth)
    eastLoops(booth)
  }
  checkpoint(booth,f,street,ink)
  service(booth,f,street,ink)
  const bank=lot([-1205,2,-610],'科技园石墙与紫薇西路弯角')
  if(bank)bank.finishKind=105
  footway(bank,f,east,83.5)
  stoneFace(bank,f,east,s)
  const lab=lot([-1187,7,-588],'兽医科技楼西侧遮阳板')
  if(lab){
    lab.finishKind=105
    frontage(lab)
  }
  const boxes=lot([-1140,2,-502],'华山路人行花箱')
  if(boxes)boxes.finishKind=105
  planterRow(boxes,f,streetBoxes)
  // Append the outside span on its own quantisation origin so the
  // existing campus-side contact pages and planting keep their indices.
  const outer=lot([-1250,0,-655],'华山西门外接人行道与门卫')
  if(outer)outer.finishKind=105
  footway(outer,f,street,-47,true,-70.5)
  footway(outer,f,street,-60,false,-70.5)
  outerGate(outer,f,street)
  gateWalk(outer,f,street)
  if(west&&outer)markings(west,street,outer)
  if(place){
    seatTrees(s.trees,f.deck,[4402,11977,11974,328,8450,8451,8452,11975])
    place('hs2-checkpoint-deck',f.deck,true)
    place('hs2-checkpoint-wall',f.wall)
  }
}
