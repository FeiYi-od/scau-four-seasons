// SPDX-License-Identifier: MIT
import type {ContactPage,ContactRow,SurfaceData} from './surface'
import type {Vec} from './schema'
import {songshanBase} from './songshanLedger'
import ledger from './songshanLedger.json'
import {streetSlabs} from './landscape'

// B56 west dining room. All heights are in the final T74 campus frame.
// Ground meshes are shared between the renderer, support queries and Rapier.
// Mesh furniture, signage and scenery never decide where the player stands.
export const diningTop=5.123113
type Pair=[number,number]
type Mount=(bounds:ContactRow,row:ContactPage)=>void
type Cellar={coords:number[];inks:number[]}
const pages=new WeakMap<ContactPage,Float32Array>()
const stores=new WeakMap<SurfaceData,Map<number,Cellar>>()
export const songshanFaces=(row:ContactPage)=>pages.get(row)
export const songshanParts=(s:SurfaceData,chunk:number)=>stores.get(s)?.get(chunk)
// The projecting shop lip occupies the front wheel of the two north bays.
// Pull just these fixtures back within the same row. Keep the measured
// street positions and the baked vehicle IDs unchanged in the source.
export function marketBay(s:SurfaceData,id:string,body:Vec,sole:Vec){
  const [x,y,z]=sole
  if(!stores.has(s)||x<=-358||x>=-327||z<=66||z>=93)return
  const shift=id==='fleet.stock.097'||id==='fleet.stock.098'?-.27:0
  const floor=s.levels(x+shift,z).find(h=>h.id.startsWith('surface.songshan-market-floor.')&&Math.abs(h.y-y)<.18)
  if(!floor)return
  const center:Vec=[body[0]+shift,body[1],body[2]]
  return {floor,center}
}
// These three foundations replace the old grade. The west dining room,
// on the other hand, is a suspended floor and never buries the level below.
export const songshanFoundation=(id:string)=>id.startsWith('surface.songshan-green-floor.')||
  id.startsWith('surface.songshan-market-floor.')||id.startsWith('surface.songshan-wing-floor.')
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const blend=(u:Vec,v:Vec,t:number):Vec=>[lerp(u[0],v[0],t),lerp(u[1],v[1],t),lerp(u[2],v[2],t)]
const clamp=(v:number)=>Math.min(1,Math.max(0,v))
const variance=(i:number,j:number)=>((i*19+j*37+i*j*11)%7-3)*0x10101

class Sheet{
  floor:number[]=[]
  wall:number[]=[]
  constructor(readonly s:SurfaceData,readonly mesh:Cellar){}
  // A visual pair stays attached to a source face and shares its LOD.
  panel(a:Vec,b:Vec,c:Vec,d:Vec,rgb:number,kind:'floor'|'wall'|'trim'='floor'){
    if(kind==='floor'&&(b[2]-a[2])*(c[0]-a[0])<(b[0]-a[0])*(c[2]-a[2]))[b,d]=[d,b]
    const pts=[...a,...b,...c,...a,...c,...d]
    if(kind!=='trim'){
      for(const [v,w] of [[b,c],[c,d]]){
        if(a.some((x,j)=>x!==v[j])&&a.some((x,j)=>x!==w[j])&&w.some((x,j)=>x!==v[j]))
          this[kind].push(...a,...v,...w)
      }
    }
    this.mesh.coords.push(...pts)
    this.mesh.inks.push(rgb)
  }
  side(a:Vec,b:Vec,y:number|Pair,col:number,kind:'trim'|'wall'='wall'){
    this.panel(a,b,[b[0],typeof y==='number'?y:y[1],b[2]],[a[0],typeof y==='number'?y:y[0],a[2]],col,kind)
  }
  // Old top triangles sampled from the *visible* world. Do not redraw them.
  use(key:keyof typeof ledger.authored){
    const {points,indices}=ledger.authored[key]
    for(const i of indices)this.floor.push(points[3*i]/1000,points[3*i+1]/1000,points[3*i+2]/1000)
  }
  mount(name:string,attach:Mount){
    for(const key of ['wall','floor'] as const){
      const v=this[key]
      if(!v.length)continue
      let x=Infinity,z=Infinity,X=-Infinity,Z=-Infinity
      for(let i=0;i<v.length;i+=3){
        x=Math.min(x,v[i]);z=Math.min(z,v[i+2])
        X=Math.max(X,v[i]);Z=Math.max(Z,v[i+2])
      }
      const step=this.s.shape.tile,u=Math.floor(x/step),w=Math.floor(z/step),kind='songshan-'+name+'-'+key
      const row={key:'surface.'+kind+'.'+u+'.'+w,x:u*step,z:w*step,kind,
        length:v.length/9,offset:0,support:key==='floor'}
      pages.set(row,Float32Array.from(v))
      attach([u,w,kind,row.length,x,z,X,Z],row)
    }
  }
}

// X points to the right across the porch, D runs into the building.
// R63 landing 1.817 m, tread 335 mm, rise 156 mm. The third nosing is
// the original landing. Do not apply the ground displacement a second time.
const entry=(u:number,d:number,y:number):Vec=>[
  -365.65+(d-8.01-u)*Math.SQRT1_2,y,108.6+(d-8.01+u)*Math.SQRT1_2]
const hall=.211113,grade=hall-.468
function steps(b:Sheet){
  const x=3.52,edge=-1.817
  for(let i=0;i<3;i++){
    const d=edge-i*.335,y=hall-i*.156
    b.side(entry(-x,d,y),entry(x,d,y),y-.156,0x898987)
    if(i===0)continue
    const strips=[0,.020,.052,.063,.088,.099,.335]
    for(let j=1;j<strips.length;j++){
      const z=d+strips[j-1],k=d+strips[j]
      b.panel(entry(-x,z,y),entry(-x,k,y),entry(x,k,y),entry(x,z,y),
        j===3||j===5?0x797973:j===1?0xb0ada6:0xc6c3bb)
    }
    b.side(entry(x,d,y),entry(x,d+.335,y),grade,0x8f8d89)
    b.side(entry(-x,d,y),entry(-x,d+.335,y),grade,0x8f8d89)
  }
  const h=(u:number)=>grade+.468*clamp((u+8.88)/5.33)
  // Crossfall, not a ramp in the direction of the stairs.
  for(let i=0;i<9;i++){
    const a=lerp(-8.88,-x,i/9),e=lerp(-8.88,-x,(i+1)/9)
    b.panel(entry(a,edge,h(a)),entry(a,0,h(a)),entry(e,0,h(e)),entry(e,edge,h(e)),0xcbc8c2+variance(i,1))
  }
  for(const z of [edge,0]){
    const a=entry(-8.88,z,grade),c=entry(-x,z,hall)
    b.side(a,c,grade-.08,0x858581,'trim')
    const dir=z?1:-1
    const P=(u:number,r:number)=>entry(u,z+dir*r,h(u)+.105)
    b.panel(P(-8.88,0),P(-8.88,.113),P(-x,.113),P(-x,0),0xc6c3bb,'trim')
    b.side(P(-8.88,0),P(-x,0),grade-.02,0xaaa8a2)
    b.side(P(-8.88,.113),P(-x,.113),[grade,hall],0xb8b6b0,'trim')
    // The metal rail is owned by the facade, not by this paving mesh.
    // Stop at its actual ends so the player can turn onto the landing.
    const line=z?edge+.067:-.090,u=-8.982,v=-3.317
    const head=entry(u,line,h(u)+.86),end=entry(v,line,h(v)+.86),toe=entry(v,line,h(v)+.09)
    b.wall.push(...head,...end,...toe,...head,...toe,...entry(u,line,h(u)+.09))
  }
}

function forecourt(b:Sheet){
  // The old studio backing plate was 30 x 24.15 m. Its two western
  // corners overlapped both traffic lanes. End the walks before the kerb.
  const left=-11.35,right=11.18,front=-2.487
  const at=(u:number,d:number):Vec=>{
    const [x,,z]=entry(u,d,0),land=b.s.height(x,z)
    const approach=clamp((d+18.1)/13.6)
    const shoulder=u<0?clamp((u-left)/2.35):clamp((right-u)/7.46)
    const run=Math.min(shoulder,approach,clamp((d+20.55-Math.max(0,u)*1.06)/5))
    const curb=land+.038
    return [x,lerp(curb,Math.max(grade,curb),run),z]
  }
  const border=(u:number)=>Math.max(-17.4,-15.1+1.14*(u-3),-17.9+.90*(-u-8))
  const us=[left,-10.7,-10,-9.4,-8.88,-8.3,-7.7,-7.1,-6.52,-5.94,-5.67,-5.36,-4.78,-4.2,-3.738,-3.64,-3.52,-3.50]
  for(let i=1;i<=12;i++)us.push(-3.5+7*i/12)
  us.push(3.52,3.64,3.736,4.2,4.78,5.36,5.719,5.94,6.52,7.1,7.7,8.3,8.9,9.5,10.06,10.62,right)
  for(let i=1;i<us.length;i++){
    const a=us[i-1],c=us[i],u=(a+c)/2
    const center=Math.abs(u)<3.5,stone=Math.abs(u)<3.64
    const color=center?0x817f79:stone?0xc6c3bb:0xb18474
    const cols=26
    for(let j=0;j<cols;j++){
      const v=(x:number,t:number)=>at(x,lerp(border(x),front,t/cols))
      b.panel(v(a,j),v(a,j+1),v(c,j+1),v(c,j),color+variance(i,j))
      if(j===0)b.side(v(a,0),v(c,0),[v(a,0)[1]-.26,v(c,0)[1]-.26],0x787971,'trim')
    }
    if(Math.abs(u)<3.52)continue
    const knots=u< -8.88||u>3.52?[front,-1.817,-1.2,-.60,0]:[front,-1.817]
    for(let j=1;j<knots.length;j++)b.panel(at(a,knots[j-1]),at(a,knots[j]),at(c,knots[j]),at(c,knots[j-1]),color+variance(i,j))
    // Return the two side strips to the bevel of the covered lobby.
    const depth=(u:number)=>u<0?2.162*clamp((-u-3.738)/1.932):2.161*clamp((u-3.736)/1.983)
    if(depth(a)+depth(c)===0)continue
    for(let j=0;j<4;j++){
      const v=(x:number,t:number)=>at(x,depth(x)*t/4)
      b.panel(v(a,j),v(a,j+1),v(c,j+1),v(c,j),color+variance(i,j))
    }
    if(depth(a)<2.16||depth(c)<2.16)b.side(at(a,depth(a)),at(c,depth(c)),hall,0x918f88)
  }
  steps(b)
  b.use('lobby')
}

function upper(b:Sheet){
  // B56 external wall inside faces, doors and side lights are closed.
  // The public dining area ends at the serving counter, not in the kitchen.
  const lo=diningTop,hi=8.662113,x=-372.961,X=-362.507,z=117.96,Z=136.14
  const ring=(y:number):Vec[]=>[[x,y,z],[x,y,Z],[X,y,Z],[X,y,z]]
  const poly=(y:number)=>{const [a,c,d,e]=ring(y);return [...a,...c,...d,...a,...d,...e]}
  b.floor.push(...poly(lo));b.wall.push(...poly(hi))
  const sides=ring(lo)
  for(let i=0;i<4;i++){
    const [u,,v]=sides[i],[w,,l]=sides[(i+1)%4]
    b.wall.push(u,lo,v,w,lo,l,u,hi,v,w,lo,l,w,hi,l,u,hi,v)
  }
}

function market(b:Sheet){
  b.use('market')
  b.use('platform')
  b.use('shops')
  b.use('sides')
  // Apron edge and verge breakpoints in the installed street frame.
  // Each run connects the existing upper edge to an unoccupied grass strip.
  // Keep the concrete out of the road and the nearby shop thresholds.
  type Edge=[Vec,Pair]
  const rim:Edge[]=[
    [[-354.73,.414,66.71],[-354.87,69.396]],
    [[-354.651,.479,70.91],[-357.38,71.3]],
    [[-354.50,.604,78.89],[-357.18,79.61]],
    [[-350.468,.524,83.042],[-351.87,84.69]],
    [[-344.42,.404,89.27],[-344.7,90.35]],
    [[-341.206,.3592,89.224],[-341.32,91.38]],
    [[-336.385,.292,89.155],[-336.36,92.43]],
    [[-328.35,.18,89.04],[-327.78,92.49]],
    [[-328.35,.211,87.22],[-327.38,87.22]]
  ]
  for(let i=1;i<rim.length;i++){
    const [a,c]=rim[i-1],[d,e]=rim[i],n=Math.ceil(Math.hypot(d[0]-a[0],d[2]-a[2])/.56)
    const outer=(u:number):Vec=>{
      const x=lerp(c[0],e[0],u),z=lerp(c[1],e[1],u)
      return [x,b.s.height(x,z)+.04,z]
    }
    for(let j=0;j<n;j++){
      const q=blend(a,d,j/n),r=blend(a,d,(j+1)/n),l=outer(j/n),h=outer((j+1)/n)
      // Five short risers around the narrow southwest splay. The two
      // adjacent runs taper to this height, leaving the long side ramps.
      const step=i===4||i===5
      const depth=step?5:3
      for(let k=0;k<depth;k++){
        const ab=(a:Vec,o:Vec,t:number):Vec=>{
          const at=blend(a,o,t/depth)
          if(step)at[1]=lerp(a[1],o[1],k/depth)
          return at
        }
        const A=ab(q,l,k),B=ab(q,l,k+1),C=ab(r,h,k+1),D=ab(r,h,k)
        b.panel(A,B,C,D,step?streetSlabs[0]:streetSlabs[1])
        if(step)b.side(B,C,[lerp(q[1],l[1],(k+1)/depth),lerp(r[1],h[1],(k+1)/depth)],0x8f8069)
      }
      b.side(l,h,[l[1]-.24,h[1]-.24],0x93816a,'trim')
    }
  }
  // The north platform's western half had acquired a second terrain
  // transform. The former hollow backing terminated above the lawn.
  const A:Vec=[-362.778,1.922,63.658],B:Vec=[-363.662,1.922,28.875]
  const C:Vec=[-325.302,1.922,27.9],D:Vec=[-324.418,1.922,62.682]
  const fascia=[.602,.86,.584,.230,.602]
  for(const [edge,[u,w]] of [[A,B],[B,C],[C,D],[D,A]].entries()){
    const n=24
    for(let i=0;i<n;i++){
      const a=blend(u,w,i/n),c=blend(u,w,(i+1)/n)
      const bottom=(q:Vec)=>b.s.height(q[0],q[2])-.18
      b.wall.push(...a,...c,a[0],bottom(a),a[2],...c,c[0],bottom(c),c[2],a[0],bottom(a),a[2])
      // Join just the missing lower skirt. Original opaque fascia remains.
      const footing=(p:Vec,t:number):Vec=>[p[0],lerp(fascia[edge],fascia[edge+1],t),p[2]]
      const a0=footing(a,i/n),c0=footing(c,(i+1)/n)
      b.side(a0,c0,[Math.min(a0[1]-.01,bottom(a)),Math.min(c0[1]-.01,bottom(c))],0x827f74,'trim')
    }
  }
}

// SouthB original slab outlines in the part restored by seams.py#wing.
// Only the exposed terrace is a landing. No duplicate roof at 11.040,
// intermediate ceiling or collision across the open market arcade.
function eastWing(b:Sheet){
  const west=-328.5,north=79.4
  const roof:Pair[]=[[west,north],[west,83.492],[-328.042,83.525],[-327.286,83.53],
    [-327.285,83.615],[-293.335,82.67],[-293.336,82.5855],[-293.251,82.583],[-293.285,north]]
  const deck:Pair[]=[[west,north],[west,87.049],[-328.237,87.068],[-327.249,87.075],
    [-288.124,85.985],[-288.193,north]]
  const skirt=(loop:Pair[],lo:number,hi:number)=>{
    for(let i=1;i<loop.length;i++){
      const [x,z]=loop[i-1],[X,Z]=loop[i]
      b.wall.push(x,lo,z,x,hi,z,X,hi,Z,x,lo,z,X,hi,Z,X,lo,Z)
    }
  }
  const fan=(loop:Pair[],h:number,mesh=b.floor)=>{
    const [x,z]=loop[0]
    for(let i=2;i<loop.length;i++){
      const [u,v]=loop[i-1],[r,t]=loop[i]
      if((u-x)*(t-z)===(r-x)*(v-z))continue
      if((u-x)*(t-z)<(r-x)*(v-z))mesh.push(x,h,z,u,h,v,r,h,t)
      else mesh.push(x,h,z,r,h,t,u,h,v)
    }
  }
  const [a,d,e,f,g,i,j,k,l]=roof
  fan([a,d,e,f,l],11.09)
  fan([f,g,i,j],11.09)
  fan([f,j,k,l],11.09)
  const [,q,r,t,u,v]=deck
  fan([g,f,e,d,q,r,t],7.935)
  fan([t,g,i,u],7.935)
  fan([u,i,j,k,l,v],7.935)
  // Closed plinth of B56. Keep its cap in the solid shell, out of the
  // list of open-air landings for routing, travel and object recovery.
  fan([[west,north],[west,87.19],[-328.245,87.213],[-327.247,87.22],
    [-287.977,86.126],[-288.05,north]],.660,b.wall)
  skirt(roof,7.935,11.09)
  skirt(deck,-1.71,7.935)
  skirt([[-329.82,80.42],[west,80.42]],-.25,3.89)
}

export function mountSongshan(s:SurfaceData,attach:Mount){
  if(!songshanBase(s))return
  const map=new Map<number,Cellar>()
  stores.set(s,map)
  const at=(chunk:number)=>{
    const m:Cellar={coords:[],inks:[]}
    if(chunk)map.set(chunk,m)
    return new Sheet(s,m)
  }
  const g=at(4),m=at(3),d=at(0),e=at(0)
  forecourt(g);g.mount('green',attach)
  market(m);m.mount('market',attach)
  upper(d);d.mount('dining',attach)
  eastWing(e);e.mount('wing',attach)
  // Same trunk, canopy, seed and owner. Relocate the tree out of step 6
  // before the shared physics / forest index is created.
  const row=5573*6
  if(Math.abs(s.trees[row]+348.3)>.02||Math.abs(s.trees[row+2]-65.3)>.02)throw Error('Check market stair tree')
  s.trees.set([-357.78,s.height(-357.78,73.4),73.4],row)
}
