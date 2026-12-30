// SPDX-License-Identifier: MIT
// No. 3, f1337–66. East is +X, the planted bank is on the +Z side.
// Road edge samples drive both the parking deck and its support mesh.
import type {Point as P} from './xiyuanWest'
import type {Batch,Write} from './hs2Inner'
import {innerCrowns} from './hs2InnerCrowns'

type Edge=(x:number)=>{r:number,y:number}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const up=([x,y,z]:P,d:number):P=>[x,y+d,z]
const white=0xe6e3d9,steel=0xb8b7ad
// The W11G survey used the original No. 3 level. Only its absolute
// heights need this correction. Edge already includes the new grade.
const datum=.98

// Keep collision faces on all four sides of an isolated upright.
// The thin ribs, hose and sheet overhangs sit outside the walking surface.
function post(g:Batch,p:P,h:number,w:number,d:number,ink:number){
  if(g.m){g.m.box(up(p,h*.5),w,h,d,ink);return}
  const [x,y,z]=p
  for(const k of [-.5,.5]){
    const a:P=[x+w*k,y,z+d*k],b:P=[x-w*k,y,z+d*k],c:P=[x+w*k,y,z-d*k]
    g.barrier(a,b,up(b,h),up(a,h),ink)
    g.barrier(c,a,up(a,h),up(c,h),ink)
  }
}

// f1334–43. The two emblems sit at the east end of the board, next
// to the palm. The roof curves upwards towards the lane.
function holidays(g:Batch,edge:Edge,write?:Write){
  const {m}=g
  const at=(u:number,h:number,d=0):P=>[-1155.55-u,h+datum,-295.608+.103*u+d]
  const bed=(x:number,t:number):P=>{
    const {r,y}=edge(x)
    return [x,mix(y+.09,-1.66+datum,t),r+.135+t*1.295]
  }
  for(let j=0;j<16;j++){
    const x=-1161.7+6.25*j/16,b=x+6.25/16
    g.floor(bed(x,0),bed(x,1),bed(b,1),bed(b,0),0xc5bdae,110)
    g.face(bed(x,0),bed(b,0),up(bed(b,0),-.26),up(bed(x,0),-.26),0xb1aa95,106)
    g.face(bed(x,1),bed(b,1),up(bed(b,1),-.41),up(bed(x,1),-.41),0x8b806b,104)
  }
  for(const x of [-1161.7,-1155.45]){
    const a=bed(x,0),b=bed(x,1)
    g.face(a,b,up(b,-.41),up(a,-.41),0x9e9481,104)
  }
  for(const u of [0,1.96,4,5.98]){
    const outer=u===0||u===5.98
    post(g,at(u,-2.145),outer?2.825:1.414,outer?.144:.09,outer?.20:.105,0x9a978d)
  }
  if(!m){
    const a=at(0,-.79,-.074),b=at(5.98,-.79,-.074)
    g.barrier(a,b,up(b,1.18),up(a,1.18),steel)
    return
  }
  m.beam(at(.043,-.206),at(5.946,-.206),.131,1.164,0x797771)
  for(const h of [-.747,.319])m.beam(at(0,h,-.046),at(5.98,h,-.046),.105,.084,0x989389)
  for(const u of [.054,5.928]){
    m.beam(at(u-.017,-.202,-.087),at(u+.017,-.202,-.087),.053,1.102,0xcfcabf)
    m.pipe(at(u,-1.713,-.111),at(u,.629,-.111),.013,0xeeeade,6)
  }
  const panel=(u:number,h:number,d=0)=>at(u,h,-.078-d)
  const rect=(u:number,v:number,a:number,b:number,d:number,ink:number)=>
    m.quad(panel(u,a,d),panel(v,a,d),panel(v,b,d),panel(u,b,d),ink,105)
  rect(.08,5.91,-.711,.279,0,0x575451)
  m.quad(panel(.526,-.603,.004),panel(5.84,-.603,.004),panel(5.84,.157,.004),panel(.641,.157,.004),0x731a2c)
  rect(.544,5.84,-.603,-.504,.006,0x8b1832)
  rect(.632,5.846,.162,.178,.009,0xbbb5a9)
  m.quad(panel(.509,-.609,.009),panel(.526,-.609,.009),panel(.641,.163,.009),panel(.623,.163,.009),0xbab8af)
  rect(.149,5.913,-.659,-.63,.006,0x84786c)
  for(const h of [-.69,.252])m.beam(panel(.113,h,.011),panel(5.87,h,.011),.022,.014,0xc6bfb3)
  // f1339–42. The sheet has a dark wine-coloured ground. Thin gold
  // strokes cross in a brighter patch below the slanted numerals.
  for(let i=0;i<42;i++){
    const wave=(j:number,t:number)=>{
      const x=.559+5.268*j/42
      return panel(x,-.509+.079*Math.cos(x*1.72-.753)+t,.013)
    }
    m.quad(wave(i,0),wave(i+1,0),wave(i+1,.025),wave(i,.025),0xf3dcbc,105)
    if(i>=14&&i<29){
      const w=(j:number)=>.057+.061*Math.sin((j-14)*Math.PI/15)+.036*Math.sin(j*1.21)
      m.quad(wave(i,.026),wave(i+1,.026),wave(i+1,w(i+1)),wave(i,w(i)),0xe3cbb7,105)
    }
  }
  for(const [u,h,r] of [[.682,-.31,.026],[2.556,-.201,.022],[2.699,-.084,.013],[3.916,-.167,.019]]){
    const star=(x:number,y:number)=>panel(u+r*x,h+r*y,.022)
    m.quad(star(-1,0),star(0,.29),star(1,0),star(0,-.29),0xffdeaf)
    m.quad(star(0,1.3),star(.22,0),star(0,-1.3),star(-.22,0),0xfff2dd)
  }
  for(const u of [.783,.993]){
    m.pipe(panel(u,.039,.008),panel(u,.039,.016),.094,0xe8e5df,14,true)
    m.pipe(panel(u,.039,.016),panel(u,.039,.021),.072,u<.8?0xb9c9c3:0x333951,12,true)
    m.pipe(panel(u,.039,.021),panel(u,.039,.024),.033,u<.8?0x457067:0xc2c2c0,8,true)
  }
  write?.(m,'元旦快乐',(u,v)=>panel(1.104+.327*u+.109*(.5-v),.029-.414*v+.009*u,.025),0xfff6e9)
  write?.(m,'喜迎新年',(u,v)=>panel(1.317+.102*u+.027*(.5-v),-.403-.093*v,.026),0xf6dec3)
  write?.(m,'2027',(u,v)=>panel(2.813+.229*u+.174*(.5-v),.096-.427*v,.026),0xeac5aa)
  const roof=(u:number,d:number,h=0)=>at(u,.675+.221*d+.061*Math.sin(d*Math.PI)+h,mix(.201,-1.075,d))
  for(let i=0;i<7;i++){
    const a=i/7,b=(i+1)/7
    m.quad(roof(-.087,a),roof(6.076,a),roof(6.076,b),roof(-.087,b),0x8f8b86,105)
    for(const u of [-.087,6.076])m.beam(roof(u,a,-.019),roof(u,b,-.019),.033,.055,0xc7c2b5)
    for(const u of [0,1.003,1.96,2.981,4,5.04,5.98])m.beam(roof(u,a,-.025),roof(u,b,-.025),.035,.048,0x7d7b76)
  }
  for(const d of [0,.458,1])m.beam(roof(-.094,d,-.026),roof(6.08,d,-.026),.054,.06,steel)
  for(const u of [0,5.98])m.beam(at(u,.359,-.047),roof(u,.78,-.05),.052,.067,steel)
}

// f1341–46. The first span turns away beside the palm. Leave the
// rooted area beyond the last stainless upright free of barriers.
function rail(g:Batch,edge:Edge){
  const {m}=g
  // The return runs behind the palm at (-1153.84, -295.09).
  const corners=[[-1154.38,-293.97,.11],[-1152.56,-295.82,.18],[-1146.8,-295.58,.16]]
  for(let j=1;j<corners.length;j++){
    const [x,z,top]=corners[j-1],[u,v,end]=corners[j]
    const dx=u-x,dz=v-z,length=Math.hypot(dx,dz)
    const at=(s:number,d:number,h:number):P=>{
      const t=s/length
      return [mix(x,u,t)-dz*d/length,mix(top,end,t)+h+datum,mix(z,v,t)+dx*d/length]
    }
    const height=(s:number)=>at(s,0,-1.142)[1]-edge(x+dx*s/length).y
    const face=(s:number,h:number,d:number)=>at(s,-.123-d,h-height(s)-1.142)
    const p=at(0,-.123,-.89),q=at(length,-.123,-.89)
    g.barrier(face(0,-.25,0),face(length,-.25,0),q,p,0x6b6455)
    g.floor(p,q,at(length,.133,-.89),at(0,.133,-.89),0xd3aa92,106)
    // F1342–43. The stone continues behind the palm. The polished
    // tube ends much earlier, at the last upright beside the trunk.
    const first=j===1?.39:0
    if(!m){
      const a=at(length*first,0,-.89),b=at(length,0,-.89)
      g.barrier(a,b,up(b,.9),up(a,.9),steel)
      continue
    }
    if(j===1)m.rubble(0,length,face,height,.499)
    else{
      // F1342–45. The battered stonework projects out of the brick
      // return and ends half a metre beyond the final rail upright.
      // Keep the existing vertical retaining wall behind the facing.
      const stone=(s:number,t:number,d=0):P=>{
        const f=s/length
        return [mix(-1152.79,-1146.21,f),
          mix(-.958,mix(-.121,-.029,f),t),
          mix(-296.072,-295.743,f)-.282*(1-t)-d]
      }
      const back=(s:number,t:number)=>at(s,0,mix(-2.13,-1.143,t))
      for(const s of [0,length])
        m.quad(stone(s,0),stone(s,1),back(s,1),back(s,0),0x5f5242,104)
      m.quad(stone(0,1),stone(length,1),back(length,1),back(0,1),0x594e3b,104)
      m.quad(stone(0,0),stone(length,0),stone(length,1),stone(0,1),0x443928,104)
      m.rubble(0,length,(s,h,d)=>stone(s,h/height(s),d),height,.473)
      // Tufts growing out of the joints. Keep the toe off the kerb
      // even at the narrow palm end of the bed.
      for(let k=0;k<67;k++){
        const s=(k+.5)*length/67,h=.78+.154*Math.sin(6.87*k)
        if(Math.sin(k*1.87)>.49)continue
        const [a,b,c]=stone(s,h,.019)
        for(let i=0;i<9;i++){
          const angle=i*2.4+k,r=.055+.049*Math.cos(i*5.47+k)
          const x=r*Math.cos(angle),z=r*Math.sin(angle),y=.08+.071*Math.sin(i*.97+k*1.32)
          const stem:P=[a,b,c],tip:P=[a+x,b+y,c+z]
          m.quad(stem,[a+.45*x-.02,b+.64*y+.012,c+.45*z],tip,
            [a+.48*x+.021,b+.66*y+.014,c+.48*z],i%3?0x42502b:0x62703e)
        }
      }
    }
    // f1343–45. Three courses of narrow pink tiles above the stone.
    // The bottom course is shaded and stained by the planting.
    const n=Math.ceil(length/.063)
    for(let i=0;i<n;i++)for(let k=0;k<3;k++){
      const a=length*i/n+.003,b=length*(i+1)/n-.003
      const h=-1.139+k*.082
      const ink=k===0?0x655445:k===1?0xab8876:i%5===3?0xccaa93:0xc5a38f
      m.quad(at(a,-.13,h),at(b,-.13,h),at(b,-.13,h+.075),at(a,-.13,h+.075),ink,106)
    }
    // The top handrail continues over the paired end tubes of each
    // prefabricated panel. Preserve the earlier return behind the palm.
    const stops=j===1?[first,1]:[0,.273,.534,.782,1]
    const metal=(s:number,h:number,d=0)=>at(s,d,h+.009)
    const start=length*first
    m.pipe(metal(start,0),metal(length,0),.027,0xcfcfc8,8,true)
    m.pipe(metal(start,-.013,-.023),metal(length,-.013,-.023),.006,0x7d817e,4)
    m.pipe(metal(start,.009,-.025),metal(length,.009,-.025),.005,0xf7f4e7,5)
    for(let i=1;i<stops.length;i++){
      const a=length*stops[i-1]+(i===1?(j===1?.022:.117):.049)
      const b=length*stops[i]-(i===stops.length-1?(j===1?.068:.022):.049)
      for(const s of [a,b]){
        m.pipe(metal(s,-.9),metal(s,0),.026,0xd8d8cf,7)
        m.pipe(metal(s,-.903),metal(s,-.86),.036,0x96958b,7,true)
        m.pipe(metal(s,-.866,-.025),metal(s,-.02,-.025),.005,0xf9f8ef,5)
      }
      for(const h of [-.878,-.148])m.pipe(metal(a,h),metal(b,h),.016,0xbebeb5,6)
      const count=Math.round((b-a)/(j===1?.119:.126))
      for(let k=1;k<count;k++){
        const s=mix(a,b,k/count)
        m.pipe(metal(s,-.88),metal(s,-.148),.011,k%3===1?0xbbbdb2:0xdad9cc,5)
      }
    }
    const a=j===1?0:length
    m.quad(at(a,-.123,-.89),at(a,.133,-.89),face(a,-.25,-.256),face(a,-.25,0),0x796d60,104)
  }
}

const stations=[-1135.65,-1131.58,-1127.54,-1123.49,-1119.33,-1115.17,-1111.73,-1108.24]
const eaves=[.29,.355,.384,.41,.437,.505,.55,.592].map(h=>h+datum)
const depth=2.38
type Slab=(x:number,d:number,h?:number)=>P

// F1345–51. The short guard seen between the extinguisher and the
// palm runs back up the west side of the passage to 5. Its west face
// is outside the 2.28 m wide opening, including both stair cheeks.
function courtyardRail(g:Batch){
  const {m}=g
  const p=(t:number,h:number,d=0):P=>[-1131.61-.07*t+d,1.04+.058*t+h,-293.965+1.815*t]
  const a=p(0,-.876),b=p(1,-.876)
  g.barrier(p(0,-1.91),p(1,-1.91),b,a,0x706354)
  if(!m){
    g.barrier(a,b,p(1,0),p(0,0),steel)
    return
  }
  m.beam(p(0,-1.353),p(1,-1.353),.154,.924,0x645b4f)
  m.beam(p(0,-.896),p(1,-.896),.18,.043,0xd6b39a)
  for(let j=0;j<28;j++)for(let k=0;k<3;k++){
    const l=j/28,r=(j+.91)/28,h=-1.163+k*.082
    m.quad(p(l,h,-.08),p(r,h,-.08),p(r,h+.074,-.08),p(l,h+.074,-.08),k===0?0x93725f:0xcfa88f,106)
  }
  for(const t of [0,.121,.94,1]){
    m.pipe(p(t,-.882),p(t,-.04),.026,0xe1ddd0,7)
    m.pipe(p(t,-.043),p(t===1?.981:t,-.009),.026,0xccc9be,7)
  }
  for(let j=1;j<13;j++){
    const t=mix(.121,.94,j/13)
    m.pipe(p(t,-.846),p(t,-.145),.012,0xd5d4c7,5)
  }
  for(const h of [-.844,-.146])m.pipe(p(.121,h),p(.94,h),.017,steel,6)
  m.pipe(p(0,-.009),p(.982,-.009),.029,0xe9e7dd,8)
}

// f1344–51. The low bank continues past the two painted trunks and
// turns behind the white roof. The guard ends at each stair mouth.
function bank(g:Batch,edge:Edge){
  const {m}=g
  courtyardRail(g)
  for(const [x,u,d,w] of [[-1143.61,-1139.52,1.91,2.41],[-1138.26,-1135.65,2.45,2.3],
    [-1135.65,-1131.61,2.3,2.3],[-1128.93,-1111.72,2.3,2.3],[-1108.95,-1108.24,2.3,2.3]]){
    const spans=Math.ceil((u-x)/1.5)
    const at=(t:number,h:number,dz=0):P=>{
      const a=mix(x,u,t),{r,y}=edge(a)
      return [a,y+h,r+mix(d,w,t)+dz]
    }
    for(let i=0;i<spans;i++){
      const s=i/spans,t=(i+1)/spans
      const end=u<=-1135.65,cap=end?1.078:.43
      const a=at(s,cap),b=at(t,cap)
      g.barrier(at(s,-.21),at(t,-.21),b,a,0x64574c)
      if(!m){
        if(!end)g.barrier(a,b,up(b,.928),up(a,.928),steel)
        continue
      }
      m.beam(up(a,-.077),up(b,-.077),.13,.15,0xae8670)
      m.beam(a,b,.16,.045,0xd3a995)
      // At the two outside trees the hedge runs along a tiled plinth.
      // The high metalwork belongs to the more distant return.
      if(end){
        const width=(u-x)/spans
        m.rubble(0,width,(l,h,d)=>at(s+l/(u-x),h,-.028-d),()=>cap-.281,.57)
        const count=Math.ceil((u-x)/(spans*.071))
        for(let j=0;j<count;j++)for(let k=0;k<3;k++){
          const l=mix(s,t,j/count),r=mix(s,t,(j+.915)/count),h=cap-.281+k*.087
          m.quad(at(l,h,-.072),at(r,h,-.072),at(r,h+.081,-.072),at(l,h+.081,-.072),k?0xc8a18c:0x9c7768,106)
        }
        continue
      }
      for(let j=0;j<12;j++){
        const l=mix(s,t,j/12),h=mix(s,t,(j+.91)/12)
        m.quad(at(l,cap-.151,-.067),at(h,cap-.151,-.067),
          at(h,cap,-.067),at(l,cap,-.067),j%3?0xc29b84:0xcdac96,106)
        m.pipe(at(l,cap,.04),at(l,cap+(j?.811:.943),.04),j?.012:.028,0xd5d4c9,5)
      }
      for(const h of [.089,.81,.94])m.pipe(at(s,cap+h,.04),at(t,cap+h,.04),h>.83?.028:.018,steel,6)
      if(i===spans-1)m.pipe(at(t,cap,.04),at(t,cap+.94,.04),.028,white,6)
    }
  }
}

// Front corners triangulated in f1349–58. Two consecutive dividers
// pass the camera at the middle roof seam. The last one precedes the
// fire extinguisher. Keep the two routes to the stair landings clear.
function dividers(g:Batch,floor:Slab){
  const {m}=g
  for(const [x,d,h] of [[-1131.58,.391,-.146],[-1127.36,.38,-.136],[-1123.57,.710,-.15],
    [-1119.66,.346,-.16],[-1111.86,.74,-.05]]){
    const rear=x===-1131.58?1.953:2.051
    const top=h+datum,front=floor(x,d),back=floor(x,rear)
    const a:P=[x,top,front[2]],b:P=[x,top,back[2]]
    g.barrier(front,back,b,a,0xe5e1d8,105)
    if(!m)continue
    m.beam(a,b,.062,.046,0xe4dfd4)
    m.beam(up(front,.048),up(back,.048),.052,.057,0xb2afa7)
    for(const p of [front,back]){
      m.box(up(p,(top-p[1])*.5),.064,top-p[1],.054,0xd5d1ca)
    }
    for(let j=1;j<21;j++){
      const p=floor(x,mix(d,rear,j/21)),height=top-p[1]-.065
      m.box(up(p,height*.5+.041),.027,height,.012,0xcecabe)
      if(j%3===1)m.box([x-.016,top-.068,p[2]],.009,.078,.015,0xaca89f)
    }
  }
}

// f1350–51 and f1358–59. The cylinders hang on the two outside
// posts, in front of the closed red boxes on the opposite uprights.
function fire(g:Batch,floor:Slab,x:number,side:number){
  const {m}=g
  const anchor=side>0?[-1135.19,-.464,-297.835]:[-1108.306,-.36,-286.441]
  const cylinder=(d:number,h:number):P=>[anchor[0],anchor[1]+h+datum,anchor[2]+d]
  if(!m){
    post(g,cylinder(0,-.395),.481,.137,.149,0xa52d32)
    post(g,floor(x+.135*side,1.958,.516),.688,.216,.427,0xa52d32)
    return
  }
  m.pipe(cylinder(0,-.354),cylinder(0,0),.061,0xac1929,12,true)
  m.pipe(cylinder(0,-.006),cylinder(0,.031),.046,0xab1925,9,true)
  m.pipe(cylinder(0,.031),cylinder(0,.067),.023,0xc2a36f,8,true)
  for(const h of [-.31,-.052])m.pipe(cylinder(0,h),cylinder(0,h+.012),.064,0x7f292d,10)
  m.beam(cylinder(-.039,.077),cylinder(.07,.063),.025,.017,0x302e2b)
  m.pipe(cylinder(.012,.058),cylinder(-.088,-.013),.012,0x222323,5)
  m.pipe(cylinder(-.088,-.013),cylinder(-.081,-.284),.012,0x222323,5)
  m.beam(cylinder(-.076,-.366),cylinder(.076,-.366),.145,.031,steel)
  m.box(cylinder(-.063,-.168),.073,.133,.006,0xc0d9cc)
  const leg=floor(x,side>0?.407:.327)
  for(const h of [-.366,-.049]){
    const p=cylinder(0,h)
    m.beam([x,p[1],leg[2]],p,.046,.021,0x962331)
  }
  const cabinet=floor(x+.135*side,1.958,.861)
  m.box(cabinet,.216,.687,.427,0xa52d32)
  const [a,h,z]=cabinet
  m.box([a,h,z-.216],.177,.58,.016,0xae5351)
  m.box([a,h+.085,z-.229],.145,.185,.012,0xe4dbbf)
}

function shelter(g:Batch,edge:Edge){
  const {m}=g
  const floor:Slab=(x,d,h=0)=>{
    const {r,y}=edge(x)
    return [x,y+.026*d/depth+h,r+d]
  }
  dividers(g,floor)
  for(let i=0;i<stations.length;i++){
    const x=stations[i],last=i===stations.length-1
    const px=i===0?x+.15:last?x-.22:x
    for(const d of [i===0?.407:i===5?.951:i===6?.947:.327,2.013]){
      const base=floor(px,d),h=eaves[i]-base[1]-(i===0?.045:.092)
      post(g,base,h,.066,.064,white)
      if(m){
        m.box(up(base,.046),.124,.092,.121,steel)
        m.box(up(base,h-.032),.09,.063,.096,0xc8c5bb)
        const toe=(d<1?1:-1)*(i===5||i===6?.394:.62)
        m.beam(up(base,h-.452),[px,eaves[i]-.117,base[2]+toe],.058,.062,white)
        if(i===0||last)for(let j=0;j<12;j++){
          const p=up(base,.538+j*.11)
          m.box([px-.034,p[1],p[2]],.007,.019,.016,0x4c4c45)
        }
      }
    }
    if(i===0||last)fire(g,floor,px,i===0?1:-1)
    if(last)break
    const b=stations[i+1]
    // F1355–58. Two sheets terminate on opposite sides of a cross
    // gap. The east span is inset from the drain. The paving is continuous.
    const west=i===5?-1115.49:x,east=i===4?-1116.29:i===6?-1108.39:b
    const roof=(s:number,d:number,h=0):P=>{
      const t=(s-west)/(east-west)
      // The corrugated sheets follow three chords. Set the slight
      // outward flare from the two western corners, independently
      // of the narrower vertical supports below.
      const inset=i===5?-290.62:i===6?-288.572:edge(x).r
      const end=i===4?-290.828:i===5?-288.572:i===6?-286.78:edge(b).r
      const z=mix(inset,end,t)
      const rear=mix(edge(west).r,edge(east).r,t)+2.204
      const rake=i===0?-.159*Math.max(0,1-(s-x)/.15):0
      return [s+rake*d,mix(eaves[i],eaves[i+1]-(i===4?.031:0),t)+h-.008*d,mix(z,rear,d/2.204)]
    }
    const n=Math.ceil((b-x)/.29)
    for(let k=0;k<n;k++){
      const l=mix(x,b,k/n),u=mix(x,b,(k+1)/n)
      // The paving and canopy have different sample intervals. A
      // shallow joint below the edge covers their sub-millimetre gaps.
      g.floor(floor(l,-.012,-.006),floor(l,0),floor(u,0),floor(u,-.012,-.006),0x777568,104)
      for(const [start,end] of [[0,.028],[.028,.257],[.257,depth]]){
        const cover=start===.028
        g.floor(floor(l,start),floor(l,end),floor(u,end),floor(u,start),
          cover?0x938f83:0xd3cec0,cover?104:110)
        if(m&&cover){
          const p=(t:number,d:number)=>floor(mix(l,u,t),d,.005)
          for(const f of [.095,.52])m.quad(p(f,.058),p(f,.224),p(f+.126,.224),p(f+.126,.058),0x43433d,104)
          m.quad(p(0,start),p(0,end),p(.028,end),p(.028,start),0x5f5d57,104)
        }
      }
      const l0=floor(l,depth),u0=floor(u,depth)
      g.face(l0,u0,up(u0,-.54),up(l0,-.54),0x928b78,104)
    }
    if(!m)continue
    // Box sections under the canopy carry the arched steel braces.
    for(const p of [px,(west+east)/2,...(i===4?[east-.11]:[])]){
      m.beam(roof(p,.061,-.063),roof(p,2.133,-.063),.066,.077,white)
    }
    for(const d of [.187,1.106,2.009])m.beam(roof(west,d,-.041),roof(east,d,-.041),.06,.066,white)
    for(let j=0;j<9;j++){
      const t=(f:number)=>2.204*(j+f)/9
      for(const [s,v,h,k] of [[0,.13,.026,0],[.13,.71,0,0],[.71,.87,0,.026],[.87,1,.026,.026]]){
        const A=roof(west,t(s),h),B=roof(east,t(s),h),C=roof(east,t(v),k),D=roof(west,t(v),k)
        m.quad(A,B,C,D,h===k?0xece7df:0xc5c1b9,105)
        if(i===0||i===3||i===5)m.quad(A,D,up(D,.021),up(A,.021),0xad5b56,105)
        if(i===4||i===stations.length-2)m.quad(B,C,up(C,.021),up(B,.021),0xad5b56,105)
      }
    }
    m.beam(roof(west,0,.007),roof(east,0,.007),.048,.042,0x9e5049)
    if(i===stations.length-2)m.beam(roof(b-.22,.061,-.063),roof(b-.22,2.133,-.063),.066,.077,white)
  }
  for(const x of [stations[0],stations[stations.length-1]]){
    const a=floor(x,0),b=floor(x,depth)
    g.face(a,b,up(b,-.54),up(a,-.54),0x959183,104)
  }
}

// f1359–66. The second shelter is cantilevered. There are no posts
// along its leading edge. The two white partitions project nearly to
// the drip edge, unlike the dividers in the first shelter.
function redRoof(g:Batch,edge:Edge){
  const {m}=g
  // Register the W11G measurements to the bend at the end of the
  // white shelter. The 1.19 plan scale does not apply to elevations.
  const x=-1104.154,z=-284.421,L=Math.hypot(11.06,9.05)
  const c=1.12317648,s=.39315977,back=2.17
  const at=(t:number,d:number,h:number):P=>[x+c*t-s*d,h,z+s*t+c*d]
  // f1360–61 and f1363–66. Surveyed lip heights at both ends are
  // 2.42 and 2.27 m. The rising edge belongs to the red sheets alone.
  const roof=(t:number,d:number,h=0)=>at(t,d,datum+mix(1.422,1.279,t/L)-.043*d+h)
  const floor=(t:number,d:number,h=0):P=>{
    const {r,y}=edge(x+c*t)
    return d===0?[x+c*t,y+h,r]:at(t,d,y+.014*d+h)
  }
  const grey=0x4b4340,oxide=0x773435
  const cap=(t:number)=>1.295+.054*t/L
  // The adjoining turf ends on a constant-X boundary at both ends.
  // Trim the paving and stone to it, retaining the square roof overhang.
  const paving=(t:number,d:number,h=0)=>d===0?floor(t,0,h):at(t+d*s/c,d,edge(x+c*t).y+.014*d+h)
  const head=(t:number,d=back)=>at(t+d*s/c,d,cap(t))
  // The joint with the new approach is sampled at the road edge.
  for(let j=0;j<60;j++){
    const a=L*j/60,b=L*(j+1)/60
    g.floor(paving(a,0),paving(a,.074),paving(b,.074),paving(b,0),0x8a8378,104)
    g.floor(paving(a,.074),paving(a,back),paving(b,back),paving(b,.074),0xb6b0a2,110)
    const p=paving(a,back),q=paving(b,back)
    g.barrier(up(p,-.48),up(q,-.48),head(b),head(a),0x5c554c)
    g.floor(head(a),head(a,back+.22),head(b,back+.22),head(b),0xa89b85,106)
  }
  for(const t of [0,L]){
    const a=paving(t,0),b=paving(t,back)
    g.face(a,b,up(b,-.36),up(a,-.36),0x998878)
    g.barrier(up(b,-.48),paving(t,back+.22,-.48),head(t,back+.22),head(t),0x79705f)
  }
  const bays=[.803,3.77,7.21,10.6,L-.34]
  for(const t of bays){
    const p=floor(t,1.819),q=roof(t,1.819,-.124)
    post(g,p,q[1]-p[1],.12,.121,grey)
    if(!m)continue
    m.beam(roof(t,.04,-.107),roof(t,2.074,-.107),.102,.113,grey)
    m.beam(up(q,-.702),roof(t,1.056,-.15),.076,.082,grey)
    m.beam(up(q,-.1),roof(t,1.467,-.17),.138,.106,0x5a4a44)
    m.box(up(p,.078),.191,.156,.193,0x93877a)
  }
  for(const t of [4.805,9.598]){
    const a=floor(t,.074),b=floor(t,1.758)
    const p:P=[a[0],datum-.019,a[2]],q:P=[b[0],datum+.009,b[2]]
    g.barrier(a,b,q,p,0xdedbd3,105)
    if(m){
      m.beam(p,q,.054,.052,0xc4bdb2)
      for(const end of [a,b])m.box(up(end,(p[1]-end[1])*.5),.046,p[1]-end[1],.046,0xc0bab0)
      for(let j=1;j<19;j++){
        const r=floor(t,.074+j*1.684/19)
        m.box(up(r,(p[1]-r[1])*.5),.014,p[1]-r[1],.018,0xc7c1b4)
      }
    }
  }
  if(!m)return
  const rise=(t:number)=>cap(t)-paving(t,back)[1]
  m.rubble(0,L,(t,h,d)=>up(head(t,back-d),h-rise(t)),rise,.61)
  m.beam(head(0),head(L),.086,.058,0x8b836e)
  // The corrugations run down the pitch, leaving a scalloped long
  // edge. The dark square purlins can be seen end-on in f1360–61.
  const ridges=106
  for(let j=0;j<ridges;j++){
    const a=L*j/ridges,b=L*(j+1)/ridges
    for(const [u,v,h,k] of [[0,.24,0,.021],[.24,.57,.021,.021],[.57,.81,.021,0],[.81,1,0,0]]){
      const l=mix(a,b,u),r=mix(a,b,v)
      const A=roof(l,0,h),B=roof(r,0,k)
      m.quad(A,B,roof(r,2.13,k),roof(l,2.13,h),h===k?(h?0x964646:0x823c3b):oxide,105)
      m.quad(A,B,up(B,-.014),up(A,-.014),h===k?0xbe746b:0x9b4d46,105)
    }
  }
  for(const d of [.092,.984,2.019]){
    m.beam(roof(0,d,-.029),roof(L,d,-.029),.054,.056,d<.1?0x71675f:grey)
    for(const t of [-.003,L+.003]){
      const p=roof(t,d-.018,-.047),q=roof(t,d+.018,-.047)
      m.quad(p,q,up(q,.037),up(p,.037),0x221f20,105)
    }
  }
}

export function garden(g:Batch,section:Edge,write?:Write){
  holidays(g,section,write)
  rail(g,section)
  bank(g,section)
  shelter(g,section)
  redRoof(g,section)
  if(g.m)innerCrowns(g.m,datum)
}
