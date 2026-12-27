// SPDX-License-Identifier: MIT
// 197–209. Keep the measured lake rail, approach island, iron lids and
// original transverse grate. All new paint follows the finished surface.
import * as T from 'three'
import type {Point as P,WestGrade} from '../content/xiyuanWest'
import type {Lot} from './xiyuanWest'
import {centre,entranceWalk,returnBed,returnCurb,returnRoad,returnSlabs,returnPots} from '../content/huashanReturn'
import {onRoad} from '../content/huashanAvenue'
import {approachGrade,lakeLip,shoreSection} from '../content/huashanLake'
import {limit,streetY} from '../content/huashanFork'

const yellow=0xefd58a,oldYellow=0xe6d39b,white=0xece7da
const lift=(p:P,h:number):P=>[p[0],p[1]+h,p[2]]
type Point=(s:number,t:number,h?:number)=>P
// Reuse the complete first planter from the north court, including
// its original rim, five plant clumps and colors. Never move its source.
function crossingPots(root:T.Group){
  const source=root.getObjectByName('hsnorth-court-scene') as T.Mesh|undefined
  if(!source?.isMesh||root.getObjectByName('hsreturn-planters'))return
  const g=source.geometry,p=g.getAttribute('position'),n=g.getAttribute('normal'),c=g.getAttribute('color')
  if(!p||!c||!n||p.count!==20196||g.index?.count!==30444)return
  const first=7536,length=228
  if(Math.abs(p.getX(first)+1087.368)>.003||Math.abs(p.getZ(first)+446.901)>.003)return
  const local:number[]=[]
  for(let i=0;i<g.index.count;i+=3){
    const row=[g.index.getX(i),g.index.getX(i+1),g.index.getX(i+2)]
    if(row.every(v=>v>=first&&v<first+length))local.push(...row.map(v=>v-first))
  }
  if(local.length!==372)return
  const pos:number[]=[],nor:number[]=[],rgb:number[]=[],faces:number[]=[]
  const cs=.66799,sn=.74417
  for(const at of returnPots){
    const start=pos.length/3
    for(let k=first;k<first+length;k++){
      const x=p.getX(k)+1086.6247,z=p.getZ(k)+446.6438
      pos.push(...at(x*cs-z*sn,x*sn+z*cs,p.getY(k)-2.49753))
      nor.push(cs*n.getX(k)-sn*n.getZ(k),n.getY(k),sn*n.getX(k)+cs*n.getZ(k))
      rgb.push(c.getX(k),c.getY(k),c.getZ(k))
      if(c.itemSize===4)rgb.push(c.getW(k))
    }
    for(const i of local)faces.push(start+i)
  }
  const copy=source.clone(false),geo=copy.geometry=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(nor,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,c.itemSize))
  geo.setIndex(faces)
  geo.computeBoundingBox();geo.computeBoundingSphere()
  copy.name='hsreturn-planters'
  source.parent?.add(copy)
}
const trim=new WeakSet<T.BufferGeometry>()
// The original lower crossing occupied only the old 4.25 m road.
// Bed the old markings beneath the wider road surface, never change a
// dormitory facade, the side stairs, or the source lamp positions.
export function returnMeshes(root:T.Group,grade:WestGrade){
  crossingPots(root)
  const s=grade.surface
  const {down,right,left,at}=returnRoad(s)
  // The original centreline passes roughly two metres inside the new
  // edge at the skew joint. Clip turf to the actual two slab edges here.
  const straightEdge=(side:(u:number)=>number)=>{
    const a=at(28.93,side(28.93)),b=at(48.79,side(48.79))
    return (x:number)=>a[2]+(x-a[0])*(b[2]-a[2])/(b[0]-a[0])
  }
  const low=straightEdge(right),high=straightEdge(left)
  const upper=onRoad(s,'613986269.0')
  root.traverse(obj=>{
    const local=obj.name==='hsyard-lake-mesh',furniture=obj.name==='hsyard-lake-scene'
    const apron=obj.name==='hsapron-streets-10'
    const seam=obj.name==='hsapron-streets-9'
    if(!apron&&!seam&&!local&&!furniture)return
    const g=(obj as T.Mesh).geometry
    if(!g||trim.has(g))return
    trim.add(g)
    const p=g.getAttribute('position'),c=g.getAttribute('color')
    if(!p||!c)return
    let changed=false
    for(let k=0;k<p.count;k++){
      const x=p.getX(k),z=p.getZ(k),ink=Math.round(c.getX(k)*255)
      if(x< -1105||x> -1072||z< -442||z> -404)continue
      const r=down.project(x,z)
      if(apron||seam){
        const q=upper.project(x,z)
        if(q.s>=255.32&&q.s<=263.82&&q.t< -6.765&&q.t> -7.45&&(ink===21||ink===220)){
          p.setY(k,s.height(x,z)+.042);changed=true
          continue
        }
        if(seam)continue
        if(q.s>=256.99&&q.d<7.7&&Math.abs(q.t-centre)<4.22&&[21,190,220].includes(ink)){
          p.setY(k,s.height(x,z)+.046);changed=true
        }else if(r.s>56.8&&r.s<61.2&&r.d<3.57&&(ink===21||ink===220)){
          p.setY(k,Math.min(p.getY(k),s.height(x,z)+.047));changed=true
        }
        continue
      }
      if(local&&x< -1089.60&&z>=low(x)-.12&&z<=high(x)+.08&&
        (ink===24||ink===18||ink===35)){
        p.setY(k,Math.min(p.getY(k),approachGrade(x,z,s.height(x,z)+.102)-.21))
        changed=true
        continue
      }
      if(r.s<28.74||r.s>60.33||r.t<right(r.s)-.08||r.t>left(r.s)+.18)continue
      if(furniture&&![17,22,30,47].includes(ink))continue
      if(local&&![18,24,35,104,106,145,147,187].includes(ink))continue
      p.setY(k,Math.min(p.getY(k),s.height(x,z)+.016))
      changed=true
    }
    if(changed){p.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere()}
  })
}
function bar(m:Lot,p:Point,u:number,v:number,l:number,r:number,color:number,h=.013){
  const n=Math.max(1,Math.ceil((v-u)/.238)),w=Math.max(1,Math.ceil((r-l)/.267))
  for(let i=0;i<n;i++)for(let j=0;j<w;j++){
    const a=u+(v-u)*i/n,b=u+(v-u)*(i+1)/n,c=l+(r-l)*j/w,d=l+(r-l)*(j+1)/w
    m.quad(p(a,c,h),p(a,d,h),p(b,d,h),p(b,c,h),color,105)
  }
}
type Write=(m:Lot,text:string,at:(u:number,v:number)=>P,ink:number)=>void
// Frame 206 resolves the warning above the guardrail, including both
// lines of the legend, wave symbol and black sleeve on the existing pole.
function deepWater(m:Lot,write:Write){
  const x=-1127.81,z=limit(lakeLip,x)+.126
  const y=approachGrade(x,z,shoreSection(x,z).y+.093)+2.149
  const q=(u:number,v:number,d=.096):P=>[x+.572*u+.82*d,y+v,z+.82*u-.572*d]
  m.finishKind=105
  const panel=(w:number,h:number,b:number,d:number,c:number)=>
    m.quad(q(-w,b,d),q(w,b,d),q(w,h,d),q(-w,h,d),c)
  panel(.343,.413,-.419,.086,0x36382f)
  panel(.33,.397,-.406,.099,0xffbb1e)
  panel(.322,-.059,-.401,.104,0x27261f)
  panel(.306,-.075,-.385,.112,0xf7b522)
  panel(.059,.951,.509,.088,0x242526)
  m.tri(q(0,.367,.115),q(-.278,-.018,.115),q(.278,-.018,.115),0x20201b)
  m.tri(q(0,.311,.123),q(-.207,.011,.123),q(.207,.011,.123),0xf8b51a)
  const line=(a:number,b:number,c:number,d:number,w=.011)=>m.pipe(q(a,b,.132),q(c,d,.132),w,0x251f19,6)
  line(-.024,.168,-.024,.176,.018)
  line(-.002,.147,.042,.095,.014)
  line(.045,.1,.085,.117,.009);line(.085,.117,.109,.104,.009)
  line(.002,.151,.045,.215,.009);line(.002,.148,-.063,.092,.01)
  for(let i=0;i<12;i++){
    const wave=(k:number)=>.048+.009*Math.sin(k*Math.PI/2)
    line(-.15+i*.025,wave(i),-.15+(i+1)*.025,wave(i+1),.009)
  }
  write(m,'水深危险',(u,v)=>q(.221-.147*u,-.082-.147*v,.125),0x211a13)
  write(m,'当心落水',(u,v)=>q(.221-.147*u,-.235-.147*v,.125),0x211a13)
}
function edge(m:Lot,p:Point,L:(u:number)=>number,a:number,b:number,side:number){
  const n=Math.ceil((b-a)/.35)
  function section(u:number,h:number,d:number){
    return p(u,L(u)+side*d,h<=0?h:h*returnCurb(u))
  }
  for(let i=0;i<n;i++){
    const u=a+(b-a)*i/n,v=a+(b-a)*(i+1)/n
    const lip=(s:number)=>section(s,.118,.005)
    const shoulder=(s:number)=>section(s,.124,.181)
    m.quad(lip(u),shoulder(u),shoulder(v),lip(v),i%6===0?0x999789:0xb3afa0,92)
    m.quad(lip(u),lip(v),section(v,-.175,.005),section(u,-.175,.005),0x817d70,88)
    m.quad(shoulder(u),section(u,-.208,.181),section(v,-.208,.181),shoulder(v),0x868073,88)
  }
}
export function returnView(m:Lot,write:Write=()=>{}){
  const data=m.grade.surface,{main,at,right,left,strip}=returnRoad(data)
  returnSlabs(data,(a,b,c,d,u,l,avenue)=>{
    const ink=avenue?0xababa5:u>48.18?0x91918d:u>38.1?0xb4b0a6:0xbdbbb7
    // A198–202. Keep the parallel parking strip on the original
    // tyre supports. A narrow concrete joint follows the yellow paint.
    const parked=!avenue&&l<8&&u>=31.13&&u<57.267
    m.quad(a,b,c,d,parked?(u>48.18?0x888986:0xa8a69f):ink,107)
  })
  entranceWalk(data,(a,b,c,d,part)=>{
    if(part===0)return // The existing curb cap is drawn by edge().
    if(a[0]!==b[0]||a[2]!==b[2])m.tri(a,b,c,0xc1bcae,92)
    if(c[0]!==d[0]||c[2]!==d[2])m.tri(a,c,d,0xc1bcae,92)
    const base=(p:P):P=>[p[0],data.height(p[0],p[2])-.04,p[2]]
    m.quad(b,base(b),base(c),c,0x8b8677,88)
  })
  returnBed(data,(a,b,c,d,j)=>{
    if(j<0)m.quad(a,b,c,d,0x8b8677,88)
    else if(!j){
      const base=(p:P):P=>[p[0],p[1]-.34,p[2]]
      m.quad(a,b,c,d,0xb3afa0,92)
      m.quad(a,d,base(d),base(a),0x817d70,88)
    }else if(j>=12)m.quad(a,b,c,d,0xb6afa1,80)
    else m.quad(a,b,c,d,0x858557,4)
  })
  bar(m,strip,48.79,57.15,8/19-.0018,8/19+.0018,0x878579,.008)
  for(const u of [37.43,43.71,50.54]){
    bar(m,strip,u,u+.018,.006,8/19,0x858378,.009)
  }
  // The turn opens in the single yellow centreline. No outer white stripe.
  bar(m,main,257,257.68,-.07,.07,yellow)
  for(const u of [259.16,262.24])bar(m,main,u,u+1.39,-.07,.07,yellow)
  // A196–198. The zebra here spans the lake-bound spur only.
  for(let j=0;j<7;j++){
    const t=-2.57+j*.748
    bar(m,at,57.15,59.89,t,t+.416,white,.017)
  }
  // A yellow corner, two broken sections and two pairs of transverse bars.
  // The traffic paint runs straight across the two intermediate bends in
  // the navigation spline. Sample the underlying apron again after the fit.
  const stripe:Point=(u,t,h=0)=>{
    // One pair of endpoints controls both the yellow dashes and the
    // adjoining saw cut. They run straight through the old spline bend.
    const f=(u-20.17)/28.62,off=t+.117
    const x=-1111.89+24.49*f+.495*off,z=-406.01-13.942*f+.869*off
    return [x,streetY(data,x,z)+h+.009*Math.min(1,Math.max(0,(x+1104)/3)),z]
  }
  for(const [a,b] of [[12.92,14.72],[16.07,18.64],[20.17,32.91],[34.54,35.90],
    [37.42,38.52],[41.05,42.57],[44.1,48.79]]){
    bar(m,stripe,a,b,-.191,-.043,b>30?yellow:oldYellow,b>33?.019:.024)
  }
  // A203–206. The concrete saw cut ends before the drainage grate.
  bar(m,stripe,13.12,19.47,-.376,-.357,0x938f82,.009)
  bar(m,stripe,20.17,36.76,-.376,-.357,0x938f82,.012)
  bar(m,stripe,36.76,48.79,-.376,-.357,0x938f82,.012)
  bar(m,stripe,48.634,48.79,-.043,1.965,yellow,.017)
  for(const u of [14.88,15.73,33.04,34.08]){
    bar(m,stripe,u,u+.134,-1.716,1.965,oldYellow,u<20?.023:.017)
  }
  for(const u of [19.46,24.86,29.38,33.79,38.21,42.92,47.59,52.5]){
    if(u<48.79)bar(m,stripe,u,u+.016,-.042,1.99,0x817f74,.009)
    else bar(m,at,u,u+.016,.064,2.48,0x817f74,.009)
  }
  edge(m,at,left,28.93,58.73,1)
  edge(m,at,right,28.93,56.15,-1)
  deepWater(m,write)
}
// Two distinct whitewashed trunks by the dormitory in 200–201, the
// last one beside the curved nose (202), and the right fork in 199.
export function returnTrees(grade:WestGrade,trees:{p:P;radius:number;h:number;code:number;white:number}[]){
  const data=grade.surface,axis=onRoad(data,'613986273.0')
  for(const [s,t,radius,h,code] of [[22.91,3.43,4.62,12.4,0],[33.4,3.54,5.72,13.7,1],
    [29.43,3.24,5.91,15.3,1],[32.12,-5.49,6.72,14.1,1]]){
    const [x,y,z]=axis.at(s,t)
    if(data.isWet(x,z)||trees.some(q=>Math.hypot(x-q.p[0],z-q.p[2])<3.1))continue
    const level=data.levels(x,z).find(q=>q.id.includes('hsreal-east-steps'))
    trees.push({p:[x,Math.max(y,level?.y??y)-.118,z],radius,h,code,white:1.2})
  }
}
