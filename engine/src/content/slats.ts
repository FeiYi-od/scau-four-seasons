// SPDX-License-Identifier: MIT
// Offline adapter for a slatted bench. Match actual planks, not a location
// or a wood colour alone. The same probes work for full and simplified
// meshes, including benches baked onto sloping ground.
import type {Entity,Vec} from './schema'
import {FixtureError,type FixtureFace} from './fixtures'
import {forward,right,vadd} from '../kernel/math'

type Bench={id:string;name:string;x:number;z:number;yaw:number}
export type Slats={
  width:number;count:number;pitch:number;strip:number;back:number;heels:number
  seats:{id:string;x:number;row:number}[]
}
type Triangle=[Vec,Vec,Vec]
const round=(n:number)=>Math.round(n*10000)/10000
const point=(v:Vec)=>v.map(round) as Vec

// Evaluate the exposed top even if simplification collapsed a box into
// four triangles. Reject a spot with no wood under the contact centre.
function highest(row:Triangle[],x:number,z:number){
  let top=-Infinity
  for(const [[ax,ay,az],[bx,by,bz],[cx,cy,cz]] of row){
    const u=bx-ax,v=bz-az,r=cx-ax,s=cz-az,d=u*s-r*v
    if(Math.abs(d)<1e-9)continue
    const a=((x-ax)*s-(z-az)*r)/d,b=((z-az)*u-(x-ax)*v)/d
    if(a>=-1e-6&&b>=-1e-6&&a+b<=1.000001)top=Math.max(top,ay+(by-ay)*a+(cy-ay)*b)
  }
  return top
}

export function bindSlats(anchor:Bench,pattern:Slats,faces:FixtureFace[],floor:(x:number,z:number,seat:number)=>number){
  const {id,name,x,z,yaw}=anchor,{width,count,pitch,strip,back,seats}=pattern
  const fail=(why:string):never=>{throw new FixtureError(id,why)}
  if(![x,z,yaw,width,count,pitch,strip,back,pattern.heels].every(Number.isFinite)||!Number.isInteger(count)||
    count<3||count>32||strip<=0||strip>=pitch||width<=.4||back<=.05||!seats.length)fail('invalid-pattern')
  if(!faces.length)fail('missing-surface')
  const f=forward(yaw),r=right(yaw),half=width/2
  const rows=Array.from({length:count},(_,i)=>({v:(i-(count-1)/2)*pitch,faces:[] as Triangle[]}))
  const behind:Vec[]=[],keys=new Set<string>()
  const local=([u,h,v]:Vec):Vec=>[(u-x)*r[0]+(v-z)*r[2],h,(u-x)*f[0]+(v-z)*f[2]]
  for(const face of faces){
    const ps=face.points.map(local) as Triangle
    if(!face.source||ps.length!==3||ps.some(p=>!p.every(Number.isFinite)))fail('invalid-face')
    const key=ps.map(p=>p.join(',')).sort().join(';')
    if(keys.has(key))fail('ambiguous-slats')
    keys.add(key)
    const u=ps.map(p=>p[0]),v=ps.map(p=>p[2])
    if(Math.abs(Math.max(...u)-half)>.009||Math.abs(Math.min(...u)+half)>.009)fail('geometry-drift')
    const plank=rows.find(a=>v.every(b=>Math.abs(a.v-b)<=strip/2+.003))
    if(plank&&Math.max(...v)-Math.min(...v)>.68*strip)plank.faces.push(ps)
    else if(Math.max(...v)<-.1)behind.push(...ps)
  }
  const at=(slot:number,u:number)=>{
    const {faces,v}=rows[slot]
    const y=highest(faces,u,v)
    if(!Number.isFinite(y))fail('incomplete-slats')
    return y
  }
  // A bench needs a continuous cross section across every strip. A
  // split near one end or the loss of a whole strip must invalidate it.
  if(rows.some(a=>a.faces.length<2))fail('incomplete-slats')
  const top=(u:number)=>rows.reduce((s,_,j)=>s+at(j,u)/rows.length,0)
  const pitchY=(top(.35*width)-top(-.35*width))/(.7*width),mid=top(0)
  if(Math.abs(pitchY)>.16)fail('slope')
  for(const [j,{faces,v}] of rows.entries()){
    if(faces.length>8)fail('ambiguous-slats')
    for(const ratio of [-.42,-.25,0,.25,.42]){
      const u=width*ratio,y=at(j,u)
      if(Math.abs(y-mid-pitchY*u)>.045)fail('uneven-slats')
      for(const t of [-.12,.12])if(!Number.isFinite(highest(faces,u,v+t*strip)))fail('incomplete-slats')
    }
  }
  const backPoints=behind.filter(([u,y])=>y-mid-pitchY*u>.03)
  const by=backPoints.map(([u,y])=>y-pitchY*u)
  const lo=Math.min(...by),hi=Math.max(...by)
  if(hi-lo<back-.038||hi-lo>back+.07||lo-mid>.16)fail('missing-back')
  const fw=backPoints.map(p=>p[2]),start=Math.min(...fw),end=Math.max(...fw)
  if(start<rows[0].v-.12||end>-.1||end-start<.02)fail('back-drift')
  const sources=[...new Set(faces.map(t=>t.source))].sort(),source=sources.join('+')
  if(source.length>180)fail('source-too-long')
  // Fit a slim support, not a solid wall down to the ground. Balls can
  // travel underneath. The lateral slope follows the observed board tops.
  const roll=Math.atan(pitchY)
  const world=(u:number,h:number,v:number)=>vadd(vadd([x,h,z],f,v),r,u)
  const box=(id:string,name:string,h:number,bottom:number,a:number,b:number):Entity=>({
    id,name,p:point(world(0,(h+bottom)*.5,(a+b)*.5)),...(Math.abs(roll)>.0001?{}:{yaw}),
    body:{mode:'fixed',shape:'box',size:point([width/Math.cos(roll),h-bottom,b-a]),
      ...(Math.abs(roll)>.0001?{rotation:[0,yaw,round(roll)] as Vec}:{})}
  })
  const backrest=box(id+'.back',name+' · 靠背',hi,lo,start,end)
  const lowest=Math.min(...rows.flatMap(a=>a.faces.flatMap(t=>t.map(([u,y])=>y-pitchY*u))))
  const seat=box(id,name,mid,Math.min(lowest,mid-.025),rows[0].v-strip/2,rows.at(-1)!.v+strip/2)
  const depth=round((count-1)*pitch+strip)
  seat.seat={slots:seats.map(({id,x:u,row},i)=>{
    if(!Number.isInteger(row)||!rows[row]||!Number.isFinite(u)||Math.abs(u)+.18>half)fail('slot-overhang')
    if(seats.slice(0,i).some(q=>q.id===id||Math.abs(q.x-u)<.49))fail('slot-overlap')
    const y=at(row,u),v=rows[row].v
    // Ground the soles, not the space beneath the boards. A low edge
    // can support both feet while the frame stands on the grass behind it.
    const feet=[-1,1].map(side=>{
      const [a,,b]=world(u+side*.134,y,v+pattern.heels-side*.018)
      return floor(a,b,y)
    })
    if(Math.abs(feet[0]-feet[1])>.038)fail('uneven-footing')
    const [a,,b]=world(u,y,v)
    const ground=Math.max(floor(a,b,y),(feet[0]+feet[1])*.5),height=round(y-ground)
    if(!Number.isFinite(height)||height>.78)fail('no-floor')
    if(height<.24)fail('buried')
    const h=y-seat.p[1],c=Math.cos(roll),s=Math.sin(roll)
    return {id,at:point([u*c+h*s,h*c-u*s,-v]),depth,height,source}
  })}
  return {seat,backrest,top:point([x,mid,z]),slope:round(pitchY),pieces:sources}
}
