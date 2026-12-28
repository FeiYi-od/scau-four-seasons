// SPDX-License-Identifier: MIT
// 12:18–12:23. Keep the first hscourts flight, its lower cheek walls,
// landing and the road-side railing. The old strip on the far side of
// that landing sloped back down. Survey 693294867 continues *up* to the
// fork of 693294868/9. Work in the local axes of the surviving landing.
import type {BufferGeometry,Group,Mesh} from 'three'
import type {SurfaceData,ContactPage} from './surface'
import type {Point as P} from './xiyuanWest'
import type {Place} from './huashanGate'
import type {Lot} from '../view/xiyuanWest'

const dx=.950736,dz=.31,ox=-990.33,oz=-389.67
const along=(x:number,z:number)=>dx*(x-ox)-dz*(z-oz)
const left=(x:number,z:number)=>-dz*(x-ox)-dx*(z-oz)
const point=(u:number,v:number,y:number):P=>{
  const offset=v+turnIn(u)
  return [ox+dx*u-dz*offset,y,oz-dz*u-dx*offset]
}
const clamp=(t:number)=>Math.max(0,Math.min(1,t))
const smooth=(u:number)=>{const t=clamp(u);return t*t*(3-2*t)}
// The lamp base stays on the original sidewalk. Between 12:20 and
// 12:23 the white rail is roughly one person above that walk at its foot.
// Increase only the first terrace, keeping the top fork on its old grade.
export const benchLift=.36
export const wallHeight=1.252+benchLift
const datum=7.87+benchLift,upper=10.464,mid=9.615
// f1477–1482. The round caps mark the low return. The far rail has a
// short level break, then a shorter second climb. Use the surveyed rise
// for scale and keep the existing landing, route corners and fork fixed.
// The exact number of risers is obscured by the bank.
const start=.536,first=2.69,last=3.62,end=5.04,fork=5.64,railOffset=.69
const turnIn=(u:number)=>1.086*clamp(u/first)+.334*clamp((u-last)/(end-last))
const slope=(u:number)=>datum+(mid-datum)*clamp((u-start)/(first-start))+(upper-mid)*clamp((u-last)/(end-last))
const steel=0xa5a8a4

// Grade the bench as a continuous piece of ground under the wall, the
// bank and the fork. Keep the open lower terrace next to the outer wall.
// The steps are individual treads, never a ramp in the collision data.
export function grade(x:number,z:number,base:number){
  if(x< -998||x> -966||z< -412||z> -372)return base
  const u=along(x,z),v=left(x,z)-turnIn(u)
  const south=smooth((-373-z)/7.6)*smooth((z+392)/6.4)
  const shoulder=smooth((x+994.72)/3.4)*south*smooth((-978-x)/6.6)
  const shelf=base+Math.max(0,8.13-base)*shoulder
  const west=smooth((x+991.9)/5.12),north=smooth((z+413)/12)
  const east=smooth((-966-x)/10.4)
  const w=west*north*east*smooth((-382.5-z)/10.1)
  const ridge=9.849-.049*Math.max(0,-401-z)
  let ground=Math.max(shelf,base+Math.max(0,ridge-base)*w)
  if(Math.abs(v)<3.24&&u> -8&&u<10.55){
    // Ease into the open landing; keep the soil below the nosings.
    const limit=Math.min(upper-.224,datum-.423+.331*Math.min(0,u+1.435)+.375*Math.max(0,u))
    const apron=1-smooth((Math.abs(v)-1.65)/1.59)
    ground-=Math.max(0,ground-limit)*apron*smooth((u+8)/3.4)
  }
  return Math.max(base,ground)
}

// Keep the eleven lower treads level. The upper and lower face of each
// nosing must agree on adjacent GLB segments and contact pages. Fade the
// far edge of the turf into the unmodified bank below the service building.
function raise(x:number,y:number,z:number){
  if(x< -1003.21||x> -989.52||z< -413.72||z> -386.8||y<6.49||y>9.27)return 0
  const t=clamp((y-6.54)/1.33)
  const shoulder=1-smooth((x+995.93)/5.87)*smooth((-z-392)/5)
  return benchLift*t*shoulder
}
// During assembly s.levels still sees the archived, pre-lift terrace.
export function seatBenchTree(s:SurfaceData){
  const k=544*6,t=s.trees
  const oak=8633*6
  if(Math.abs(t[oak]+989.7)<.025&&Math.abs(t[oak+2]+395.7)<.025){
    const top=s.levels(t[oak],t[oak+2]).find(h=>h.id.startsWith('surface.hs2-rise45-slope-'))
    if(top)t[oak+1]=top.y-.089
  }
  if(Math.abs(t[k]+993.8)<.032&&Math.abs(t[k+2]+398.9)<.032){
    const plate=s.levels(t[k],t[k+2]).find(q=>q.id.includes('hsreal-east-steps.'))
    if(plate)t[k+1]=plate.y-.104
  }
}
const revised=new WeakSet<BufferGeometry>()
export function meshes(root:Group){
  root.traverse(o=>{
    if(o.name!=='hscourts-east-scene'&&o.name!=='hscourts-hs1113-east-1')return
    const geom=(o as Mesh).geometry
    if(!geom||revised.has(geom))return
    const p=geom.getAttribute('position')
    if(!p)return
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),lift=raise(x,y,z)
      if(lift)p.setY(i,y+lift)
    }
    p.needsUpdate=true
    geom.computeBoundingBox()
    geom.computeBoundingSphere()
    revised.add(geom)
  })
}
// Re-seat the old sloping triangles inside the fill. The lower public
// walk does not move.
export function contact(row:ContactPage,p:Float32Array){
  if(row.key==='surface.hsreal-east-steps.-31.-13'||row.key==='surface.hsreal-east-steps.-32.-13'||
     row.key==='surface.hsreal-east-rail.-32.-13'){
    for(let i=0;i<p.length;i+=3)p[i+1]+=raise(p[i],p[i+1],p[i+2])
  }
  if(row.key!=='surface.hsreal-east-steps.-31.-13')return
  for(let k=0;k<p.length;k+=9){
    const x=(p[k]+p[k+3]+p[k+6])/3,z=(p[k+2]+p[k+5]+p[k+8])/3
    const u=along(x,z)
    if(u<=0||u>5.75||Math.abs(left(x,z))>1.012)continue
    for(let i=k;i<k+9;i+=3){
      const t=along(p[i],p[i+2])
      // The first archived face spans two metres in one triangle. A
      // rising chord from u=0 would stand above the new level return.
      if(t>.01)p[i+1]=Math.min(slope(t)-.367,datum-.25+.42*Math.max(0,t-2))
    }
  }
}

export function pavement(s:Pick<SurfaceData,'levels'>,x:number,z:number){
  if(x< -997.75||x> -978||z< -399||z> -384)return
  const u=along(x,z),v=left(x,z)-turnIn(u)
  if(u< -7.26||u>5.96||Math.abs(v)>1.012){
    if(x< -986||z> -390.2)return
  }
  const hits=s.levels(x,z)
  return hits.find(h=>h.id.startsWith('surface.hs2-rise45-treads'))?.y??
    // levels() merges contacts within 5 mm, retaining the older ID.
    (Math.abs(v)<=1.012&&u<=start?hits.find(h=>h.id.startsWith('surface.hsreal-east-steps.')&&
      (u<=.003||Math.abs(h.y-datum)<.005))?.y:undefined)??
    (u< -5.26?hits.find(h=>h.id.startsWith('surface.hsreal-lower-paving.'))?.y:undefined)
}

export function build(s:Pick<SurfaceData,'height'|'levels'>,lot:(p:P,label:string)=>Lot|undefined,place?:Place){
  const m=lot([-988,9,-395],'45 号楼北梯 · 石墙平台和坡顶岔道')
  const deck:number[]=[],wall:number[]=[],earth:number[]=[]
  if(m)m.finishKind=105
  const down=(p:P,h:number):P=>[p[0],h,p[2]]
  const foot=(p:P):P=>down(p,Math.min(p[1]-.18,s.height(p[0],p[2])-.18))
  const solid=(a:P,b:P,c:P,d:P)=>wall.push(...a,...b,...c,...a,...c,...d)
  const floor=(a:P,b:P,c:P,d:P,col:number,kind=107)=>{
    const out=kind===4||kind===8||kind===9?earth:deck
    out.push(...a,...b,...c,...a,...c,...d)
    m?.quad(a,b,c,d,col,kind)
  }
  const edge=(a:P,b:P,col:number)=>{
    const l=foot(a),r=foot(b)
    m?.quad(a,b,r,l,col,104)
    solid(a,b,r,l)
  }
  // The inside handrail has a short horizontal break at the intermediate
  // landing. Matching offsets tie every rail, post and collision panel.
  const rail=(a:P,b:P,start:boolean,high=.954)=>{
    const n=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/1.105)
    for(let i=start?0:1;i<=n;i++){
      const t=i/n,p:P=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
      m?.pipe(down(p,p[1]-.103),down(p,p[1]+high),.028,steel,8,true)
      m?.pipe(down(p,p[1]-.052),down(p,p[1]+.094),.047,0x898c89,8,true)
    }
    for(const h of [.19,.402,.622,high]){
      m?.pipe(down(a,a[1]+h),down(b,b[1]+h),h===high?.037:.016,h===high?0xd6d6ce:steel,7,true)
    }
    solid(a,b,down(b,b[1]+high),down(a,a[1]+high))
  }
  type Edge=[P,P]
  const span=(u:number,h:number):Edge=>[point(u,1,h),point(u,-1,h)]
  // The diagonal sidewalk stops short of the first riser on its south
  // side. Match its measured edge, including the two breaks in crossfall.
  const toe=[[-1,-5.83,6.46],[-.536,-5.72,6.46],[-.12,-5.613,6.47],
    [.24,-5.505,6.494],[.8,-5.345,6.529],[1,-5.283,6.53]]
  const brick=([v,u,h]:number[])=>point(u-.013,v,h+.002)
  for(let i=1;i<toe.length;i++){
    const a=toe[i-1],b=toe[i]
    floor(brick(a),point(-5.272,a[0],6.538),point(-5.272,b[0],6.538),brick(b),0xb3aea1)
  }
  // The exported lower tread faces are quantised independently in cm.
  // Use their measured front arrises to carry the same eased stone edge.
  const noses=[[-4.933,6.68],[-4.585,6.81],[-4.228,6.94],[-3.88,7.08],
    [-3.534,7.21],[-3.187,7.34],[-2.83,7.47],[-2.482,7.61],[-2.134,7.74],[-1.777,7.87]]
  for(const [u,y] of noses){
    const h=y+benchLift*(y-6.54)/1.33
    const [l,r]=span(u-.054,h-.049),[a,b]=span(u+.002,h)
    floor(l,r,b,a,0xb4b2a8)
    m?.quad(l,r,down(r,h-.066),down(l,h-.066),0x76736c,104)
  }
  // Extend the flat turn past the toe of the former ramp. Two rounded
  // finials cap the open ends where the solid lower cheeks stop.
  const cap=(p:P)=>{
    if(!m)return
    const ring=(j:number,i:number):P=>{
      const t=i*Math.PI/4,h=j*Math.PI/6,r=.052*Math.cos(h)
      return [p[0]+r*Math.cos(t),p[1]+.954+.052*Math.sin(h),p[2]+r*Math.sin(t)]
    }
    for(let i=0;i<8;i++){
      m.tri(ring(-3,i),ring(-2,i),ring(-2,i+1),0x939693)
      for(let j=-2;j<2;j++)
        m.quad(ring(j,i),ring(j+1,i),ring(j+1,i+1),ring(j,i+1),j<0?0xaaada7:0xd4d5cb)
      m.tri(ring(2,i),ring(3,i),ring(2,i+1),0xe1e1da)
    }
  }
  for(const side of [-1,1]){
    const l=point(-1.52,side*railOffset,datum+.078),r=point(0,side*railOffset,datum+.078)
    rail(l,r,true)
    cap(l)
  }
  let previous=datum
  for(const [a,b,y,n] of [[0,start,datum,1],[start,first,mid,9],[first,last,mid,1],[last,end,upper,6],[end,fork,upper,1]]){
    const y0=previous
    for(let i=0;i<n;i++){
      const u=a+(b-a)*i/n,t=a+(b-a)*(i+1)/n,h=y0+(y-y0)*(i+1)/n
      const [l,r]=span(u,h),[ll,rr]=span(t,h)
      if(h>previous+.01){
        // Chamfer the top of each stone. The short bevel is part of the
        // tread both in the render mesh and under a walking foot.
        const [a,b]=span(u+.047,h),[c,d]=span(u,h-.047)
        floor(c,d,b,a,0xb4b2a8)
        floor(a,b,rr,ll,i%2?0x9c988c:0xaba89c)
        m?.quad(down(l,previous),down(r,previous),d,c,0x696960,104)
      }else floor(l,r,rr,ll,0xaba89c)
      edge(l,ll,0x807f72);edge(rr,r,0x858476)
      previous=h
    }
    for(const side of [-1,1]){
      const line=(u:number,y:number)=>point(u,side*railOffset,y+.078)
      rail(line(a,y0),line(b,y),false)
      const strip=(u:number,y:number,d:number)=>point(u,side*d,y+.164)
      m?.quad(strip(a,y0,.986),strip(a,y0,1.119),strip(b,y,1.119),strip(b,y,.986),0xb0ac9f,104)
      edge(strip(a,y0,1.119),strip(b,y,1.119),0x878475)
      m?.quad(strip(a,y0,.986),strip(b,y,.986),point(b,.986*side,y-.04),point(a,.986*side,y0-.04),0x737065,104)
    }
  }

  // A bevel rather than overlapping rectangular slabs at the change of
  // heading. Beyond the steps the path turns north to the two footways.
  const pivot=point(fork,0,upper)
  const run=Math.hypot(-979.50-pivot[0],-397.27-pivot[2])
  const tx=(-979.50-pivot[0])/run,tz=(-397.27-pivot[2])/run
  const turn=(u:number,t:number,h=0):P=>{
    const x=pivot[0]+tx*u+tz*t,z=pivot[2]+tz*u-tx*t
    const y=upper-.026*u
    const mix=smooth((u-1.62)/(run-1.62))
    return [x,y+(s.height(x,z)+.028-y)*mix+h,z]
  }
  let [l,r]=span(fork,upper)
  for(let i=1;i<=14;i++){
    const u=i*run/14,ll=turn(u,1),rr=turn(u,-1)
    floor(l,r,rr,ll,0xa8a398)
    edge(l,ll,0x858276);edge(rr,r,0x858276)
    if(i<=7){
      for(const side of [-1,1]){
        const a=i===1?point(fork,side*railOffset,upper+.078):turn((i-1)*run/14,side*.858,.078)
        const b=turn(u,side*.858,.078)
        rail(a,b,false)
      }
    }
    l=ll;r=rr
  }
  // South cheek seen across the lamp at 12:19–12:21. The stair runs in
  // a cut. Only the top of its outer stringer is visible over the soil.
  const low=(u:number)=>datum-(datum-6.54)*clamp((-1.435-u)/3.845)
  const cheek=(u:number)=>low(u)+.48-.122*smooth((u+1.80)/.86)
  const breaks=[-5.264,-3.88,-2.48,-1.435,-.9,-.38,-.06]
  for(let i=1;i<breaks.length;i++){
    const u=breaks[i-1],v=breaks[i]
    const section=(t:number,y=cheek(t))=>[point(t,-.993,y),point(t,-1.205,y)]
    const [a,b]=section(u),[d,c]=section(v)
    floor(a,b,c,d,0xb5ac96,104)
    edge(a,d,0x85816e)
    edge(c,b,0x817968)
    if(i===1)edge(b,a,0x837c6e)
    if(i===breaks.length-1)edge(d,c,0x837c6e)
    m?.beam(down(a,a[1]-.04),down(d,d[1]-.04),.025,.065,0xaca48d)
  }
  // The old lawn slopes through the upper flight in the source. The new
  // fill is closed to the flight cheek and tapers back to the surveyed
  // grade along the shaded north wall of the lab.
  for(let flip=0;flip<2;flip++){
    const a=flip?0:-5.28,b=flip?fork:0,n=35
    const bank=(u:number,t:number):P=>{
      const shoulder=flip?.031+.234*(1-smooth(u/.96)):.265+.07*smooth((u+4.6)/2.3)*smooth(-u/1.5)
      // The planted slope under the existing trunks has a longer run
      // than the stair. Blend only the inner shoulder down to the edge.
      const hillside=datum+(9.632-datum)*clamp(u/2.656)+(upper-9.632)*clamp((u-3.706)/(fork-3.706))
      const y=(flip?slope(u)+(hillside-slope(u))*smooth(t/.42):low(u))+shoulder
      const v=-1.105-t*(flip?Math.max(1.18,2.82-.441*u+turnIn(u)):2.82)
      const p=point(u,v,y),h=s.height(p[0],p[2])
      const waves=.041*Math.sin(2*u+6*t)+.023*Math.sin(3*u-8*t)
      return down(p,Math.max(h+.018,y+smooth(t)*(h+.018-y)+waves*4*t*(1-t)))
    }
    for(let i=0;i<n;i++){
      const u=a+(b-a)*i/n,v=a+(b-a)*(i+1)/n
      // The old terrain has a coarser diagonal below the toe of the
      // bank. Keep the contact edge, close it into the existing soil.
      if(m){
        const lip=(a:P,b:P)=>m.quad(a,b,down(b,b[1]-.72),down(a,a[1]-.72),0x827051,8)
        lip(bank(v,1),bank(u,1))
        if(i===0&&!flip)for(let j=0;j<12;j++)lip(bank(u,(j+1)/12),bank(u,j/12))
        if(i===n-1&&flip)for(let j=0;j<12;j++)lip(bank(v,j/12),bank(v,(j+1)/12))
      }
      for(let j=0;j<12;j++){
        const d=j/12,e=(j+1)/12
        const dirt=Math.sin(1.7*u+4.3*d)+.64*Math.sin(2.44*u-9.84*d)
        const a=bank(u,d),b=bank(v,d),c=bank(v,e),f=bank(u,e)
        floor(a,b,c,f,dirt>.45?0x806349:0x8b7658,dirt<-.47?4:8)
        if(m&&j>0&&j<11){
          if(dirt<-.42&&m.rand()<.255)m.plant([a[0],a[1]-.022,a[2]],.078+.136*m.rand(),i%2?5:3)
          // Isolated leaves on the exposed soil, fitted to the first
          // triangle so the litter cannot hang in the air over the bank.
          if(dirt>-.5&&m.rand()<.64){
            const on=(t:number,r:number):P=>[a[0]+(b[0]-a[0])*t+(c[0]-a[0])*r,
              a[1]+(b[1]-a[1])*t+(c[1]-a[1])*r+.006,a[2]+(b[2]-a[2])*t+(c[2]-a[2])*r]
            const t=.065+.34*m.rand(),r=.055+.212*m.rand(),k=.18+.17*m.rand()
            m.tri(on(t,r),on(t+k,r+.015),on(t+.1,r+.089),[0x7e5a3b,0x9c814e,0x665135,0xb19758][(i+j)%4],104)
          }
        }
      }
    }
  }
  // A second, higher retaining wall turns back from the landing, behind
  // the original pipe guard. Both returns share the same arris and cap.
  // The high cap sits behind the low, nearly level guard at the bend.
  // Its south return then slopes down to the open turn of the stair.
  const heel=.685,head=(v:number)=>heel+(v-1.37)*.152
  const arris=(v:number,h:number)=>point(head(v),v,h)
  // F1477–82. Only the upper retaining corner sits higher against the
  // trees. Keep the low guard, both stair flights and the fork fixed.
  // Ease the estimated lift out before the existing high point.
  const top=(v:number)=>10.57+.73*(1-smooth((v-1.37)/7.19))+
    .77*smooth((v-2.74)/5.82)-3.18*smooth((v-8)/7.5)
  const seat=(u:number,v:number)=>{
    const low=8.72+.405*Math.max(0,u-1.36)
    const h=top(v)-(top(v)-Math.min(top(v),low))*smooth((v<1.37?1:1-(v-1.37)/3.12))*clamp((u-head(v))/2.17)
    const p=point(u,v,h)
    const dirt=s.height(p[0],p[2])
    return down(p,Math.max(dirt+.022,h+(dirt+.022-h)*smooth((u-3.92)/1.31)))
  }
  const band=(a:P,b:P)=>{
    const A=foot(a),B=foot(b)
    m?.quad(a,b,B,A,0x7d817a,104)
    m?.beam(a,b,.342,.128,0xb9bcb4)
    solid(A,B,b,a)
  }
  const ring=[1.37,2.65,3.93,5.21,6.49,7.77,9.05,10.33,11.61,12.89,14.17,15.45]
  for(let i=0;i+1<ring.length;i++){
    const u=ring[i],v=ring[i+1]
    const a=arris(u,top(u)),b=arris(v,top(v))
    band(a,b)
    const face=(p:P):P=>[p[0]+.042,p[1],p[2]]
    rail(face(a),face(b),!i,1.021)
    const bank=(t:number,d:number):P=>{
      const left=head(t)
      return seat(left+d*(5.23-left),t)
    }
    for(let j=0;j<16;j++)floor(bank(u,j/16),bank(u,(j+1)/16),bank(v,(j+1)/16),bank(v,j/16),0x7c824b,4)
  }
  for(let i=0;i<16;i++){
    const p=(j:number)=>seat(heel+(5.23-heel)*j/16,1.37)
    band(p(i),p(i+1))
  }
  if(m){
    // Dark mortar follows the concrete cap at the head of the return.
    const k=.608
    m.finishKind=104
    m.rubble(0,12.45/k,(t,h,d)=>{
      const a=arris(1.37+t*k,7.725+h*k)
      return [a[0]-d,a[1],a[2]+d*.16]
    },t=>Math.max(.001,(top(t*k+1.37)-7.765)/k),.795)
    m.rubble(0,(5.21-heel)/k,(t,h,d)=>point(heel+t*k,1.37-d,7.73+h*k),
      t=>(seat(heel+t*k,1.37)[1]-7.797)/k,.79)
    m.finishKind=105
  }
  // The lower flight meets the wall vertically at the head of the low
  // sidewalk. The surviving exterior stair cheek is left visible.
  const landing=(u:number,v:number)=>point(u,v,7.805+benchLift-.007*(v-1.04))
  for(let i=0;i<6;i++){
    const width=(heel+5.32)/6,a=-5.32+i*width,b=a+width
    floor(landing(a,1.04),landing(a,1.37),landing(b,1.37),landing(b,1.04),0x8f896e,4)
    edge(landing(a,1.04),landing(b,1.04),0x808079)
  }
  // Sparse groundcover just behind the long lower guard. Stay below
  // the lower rail and leave the first landing clear.
  if(m)for(let i=0;i<155;i++){
    const z=-391.1-21.5*m.rand()
    const x=-995.78+Math.max(0,-z-393)*-.052-Math.max(0,-z-400)*.117-
      Math.max(0,-z-405)*.325-Math.max(0,-z-409.56)*.434+.37+1.22*m.rand()
    const h=s.levels(x,z).find(q=>q.id.startsWith('surface.hsreal-east-steps.'))
    if(h)m.plant([x,h.y-.037,z],.087+.184*m.rand(),i%3?3:5)
  }
  // Drain on the old masonry face, with a return under the cap.
  if(m){
    const a:P=[-996.274,6.52,-394.89],b:P=[-996.108,7.696+benchLift,-394.89]
    m.pipe(a,b,.065,0xdbdcd3,8,true)
    m.pipe(b,[-995.86,7.774+benchLift,-394.89],.065,0xdbdcd3,8,true)
  }
  place?.('hs2-rise45-treads',deck,true)
  place?.('hs2-rise45-slope',earth,true)
  place?.('hs2-rise45-guard',wall)
}
