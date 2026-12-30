// SPDX-License-Identifier: MIT
import type * as T from 'three'
import type {Lot} from './xiyuanWest'
import type {Point as P,WestGrade} from '../content/xiyuanWest'
import {axis14,front14,streetPanels14,lights14,canopy14,shedRows14,shedLength14,shedProfile14,shedLegs14,guards14,outerTrunks14,outerPosts14,type Front14} from '../content/huashanFront14'
import {onRoad} from '../content/huashanAvenue'

const shifted14=new WeakSet<T.BufferGeometry>()
const grey=0xd8d9d4,white=0xe2e3db,yellow=0xefd58a
const lift=([x,y,z]:P,h:number):P=>[x,y+h,z]
// Original hsyard supplies six 360-vertex luminaires. The two heads
// in 183–193 are white double arms. Preserve the other four assemblies.
export function front14Meshes(root:T.Group,grade:WestGrade){
  const s=grade.surface,way=onRoad(s,axis14)
  root.traverse(obj=>{
    const road=obj.name==='hsapron-streets-9',lamp=obj.name==='hsyard-lamp-0'
    const mosaic=obj.name==='hsmosaic-streets-18',joint=obj.name==='hsapron-streets-10'
    if(!road&&!lamp&&!mosaic&&!joint)return
    const g=(obj as T.Mesh).geometry
    if(!g||shifted14.has(g))return
    const p=g.getAttribute('position'),c=g.getAttribute('color')
    if(!p)return
    // A017. The last 1.25 m of the original tapered shoulder is
    // exposed between the two crossing slabs. Keep its curb and paint.
    if(joint){
      if(!c||p.count!==2361)return
      for(let i=0;i<p.count;i++){
        if(Math.round(c.getX(i)*255)!==21)continue
        const {s:a,t:b}=way.project(p.getX(i),p.getZ(i))
        if(a>264.45&&b>1.55&&b<2.09)c.setXYZ(i,148/255,138/255,126/255)
      }
      c.needsUpdate=true
      shifted14.add(g)
      return
    }
    // This separate tile mesh previously crossed the opening in the
    // lowered pavement. Keep the two adjoining runs and all other tiles.
    if(mosaic&&p.count===5327){
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i)
        if(x< -1033||x> -1009||z< -425||z> -410)continue
        const {s:a,t:b}=way.project(x,z)
        if(a>192.04&&a<213.74&&b>2.28&&b<4.56)
          p.setY(i,Math.min(p.getY(i),s.height(x,z)-.19))
      }
      p.needsUpdate=true
      g.computeBoundingBox();g.computeBoundingSphere()
      shifted14.add(g)
      return
    }
    if(!c||mosaic)return
    if(lamp){
      const index=g.index
      if(p.count!==2160||!index||index.count!==3600||Math.abs(p.getX(0)+1023.95)>.45||Math.abs(p.getX(360)+1052.94)>.45)return
      const keep:number[]=[]
      for(let i=0;i<index.count;i+=3){
        const a=index.getX(i),b=index.getX(i+1),d=index.getX(i+2)
        if(Math.max(a,b,d)<720)continue
        if(Math.min(a,b,d)<720)return
        keep.push(a,b,d)
      }
      if(keep.length===2400){g.setIndex(keep);shifted14.add(g)}
      return
    }
    if(p.count!==40500)return
    shifted14.add(g)
    for(let k=0;k<p.count;k++){
      const x=p.getX(k),z=p.getZ(k)
      if(x< -1079||x> -981||z< -441||z> -344)continue
      const {s:a,t:b}=way.project(x,z)
      if(a<126||a>258.65||b< -9.17||b>4.52)continue
      const ink=Math.round(c.getX(k)*255)
      // The last asphalt triangles of streets-9 end at s=258.5,
      // across the first two slabs of streets-10.
      if(a>257.91){
        if(ink===21&&b>=-6.765&&b<=2.15)p.setY(k,Math.min(p.getY(k),s.height(x,z)+.046))
        continue
      }
      // The old approach is the same continuous asphalt. Blend its stock
      // vertex colour before the bend and retire the displaced crosswalk.
      if(a<161.19){
        // bendPaint has already graded the red channel of the original
        // 21/23/24 asphalt into the range 21..60 before this local join.
        if(ink>=20&&ink<62&&Math.abs(c.getZ(k)-c.getX(k))<.023){
          const u=Math.min(1,Math.max(0,(a-126)/13))
          if(grade.court)c.setXYZ(k,.106+.009*u,.111+.01*u,.115+.012*u)
          else c.setXYZ(k,(60+88*u)/255,(59+79*u)/255,(58+68*u)/255)
          if(a>139.7)p.setY(k,Math.min(p.getY(k),s.height(x,z)+.056))
        }else if(a>139.03&&(ink===190||ink>=220&&ink<=224)){
          p.setY(k,Math.min(p.getY(k),s.height(x,z)+.05))
          c.setXYZ(k,.40,.392,.372)
        }
        continue
      }
      if(b< -7.85)continue
      // The inside stone kerb is continuous around the bend. Projecting
      // its crown onto the polygonal road moves it as far in as -6.69.
      // Keep both the 149 cap and 73 riser, retiring only old asphalt.
      if(a<189.41&&b< -6.54){
        if(ink===73||ink===149)continue
        if(ink===21)p.setY(k,Math.min(p.getY(k),s.height(x,z)+.09))
      }
      const oldMark=ink===220||ink===224
      if(oldMark){
        c.setXYZ(k,.081,.089,.093)
        p.setY(k,Math.min(p.getY(k),s.height(x,z)+(b< -6.74?.092:.041)))
      }else if(a>=189.35&&a<255.42&&b< -6.765&&b> -7.68&&ink===21){
        p.setY(k,Math.min(p.getY(k),s.height(x,z)+.046))
      }else if(a<164.98&&b>=-7.22&&b<=4.114&&(ink===21||ink===73||ink===149)){
        // The existing wide triangle extends well beyond the line break.
        p.setY(k,Math.min(p.getY(k),s.height(x,z)+.046))
      }else if(a>=164.98&&b>=-6.79&&b<=4.114&&(ink===21||ink===73||ink===149)){
        p.setY(k,Math.min(p.getY(k),s.height(x,z)+.044))
      }
    }
    p.needsUpdate=true;c.needsUpdate=true
    g.computeBoundingBox();g.computeBoundingSphere()
  })
}
function masts14(m:Lot,f:Front14){
  for(const [i,[a,b,y]] of lights14.entries()){
    const p=(v:number,h:number):P=>{
      const [x,,z]=f.floor(a,b+v)
      return [x,f.floor(a,b)[1]+h,z]
    }
    const foot=i?grey:0x385388
    m.pipe(p(0,-.086),p(0,.115),.101,foot,12,true)
    m.pipe(p(0,.11),p(0,.865),.075,foot,10)
    m.pipe(p(0,.862),p(0,2.87),.059,white,10,true)
    m.pipe(p(0,2.865),p(0,y+.093),.044,white,10,true)
    m.pipe(p(0,y-.136),p(0,y+.037),.063,grey,10)
    for(const d of [-1,1]){
      m.pipe(p(0,y),p(d*1.266,y+.317),.026,white,8)
      m.beam(p(d*1.064,y+.275),p(d*1.633,y+.417),.134,.063,0xa8aaa4)
      m.beam(p(d*1.073,y+.243),p(d*1.626,y+.383),.128,.029,0xe9e8dd)
      m.pipe(p(0,y-.072),p(d*.30,y+.073),.012,0xc3c6c1,6)
    }
  }
}
function paint14(m:Lot,f:Front14){
  // New paint begins at the surveyed break, before the camera passes
  // the visible material seam. Fade the adjoining old paving into it.
  const blend=(a:number)=>{
    const x=Math.min(1,Math.max(0,(a-161.36)/7.8))
    return 1-x*x*(3-2*x)
  }
  const stripe=(a:number,b:number,left:number,right:number,color=yellow)=>{
    const n=Math.max(1,Math.ceil((b-a)/.248)),w=Math.max(1,Math.ceil((right-left)/.49))
    const q=(i:number,j:number)=>{
      const u=a+(b-a)*i/n
      // Follow the two kerbs through the same taper as the asphalt.
      // The inside stones run up to 15 cm inboard at the tightest part.
      const inset=left>0?.37*Math.min(1,Math.max(0,(218-u)/8)):
        left< -5&&u>174&&u<189?.11*Math.sin(Math.PI*(u-174)/15)**2:0
      const shift=blend(u)*(left< -5?-.0235:left>0?.025:.255)+inset
      return f.lane(u,left+(right-left)*j/w+shift,.013+.009*blend(u))
    }
    for(let i=0;i<n;i++)for(let j=0;j<w;j++)
      m.quad(q(i,j),q(i,j+1),q(i+1,j+1),q(i+1,j),color,105)
  }
  // The old paint ends at staggered stations 138.83–139.03. Continue
  // all three traces over the joint with the incoming 14 cm width.
  for(const [lo,hi,half,lead] of [[-2.665,-2.41,.07,-2.687],[-6.545,-6.51,.05,-6.594],[1.226,1.230,.05,1.209]]){
    const q=(i:number,d:number)=>{
      const a=139+22.36*i/90,u=Math.max(0,(a-153.72)/7.64)
      const t=Math.min(1,Math.max(0,(a-139)/4)),w=t*t*(3-2*t)
      const y=lead+(lo-lead)*w+(hi-lo)*u*u*(3-2*u)
      return f.approachLane(a,y+(.056+(half-.056)*w)*d,.012+.004*w+.006*u)
    }
    for(let i=-1;i<90;i++)m.quad(q(i,-1),q(i,1),q(i+1,1),q(i+1,-1),yellow,105)
  }
  const c=-2.665
  const intervals=[[161.36,199.06],[205.83,235.05],[243.38,257]]
  for(const [a,b]of intervals)stripe(a,b,c-.07,c+.07)
  for(const [a,b]of [[199.06,205.83],[235.05,243.38]]){
    stripe(a-.064,a+.064,c,a<210?1.285:.885)
    if(b<210)stripe(b-.064,b+.064,c,1.285)
    else stripe(b-.064,b+.064,-6.45,c)
    for(let j=0;j<4;j++){
      const u=a+(j+.21)*(b-a)/4
      stripe(u,u+.49*(b-a)/4,c-.07,c+.07)
      stripe(u,u+.49*(b-a)/4,.785,.885)
    }
  }
  for(const [a,b]of [[161.36,199.06],[205.83,235.05],[243.38,252.86]])stripe(a,b,.785,.885)
  stripe(161.36,198.55,-6.534,-6.439)
  stripe(205.83,235.05,-6.534,-6.439)
  // A192–195. Split straight / left arrow just under the rear wheel.
  const ink=0xe5e2d9
  const p=(u:number,v:number)=>f.lane(246.18+u,-.546+v,.016)
  for(let j=0;j<5;j++){
    const a=-.391+j*.207,b=a+.207
    m.quad(p(a,-.068),p(a,.068),p(b,.068),p(b,-.068),ink)
  }
  m.quad(p(-.075,-.467),p(-.075,-.04),p(.074,-.04),p(.074,-.467),ink)
  m.tri(p(-.267,-.391),p(.267,-.391),p(0,-.687),ink)
  m.tri(p(.58,-.185),p(.58,.185),p(1.05,0),ink)
}
function shelter14(m:Lot,f:Front14){
  const {foot,roof,bed,bedStart}=canopy14(f),steel=0xd3d3c6,L=shedLength14
  for(const r of shedRows14){
    const {single,half,post,rise}=shedProfile14(r)
    const p=(d:number,v:number,h=0)=>roof(r,d,v,rise(v)+h)
    // Shared spine for the two-sided shelter. Only the planted edge has
    // posts on the single-sided shelter. Diagonal stays carry each eave.
    const spans=single?[[half,-half]]:[[0,-half],[0,half]]
    for(const d of shedLegs14){
      const base=foot(r,d,post),height=p(d,post,-.052)[1]-base[1]
      m.box(foot(r,d,post,height/2),.105,height,.105,white)
      m.box(foot(r,d,post,.084),.197,.178,.197,0xadaea7)
      m.box(foot(r,d,post,.91),.113,.16,.113,0xb25140)
      for(const [a,b] of spans){
        m.beam(p(d,a,-.129),p(d,b,-.129),.094,.094,steel)
        m.beam(p(d,post,-.62),p(d,post+(b-post)*.47,-.136),.059,.057,steel)
      }
      for(const k of [-1,1])m.beam(p(d,post,-.523),p(d+.315*k,post,-.096),.042,.046,steel)
    }
    for(const [a,b] of spans){
      for(let j=0;j<4;j++){
        const v=a+(b-a)*(j+.5)/4
        m.beam(p(0,v,-.058),p(L,v,-.058),.061,.066,grey)
      }
      for(let i=0;i<26;i++){
        const x=L*i/26,y=L*(i+1)/26
        m.quad(p(x,a),p(x,b),p(y,b),p(y,a),i%2?0x9c9d95:0xa09f95)
        m.quad(p(y,a,-.026),p(y,b,-.026),p(x,b,-.026),p(x,a,-.026),0x82867e)
        m.beam(p(x,a,.009),p(x,b,.009),.032,.023,0xd3d1c4)
      }
      for(const d of [0,L])m.beam(p(d,a,-.039),p(d,b,-.039),.06,.097,0xaa8573)
    }
    if(!single)m.beam(p(0,0,.012),p(L,0,.012),.094,.047,0xbdb9a6)
    for(const v of [-half,half])m.beam(p(0,v,-.046),p(L,v,-.046),.056,.099,0xa78876)
  }
  // Join the long bed to the whitewashed trunk by the bin. Both its
  // concrete edging and groundcover sample the existing graded apron.
  const edge=(a:P,b:P)=>m.beam(lift(a,-.014),lift(b,-.014),.095,.129,0xb5b1a5)
  for(let i=0;i<42;i++){
    const a=bedStart+(L-bedStart)*i/42,b=bedStart+(L-bedStart)*(i+1)/42
    edge(bed(a,0),bed(b,0))
    edge(bed(a,1),bed(b,1))
    for(let j=0;j<5;j++){
      const t=j/5,u=(j+1)/5
      m.quad(bed(a,t),bed(a,u),bed(b,u),bed(b,t),0x889e56,4)
      if(!i)edge(bed(a,t),bed(a,u))
      if(i===41)edge(bed(b,t),bed(b,u))
    }
    const near=bed(a,0),far=bed(a,1),width=Math.hypot(near[0]-far[0],near[2]-far[2])
    for(let j=0;j<Math.ceil(width*2.7);j++){
      const p=bed(a+(b-a)*m.rand(),.09+.82*m.rand())
      if(Math.hypot(p[0]+1008.49551,p[2]+416.58478)<.36)continue
      m.plant(p,.124+.136*m.rand(),j%2?2:5)
    }
  }
  for(const u of guards14){
    m.pipe(f.guard(u,-.038),f.guard(u,.389),.141,0xbcbcb4,12,true)
    m.pipe(f.guard(u,.387),f.guard(u,.404),.133,0xcfcfc5,12,true)
  }
  // Keep the original planting pocket to the left of the double shelter.
  {
    const pt=(u:number,v:number,h:number)=>f.bay(206.45+u*1.018,1.03+v*.81,h)
    m.quad(pt(-1,-1,.059),pt(-1,1,.059),pt(1,1,.059),pt(1,-1,.059),0x8d9f59,4)
    const ring=[[-1,-1],[-1,1],[1,1],[1,-1],[-1,-1]]
    for(let j=0;j<4;j++){
      const [x,y]=ring[j],[u,v]=ring[j+1]
      m.beam(pt(x,y,.046),pt(u,v,.046),.087,.112,0xb0ac9c)
    }
    for(let i=0;i<29;i++){
      const u=m.rand()*1.81-.905,v=m.rand()*1.76-.88
      if(Math.hypot(u*1.018,v*.81)<.33)continue
      m.plant(pt(u,v,.064),.183+.139*m.rand(),i%2?2:5)
    }
  }
  // Stainless two-compartment refuse bin immediately before the shelter.
  const r=(a:number,b:number,h:number)=>f.shed(188.91+a,4.326+b,h)
  m.beam(r(-.428,0,.444),r(.428,0,.444),.512,.887,0x969a96)
  m.beam(r(-.47,0,.95),r(.47,0,.95),.564,.063,0xbbbbb4)
  for(const d of [-.208,.208]){
    m.beam(r(d-.158,-.257,.735),r(d+.158,-.257,.735),.024,.181,0x303334)
    m.beam(r(d-.103,-.261,.412),r(d+.103,-.261,.412),.024,.192,d>0?0x587288:0x787e78)
  }
}
// A189–193. The planted cuts are on the kerb side of the yellow
// tactile strip; clear it continuously past all four existing trunks.
function outerWalk14(m:Lot,f:Front14){
  const p=f.outer
  for(const a of outerPosts14){
    m.pipe(p(a,-7.585,-.042),p(a,-7.585,.381),.12,0xbdbbb4,10,true)
    m.pipe(p(a,-7.585,.38),p(a,-7.585,.395),.111,0xcccac1,10,true)
  }
  for(const a of outerTrunks14){
    const at=(s:number,t:number,h:number)=>p(a+s,-7.858+t,h)
    m.quad(at(-.74,-.292,0),at(-.74,.292,0),at(.74,.292,0),at(.74,-.292,0),0x786249,104)
    for(let i=0;i<64;i++){
      const u=m.rand()*1.416-.708,v=m.rand()*.506-.253
      if(Math.hypot(u,v)<.236)continue
      const h=.059+.11*m.rand()
      const c=[0x506337,0x60753d,0x788348,0x566d38][i%4]
      m.tri(at(u-.057,v,-.002),at(u+.064,v,-.002),at(u+.043,v+.039,h),c,4)
      m.tri(at(u,v-.054,-.002),at(u,v+.059,-.002),at(u-.061,v-.037,h*.89),c,4)
    }
  }
}
type Rubble=(m:Lot,a:number,b:number,at:(s:number,h:number,d:number)=>P,high:(s:number)=>number,tone?:number)=>void
function eastWall14(m:Lot,f:Front14,rubble:Rubble){
  const q=f.corner
  const base=([x,,z]:P):P=>[x,6.24,z]
  for(let j=0;j<10;j++){
    const v=j/10,w=(j+1)/10
    for(let i=0;i<8;i++)m.quad(f.crest(i/8,v),f.crest(i/8,w),f.crest((i+1)/8,w),f.crest((i+1)/8,v),0x798e53,4)
    for(const i of [0,1]){
      const p=f.crest(i,v),r=f.crest(i,w)
      m.quad(base(p),p,r,base(r),i?0xa7a596:0x788956,104)
    }
  }
  m.quad(q(0,-.126),q(0,1),q(1,1),q(1,-.126),0x7f827a,104)
  m.beam(q(0,1,.077),q(1,1,.077),.272,.085,0xb7b3a7)
  // The survey shows the handrail standing back from the coping
  // toward the bin, on the turf behind the last exposed wall panel.
  for(let i=1;i<f.railPosts.length;i++){
    const a=f.railPosts[i-1],b=f.railPosts[i]
    for(let j=1;j<=3;j++)m.pipe(a[j],b[j],.024,white,7)
    m.pipe(b[0],b[3],.032,white,8)
  }
  // Continue the adjoining parcel wall with its actual stone pattern.
  const a=q(0,1),b=q(1,1),length=Math.hypot(b[0]-a[0],b[2]-a[2])
  const prior=m.finishKind
  m.finishKind=104
  const k=.55,H=a[1]-6.492
  rubble(m,0,length/k,(u,h,d)=>q(u*k/length,h*k/H,-d*k),()=>(H-.001)/k,.76)
  // Keep the handrail and the laid stone continuous behind the bin.
  const h=f.returnHigh,w=f.returnWall
  for(const [u,v,n] of [[0,5.13,3],[5.13,10.45,3],[10.45,14.15,2]]){
    rubble(m,u/k,v/k,(t,y,d)=>w(t*k,y*k,d*k),t=>h(t*k)/k,.76)
    for(let i=0;i<n;i++){
      const a=u+(v-u)*i/n,b=u+(v-u)*(i+1)/n
      m.quad(w(a,-.66),w(a,h(a)),w(b,h(b)),w(b,-.66),0x77796b)
      m.beam(w(a,h(a)),w(b,h(b)),.191,.081,0xadaea6)
    }
  }
  for(let i=0;i<28;i++){
    const a=5.13+9.02*i/28,b=5.13+9.02*(i+1)/28
    for(let j=0;j<6;j++)m.quad(f.returnTurf(a,j/6),f.returnTurf(a,(j+1)/6),
      f.returnTurf(b,(j+1)/6),f.returnTurf(b,j/6),0x81955b,4)
  }
  for(let j=0;j<6;j++){
    const a=j/6,b=(j+1)/6
    m.quad(f.crest(1-a,1),f.crest(1-b,1),f.returnTurf(5.13,b),f.returnTurf(5.13,a),0x81955b,4)
    const p=f.returnTurf(14.15,a),r=f.returnTurf(14.15,b)
    m.quad(p,r,lift(r,-1.05),lift(p,-1.05),0x6d7c4b,4)
  }
  m.finishKind=prior
  m.pipe(q(.966,0,-.075),q(.966,.916,-.09),.064,0xdfded8,9)
  m.pipe(q(.966,.916,-.09),q(.966,1.003,.071),.064,0xe1dfd8,9)
}
export function front14View(m:Lot,rubble:Rubble){
  const f=front14(m.grade.surface)
  m.finishKind=105
  streetPanels14(f,(a,b,c,d,j,u)=>{
    const fade=Math.min(1,Math.max(0,(u-247)/9.8))
    const into=Math.min(1,Math.max(0,(154-u)/15))
    const worn=m.grade.court?(96+Math.round(75*fade))*65536+(99+Math.round(72*fade))*256+101+Math.round(64*fade):
      (185-Math.round(14*fade+31*into))*65536+(176-Math.round(5*fade+25*into))*256+160+Math.round(5*fade-14*into)
    const colour=j===26||j===27?0xbdb9ac:j===24?0xb4ad9f:j<16||j===25?worn:j===16?0x928f87:j===17?0xc5c1b7:j===18?0xaca89b:
      j===22?0x82955a:j>=21?0xb6b4aa:0xbebbb1
    m.quad(a,b,c,d,colour,j<16||j===25?107:colour===0x82955a?4:104)
    if(j===24)m.quad(a,d,lift(d,-.39),lift(a,-.39),0x8f8c81,104)
    if(j===20&&(u<165.05||u>212.90))m.quad(b,c,lift(c,-.96),lift(b,-.96),0x999486,104)
    if(j===27)m.quad(b,c,lift(c,-1.35),lift(b,-1.35),0x8a876c,104)
    if(j===19&&Math.round(u*10)%12===2)m.beam(a,f.floor(u-.4,4.10,-.004),.013,.012,0x999589)
  })
  paint14(m,f)
  masts14(m,f)
  eastWall14(m,f,rubble)
  outerWalk14(m,f)
  shelter14(m,f)
}
