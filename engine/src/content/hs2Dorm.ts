// SPDX-License-Identifier: MIT
// West ends and south elevations facing the tiled lane, 07:09–07:15,
// 10:36–11:34. Coordinates below are after the lakeside relocation.
// The lower shop apron and both sets of entrance treads stay in that layer.
import type * as T from 'three'
import type {Lot} from '../view/xiyuanWest'
import type {Point as P} from './xiyuanWest'
import type {ContactPage,SurfaceData} from './surface'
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
// W11G. The three arcades and their facing sit 98 cm above the
// original rear threshold. The original doors and stairs remain in
// that lower frame. The lane meets the gallery at -1.044 m.
const thirdAxis:Axes=[-1155.51,-315.331,-1155.51,-307.875]
const thirdLevel=-.924,thirdPitch=3.274
const thirdLift=.98,thirdDeck=-1.044
const liftedThird=(p:Wall):Wall=>(u,h,d)=>p(u,h+thirdLift,d)
const westCorners=[
  [-1160.13,-319.79,-1158.384,-319.022],
  [-1160.85,-318.59,-1157.458,-317.817],
  [-1160.49,-317.05,-1156.403,-316.514],
  [-1158.936,-316.223,thirdAxis[0],thirdAxis[1]],
  [-1157.032,-309.445,-1155.45,-309.365]
]
function thirdCorner(x:number,z:number){
  if(x> -1156.99||x< -1160.89||z> -309.41||z< -319.82)return
  return westCorners.find(([a,b])=>Math.abs(a-x)<.024&&Math.abs(b-z)<.024)
}
export function thirdWallContacts(edges:Map<ContactPage,Float32Array>){
  for(const [row,p] of edges){
    if(!row.kind.endsWith('-694564809')&&!['wall-ground','wall-walls','floor','building','footing','wall-site'].includes(row.kind))continue
    for(let i=0;i<p.length;i+=3){
      const point=thirdCorner(p[i],p[i+2])
      if(point){p[i]=point[2];p[i+2]=point[3]}
    }
  }
}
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
// F0857–61 and F1270–77. One's tiled end closes over the last
// gallery pier. Its surveyed axis ends at the inner wall instead.
const firstReturn=1.42
function endWall(m:Lot,end:End){
  const {axis,n,span,depth,join}=end,{p:baseWall,width:core}=frame(n===3?thirdAxis:axis)
  const width=n===1?core+firstReturn:core
  const p=n===3?liftedThird(baseWall):baseWall
  const pitch=n===3?thirdPitch:storey,level=n===3?thirdLevel:end.level
  // At 11:06.5 the west return has four full bays below the blue-grey
  // parapet. The smaller block above it is set back from this wall.
  const floors=n===3?4:end.floors
  const upper=level+floors*pitch
  // Tiled west gable, set just forward of the old 41 cm string course.
  // The bottom of this facing follows the exposed foundation only.
  const bottom=n===1?-4.12:n===2?-3.86:-4.32-thirdLift
  strip(m,p,0,width,bottom,upper+.75,.005,.433,ceramic)
  for(let j=0;j<floors;j++){
    const y=level+pitch*j,lo=y+.056,hi=y+2.459
    panel(m,p,.087,width-.305,lo,hi,.442,brick)
    // The rectified lower panel at One has 138 narrow tiles across
    // its 26 rows. Keep the joints inside the two white borders.
    const step=n===1?(width-.392)/138:.091
    for(let u=n===1?.087+step:.166;u<width-.31;u+=step)panel(m,p,u,u+.006,lo,hi,.448,0x9f7875)
    for(let k=1;k<26;k++)panel(m,p,.087,width-.305,lo+k*.092,lo+k*.092+.006,.452,0xab827c)
    panel(m,p,0,width,hi,hi+.032,.451,0xc1bdb3)
  }
  if(n!==1)panel(m,p,.09,width-.306,bottom,level-.635,.444,brick,106)
  numberPlate(m,p,n,width*(n===2?.418:n===3?.459:.51),level+(n===1?2.785:n===2?3.565:2.154))
  if(n===3){
    // Continue the tiled end wall round to the existing set-back face
    // (21592 / 28041). All additions close against the horizontal roof.
    const y=upper-pitch,lo=7.41
    const a:P=[-1155.45,lo+thirdLift,-309.365],b:P=[-1151.41,lo+thirdLift,-321.72]
    m.solid([p(-1.22,lo,.012),p(5.954,lo,.012),a,b],upper-lo,0xbb8a80)
    m.solid([p(-1.22,lo,.012),p(.008,lo,.012),p(-1.22,lo,1.265),p(-1.24,lo,1.265)],upper-lo-.605,0xb78075)
    strip(m,p,-1.338,-1.205,y,upper-.547,1.155,1.309,white)
    panel(m,p,.117,width-.224,upper+.108,upper+.614,.446,0x8a989d)
    for(let i=0;i<6;i++)panel(m,p,.119,width-.225,upper+.13+i*.08,upper+.144+i*.08,.452,0x737e82)
  }
  m.pipe(p(.026,bottom,.497),p(.026,upper+.73,.497),.038,0xd0cac0,6)
  // The starting point is the last edge of the lake-side gallery.
  // Each arc ends in the plane of the flat white gable band.
  const len=Math.PI*span*.5
  const q:Wall=(s,y,d=0)=>{
    const t=Math.PI*s/len,f=.5-.5*Math.cos(t)
    if(n===3)return p((f-1)*4.691-d*Math.cos(t),y,(1-f)*3.672+f*.43+(depth+d)*Math.sin(t))
    return p((f-1)*span-d*Math.cos(t),y,join*(1-f)+f*.43+(depth+d)*Math.sin(t))
  }
  // White waste stack on the inner tiled return of the open balconies.
  const stack=(y:number)=>n===2?p(-1.344,y,1.441):p(-1.23,y,1.361)
  if(n!==1)m.pipe(stack(bottom),stack(upper-.577),.054,ceramic,6)
  for(let j=0;j<=floors;j++){
    const y=level+j*pitch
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
// rails. Retire only those runs where the fitted elevations replace them.
// Index 0..163 (0..327 on Hall 3) holds the original double entrance doors.
const fitted=new WeakSet<T.BufferGeometry>()
const shells=[
  {name:'hsporch-694564807-0',size:33192,check:1127,rear:9795,
    omit:[[83,355],[363,779],[951,1127]]},
  {name:'hslake-694564808-0',size:42248,check:1720,rear:12752,
    omit:[[256,784],[792,1208],[1216,1536],[1544,1720]]},
  {name:'hslane-694564809-0',size:37806,check:1452,rear:10084,
    omit:[[408,768],[776,980],[988,1300],[1308,1452],[1460,1832],
      // 11:10–11:17. The old straight rails cut through both bows.
      // Retain the back walls and both double doors.
      [1840,3388],[21596,22240],[28044,28272],
      // Under the three overhangs the old outer piers, grilles and
      // condensers stood free in the middle of the covered walk.
      [3396,4664],[4672,5928],[5936,6788],
      [22244,22744],[22748,23204],[23208,23516]]}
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
    if(j===2&&(idx.count!==56502||[1836,3392,4668,5932,6792,22240,22744,23204,23516].some((a,i)=>{
      const [x,z]=south[3][i<5?i:i-4]
      return Math.abs(pos.getX(a)-x)>.02||Math.abs(pos.getZ(a)-z)>.02
    })))return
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
    if(j===2){
      for(let i=328;i<1840;i++){
        const point=thirdCorner(pos.getX(i),pos.getZ(i))
        if(point)pos.setXYZ(i,point[2],pos.getY(i),point[3])
      }
      pos.needsUpdate=true
      g.computeBoundingBox()
      g.computeBoundingSphere()
    }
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
  // F1271–75. The fine stems cross in front of the blue disk and
  // spring from the same two root clumps as the taller palms.
  for(const [id,dx,dz,rise] of [[15968,1.24,.34,5.41],[8315,-1.56,.27,5.76],
    [8315,.83,-.31,5.17]]){
    const [x,y,z]=s.trees.subarray(id*6,id*6+3)
    if(x< -1322||x> -1320||z< -237||z> -236)continue
    const tip:P=[x+dx,y+rise,z+dz]
    const joint:P=[x+.34*dx,y+.51*rise,z+.47*dz]
    m.pipe([x+dx*.063,y-.058,z],joint,.049,0x574d40,6)
    m.pipe(joint,tip,.043,0x63553e,6)
    for(let j=0;j<8;j++){
      const a=j*2.4+dx,u=Math.cos(a),v=Math.sin(a),span=1.24+.17*(j%3)
      const leaf=(t:number,b:number):P=>[tip[0]+span*u*t-v*b,
        tip[1]+t*(1.82-2.07*t)-.17*Math.abs(b),tip[2]+span*v*t+u*b]
      for(let k=0;k<7;k++){
        const t=k/7,w=.213*Math.sin(Math.PI*(t+.057))
        m.pipe(leaf(t,0),leaf(t+1/7,0),.012,0x727242,4)
        for(const side of [-1,1])for(const q of [t,t+.071])
          m.tri(leaf(q,0),leaf(q+.068,0),leaf(q+.146,w*side),j%2?0x506736:0x526339)
      }
    }
  }
}
// 07:16–07:19. The short cycads sit on the lawn of hs-lakeside-yard-1,
// seated on the raised soil. Contact centres are sampled on that surface.
function bookLawn(m:Lot|undefined,place?:Place){
  const wall:number[]=[]
  for(const [x,y,z,h,dx,dz] of [
    [-1317.81,-4.239,-265.69,.934,.087,-.129],
    [-1314.39,-4.237,-267.14,.851,-.123,.074],
    [-1316.02,-4.257,-267.42,.739,.352,-.153]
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
  // The three clumps are on the same lawn as the cycads. The narrow
  // stems overlap in the uphill view but separate at 07:16–07:18.
  for(const [x,y,z,height,count] of [
    [-1319.74,-4.086,-261.79,5.55,4],[-1318.53,-4.126,-263.9,6.04,6],[-1316.06,-4.121,-263.99,5.18,4]
  ]){
    const ring=(i:number,h:number):P=>[x+.196*Math.cos(i*Math.PI/3),y+h,z+.196*Math.sin(i*Math.PI/3)]
    if(!m){
      for(let j=0;j<6;j++){
        const a=ring(j,-.142),b=ring(j+1,-.142),c=ring(j+1,2.7),d=ring(j,2.7)
        wall.push(...a,...b,...c,...a,...c,...d)
      }
      continue
    }
    for(let j=0;j<count;j++){
      const u=Math.cos(2.4*j+x),v=Math.sin(2.4*j+x),h=height-.31*j
      const stem=(t:number):P=>[x+u*(.151+.893*t),y+t*h,z+v*(.151+.893*t)]
      m.pipe(stem(-.046),stem(.89),.043,j%2?0x8e8379:0x776e61,6)
      m.pipe(stem(.87),stem(1),.047,0x67734c,5)
      for(let k=1;k<12;k++)m.pipe(stem(k/14),stem(k/14+.005),.046,0xb8b2a7,5)
      const top=stem(1)
      for(let k=0;k<11;k++){
        const a=k*2.4+j,dx=Math.cos(a),dz=Math.sin(a),r=1.12+.37*m.rand()
        const frond=(t:number,w:number):P=>[
          top[0]+dx*r*t-dz*w,top[1]+1.34*t-(2.24-.121*k)*t*t-.475*Math.abs(w),top[2]+dz*r*t+dx*w]
        for(let l=0;l<6;l++){
          const t=l/6,w=.177*Math.sin((t+.082)*Math.PI)
          for(const b of [-w,w])m.quad(frond(t,0),frond(t+1/6,0),frond(t+.255,.673*b),frond(t+.108,b),[0x4a6132,0x5b7537,0x667d41,0x42542b][k%4])
        }
      }
    }
  }
  if(!m){place?.('hs2-dorm-cycads-wall',wall);return}
  // Clipped shrubs distinguish the narrow path behind the grass from
  // the broad lane-side walk. Keep the mouth of the stair clear.
  for(const [x,z]of [[-1315.91,-262.94],[-1314.62,-263.97],[-1313.47,-265.17]]){
    m.pipe([x,-4.39,z],[x,-3.44,z],.048,0x604932,6)
    for(let k=0;k<8;k++){
      const a=k*2.4
      m.plant([x+.337*Math.cos(a),-3.967+.137*(k%2),z+.337*Math.sin(a)],.812,k%2?2:3)
    }
    m.plant([x,-3.637,z],.664,3)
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
    if(end.n===3){
      thirdEast(front,place)
      serviceReturn(front,place)
    }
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
// F1341–48. The yucca is on the narrow lawn in front of the first
// grille. Keep the tiled return clear of the existing parked wheels.
function galleryYucca(m:Lot){
  const bed=-.897
  const ring:P[]=[[-1139.23,bed,-304.53],[-1139.38,bed,-302.54],
    [-1139.18,bed,-302.29],[-1138.72,bed,-302.208],[-1137.31,bed,-302.093],
    [-1136.96,bed,-302.122],[-1136.72,bed,-302.32],[-1136.655,bed,-302.66],
    [-1136.655,bed,-303.919],[-1136.788,bed,-304.128]]
  const center:P=[-1138.12,bed+.017,-303.311]
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length]
    m.tri(a,b,center,0x839a54,4)
    const count=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/.117)
    const edge=(k:number,h:number):P=>[a[0]+(b[0]-a[0])*k/count,bed+h,a[2]+(b[2]-a[2])*k/count]
    m.quad(a,b,edge(count,-.172),edge(0,-.172),0x656258,104)
    for(let k=0;k<count;k++){
      m.beam(edge(k+.038,-.056),edge(k+.962,-.056),.097,.123,k%3?0xb8b6a8:0xc7c3b5)
    }
  }
  const stem=(t:number):P=>[-1136.973-.073*t,bed+.915*t,-303.469-.044*t]
  m.pipe(stem(-.04),stem(.218),.089,0x68523a,8)
  m.pipe(stem(.17),stem(1),.055,0x554831,8)
  for(let k=2;k<12;k++)m.pipe(stem(k/12),stem((k+.319)/12),.061,0x807151,8)
  // Fold each blade down its midrib. The old leaves curl downwards
  // under the crown while the younger central spears stay upright.
  const rosette=([x,y,z]:P,r:number,n:number)=>{
    for(let i=0;i<n;i++){
      const f=i/(n-1),a=2.39996*i,cs=Math.cos(a),sn=Math.sin(a)
      const reach=r*(.597-.484*f*f)*(.886+.106*Math.sin(i*4.5))
      const rise=r*(.28+.774*f+.064*Math.cos(2.41*i))
      const ink=[0x1d381c,0x2b481d,0x3d5a21,0x557028,0x729739][Math.floor(f*4.99)]
      const at=(t:number,w:number):P=>{
        const d=reach*t,q=w*r*(.014+.042*Math.sin(2.71*t))
        return [x+cs*d-sn*q,y+(f-.66)*r*.256+rise*t-r*.565*(1-f)**2*t*t-.029*Math.abs(w)*r,z+sn*d+cs*q]
      }
      for(const side of [-1,1]){
        const c=side<0?ink:ink+0x0a0c02
        m.quad(at(0,0),at(0,side),at(.36,side),at(.36,0),c)
        m.quad(at(.36,0),at(.36,side),at(.75,side),at(.75,0),c)
        m.tri(at(.75,0),at(.75,side),at(1,0),c)
      }
    }
  }
  rosette(stem(1),.96,82)
  rosette([-1137.391,bed+.056,-303.911],.401,26)
  for(const [x,z,col] of [[-1136.767,-304.37,0x3e3329],[-1136.624,-304.693,0xa19e8f]]){
    m.pipe([x,-1.064,z],[x,-.816,z],.127,col,10,true)
    m.pipe([x,-.849,z],[x,-.813,z],.143,col,10,true)
    rosette([x,-.807,z],.21,15)
  }
}

function thirdGallery(m:Lot|undefined,place?:Place){
  const chain=south[3],y=ends[2].level
  const line=[[-1141.1945,-305.2086],[-1130.3253,-303.465],[-1119.4192,-300.0115],[-1112.9274,-297.5862]]
  const deck:number[]=[],wall:number[]=[]
  for(let i=0;i<3;i++){
    const [x,z]=line[i],[a,b]=line[i+1]
    const rear=(k:number,h:number):P=>[chain[k+1][0],h,chain[k+1][1]]
    const l=rear(i,thirdDeck),r=rear(i+1,thirdDeck),f:P=[a,thirdDeck,b],g:P=[x,thirdDeck,z]
    if(m){
      // The foot of the rear wall receives much less sky than the
      // outer flags. Keep every course on the original level slab.
      const at=(a:P,b:P,t:number):P=>[a[0]+(b[0]-a[0])*t,thirdDeck,a[2]+(b[2]-a[2])*t]
      let from=0
      for(const [t,col] of [[.091,0x4c4840],[.137,0x605c54],[.253,0x6c6861],
        [.452,0x76736b],[.618,0x807d75],[.754,0x939084],[.877,0xa5a395],[1,0xb6b5a9]]){
        m.quad(at(l,g,from),at(l,g,t),at(r,f,t),at(r,f,from),col,110)
        from=t
      }
      m.quad(g,f,[a,y-.84,b],[x,y-.84,z],shade,106)
      if(!i)m.quad(l,g,[x,y-.84,z],rear(i,y-.84),shade)
      if(i===2)m.quad(r,f,[a,y-.84,b],rear(i+1,y-.84),shade)
    }else deck.push(...l,...g,...f,...l,...f,...r)
    // Use the same mitres for the rear glazing, soffit and front edge.
    // Offsetting each panel along its own normal leaves daylight gaps
    // between the rooms where the arcade turns.
    const w=Math.hypot(a-x,b-z)
    const p:Wall=(u,h,d=0)=>{
      const t=u/w
      // At the tower the first soffit sits 0.75 m behind the paving
      // line. Ease back to the registered second corner, keeping the
      // front of the paving and the rear wall fixed.
      const s=(d-(i===0?.57*(1-t)*Math.min(1,Math.max(0,(d+3.45)/2.17)):0))/3.45
      const dx=x+t*(a-x),dz=z+t*(b-z)
      return [dx+s*(dx-l[0]-t*(r[0]-l[0])),h+thirdLift,dz+s*(dz-l[2]-t*(r[2]-l[2]))]
    }
    const pier=(u:number,v:number,back:number,depth:number,tower=false)=>{
      const foot=y-.32,head=tower?thirdLevel+4*thirdPitch+.75:1.725
      if(m){
        const shadeEnd=i===0||i===1&&u===0
        strip(m,p,u,v,foot,head,back,depth,tower?brick:shadeEnd?0x655f53:0xc9c0ac)
        panel(m,p,u,v,foot,-.75,depth+.006,tower?0x666964:shadeEnd?0x53564e:0x72746e)
        for(const q of [u-.009,v+.009])
          m.quad(p(q,foot,back),p(q,foot,depth),p(q,-.75,depth),p(q,-.75,back),0x555855)
        if(!tower){
          // The end tile, return and darker plinth meet on the pier,
          // whose visible foot is at thirdDeck rather than its footing.
          const base=thirdDeck-thirdLift
          panel(m,p,u,v,-.75,1.658,depth+.008,shadeEnd?0x928b77:0xebe5d5)
          panel(m,p,u,v,base,base+.079,depth+.013,0x494b48)
          panel(m,p,u,v,-.784,-.753,depth+.013,0x555753)
          for(let j=1;j<8;j++){
            const h=base+j*.158
            panel(m,p,u,v,h,h+.009,depth+.014,0x646860)
          }
          for(const x of [u+.012,v-.021])panel(m,p,x,x+.009,-.75,1.632,depth+.012,shadeEnd?0xada48d:0xc4bdad)
        }
        if(tower){
          panel(m,p,u,v,-.75,head,depth+.012,0xb4837d,106)
          // 11:11–11:12.5. The downpipes are in the re-entrant corner.
          // The white edge projects over a short opening at ground level.
          const side:Wall=(s,h,d=0)=>p(u-d,h,s)
          panel(m,side,back,depth,-.75,head,.009,0xb17d78,106)
          // F1342–45. A pair of waste stacks on the west face mark the
          // join to the recessed bays, well behind the corner column.
          panel(m,side,back,depth,foot,-.75,.016,0x656869,106)
          for(let h=foot+.139;h<-.76;h+=.14)panel(m,side,back,depth,h,h+.009,.021,0x575b5a)
          for(let d=back+.109;d<depth;d+=.11)panel(m,side,d,d+.006,foot,-.75,.022,0x565959)
          for(const [d,c] of [[-2.721,0x5a574f],[-2.512,0xa7a59a]]){
            m.pipe(side(d,y+.228,.135),side(d,head-.026,.135),.072,c,9)
            for(let j=0;j<9;j++){
              const h=y+.678+j*thirdPitch*.5
              m.pipe(side(d,h,.135),side(d,h+.052,.135),.082,iron,7)
              m.pipe(side(d,h,.026),side(d,h,.146),.037,iron,5)
            }
          }
          m.pipe(side(-2.72,y+.235,.135),side(-1.43,y+.235,.135),.071,0x89877c,8,true)
          m.pipe(side(back,1.941,.054),side(depth,1.941,.054),.018,0xbdb8ac,5)
          m.pipe(side(depth,1.941,.054),side(depth,1.658,.054),.018,0xbdb8ac,5)
          for(let t=-.693;t<head;t+=.109){
            panel(m,side,back,depth,t,t+.006,.016,0x916662)
            panel(m,p,u,v,t,t+.006,depth+.019,0x9f716c)
          }
          for(let s=back+.069;s<depth;s+=.093)panel(m,side,s,s+.006,-.75,head,.019,0x936663)
          for(let s=u+.078;s<v;s+=.093)panel(m,p,s,s+.006,-.75,head,depth+.023,0x9b716c)
          strip(m,p,v-.312,v+.029,1.66,head,depth-.133,-.268,white)
          for(const [x,c] of [[u+.09,0x504c48],[u+.237,0xb2afaa]]){
            m.pipe(p(x,y+.135,depth+.107),p(x,head-.04,depth+.107),.061,c,8)
            for(let k=0;k<4;k++){
              const h=y+.74+k*thirdPitch
              m.pipe(p(x,h,depth+.107),p(x,h+.061,depth+.107),.07,iron,6)
            }
          }
          m.pipe(p(u+.093,y+.13,depth+.107),p(u+1.215,y+.13,depth+.107),.065,0x7a7871,6)
          m.pipe(p(u,1.926,depth+.038),p(v,1.926,depth+.038),.021,0xb7b0a1,5)
          strip(m,p,u-.038,v+.039,head,head+.123,back,depth+.117,white)
        }
      }else sides(wall,p,u,v,foot,head,back,depth)
    }
    const start=i===0?1.257:0
    // The white office runs across a whole bay. A post through the
    // middle of its glass breaks the rhythm visible in F1347–1352.
    const breaks=i===0?[start,6.863,w]:i===1?[0,5.813,w]:[0,w]
    if(i===0)pier(.008,start,-3.432,-.756,true)
    for(let k=0;k<breaks.length-1;k++){
      const u=breaks[k]
      pier(u,u+.282,-.827,-.491)
      if(!m)continue
      m.beam(p(u+.141,1.554,-3.407),p(u+.141,1.554,-.255),.283,.217,0x938979)
      m.pipe(p(u+.407,1.587,-1.974),p(u+.407,1.587,-.799),.039,0x847e72,5)
      m.beam(p(u+.518,1.587,-.939),p(u+1.693,1.587,-.939),.118,.077,0xdad9d0)
    }
    if(i===2)pier(w-.294,w,-.827,-.491)
    if(m){
      if(i===0)galleryYucca(m)
      galleryWindows(m,p,breaks,y+.932,i)
      overhang(m,p,breaks,i)
    }
  }
  if(!m){
    place?.('hs2-dorm-gallery-deck',deck,true)
    if(wall.length)place?.('hs2-dorm-gallery-wall',wall)
  }
}
// 11:12.5–11:16. Paired tall grilles at the tower, a bright glazed
// office across the first bend, then barred windows again. Keep the
// entire walkway between the sills and the outer row of piers clear.
function galleryWindows(m:Lot,p:Wall,breaks:number[],y:number,index:number){
  const d=-3.266,a=breaks[0],b=breaks[breaks.length-1]
  const floor=thirdDeck-thirdLift
  panel(m,p,a,b,y,y+2.756,d-.069,index===0?0x714c43:0x94685b,106)
  panel(m,p,a,b,floor,y+.028,d-.018,0x63625d)
  panel(m,p,a,b,floor,floor+.109,d-.006,0x494941)
  // F1344–48. The first two dark grilles are still visible behind
  // the yucca. The glazed room starts farther east, beyond the bend.
  // The final pair shares a bay with a short blind return.
  const rooms=index===2?[a,b-1.741,b]:breaks
  for(let k=0;k<rooms.length-1;k++){
    const l=rooms[k],r=rooms[k+1],gap=r-l,clear=index===1&&k===1
    if(index===2&&k===1){
      panel(m,p,l,r,y+.094,y+2.706,d-.037,0x744b44,106)
      panel(m,p,l,r,floor,y+.039,d+.025,0x555551)
      const c=l+.166
      strip(m,p,c-.12,c+.12,floor,1.668,d-.119,d+.227,0xb6ad9e)
      m.pipe(p(c+.228,ends[2].level,d+.165),p(c+.228,1.357,d+.165),.049,0xb4afa2,7)
      m.pipe(p(c+.228,1.357,d+.165),p(r,1.357,d+.165),.044,0xb4afa2,7)
      continue
    }
    const panes=clear?1:2
    for(let j=0;j<panes;j++){
      const u=l+gap*j/panes,v=u+gap/panes
      const s=u+.255,t=v-.177,top=y+2.486
      strip(m,p,u,u+.192,floor,y+2.758,d-.168,d+.188,clear?0xe0d9c8:0x857e6f)
      panel(m,p,u,u+.192,floor,y+.028,d+.198,clear?0xa4a398:0x5e6059)
      const sill=clear?.103:.021
      // Recess the glass behind the jambs. The outer screen and its
      // ties have separate edges even in the oblique view from the west.
      const lights=clear?5:2,frame=clear?0xc9c5b6:0x726e61
      const glass=clear?[0xa6a593,0xb4b4a4,0xc2bfac,0xbab9a7,0xaba997]:
        j?[0x303533,0x222825]:[0x232726,0x30312c]
      for(let i=0;i<lights;i++){
        const a=s+(t-s)*i/lights,b=s+(t-s)*(i+1)/lights
        panel(m,p,a,b,y+sill,y+1.89,d-.036,glass[i])
        panel(m,p,a,b,y+1.89,top,d-.036,clear?0x686956:0x21201c)
      }
      for(const x of [s,t]){
        m.quad(p(x,y+sill,d-.039),p(x,top,d-.039),p(x,top,d+.104),
          p(x,y+sill,d+.104),clear?0xb3ac99:0x533e34)
      }
      m.quad(p(s,top,d-.039),p(t,top,d-.039),p(t,top,d+.112),p(s,top,d+.112),0x534940)
      for(let i=0;i<=lights;i++){
        const x=s+(t-s-.056)*i/lights
        strip(m,p,x,x+.056,y+sill,top,d-.038,d+.015,frame)
      }
      for(const h of [sill,1.87,2.461])strip(m,p,s,t,y+h,y+h+.053,d-.04,d+.034,frame)
      strip(m,p,s-.038,t+.048,y+sill-.041,y+sill+.01,d-.042,d+.183,clear?0xc5bdab:0x898577)
      if(clear){
        // F1345–48. Pale tiled skirting and a rectangular transom,
        // immediately beyond the shaded pair of security grilles.
        panel(m,p,s,t,floor,y+sill-.043,d+.041,0xdcd8c8,106)
        for(let n=1;n<4;n++){
          const h=floor+n*.246
          panel(m,p,s,t,h,h+.012,d+.046,0xaaa598)
        }
        strip(m,p,s-.012,t+.012,y+1.865,y+1.934,d+.022,d+.085,0xeee7d8)
        m.pipe(p(s+.093,top+.113,d+.191),p(s+.093,top+.113,d+.638),.036,0xd7d0c2,6)
        m.pipe(p(s+.093,top+.113,d+.638),p(t,top+.113,d+.638),.036,0xd7d0c2,6)
      }
      if(clear)continue
      const bars=Math.ceil((t-s)/.087)
      for(let q=0;q<=bars;q++){
        const x=s+(t-s)*q/bars
        m.pipe(p(x,y+.032,d+.134),p(x,top+.069,d+.134),.01,q%4?0x514e42:0x635d51,4)
      }
      for(const h of [.042,.784,1.296,2.052,2.546])
        m.beam(p(s,y+h,d+.142),p(t,y+h,d+.142),.022,.026,0x777365)
      for(const x of [s+.036,t-.036])for(const h of [.79,2.052])
        m.beam(p(x,y+h,d+.031),p(x,y+h,d+.151),.032,.022,0x605f54)
    }
    m.pipe(p(l+.079,ends[2].level,d+.253),p(l+.079,y+2.572,d+.253),.049,0xc6c0ae,6)
    m.pipe(p(l+.079,y+2.572,d+.253),p(r-.032,y+2.572,d+.253),.04,0xc6c0ae,6)
  }
}
// A low white upstand and three steel rails follow the same bow as the
// soffit. The outdoor units sit on brackets at the party piers, either
// side of the downpipe where two bows meet (11:10.5, 11:13.5).
function laundry(m:Lot,p:Wall,a:number,b:number,y:number,d:number,seed:number){
  // Distinct long trousers and sleeved shirts behind the guard. The
  // lower hem is pulled forward, with a shadowed fold down the centre.
  const colors=[0x373435,0xddd5be,0x26272c,0x44605f,0x352732,0xebe8d7,0x495466,0x73656b]
  const n=Math.max(2,Math.floor((b-a)/.48))
  const top=y+2.372
  m.pipe(p(a,top,d),p(b,top,d),.017,0xb6ae9c,4)
  for(const u of [a,b])m.pipe(p(u,top,d),p(u,y+2.643,d),.012,iron,4)
  for(let i=0;i<n;i++){
    const r=seed*5+3*i
    if(r%7===2)continue
    const x=a+(b-a)*(i+.5)/n,z=d+.048*(r%3-1)
    const q=(u:number,h:number,w=0)=>p(x+u,top-h,z+w)
    const c=colors[r%colors.length],h=.874+.069*(r%4)
    m.pipe(q(0,0),q(0,.111),.008,iron,4)
    for(const s of [-1,1]){
      m.tri(q(0,.077),q(.188*s,.144),q(0,.205,.03),c)
      if(r%4===0){
        m.quad(q(0,.144,.019),q(.188*s,.144),q(.151*s,1.257,.015),q(.027*s,1.234,.063),c)
      }else{
        m.quad(q(0,.144,.018),q(.182*s,.144),q(.158*s,h,.025),q(0,h+.032,.067),c)
        m.quad(q(.146*s,.14),q(.223*s,.21),q(.248*s,.418,.035),q(.157*s,.445,.031),c)
      }
    }
  }
}
function balcony(m:Lot,p:Wall,a:number,b:number,d:number,rise:number,back:number,seed:number,
                 first:boolean,last:boolean,west=false){
  const arc=(u:number)=>{
    const t=(u-a)/(b-a)
    return d+rise*4*t*(1-t)
  }
  const front:Wall=(u,h,v=0)=>p(u,h,arc(u)+v)
  const mid=(a+b)/2
  for(let floor=1;floor<=4;floor++){
    const at=thirdLevel+thirdPitch*floor,bottom=at-.69,top=at+.148
    const rear=floor===1||floor===4?(west?-.013:-3.443):back-.017
    for(let j=0;j<14;j++){
      const u=a+(b-a)*j/14,v=a+(b-a)*(j+1)/14
      panel(m,front,u,v,bottom,top,0,white)
      panel(m,front,u,v,at-.123,at-.087,.007,0xa2a098)
      panel(m,front,u,v,at-.088,at-.044,.016,ceramic)
      panel(m,front,u,v,at-.043,at-.033,.012,0x807f79)
      if((j+seed+floor)%5<2){
        const k=bottom+.36
        panel(m,front,u,v,k,k+.026,.007,0xc0beb4)
        panel(m,front,u,u+.021,k-.023*(j%4+1),k,.009,0xaba79e)
      }
      if(floor===1){
        // Light reaches the curved nose of the slab. Return the
        // underside into the darker reveals and the beam at the wall.
        const under=(x:number,t:number)=>p(x,bottom,arc(x)*(1-t)+rear*t)
        let start=0
        for(const [end,col] of [[.096,0xbdb6aa],[.275,0x9d9486],[.514,0x817568],
          [.83,0x716557],[1,0x5b534c]]){
          m.quad(under(u,start),under(v,start),under(v,end),under(u,end),col)
          start=end
        }
      }else m.quad(front(u,bottom),front(v,bottom),p(v,bottom,rear),p(u,bottom,rear),0xaba89f)
      m.quad(front(u,at+.052,-.128),front(v,at+.052,-.128),p(v,at+.052,rear),p(u,at+.052,rear),0xc4bdb0)
      panel(m,front,u,v,at+.046,top,-.128,ceramic)
      m.quad(front(u,top),front(v,top),front(v,top,-.128),front(u,top,-.128),white)
      if(floor===4){
        panel(m,front,u,v,top,at+.772,-.043,ceramic)
        panel(m,front,u,v,top+.064,at+.71,-.028,0x89989d)
      }else{
        for(const h of [.357,.574,.773,1.006])
          panel(m,front,u,v,at+h,at+h+(h>1?.044:.025),-.044,h>1?0x746962:0x493d3c)
        if(!(j%2))m.pipe(front(u,top,-.051),front(u,at+1.041,-.051),.019,iron,5)
      }
    }
    for(const u of [a,b]){
      if(u===a?!first:!last)continue
      m.quad(p(u,bottom,rear),front(u,bottom),front(u,top),p(u,top,rear),ceramic)
    }
    if(floor===4)continue
    for(const u of [a,mid,b]){
      if(u!==b||last){
        const s=first?Math.max(u-.136,a):u-.136,t=Math.min(u+.136,b)
        strip(m,p,s,t,at+.041,at+2.734,arc(u)-.517,arc(u)-.085,ceramic)
        strip(m,p,s-.017,t+.017,top,at+1.088,arc(u)-.175,arc(u)-.018,0xb67e78)
      }
      if(u===b)continue
      const end=u+(b-a)/2
      panel(m,p,u,end,at+.018,at+2.755,back,0xa37269,106)
      const left=u===a,s=left?u+.283:end-1.349
      panel(m,p,s,s+1.067,at+.071,at+2.437,back+.023,0x272426)
      panel(m,p,s+.062,s+1.017,at+.095,at+2.391,back+.036,0x1b2021)
      panel(m,p,s+.067,s+.116,at+.092,at+2.385,back+.041,0x89847d)
      panel(m,p,s+.051,s+1.013,at+2.013,at+2.059,back+.053,0x938c83)
      const tile=left?end-.444:u+.271
      strip(m,p,tile,tile+.167,at+.041,at+2.646,back-.007,back+.341,0xa67164)
      const code=seed*7+3*floor+(left?1:0)
      if(floor===1||code%3)laundry(m,p,u+.233,end-.254,at,arc((u+end)/2)-.48,code)
      else dryingRail(m,p,u+.222,end-.159,at,back+.658,code)
    }
    // Keep the gaps along the length of the wall. The camera sees
    // alternating singles and stacks at the seams, not on every rail.
    const mount=(u:number,upper=false,depth=arc(u)+.394)=>{
      const y=at+(upper?1.611:.594)
      condenser(m,p,u,y,depth,true)
      const d=depth-.245
      m.pipe(p(u-.361,y+.296,d),p(u-.493,y+.492,d-.111),.018,iron,5)
      m.pipe(p(u-.493,y+.492,d-.111),p(u-.494,y+.492,d-.457),.018,iron,5)
    }
    if(seed>=5){
      if(seed===5){
        mount(mid-.325)
        if(floor===2)mount(b-.595,true)
      }else if(floor===1){
        if(seed===6){
          mount(8.287)
          mount(10.589,false,.291)
          mount(10.589,true,.291)
        }else mount(15.396,false,.475)
      }else{
        mount(mid+.245)
        if(seed===6)mount(b-.55,true)
      }
    }else if(west&&floor===1){
      if(first)mount(4.43,false,1.906)
      else mount(10.67,false,1.668)
      if(first){
        mount(7.12,false,1.607)
        mount(7.14,true,1.587)
      }
    }else if(west){
      mount(mid-.218)
      if(first)mount(b-.49)
      if(floor===2&&last)mount(mid-.218,true)
    }else{
      const seam=first?4.324:seed===1?a+.361:seed===2?mid+.11:seed===3?mid+.047:mid-.345
      if(floor===1||seed!==3)mount(seam)
      if(floor===1&&(seed===1||seed===2||seed===3))mount(seam,true)
      if(seed===4&&floor===1){
        mount(b-.52)
        // Blue towel draped over the low rail at the last open bay.
        const h=at+1.049
        for(let i=0;i<8;i++){
          const u=mid+.362+i*.096,d=.063+.025*(i%2)
          m.quad(front(u,h,d),front(u+.096,h,.151-d),front(u+.119,h-.816,.161-d),
            front(u+.023,h-.816,d+.01),i%2?0x677b96:0x74849b)
        }
      }
    }
  }
  m.pipe(front(b-.029,1.674,.022),front(b-.029,thirdLevel+thirdPitch*4-.029,.022),.037,0x777774,6)
}
function overhang(m:Lot,p:Wall,breaks:number[],index:number){
  const b=breaks[breaks.length-1]
  // W11G. The outer edge sweeps away from the colonnade heading east.
  // Keep the rear glazing and supporting columns in the original frame.
  const edge=[-.236,.055,.434,1.031]
  const bow:Wall=(u,h,d=0)=>{
    const t=u/b,delta=edge[index]+t*(edge[index+1]-edge[index])
    return p(u,h,d+delta*Math.max(0,Math.min(1,(d+1.647)/1.22)))
  }
  for(let k=0;k<breaks.length-1;k++)
    balcony(m,bow,breaks[k],breaks[k+1],0,.317,-1.826,2*index+k,index===0&&k===0,index===2)
  if(index===2)for(let j=1;j<=3;j++){
    const h=thirdLevel+thirdPitch*j
    m.quad(bow(b,h+.049,-1.827),bow(b,h+.049,0),bow(b,h+2.73,0),bow(b,h+2.73,-1.827),0xb98780,106)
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
  return {edges,y:(n===3?thirdDeck:level)-.191}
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
  [-1289,-262.5,-1321.54,-236.6,1.81,7.84,5,.017],
  [-1279.35,-268.47,-1280.36,-246.83,5.27,12.79,0,.041],
  [-1258.45,-295.48,-1260.13,-295.01,4.25,10.47,1,-.056],
  // F1307–09. On the soil outside the west cheek of the steps.
  [-1254.9,-282.3,-1260.18,-283.5,2.92,5.65,5,-.044],
  [-1250.44,-293.49,-1260.04,-288.41,2.25,4.83,5,-.062],
  [-1225.4,-296.2,-1226.5,-274.99,5.29,9.43,1,.059],
  [-1196.58,-306.49,-1192.5,-284.74,4.34,10.34,1,-.059],
  // F1335–38. A short cycad in the soil west of the stair cheek.
  // The top stays below the first white course of the gable.
  [-1167.7,-311.4,-1172.8,-307.63,1.047,1.924,5,-.052],
  [-1135.9,-307,-1165.76,-295.48,5.43,13.35,1,.401],
  [-1120.72,-301.19,-1173.75,-295.81,7.36,15.39,1,.402],
  [-1112.72,-298.59,-1097.5,-275.61,5.12,13.03,1,-.08],
  [-1106.9,-295.02,-1087.76,-274.87,4.42,11.84,0,2.256]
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
    if(i+5>=t.length||x< -1314||x> -1086||z< -299||z> -227||t[i+5]===5)continue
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
  const door=index===6&&n===2?0:index===5&&n===3?2:-1
  if(door>=0)doorTrim(m,doorEdges[door],y)
  if(n===2&&index===3){
    // F1314–16. Two short red lantern strings under the return.
    // Both hang behind the fascia and away from the doorway.
    for(const u of [.763,1.795]){
      const at=(h:number)=>p(u,y+2.733-h,1.109)
      m.pipe(at(0),at(.765),.008,0x8a5038,4)
      for(let k=0;k<4;k++){
        const h=.083+.171*k
        m.pipe(at(h),at(h+.136),.094,0x92242b,9,true)
        m.pipe(at(h+.031),at(h+.103),.11,0xb43131,9,true)
        m.pipe(at(h+.134),at(h+.148),.039,0xcda55e,7)
      }
      m.pipe(at(.769),at(.864),.014,0xb84a32,5)
    }
  }
  for(let k=0;k<Math.abs(count);k++){
    if(door===0&&k===1||door===2&&k===0)continue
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
// 11:10.5–11:12. Four rooms form two bows between the numbered end
// and the drain stack. The low screens stop at both jambs of the door.
function thirdWest(m:Lot|undefined,p:Wall,w:number,y:number,wall:number[]){
  const mid=w/2,start=1.564,knee=7.68,last=13.68,roof=thirdLevel+4*thirdPitch+.75
  if(m){
    doorTrim(m,doorEdges[1],y)
    balcony(m,p,start,knee,1.226,.369,.077,0,true,false,true)
    balcony(m,p,knee,last,1.226,.238,.077,1,false,true,true)
    // Close the white return between the recessed gable and the first
    // grille. The narrow pale band is continuous up to the roof.
    strip(m,p,start-.094,start+.169,y-.372,roof,-.149,1.494,white)
    panel(m,p,start,w,y-.344,y+.151,.036,0x797b76)
    panel(m,p,mid-1.532,mid+1.532,.79-thirdLift,1.708,.059,0x744c43,106)
    for(const u of [mid-1.683,mid+1.514]){
      strip(m,p,u,u+.157,y-.32-thirdLift,1.665,.042,.262,0xb6afa1)
      panel(m,p,u,u+.157,y-.32-thirdLift,-.786,.271,0x64645e)
      for(const h of [-1.819,-1.562,-1.305,-1.048])
        panel(m,p,u,u+.157,h,h+.012,.277,0x52524d)
    }
    // A continuous header hides the edge of the stairwell from the
    // approach. Keep a full-height passage to the inset door below it.
    const header:Wall=(u,h,d=0)=>p(u,h,1.228+.098*Math.abs(u-knee)+d)
    const jambs=[mid-1.694,knee,mid+1.694]
    for(let i=0;i<2;i++){
      const a=jambs[i],b=jambs[i+1]
      panel(m,header,a,b,.683,1.671,0,0x928869)
      panel(m,header,a,b,.683,.714,.014,0x63594a)
      m.quad(header(a,.683),header(b,.683),p(b,.683,.422),p(a,.683,.422),0x655b4f)
      m.quad(p(a,.683,.422),p(b,.683,.422),p(b,.683,.062),p(a,.683,.062),0x4e4840)
      for(let j=0;j<9;j++){
        const x=a+(b-a)*j/9
        panel(m,header,x,x+.014,.683,1.668,.009,0xc2b699)
      }
    }
    for(const x of [mid-1.726,mid+1.726]){
      m.pipe(header(x,y+.063,.063),header(x,5.711,.063),.042,0x7a7971,8)
      for(const h of [-1.499,.136,1.531,3.172,4.533])
        m.pipe(header(x,h,.063),header(x,h+.045,.063),.056,iron,6)
    }
    // The last air conditioner ends before the narrow vertical gap.
    // Return into the recessed brick face rather than bridging the slot.
    strip(m,p,last-.173,last,y-.173,roof,-.126,1.164,ceramic)
    panel(m,p,last,w,y+.151,roof-.75,.082,0x92625d,106)
    m.pipe(p(last+.132,y+.14,.249),p(last+.132,roof-.724,.249),.061,0x787574,7)
    m.pipe(p(last+.353,y+.14,.243),p(last+.353,roof-.724,.243),.045,0xaaa293,6)
    // Recessed ground-floor window pairs either side of the signed doors.
    for(const [l,r] of [[start+.27,mid-1.71],[mid+1.71,last-.24]]){
      panel(m,p,l,r,y+.562,1.384,.068,0x7f5148,106)
      panel(m,p,l+.256,r-.294,y+.68,1.104,.089,0x212828)
      for(const u of [l+.206,r-.294])
        strip(m,p,u,u+.05,y+.625,1.131,.073,.178,0x877f72)
      strip(m,p,l+.197,r-.226,y+.622,y+.683,.062,.218,0x7f766b)
      for(let i=1;i<4;i++){
        const u=l+(r-l)*i/4
        strip(m,p,u,u+.042,y+.661,1.123,.094,.142,0x716e63)
      }
      panel(m,p,l+.249,r-.254,.602,.655,.104,0x999285)
    }
  }else{
    sides(wall,p,start-.094,start+.169,y-.372,1.722,-.149,1.494)
    sides(wall,p,last-.173,last,y-.173,1.722,-.126,1.164)
    const west=frame(thirdAxis)
    sides(wall,west.p,0,west.width,-4.32,1.631+thirdLift,.005,.433)
  }
  for(const [a,b] of [[start+.172,mid-1.694],[mid+1.694,last-.18]]){
    const left=a<mid
    const arc=(u:number)=>{
      const t=(u-a)/(b-a)
      return left?1.419-.075*t+.261*4*t*(1-t):1.449-.304*t+.172*4*t*(1-t)
    }
    const q:Wall=(u,h,d=0)=>p(u,h,arc(u)+d)
    // The two eastern units sit on the recessed plinth under the
    // projecting guard. Set the low railing back with their brackets.
    const sill=(u:number)=>left?arc(u):Math.min(arc(u),.719+.36*(u-a))
    const low:Wall=(u,h,d=0)=>p(u,h,sill(u)+d)
    for(let i=0;i<18;i++){
      const l=a+(b-a)*i/18,r=a+(b-a)*(i+1)/18
      if(!m){
        if(i%3===0){
          sides(wall,low,l,l+(b-a)/6,y-.186,-.511,-.152,.008)
          sides(wall,q,l,l+(b-a)/6,-.511,1.678,-.152,.008)
        }
        continue
      }
      panel(m,q,l,r,.651,1.674,0,i%2?0x938767:0x9a8e70)
      panel(m,q,l,l+.014,.652,1.674,.011,0xb0a787)
      panel(m,q,l,r,.646,.667,.008,0x8b826d)
      panel(m,low,l,r,y+.034,y+.094,.006,0x565552)
      for(let j=0;j<3;j++){
        const u=l+(r-l)*j/3
        m.pipe(q(u,-.511,-.037),q(u,.655,-.037),.009,0x89847b,4)
      }
      for(const h of [.21,.538,.871,1.203,1.542,1.865,2.376]){
        const line=h<1.5?low:q
        m.beam(line(l,y+h,-.027),line(r,y+h,-.027),.037,h>1.8?.044:.03,h<1?0x625852:0x827a70)
      }
      if(i%3===0){
        m.pipe(low(l,y+.072,-.037),low(l,-.511,-.037),.022,iron,5)
        m.pipe(q(l,-.511,-.037),q(l,y+1.88,-.037),.022,iron,5)
        if(arc(l)-sill(l)>.01)m.beam(low(l,-.511,-.037),q(l,-.511,-.037),.035,.036,iron)
      }
    }
    // A steel cage returns into the recess at the jambs. The former
    // solid infills occluded the grille and stacked units at F1342–43.
    if(m){
      const u=left?b:a
      for(let j=0;j<13;j++){
        const d=.233+j*(arc(u)-.314)/12
        m.pipe(p(u,d>sill(u)?-.511:y+.118,d),p(u,.662,d),.011,0x85847e,5)
      }
      for(const h of [-1.81,-1.361,-.898,-.296,.632])
        m.beam(p(u,h,.195),(h<-.511?low:q)(u,h,-.058),.032,.036,0x65635e)
      laundry(m,p,a+.241,b-.217,y-.128,1.039,left?2:7)
      if(!left)for(let k=0;k<6;k++){
        const x=a+.186+k*.177
        m.quad(q(x,-.112,.057),q(x+.15,-.112,.054),q(x+.178,-.423,.091),
          q(x-.019,-.447,.085),[0xe2ded5,0xb6b2a9,0x7f8f98,0x37537a,0x696972,0xdbd9ca][k])
      }
    }
    for(const u of [a,b,(a+b)/2]){
      if(!m){
        sides(wall,p,u-.081,u+.081,y-.246,1.674,.042,arc(u)-.027)
        continue
      }
      strip(m,p,u-.081,u+.081,-.519,1.674,arc(u)-.232,arc(u)-.027,ceramic)
      strip(m,p,u-.099,u+.099,y-.246,-.511,sill(u)-.226,sill(u)+.018,0x9d6660)
      strip(m,p,u-.099,u+.099,-.522,y+1.733,sill(u)-.226,arc(u)+.018,0x9d6660)
    }
    for(const [u,d] of left?[[4.581,2.146],[6.21,2.123]]:[[10.14,1.295],[11.048,1.759]]){
      if(m)condenser(m,p,u,-1.047,d,true)
      else sides(wall,p,u-.412,u+.412,-1.402,-.732,d-.553,d)
    }
  }
}
function elevation(m:Lot|undefined,end:End,s:SurfaceData,place?:Place){
  const {n,level,floors}=end,chain=south[n],wall:number[]=[]
  if(n===1&&!m){
    // Restrict the closure to the end of the gallery outside the
    // first bay. The entrance and low bookshop are on the other side.
    const {p,width}=frame(end.axis)
    sides(wall,p,width,width+firstReturn,-4.12,level+floors*storey+.75,.005,.433)
  }
  for(let i=0;i+1<chain.length;i++){
    const [x,z,count]=chain[i],[a,b]=chain[i+1]
    if(!count)continue
    const {p,width:w}=frame([x,z,a,b]),bays=Math.abs(count),gap=w/bays
    if(n===3){
      if(i===0)thirdWest(m,liftedThird(p),w,level,wall)
      continue
    }
    const waves=Math.ceil(bays/2)
    const front:Wall=(u,y,d=0)=>{
      const t=(u/w*waves)%1
      return p(u,y,d+1.351+.185*4*t*(1-t))
    }
    if(m)windows(m,p,end,i,count,w,front)
    for(let j=0;j<bays;j++){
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
        const d=1.825
        condenser(m,p,u,y+.73,d,j<=2)
        if((i+k+j)%3!==1)condenser(m,p,u,y+1.473,d,j===1)
        m.pipe(p(u-.373,y+.081,1.381),p(u-.373,y+2.753,1.381),.026,0xa8a59a,4)
      }
    }
  }
  if(wall.length)place?.('hs2-dorm-piers-'+n+'-wall',wall)
}

// F1353–59. The last white fascia returns to the utility wing. Stations
// 7.39..12.84 leave the full surveyed stair, rear doors and junction open.
const thirdTail:Axes=[-1113.2882,-296.6204,-1095.74,-290.835]
function thirdEast(m:Lot|undefined,place?:Place){
  const {p,width:w}=frame(thirdTail)
  const wall:number[]=[],foot=-3.185,top=2.641
  const breaks=[0,6.257,12.504,w]
  const edge:Wall=(u,y,d=0)=>{
    const k=u<breaks[1]?0:u<breaks[2]?1:2,t=(u-breaks[k])/(breaks[k+1]-breaks[k])
    return p(u,y,d+.184*4*t*(1-t))
  }
  const post=(l:number,r:number,d:number,e:number)=>{
    if(!m)return sides(wall,p,l,r,foot,top,d,e)
    strip(m,p,l,r,foot,top,d,e,ceramic)
    panel(m,p,l,r,foot,.135,e+.01,0x6a6a62)
  }
  post(.617,.912,-.916,-.508)
  post(3.078,3.379,-.873,-.488)
  post(5.986,6.232,-1.826,.029)
  post(7.207,7.391,-.657,-.014)
  post(12.857,13.072,-.536,-.047)
  post(w-.267,w,-2.729,.036)
  if(m){
    doorTrim(m,doorEdges[2],ends[2].level)
    const q=liftedThird(p)
    for(let i=0;i<3;i++){
      const a=breaks[i],b=breaks[i+1]
      balcony(m,q,a,b,0,.208,-.926,5+i,false,i===2)
      // The lower room behind the opening retains its old threshold.
      // Extend the soffit over the treads without adding a sloped floor.
      if(i===0){
        panel(m,p,a,b,foot,top,-2.033,0xb38174,106)
        panel(m,p,a,b,foot,.072,-2.025,0x6c6b68)
        for(const u of [.322,3.277]){
          strip(m,p,u,u+.174,foot,top,-2.124,-1.889,ceramic)
          panel(m,p,u+.232,u+2.471,.07,2.204,-1.996,0x484744)
          for(let j=0;j<20;j++){
            const l=u+.249+j*.115
            panel(m,p,l,l+.022,.061,2.227,-1.889,0x8c877b)
          }
          for(const y of [.07,.824,1.537,2.173])panel(m,p,u+.232,u+2.48,y,y+.029,-1.873,0x9e9889)
        }
      }
    }
    strip(m,p,0,w,top,13.147,-2.993,-.955,0xb37f75)
    strip(m,p,w-.212,w,top,13.722,-3.006,.028,white)
    m.pipe(p(w-.182,-.914,.082),p(w-.182,13.514,.082),.049,0xcfcfc7,7)
    m.pipe(p(w-.212,1.994,.065),p(w-.722,1.994,.065),.032,0x96938c,6)
    m.box(p(w-.315,1.045,.094),.14,.18,.111,0x4b5153)
    // Return the two open sides into the old rear shell.
    for(const [l,r] of [[6.179,7.391],[12.862,w]]){
      panel(m,p,l,r,foot,top,-1.032,0xb0816e,106)
      panel(m,p,l,r,foot,.137,-1.025,0x77736e)
      panel(m,p,l+.198,r-.162,.197,2.29,-1.017,0x343632)
      laundry(m,p,l+.132,r-.147,-.96,-.287,l<10?4:9)
    }
    panel(m,p,7.391,12.859,.859,top,-2.227,0xb37d72,106)
    strip(m,p,7.391,12.859,.836,.93,-2.845,-2.114,ceramic)
    for(const x of [5.887,12.418]){
      const low=x<10?-.98:1.859
      m.pipe(edge(x,low,.067),edge(x,13.12,.067),.042,0xa2a39e,7)
      for(let i=0;i<6;i++){
        const y=2.74+i*1.829
        m.pipe(edge(x,y,.067),edge(x,y+.055,.067),.053,0x66635e,6)
      }
    }
  }
  // Bronze screens stop above the rail and remain open over the stair.
  // Only the lower grilles and compressor racks need a contact surface.
  for(let k=1;k<3;k++){
    const a=breaks[k],b=breaks[k+1]
    for(let j=0;j<24;j++){
      const u=a+(b-a)*j/24,v=a+(b-a)*(j+1)/24
      if(m){
        panel(m,edge,u,v,1.849,top,-.082,j%2?0xa49a80:0xaba28a)
        panel(m,edge,u,u+.011,1.858,top,-.073,0xbdb496)
        panel(m,edge,u,v,1.827,1.855,-.075,0x716d5f)
      }
      if(v>7.391&&u<12.85)continue
      if(!m){
        sides(wall,edge,u,v,-1.481,1.866,-.208,-.083)
        continue
      }
      for(const h of [-.704,-.401,-.086,.261,.607,1.317])
        m.beam(edge(u,h,-.097),edge(v,h,-.097),.043,.042,0x655d52)
      for(const x of [u,(u+v)/2])m.pipe(edge(x,.61,-.101),edge(x,1.851,-.101),.011,0x8e8c80,4)
      if(j%3===0)m.pipe(edge(u,-.797,-.105),edge(u,1.847,-.105),.024,iron,5)
      panel(m,edge,u,v,foot,-.671,-.198,0x88857c)
    }
  }
  for(const x of [6.697,13.566,15.761,17.707]){
    if(m)condenser(m,p,x,-.126,.529,true)
    else sides(wall,p,x-.412,x+.412,-.481,.189,-.026,.529)
  }
  if(wall.length)place?.('hs2-dorm-east-wall',wall)
}

// F1355–62. This street-facing annex terminates in front of the older
// plant room. Preserve the original lakeside wall and its double doors.
const serviceAxis:Axes=[-1093.243,-290.837,-1084.986,-287.093]
// Short, nearly level tiled landing. The outer corners are on the
// back of the north kerb and stop before the existing turn-side lawn.
function serviceLanding(m:Lot|undefined,p:Wall,place?:Place){
  const rim:P[]=[[-1094.83,-.798,-287.446],[-1094.573,-.797,-287.389],
    [-1093.966,-.795,-287.241],[-1093.339,-.794,-287.073],[-1092.713,-.792,-286.899],
    [-1092.09,-.791,-286.728]]
  const deck:number[]=[]
  const row=(i:number)=>{
    const r=rim[i],t=(r[0]-rim[0][0])/(rim[rim.length-1][0]-rim[0][0])
    const [x,y,z]=p(-1.337+3.601*t,-.778,.006)
    return (u:number):P=>[x+(r[0]-x)*u,y+(r[1]-y)*u,z+(r[2]-z)*u]
  }
  for(let i=1;i<rim.length;i++){
    const l=row(i-1),r=row(i)
    for(let j=0;j<7;j++){
      const a=l(j/7),b=l((j+1)/7),c=r((j+1)/7),d=r(j/7)
      if(!m){deck.push(...a,...b,...c,...a,...c,...d);continue}
      m.quad(a,b,c,d,j===6?0xb6b2aa:0xd4d1c5,110)
      const skirt=(u:P,v:P)=>m.quad(u,v,[v[0],-2.52,v[2]],[u[0],-2.52,u[2]],0x827d73,106)
      if(i===1)skirt(a,b)
      if(i===rim.length-1)skirt(c,d)
      if(j===6)skirt(b,c)
    }
  }
  if(deck.length)place?.('hs2-dorm-plant-deck',deck,true)
}
function serviceReturn(m:Lot|undefined,place?:Place){
  const {p,width:w}=frame(serviceAxis)
  const base=-.778,roof=3.416
  serviceLanding(m,p,place)
  if(!m){
    const walls:number[]=[]
    sides(walls,p,-2.581,w,-3.74,roof,-5.263,0)
    place?.('hs2-dorm-plant-wall',walls)
    return
  }
  strip(m,p,-2.581,w,-3.74,roof-.092,-5.263,0,0xb18379)
  strip(m,p,-2.603,w+.048,roof-.092,roof,-5.278,.05,ceramic)
  panel(m,p,-2.581,w-.106,base-.823,roof-.746,.017,0xb88c82,106)
  for(let h=base-.653;h<roof-.75;h+=.126)
    panel(m,p,-2.581,w-.108,h,h+.012,.026,0x906e69)
  panel(m,p,-2.581,w-.114,roof-.75,roof-.626,.025,ceramic)
  panel(m,p,-2.581,w-.116,roof-.626,roof-.241,.023,0x657174)
  for(let h=roof-.56;h<roof-.25;h+=.085)
    panel(m,p,-2.581,w-.117,h,h+.013,.035,0x495355)
  for(let u=-2.334;u<w-.18;u+=.239)
    panel(m,p,u,u+.008,base-.799,roof-.751,.024,0xab8074)
  const edge=1.831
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
  strip(m,p,-.036,2.07,2.136,2.191,.037,1.041,0x666966)
  m.pipe(p(1.846,base,.092),p(1.846,roof-.089,.092),.042,0xbfbbb0,6)
  m.pipe(p(1.846,roof-.089,.092),p(1.846,roof-.089,-.082),.041,0xb5b2a4,6)
  panel(m,p,1.991,2.349,.418,.921,.046,0xe1ddce)
  panel(m,p,2.303,2.46,.393,1.398,.035,0xe2dccc)
  m.tri(p(2.17,.817,.053),p(2.036,.54,.053),p(2.305,.54,.053),0x262623)
  m.tri(p(2.17,.765,.059),p(2.075,.569,.059),p(2.267,.569,.059),0xc6c2b6)
  stroke(m,p,2.185,.718,2.14,.637,.024,iron,.068)
  stroke(m,p,2.14,.637,2.202,.663,.022,iron,.068)
  stroke(m,p,2.201,.663,2.169,.586,.023,iron,.068)
  for(const x of [.205,1.578]){
    m.pipe(p(x,2.123,.053),p(x,2.123,.878),.027,0x77776f,5)
    m.pipe(p(x,2.115,.875),p(x,1.853,.159),.017,0x6e706b,4)
  }
  // Frosted screen above the recess. All mullions terminate on the
  // pale coping of the original flat roof.
  strip(m,p,-1.574,2.185,roof+.015,roof+2.302,-.184,-.097,0xd9d9c8)
  for(let i=0;i<=3;i++){
    strip(m,p,-1.604+i*1.25,-1.561+i*1.25,roof-.031,roof+2.318,-.112,-.066,iron)
    strip(m,p,-1.603,2.207,roof-.009+i*.761,roof+.033+i*.761,-.091,-.051,iron)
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
// the lake-bed raster. The next two fixed heights are on hs2Inner's
// sloping tree strip. All other stems and low plants use the dry ground.
type Stem=[part:Verge,x:number,z:number,radius:number,h:number,code:number,wash:number,grade?:number]
const stems:Stem[]=[
  [0,-1064.43,-298.2,2.64,10.73,5,0,-1.748],
  // F0864–66 and F1270–73. Clumping palms stand between the west
  // walk and the low service bays. The white toes are across the tiles.
  [1,-1330.24,-239.74,2.58,7.43,5,0],
  [1,-1328.1,-245.22,2.86,8.31,5,0],
  [1,-1326.14,-248.74,3.19,8.24,5,0,-3.87],
  [1,-1317.43,-226.58,2.96,10.68,5,1.15,-1.65],
  [1,-1315.43,-226.94,3.77,12.23,1,1.21,-1.43],
  [1,-1314.23,-227.25,2.29,9.54,5,1.09,-1.29],
  [1,-1299.66,-233.15,3.04,11.08,5,1.16,-.88],
  [1,-1286.91,-242.51,5.19,12.9,1,1.12,-.57],
  [1,-1276.51,-249.79,5.37,13.38,0,1.19,-.497],
  [3,-1134.78,-281.72,2.38,6.66,5,1.07],
  // 11:30. Narrow trees in the hollow, then the line across the slope.
  [0,-1057.43,-304.62,2.19,10.48,4,0],
  [0,-1054.22,-307.72,2.37,11.21,4,0],
  [0,-1050.91,-306.14,3.68,9.82,0,1.18],
  [0,-1055.26,-299.03,3.28,11.29,0,1.29],
  [0,-1051.36,-299.8,4.21,10.37,1,1.14],
  [0,-1051.94,-295.44,3.27,10.86,0,1.11],
  // F1385–87 and F1394–97. Three separate flared roots against the
  // shuttered gable. The thin white trunk is in front of the low wall.
  [0,-1034.04,-278.12,6.44,15.86,1,1.11],
  [0,-1046.61,-275.02,3.94,12.22,0,1.04],
  [0,-1034.28,-274.49,4.98,14.12,1,1.12],
  [0,-1034.65,-271.09,5.51,14.86,1,1.05]
]
function root(s:SurfaceData,[part,x,z,,,code,,grade]:Stem):P{
  const tile=part!==0&&grade!==undefined?
    s.levels(x,z).find(h=>h.id.startsWith('surface.hs2-inner-walk')):undefined
  const y=tile?.y??grade??s.height(x,z)
  // Keep the original planting depth when a new approach slope
  // moves the brick surface across the lower terrace datum.
  const embed=part===0&&code===5?.221:(grade??y)< -1.5?.146:.071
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
