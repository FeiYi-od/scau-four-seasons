// SPDX-License-Identifier: MIT
import {stoneToe} from '../content/huashanToe'
import {courtMouth} from './huashanCourtMouth'
import {apex,fall,inner,outer,north,garden,gardenY,islandY,limit,paved,soilEdge,soilStart,streetY,treeBed,type Section} from '../content/huashanFork'
import {approachGrade,forecourtLevel,forecourtStep,lakeLip,lip,shoreSection} from '../content/huashanLake'
import type {Point as P,WestGrade} from '../content/xiyuanWest'
import type {Lot} from './xiyuanWest'
import {entry,entrySlab,entryY,forecourtStrip,waterside,drainDistance,forkDrain,forkWalk} from '../content/huashanFork'

// Let the streamed road continue underneath the apron, including the
// shallow kerb of the earlier turn. Lower only vertices inside its limits.
export function subgrade(grade:WestGrade,x:number,z:number,y:number){
  if(!paved(x,z))return y
  const end=z< -402? -1104:-1107.49
  const w=fall((x+1169)/1.54)*fall((end+.98-x)/1.28)
  return y+w*(Math.min(y,streetY(grade.surface,x,z)-.212)-y)
}
const lift=(a:P,h:number):P=>[a[0],a[1]+h,a[2]]
export function forkApron(m:Lot){
  const s=m.grade.surface,court=courtMouth(m.grade)
  const road=(x:number,z:number,h=0):P=>[x,streetY(s,x,z)+h,z]
  entrySlab(s,(a,b,c,d)=>m.quad(a as P,b as P,c as P,d as P,0xbcbab6,107))
  forecourtStrip((a,b,c,d)=>m.quad(a as P,b as P,c as P,d as P,0xd2ccbc,80))
  // The short steps down to the verge use the same dry edge as the
  // driving surface. Start the soil and stone at the existing shore.
  const keyPoints=[...new Set([...entry,...waterside].map(p=>p[0]).filter(x=>x<=-1146))].sort((a,b)=>a-b)
  const tailRing=(x:number,d=0):P=>{
    const z=limit(waterside,x)
    return [x,entryY(s,x,z)+d,z]
  }
  for(let i=1;i<keyPoints.length;i++){
    const a=keyPoints[i-1],b=keyPoints[i],k=Math.ceil((b-a)/.41)
    for(let j=0;j<k;j++){
      const x=a+(b-a)*j/k,u=a+(b-a)*(j+1)/k
      const q=(x:number,h=0):P=>road(x,limit(entry,x),h)
      m.quad(q(x),q(u),q(u,-.65),q(x,-.65),0x969181,104)
      if(x>=-1166.9){
        const top=(x:number,d=0,h=0):P=>[x,forecourtLevel+h,limit(entry,x)-d]
        m.quad(q(x),q(u),top(u),top(x),0x948d7f,104)
        m.quad(top(x,0,.005),top(u,0,.005),top(u,.12,.005),top(x,.12,.005),0xbbb6a8,104)
      }
      if(u<=-1157.90){
        const c=tailRing(x),d=tailRing(u)
        m.quad(c,tailRing(x,-1.15),tailRing(u,-1.15),d,0x878477,88)
        if(x>=-1183.5)m.beam(tailRing(x,.056),tailRing(u,.056),.171,.121,0xa7a394)
        const bank=(x:number,h:number,v:number):P=>approachBank(s,x,v,h)
        m.quad(bank(x,.06,.026),bank(x,-.247,1.72),bank(u,-.247,1.72),bank(u,.06,.026),0x95a268,4)
        m.quad(bank(x,-.247,1.72),bank(x,-.52,2.91),bank(u,-.52,2.91),bank(u,-.247,1.72),0x96a365,4)
        m.quad(bank(x,-.52,2.91),stoneToe(bank(x,-.52,2.91)),stoneToe(bank(u,-.52,2.91)),bank(u,-.52,2.91),0x77796f,88)
        m.beam(bank(x,-.5,2.91),bank(u,-.5,2.91),.186,.118,0x9a998a)
      }
    }
  }
  for(const x of [-1180.86,-1176.12,-1171.63,-1166.43,-1161.59,-1156.44,-1152.21,-1147.19]){
    const a=limit(entry,x)+.06,b=limit(waterside,x)-.17
    for(let i=0;i<25;i++){
      const z=a+(b-a)*i/25,v=a+(b-a)*(i+1)/25
      m.quad(road(x,z,.007),road(x,v,.007),road(x+.017,v,.007),road(x+.017,z,.007),0x807e77,92)
    }
  }
  // Use identical subdivisions on either side of each shared edge.
  const keys=[...new Set([...north,...inner,...outer,...lakeLip,...garden].map(a=>a[0]).concat([-1142.63,-1137.59,-1132.54,-1127.56,-1122.54,-1117.53,-1112.55]))].sort((a,b)=>a-b)
  const begin=keys.indexOf(-1146),end=keys.indexOf(-1104)
  const line=(left:Section,right:Section,a:number,b:number,n:number,soil=false)=>{
    const at=(x:number,j:number):P=>{
      const l=limit(left,x),r=limit(right,x),z=l+(r-l)*j/n
      return soil?court.lift(x,z,islandY(s,x,z)+.007,'turf'):court.lift(x,z,streetY(s,x,z),'road')
    }
    let c=at(a,0),d=at(b,0)
    for(let j=1;j<=n;j++){
      const e=at(a,j),f=at(b,j)
      const cast=b< -1127.56?0xbcbab6:b< -1117.53?0xbebcb8:0xbdbbb7
      const x=(a+b)*.5,z=(c[2]+e[2]+f[2]+d[2])*.25
      if(soil){
        const walk=forkWalk(x,z)>.42
        m.quad(c,e,f,d,walk?0xb6afa1:0x8ca25a,walk?80:4)
      }else if(x> -1124&&x< -1110&&z< -399.45&&left===north){
        // The change of finish runs exactly under the iron channel.
        const dark=x< -1115?0x96948e:x< -1113?0xa4a29a:0xb0aea8
        const poly=[c,e,f,d],sd=poly.map(p=>drainDistance(p[0],p[2])-.14)
        if(Math.min(...sd)>=0)m.quad(c,e,f,d,dark,107)
        else if(Math.max(...sd)<=0)m.quad(c,e,f,d,0xc5c1b8,107)
        else for(const sign of [-1,1]){
          const cut:P[]=[]
          for(let h=0;h<4;h++){
            const i=(h+1)%4,p=poly[h],q=poly[i]
            if(sign*sd[h]>=0)cut.push(p)
            if(sd[h]*sd[i]<0){
              const k=sd[h]/(sd[h]-sd[i])
              cut.push([p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k,p[2]+(q[2]-p[2])*k])
            }
          }
          for(let h=2;h<cut.length;h++)m.tri(cut[0],cut[h-1],cut[h],sign>0?dark:0xc5c1b8,107)
        }
      }else m.quad(c,e,f,d,cast,107)
      c=e;d=f
    }
  }
  const rim=(edge:Section,a:number,b:number,sign:number)=>{
    const p=(x:number,f=0,h=0)=>{
      const z=limit(edge,x)
      const y=streetY(s,x,z)
      return [x,(edge===outer?court.lift(x,z,y,'curb')[1]:y)+h,z+f*sign] as P
    }
    const r=edge===north?forecourtStep-.028*fall(((a+b)*.5-soilStart)/1.82):sign<0?.122:.123
    m.quad(p(a,.005,-.22),p(b,.005,-.22),p(b,.005,r),p(a,.005,r),0x898578,104)
    m.quad(p(a,.005,r),p(b,.005,r),p(b,.18,r+.01),p(a,.18,r+.01),m.rand()<.35?0xbab7ac:0xafaca1,104)
    const foot=(x:number):P=>{
      const next=p(x,-.092)
      return [next[0],streetY(s,next[0],next[2])+.008,next[2]]
    }
    if(edge===inner||edge===outer&&b<=-1114.5)
      m.quad(foot(a),foot(b),p(b,.005,.008),p(a,.005,.008),0x827f74,92)
    else m.quad(p(a,-.075,.006),p(b,-.075,.006),p(b,.005,.006),p(a,.005,.006),0x938e81,92)
  }
  for(let k=begin;k<end;k++){
    const u=keys[k],v=keys[k+1],n=Math.ceil((v-u)/.335)
    for(let j=0;j<n;j++){
      const a=u+(v-u)*j/n,b=u+(v-u)*(j+1)/n
      if(b<=apex){
        line(north,lakeLip,a,b,42)
      }else{
        line(north,inner,a,b,19)
        if(b<=-1107.49)line(outer,lakeLip,a,b,29)
        if(b<=-1106.15)line(inner,outer,a,b,36,true)
        if(b<=-1106.15)rim(inner,a,b,1)
        if(b<=-1107.49)rim(outer,a,b,-1)
      }
      if(a>=-1146&&b<=-1104)rim(north,a,b,-1)
    }
  }
  // The rear of the planted strip meets the low retaining plinth.
  for(let j=0;j<396;j++){
    const x=apex+.035+13.28*m.rand(),a=limit(inner,x),b=limit(outer,x)
    if(b-a<.42)continue
    const z=a+.24+(b-a-.48)*m.rand()
    if(forkWalk(x,z)>.05){
      // Consume the same seed sequence for the other beds.
      for(let r=0;r<4;r++)m.rand()
      continue
    }
    const p:P=[x,islandY(s,x,z)-.028-.66*court.weight(x,z),z]
    if(z>-392.56&&x> -1107.31)continue
    m.plant(p,.135+.22*m.rand(),j%6===2?2:j%4===1?5:3)
  }
  treeBed(s,(a,b,c,d,soil)=>m.quad(a as P,b as P,c as P,d as P,soil?0x849956:0xd1cbbd,soil?4:80))
  for(let j=0;j<596;j++){
    const x=soilStart+21.58*m.rand(),a=limit(north,x),b=limit(soilEdge,x)
    if(a-b<.45)continue
    const z=a-.16-(a-b-.34)*m.rand()
    // At the toe the drawn triangles cut across the analytic crest.
    // Anchor each clump to its actual face, clear of the tiled underlay.
    const ground=s.levels(x,z).find(p=>p.id.startsWith('surface.xiyuan-grove.'))
    m.plant([x,(ground?.y??gardenY(s,x,z))-.038,z],.115+.149*m.rand(),j%4===1?2:j%3?3:5)
  }
  const curbPoint=(x:number,h:number):P=>{
    const z=limit(soilEdge,x)
    return [x,gardenY(s,x,z)+h,z]
  }
  for(let i=1;i<soilEdge.length;i++){
    const [x,z]=soilEdge[i-1],[u,v]=soilEdge[i]
    if(x>=-1117.41)break
    const n=Math.ceil(Math.hypot(u-x,v-z)/.36)
    for(let k=0;k<n;k++){
      const a=x+(u-x)*k/n,b=x+(u-x)*(k+1)/n
      m.beam(curbPoint(a,.048),curbPoint(b,.048),.135,.111,0xb4b0a3)
    }
  }
  // Three expansion joints, a full-width slot drain and cast iron covers.
  for(const x of [-1142.63,-1137.59,-1132.54,-1127.56]){
    const a=limit(north,x)+.1,b=limit(lakeLip,x)-.18
    for(let j=0;j<31;j++){
      const u=a+(b-a)*j/31,v=a+(b-a)*(j+1)/31
      m.quad(road(x,u,.008),road(x,v,.008),road(x+.015,v,.008),road(x+.015,u,.008),0x87847d,92)
    }
  }
  const drain=(x:number,z:number,u:number,v:number,w:number,bright=false)=>{
    const d=Math.hypot(u-x,v-z),n=Math.ceil(d/.067)
    const pt=(k:number,q:number,h=.016):P=>road(x+(u-x)*k/n+(v-z)*q/d,z+(v-z)*k/n-(u-x)*q/d,h)
    for(let i=0;i<n;i++){
      m.quad(pt(i,0),pt(i+1,0),pt(i+1,w),pt(i,w),0x282b2b,92)
      m.quad(pt(i,.011,.02),pt(i+.28,.011,.02),pt(i+.28,w-.01,.02),pt(i,w-.01,.02),bright?0xb4b3ad:0x868681,bright?105:92)
      for(const q of [0,w/2,w-.014])m.quad(pt(i,q,.021),pt(i+1,q,.021),pt(i+1,q+.014,.021),pt(i,q+.014,.021),bright?0x989994:0x787772,bright?105:92)
    }
  }
  drain(...forkDrain,.346)
  drain(-1132.68,-400.363,-1131.9,-399.61,.55)
  drain(-1127.81,-396.68,-1127.34,-396.25,.409)
  drain(-1153.52,-403.99,-1153.52,-403.12,.357)
  drain(-1167.54,-402.96,-1167.67,-402.19,.349)
  m.finishKind=105
  for(const [x,z]of [[-1126.79,-401.21],[-1119.24,-402.89],[-1114.42,-383.31],[-1154.91,-405.03],[-1165.87,-403.62]]){
    const lid=(i:number,r:number,h:number)=>road(x+Math.cos(i*Math.PI/16)*r,z+Math.sin(i*Math.PI/16)*r,h)
    for(let j=0;j<32;j++){
      // Both covers in 205–208 have a light cement annulus.
      if(x> -1127&&x< -1119&&z< -401&&z> -403)
        m.quad(lid(j,.468,.012),lid(j+1,.468,.012),lid(j+1,.344,.016),lid(j,.344,.016),0xd2cfc2)
      m.quad(lid(j,.344,.016),lid(j+1,.344,.016),lid(j+1,.298,.018),lid(j,.298,.018),0x757771)
      m.tri(lid(j,.301,.018),lid(j+1,.301,.018),road(x,z,.018),0x383936)
    }
    for(let j=-5;j<=5;j++){
      const a=Math.sqrt(.285**2-(j*.048)**2)
      m.beam(road(x-a,z+j*.048,.023),road(x+a,z+j*.048,.023),.012,.006,0x81817a)
    }
  }
  // In the return view the smaller dark covers resolve into two
  // rectangular inlets on the lake side of the transverse drain.
  for(const [x,z]of [[-1122.37,-402.46],[-1121.94,-403.99]]){
    const p=(u:number,v:number,h=.011)=>road(x+.51*u+.86*v,z+.86*u-.51*v,h)
    m.quad(p(-.261,-.192),p(.261,-.192),p(.261,.192),p(-.261,.192),0xc0bcb4,107)
    const a=p(-.226,-.156),b=p(.226,-.156)
    drain(a[0],a[2],b[0],b[2],.312,true)
  }
  // Stainless mast outside the guardrail, with short horizontal lamp.
  const x=-1127.81,z=limit(lakeLip,x)+.126
  const p:P=[x,approachGrade(x,z,shoreSection(x,z).y+.093)-.063,z]
  m.pipe(lift(p,-.42),lift(p,6.99),.066,0xe5e4df,12,true)
  m.pipe(lift(p,.06),lift(p,.33),.109,0xb3b2ac,10,true)
  m.pipe(lift(p,6.87),[x+.69,p[1]+6.84,z-.84],.037,0xdededa,9)
  m.box([x+.79,p[1]+6.82,z-.91],.35,.094,.21,0xe6e4d9)
  m.box([x-.06,p[1]+3.89,z-.08],.155,.4,.119,0xdfdedb)
  for(const y of [3.61,4.14])m.pipe(lift(p,y),lift(p,y+.04),.075,0x75746b,10)
}

// End the incoming grass, mowing strip and stone face on *exactly*
// the same profile as the outgoing bank, including its changing normal.
export function approachBank(s:WestGrade['surface'],x:number,d:number,h:number):P{
  const z=limit(waterside,x),w=fall((x+1160.53)/2.63)
  const seam=lip(0,0,d,h)
  return [x+(seam[0]-lakeLip[0][0])*w,
    (entryY(s,x,z)-.093+h)*(1-w)+seam[1]*w,
    z+d+(seam[2]-lakeLip[0][1]-d)*w]
}
