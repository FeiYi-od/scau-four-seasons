// SPDX-License-Identifier: MIT
// Huashan Nos. 9 and 10, from the lake bend to the upper road.
// Survey points in world metres. The stone and the asphalt use the
// existing hsreal-lower-paving surface, including its lateral fall.
import type {Lot} from './xiyuanWest'
import {onRoad} from '../content/huashanAvenue'
import {eastX} from '../content/huashanEastSetback'
import {wallHeight} from '../content/hs2Rise45'
import {parcelTurf,parcelParking,deliveryTrikes,forecourtWells,forecourtLamp,crossingStems,crossingLamp,tenStems,tenLamp,sortingLamp,cabinMove,plazaLip,shopStems,galleryWest,galleryStair,galleryLevels} from '../content/huashanParcelGrade'
import type {Point as P,WestGrade} from '../content/xiyuanWest'

type Tree={p:P;radius:number;h:number;code:number;white:number}
type Align=(x:number,z:number)=>number

function contact(g:WestGrade,x:number,z:number){
  const s=g.surface
  const deck=s.levels(x,z).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))
  return deck?.y??s.height(x,z)+.095
}

// Service covers on the transverse concrete repairs seen from the west.
function cover(m:Lot,x:number,y:number,z:number,r:number){
  const d=(a:number,h:number):P=>[x+r*Math.cos(a),y+h,z+r*Math.sin(a)]
  // Seat the ring in the tile with the ribs just above the lid.
  m.pipe([x,y-.017,z],[x,y+.002,z],r,0x747168,22,true)
  m.pipe([x,y+.001,z],[x,y+.004,z],r-.032,0x454541,22,true)
  for(let j=-3;j<=3;j++){
    const a=Math.acos(j*.207)
    const p=d(a,.006),q=d(-a,.006)
    p[2]-=.049;q[2]+=.049
    m.beam(p,q,.013,.003,0x777771)
  }
}

function square(m:Lot){
  const g=m.grade
  // Keep the access ramps to the parcel shops intact. Only the old
  // bitumen over the flat part of the forecourt gets the square tiles.
  const edge=-287.51
  const low=(x:number)=>x < -998.25?-299.54:-299.54+.557*(x+998.25)
  const cache=new Map<number,number>()
  const pt=(x:number,z:number):P=>{
    const key=Math.round((x+1040)*500)*32768+Math.round((z+300)*500)
    let y=cache.get(key)
    if(y===undefined){
      y=contact(g,x,z)+.014
      cache.set(key,y)
    }
    return [x,y,z]
  }
  const ribbon=(x:number,u:number,za:number,zb:number,zc:number,zd:number,n:number,tile:boolean)=>{
    let a=pt(x,za),b=pt(u,zb)
    for(let i=1;i<=n;i++){
      const c=pt(u,zb+(zd-zb)*i/n),d=pt(x,za+(zc-za)*i/n)
      const infill=tile&&x>=-1032&&x<-1024&&i>=9&&i<=10&&Math.abs(x+1029.4+(i-9)*.75)<1.56
      const ink=tile&&!infill?(Math.floor((x+1040)/2.5)%2===0?0xe3dfd9:0xe1dcd4):0x999b99
      m.quad(a,d,c,b,ink,tile&&!infill?110:107)
      a=d;b=c
    }
  }
  // The last metre is cut to the diagonal asphalt edge by spurPaving.
  for(let i=5;i<101;i++){
    const x=Math.max(-1036.01,-1038.75+i*.5),u=-1038.25+i*.5
    const stone=!(x>=-1027.25&&x< -1021.25||x>=-1017.25&&x< -1011.25||x>=-1007.75&&x< -1002.25)
    // A shared edge keeps the two paving materials on the same profile.
    ribbon(x,u,low(x),low(u),edge,edge,18,stone)
  }
  m.finishKind=105
  // The west entrance is plain tile. The covers start at the first
  // transverse concrete repair (152), then alternate with the tiles.
  for(const [x,z,r] of [[-1025.88,-291.97,.309],[-1019.964,-292.731,.314],[-1014.009,-293.153,.301],[-1013.142,-290.664,.268],[-1009.743,-293.403,.259]]){
    cover(m,x,contact(g,x,z)+.014,z,r)
  }
}

// 147 shows one short service storey, then the open gallery. The
// half-basement wall is below the native sill of the first storey.
// Keep the first-storey glazing at the rear of the newly exposed gallery.
// Rear walls stay behind the rail. The service-storey windows above
// the parking strip remain legible through the gap below the balcony.
// A horizontal slice through the native roof gives one 4.85 m setback
// per floor at the west end of No. 10. The east return is continuous.
const tenStart=(h:number)=>-1035.67+(h>=21.57?14.55:h>=18.42?9.70:h>=15.27?4.85:0)
function livedIn(m:Lot,to:(x:number,y:number,z:number)=>P,left:number,r:number,i:number){
  const panel=(a:number,b:number,y:number,h:number,z:number,c:number)=>
    m.quad(to(a,y,z),to(b,y,z),to(b,y+h,z),to(a,y+h,z),c,105)
  for(const [k,h]of [2.67,5.82,8.97,12.12,15.27,18.42,21.57].entries()){
    const l=Math.max(left,tenStart(h))
    if(r-l<.139)continue
    const depth=k===0?-300.201:-300.319
    panel(l+.044,r-.048,h+.076,2.625,depth,k===0?0x68534b:0x674943)
    if(r-l<2.31){
      panel(l+.129,r-.122,h+.141,2.27,depth+.031,0x443a34)
      continue
    }
    panel(l+.31,l+1.198,h+.117,2.238,depth+.029,0x373734)
    panel(l+1.312,r-.381,h+.91,1.422,depth+.03,0x343938)
    for(const u of [l+.345,l+1.233,l+1.37,r-.409]){
      panel(u,u+.042,h+.163,2.172,depth+.054,0x786e60)
    }
    panel(l+.334,r-.33,h+2.337,.069,depth+.056,0x4a453e)
    panel(l+1.356,r-.357,h+1.832,.039,depth+.069,0x756f61)
    panel(l+1.356,r-.35,h+.897,.056,depth+.066,0x997f70)
    // The eastern bays and the corner at 154 have the same rails.
    if(k>3&&i%3!==1||k===3&&i%2||k>1&&i>5&&i<10)continue
    const bar=h+2.389,z=-299.762
    m.pipe(to(l+.39,bar,z),to(r-.333,bar,z),.022,0x6e7169,6)
    for(const x of [l+.394,r-.344])m.pipe(to(x,bar,z),to(x,h+2.92,z),.012,0x706b60,5)
    const colors=[0x44434b,0x343941,0xd2d1ca,0x9da9b4,0x80706c,0xe4e3db,0x303239,0xb5aea4,0x424750]
    const n=k>2?4:5+(i*3+k)%3
    for(let j=0;j<n;j++){
      const id=i*19+k*5+j
      const x=l+.66+(r-l-1.25)*j/(n-1),dy=.683+.272*(.5+.5*Math.cos(id*4.63))
      const tint=colors[(k*7+i*2+5*j)%colors.length]
      const P=(u:number,v:number,d=0):P=>to(x+u,bar-v,z+.063*Math.sin(id*1.31+v*2.44)+d)
      m.pipe(P(0,.035),P(0,.143),.009,0xb4ac9e,4)
      m.pipe(P(-.161,.193),P(.162,.193),.009,0xc1b9ad,4)
      for(const sign of [-1,1]){
        const q=(u:number,v:number,d=0)=>P(u*sign,v,d)
        if(id%5===0){
          m.quad(q(.01,.198),q(.158,.198),q(.135,dy+.298),q(.024,dy+.282,.045),0x434850,105)
          m.quad(q(.158,.198),q(.178,.201,-.039),q(.153,dy+.28,-.058),q(.135,dy+.298),0x30323a,105)
        }else{
          m.quad(q(0,.156),q(.17,.208,-.008),q(.14,.403),q(0,.384,.036),tint,105)
          m.quad(q(.17,.208,-.008),q(.222,.333,-.009),q(.172,.432),q(.133,.307,.013),tint,105)
          m.quad(q(0,.384,.036),q(.14,.403),q(.159,dy,-.017),q(0,dy+.025,.03),tint,105)
          m.quad(q(.14,.403),q(.167,.42,-.037),q(.162,dy,-.058),q(.159,dy,-.017),0x635e59,105)
        }
      }
    }
  }
}

function ten(m:Lot,mapX:Align){
  const pt=(x:number,y:number,z:number):P=>[mapX(x,z),y,z]
  const band=(a:number,b:number,lo:number,hi:number,z:number,color:number,k=106)=>
    m.quad(pt(a,lo,z),pt(b,lo,z),pt(b,hi,z),pt(a,hi,z),color,k)
  const strip=(a:number,b:number,y:number,z:number,w:number,h:number,ink:number)=>
    m.beam(pt(a,y,z),pt(b,y,z),w,h,ink)
  const start=-1035.67,end=-988.49,pitch=(end-start)/12
  const white=0xe4dfd2,steel=0xa3a59d,rose=0xbf9684
  const deck=2.67
  m.finishKind=105
  function ac(x:number,y:number,z:number){
    strip(x-.386,x+.386,y,z,.344,.523,0xe4dfd3)
    m.pipe(pt(x+.057,y,z+.173),pt(x+.057,y,z+.202),.216,0x666965,16,true)
    for(let j=-4;j<=4;j++){
      const h=j*.045,d=Math.sqrt(.21**2-h*h)
      m.pipe(pt(x+.057-d,y+h,z+.212),pt(x+.057+d,y+h,z+.212),.007,0xb8b9b1,4)
    }
    for(let j=0;j<6;j++)strip(x-.334,x-.18,y-.16+j*.063,z+.18,.012,.02,0x848982)
    for(const h of [x-.256,x+.256])m.beam(pt(h,y-.293,z-.271),pt(h,y-.293,z+.198),.038,.037,steel)
  }
  for(let i=0;i<12;i++){
    const l=start+i*pitch,r=l+pitch,u=(l+r)*.5
    const service=i!==6&&i!==7
    if(service){
      const shade=i<5?rose:i===11?0xb08d7a:0x987661
      band(l,r,-.083,deck-.325,-300.409,shade)
      band(l,r,-.083,.405,-300.396,0x908779,104)
      for(const a of [l+.207,u+.104]){
        const b=a+1.174
        band(a,b,1.116,2.193,-300.382,0x414340,105)
        for(let j=0;j<3;j++){
          const x=a+(b-a)*j/3,v=a+(b-a)*(j+1)/3
          band(x+.023,v-.023,1.17,2.143,-300.362,[0x585752,0x575859,0x514f4c,0x444749][(i+j)%4],105)
          band(x-.018,x+.016,1.134,2.166,-300.344,steel,105)
        }
        strip(a-.039,b+.04,1.123,-300.319,.121,.069,white)
        strip(a,b,1.976,-300.328,.049,.038,steel)
      }
      ac(l+1.659,1.954,-300.143)
    }
    // Two central basal bays retain their original meter boxes.
    // At both ends the underside stays over 2 m above the tile walk.
    strip(l,r,deck-.124,-299.909,1.418,.274,0xc9c3b6)
    for(const [a,b,d,c]of [[-.31,-.229,-299.222,0xc3beaf],[-.229,-.168,-299.207,0x949d94],
      [-.168,.029,-299.183,white],[.029,.086,-299.168,0xf1ecdb]])band(l,r,deck+a,deck+b,d,c)
    // A continuous recessed strip ties the first gallery to the original
    // second slab, which starts at 5.82 in 614119150.
    band(l,r,5.243,5.507,-299.368,0xd9d6ca)
    for(const h of [5.82,8.97,12.12,15.27,18.42,21.57]){
      const a=Math.max(l,tenStart(h-.5))
      if(a>=r)continue
      band(a,r,h-.475,h+.04,-299.245,white)
      band(a,r,h-.271,h-.191,-299.229,0x879489,105)
      if(a>l)m.quad(pt(a,h-.475,-299.245),pt(a,h+.04,-299.245),
        pt(a,h+.04,-301.022),pt(a,h-.475,-301.022),0xdad7ce,106)
    }
    for(const y of [deck+.253,deck+.482,deck+.708,deck+1.014]){
      const radius=y>deck+.99?.028:.014
      m.pipe(pt(l+.04,y,-299.304),pt(r-.026,y,-299.304),radius,steel,5)
    }
    for(let j=0;j<5;j++){
      const x=l+.097+(pitch-.179)*j/4
      m.pipe(pt(x,deck+.06,-299.304),pt(x,deck+1.024,-299.304),.018,steel,6)
    }
    const x=l+.093
    strip(x-.092,x+.092,4.054,-299.583,.516,2.76,white)
    for(const y of [deck+.591,deck+.851])strip(x-.13,x+.13,y,-299.286,.066,.043,0xb7b4a9)
    // Keep the native metal rails on every level above the first.
    // Only add the square tiled jamb lining and the column shadow.
    for(const h of [5.82,8.97,12.12,15.27,18.42,21.57]){
      const a=Math.max(l,tenStart(h))
      if(a>=r)continue
      const col=a+.093
      band(col-.087,col+.088,h+.036,h+2.697,-299.387,white)
      m.quad(pt(col+.088,h+.036,-299.387),pt(col+.088,h+2.697,-299.387),
        pt(col+.088,h+2.697,-300.336),pt(col+.088,h+.036,-300.336),0xbbafa0,106)
      if(a>l)m.quad(pt(a,h,-299.388),pt(a,h+2.847,-299.388),
        pt(a,h+2.847,-301.056),pt(a,h,-301.056),0xe3ded4,106)
      band(a+.13,r-.015,h+2.321,h+2.668,-299.925,0x483f3a,105)
    }
    livedIn(m,pt,l,r,i)
    if(i%2===0)ac(u+.69,3.474,-299.164)
    else{
      ac(x+.426,3.971,-299.115)
      ac(x+.426,4.675,-299.115)
    }
    if(i%2===0){
      const x=l+.094
      m.pipe(pt(x,.24,-300.129),pt(x,5.369,-300.129),.048,0xa6a395,7,true)
      for(const h of [.91,2.197,4.92])m.pipe(pt(x,h,-300.129),pt(x,h+.068,-300.129),.06,0x888477,7)
    }
  }
}

type Write=(m:Lot,label:string,at:(u:number,v:number)=>P,ink:number)=>void
type Facade=(u:number,y:number,d:number)=>P
const ceramic=0xede9df,trim=0x90a09a,brick=0xd1ad9b,handrail=0xb6b5a9
const floors=[8.97,12.12,15.27,18.42,21.57,25.39]

// The east return in frame 172 has an open rail over each slab and a
// ceramic parapet only at the roof. Match the 12/13 profile and spacing.
function galleryEnd(m:Lot,p:Facade,h:number,cap:boolean){
  const n=25
  const v=(i:number,dy:number,dr=0):P=>{
    // Match the tangent R1.77 and R1.03 quarter turns of the
    // neighbouring 12/13 gallery, retaining all five open rails of 11.
    const a=(i-15)*Math.PI/(i<15?30:20)
    const r=(i<15?1.77:1.03)+dr
    return p(.034+Math.sin(a)*r,h+dy,(i<15?-.599:.141)+Math.cos(a)*r)
  }
  const bands=[[-.501,-.418,-.081,0xb4b2a3],[-.418,-.311,-.027,ceramic],
    [-.311,-.235,.014,trim],[-.235,-.042,.031,ceramic],[-.042,.077,.061,0xf3eee1]]
  if(cap)bands.push([.077,.712,.019,brick],[.712,.774,.03,0xa39784],[.774,.965,.066,ceramic])
  for(let i=0;i<n;i++){
    const j=i+1
    m.tri(p(-.38,h-.501,-.37),v(j,-.501,-.081),v(i,-.501,-.081),0xb3a997)
    m.tri(p(-.38,h+.077,-.37),v(i,.077,.062),v(j,.077,.062),0xdbd7c7)
    for(const [a,b,d,c]of bands){
      m.quad(v(i,a,d),v(i,b,d),v(j,b,d),v(j,a,d),c,106)
      m.quad(v(i,b,d),v(i,b,-.084),v(j,b,-.084),v(j,b,d),c,106)
    }
    if(cap||i===n-1)continue
    if(i%3===0)m.pipe(v(i,.062,-.075),v(i,1.067,-.075),.022,handrail,6)
    for(const y of [.255,.448,.641,.834,1.027]){
      const radius=y>1?.032:.014
      m.pipe(v(i,y,-.075),v(j,y,-.075),radius,handrail,5)
    }
  }
  if(cap)return
  for(const y of [.255,.448,.641,.834,1.027]){
    m.pipe(v(n-1,y,-.075),p(.894,h+y,-.081),.022,handrail,5)
    m.pipe(v(0,y,-.075),p(-1.634,h+y,-1.34),.022,handrail,5)
  }
}

function easternEnds(m:Lot,mapX:Align,write?:Write){
  m.finishKind=105
  // The main wall of each block and the curved wings are distinct.
  // The joining gallery of 11 south of the half circle stays untouched.
  for(const [no,x,z,w,k]of [[10,-988.488,-301.218,12.138,.00422],[11,-1000.571,-328.939,11.285,.00452]]){
    const end=mapX(x,z)
    const p:Facade=(u,y,d)=>[end+d-k*u,y,z-u-k*d]
    const strip=(a:number,b:number,lo:number,hi:number,d:number,ink:number)=>
      m.quad(p(a,lo,d),p(b,lo,d),p(b,hi,d),p(a,hi,d),ink,106)
    // Recesses and slim ceramic piers directly behind the rounded rails.
    strip(0,w,5.792,25.43,.053,brick)
    strip(0,w,25.43,26.157,.055,brick)
    strip(0,w,26.157,26.365,.079,ceramic)
    for(const u of [0,w-.585]){
      strip(u,u+.585,5.76,26.375,.139,ceramic)
      for(const a of [u,u+.585])m.quad(p(a,5.76,-.054),p(a,5.76,.14),p(a,26.374,.14),p(a,26.374,-.054),0xc3bdae,106)
    }
    for(const [i,h]of floors.entries()){
      const top=i===floors.length-1
      galleryEnd(m,p,h,top)
      // Same ceramic lips wrap the solid gable between two returns.
      for(const [y0,y1,d,color]of [[-.483,-.383,.412,0xb6b4ac],[-.383,-.281,.476,ceramic],
        [-.281,-.203,.51,trim],[-.203,.005,.52,ceramic],[.005,.078,.546,0xeceadf]]){
        strip(.711,w-.348,h+y0,h+y1,d,color)
        for(const end of [.711,w-.348])m.quad(p(end,h+y0,.039),p(end,h+y0,d),p(end,h+y1,d),p(end,h+y1,.039),color,106)
        for(const y of [h+y0,h+y1])m.quad(p(.711,y,d),p(w-.348,y,d),p(w-.348,y,.046),p(.711,y,.046),y>h?ceramic:0xb9b3a5,106)
      }
      if(top)continue
      strip(-1.33,.033,h+.099,h+2.71,.081,0x473e38)
      for(const y of [h+1.815,h+2.56])strip(-1.32,.034,y,y+.059,.104,0xbdb6a2)
      strip(-.454,.032,h+1.902,h+2.533,.107,0x4d5755)
      strip(-.545,-.486,h+.07,h+2.697,.118,0xd7cdb8)
    }
    // Continuous horizontal clay tiles on the solid return. In the
    // source asset the balcony parapet material also wrapped this wall.
    const face=.634
    for(const [j,y]of floors.entries()){
      const a=j===0?8.465:floors[j-1]+.091
      strip(.623,w-.521,a,y-.481,face,brick)
      strip(.623,w-.521,y-.48,y-.351,face+.032,0xdad9d3)
      strip(.623,w-.521,y-.35,y-.264,face+.042,trim)
      strip(.623,w-.521,y-.263,y+.092,face+.067,ceramic)
    }
    for(const u of [.209,w-.567]){
      strip(u,u+.568,8.463,26.366,face+.088,ceramic)
      for(const end of [u,u+.568])m.quad(p(end,8.463,.046),p(end,8.463,face+.088),
        p(end,26.366,face+.088),p(end,26.366,.046),0xccc6b6,106)
    }
    strip(.626,w-.516,25.48,26.161,face,brick)
    strip(.626,w-.516,26.161,26.365,face+.041,ceramic)
    const u=w*.598-(no===11?1.527:0),h=no===11?13.392:13.613,r=.378
    m.pipe(p(u,h,face+.007),p(u,h,face+.048),r,0xf4ecdc,28,true)
    m.pipe(p(u,h,face+.049),p(u,h,face+.069),r-.03,0x283d80,28,true)
    write?.(m,String(no),(a,b)=>p(u+(a-.5)*.273,h+.239-b*.491,face+.077),0xf3f0de)
  }
}

// The existing green sorting cabin has five front hatches, the blue
// and black bins and their signs. Retain them under the pale ridge.
function sortingCabin(m:Lot,mapX:Align,write?:Write){
  const x=mapX(-1000.571,-328.939)+2.662
  const p=(u:number,h:number,d=0):P=>[x+d,h,-328.514-u+cabinMove]
  const w=8.251,mid=w*.5
  const ridge=(u:number)=>8.231+.749*(1-Math.abs(u-mid)/(mid+.184))
  m.finishKind=105
  for(const [a,b]of [[-.184,mid],[mid,w+.184]]){
    m.quad(p(a,8.132,.096),p(b,8.132,.096),p(b,ridge(b),.096),p(a,ridge(a),.096),0x7aa444)
    m.quad(p(a,ridge(a),-2.64),p(a,ridge(a),.385),p(b,ridge(b),.385),p(b,ridge(b),-2.64),0x769d46)
    m.beam(p(a,ridge(a),.397),p(b,ridge(b),.397),.083,.098,0xb9d388)
  }
  m.beam(p(-.287,8.203,.4),p(w+.283,8.203,.4),.186,.108,0xc2d897)
  m.beam(p(-.23,8.179,.38),p(-.23,8.179,-2.64),.195,.105,0x97be69)
  for(const u of [.031,w-.067])m.beam(p(u,6.933,.074),p(u,6.933,-.19),.089,2.576,0x82a75f)
  const text='生活垃圾分类点'
  write?.(m,text,(a,b)=>p(mid+(a-3)*.45,8.606-b*.427,.438),0xf3efe1)
  for(const u of [.206,1.184,2.981,4.723,6.457,7.984]){
    m.beam(p(u,6.922,.022),p(u,6.922,-.043),.021,2.3,0x6a994a)
  }
  const stem:P=[sortingLamp[0],contact(m.grade,sortingLamp[0],sortingLamp[1]),sortingLamp[1]]
  const a=(s:number,h:number):P=>[stem[0],stem[1]+h,stem[2]-s]
  m.pipe(a(0,-.035),a(0,3.695),.046,0xe7e4d8,8,true)
  m.pipe(a(0,-.035),a(0,.51),.093,0x75766b,8,true)
  for(const [s,h]of [[-.343,3.498],[.331,2.389]]){
    m.pipe(a(0,h-.151),a(s,h-.151),.037,0xd8d7c9,6)
    m.pipe(a(s,h-.177),a(s,h-.021),.065,0xbaaf80,7,true)
    for(let j=0;j<7;j++){
      const t=(j/7-.5)*Math.PI,u=((j+1)/7-.5)*Math.PI
      const v=(j:number,phi:number):P=>{
        const q=a(s,h+.169+.192*Math.sin(phi)),r=.187*Math.cos(phi)
        q[0]+=r*Math.cos(j*Math.PI/6);q[2]+=r*Math.sin(j*Math.PI/6)
        return q
      }
      for(let i=0;i<12;i++)m.quad(v(i,t),v(i+1,t),v(i+1,u),v(i,u),0xe7d391)
    }
  }
}

// The game has a driveable 4.2 m lorry in this bay. These small
// tricycles stand to its east and leave its doors and spawn clear.
function deliveries(m:Lot,write?:Write){
  m.finishKind=105
  const iron=0x505659,chrome=0xa8adab,tyre=0x272726
  for(const {p,i}of deliveryTrikes(m.grade.surface)){
    const blue=i?0x324d74:0x257060
    const box=(a:number,b:number,d:number,e:number,y:number,h:number,ink:number)=>
      m.beam(p(a,(d+e)*.5,y),p(b,(d+e)*.5,y),e-d,h,ink)
    const line=(a:P,b:P,r=.019,c=iron)=>m.pipe(a,b,r,c,6,true)
    for(const [u,v]of [[-.694,-.448],[-.694,.448],[.991,0]]){
      const rim=(d:number,r:number,y=.25)=>p(u,v+d,y+r)
      m.pipe(rim(-.052,0),rim(.052,0),.246,tyre,16,true)
      m.pipe(rim(-.058,0),rim(.058,0),.174,chrome,16,true)
      m.pipe(rim(-.063,0),rim(.063,0),.126,iron,12,true)
      m.pipe(rim(-.074,0),rim(.074,0),.043,chrome,10,true)
      for(const s of [-1,1])for(let j=0;j<6;j++){
        const a=j*Math.PI/3
        line(rim(s*.065,0),p(u+.141*Math.cos(a),v+s*.065,.25+.141*Math.sin(a)),.009,chrome)
      }
    }
    box(-1.22,.653,-.361,.361,.376,.139,blue)
    box(-1.232,.143,-.498,.498,.533,.106,0xbabeb6)
    box(.047,.47,-.292,.292,.677,.365,blue)
    box(.119,.451,-.393,.393,.849,.091,tyre)
    box(.107,.158,-.365,.365,.98,.267,0x403f3b)
    for(const s of [-1,1]){
      line(p(.995,s*.097,.253),p(.835,s*.097,.811),.031,chrome)
      line(p(.826,s*.097,.791),p(.21,s*.263,.446),.029,blue)
      line(p(.858,s*.092,.784),p(.712,s*.15,1.127),.035,blue)
      line(p(.718,s*.063,1.115),p(.639,s*.34,1.173),.029)
      line(p(.66,s*.256,1.179),p(.613,s*.391,1.183),.029,tyre)
      line(p(.651,s*.259,1.181),p(.747,s*.432,1.416),.011,chrome)
      line(p(.747,s*.432,1.416),p(.728,s*.433,1.447),.061,tyre)
      box(-1.267,-1.218,s*.395-.061,s*.395+.061,.521,.087,0x98282a)
    }
    box(.819,.923,-.126,.126,.858,.196,blue)
    m.pipe(p(.896,0,.868),p(.958,0,.868),.096,0xe7ddc3,11,true)
    if(i){
      // The blue trike has an uncovered load bed and an olive
      // passenger hood. The rear label and taillights face the square.
      for(const s of [-1,1]){
        box(-1.245,.13,s*.501-.019,s*.501+.019,.752,.341,blue)
        box(-1.212,.063,s*.536-.011,s*.536+.011,.741,.254,0xe3dbc2)
        for(let j=0;j<5;j++)line(p(-1.207+j*.317,s*.526,.594),p(-1.207+j*.317,s*.526,1.017),.014,blue)
        line(p(-1.228,s*.52,1.018),p(.14,s*.52,1.018),.022,blue)
      }
      box(-1.266,-1.219,-.503,.503,.741,.335,blue)
      box(-1.275,-1.268,-.467,.467,.758,.254,0xe7dfc8)
      for(const [v,w,y,c]of [[-.436,.332,.799,0xa15e4b],[-.433,.149,.674,0xb19561],[.087,.254,.705,0x9a8e66],[.229,.201,.817,0x574d44]]){
        box(-1.28,-1.276,v,v+w,y,.023,c)
      }
      for(const s of [-1,1])line(p(-1.248,s*.489,.853),p(-1.248,s*.489,1.013),.017,blue)
      line(p(-1.248,-.483,1.013),p(-1.248,.483,1.013),.024,blue)
      const top=(k:number,v:number)=>p(-.152+k*.131,v,1.682-.157*Math.abs(v)-.021*Math.sin(3*k))
      for(let k=0;k<8;k++){
        for(const s of [-1,1]){
          const a=top(k,s*.468),b=top(k+1,s*.468),c=top(k,0),d=top(k+1,0)
          m.quad(a,c,d,b,k%3?0x8d987f:0x9b9e81)
          if(k<4)m.quad(a,b,p(-.152+(k+1)*.131,s*.451,1.088),p(-.152+k*.131,s*.451,1.034),k%2?0x778367:0x908f75)
          if(k===1||k===7)line(a,p(-.152+k*.131,s*.429,.526),.028,blue)
        }
        const v=-.468+k*.117,w=v+.117
        const lower=(d:number)=>p(-.17-.036*Math.sin(22*d),d,.94+.054*Math.sin(8*d))
        m.quad(top(0,v),top(0,w),lower(w),lower(v),[0x8b9679,0x747f67,0x9ba38c,0x888e77][k%4])
      }
    }else{
      box(-1.245,.094,-.521,.521,1.067,.986,0xe7e2d7)
      for(const s of [-1,1]){
        const v=s*.53
        box(-1.244,.092,v-.006,v+.006,.766,.304,blue)
        box(-1.242,.091,v-.007,v+.007,1.421,.073,0xb3524c)
        for(const u of [-1.217,-.569,.065])line(p(u,s*.552,.573),p(u,s*.552,1.578),.018,chrome)
        for(const y of [.602,1.498])line(p(-1.249,s*.552,y),p(.101,s*.552,y),.021,chrome)
        if(s===1)write?.(m,'天猫',(a,b)=>p(-.45-a*.185,.551,1.237-b*.19),iron)
      }
      for(const d of [-.466,.466])line(p(-1.251,d,.578),p(-1.251,d,1.563),.02,chrome)
    }
  }
}

function courierShop(m:Lot,write?:Write){
  m.finishKind=105
  // The gallery nose is at -284.875. Its outer fascia carries the
  // station sign at 11:52.5, with the shutters and approach behind it.
  const p=(x:number,y:number,d=0):P=>[x,y,-284.944-d]
  // North wall, viewed looking south: the text advances to the west.
  const board=(a:number,b:number,y:number,h:number,c:number,d=0)=>m.quad(p(a,y,d),p(b,y,d),p(b,y+h,d),p(a,y+h,d),c)
  const white=0xedece7,ink=0x313943,red=0xb8665c
  const left=-999.23,right=-985.86
  m.beam(p(left,3.758,-.155),p(right,3.758,-.155),.31,.938,0x646661)
  board(left,right,3.312,.904,white,.006)
  board(left,-996.012,3.312,.904,red,.013)
  board(-988.563,right,3.312,.904,red,.013)
  for(const h of [3.31,4.218])m.beam(p(left,h,.036),p(right,h,.036),.063,.042,white)
  write?.(m,'校圆通',(a,b)=>p(-992.035-a*.578,4.061-b*.613,.031),ink)
  write?.(m,'华山区快递服务中心',(a,b)=>p(-996.498-a*.246,3.902-b*.289,.034),0xfff5e6)
  for(let j=0;j<3;j++){
    const x=-998.772-j*.092
    m.quad(p(x,3.613,.032),p(x-.046,3.613,.032),p(x-.121,3.92,.032),p(x-.075,3.92,.032),white)
  }
  const ring=(i:number)=>p(-991.296+.303*Math.cos(i*Math.PI/9),3.757+.322*Math.sin(i*Math.PI/9),.042)
  for(let i=0;i<18;i++)m.pipe(ring(i),ring(i+1),.021,i<9?0x617398:red,6)
  m.beam(p(-991.457,3.898,.051),p(-991.129,3.898,.051),.021,.047,ink)
  m.box(p(-991.296,3.758,.051),.04,.281,.029,ink)
  for(let i=0;i<6;i++){
    const x=-998.72+i*2.38
    m.beam(p(x,3.341,-.527),p(x,3.341,-.029),.073,.065,0x545452)
    m.beam(p(x,3.277,-.531),p(x+1.414,3.277,-.531),.139,.041,0xdee3d5)
  }
}

// The west return stops at x=-1005.682. Keep the 3.78 m doorway
// spacing, roof and animated parcel hatches of 614119148. In 160–162
// the shop canopy is the soffit of a gallery with tiled panels, open
// sections of rail, a dark rear wall, AC brackets and white tile caps.
function sortingGallery(m:Lot){
  m.finishKind=105
  const p=(x:number,y:number,d=0):P=>[x,y,-284.78-d]
  const panel=(l:number,r:number,b:number,t:number,d:number,c:number,k=106)=>
    m.quad(p(l,b,d),p(l,t,d),p(r,t,d),p(r,b,d),c,k)
  const ledge=(l:number,r:number,h:number,d:number,e:number,c:number,k=106)=>
    m.quad(p(l,h,d),p(r,h,d),p(r,h,e),p(l,h,e),c,k)
  const pier=(x:number,l:number,u:number,d:number,e:number,c:number)=>
    m.quad(p(x,l,d),p(x,l,e),p(x,u,e),p(x,u,d),c,106)
  const edge=galleryWest
  const ivory=0xece9e2,green=0x94a49e
  for(const [level,h]of galleryLevels.entries()){
    const end=level===0?galleryStair:-964.842
    const tone=level%2===0?0xe2dfd6:0xe7e4dd
    for(const [a,b,c]of [[-.47,-.405,0xb7b6ac],[-.405,-.296,tone],[-.296,-.192,green],[-.192,.008,ivory],[.008,.041,0xf4f2ec]]){
      panel(edge,end,h+a,h+b,.095,c)
    }
    const top=level>0&&level<5?h-.21:h
    ledge(edge,end,top,-.652,.039,0xb3ac9f,107)
    ledge(edge,end,h+.041,.039,.095,ivory)
    ledge(edge,end,h-.47,.095,-1.654,0x95958e,107)
    pier(end,h-.47,h+.04,.095,-1.653,0xd5d1c6)
    if(level===5)continue
    const run=galleryStair
    const cut=level===4?20.37-.47:h+2.677
    // The original frames sit at z=-283.1. The shadow line and casement
    // reveals stay behind the railing and the locker service opening.
    panel(edge,run,h+.05,cut-.013,-1.44,0x6e5148)
    panel(edge,run,cut-.294,cut,-1.308,0x423a34,105)
    for(const dy of [.234,.47,.694,.925]){
      m.pipe(p(edge,h+dy,.018),p(run,h+dy,.018),dy>.9?.026:.014,dy>.9?0xeee9dd:0xbebfb9,6)
    }
    for(let i=0;i<11;i++){
      const a=-1005.543+i*3.78,b=Math.min(run,a+3.78),w=b-a
      if(w<.6)continue
      const service=a> -979
      panel(a+.073,a+w*.365,h+.093,h+2.269,-1.407,0x363533,105)
      panel(a+w*.414,b-.163,h+.833,h+2.239,-1.412,0x333634,105)
      for(const x of [a+.126,a+w*.356,a+w*.44,a+w*.711,b-.197])
        panel(x-.019,x+.019,h+.916,h+2.234,-1.38,0x8a897d,105)
      panel(a+.036,b-.031,h+2.241,h+2.304,-1.4,0xb6ac99)
      const lo=h+.057,hi=h+.889
      for(let j=0;j<2;j++){
        const u=a+w*(j?.554:.018),v=a+w*(j?.898:.396)
        const col=service?0xc6a190:i%3?0xd0aa99:0xcfa696
        panel(u,v,lo,hi,.061,col)
        panel(u,v,lo,hi,-.087,0xa47d6c)
        for(const x of [u,v]){
          pier(x,lo,hi,.062,-.087,0xb28274)
          m.pipe(p(x,h+.056,.019),p(x,h+.974,.019),.021,0xbcb9ae,5)
        }
        m.beam(p(u-.019,h+.92,.004),p(v+.019,h+.92,.004),.197,.126,ivory)
      }
      // A tiled pier and the uninterrupted drain line at the stair end.
      if(i===7||i===10){
        panel(a-.044,a+.132,h+.043,cut,.037,ivory)
        pier(a-.045,h+.043,cut,.037,-1.413,0xcac3b8)
        pier(a+.133,h+.043,cut,.037,-1.413,0xcac3b8)
        m.pipe(p(a+.212,h+.033,-.055),p(a+.212,cut,-.055),.046,0xadaeaa,7)
      }
      if(level<3){
        for(const x of [a+w*.113,a+w*.567]){
          m.beam(p(x,cut-.065,-1.423),p(x,cut-.065,-.45),.036,.049,0x4f4c45)
          m.beam(p(x,cut-.091,-.514),p(x+.445,cut-.091,-.514),.037,.052,0x625f59)
        }
        if(service&&w>2.1){
          const x=a+.896
          m.box(p(x,h+1.34,.149),.839,.548,.353,0xd0cfc5)
          m.pipe(p(x+.094,h+1.34,.324),p(x+.094,h+1.34,.354),.213,0x717570,14,true)
          for(let j=-3;j<=3;j++){
            const dy=j*.056,dx=Math.sqrt(.214*.214-dy*dy)
            m.beam(p(x+.094-dx,h+1.34+dy,.358),p(x+.094+dx,h+1.34+dy,.358),.012,.013,0xa4a59c)
          }
          for(const u of [x-.297,x+.297])m.beam(p(u,h+1.034,-.127),p(u,h+1.034,.359),.045,.039,0x686764)
        }
      }
    }
    m.beam(p(edge,cut-.074,-.307),p(run,cut-.074,-.307),.133,.127,0x5b5951)
    panel(run,-964.842,h+.072,cut,-1.431,0x9a6e60)
  }
}

export function parcelWalk(m:Lot,mapX:Align=x=>x,write?:Write){
  square(m)
  squareDetails(m)
  easternEnds(m,mapX,write)
  sortingCabin(m,mapX,write)
  courierShop(m,write)
  sortingGallery(m)
  deliveries(m,write)
}

function squareDetails(m:Lot){
  const s=m.grade.surface
  const paving=(a:P,b:P,c:P,d:P,ink:number,kind:number)=>m.quad(a,b,c,d,ink,kind)
  parcelParking(s,paving,paving)
  m.finishKind=104
  plazaLip(s,(a,b,c,d)=>{
    m.quad(a,b,c,d,0xe3dfd9,110)
  },(a,b,c,d)=>m.quad(a,b,c,d,0x9a978d,104))
  for(const [x,z,r]of forecourtWells){
    const y=contact(m.grade,x,z)
    const p=(j:number,rad:number,h:number):P=>[x+rad*Math.cos(j*Math.PI/14),y+h,z+rad*Math.sin(j*Math.PI/14)]
    for(let j=0;j<28;j++){
      const k=j+1
      m.quad(p(j,r,.004),p(k,r,.004),p(k,r,.161),p(j,r,.161),j%5?0x9a9386:0xaaa399)
      m.quad(p(j,r,.161),p(k,r,.161),p(k,r-.112,.161),p(j,r-.112,.161),0xc6c2b7)
      m.quad(p(j,r-.112,.161),p(k,r-.112,.161),p(k,r-.112,.082),p(j,r-.112,.082),0x8d8476)
      m.tri([x,y+.082,z],p(j,r-.111,.082),p(k,r-.111,.082),j%4?0x80694e:0x705a45)
    }
  }
  for(const [x,z] of [forecourtLamp,tenLamp]){
  const h=contact(m.grade,x,z)+.014
  m.finishKind=105
  const shade=0x41494b
  m.pipe([x,h-.02,z],[x,h+5.641,z],.058,shade,9,true)
  m.pipe([x,h,z],[x,h+.34,z],.088,0x3b4242,9)
  m.box([x,h+.023,z],.28,.046,.28,shade)
  m.beam([x,h+5.55,z],[x,h+5.55,z+(x< -1018?.465:-.465)],.071,.079,shade)
  m.box([x,h+5.55,z+(x< -1018?.582:-.582)],.197,.137,.428,0x6e7376)
  m.box([x,h+5.474,z+(x< -1018?.582:-.582)],.175,.024,.393,0xe1dfcd)
  }
}
export function parcelTrees(g:WestGrade,trees:Tree[]){
  for(const [i,[x,z]]of crossingStems.entries()){
    trees.push({p:[x,g.surface.height(x,z)-.065,z],radius:i?4.73:4.28,h:i?12.6:11.57,code:1,white:1.104})
  }
  for(const [i,[x,z]]of shopStems.entries()){
    trees.push({p:[x,contact(g,x,z)-.047,z],radius:i?3.361:3.024,h:i?11.705:10.842,code:1,white:1.035})
  }
  for(const [i,[x,z]]of tenStems.entries()){
    trees.push({p:[x,contact(g,x,z)-.056,z],radius:[4.59,4.39,3.41,4.07][i],h:[12.77,12.08,10.105,11.748][i],code:1,white:.995})
  }
  for(const [i,[x,z]]of forecourtWells.entries()){
    trees.push({p:[x,contact(g,x,z)-.038,z],radius:[3.42,5.16,3.63][i],h:[9.89,11.97,10.78][i],code:i?1:0,white:1.073})
  }
}

type Rubble=(m:Lot,a:number,b:number,at:(s:number,h:number,d:number)=>P,high:(s:number)=>number,tone?:number)=>void

// The white lines at 167 are across the mouth of the uphill spur.
// Cross the junction on its live running surface, just above the overlay.
function spurCrossing(m:Lot){
  const way=onRoad(m.grade.surface,'613986269.0')
  const [lx,lz]=crossingLamp,ly=m.grade.surface.height(lx,lz)
  const lamp=(h:number,t=0):P=>[lx-.609*t,ly+h,lz+.793*t]
  m.finishKind=105
  m.pipe(lamp(-.07),lamp(.29),.091,0xafb2ae,8,true)
  m.pipe(lamp(.281),lamp(5.797),.053,0xd7d8cf,8,true)
  m.pipe(lamp(5.66),lamp(6.286,1.266),.038,0xd7d8cf,7)
  m.beam(lamp(6.282,1.178),lamp(6.389,1.715),.21,.089,0xabaeab)
  m.beam(lamp(6.228,1.228),lamp(6.321,1.691),.187,.032,0xf5f2de)
  m.pipe(lamp(5.579),lamp(5.612,-.791),.034,0xcfcdc4,7)
  m.beam(lamp(5.615,-.718),lamp(5.651,-1.108),.179,.077,0xbec1bd)
  const p=(u:number,d:number):P=>{
    const [x,,z]=way.at(69.127+u,d)
    return [x,m.grade.surface.roadHeight(x,z)+.018,z]
  }
  for(let i=-4;i<=4;i++){
    const u=i*.887
    // Follow the oblique joint at the change of road contacts.
    const n=Math.abs(i)<=2?4:2
    for(let j=0;j<9*n;j++){
      const d=-9.525+j*.256/n,t=d+.256/n
      for(let k=0;k<n;k++){
        const a=u-.232+.464*k/n,b=a+.464/n
        m.quad(p(a,d),p(a,t),p(b,t),p(b,d),i%3?0xf1ede0:0xe5e4d7,107)
      }
    }
  }
}

// The old wall is the row of cuboids in hscourts-east-scene.
// Keep its entire white handrail and place an interlocking stone skin
// against the road face. Surveyed breaks are at the actual block joints.
export function parcelBend(m:Lot,rubble:Rubble){
  ten(m,eastX)
  spurCrossing(m)
  parcelTurf(m.grade.surface,(a,b,c)=>m.tri(a,b,c,0x788c4d,4))
  const chain=[[-995.857,-389.066],[-995.947,-393.002],[-996.276,-399.582],
    [-997.194,-404.837],[-999.446,-409.519],[-1000.016,-410.128],[-1002.935,-413.28]]
  const stations=[0]
  for(let i=1;i<chain.length;i++)stations.push(stations[i-1]+Math.hypot(chain[i][0]-chain[i-1][0],chain[i][1]-chain[i-1][1]))
  const at=(s:number,h:number,d:number):P=>{
    let j=1
    while(j<stations.length-1&&stations[j]<s)j++
    const L=stations[j]-stations[j-1]
    const [x,z]=chain[j-1],u=(chain[j][0]-x)/L,v=(chain[j][1]-z)/L
    const t=s-stations[j-1],f=.051+d+.101*(1-h/wallHeight)
    return [x+u*t+v*f,6.492+h,z+v*t-u*f]
  }
  m.finishKind=104
  const end=stations[stations.length-1]
  for(let j=0;j<chain.length-1;j++){
    const a=stations[j],b=stations[j+1]
    m.quad(at(a,-.089,0),at(a,wallHeight,0),at(b,wallHeight,0),at(b,-.089,0),0x7f827a)
    m.quad(at(a,wallHeight,0),at(a,wallHeight,-.183),at(b,wallHeight,-.183),at(b,wallHeight,0),0xb2b0a5)
    m.beam(at(a,wallHeight+.03,-.077),at(b,wallHeight+.03,-.077),.272,.085,0xb7b3a7)
  }
  for(const s of [0,end])m.quad(at(s,-.061,0),at(s,wallHeight,0),at(s,wallHeight,-.184),at(s,-.061,-.198),0x8c8e87)
  // Small, weathered stones behind the white railing at 12:20–12:23.
  const k=.55
  rubble(m,0,end/k,(s,h,d)=>at(s*k,h*k,d*.55),()=>(wallHeight-.001)/k,.76)
}
