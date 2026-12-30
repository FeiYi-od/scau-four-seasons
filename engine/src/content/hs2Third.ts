// SPDX-License-Identifier: MIT
// LS-026, 205503549. 03:43–03:58 looks south-west from the bend
// in Yuehan Road. The far side is the food college. The original site.js
// has the round galleries, the five folding flights, windows, fan drums,
// inscription, handrails and the complete route to the roof. Use its
// local frame (scripts/inspection/ascent/jiaosan/model.ts) throughout.
import type {Section} from './hs2Route'
import type {Point as P} from './xiyuanWest'
import type {SurfaceData} from './surface'
import type {Lot} from '../view/xiyuanWest'
import type {Place} from './huashanGate'

const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const sat=(n:number)=>Math.min(1,Math.max(0,n))
const ease=(n:number)=>{const u=sat(n);return u*u*(3-2*u)}
const cs=Math.cos(-.01345),sn=Math.sin(-.01345)
const plan=(u:number,v:number,h:number):P=>[-739.26+cs*u-sn*v,h,-68.13-sn*u-cs*v]
const up=([x,y,z]:P,h:number):P=>[x,y+h,z]
const lerp=(a:P,b:P,t:number):P=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const road=(x:number)=>-129.64+2.37/124.52*(x+620.24)
const axis=(x:number,z:number)=>x>=-742&&x<=-602&&z>=-136&&z<=-88
const stepLevel=4.628,brick=0x995449,white=0xeeeae0,gray=0x9c998e,iron=0x626563
const arc=(a:number,r:number,y:number):P=>plan(111+r*Math.sin(a),34+r*Math.cos(a),y)
const deg=Math.PI/180
// The existing stair and building datum belong to the indoor route.
// Only flatten the short fan *outside* its footprint. This leaves the
// north entrance, the eastern landing and both road crowns untouched.
const grade:NonNullable<Section['grade']>=(x,z,h)=>{
  if(x< -657||x> -605||z< -125||z> -104)return h
  const reach=ease((x+657)/21)*ease((-605-x)/10)
  const band=ease((z+125)/5)*ease((-104-z)/5.1)*ease((Math.hypot(x+617.27,z+103.05)-2.776)/3.75)
  const datum=1.646+Math.max(0,-620-x)*.0413-Math.max(0,x+620)*.0291
  const slope=mix(h,Math.min(h,datum+.038+Math.max(0,z+124)*.014),reach*band)
  // The original crossfall runs across the entire first tread. A
  // level transition keeps both jambs and its middle at the same rise.
  const foot=ease((x+648.4)/2.4)*ease((-638-x)/2)*ease((z+120.1)/2.1)*ease((-113.8-z)/2.2)
  return mix(slope,2.885,foot)
}
const inscription=plan(117.76,45.62,4.53)
const monument=up(inscription,-2.07)
const stonePoint=(w:number,h:number,d:number):P=>[monument[0]+.674*w+.739*d,h,monument[2]+.739*w-.674*d]

// The five existing carved characters occupy a narrow vertical strip.
// Keep their full geometry and turn the face toward the filmed corner.
const drape:NonNullable<Section['drape']>=(s,p,ink,ox,oy,oz,q,band)=>{
  const span=32768*q
  if(ox+span< -742||ox-span> -602||oz+span< -136||oz-span> -88)return
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const x=ox+q*p[i],z=oz+q*p[i+2]
    if(!axis(x,z))continue
    const y=oy+q*p[i+1],rgb=ink[j]*65536+ink[j+1]*256+ink[j+2],k=ink[j+3]
    if(band===2&&rgb===0x1c1e1f&&x> -621.01&&x< -620.79&&z> -112.42&&z< -111.88&&y>4.8&&y<6.72){
      const a=stonePoint(z-inscription[2],y+monument[1]-inscription[1],x-inscription[0]+.018)
      const u=Math.round((a[0]-ox)/q),v=Math.round((a[2]-oz)/q),h=Math.round((a[1]-oy)/q)
      if(Math.abs(u)<32767&&Math.abs(v)<32767&&Math.abs(h)<32767){p[i]=u;p[i+1]=h;p[i+2]=v}
      continue
    }
    if(k===4&&rgb===0x99b761){
      // A long survey fan ties the east tangent to the buried edge
      // of the palm bed. Another crosses the new bottom landing.
      const fan=x>=-617.8&&x< -613.75&&z> -114.1&&z< -107.8
      const foot=x>=-648.6&&x< -637.88&&z> -119.9&&z< -112.37
      if(fan||foot){
        const h=Math.round((s.height(x,z)-.223-oy)/q)
        if(h>=-32768)p[i+1]=Math.min(p[i+1],h)
      }
      continue
    }
    if(x>=-616.5||x< -737.9||z< -112.71||y<4.06||y>29.69||k!==0)continue
    let color=0,finish=104
    const radius=rgb===0x9b988e&&y<6.02?Math.hypot(x+627.812,z+100.635):0
    if(rgb===0xba7763||rgb===0x9b988e&&radius>8.77&&radius<9.15&&x< -619.6&&z< -104&&y<6.02){
      color=brick;finish=106
    }
    else if(rgb===0xd5d6ce&&x> -620&&x< -618&&z> -104.5&&z< -102&&y<6.79){color=0x646d69;finish=105}
    else if(rgb===0xdcd9ce&&x> -647){color=white;finish=106}
    else if(rgb===0x9fa09e&&x> -647){color=iron;finish=105}
    if(color){
      ink[j]=color>>16;ink[j+1]=color>>8;ink[j+2]=color;ink[j+3]=finish
    }
  }
}

function group(m:Lot|undefined,id:string,place?:Place){
  const deck:number[]=[],wall:number[]=[]
  if(m)m.finishKind=105
  function quad(a:P,b:P,c:P,d:P,tint:number,k=104,support=false,solid=false){
    if(support&&(b[2]-a[2])*(c[0]-a[0])<(b[0]-a[0])*(c[2]-a[2]))[b,d]=[d,b]
    if(m)m.quad(a,b,c,d,tint,k)
    else if(support||solid)(support?deck:wall).push(...a,...b,...c,...a,...c,...d)
  }
  const floor=(a:P,b:P,c:P,d:P,tint:number,k=104)=>quad(a,b,c,d,tint,k,true)
  const face=(a:P,b:P,c:P,d:P,tint:number,k=104)=>quad(a,b,c,d,tint,k,false,true)
  return {m,quad,floor,face,finish(){
    if(deck.length)place?.('hs2-third-'+id+'-deck',deck,true)
    if(wall.length)place?.('hs2-third-'+id+'-wall',wall)
  }}
}
type G=ReturnType<typeof group>

// Retain the original radial wall and stair alignment. Ground below
// the cast sill is up to a metre lower here. Close the exposed plinth.
function gallery(s:SurfaceData,g:G){
  for(let i=0;i<60;i++){
    const a=(-44+2.75*i)*deg,b=a+2.75*deg
    const base=(t:number)=>{
      const p=arc(t,9.015,stepLevel)
      return up(p,s.height(p[0],p[2])-stepLevel-.224)
    }
    const l=arc(a,9.041,4.418),r=arc(b,9.041,4.418)
    // Behind the street planting the first course steps down with the
    // outside grade. Keep the original closed side door and its sill.
    const belt=(t:number)=>arc(t,9.066,mix(3.815,4.418,ease((t-48*deg)/(21*deg))))
    const u=belt(a),v=belt(b)
    g.face(base(a),base(b),v,u,0x918d82,106)
    if(!g.m)continue
    const m=g.m
    if(i<42||i>45){
      m.quad(u,v,r,l,brick,106)
      m.quad(u,v,up(v,.044),up(u,.044),0x898378,104)
    }
    if(i>45)continue
    for(let j=1;j<=5;j++){
      const y=stepLevel+j*3.93
      const edge=(t:number,h:number)=>arc(t,11.272,y+h)
      m.quad(edge(a,-.51),edge(b,-.51),edge(b,-.464),edge(a,-.464),0xaaa699,104)
      m.quad(edge(a,-.458),edge(b,-.458),edge(b,-.431),edge(a,-.431),white,106)
      m.beam(arc(a,11.138,y+.662),arc(b,11.138,y+.662),.023,.025,0xa1a5a1)
    }
  }
  // The front half-flight climbs 1.965 m along 3.52 m, then
  // returns inside the stairwell. No tread or rail is re-created.
  const m=g.m
  if(!m)return
  for(let j=0;j<5;j++){
    const y=stepLevel+3.93*j
    const p=(u:number,h:number)=>plan(u,43.886,y+h)
    m.quad(p(97.2,-.476),p(100.72,1.489),p(100.72,1.853),p(97.2,-.112),white,106)
    m.quad(p(100.72,1.489),p(102.352,1.489),p(102.352,1.853),p(100.72,1.853),white,106)
    m.beam(p(97.2,-.449),p(100.72,1.516),.048,.047,0xb6b1a5)
    m.beam(p(100.72,1.516),p(102.352,1.516),.048,.047,0xb6b1a5)
  }
}

// In 03:46.5–03:48.5 the visible white horizontal stringer stops at
// the black return rail. The next bay is the open space below the
// half-flight, not an extension of the landing over the planting.
// Surveyed junction of the front rail and that flight: (97.15,43.70).
const left=94.005,right=97.15,front=45.506,tread=.357,steps=11
const heelV=front+steps*tread,headY=4.64
const footY=(s:SurfaceData)=>{
  const heel=plan((left+right)*.5,heelV,0)
  return s.height(heel[0],heel[2])+.099
}
const apronX=(u:number)=>plan(u,front,0)[0]

// A level pad carries the original bins. Their frames start at 4.15.
function stairFoot(s:SurfaceData,g:G){
  const edge=(u:number,v:number,y:number)=>plan(u,v,y)
  const down=(a:P):P=>[a[0],s.height(a[0],a[2])-.166,a[2]]
  const toe=(a:P,b:P,tint:number,cap=false)=>{
    g.face(down(a),down(b),b,a,tint,106)
    if(cap&&g.m)g.m.beam(up(a,-.057),up(b,-.057),.097,.112,0xc1b5a1)
  }
  const land=(u:number)=>mix(4.149,headY,sat((u-91.38)/(left-91.38)))
  for(const [a,b] of [[81.46,91.38],[91.38,left],[left,right]]){
    const n=Math.ceil((b-a)/.811)
    for(let k=0;k<n;k++){
      const x=mix(a,b,k/n),r=mix(a,b,(k+1)/n)
      const back=(u:number)=>edge(u,u<left?43.706:43.696,land(u))
      const p=back(x),q=back(r),l=edge(x,front,land(x)),t=edge(r,front,land(r))
      g.floor(p,q,t,l,0xbcae9f,104)
      if(a<left)g.quad(p,q,edge(r,43.696,headY),edge(x,43.696,headY),gray)
      if(a!==left)toe(l,t,0x998778,true)
      if(k===0&&a===81.46)toe(l,p,gray)
      if(k===n-1&&b===right)toe(q,t,gray)
    }
  }
  const low=footY(s)
  for(let i=0;i<steps;i++){
    const v=front+i*tread,b=v+tread
    const h=mix(headY,low,(i+1)/(steps+1)),prev=mix(headY,low,i/(steps+1))
    const a=edge(left,v,h),c=edge(right,v,h),d=edge(right,b,h),f=edge(left,b,h)
    g.floor(a,c,d,f,0xbfb29f)
    g.quad(a,c,up(c,prev-h),up(a,prev-h),0x887565)
    toe(a,f,0x927961)
    toe(c,d,0x927961)
    if(g.m)g.m.beam(up(f,-.018),up(d,-.018),.044,.036,0xd1c4af)
    if(i===steps-1)g.quad(f,d,down(d),down(f),0x857968)
  }
  for(const u of [left-.055,right+.055]){
    const top=edge(u,front,headY),foot=edge(u,heelV,low)
    toe(up(top,.169),up(foot,.169),0x997660,true)
  }
}

// Irregular ochre marker under the palms visible at 03:46. Its face
// follows the original engraved lettering rather than a new font.
function marker(s:SurfaceData,g:G){
  const ground=s.height(monument[0],monument[2])
  const outline=[[-.798,ground-.18],[-.704,3.07],[-.746,3.719],[-.611,4.613],[-.442,4.833],
    [.198,4.87],[.554,4.678],[.688,4.05],[.752,3.372],[.714,ground-.18]]
  const p=(i:number,d:number)=>stonePoint(outline[i][0],outline[i][1],d)
  for(let i=0;i<outline.length;i++){
    const n=(i+1)%outline.length
    const a=p(i,0),b=p(n,0),c=p(n,-.674),d=p(i,-.674)
    g.face(a,b,c,d,i%2?0xc2a788:0xa99375)
    if(g.m){
      g.m.tri(stonePoint(0,3.64,0),a,b,[0xc7af8e,0xc2a987,0xcdb391,0xc7b293][i%4],104)
      g.m.tri(stonePoint(0,3.64,-.674),d,c,0xa38b6c,104)
    }
  }
  if(!g.m)for(const d of [0,-.674])
    g.face(stonePoint(-.64,ground,d),stonePoint(.64,ground,d),stonePoint(.64,4.70,d),stonePoint(-.64,4.70,d),0xaf9875)
}
// Same centreline and two cycle margins as the opposite curb at
// HS-037. Respect the installed campus.js.north route through the middle.
const side=(x:number)=>road(x)+4.95
const recorded=(x:number)=>ease((x+695)/3.8)*ease((-675-x)/4.9)
const parked=(x:number)=>ease((x+702)/2.5)*ease((-663-x)/2.5)
const walkway=(s:SurfaceData,x:number,d:number,h=0):P=>{
  const z=side(x)+d
  const drop=ease((x+691.2)/1.45)*ease((-679.3-x)/1.45)*(1-ease(d/2.85))
  const lip=.025*ease((x+683)/1.8)*ease((-677-x)/1.8)*ease((d-4.7)/1.4)
  const bayDrop=.112*parked(x)*ease((d-3)/1.2)
  const y=s.height(x,z)+.127-Math.max(.099*recorded(x)*ease((d-1.27)/2.36),bayDrop)-.087*drop+lip*(1-parked(x))
  return [x,y+h,z]
}
const trunks=[-740.9,-732.2,-723.5,-714.8,-706.1,-697.4,-688.7,-680,-671.3,-662.6,
  -654,-645.3,-636.6,-627.9,-619.2,-610.5]
// At 03:45, two straight rows of royal palms continue uphill on
// Yuehan Road. Retain the forest IDs, including the old flowering row.
// The offset is transverse to the two surveyed road chords.
const yuehan=(z:number)=>z< -111.61?-600.42+(z+129.71)*1.68/18.1:-598.74+(z+111.61)*9.65/104.56
const palmOffset=5.38
const tree:NonNullable<Section['tree']>=(x,z)=>{
  if(x>=-608&&x< -580&&z>=-126.6&&z< -12){
    const d=x-yuehan(z)
    if(Math.abs(Math.abs(d)-8.04)<.22){
      const along=z< -122?-121.742:z
      const u=yuehan(along)+Math.sign(d)*palmOffset
      return [u,along,3.276+.369*Math.cos(z*.645),14.93+1.43*Math.sin(z*.502),5,z< -51?.041:-.026]
    }
  }
  if(x< -741||x> -608||z< -127||z> -109)return
  if(Math.abs(x+626.7)<.03&&Math.abs(z+111.8)<.03)return [-624.94,-112.98,3.47,6.456,1,.338]
  if(Math.abs(x+614)<.03&&Math.abs(z+111.5)<.03)return [-619.62,-111.907,2.28,9.734,5,.295]
  if(!trunks.some(u=>Math.abs(u-x)<.045)||Math.abs(z-road(x)-6.92)>.47)return
  if(Math.abs(x+610.5)<.035)return [-616.09,-112.73,2.245,4.86,1,.158]
  const u=Math.abs(x+627.9)<.035?-628.83:Math.abs(x+619.2)<.035?-622.71:
    Math.abs(x+636.6)<.035?-634.91:x
  return [u,side(u)+1.925,6.64+.888*Math.sin(u*1.6),14.582+1.36*Math.cos(u*.857),1,.069]
}
const wash=(x:number)=>1.1+.157*Math.cos(x*.726)
const paint:NonNullable<Section['paint']>=(s,heights)=>{
  for(let i=0;i<s.trees.length;i+=6){
    const x=s.trees[i],z=s.trees[i+2]
    if(x>=-608&&x< -580&&z>=-123&&z< -12&&Math.abs(Math.abs(x-yuehan(z))-palmOffset)<.041){
      heights.set(i/6,.999+.112*Math.sin(x))
      continue
    }
    if(x< -741||x> -607||Math.abs(z-side(x)-1.925)>.038)continue
    heights.set(i/6,wash(x))
  }
}

// North edge of the original red forecourt, in ascending X. WSP
// c3ce87a6f63f027e/11, with the short 392b4363ceab0055/31 and
// 2936aa3789e763ff/49 seam at the centre. The east end has 1.5 m
// of exposed masonry above the road. Top-down overlap cannot close it.
const brickEdge:P[]=[
  [-696.158,3.654,-120.486],[-693.852,3.722,-120.454],[-693.3005,3.732,-120.446],
  [-692.398,3.746,-120.434],[-690.5,3.778,-120.408],[-689.336,3.792,-120.394],
  [-687.6,3.81,-120.37],[-684.784,3.814,-120.332],[-684.7,3.8155,-120.331],
  [-684.67,3.816,-120.33],[-681.8,3.832,-120.292],[-680.138,3.842,-120.27],
  [-679,3.828,-120.254],[-677.04,3.808,-120.228],[-676.1,3.798,-120.214],
  [-673.408,3.766,-120.18]
]
function northLip(s:SurfaceData,m:Lot,x:number,r:number){
  function edge(u:number){
    const i=brickEdge.findIndex(p=>p[0]>=u),a=brickEdge[i-1],b=brickEdge[i]
    return lerp(a,b,(u-a[0])/(b[0]-a[0]))
  }
  // Clip the two rendered triangles on their existing planes just
  // inside the masonry. Neither the deck nor the tree beds change.
  const a=walkway(s,x,5.026,-.01),b=walkway(s,r,5.026,-.01)
  const c=walkway(s,r,5.99,-.01),d=walkway(s,x,5.99,-.01)
  const l=edge(x),h=edge(r)
  const dz=l[2]+.023-a[2],ez=h[2]+.023-b[2]
  const left=lerp(a,d,dz/(d[2]-a[2])),right=lerp(b,c,ez/(c[2]-b[2]))
  const cut=lerp(a,c,dz/(c[2]-h[2]-.023+dz))
  m.tri(a,left,cut,0xbb9985,106)
  m.tri(a,cut,right,0xbb9985,106)
  m.tri(a,right,b,0xbb9985,106)
  // Turn the cap into the brick, leaving an overlap wider than the
  // packed 2 mm lattice. The side faces the player arriving from -Z.
  const rim=[l,...brickEdge.filter(p=>p[0]>x&&p[0]<r),h]
  const top=([u,y,z]:P):P=>[u,y+.004,z-.006]
  const back=([u,y,z]:P):P=>[u,y-.006,z+.018]
  const foot=([u,,z]:P):P=>[u,walkway(s,u,5.026,-.01)[1]-.08,z-.006]
  for(let i=1;i<rim.length;i++){
    const p=rim[i-1],q=rim[i]
    m.quad(foot(p),top(p),top(q),foot(q),0x956753,106)
    m.quad(top(p),back(p),back(q),top(q),0xb38772,106)
  }
}

function street(s:SurfaceData,g:G,u:number,v:number){
  const n=Math.ceil((v-u)/.655)
  // Cut the cycle pad on the two actual stringer lines. The entire
  // front edge is shared with the landing. Only the wings go past
  // the bottom riser, so there is no second walk below the steps.
  const start=apronX(81.46),last=apronX(right),first=apronX(left)
  const cuts=Array.from({length:n+1},(_,i)=>mix(u,v,i/n))
  for(const x of [start,first,last,-637.72,-613.16])if(x>u&&x<v)cuts.push(x)
  cuts.sort((a,b)=>a-b)
  const panel=(a:number,b:number,d:number,e:number,c:number,k=104,h=0)=>
    g.floor(walkway(s,a,d,h),walkway(s,b,d,h),walkway(s,b,e,h),walkway(s,a,e,h),c,k)
  for(let i=0;i<cuts.length-1;i++){
    const x=cuts[i],r=cuts[i+1],mid=.5*(x+r)
    const a=walkway(s,x,0),b=walkway(s,r,0)
    g.quad(up(a,-.348),up(b,-.348),b,a,0x9e9486)
    panel(x,r,0,.193,0xd2cfc1)
    panel(x,r,.193,.833,0xbeb6aa,104,-.013)
    const bed=(mid< -621.482||mid> -616.42)&&Math.abs(mid+685.5)>4.26
    if(bed){
      panel(x,r,.833,1.016,0x967765,106)
      panel(x,r,1.016,2.921,0x889150,4,-.044)
      panel(x,r,2.921,3.098,0xa58875,106)
    }else{
      panel(x,r,.833,1.841,0xbba491,106)
      panel(x,r,1.841,3.098,0xb49b8c,106)
    }
    const forecourt=g.m&&mid>=-694.3&&mid< -673.84
    panel(x,r,3.098,4.062,0xbb9985,106,-.01)
    panel(x,r,4.062,5.026,0xbb9985,106,-.01)
    if(forecourt&&g.m)northLip(s,g.m,x,r)
    else{
      panel(x,r,5.026,5.99,0xbb9985,106,-.01)
      panel(x,r,5.99,6.954,0xbb9985,106,-.01)
    }
    const onPad=mid>=start&&mid< -637.72
    const opening=mid>=first&&mid<last
    const outer=(x:number,t:number):P=>{
      const inner=side(x)+6.954
      const padEnd=(x:number)=>plan((x+739.26+sn*front)/cs,front,0)[2]
      const limit=x<start?mix(-112.18,padEnd(x),ease((x-start+1.7)/1.7)):
        x<last?padEnd(x):x< -637.72?mix(padEnd(x),planterZ(0),ease((x-last)/(-637.72-last))):
        x> -613.16?-116.046:planterZ((x+637.72)/24.56)
      const reach=ease((x+739.3)/4.21)*(1-parked(x))*ease((-609.73-x)/3.521)
      const end=mix(inner+1.14,limit,reach)
      const xb=mix(x,x-sn*(heelV-front),ease((x-start)/2.4)*ease((-637.72-x)/2.5))
      const zb=mix(mix(inner,end,.4),padEnd(x)-cs*(heelV-front),ease((x-start)/2.4)*ease((-637.72-x)/2.5))
      const px=onPad?(t<=.4?mix(x,xb,t/.4):mix(xb,x,(t-.4)/.6)):x
      const z=onPad?(t<=.4?mix(inner,zb,t/.4):mix(zb,end,(t-.4)/.6)):mix(inner,end,t)
      const apron=walkway(s,x,6.954,-.01)[1]-s.height(x,inner)
      const h=s.height(px,z),y=h+mix(apron,mix(.059,.012,parked(px)),t)
      const flat=onPad?ease((x-first+1.34)/1.34)*ease((last+1.34-x)/1.34)*ease(t/.4)*ease((.8-t)/.4):0
      return [px,mix(y,footY(s),flat),z]
    }
    const bay=mid< -614.65&&mid> -673.84||mid< -694.3&&mid> -712
    // Across the north entrance the original red forecourt already covers
    // the entire outer strip (checked in bake_jiaosan_turf.py). Keep the
    // support, tree beds and both bike bays. Draw just the brick here.
    for(let j=0;j<(forecourt?0:opening?2:5);j++){
      const a=j/5,b=(j+1)/5
      g.floor(outer(x,a),outer(r,a),outer(r,b),outer(x,b),bay?0xb89b86:0x878d59,bay?106:4)
    }
    if(mid>=last&&mid< -637.72){
      const grass=(x:number,t:number)=>{
        const p=outer(x,1)
        const end=mix(-110.61,-109.08,ease((x-last-1.48)/(-637.72-last-1.48)))
        const z=mix(p[2],end,t)
        return [x,s.height(x,z)+mix(.059,.095,ease(t)),z] as P
      }
      for(let j=0;j<6;j++){
        const a=j/6,b=(j+1)/6
        g.floor(grass(x,a),grass(r,a),grass(r,b),grass(x,b),0x858d53,4)
      }
    }
    if(!g.m)continue
    if(bed&&i%2===0)for(let j=0;j<4;j++)
      g.m.plant(walkway(s,mid,1.16+j*.491,-.039),.292+g.m.rand()*.241,j===2?2:5)
    if(i%2===0)
      g.quad(walkway(s,x,0,.002),walkway(s,x+.018,0,.002),walkway(s,x+.018,.193,.002),walkway(s,x,.193,.002),0x867e75)
  }
}

// Follow the south-east curb around the small palm island. The arc
// begins where the boulevard's full-width strip ends. It stays outside
// both road crowns and tapers into the original Yuehan footpath.
function corner(s:SurfaceData,g:G){
  const at=(t:number,d:number,h=0):P=>{
    const r=4.51*(1-d/8.84),angle=t*Math.PI*.5
    const x=-609.73+r*Math.sin(angle),z=side(x)+d+r*(1-Math.cos(angle))
    const level=.127+h-.058*sat((d-6.954)/1.14)
    return [x,s.height(x,z)+mix(level,.024,ease((t-.613)/.387)),z]
  }
  for(let i=0;i<18;i++){
    const a=i/18,b=(i+1)/18
    const l=at(a,0),r=at(b,0)
    g.quad(up(l,-.23),up(r,-.23),r,l,0x999385)
    const pad=(d:number,e:number,color:number,kind:number,h=0)=>
      g.floor(at(a,d,h),at(b,d,h),at(b,e,h),at(a,e,h),color,kind)
    pad(0,.193,0xd2cfc1,104)
    pad(.193,.833,0xbeb6aa,104,-.013)
    pad(.833,1.016,0x967765,106)
    pad(1.016,2.921,0x889150,4,-.044)
    pad(2.921,3.098,0xa58875,106)
    for(let j=0;j<4;j++)pad(3.098+.964*j,3.098+.964*(j+1),0xbb9985,106,-.01)
    pad(6.954,8.094,0x878d59,4,-.01)
    if(g.m&&i%2===0)for(const d of [1.29,2.34])g.m.plant(at(a,d,-.046),.33+.22*g.m.rand(),5)
  }
}

// Swept corner of Huanghe West into Yuehan. The right-hand fan picks
// up the exact end of the last 18 panels. On the other side the curb
// drops across the branch past the first tree.
function palmWalk(s:SurfaceData,g:G,sign:number){
  const west=sign<0
  const start=west?-115.25:-124.54
  const palmZ=west?[-116.3,-107.7,-99,-90.3,-81.7,-73,-64.3,-55.7]:
    [-121.742,-109.1,-100.5,-91.8,-83.2,-74.5,-65.8,-57.2]
  const sample=(z:number,d:number,h=0):P=>{
    const x=yuehan(z)+sign*d
    const cross=west?1:ease((Math.abs(z+113.62)-1.21)/1.21)*ease((z+124.54)/1.63)
    const rise=mix(.029,.127+h,cross*ease((-49.83-z)/4.52))
    return [x,s.height(x,z)+rise,z]
  }
  type Slice=(d:number,h?:number)=>P
  const strip=(p:Slice,q:Slice,bed:boolean)=>{
    const lane=3.657
    const l=p(lane),r=q(lane)
    g.quad(up(l,-.273),up(r,-.273),r,l,0x928b80)
    const pad=(u:number,v:number,color:number,k:number,h=0)=>
      g.floor(p(u,h),q(u,h),q(v,h),p(v,h),color,k)
    pad(lane,3.855,0xd1cec0,104)
    pad(3.855,4.62,0xbcb6a9,104,-.012)
    pad(4.62,6.14,bed?0x6e7746:0xbeb9ac,bed?4:104,bed?-.034:-.012)
    pad(6.14,7.28,0xc4baac,104,-.012)
    pad(7.28,8.32,0xc1b6aa,104,-.012)
    g.quad(p(8.32,-.012),q(8.32,-.012),q(8.32,-.241),p(8.32,-.241),0x998d7c)
    if(!bed||!g.m)return
    for(const d of [4.655,6.105])g.m.beam(p(d,-.015),q(d,-.015),.079,.033,0xa09989)
  }
  if(west){
    const end=(t:number):Slice=>(d,h=0)=>{
      const w=(d-3.657)*8.094/4.663,r=4.51*(1-w/8.84)
      const x=-609.73+r,z=side(x)+w+r
      return lerp([x,s.height(x,z)+.024,z],sample(start,d,h),t)
    }
    for(let i=0;i<9;i++)strip(end(i/9),end((i+1)/9),i>=4)
  }
  const breaks=[start,-49.83]
  for(let z=start+.92;z< -50.05;z+=.92)breaks.push(z)
  for(const v of palmZ)if(v>start)breaks.push(v-.774,v+.774)
  breaks.sort((a,b)=>a-b)
  for(let i=1;i<breaks.length;i++){
    const u=breaks[i-1],v=breaks[i],mid=(u+v)*.5
    strip((d,h)=>sample(u,d,h),(d,h)=>sample(v,d,h),palmZ.some(a=>Math.abs(mid-a)<.774))
  }
  if(!g.m)return
  const m=g.m
  for(const z of palmZ){
    const x=yuehan(z)+sign*palmOffset
    const y=s.height(x,z)+.091
    const root=(i:number,h:number,r:number):P=>[x+r*Math.cos(i*Math.PI/6),y+h,z+r*Math.sin(i*Math.PI/6)]
    for(let i=0;i<12;i++){
      const white=i<4?0xe2dfd3:i<7?0xbcb9aa:0xf1ece0
      const r=.279+.03*Math.cos(i*5.4+z)
      m.quad(root(i,-.032,r),root(i,.213,.205),root(i+1,.213,.205),
        root(i+1,-.032,.279+.03*Math.cos((i+1)*5.4+z)),white)
    }
  }
}

// Narrow masonry return around the low lawn, then the silver handrail
// and paired rosettes outside the curved hall at 03:45.5–03:46.5.
function lawn(s:SurfaceData,g:G){
  const edge=[[-613.16,-116.046],[-611.17,-116.16],[-609.44,-116.39],[-608.11,-115.917],
    [-607.536,-115.194],[-607.376,-113.522],[-607.21,-111.665],[-607.045,-109.88],[-606.866,-107.965]]
  const p=(i:number,t:number,h:number):P=>{
    const [x,z]=edge[i],l=edge[Math.max(0,i-1)],r=edge[Math.min(edge.length-1,i+1)]
    const d=Math.hypot(r[0]-l[0],r[1]-l[1])
    return [x-(r[1]-l[1])*t/d,s.height(x,z)+h,z+(r[0]-l[0])*t/d]
  }
  for(let i=0;i<edge.length-1;i++){
    const j=i+1
    g.face(p(i,0,-.162),p(j,0,-.162),p(j,0,.279),p(i,0,.279),0x928a7e,106)
    g.floor(p(i,0,.279),p(j,0,.279),p(j,.172,.279),p(i,.172,.279),0xc4bcaa)
    g.quad(p(i,.172,.279),p(j,.172,.279),p(j,.172,-.154),p(i,.172,-.154),0x8a8271)
    if(!g.m)continue
    if(i>=4)for(let k=0;k<8;k++){
      const u=k/8,t=.54+.126*Math.sin(k*3.212)
      g.m.plant(lerp(p(i,t,-.016),p(j,t,-.016),u),.641+.255*g.m.rand(),3)
    }
    if(i<5)continue
    for(const h of [.524,.926])g.m.pipe(p(i,.095,h),p(j,.095,h),.023,0xb6bab2,6)
    for(const k of i===5?[i,j]:[j])g.m.pipe(p(k,.095,.273),p(k,.095,.969),.037,0xb6bab2,7,true)
  }
  const m=g.m
  if(!m)return
  for(const [x,z,r] of [[-611.214,-115.22,.721],[-612.578,-115.119,.611]]){
    const h=s.height(x,z)
    m.pipe([x,h-.077,z],[x,h+.421,z],.124,0x6a5542,7)
    for(let i=0;i<28;i++){
      const a=i*2.398,u=i/28
      const leaf=(d:number,t:number,y:number):P=>[x+r*(Math.cos(a)*d-Math.sin(a)*t),h+.348+y*r,
        z+r*(Math.sin(a)*d+Math.cos(a)*t)]
      const b=leaf(.066,0,-.074),tip=leaf(.937-.713*u,0,.192+u)
      const l=leaf(.555-.269*u,-.081,.114+.605*u),v=leaf(.555-.269*u,.081,.114+.605*u)
      m.tri(b,l,tip,i%2?0x748451:0x637543,104)
      m.tri(b,tip,v,i%2?0xa1a76b:0x88965a,104)
    }
  }
}
const crowns:NonNullable<Section['crowns']>=(s,trees)=>{
  // The lower crowns hide the wedge behind the palm trunks. Keep the
  // two doorways, the carved stone and the stair axis clear.
  for(const [x,z,radius,h] of [[-611.17,-105.99,4.55,9.684],[-615.36,-108.997,2.925,6.125],
      [-608.845,-98.26,5.977,13.43],[-609.12,-89.07,5.48,12.615],[-609.67,-80.3,6.316,13.52],
      [-585.31,-106.725,6.717,14.936],[-584.26,-99.417,6.34,13.77],[-626.18,-113.6,2.22,4.13]]){
    const y=s.height(x,z)+(x< -623?.239:-.052)
    trees.push({p:[x,y,z],radius,h,code:1,white:0})
  }
}

// The shallow planter between the tiled cycle pad and Teaching Building
// 3 is capped under the engraved stone. Blend both ends into the verge.
const planterZ=(i:number)=>-116.456+.41*Math.cos(i*Math.PI*2)
function planter(s:SurfaceData,g:G){
  const edge=(i:number,t:number):P=>{
    const x=mix(-637.72,-613.16,i),d=ease(i*3.92)*ease((1-i)*2.59)
    const z=mix(planterZ(i),-109.08,t)
    const h=s.height(x,z)
    return [x,h+.095+d*(.263+.048*ease(t/.53)),z]
  }
  for(let i=0;i<38;i++){
    const a=i/38,b=(i+1)/38,u=edge(a,0),v=edge(b,0)
    const base=([x,,z]:P):P=>[x,s.height(x,z)-.137,z]
    g.face(base(u),base(v),v,u,0xa49987,104)
    if(g.m)g.m.beam(u,v,.189,.126,0xc2b6a4)
    for(let j=0;j<6;j++){
      const h=j/6,k=(j+1)/6
      g.floor(edge(a,h),edge(b,h),edge(b,k),edge(a,k),0x8c9557,4)
    }
    if(g.m)for(let j=0;j<4;j++)g.m.plant(edge(a,.09+j*.038),.29+g.m.rand()*.234,5)
  }
}

// The small opening on the east tangent has an existing 4.64 m sill
// and no outside support. Run the return to the soil, without covering
// the neighbouring window recesses or adding a second stair flight.
function eastReturn(s:SurfaceData,g:G){
  const angle=76.5*deg
  const at=(t:number,w:number):P=>{
    const r=mix(8.776,14.897,t)
    const a=arc(angle+Math.atan2(w,r),Math.hypot(r,w),stepLevel+.012)
    const h=s.height(a[0],a[2])
    const end=arc(angle,14.897,0)
    const grade=mix(4.64,s.height(end[0],end[2])+.045,t)
    a[1]=mix(Math.max(h+.021,grade),h+.018,ease((t-.83)/.17))
    return a
  }
  for(let i=0;i<14;i++){
    const a=i/14,b=(i+1)/14
    for(let j=0;j<4;j++){
      const w=mix(-.836,.836,j/4),u=mix(-.836,.836,(j+1)/4)
      g.floor(at(a,w),at(b,w),at(b,u),at(a,u),0x978677,106)
    }
    for(const w of [-.836,.836]){
      const p=at(a,w),q=at(b,w)
      g.quad(p,q,up(q,-.93),up(p,-.93),0x837c6c)
    }
  }
}

function bollards(s:SurfaceData,g:G){
  // Six stone balls at the dropped curb. Keep the north spawn and
  // its branches clear, including the west staircase to the roof.
  for(let i=0;i<6;i++){
    const x=-689.47+i*1.786,a=walkway(s,x,.477,-.022),{m}=g
    const p=(u:number,h:number,d:number):P=>[x+u,a[1]+h,a[2]+d]
    if(!m){
      for(let k=0;k<8;k++){
        const b=p(.209*Math.cos(k*Math.PI/4),-.088,.209*Math.sin(k*Math.PI/4))
        const c=p(.209*Math.cos((k+1)*Math.PI/4),-.088,.209*Math.sin((k+1)*Math.PI/4))
        g.face(b,c,up(c,.605),up(b,.605),gray)
      }
      continue
    }
    m.pipe(a,up(a,.092),.239,0xa79f90,12,true)
    const ball=(j:number,k:number)=>{
      const u=(j-3)*Math.PI/6,v=k*Math.PI/7
      return p(Math.cos(v)*Math.cos(u)*.252,.333+Math.sin(u)*.254,Math.sin(v)*Math.cos(u)*.252)
    }
    for(let k=0;k<14;k++)for(let j=0;j<6;j++)
      m.quad(ball(j,k),ball(j+1,k),ball(j+1,k+1),ball(j,k+1),j>1?0xb9b6ac:0x97958b,104)
  }
}

// The original street lamp's collision socket is registered by
// hs2Boulevard. The lower arm faces the corner and its main head
// projects towards the traffic lanes. Keep this one common base.
function frontLamp(m:Lot){
  const p=(u:number,h:number,d=0):P=>[-619.149+u,1.824+h,-120.92+d]
  const white=0xe3e2d8,metal=0x919793
  m.pipe(p(0,-.098),p(0,.443),.117,metal,10,true)
  m.pipe(p(0,.427),p(0,.49),.143,white,10,true)
  m.pipe(p(0,.473),p(0,3.419),.065,white,9,true)
  m.pipe(p(0,3.399),p(0,7.564),.053,white,9,true)
  m.pipe(p(0,3.118),p(.381,3.297,.182),.034,white,6)
  m.beam(p(.292,3.285,.146),p(.695,3.377,.328),.174,.059,white)
  m.beam(p(.389,3.266,.183),p(.641,3.319,.301),.123,.032,0xfaf6e6)
  m.pipe(p(0,6.545),p(-.604,7.104,-1.109),.044,white,7)
  m.pipe(p(0,7.29),p(-.487,7.017,-.875),.022,white,6)
  m.beam(p(-.516,7.047,-.958),p(-.818,7.208,-1.518),.23,.086,white)
  m.beam(p(-.587,7.02,-1.082),p(-.781,7.131,-1.444),.179,.036,0xfff9e5)
}

function boxes(s:SurfaceData,g:G){
  for(const x of [-640.75,-633.304,-626.213]){
    const a=walkway(s,x,3.582,-.026)
    const p=(u:number,h:number,d:number):P=>[x+u,a[1]+h,a[2]+d]
    const {m}=g
    if(!m){
      const a=p(-.683,-.11,-.312),b=p(.683,-.11,-.312),c=p(.683,-.11,.312),d=p(-.683,-.11,.312)
      for(const [l,r] of [[a,b],[b,c],[c,d],[d,a]])g.face(l,r,up(r,.66),up(l,.66),brick)
      continue
    }
    m.box(p(0,.193,0),1.34,.573,.606,0x4a3834)
    for(let i=0;i<4;i++)m.box(p(0,.058+i*.117,0),1.363,.109,.64,0x843f37)
    for(const sign of [-1,1])m.box(p(sign*.585,.19,-.327),.048,.477,.034,0x582c28)
    for(let j=0;j<9;j++)m.plant(p(j*.127-.508,.433,.114*Math.sin(j)),.303+.172*m.rand(),3)
  }
}

// The silver pedal cycle in front of the first banyan is side-on to
// the camera. Thin open tyres, the sprocket and the small rear rack are
// visible between the parked scooters in the 03:46–03:47 turn.
function pedalCycle(s:SurfaceData,g:G,x:number){
  const {m}=g
  const l=walkway(s,x-.509,.67,-.013),r=walkway(s,x+.509,.67,-.013)
  const p=(v:number,h:number,t=0):P=>{
    const a=lerp(l,r,v/1.018+.5)
    return [a[0],a[1]+h,a[2]+t+.133*h]
  }
  if(!m){
    const pts=[p(-.674,.063,-.106),p(.674,.063,-.106),p(.674,.063,.196),p(-.674,.063,.196)]
    for(let i=0;i<4;i++){
      const a=pts[i],b=pts[(i+1)%4]
      g.face(a,b,up(b,.781),up(a,.781),iron)
    }
    return
  }
  const rim=0xc3c3b7,dark=0x222728,frame=0x5c7476
  for(const v of [-.509,.509]){
    const wheel=(i:number,r:number,t:number)=>p(v+r*Math.cos(i*Math.PI/11),.322+r*Math.sin(i*Math.PI/11),t)
    for(let i=0;i<22;i++){
      m.quad(wheel(i,.322,-.022),wheel(i+1,.322,-.022),wheel(i+1,.322,.022),wheel(i,.322,.022),dark)
      for(const t of [-.022,.022]){
        m.quad(wheel(i,.322,t),wheel(i+1,.322,t),wheel(i+1,.291,t),wheel(i,.291,t),dark)
        m.quad(wheel(i,.291,t),wheel(i+1,.291,t),wheel(i+1,.274,t),wheel(i,.274,t),rim)
      }
      if(i%2===0)m.beam(p(v,.322,-.013),wheel(i,.279,0),.005,.005,rim)
    }
    m.pipe(p(v,.322,-.055),p(v,.322,.056),.028,iron,7,true)
  }
  const pedal=p(-.078,.312),seat=p(-.192,.786),fork=p(.324,.784)
  for(const [a,b] of [[seat,fork],[pedal,seat],[pedal,fork],[fork,p(.284,.943)],[p(.284,.943),p(.365,.981)]])
    m.pipe(a,b,.019,frame,6)
  for(const t of [-.042,.042]){
    const hub=p(-.509,.322,t)
    m.pipe(hub,seat,.012,frame,5)
    m.pipe(hub,pedal,.014,frame,5)
    m.pipe(hub,p(-.614,.705,t),.007,iron,5)
    m.pipe(p(-.681,.705,t),p(-.18,.705,t),.008,iron,5)
    m.pipe(p(.509,.322,t),fork,.017,rim,5)
  }
  m.pipe(p(.365,.981,-.281),p(.365,.981,.281),.019,dark,6)
  m.pipe(p(-.078,.312,-.055),p(-.078,.312,-.075),.076,iron,8,true)
  m.beam(p(-.078,.312,-.065),p(-.509,.329,-.067),.014,.041,rim)
  m.beam(p(-.324,.803),p(-.097,.829),.163,.056,dark)
}

// Buttress folds run up to the whitewash, then wind into the living
// trunk. A continuous section avoids disconnected vertical poles.
function banyan(s:SurfaceData,m:Lot,x:number){
  const a=walkway(s,x,1.925,-.06),base=wash(x),count=32
  const ring=(i:number,j:number):P=>{
    const u=i*2*Math.PI/count
    const knot=(.25+.25*Math.cos(8*u))*(1.02+.381*Math.sin(5*u+x))
    const ang=u+[0,.049,.185,.25,.436,.602][j]
    const radius=[.495+knot*.83,.396+knot*.57,.323+knot*.394,.302+knot*.292,.255+knot*.43,.125][j]
    const h=[-.131,.232,base+.03*Math.cos(2*u+x),1.74,2.66,4.22][j]
    return [a[0]+Math.cos(ang)*radius,a[1]+h,a[2]+Math.sin(ang)*radius]
  }
  for(let i=0;i<count;i++){
    for(let j=0;j<5;j++){
      const c=(j<2?[0xb4b3a4,0xe5e2d4,0xaba69c,0x959189]:[0x534335,0x75614f,0x49372b,0x5e4c40])[i%4]
      m.quad(ring(i,j),ring(i,j+1),ring(i+1,j+1),ring(i+1,j),c,92)
    }
  }
}

// Small ranks on the cycle pad. Follow the slope under the two hubs;
// the synthetic collision boxes stay between the tyres, off the walk.
function cycles(s:SurfaceData,g:G,a:number,b:number){
  for(const [x,n,d] of [[-632.632,7,6.592],[-625.183,6,6.641],[-618.404,5,6.63],[-645.88,7,6.31],
      [-652.37,6,6.23],[-661.71,8,6.51],[-671.63,7,6.44],[-700.266,6,6.48],[-716.12,6,6.62],
      [-637.74,4,6.22],[-729.11,6,6.437]]){
    for(let i=0;i<n;i++){
      const u=x+.947*i
      if(u<a||u>=b||Math.abs(u+642.92)<1.326)continue
      const angle=Math.sin(u*1.77)*.314+(i%4===2?Math.PI:0),dx=Math.sin(angle),dz=Math.cos(angle)
      const mid=walkway(s,u,d-.589+.19*Math.sin(i*4.55),-.011)
      const height=(v:number)=>{
        const x=mid[0]+dx*v,d=mid[2]+dz*v-side(x)
        return walkway(s,x,d,-.01)[1]
      }
      const l=height(-.504),r=height(.504)
      const p=(w:number,v:number,h:number):P=>[mid[0]+v*dx+dz*w,mix(l,r,v/1.008+.5)+h,mid[2]+v*dz-dx*w]
      const {m}=g
      if(!m){
        const a=p(-.187,-.61,.061),b=p(.187,-.61,.061),c=p(.187,.61,.061),d=p(-.187,.61,.061)
        for(const [u,v] of [[a,b],[b,c],[c,d],[d,a]])g.face(u,v,up(v,.717),up(u,.717),iron)
        continue
      }
      const paint=[0x374049,0xe7e1d7,0x245a76,0x424844,0xb5a266,0x342d30][i%6]
      const dark=0x222628
      for(const v of [-.504,.504]){
        m.beam(p(0,v-.072,.002),p(0,v+.072,.002),.102,.014,0x322f2e)
        m.pipe(p(-.055,v,.217),p(.055,v,.217),.217,dark,12,true)
        m.pipe(p(-.059,v,.217),p(.059,v,.217),.121,0x8e9291,7,true)
        m.beam(p(0,v-.166,.413),p(0,v+.12,.445),.144,.042,paint)
      }
      m.beam(p(0,-.581,.196),p(0,.309,.222),.289,.12,paint)
      m.beam(p(0,-.436,.272),p(0,-.231,.498),.277,.177,paint)
      m.beam(p(0,-.647,.521),p(0,-.066,.541),.326,.147,paint)
      m.beam(p(0,-.628,.668),p(0,-.063,.667),.349,.105,dark)
      m.beam(p(0,.254,.248),p(0,.408,.771),.281,.134,paint)
      m.beam(p(0,.504,.217),p(0,.359,.951),.071,.054,iron)
      m.beam(p(-.32,.356,.941),p(.32,.356,.941),.052,.049,dark)
      m.pipe(p(.16,.377,.952),p(.24,.33,1.14),.013,iron,4)
      m.pipe(p(.24,.314,1.159),p(.24,.351,1.159),.06,dark,6,true)
      m.beam(p(0,-.63,.528),p(0,-.676,.53),.239,.077,0xa2423b)
      if(i%4===1){
        m.beam(p(0,-.487,.765),p(0,-.738,.765),.357,.289,paint)
        m.beam(p(0,-.491,.886),p(0,-.744,.886),.37,.045,dark)
      }else if(i%4===3){
        m.beam(p(0,.422,.753),p(0,.625,.747),.309,.157,0x353737)
        m.beam(p(0,.413,.837),p(0,.629,.832),.327,.022,iron)
      }
    }
  }
}

const build:Section['build']=(s,lot,place)=>{
  const g=group(lot([-628,8,-108],'教三 · 东圆厅与折返梯'),'hall',place)
  gallery(s,g)
  marker(s,g)
  stairFoot(s,g)
  planter(s,g)
  lawn(s,g)
  eastReturn(s,g)
  g.finish()
  const palms=group(lot([-597,3,-88],'粤汉路 · 大王椰树阵'),'palms',place)
  for(const sign of [-1,1])palmWalk(s,palms,sign)
  palms.finish()
  const edges=[-739.3,-695.26,-651.88,-609.73]
  for(let j=0;j<edges.length-1;j++){
    const a=edges[j],b=edges[j+1]
    const part=group(lot([(a+b)*.5,3,-120],'教三 · 黄河西路南缘 '+(j+1)),'walk'+j,place)
    street(s,part,a,b)
    cycles(s,part,a,b)
    if(j===1)bollards(s,part)
    if(j===2){
      boxes(s,part)
      corner(s,part)
      pedalCycle(s,part,-622.168)
      pedalCycle(s,part,-635.72)
      if(part.m){
        frontLamp(part.m)
        for(const x of [-622.71,-628.83,-634.91,-645.3])banyan(s,part.m,x)
      }
    }
    part.finish()
  }
}
const pavement:NonNullable<Section['pavement']>=(s,x,z)=>{
  if(x< -658||x> -637.72||z<side(x)||z> -110.42)return
  const v=-sn*(x+739.26)-cs*(z+68.13)
  const deck=s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-third-')&&q.id.includes('-deck')||
    v>=43.66&&v<=43.72&&q.id.startsWith('surface.floor.')&&Math.abs(q.y-headY)<.005)
  return deck?.y
}
export const third:Section={build,drape,grade,tree,paint,crowns,pavement}
