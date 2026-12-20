// SPDX-License-Identifier: MIT
import {BufferGeometry,Float32BufferAttribute} from 'three'
import type {Portrait} from '../../content/portrait'
import {mantle,parting,metric} from './combs'
import {groomPath} from './tress'
import type {Cage} from './cage'
import {scalp} from './scalp'
import {gathered,looseStyle} from './silhouettes'
import {tiedHair} from './cuts'
import {ramp} from './surface'
import {vector,type XYZ} from './locks'
import {layers,type Layer,addLayer,cascade,fasten,details} from './layers'
import {drawCut,seatCap,taperHair} from './guides'

// Crown guides, measured in millimetres over the anterior, temporal,
// mastoid and occipital regions. Every lock starts inside the cranium.
type Guide=[XYZ,XYZ,XYZ,XYZ,XYZ,XYZ]
const roots:Guide[]=[
  [[0,71,5],[0,78,16],[0,89,19],[0,106,4],[0,121,-17],[0,129,-39]],
  [[19,65,4],[20,73,18],[22,85,21],[20,103,7],[16,121,-17],[9,128,-37]],
  [[37,52,0],[39,60,15],[43,74,20],[43,94,5],[34,114,-13],[20,126,-33]],
  [[49,33,-6],[52,44,7],[60,61,13],[65,81,-2],[52,105,-11],[31,123,-34]],
  [[56,13,-18],[62,22,-8],[73,42,2],[78,68,-3],[66,97,-17],[41,118,-34]],
  [[62,-3,-31],[69,4,-21],[83,24,-12],[88,53,-15],[76,90,-26],[45,116,-44]],
  [[63,-19,-49],[70,-9,-40],[83,11,-30],[92,44,-34],[81,83,-40],[47,115,-51]],
  [[65,-8,-63],[72,1,-58],[82,10,-55],[92,40,-52],[82,80,-55],[50,113,-59]],
  [[67,-1,-78],[74,8,-77],[82,14,-73],[92,37,-72],[82,76,-74],[50,113,-69]],
  [[65,-7,-96],[73,5,-98],[78,11,-98],[89,34,-95],[80,76,-97],[48,113,-84]],
  [[59,-30,-99],[67,-15,-104],[73,0,-112],[84,30,-118],[75,72,-116],[44,111,-91]],
  [[49,-61,-90],[55,-44,-111],[65,-18,-129],[78,24,-137],[65,70,-134],[38,110,-99]],
  [[29,-81,-92],[42,-68,-112],[51,-35,-143],[61,14,-154],[54,68,-147],[31,108,-108]],
  [[13,-90,-99],[26,-78,-117],[34,-41,-155],[41,13,-166],[37,65,-156],[21,108,-115]],
  [[0,-91,-104],[0,-77,-128],[0,-44,-160],[0,12,-172],[0,65,-162],[0,108,-118]]
]
const tau=Math.PI*2
function capGuide(){
  const K=roots.length-1,rows:XYZ[][]=[]
  for(let i=0;i<2*K;i++){
    const s=i>K?-1:1,j=i>K?2*K-i:i
    const row=roots[j].map(([x,y,z]):XYZ=>[s*x,y,z])
    row.push([0,131,-62])
    rows.push(row)
  }
  return (u:number,t:number):XYZ=>{
    const f=(u+1)*2*K,j=Math.floor(f),b=f-j
    const slice=(x:number)=>rows[(x+2*K)%(2*K)]
    const at=(k:number):XYZ=>{
      const l=Math.max(0,Math.min(6,k))
      return vector(slice(j-1)[l],slice(j)[l],slice(j+1)[l],slice(j+2)[l],b)
    }
    const k=Math.min(5,Math.floor(t))
    const v=vector(at(k-1),at(k),at(k+1),at(k+2),t-k)
    const w=ramp(t,0,2)*ramp(t,6,5)
    const a=u*tau
    const r=w*(Math.sin(13*a+t*1.3)*1.08+.66*Math.sin(8*a-t*1.6)+.45*Math.sin(29*a+t*.9))
    v[0]+=r*Math.sin(a)
    v[1]+=r*.72
    v[2]+=r*Math.cos(a)
    return v
  }
}
export function coiffure(portrait:Portrait,fine:boolean,cage?:Cage){
  const layer=Object.hasOwn(layers,portrait.style)?portrait.style as Layer:null
  const p={...portrait,style:layer?layers[layer]:portrait.style as Exclude<Portrait['style'],Layer>}
  const source={bob:0,long:0,lob:0,silk:0,pixie:0,braid:2,wave:1,fringe:1,sweep:1,tail:2,knot:2,crop:3,part:1,curtain:1,quiff:3,fade:3}[p.style]
  const fit=cage&&scalp(cage,p,source)
  let base=-1
  const points:number[]=[],chart:number[]=[],index:number[]=[]
  const add=(q:XYZ,uv:XYZ=q,tag=3)=>{
    if(tag===3&&(p.style==='crop'||p.style==='wave'||p.style==='part'||
      p.style==='curtain'||p.style==='quiff'||p.style==='fade'))seatCap(p.style,q)
    if(fit)fit(q,base,uv[1])
    const X=Math.abs(q[0]),Q=q[1],Z=q[2]
    const crown=ramp(Q,-26,44)
    const side=ramp(X,23,65)*ramp(Q,105,41)*ramp(Q,-131,-74)
    const front=ramp(Z,-23,16)*ramp(Q,100,42)*ramp(Q,-15,28)
    const growth=tag===3?ramp(base,0,2):tag===6?0:ramp(uv[1],0,.28)
    const swell=(tag===3?Math.max(0,p.volume):p.volume)*growth
    const width=1+p.faceWidth*.074*side+p.ears*.039*side*ramp(Z,-30,-60)+swell*(.026+.044*crown)
    const start=tag===3?1-ramp(base,1,3):1-ramp(uv[1],.14,.64)
    const separation=13.5*p.part*ramp(Q,25,82)*ramp(Z,-114,21)*ramp(X,83,42)
    const tip=p.tips*ramp(Q,8,-71)*growth*ramp(uv[1],.4,1)*(tag!==3?1:0)
    const y=Q+Math.max(0,Q-38)*.102*swell-11.5*front*p.fringe*growth+
      7.96*start*front*p.hairline-tip*(p.style==='long'||p.style==='silk'?42:p.style==='tail'||p.style==='braid'||p.style==='lob'?31:16)
    const z=Z+Math.max(-100,Z+60)*swell*.051*crown+2.15*front*p.fringe*growth+4.1*p.forehead*front
    points.push((q[0]*width+separation+Math.sign(q[0])*3.4*p.temples*side)*p.headSize,y*p.headSize,(z+74)*p.headSize-74)
    chart.push(...uv,tag)
    return points.length/3-1
  }
  const flow:number[]=[],seam:number[][]=[]
  const strip=(a:number[],b:number[])=>{
    if(a[0]===0||a[0]>index[index.length-1])seam.push([a[0],a[a.length-1]])
    seam.push([b[0],b[b.length-1]])
    // Record a continuous tangent from neighbouring cross-sections.
    // Duplicated seam vertices share it. No normal map or extra draw call.
    const live=chart[a[0]*4+3]===4||chart[a[0]*4+3]===5
    for(let j=0;j<a.length;j++){
      const i=a[j]*3,k=b[j]*3
      for(let m=0;m<3;m++){
        const delta=live?points[k+m]-points[i+m]:0
        flow[k+m]=delta
        flow[i+m]=(flow[i+m]??0)+delta
      }
    }
    for(let j=0;j+1<a.length;j++)index.push(a[j],a[j+1],b[j],b[j],a[j+1],b[j+1])
  }
  const bob=p.style==='bob'||p.style==='long'||p.style==='lob'||p.style==='silk'||p.style==='pixie',wave=p.style==='wave'
  const crown=capGuide(),N=fine?64:40,M=fine?16:10
  let prev:number[]=[]
  for(let i=0;i<=M;i++){
    const row:number[]=[],t=i/M*6; base=t
    for(let j=0;j<=N;j++){
      const u=j/N,[x,y,z]=crown(u,t)
      const front=ramp(z,-46,10)*ramp(y,0,41)
      const X=x*(1+.014*ramp(y,21,78))
      const Z=z+front*(wave?9:13)*ramp(t,0,1)-ramp(z,-110,-159)*(wave?4:9)
      const Y=y-(bob?12:4)*ramp(t,3,5)-2*front*ramp(t,0,1)
      row.push(add([X,Y,Z],[X,Y,Z]))
    }
    if(i)strip(prev,row)
    prev=row
  }

  base=-1
  function knot(center:XYZ,size:XYZ,phase:number,tag=3){
    const n=fine?34:18,m=fine?19:10
    let prev:number[]=[]
    for(let i=0;i<=m;i++){
      const row:number[]=[],v=Math.PI*(i/m-.5),k=Math.cos(v)
      for(let j=0;j<=n;j++){
        const u=tau*j/n,s=1+.055*Math.sin(6*u+v*3+phase)
        const x=center[0]+size[0]*Math.sin(u)*k*s,y=center[1]+size[1]*Math.sin(v)
        const z=center[2]+size[2]*Math.cos(u)*k*s
        row.push(add([x,y,z],[x,y,z],tag))
      }
      if(i)strip(prev,row)
      prev=row
    }
  }
  const path=groomPath(source,fine,add,strip,p.hairWave,p.flyaway)
  const trace=fine&&portrait.style!=='fade'?details(path,source,p.flyaway):path
  if(p.style==='bob'||p.style==='long'){
    const mm=metric(trace,source)
    mantle(mm,p.style==='long')
    if(layer!=='hime'&&layer!=='page')parting(mm,p.style==='long')
  }
  else if(p.style==='lob'||p.style==='silk'||p.style==='pixie'){
    const paths=metric(trace,source)
    looseStyle(layer==='cascade'?cascade(paths):paths,p.style)
  }
  else if(p.style==='tail'||p.style==='knot'||p.style==='braid'){
    const bun=p.style==='knot'
    if(!layer)knot([0,110,-119],bun?[39,29,30]:[24,16,22],.21,bun?3:6)
    if(layer==='chignon'||layer==='ribbon'||layer==='twintail')fasten(metric(trace,source),layer)
    else tiedHair(trace,bun&&!layer)
    if(!bun)gathered(metric(trace,source),p.style==='braid')
    if(p.style==='braid')knot([-8,-137,-190],[12,6,11],.8,6)
  }else drawCut(p.style,metric(trace,source))
  if(layer)addLayer(layer,metric(trace,source),knot)
  const g=new BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('chart',new Float32BufferAttribute(chart,4))
  const vector=new Float32BufferAttribute(flow,3)
  for(let i=0;i<flow.length;i+=3){
    const k=1/(Math.hypot(flow[i],flow[i+1],flow[i+2])||1)
    vector.setXYZ(i/3,flow[i]*k,flow[i+1]*k,flow[i+2]*k)
  }
  g.setAttribute('wsFlow',vector)
  const uv=new Float32Array(points.length/3*2)
  for(let i=0;i<points.length/3;i++){
    uv[2*i]=points[i*3+1]*.006
    uv[2*i+1]=Math.hypot(points[i*3],points[i*3+2]+62)*.01
  }
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  const N0=g.getAttribute('normal')
  for(const [a,b]of seam){
    const x=N0.getX(a)+N0.getX(b),y=N0.getY(a)+N0.getY(b),z=N0.getZ(a)+N0.getZ(b)
    const s=1/(Math.hypot(x,y,z)||1)
    N0.setXYZ(a,x*s,y*s,z*s);N0.setXYZ(b,x*s,y*s,z*s)
  }
  const cavity=new Float32Array(points.length/3)
  if(p.style==='fade'){
    taperHair(cavity,points,chart,p.headSize,N0.array)
    if(layer)for(let i=0;i<cavity.length;i++)cavity[i]=Math.max(0,(cavity[i]-.06)*.69)
  }
  g.setAttribute('cavity',new Float32BufferAttribute(cavity,1))
  return g
}
