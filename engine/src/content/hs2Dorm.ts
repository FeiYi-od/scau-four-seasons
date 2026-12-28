// SPDX-License-Identifier: MIT
// West ends and south elevations facing the tiled lane, 07:09–07:15,
// 10:36–11:34. Coordinates below are after the lakeside relocation.
// The lower shop apron and both sets of entrance treads stay in that layer.
import type * as T from 'three'
import type {Lot} from '../view/xiyuanWest'
import type {Point as P} from './xiyuanWest'
import type {SurfaceData} from './surface'
import type {Place} from './huashanGate'

type Hall=1|2|3
type Wall=(u:number,h:number,d?:number)=>P
type Axes=[number,number,number,number]
type End={n:Hall,axis:Axes,level:number,floors:number,span:number,depth:number,join:number}
const ends:End[]=[
  {n:1,axis:[-1321.065,-241.372,-1315.443,-238.038],level:-1.05,floors:4,span:7.224,depth:2.82,join:1.07},
  {n:2,axis:[-1249.862,-295.179,-1245.06,-290.318],level:-1.68,floors:4,span:5.95,depth:2.46,join:.34},
  {n:3,axis:[-1158.936,-316.223,-1157.032,-309.445],level:-2.024,floors:3,span:4.95,depth:2.07,join:.16}
]
const white=0xf5f5f0,ceramic=0xedece6,brick=0xbe8e87,shade=0xa7a69e,iron=0x393638
const storey=3.15
// 07:18. Two old page fragments still had the tall folding wall that
// preceded the lawn and bookshop steps. The matching contacts have
// already gone. Lower only that masonry below the installed apron.
export function drape(_s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  const wall=oy===-3&&band===0&&ox===-1319&&oz===-269&&q===.001
  const corner=(band===1||band===2)&&q===.0005&&(ox===-1320&&oy===-3&&oz===-264||
    ox===-1324&&(oy===-4&&oz===-266||oy===-3&&oz===-260))
  if(!wall&&!corner)return
  for(let i=0,k=0;i<p.length;i+=9,k+=12){
    const masonry=ink[k]===126&&ink[k+1]===119&&ink[k+2]===106&&ink[k+3]===41
    const kerb=ink[k]===153&&ink[k+1]===149&&ink[k+2]===138&&ink[k+3]===40
    if(!masonry&&!kerb)continue
    const x=ox+p[i]*q,z=oz+p[i+2]*q
    const top=oy+q*Math.max(p[i+1],p[i+4],p[i+7])
    // The apron turns on a radius. Four old straight kerb pieces and
    // their gutter still emerged beyond it on the inside of the bend.
    const rim=corner&&x>=-1325&&x<=-1320.26&&z>=-267.36&&z<=-260.58&&
      top>=-4.403&&top<=-4.17
    if(!rim&&(!masonry||ox===-1324||x< -1322.15||x> -1317.12||
        z< -265.57||z> -259.78||top< -3.8||top> -2.44))continue
    const drop=Math.round((rim?.44:3.7)/q)
    p[i+1]-=drop;p[i+4]-=drop;p[i+7]-=drop
  }
}
function frame([x,z,u,v]:Axes){
  const width=Math.hypot(u-x,v-z),a=(u-x)/width,b=(v-z)/width
  const p:Wall=(l,y,d=0)=>[x+l*a-d*b,y,z+l*b+d*a]
  return {p,width}
}
function panel(m:Lot,p:Wall,a:number,b:number,h:number,k:number,d:number,c:number,kind=105){
  m.quad(p(a,h,d),p(b,h,d),p(b,k,d),p(a,k,d),c,kind)
}
function strip(m:Lot,p:Wall,a:number,b:number,h:number,k:number,d:number,e:number,c:number){
  m.solid([p(a,h,d),p(b,h,d),p(b,h,e),p(a,h,e)],k-h,c)
}
function sides(wall:number[],p:Wall,a:number,b:number,h:number,k:number,d:number,e:number){
  const base=[p(a,h,d),p(b,h,d),p(b,h,e),p(a,h,e)]
  for(let i=0;i<4;i++){
    const l=base[i],r=base[(i+1)%4],u:P=[r[0],k,r[2]],v:P=[l[0],k,l[2]]
    wall.push(...l,...r,...u,...l,...u,...v)
  }
}
function stroke(m:Lot,p:Wall,a:number,b:number,x:number,y:number,r:number,c:number,d=0){
  const t=r*.5/Math.hypot(x-a,y-b),u=(y-b)*t,v=(a-x)*t
  m.quad(p(a+u,b+v,d),p(x+u,y+v,d),p(x-u,y-v,d),p(a-u,b-v,d),c)
}
// Blue ceramic disks. Numerals are drawn in the wall plane, independent
// of document fonts. The three heights differ relative to the floor bands.
function numberPlate(m:Lot,p:Wall,n:Hall,x:number,h:number){
  const at:Wall=(u,v,d=0)=>p(x+u,h+v,.454+d)
  const ring=(j:number,r:number,d:number)=>at(r*Math.cos(Math.PI*j/16),r*Math.sin(Math.PI*j/16),d)
  for(let j=0;j<32;j++){
    m.quad(ring(j,.316,0),ring(j+1,.316,0),ring(j+1,.316,.052),ring(j,.316,.052),0x6e817e)
    m.quad(ring(j,.316,.052),ring(j+1,.316,.052),ring(j+1,.282,.06),ring(j,.282,.06),white)
    m.tri(at(0,0,.06),ring(j,.282,.06),ring(j+1,.282,.06),0x47849f)
  }
  const letters=[
    [[-.085,.092],[.011,.157],[.011,-.155]],
    [[-.099,.076],[-.086,.126],[-.035,.159],[.049,.159],[.094,.121],[.098,.054],[.062,-.004],[-.096,-.137],[-.096,-.155],[.118,-.155]],
    [[-.1,.093],[-.066,.146],[0,.161],[.067,.144],[.096,.097],[.078,.045],[.02,.008],[-.028,.008],[.04,.003],[.096,-.038],[.099,-.101],[.056,-.152],[-.04,-.161],[-.1,-.111]]
  ]
  const glyph=letters[n-1]
  for(let j=1;j<glyph.length;j++){
    const [a,b]=glyph[j-1],[c,d]=glyph[j]
    stroke(m,at,a,b,c,d,.056,white,.071)
  }
}
// Repeated welded square with a diagonal crossing it. Split rails on
// the same stations as the curved lip so the handrail follows the plan.
function ironwork(m:Lot,p:Wall,a:number,b:number,y:number,lace:boolean){
  const n=Math.ceil((b-a)/.56),dx=(b-a)/n
  for(let i=0;i<n;i++){
    const l=a+i*dx,r=l+dx
    panel(m,p,l,l+.029,y+.03,y+.88,0,iron)
    for(const h of [.098,.737,.857])panel(m,p,l,r,y+h,y+h+(h>.8?.055:.029),0,iron)
    if(lace){
      const u=l+dx*.21,v=r-dx*.21
      for(const h of [.25,.578])panel(m,p,u,v,y+h,y+h+.024,.008,iron)
      for(const x of [u,v])panel(m,p,x,x+.023,y+.25,y+.602,.008,iron)
      stroke(m,p,l,y+.745,r,y+.121,.023,iron,.013)
    }else panel(m,p,l,r,y+.416,y+.443,.006,iron)
    if(i%3===0)m.pipe(p(l,y+.032),p(l,y+.886),.024,iron,4)
  }
  m.pipe(p(b,y+.034),p(b,y+.89),.022,iron,4)
}
function endWall(m:Lot,end:End){
  const {axis,n,level,span,depth,join}=end,{p,width}=frame(axis)
  // At 11:06.5 the west return has four full bays below the blue-grey
  // parapet. Its top aligns with the next setback at 10.576. On the
  // long elevation the archived top floor is already present.
  const floors=n===3?4:end.floors
  const upper=level+floors*storey
  // Tiled west gable, set just forward of the old 41 cm string course.
  // The bottom of this facing follows the exposed foundation only.
  const bottom=n===1?-4.12:n===2?-3.86:-4.32
  strip(m,p,0,width,bottom,upper+.75,.005,.433,ceramic)
  for(let j=0;j<floors;j++){
    const y=level+storey*j,lo=y+.056,hi=y+2.459
    panel(m,p,.087,width-.305,lo,hi,.442,brick)
    for(let u=.166;u<width-.31;u+=.091)panel(m,p,u,u+.006,lo,hi,.448,0x9f7875)
    for(let k=1;k<26;k++)panel(m,p,.087,width-.305,lo+k*.092,lo+k*.092+.006,.452,0xab827c)
    panel(m,p,0,width,hi,hi+.032,.451,0xc1bdb3)
  }
  if(n!==1)panel(m,p,.09,width-.306,bottom,level-.635,.444,brick,106)
  numberPlate(m,p,n,width*(n===2?.418:.51),level+(n===1?2.785:n===2?3.565:2.187))
  if(n===3){
    // Continue the tiled end wall round to the existing set-back face
    // (21592 / 28041). All additions close against the horizontal roof.
    const y=upper-storey,lo=y+.008
    const a=p(7.545,lo,-1.501),b=p(-1.22,lo,-7.366)
    m.solid([p(-1.22,lo,.012),p(width,lo,.012),a,b],storey-.008,0xbb8a80)
    m.solid([p(-1.22,lo,.012),p(.008,lo,.012),p(-1.22,lo,1.265),p(-1.24,lo,1.265)],storey-.605,0xb78075)
    strip(m,p,-1.338,-1.205,y,upper-.547,1.155,1.309,white)
    m.beam(p(width,y+.413,.017),p(7.545,y+.413,-1.496),.111,.558,ceramic)
    m.beam(p(width,y+.905,.017),p(7.545,y+.905,-1.496),.049,.057,iron)
    panel(m,p,.117,width-.224,upper+.108,upper+.614,.446,0x8a989d)
    for(let i=0;i<6;i++)panel(m,p,.119,width-.225,upper+.13+i*.08,upper+.144+i*.08,.452,0x737e82)
  }
  m.pipe(p(.026,bottom,.497),p(.026,upper+.73,.497),.038,0xd0cac0,6)
  // The starting point is the last edge of the lake-side gallery.
  // Each arc ends in the plane of the flat white gable band.
  const len=Math.PI*span*.5
  const q:Wall=(s,y,d=0)=>{
    const t=Math.PI*s/len,f=.5-.5*Math.cos(t)
    return p((f-1)*span-d*Math.cos(t),y,join*(1-f)+f*.43+(depth+d)*Math.sin(t))
  }
  // White waste stack on the inner tiled return of the open balconies.
  const stack=(y:number)=>n===2?p(-1.344,y,1.441):p(-1.23,y,1.361)
  if(n!==1)m.pipe(stack(bottom),stack(upper-.577),.054,ceramic,6)
  for(let j=0;j<=floors;j++){
    const y=level+j*storey
    const soffit=n===1&&j===0?y-.792:y-.613
    const center=p(-span*.49,y+.051,-.048),base=p(-span*.49,soffit,-.048)
    for(let i=0;i<24;i++){
      const a=len*i/24,b=len*(i+1)/24
      panel(m,q,a,b,soffit,y+.05,0,white)
      panel(m,q,a,b,y-.326,y-.258,.019,0xc0bdb4)
      panel(m,q,a,b,y-.258,y-.165,.024,ceramic)
      panel(m,q,a,b,y-.165,y-.144,.012,shade)
      m.tri(center,q(b,y+.05),q(a,y+.05),0xcfcac0)
      m.tri(base,q(a,soffit),q(b,soffit),0xb8b6ae)
      if(j===floors)panel(m,q,a,b,y+.05,y+.758,-.018,ceramic)
      if(n===3&&j===floors)panel(m,q,a,b,y+.137,y+.578,.011,0x8a989d)
    }
    if(n!==1&&j){
      const elbow=q(len*.648,soffit-.054,-.296)
      m.pipe(stack(soffit-.054),elbow,.034,0xd2cebf,5)
      m.pipe(elbow,q(len*.648,soffit+.015,-.296),.034,ceramic,5)
      m.pipe(q(len*.565,soffit-.038,-.307),q(len*.565,soffit,-.307),.119,white,8,true)
    }
    if(j===floors)continue
    if(n===1&&!j){
      // 07:11. The lower return alone is screened in champagne-coloured
      // sheet, with two folds and a dark insert on the road side.
      const gold=[0xc4b186,0xd1c298,0xcab98e,0xcdbf9b,0xb9aa82]
      for(let i=0;i<28;i++){
        const a=len*i/28,b=len*(i+1)/28
        const top=y+storey-.586
        panel(m,q,a,b,y+.049,top,-.051,gold[(i*7)%5])
        panel(m,q,a,a+.023,y+.049,top,-.031,0xdbd2b3)
        for(const h of [.778,1.696])panel(m,q,a,b,y+h,y+h+.022,-.027,0xa49575)
        if(i>=10&&i<13){
          panel(m,q,a,b,y+.046,y+.849,-.008,i===10?0x5e6468:0x444849)
          panel(m,q,a,b,y+.765,y+.778,.002,0x757b76)
        }
      }
    }else{
      ironwork(m,(u,h,d=0)=>q(u,h,d-.046),0,len,y,true)
      for(let i=0;i<16;i++)m.pipe(q(len*i/16,y+.91,-.04),q(len*(i+1)/16,y+.91,-.04),.035,iron,5)
      if(n===3&&!j)for(let i=15;i<21;i++){
        const a=len*i/24,b=len*(i+1)/24
        panel(m,q,a,b,y+.052,y+.769,-.019,0xd4ccb4)
        panel(m,q,a,a+.022,y+.052,y+.769,-.007,0xeee9d7)
      }
    }
  }
}

// The original generic stub has a second set of short, square projecting
// rails. Retire only those runs where endWall supplies the curved pieces.
// Index 0..163 (0..327 on Hall 3) holds the original double entrance doors.
const fitted=new WeakSet<T.BufferGeometry>()
const shells=[
  {name:'hsporch-694564807-0',size:33192,check:1127,rear:9795,
    omit:[[83,355],[363,779],[951,1127]]},
  {name:'hslake-694564808-0',size:42248,check:1720,rear:12752,
    omit:[[256,784],[792,1208],[1216,1536],[1544,1720]]},
  {name:'hslane-694564809-0',size:37806,check:1452,rear:10084,
    omit:[[408,768],[776,980],[988,1300],[1308,1452]]}
]
export function meshes(root:T.Group){
  root.traverse(o=>{
    const j=shells.findIndex(v=>v.name===o.name)
    if(j<0)return
    const g=(o as T.Mesh).geometry
    if(!g||fitted.has(g))return
    const pos=g.getAttribute('position'),color=g.getAttribute('color'),idx=g.index
    const {size,check,rear,omit}=shells[j]
    const [x,z]=ends[j].axis
    if(!idx||!pos||!color||pos.count!==size||Math.abs(pos.getX(check)-x)>.02||Math.abs(pos.getZ(check)-z)>.02)return
    const keep:number[]=[]
    for(let i=0;i<idx.count;i+=3){
      const a=idx.getX(i)
      if(omit.some(([from,to])=>a>=from&&a<to))continue
      if(j===0&&a>=1615&&a<rear){
        // Hall 1 alone used solid infills instead of the welded rails.
        // Keep the original slabs and the flat parapets at roof level.
        const r=Math.round(255*color.getX(a))
        if(r===216||r===233){
          const lo=pos.getY(a),hi=pos.getY(idx.getX(i+1)),last=pos.getY(idx.getX(i+2))
          const start=Math.min(lo,hi,last),height=Math.max(lo,hi,last)-start
          const band=(start-(r===216?2.1:2.66))/storey
          if(start<11.54&&Math.abs(band-Math.round(band))<.001&&
             Math.abs(height-(r===216?.56:.065))<.001)continue
        }
      }
      keep.push(a,idx.getX(i+1),idx.getX(i+2))
    }
    g.setIndex(keep)
    if(j===0){
      // The black fill was applied to the entire old basement. Change
      // the west end and the five low utility bays, leaving the sunken
      // bookshop, its lettering and the eastern shutters as fitted.
      for(const a of [75,355,779,1127,1615,3315,3807,5167,6023,7035,7627,7763,8639,9795,20691]){
        for(let i=a;i<a+4;i++)color.setXYZ(i,.724,.719,.665)
      }
      // Two recessed returns behind the west flight (07:18.5). Keep
      // the shop's back wall at 15511 and all of its glazing untouched.
      for(const a of [17967,20103])for(let i=a;i<a+4;i++)color.setXYZ(i,.39,.371,.338)
    }
    for(let i=check;i<rear;i++){
      const r=Math.round(color.getX(i)*255),b=Math.round(color.getZ(i)*255)
      if(r===164&&b===74)color.setXYZ(i,.563,.304,.269)
      if(r===105&&b===116)color.setXYZ(i,.539,.542,.495)
    }
    color.needsUpdate=true
    fitted.add(g)
  })
}

// West low bays below the first landing, along the actual wall edge of
// hsporch. Red service main and pale drain are just inside the front piers.
function bookBase(m:Lot){
  const {p,width}=frame([-1315.719,-260.476,-1326.594,-243.355])
  const gap=width/5
  for(let j=0;j<5;j++){
    const x=(j+.5)*gap
    for(let i=-6;i<=6;i++){
      const s=x+i*.113
      panel(m,p,s-.01,s+.01,-3.48,-2.178,.08,0x878984)
    }
    for(const h of [-3.03,-2.59])panel(m,p,x-.756,x+.756,h,h+.021,.092,0xa9a79d)
    panel(m,p,j*gap,(j+1)*gap,-4.52,-3.666,.014,0xa6a8a6)
    panel(m,p,j*gap,(j+1)*gap,-2.015,-1.718,.018,brick,106)
    const s=(j+1)*gap-.152
    strip(m,p,s-.134,s+.134,-4.574,-1.753,.023,.202,0xc9a190)
    panel(m,p,s-.136,s+.136,-4.557,-3.527,.209,0xbbbbb7)
    m.beam(p(s,-1.868,.016),p(s,-1.868,1.266),.188,.142,0xc3bfb6)
  }
  m.pipe(p(.224,-1.959,.526),p(width-.696,-1.959,.526),.082,0x8f2835,7,true)
  m.pipe(p(width-.696,-1.959,.526),p(width-.696,-4.627,.526),.085,0x9e2837,7)
  m.pipe(p(width-.696,-3.726,.506),p(width-.696,-3.726,.771),.062,0x475775,7,true)
  m.pipe(p(width-.439,-1.789,.234),p(width-.439,-4.59,.234),.058,0xebeae2,6)
  for(let i=0;i<4;i++)m.pipe(p(2+i*4,-1.956,.526),p(2+i*4,-1.719,.526),.026,0x776859,4)
  // A short vented utility leaf under the round landing, separate from
  // the two flights at the main glazed storefront around the corner.
  const a=width-1.151,b=width-.277
  panel(m,p,a,b,-4.245,-2.049,.109,0x5c5e5a)
  panel(m,p,a+.046,b-.049,-4.219,-2.114,.126,0xaaa89b)
  for(let k=0;k<16;k++)panel(m,p,a+.076,b-.078,-2.964+k*.042,-2.957+k*.042,.145,0x777870)
}
// Both passes round the same short post at the foot of the gold return.
// It sits in the grass, outside the paved flare and the bookshop walk.
function cornerPost(s:SurfaceData,m:Lot|undefined,place?:Place){
  const x=-1327.66,z=-236.85,h=s.height(x,z)
  const p=(y:number,d=0):P=>[x-.578*d,h+y,z-.816*d]
  if(!m){
    const wall:number[]=[]
    const ring=(i:number,y:number):P=>[x+.069*Math.sin(Math.PI*i/3),h+y,z+.069*Math.cos(Math.PI*i/3)]
    for(let i=0;i<6;i++){
      const a=ring(i,-.114),b=ring(i+1,-.114),c=ring(i+1,3.68),d=ring(i,3.68)
      wall.push(...a,...b,...c,...a,...c,...d)
    }
    place?.('hs2-dorm-post-wall',wall)
    return
  }
  m.pipe(p(-.114),p(1.123),.069,white,6,true)
  m.pipe(p(1.118),p(3.68),.043,0xd5d3c9,6,true)
  for(const y of [2.11,2.377,3.455])m.pipe(p(y),p(y+.046),.067,0x837267,6,true)
  m.pipe(p(3.5),p(3.5,.637),.031,0x969b96,5)
  m.pipe(p(3.491,.612),p(3.592,.612),.037,0xb7b8af,5)
  m.box(p(3.625,.627),.195,.109,.097,0xc8cbc6)
  m.box(p(2.236,-.144),.203,.336,.216,ceramic)
  const a=x+1.629,b=z+.562,ground=s.height(a,b)
  m.pipe([a,ground-.104,b],[a,ground+.729,b],.046,0x6e6555,5)
  for(let i=0;i<7;i++){
    const t=i*Math.PI/3,r=i===6?0:.349
    m.plant([a+r*Math.cos(t),ground+(i===6?.64:.477),b+r*Math.sin(t)],i===6?.789:.671,3)
  }
}
// 07:16–07:19. The short cycads sit on the lawn of hs-lakeside-yard-1,
// up to 75 cm above the terrain under it. The three contact centres and
// the edge stations below are sampled on that finished surface.
function bookLawn(m:Lot|undefined,place?:Place){
  const wall:number[]=[]
  for(const [x,y,z,h,dx,dz] of [
    [-1316.32,-4.259,-265.59,.934,.087,-.079],
    [-1314.79,-4.26,-267.93,.821,-.123,.074],
    [-1312.98,-4.25,-269,.785,.213,-.091]
  ]){
    const axis=(t:number):P=>[x+t*dx,y+t*h,z+t*dz]
    if(!m){
      const at=(j:number,t:number):P=>[x+t*dx+.153*Math.cos(j*Math.PI/3),y+t*h,z+t*dz+.153*Math.sin(j*Math.PI/3)]
      for(let i=0;i<6;i++){
        const a=at(i,-.118),b=at(i+1,-.118),c=at(i+1,1),d=at(i,1)
        wall.push(...a,...b,...c,...a,...c,...d)
      }
      continue
    }
    m.pipe(axis(-.118),axis(1.03),.153,0x53412e,8,true)
    for(let j=1;j<10;j++)m.pipe(axis(j/10),axis(j/10+.031),.165,0x67563f,7)
    for(let i=0;i<21;i++){
      const a=i*2.39996,u=Math.cos(a),v=Math.sin(a)
      const span=1.193-i*.017+.19*m.rand(),rise=.272+i*.016
      const point=(t:number,b:number):P=>[
        x+dx+u*span*t-v*b,
        y+h+rise*(2*t-t*t)-(.653-.021*i)*t*t*t-.411*Math.abs(b),
        z+dz+v*span*t+u*b]
      const leaf=[0x72834b,0x586d3c,0x848247,0x4a6835,0x6e8547][i%5]
      for(let j=0;j<10;j++){
        const t=j*.1,l=.014-.008*t
        m.quad(point(t,-l),point(t+.1,-l),point(t+.1,l),point(t,l),i%3?0x968659:0xab9568)
        for(const side of [-1,1]){
          const b=.136*side*Math.sin((t+.056)*Math.PI)
          m.quad(point(t,0),point(t+.1,0),point(t+.146,b*.67),point(t+.067,b*.77),leaf)
          for(const s of [.011,.043,.075])
            m.tri(point(t+s,0),point(t+s+.037,0),point(t+s+.131,b*1.18),s>.04?leaf:0x77844d)
        }
      }
    }
  }
  if(!m){place?.('hs2-dorm-cycads-wall',wall);return}
  const rim:P[]=[
    [-1325.561,-4.017,-253.832],[-1324.763,-4.086,-256.01],[-1323.894,-4.154,-258.071],
    [-1322.918,-4.19,-259.975],[-1321.927,-4.227,-261.88],[-1320.914,-4.263,-263.778],
    [-1320.399,-4.281,-264.72],[-1319.609,-4.285,-264.776],[-1319.143,-4.283,-265.118],
    [-1317.36,-4.276,-266.565],[-1315.666,-4.274,-268.108],[-1313.861,-4.273,-269.553],
    [-1312.925,-4.27,-270.242]
  ]
  for(let i=1;i<rim.length;i++){
    const [x,y,z]=rim[i-1],[a,h,b]=rim[i]
    const n=Math.ceil(Math.hypot(a-x,b-z)/.735)
    const q=(t:number):P=>[x+(a-x)*t/n,y+(h-y)*t/n-.007,z+(b-z)*t/n]
    for(let j=0;j<n;j++)m.beam(q(j),q(j+.989),.116,.066,j%2?0x888983:0x7d7f7d)
  }
}
export function build(s:SurfaceData,lot:(pivot:P,label:string)=>Lot|undefined,place?:Place){
  for(const end of ends){
    const m=lot(frame(end.axis).p(1,4),'华山 '+end.n+' 栋 · 西山墙与弧廊')
    if(m)m.finishKind=105
    if(end.n===1){
      cornerPost(s,m,place)
      bookLawn(m,place)
      firstApron(m,place)
    }
    if(end.n===3)thirdGallery(m,place)
    if(m){
      endWall(m,end)
      if(end.n===1)bookBase(m)
    }
    const center:P=end.n===1?[-1291,4,-258]:end.n===2?[-1215,4,-300]:[-1125,4,-304]
    const front=lot(center,'华山 '+end.n+' 栋 · 方砖路外廊')
    if(front)front.finishKind=105
    elevation(front,end,s,place)
    if(front&&end.n===3)serviceReturn(front)
    if(end.n!==2)terrace(s,end.n,front,place)
  }
  const bend=lot([-1055,-1,-292],'华山 3 栋 · 院灯和树岛')
  if(bend)bend.finishKind=105
  terrace(s,0,bend,place)
}

// Chains follow the edges between the lower wall quads of the three
// registered models. Negative bay counts describe the screened end bays.
// The joints of the two re-entrant wings have no opening (count 0).
type Segment=[x:number,z:number,bays:number]
const south:Record<Hall,Segment[]>={
  1:[[-1315.443,-238.038,4],[-1308.019,-249.844,1],[-1303.032,-251.915,3],
    [-1296.059,-258.848,2],[-1289.628,-263.71,2],[-1281.559,-267.863,1],
    [-1279.203,-269.569,0],[-1279.654,-271.729,-2],[-1272.138,-274.619,-2],[-1266.066,-275.339,0]],
  2:[[-1245.06,-290.318,-2],[-1239.981,-294.371,-2],[-1232.198,-298.336,0],
    [-1231.103,-296.442,2],[-1224.672,-299.321,2],[-1218.426,-301.57,1],
    [-1214.708,-302.024,3],[-1203.475,-303.552,1],[-1199.574,-303.918,0],
    [-1199.308,-306.985,-4],[-1184.449,-305.989,0]],
  3:[[-1157.032,-309.445,4],[-1140.648,-308.615,3],[-1129.527,-306.831,3],
    [-1118.294,-303.274,2],[-1111.72,-300.818,2],[-1104.306,-297.29,-2],
    [-1096.215,-293.798,0]]
}
// Actual door edges, not the centre of a repeated window module.
// No sill, vent, grille, post or fascia runs across the three openings.
const doorEdges:Axes[]=[
  [-1210.458,-302.511,-1207.545,-302.908],
  [-1150.314,-309.015,-1147.378,-308.866],
  [-1103.104,-296.629,-1100.613,-295.457]
]
// 10:42. Continuous level paving beneath the line of posts. The lawn
// falls away at the west end. Mitre the changes in wall direction and
// terminate the two runs separately at the recess before the gold bays.
function firstApron(m:Lot|undefined,place?:Place){
  const chain=south[1],level=ends[0].level,deck:number[]=[]
  const normal=chain.slice(0,-1).map(([x,z,bays],i)=>{
    const dx=chain[i+1][0]-x,dz=chain[i+1][1]-z,w=Math.hypot(dx,dz)
    return bays?[-dz/w,dx/w]:undefined
  })
  const edge=(i:number,d:number,y:number):P=>{
    const a=normal[i-1],b=normal[i]
    const [x,z]=chain[i]
    if(a&&b){
      const t=d/(1+a[0]*b[0]+a[1]*b[1])
      return [x+t*(a[0]+b[0]),y,z+t*(a[1]+b[1])]
    }
    const [u,v]=(a??b)!
    return [x+d*u,y,z+d*v]
  }
  for(let i=0;i<normal.length;i++){
    if(!normal[i])continue
    const a=edge(i,0,level),b=edge(i+1,0,level),c=edge(i+1,1.42,level),d=edge(i,1.42,level)
    if(!m){deck.push(...a,...b,...c,...a,...c,...d);continue}
    m.quad(a,b,c,d,0xcac8c0,110)
    m.quad(c,d,edge(i,1.42,-2.11),edge(i+1,1.42,-2.11),0xa3a39c,106)
    for(const j of [i,i+1])if(!normal[j-1]||!normal[j])
      m.quad(edge(j,0,level),edge(j,1.42,level),edge(j,1.42,-2.11),edge(j,0,-2.11),0xa3a39c,106)
  }
  if(!m)place?.('hs2-dorm-porch-deck',deck,true)
}
export function pavement(s:SurfaceData,x:number,z:number){
  if(x>=-1141.2&&x<=-1111.71&&z>=-308.62&&z<=-297.58)
    return s.levels(x,z).find(l=>l.id.startsWith('surface.hs2-dorm-gallery-deck'))?.y
  if(x< -1315.46||x> -1265.86||z< -275.36||z> -237.26)return
  return s.levels(x,z).find(l=>l.id.startsWith('surface.hs2-dorm-porch-deck'))?.y
}
// 11:09.5–11:17. The projecting rooms bridge a walk along the cycle
// bays. The mitred front edge is shared with the forecourt in hs2Inner.
// Both original double doors and their flights are outside this run.
function thirdGallery(m:Lot|undefined,place?:Place){
  const chain=south[3],y=ends[2].level
  const line=[[-1141.1945,-305.2086],[-1130.3253,-303.465],[-1119.4192,-300.0115],[-1112.9274,-297.5862]]
  const deck:number[]=[],wall:number[]=[]
  for(let i=0;i<3;i++){
    const [x,z]=line[i],[a,b]=line[i+1]
    const rear=(k:number,h:number):P=>[chain[k+1][0],h,chain[k+1][1]]
    const l=rear(i,y),r=rear(i+1,y),f:P=[a,y,b],g:P=[x,y,z]
    if(m){
      m.quad(l,r,f,g,0xb6b5a9,110)
      m.quad(g,f,[a,y-.84,b],[x,y-.84,z],shade,106)
      if(!i)m.quad(l,g,[x,y-.84,z],rear(i,y-.84),shade)
      if(i===2)m.quad(r,f,[a,y-.84,b],rear(i+1,y-.84),shade)
    }else deck.push(...l,...r,...f,...l,...f,...g)
    const {p,width:w}=frame([x,z,a,b])
    const pier=(u:number,v:number,back:number,depth:number,tower=false)=>{
      const foot=y-.32,head=y+(tower?10.07:2.785)
      if(m){
        strip(m,p,u,v,foot,head,back,depth,tower?brick:ceramic)
        panel(m,p,u,v,foot,y+.64,depth+.006,0x787974)
        for(const q of [u,v])
          m.quad(p(q-.005,foot,back),p(q-.005,foot,depth),p(q-.005,y+.64,depth),p(q-.005,y+.64,back),0x757771)
        if(tower){
          panel(m,p,u,v,y+.645,head,depth+.012,0xb4837d,106)
          strip(m,p,v-.147,v+.023,y+.64,head,depth-.115,depth+.041,white)
          m.pipe(p(u+.086,y+.036,depth+.089),p(u+.086,head-.04,depth+.089),.064,0x777473,6)
          m.beam(p(u,y+2.881,depth+.016),p(v,y+2.881,depth+.016),.029,.043,0x8b7370)
          strip(m,p,u-.038,v+.039,head,head+.123,back,depth+.117,white)
        }
      }else sides(wall,p,u,v,foot,head,back,depth)
    }
    const start=i===0?2.178:.015,count=i===0?2:i===1?3:2,gap=(w-start)/count
    if(i===0)pier(.084,start,-3.432,-.34,true)
    for(let k=0;k<count;k++){
      const u=start+gap*k
      pier(u,u+.282,-.827,-.491)
      if(!m)continue
      m.beam(p(u+.141,y+2.615,-3.407),p(u+.141,y+2.615,-.255),.283,.217,0xc6c1b7)
      m.pipe(p(u+.407,y+2.598,-1.974),p(u+.407,y+2.598,-.799),.039,0xadaaa3,5)
      m.beam(p(u+.518,y+2.644,-.939),p(u+1.693,y+2.644,-.939),.118,.077,0xdad9d0)
    }
    if(i===2)pier(w-.294,w,-.827,-.491)
    if(m)overhang(m,p,start,w,count,y,i)
  }
  if(!m){
    place?.('hs2-dorm-gallery-deck',deck,true)
    if(wall.length)place?.('hs2-dorm-gallery-wall',wall)
  }
}
function overhang(m:Lot,p:Wall,a:number,b:number,n:number,y:number,index:number){
  const gap=(b-a)/n
  const front:Wall=(u,h,d=0)=>{
    const t=(u-a)/(b-a)
    return p(u,h,d-.274+.339*4*t*(1-t))
  }
  for(let floor=1;floor<=3;floor++){
    const at=y+storey*floor
    for(let j=0;j<12;j++){
      const u=a+(b-a)*j/12,v=a+(b-a)*(j+1)/12
      panel(m,front,u,v,at-.422,at+.06,0,white)
      panel(m,front,u,v,at-.353,at-.307,.012,0xb6b3a8)
      panel(m,front,u,v,at-.316,at-.267,.017,ceramic)
      const bottom=at-.422
      m.quad(front(u,bottom),front(v,bottom),p(v,bottom,-2.389),p(u,bottom,-2.389),0x827d70)
      m.quad(front(u,at+.058),front(v,at+.058),p(v,at+.058,-2.279),p(u,at+.058,-2.279),0xaba698)
      if(floor===3)panel(m,front,u,v,at+.048,at+.826,-.039,ceramic)
    }
    for(const u of [a,b]){
      const from=-.422
      m.quad(p(u,at+from,-2.387),front(u,at+from),front(u,at+.052),p(u,at+.052,-2.387),white)
      if(floor!==3&&index===2&&u===b)
        m.quad(p(b,at+.049,-1.755),p(b,at+.049,-.277),p(b,at+2.755,-.277),p(b,at+2.755,-1.755),0xb98780,106)
    }
    if(floor===3)continue
    panel(m,p,a,b,at+.023,at+2.77,-1.735,0x966962,106)
    ironwork(m,(u,h,d=0)=>front(u,h,d-.047),a+.007,b-.007,at,false)
    for(let k=0;k<n;k++){
      const l=a+k*gap,r=l+gap
      strip(m,p,l,l+.221,at+.033,at+2.798,-.589,-.246,ceramic)
      panel(m,p,l+.332,r-.315,at+.074,at+2.566,-1.696,0x4b4d4a)
      panel(m,p,l+.403,r-.386,at+.13,at+2.48,-1.68,0x22343c)
      panel(m,p,l+1.21,l+1.255,at+.095,at+2.528,-1.675,0x928e83)
      panel(m,p,l+.361,r-.349,at+1.999,at+2.041,-1.654,0xa6a495)
      dryingRail(m,p,l+.454,r-.34,at,-.739,17*index+5*k+floor)
      const pos=(l+.489-a)/(b-a),d=.159+1.356*pos*(1-pos)
      condenser(m,p,l+.489,at+.744,d,true)
      if((k+floor+index)%4!==2)condenser(m,p,l+.489,at+1.496,d,false)
      m.pipe(p(l+.098,at+.044,-.202),p(l+.098,at+2.753,-.202),.035,shade,5)
    }
  }
}
// Grade only the narrow bed at the feet of the columns. The older
// bank ran higher than the sill in front of the first units of Hall 2.
// The three entrance aprons and their stairs belong to the lane.
const beds=ends.slice(1).map(({n,level})=>{
  const chain=south[n]
  const edges=chain.slice(0,-1).map(([a,b],i)=>{
    const dx=chain[i+1][0]-a,dz=chain[i+1][1]-b
    return {a,b,dx,dz,ratio:1/(dx*dx+dz*dz)}
  })
  return {edges,y:level-.191}
})
const landings=doorEdges.map(axis=>{
  const {p,width}=frame(axis)
  return p(width/2,0,1.46)
})
// 10:54.5 / 11:09.5. The verge falls away below the ends of the
// galleries. Ease it back up towards the first column and the alley.
function westBank(x:number,z:number,old:number){
  const end=x< -1200?ends[1]:ends[2]
  const [a,b,c,d]=end.axis
  const dx=c-a,dz=d-b,w=Math.hypot(dx,dz)
  const s=((x-a)*dx+(z-b)*dz)/w,t=((z-b)*dx-(x-a)*dz)/w
  if(s< -end.span-2||s>w+.22||t< -2.4||t>7.56)return old
  const smooth=(v:number)=>v<=0?0:v>=1?1:v*v*(3-2*v)
  const reach=smooth((s+end.span+2)/2.25)*smooth((w+.22-s)/3.75)*
    smooth((t+2.4)/2.35)*smooth((7.56-t)/4.23)
  const bed=end.level-1.87+.069*Math.max(0,s)+.041*Math.max(0,t)
  return old+reach*Math.min(0,bed-old)
}
export function grade(x:number,z:number,old:number){
  // At the small return between the last pair of wings a terrain vertex
  // crossed the floor by 7 mm. Drop the soil locally, keeping the doors
  // and the entire walk on their common level.
  if(x> -1283&&x< -1269&&z> -276&&z< -265.4){
    const t=Math.min(1,(x+1283)/2.27,(-1269-x)/2.79,(z+276)/2.19,(-265.4-z)/2.58)
    return old+t*t*(3-2*t)*Math.min(0,-1.156-old)
  }
  if(x> -1262&&x< -1244&&z> -303&&z< -284||
     x> -1169&&x< -1154&&z> -324&&z< -306)old=westBank(x,z,old)
  if(x< -1249.06||x> -1092.21||z< -313.45||z> -286.31)return old
  if(x> -1180.44&&x< -1161.04)return old
  const {edges,y}=beds[x< -1170?0:1]
  if(old<=y)return old
  const gallery=x> -1144&&x< -1109&&z< -296.4&&z> -310
  const w=gallery?Math.min(1,(x+1144)/2.21,(-1109-x)/1.92,(z+310)/1.4,(-296.4-z)/1.04):0
  const reach=4+2.13*w*w*(3-2*w)
  let r2=reach*reach
  for(const {a,b,dx,dz,ratio} of edges){
    const u=x-a,v=z-b,t=Math.max(0,Math.min(1,(u*dx+v*dz)*ratio))
    r2=Math.min(r2,(u-t*dx)**2+(v-t*dz)**2)
  }
  if(r2===reach*reach)return old
  for(const [a,,b] of landings)if((x-a)**2+(z-b)**2<13.69)return old
  const t=Math.min(1,(reach-Math.sqrt(r2))/1.741)
  return old+(y-old)*t*t*(3-2*t)
}
// Existing trunks inside the shifted galleries or at the two stair
// heads. Keep the palms by the three gables. Tall shade trees line the
// stone wall opposite the rooms, with gaps for steps and the bike shed.
// The optional root offsets account for the soil cap on the right bank.
const moves=[
  [-1299.2,-252.6,-1297.5,-233.75,4.62,11.55,0,.078],
  [-1289,-262.5,-1322.49,-235.92,2.13,8.16,5,.058],
  [-1279.35,-268.47,-1280.36,-246.83,5.27,12.79,0,.041],
  [-1258.45,-295.48,-1260.13,-295.01,4.25,10.47,1,-.056],
  [-1254.9,-282.3,-1257.92,-283.5,2.92,5.65,5,-.044],
  [-1250.44,-293.49,-1260.04,-288.41,2.25,4.83,5,-.062],
  [-1225.4,-296.2,-1226.5,-274.99,5.29,9.43,1,.059],
  [-1196.58,-306.49,-1192.5,-284.74,4.34,10.34,1,.075],
  [-1167.7,-311.4,-1174.22,-306.04,2.5,4.1,5,-.052],
  [-1135.9,-307,-1161.23,-285.17,5.7,12.57,1,.028],
  [-1120.72,-301.19,-1169.01,-285.56,7.36,15.39,1,.086],
  [-1112.72,-298.59,-1097.5,-278.78,5.12,13.03,1,.073],
  [-1106.9,-295.02,-1087.76,-279.06,4.42,11.84,0,.055]
]
export function tree(x:number,z:number):[number,number,number,number,number,number]|undefined{
  if(x< -1300||x> -1106||z< -312||z> -252)return
  for(const [a,b,u,v,r,h,kind,root] of moves)
    if(Math.abs(x-a)<.025&&Math.abs(z-b)<.025)return [u,v,r,h,kind,root]
}
// The whitewashed lower trunks are on the stone-wall side of the lane,
// not on the palms beneath the gables. Measure from the exposed soil,
// which is higher than the root datum on the raised bank.
export function paint(s:SurfaceData,heights:Map<number,number>){
  if(!s.west?.court)return
  const t=s.trees
  // The two mature trunks in the reverse view of the island. No. 12141
  // by the blue parking rank already has its own treatment in hs2Bays.
  for(const [id,x,z,h] of [[4550,-1048,-270.6,1.09],[4552,-1052.5,-291.3,1.442]])
    if(Math.hypot(t[id*6]-x,t[id*6+2]-z)<.025)heights.set(id,h)
  for(const id of [11864,4285,8353,11863,11865,222,221,264,8402,8401,11910,8403,8447,
                    11962,11964,4391,12075,4439,8478,370,4438,8531,422,8530,421,12076]){
    const i=id*6,x=t[i],z=t[i+2]
    if(i+5>=t.length||x< -1314||x> -1086||z< -287||z> -227||t[i+5]===5)continue
    const soil=s.levels(x,z).find(l=>l.id.startsWith('surface.hs2-inner-walk'))
    if(soil)heights.set(id,1.131+.031*(id%5)+Math.max(0,soil.y-t[i+1]))
  }
}
function doorTrim(m:Lot,axis:Axes,y:number){
  const {p,width:w}=frame(axis)
  for(const x of [-.057,w+.057]){
    strip(m,p,x-.05,x+.05,y-.071,y+2.77,-.09,.251,white)
    panel(m,p,x-.05,x+.05,y-.071,y+.55,.261,0x948f86)
  }
  strip(m,p,-.13,w+.13,y+2.712,y+2.811,-.031,.372,ceramic)
  panel(m,p,-.12,w+.12,y+2.728,y+2.763,.376,shade)
  m.beam(p(.912,y+2.641,.216),p(w-.912,y+2.641,.216),.121,.068,0xd1d0c3)
}
// Stacked condensers on the paired room piers. The louvres are separate
// from the circular fan guard so both read in a shallow approach view.
function condenser(m:Lot,p:Wall,x:number,y:number,d:number,detail:boolean){
  const color=detail?0xe3e2db:0xd4d3cc
  strip(m,p,x-.412,x+.412,y-.315,y+.315,d-.346,d,color)
  panel(m,p,x-.395,x+.394,y-.298,y+.299,d+.007,color)
  const fan=(i:number,r:number)=>p(x+.07+r*Math.cos(i*Math.PI/6),y+r*Math.sin(i*Math.PI/6),d+.014)
  for(let k=0;k<12;k++)m.tri(fan(k,.247),fan(k+1,.247),fan(k,0),0x596363)
  panel(m,p,x-.101,x+.24,y-.028,y+.027,d+.022,0x969b98)
  panel(m,p,x+.048,x+.091,y-.166,y+.17,d+.024,0x8e9591)
  panel(m,p,x-.356,x-.23,y+.156,y+.239,d+.013,0x688388)
  if(detail){
    for(let i=-3;i<=3;i++){
      const z=i*.061,r=Math.sqrt(.059-z*z)
      panel(m,p,x+.07-r,x+.07+r,y+z,y+z+.009,d+.027,0xb4b8b4)
    }
    const edge:Wall=(s,h,t=0)=>p(x-.421-t,h,d-s)
    panel(m,edge,.018,.327,y-.249,y+.254,0,0x505858)
    for(let i=0;i<7;i++)panel(m,edge,.024,.327,y-.224+i*.071,y-.205+i*.071,.004,0xcacbc3)
  }
  for(const u of [x-.29,x+.29]){
    const side:Wall=(s,h,t=0)=>p(u+t,h,d-s)
    if(detail)m.beam(p(u,y-.34,d-.554),p(u,y-.34,d+.019),.048,.048,0x756e65)
    else panel(m,side,-.019,.554,y-.364,y-.316,0,0x756e65)
    stroke(m,side,.551,y-.65,.091,y-.349,.034,0x73685b)
  }
}
// Only upper rooms. The short, shaded rows hanging behind the rails are
// visible between pairs of condensers at 10:42 and 11:17.
function dryingRail(m:Lot,p:Wall,a:number,b:number,y:number,d:number,seed:number){
  if(seed%5===0)return
  const fabrics=[0xc4c0af,0x41404a,0xddd9c8,0x524440,0x53626a,0x7c5757,0x938a76,0x2c343f]
  const top=y+2.413,count=2+(seed%3)
  m.pipe(p(a,top,d),p(b,top,d),.016,0xafa99d,4)
  for(const u of [a,b])m.pipe(p(u,top,d),p(u,y+2.781,d),.013,shade,3)
  for(let i=0;i<count;i++){
    const x=a+.253+(b-a-.506)*(i+.129*(seed%3))/count
    const c=fabrics[(seed+i*3)%fabrics.length],w=.134+.05*((seed+i)%3)
    const h=top-.685-.099*((seed+i*3)%5),e=d+.051*(1-i%3)
    m.quad(p(x-.079,top,d),p(x+.082,top,d),p(x+w,top-.151,e),p(x-w,top-.151,e),c)
    m.quad(p(x-w,top-.151,e),p(x,top-.151,e+.037),p(x+.028,h,e+.084),p(x-w-.034,h+.029,e),c)
    m.quad(p(x,top-.151,e+.037),p(x+w,top-.151,e),p(x+w-.012,h-.053,e-.016),p(x+.028,h,e+.084),c)
  }
}
function windows(m:Lot,p:Wall,end:End,index:number,count:number,w:number,front:Wall){
  const {n,level:y}=end,gap=w/Math.abs(count)
  const door=index===6&&n===2?0:index===0&&n===3?1:index===5&&n===3?2:-1
  if(door>=0)doorTrim(m,doorEdges[door],y)
  if(n===3&&index===0){
    // 11:11.5. A pair of bowed screens runs from the numbered corner
    // to the west side of the door. Three low condensers face the turf.
    const screen:Wall=(u,h,d=0)=>{
      const t=(u/3.147)%1
      return p(u,h,d+1.195+.134*4*t*(1-t))
    }
    for(let i=0;i<20;i++){
      const a=.167+i*.302,b=a+.302
      panel(m,screen,a,b,y+1.742,y+2.751,0,i%2?0xbeb18c:0xc1b58e)
      panel(m,screen,a,a+.022,y+1.742,y+2.751,.014,0xd4c9ab)
      for(const u of [a,a+.151])panel(m,screen,u,u+.018,y+.186,y+1.742,-.054,0x898578)
      for(const h of [.18,.392,.656,.91,1.735])panel(m,screen,a,b,y+h,y+h+.032,-.016,0x99978f)
    }
    for(const at of [1.094,2.706,4.788])condenser(m,p,at,y+.477,1.73,true)
  }
  for(let k=0;k<Math.abs(count);k++){
    if(door===0&&k===1||door===1&&(k===1||k===2)||door===2&&k===0)continue
    const left=k*gap,right=left+gap,mid=(left+right)/2
    const a=n===1?mid-.312:mid-1.122,b=n===1?mid+Math.min(gap*.39,1.372):mid+1.122
    const d=n!==3||index<2?.084:index===5?.394:.157
    const bottom=y+.823,top=y+2.555
    if(n===1){
      // Each small leaf on Hall 1 occupies the first third of its bay.
      // Keep the dark glazing and handle of the authored door.
      const x=mid-Math.min(1.56,gap*.44)*.889
      for(const u of [x-.046,a-.087])panel(m,p,u,u+.038,y+.09,y+2.504,d,0xc1bcb0)
      panel(m,p,x-.046,a-.049,y+2.428,y+2.498,d,0xb8b6af)
      if(index===0&&(k===0||k===2))condenser(m,p,right-.64,y+.452,.596,true)
    }
    strip(m,p,a-.055,b+.055,bottom-.126,bottom-.04,d-.043,d+.084,0xb6b5ad)
    for(const h of [bottom,bottom+.67,top-.431,top])panel(m,p,a,b,h,h+.027,d+.054,0x929389)
    for(let u=a;u<b-.01;u+=.124)panel(m,p,u,u+.017,bottom,top,d+.063,0xb1b0a6)
    panel(m,p,n===1?a-.062:left+.079,right-.079,y-.372,y+.629,d-.018,n===3&&index>0&&index<4?0x686964:0x969b97)
    if(count<0){
      // Low gold sunshade at the outer edge. The grille below stays
      // open so the original window and surrounding frame remain visible.
      const u=n===1?a-.052:left+.112,v=right-.125
      for(let h=0;h<6;h++){
        const s=u+(v-u)*h/6,t=u+(v-u)*(h+1)/6
        panel(m,front,s,t,y+1.855,y+2.719,-.142,h%2?0xc2b38c:0xbeb18a)
        panel(m,front,s,s+.021,y+1.855,y+2.719,-.132,0xd4c8a7)
      }
      for(let l=u;l<v;l+=.147)panel(m,front,l,l+.017,y+.235,y+1.856,-.152,0x7d7b6f)
      for(const h of [.208,.416,.714,1.07])panel(m,front,u,v,y+h,y+h+.033,-.13,0xa39e93)
      if(k===Math.abs(count)-1)condenser(m,p,v-(n===3?2.237:.515),y+.457,1.801,true)
    }
  }
}
function elevation(m:Lot|undefined,end:End,s:SurfaceData,place?:Place){
  const {n,level,floors}=end,chain=south[n],wall:number[]=[]
  for(let i=0;i+1<chain.length;i++){
    const [x,z,count]=chain[i],[a,b]=chain[i+1]
    if(!count)continue
    const {p,width:w}=frame([x,z,a,b]),bays=Math.abs(count),gap=w/bays
    const waves=Math.ceil(bays/2)
    const inset=n===3&&i>=2?.047*(i-1):0
    const front:Wall=(u,y,d=0)=>{
      const t=(u/w*waves)%1
      return p(u,y,d+1.351+inset+(.185+inset*.23)*4*t*(1-t))
    }
    if(m)windows(m,p,end,i,count,w,front)
    if(n===3&&i>0&&i<4)continue
    const centerDoor=n===3&&i===0
    for(let j=0;j<bays;j++){
      if(centerDoor&&j===2)continue
      const u=j*gap+.112
      const [xx,,zz]=p(u,0,1.151),foot=Math.min(s.height(xx,zz)-.12,level-.14)
      if(!m){
        sides(wall,p,u-.112,u+.112,foot,level+2.86,1.032,1.308)
        continue
      }
      strip(m,p,u-.112,u+.112,foot,level+2.86,1.032,1.308,white)
      panel(m,p,u-.115,u+.115,foot,level+.602,1.316,0x999c97)
      if(j%2===0){
        m.pipe(p(u-.065,foot,.171),p(u-.065,level+2.704,.171),.046,0xd9d5c8,6)
        m.pipe(p(u-.065,level+2.631,.162),p(u-.065,level+2.631,1.226),.042,0xc4bfb2,5)
      }
    }
    if(!m)continue
    for(let j=1;j<=floors;j++){
      const y=level+j*storey
      const nSeg=waves*6
      for(let k=0;k<nSeg;k++){
        const l=w*k/nSeg,r=w*(k+1)/nSeg
        panel(m,front,l,r,y-.415,y-.095,0,white)
        panel(m,front,l,r,y-.102,y+.067,.009,ceramic)
        panel(m,front,l,r,y+.054,y+.074,.013,0x9c9a94)
        m.quad(front(l,y-.416),front(r,y-.416),p(r,y-.416,1.123),p(l,y-.416,1.123),shade)
        m.quad(front(l,y+.074),front(r,y+.074),p(r,y+.074,1.232),p(l,y+.074,1.232),0xd2cec0)
      }
      if(j===floors)continue
      if(n===1)ironwork(m,(u,h,d=0)=>front(u,h,d-.03),.013,w-.018,y,true)
      for(let k=0;k<bays;k++)if((i+k+j)%3!==0)
        dryingRail(m,p,k*gap+.421,(k+1)*gap-.328,y,.953,19*n+7*i+5*j+3*k)
      for(let k=0;k<bays;k+=2){
        const u=Math.min(w-.49,gap*k+.493)
        strip(m,p,u-.473,u-.231,y+.052,y+2.798,1.055,1.378,white)
        const d=1.825+inset
        condenser(m,p,u,y+.73,d,j<=2)
        if((i+k+j)%3!==1)condenser(m,p,u,y+1.473,d,j===1)
        m.pipe(p(u-.373,y+.081,1.381),p(u-.373,y+2.753,1.381),.026,0xa8a59a,4)
      }
    }
  }
  if(wall.length)place?.('hs2-dorm-piers-'+n+'-wall',wall)
}

// 11:19–11:21. The low plant room already belongs to the lakeside model.
// These are its two rear corners (a = -1.082 / -7.414, b = -6.054).
// Leave the existing double doors on the opposite return and cap intact.
function serviceReturn(m:Lot){
  const {p,width:w}=frame([-1090.92,-299.277,-1086.012,-295.276])
  const base=-.854,roof=3.218
  panel(m,p,.06,w-.106,base-.823,roof-.746,.017,0xb88c82,106)
  for(let h=base-.653;h<roof-.75;h+=.126)
    panel(m,p,.067,w-.108,h,h+.012,.026,0x906e69)
  panel(m,p,.06,w-.114,roof-.75,roof-.626,.025,ceramic)
  panel(m,p,.065,w-.116,roof-.626,roof-.241,.023,0x657174)
  for(let h=roof-.56;h<roof-.25;h+=.085)
    panel(m,p,.073,w-.117,h,h+.013,.035,0x495355)
  const edge=1.714
  strip(m,p,.187,edge,base+.043,base+2.694,.04,.14,0xbabbb3)
  for(const side of [.224,.944]){
    panel(m,p,side,side+.684,base+.115,base+2.624,.149,0x93958b)
    for(const bottom of [.166,1.314,2.265]){
      const height=bottom>2?.252:.762
      panel(m,p,side+.047,side+.638,base+bottom,base+bottom+height,.16,0x595f58)
      for(let y=bottom+.038;y<bottom+height;y+=.055)
        panel(m,p,side+.043,side+.639,base+y,base+y+.03,.171,0xa3a59a)
    }
    panel(m,p,side+.13,side+.53,base+1.032,base+1.195,.163,0x546875)
  }
  strip(m,p,.081,1.959,base+2.741,base+2.798,.037,.776,0x717774)
  for(const x of [.205,1.578]){
    m.pipe(p(x,base+2.707,.15),p(x,base+2.706,.671),.027,0x77776f,5)
    m.pipe(p(x,base+2.698,.67),p(x,base+2.425,.16),.017,0x6e706b,4)
  }
  // Frosted screen above the recess. All mullions terminate on the
  // pale coping of the original flat roof.
  strip(m,p,.008,2.645,roof+.285,roof+2.721,-.184,-.097,0xd9d9c8)
  for(let i=0;i<=3;i++){
    strip(m,p,i*.872,i*.872+.041,roof+.268,roof+2.745,-.112,-.066,iron)
    strip(m,p,.004,2.657,roof+.264+i*.811,roof+.304+i*.811,-.091,-.051,iron)
  }
}

// 10:42 and 11:11.5. Extra sections of handrail between the runs in
// hs2Inner.bank. These are points on its tile cap at the original two
// wall heights. Both interruptions are the full openings of the flights.
type Verge=0|1|3
const runs:Record<1|3,[number,number][][]>={
  1:[
    [[-1282.35,-244.13],[-1280,-245.79],[-1277.5,-247.519],[-1275,-249.202],[-1272.66,-250.73]]
  ],
  3:[
    [[-1135.875,-280.154],[-1134,-279.874],[-1132.88,-279.7]],
    [[-1128.88,-278.972],[-1127.125,-278.566],[-1125.875,-278.271]]
  ]
}
function rail(m:Lot|undefined,wall:number[],n:1|3){
  const y=n===1?1.62:1.774
  for(const row of runs[n]){
    for(let j=1;j<row.length;j++){
      const {p,width:w}=frame([...row[j-1],...row[j]])
      if(!m){
        const a=p(0,y-.025),b=p(w,y-.025),c=p(w,y+.949),d=p(0,y+.949)
        wall.push(...a,...b,...c,...a,...c,...d)
        continue
      }
      for(const h of [.06,.801,.939])m.beam(p(0,y+h),p(w,y+h),.038,.042,0xd4d8d5)
      const k=Math.ceil(w/.121)
      for(let i=j===1?0:1;i<=k;i++){
        const a=i*w/k,b=i===0||i===k
        m.pipe(p(a,y-.018),p(a,y+(b?.94:.809)),b?.023:.011,b?0xc4c5c2:0xd2d5cf,5)
      }
    }
  }
}

// The lower palm is on the existing stone revetment, which is well above
// the lake-bed raster. The next three fixed heights are on hs2Inner's
// sloping tree strip. All other stems and low plants use the dry ground.
type Stem=[part:Verge,x:number,z:number,radius:number,h:number,code:number,wash:number,grade?:number]
const stems:Stem[]=[
  [0,-1064.43,-298.2,2.64,10.73,5,0,-1.748],
  [1,-1286.91,-242.51,5.19,12.9,1,1.12,-.57],
  [1,-1276.51,-249.79,5.37,13.38,0,1.19,-.497],
  [3,-1134.78,-281.72,2.38,6.66,5,1.07,-.298],
  // 11:30. Narrow trees in the hollow, then the line across the slope.
  [0,-1057.43,-304.62,2.19,10.48,4,0],
  [0,-1054.22,-307.72,2.37,11.21,4,0],
  [0,-1050.91,-306.14,3.68,9.82,0,1.18],
  [0,-1055.26,-299.03,3.28,11.29,0,1.29],
  [0,-1051.36,-299.8,4.21,10.37,1,1.14],
  [0,-1051.94,-295.44,3.27,10.86,0,1.11],
  // 11:34. Leave the 9 plate visible between the thinner trunks.
  [0,-1044.38,-280.53,3.76,10.65,0,1.11],
  [0,-1046.72,-276.19,4.03,11.35,0,1.04]
]
function root(s:SurfaceData,[part,x,z,,,code,,grade]:Stem):P{
  const tile=part!==0&&grade!==undefined?
    s.levels(x,z).find(h=>h.id.startsWith('surface.hs2-inner-walk')):undefined
  const y=tile?.y??grade??s.height(x,z)
  const embed=part===0&&code===5?.221:y< -1.5?.146:.071
  return [x,y-embed,z]
}
export function crowns(s:SurfaceData,trees:{p:P;radius:number;h:number;code:number;white:number}[]){
  for(const stem of stems){
    const [,,,radius,h,code,white]=stem
    trees.push({p:root(s,stem),radius,h,code,white})
  }
}

// The clipped hedge stands up behind the low planting in cornerBins.
// The second, much smaller clump is visible behind the bikes at 11:34.
function shrubs(s:SurfaceData,m:Lot){
  for(const [x,z,w,h] of [[-1056.78,-293.89,1.06,1.22],[-1055.15,-293.81,1.09,1.12],
      [-1053.67,-293.1,1.03,1.21],[-1038.32,-280.42,.736,.914]]){
    const y=s.height(x,z)
    const p=(a:number,r:number,b:number):P=>[x+w*r*Math.cos(a),y+h*b,z+w*.77*r*Math.sin(a)]
    for(let i=0;i<5;i++)m.pipe(p(0,0,-.09),p(i*2.4,.48,.57),.04,0x554537,5)
    for(let j=0;j<31;j++){
      const a=j*2.39996,r=.82*Math.sqrt(j/31)
      m.plant(p(a,r,.71-.32*r*r-.085*m.rand()),(.46+.21*m.rand())*h,3)
      if(j>17)m.plant(p(a,r,.09),h*(.53+.15*m.rand()),2)
    }
  }
  // Low tufts on exposed soil, behind the footpath and clear of its turn.
  for(let i=0;i<224;i++){
    const x=-1056.71+6.1*m.rand(),z=-302.34+8.2*m.rand()
    if(s.isWet(x,z)||m.rand()<.27)continue
    m.plant([x,s.height(x,z)-.038,z],.128+m.rand()*.215,i%4?5:2)
  }
}

// Back edge of the lake footpath in the same view. The modest upstand
// rests directly on strip[6] in huashanLakeWalk, ending before the lamp.
function islandRim(m:Lot){
  const rim:P[]=[[-1067.011,-.897,-299.927],[-1066.326,-.847,-299.159],
    [-1065.691,-.804,-298.352],[-1065.056,-.764,-297.544],[-1064.422,-.729,-296.736],
    [-1063.787,-.701,-295.928],[-1063.172,-.676,-295.105],[-1062.557,-.654,-294.282]]
  for(let i=1;i<rim.length;i++){
    const [x,y,z]=rim[i-1],[u,v,w]=rim[i]
    const p=(t:number):P=>[x+(u-x)*t,y+(v-y)*t+.029,z+(w-z)*t]
    for(const t of [0,.5])m.beam(p(t),p(t+.495),.124,.109,i%2?0xbcbab0:0xb1b0a9)
  }
}

function terrace(s:SurfaceData,n:Verge,m:Lot|undefined,place?:Place){
  const wall:number[]=[]
  if(n)rail(m,wall,n)
  if(!m){
    for(const stem of stems){
      if(stem[0]!==n)continue
      const [x,y,z]=root(s,stem)
      const r=stem[5]===5?.126:stem[3]*.037
      const {p}=frame([x,z,x+1,z])
      sides(wall,p,-r,r,y-.325,y+3.052,-r,r)
    }
    place?.('hs2-dorm-verge-'+n+'-wall',wall)
  }else if(n===0){
    shrubs(s,m)
    islandRim(m)
  }
}
