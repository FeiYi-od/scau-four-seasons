// SPDX-License-Identifier: MIT
// f0540–0580. The local street passes the activity centre and joins
// Huanghe West on a skew. Keep the registered axes and both road widths.
import type {SurfaceData} from './surface'
import type {Place} from './huashanGate'
import {onRoad} from './huashanAvenue'
import type {Point as P} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'
import type {Group,Mesh} from 'three'

const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const sat=(v:number)=>Math.min(1,Math.max(0,v))
const lift=([x,y,z]:P,h:number):P=>[x,y+h,z]
const c=39.62/Math.hypot(39.62,8.84),s=c*8.84/39.62
const pitch=1.95/68.97
export const activityAxis=(z:number)=>-910.54+(z+218.25)*(z< -218.25?2.32/41.51:pitch)
const cornerZ=(r:number,d:number)=>-149.28+(-2.59*c+(11.56+r)*s-d)/(c-pitch*s)
const roadX=(u:number,d:number)=>-920.15-c*u+s*d
const roadZ=(u:number,d:number)=>-151.87-s*u-c*d

// Survey IDs are preserved. At the mouth, the first white trunk in
// f0553–0555 stands back from the crossing, ahead of the next row.
// A wider planting bed here lets the walk continue behind both trees.
const station=(z:number)=>z===-160.3?-164.35:z
const flare=(z:number)=>1.32*sat((-158-z)/4.74)*sat((z+175.4)/9.8)
const rows=[
  [-916.48,-203.21,6.57,12.68,1],[-916.3,-177.3,6.06,11.31,0],
  [-903.4,-212.5,5.28,10.79,0],[-903.2,-203.8,4.35,9.45,0],
  [-903,-195.1,5.97,13.04,0],[-919.1,-246.7,4.89,10.55,0],
  [-916.6,-186,3.17,8.11,0],[-916.1,-168.7,5.23,11.44,0],
  [-902.7,-186.4,4.43,10.5,0],[-917.3,-212.1,5.15,13.17,0],
  [-916.8,-194.7,3.86,8.78,0],[-919.6,-255.4,6.34,12.22,1],
  [-902.5,-177.7,4.31,10.77,0],[-902.2,-169,5.06,11.4,1],
  [-902,-160.3,6.17,13.12,0],[-904.3,-230.1,6.15,12.18,0]
]
export function activityTree(x:number,z:number):[number,number,number,number,number,number]|undefined{
  if(x< -920||x> -901||z< -256||z> -143)return
  if(Math.hypot(x+914,z+143.4)<.04)return [roadX(-7.85,-4.73),roadZ(-7.85,-4.73),5.27,12.5,0,-.026]
  for(const [a,b,r,h,k] of rows)if(Math.hypot(x-a,z-b)<.035){
    const t=station(b),side=Math.sign(a-activityAxis(t))
    return [activityAxis(t)+side*4.637+(side>0?flare(t):0),t,r,h,k,-.028]
  }
}

export function paintActivityTrees(s:SurfaceData,heights:Map<number,number>){
  for(const [x,z] of rows){
    const [u,v]=activityTree(x,z)!
    for(const i of s.forest.get(s.cell(u,v))??[]){
      if(Math.hypot(s.trees[i]-u,s.trees[i+2]-v)<.002)heights.set(i/6,1.17)
    }
  }
}

type Maker=(pivot:P,label:string)=>Lot|undefined
function slabs(surf:SurfaceData,m:Lot|undefined,place:Place|undefined,id:string){
  const deck:number[]=[]
  const top=(a:P,b:P,c:P,d:P,color:number,style=88)=>{
    if((b[2]-a[2])*(c[0]-a[0])<(b[0]-a[0])*(c[2]-a[2]))[b,d]=[d,b]
    if(m)m.quad(a,b,c,d,color,style)
    else deck.push(...a,...b,...c,...a,...c,...d)
  }
  const face=(a:P,b:P)=>{
    const toe=(p:P):P=>[p[0],surf.height(p[0],p[2])-.053,p[2]]
    m?.quad(a,b,toe(b),toe(a),0x98978e,84)
  }
  const finish=()=>{if(deck.length)place?.('hs2-boulevard-'+id+'-deck',deck,true)}
  return {top,face,finish}
}

function cuts(keys:number[],length=.86){
  const list=[...new Set(keys)].sort((a,b)=>a-b),out=[list[0]]
  for(let i=1;i<list.length;i++){
    const a=list[i-1],b=list[i],n=Math.ceil((b-a)/length)
    for(let j=1;j<n;j++)out.push(mix(a,b,j/n))
    out.push(b)
  }
  return out
}

// A continuous two-metre clear strip behind the pits. At the hall
// and the laboratory cross street the existing return owns its paving.
export function activityWalk(surf:SurfaceData,lot:Maker,place?:Place){
  const at=(x:number,z:number,h:number):P=>[x,surf.height(x,z)+h,z]
  // The east back edge meets the adjoining walk at x=-902. Both
  // pieces share this section, including its lower, dropped outer lip.
  const head=8.377
  const eastEnd=-151.87+(18.15*s-head)/c
  const pinch=7.546+activityAxis(eastEnd)+902
  for(const side of [-1,1]){
    const pits=rows.filter(([x,z])=>side*(x-activityAxis(z))>0).map(([,z])=>station(z))
    if(side<0)pits.push(-234.423,-239.851)
    for(const [index,[start,end]] of (side<0?[[-158,-234.34],[-239,-257.42]]:[[-158,-231.347],[-252.094,-259.03]]).entries()){
      const mid=(start+end)/2
      const m=lot([activityAxis(mid)+side*5,1,mid],'活动中心支路 · '+(side<0?'西':'东')+'侧树池与步道')
      const {top,face,finish}=slabs(surf,m,place,'side'+(side<0?'W':'E')+index)
      const pts=[start,end,-162.74,-165.6,-175.4,-218.25,-216.92,-219.42,-215.67,-220.74,...pits.flatMap(t=>[t-1.02,t+1.02])]
      const marks=cuts(pts.filter(t=>t>=end&&t<=start))
      // The return to the crossing follows the same skew as the main
      // road. The two rear junctions terminate at their actual edge lines.
      const point=(v:number,d:number):P=>{
        // The hall path narrows to 967 mm at the tie. Ease into it
        // behind the last tree rather than cutting across the pit.
        const bell=side>0&&index===0?sat((-228.87-v)/2.477)**2:0
        let r=mix(d,3.74+(d-3.61)*.246,bell)
        const tip=sat((v+162)/4)
        if(side>0&&!index){
          r-=pinch*tip*sat((d-5.516)/2.03)
          r+=flare(v)*sat((d-3.776)/1.74)
        }
        const nose=cornerZ(side*r,head)
        let z=v
        if(!index)z+=tip*(nose-start)
        if(side>0&&index===1)z+=sat((v+255.1)/3.006)*(r-4.026)*.578
        if(side<0){
          const skew=(d-3.91)*.1233
          const edge=index?start:end
          z+=sat(1-Math.abs(v-edge)/2.8)*skew
          if(index){
            // The laboratory apron ends on an oblique line, 1.52 m
            // from its archived asphalt edge (hs2Lab.activityJoint).
            const taper=sat((-v-255.78)/1.64),rise=1.195/5.775
            r-=1.233*taper*sat((r-5.516)/2.03)
            const tie=-259.76+(2.332+rise*(6.191-r))/(1-rise*2.32/41.51)
            z+=(tie-end)*taper
          }
        }
        const opening=side>0?sat((Math.abs(z+218.25)-1.11)/1.39):1
        // Bring the paving down before the far side of the last pit.
        // The hall's walking line cuts that corner on the diagonal.
        const run=sat(Math.min((v-end-(side>0&&!index?.46:0))/1.9,index?(start-v)/1.9:1))
        const x=activityAxis(z)+r*side
        let lip=mix(.008,.139,Math.min(opening,run))
        if(!index&&side>0&&tip>0){
          const edge=activityAxis(cornerZ(3.61,head))+3.61
          const t=(x-edge)/(-902-edge)
          lip=mix(lip,.046,tip*sat((t-.61)/.39))
        }
        return at(x,z,lip)
      }
      for(let i=1;i<marks.length;i++){
        const l=marks[i-1],r=marks[i],mid=(l+r)/2
        const soil=pits.some(v=>Math.abs(mid-v)<1.02)
        const edge=[3.61,3.776,5.516,5.658,6.537,7.546]
        for(let k=1;k<edge.length;k++){
          const lo=edge[k-1],hi=edge[k]
          const a=point(l,lo),b=point(r,lo),c=point(r,hi),d=point(l,hi)
          if(k===2&&soil){
            face(b,c);face(d,a)
            if(m){
              for(const t of [l,r])if(pits.some(q=>Math.abs(Math.abs(t-q)-1.02)<.001))
                m.beam(point(t,lo),point(t,hi),.091,.056,0xc5c6bf)
              for(let j=0;j<10;j++){
                const [x,,z]=point(mix(l,r,m.rand()),mix(lo+.12,hi-.12,m.rand()))
                m.plant(at(x,z,.009),.194+.161*m.rand(),j%3?0:2)
              }
            }
          }else top(a,b,c,d,k===1?0xc9c9c0:k===3?0xb2b4a9:0xc2c0b6,k===1?84:88)
          if(k===1||k===3&&soil)face(a,b)
          if(k===5)face(c,d)
          if(m&&k===4&&Math.abs(mid+218.25)>1.2)
            for(const d of [5.893,5.953,6.013])m.beam(lift(point(l,d),.006),lift(point(r,d),.006),.021,.012,0xa4a393)
        }
      }
      finish()
    }
  }
  const m=lot([-911,0,-151],'黄河西路与扬子江路 · 丁字口双侧铺装')
  const {top,face,finish}=slabs(surf,m,place,'junction')
  // The eastern slab is on a world-X cut, the opposite edge is on
  // the stair wall of Teaching 7. Carry both end profiles across.
  // The cycle shoulders taper out in the open mouth before the
  // eastern kerbs begin. Carry both lips down to that shoulder and
  // regain the footway height on the rear slabs, clear of the pits.
  const shoulder=(x:number,depth:number,lip:number)=>{
    const crossing=sat((x+906.4)/2)*sat((-902-x)/.95)
    return mix(lip,.003,crossing*sat((1.72-depth)/1.52))
  }
  const northern=(x:number,d:number):P=>{
    const t=sat((x+905)/3),u=sat((-919.7-x)/2.84)
    const side=mix(mix(3.766,3.965,t),3.767,u)
    const outer=mix(mix(8.294,8.542,t),6.288,u)
    const depth=mix(side,outer,d)
    const z=-151.87+((x+920.15)*s+depth)/c
    const station=-(x+920.15)*c-(z+151.87)*s
    const rise=sat((Math.abs(station+1.82)-1.26)/1.49)
    const lip=mix(mix(.026+.118*rise,d<.05?.028:d<.56?.035:.046,t),.144,u)
    return at(x,z,shoulder(x,depth-side,lip))
  }
  const trunks=[-906.3,roadX(-7.85,-4.73)]
  const stations=cuts([-922.54,-919.7,-905,-902,...trunks.flatMap(x=>[x-.99,x+.99])])
  for(let i=1;i<stations.length;i++){
    const x=stations[i-1],y=stations[i]
    const open=trunks.some(t=>Math.abs((x+y)*.5-t)<.99)
    const widths=[0,.039,.418,.453,.69,1]
    for(let j=1;j<widths.length;j++){
      const d=widths[j-1],e=widths[j]
      const a=northern(x,d),b=northern(y,d),p=northern(y,e),q=northern(x,e)
      if(open&&j===2){
        face(b,p);face(q,a)
        if(m)for(let n=0;n<8;n++){
          const [u,,z]=northern(mix(x,y,m.rand()),mix(d+.025,e-.025,m.rand()))
          m.plant(at(u,z,.01),.213+.16*m.rand(),n%2?0:2)
        }
      }else top(a,b,p,q,j===1?0xcac9c1:j===3?0xb7b5ab:0xc6c4ba,j===1?84:88)
      if(j===1||open&&j===3)face(a,b)
      if(j===5)face(p,q)
    }
  }
  // Round both returns into the side street. The low ends line up
  // with the zebra bars. The outer edge meets the previous parking apron.
  for(const side of [-1,1]){
    const joint=(t:number,w:number):P=>{
      const d=3.763+(head-3.763)*w
      const arc=1.46-Math.sqrt(1.46**2-Math.max(0,1.46-(d-3.763))**2)
      const r=side*(3.61+arc)
      const z0=cornerZ(r,d),x0=activityAxis(z0)+r
      const x1=side>0?-902:roadX(1.02,d)
      const z1=side>0?-151.87+((x1+920.15)*s-mix(3.8,head,w))/c:roadZ(1.02,d)
      const x=mix(x0,x1,t),z=mix(z0,z1,t)
      const returnRise=sat((Math.abs(d-6.42)-1.17)/.796)
      const crossing=sat((Math.abs(-(x+920.15)*c-(z+151.87)*s+1.82)-1.26)/1.49)
      const lip=.026+.113*Math.min(returnRise+(t*2.4),crossing+w*2,1)
      const end=side>0?w<.05?.028:w<.55?.035:.046:.119
      const height=mix(lip,end,sat((t-.61)/.39))
      return at(x,z,side>0?shoulder(x,d-3.763,height):height)
    }
    const ws=[0,.038,.08,.143,.224,.317,.448,.585,.716,.869,1]
    const divisions=side>0?7:14
    for(let i=0;i<divisions;i++)for(let j=1;j<ws.length;j++){
      const t=i/divisions,k=(i+1)/divisions
      const a=joint(t,ws[j-1]),b=joint(k,ws[j-1]),p=joint(k,ws[j]),q=joint(t,ws[j])
      top(a,b,p,q,j===1?0xc7c7bc:0xc1c0b7,j===1?84:88)
      if(!i)face(a,q)
      if(j===1)face(a,b)
      if(j===ws.length-1)face(q,p)
    }
  }
  finish()
}

// Both crossings belong to the same stamped road mesh. Refit their
// original vertices to the drop kerbs, clearing the arrow at u=7.22.
const fitted=new WeakSet<Mesh['geometry']>()
export function activityCrossings(root:Group,grade:{surface:SurfaceData}){
  root.traverse(o=>{
    if(o.name!=='hsactivity-road_mesh-0'||!(o as Mesh).isMesh)return
    const g=(o as Mesh).geometry,p=g.getAttribute('position'),ink=g.getAttribute('color')
    if(!ink||!p||fitted.has(g))return
    let changed=false
    const approach=onRoad(grade.surface,'1062376768.0'),outbound=onRoad(grade.surface,'613986269.0')
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i)
      if(x> -926&&x< -910&&z> -269&&z< -257){
        const r=Math.round(ink.getX(i)*255),y=p.getY(i)
        // The two asphalt ends share a skew contact. Only the last
        // courses of old blacktop overlap the new joint's runout.
        if(r===32&&x> -915&&z> -262){
          const surface=grade.surface,{s:u,t:v}=outbound.project(x,z)
          let h=surface.roadHeight(x,z)
          // The final vertex is just outside the running slab. Carry
          // the crossfall from the adjacent asphalt, not the soil.
          if(v>1.96&&u>0){
            const [a,b,c]=outbound.at(u,1.84)
            h=surface.height(x,z)+surface.roadHeight(a,c)-b
          }
          if(y>h+.003&&y<h+.1){p.setY(i,h+.003);changed=true}
        }
        // Two old paving bands cross the return lane. Keep their
        // relative relief and blend out before the raised side kerbs.
        if(r===106||r===123||r===114||r===72){
          const {s:u,t:v}=approach.project(x,z)
          if(u>253&&u<260.7&&Math.abs(v)<2.01){
            p.setY(i,y-.025*sat((2.01-Math.abs(v))/.55))
            changed=true
          }
        }
        continue
      }
      if(x< -929||x> -904||z< -157||z> -149||Math.round(ink.getX(i)*255)!==177)continue
      const u=-(x+920.15)*c-(z+151.87)*s,d=(x+920.15)*s-(z+151.87)*c
      let a:number,b:number
      const through=u>4.39&&u<6.71&&Math.abs(d)<2.96
      if(through){
        a=roadX(u-7.37,d*1.175)
        b=roadZ(u-7.37,d*1.175)
      }else{
        const r=x-activityAxis(z)
        if(Math.abs(r)>2.96||z+pitch*r< -156||z+pitch*r> -153.64)continue
        b=cornerZ(r*1.175,6.42-(z+pitch*r+154.828)*.957)
        a=activityAxis(b)+r*1.175
      }
      // The through crossing was 25 mm clear of the road bed. Match
      // the nearby white bars and retain the side-street clearance.
      p.setXYZ(i,a,grade.surface.height(a,b)+(through?.009:.025),b)
      changed=true
    }
    if(changed){
      fitted.add(g)
      p.needsUpdate=true
      g.computeBoundingBox()
      g.computeBoundingSphere()
    }
  })
}
