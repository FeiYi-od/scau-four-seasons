import {surface,series as S,smooth as ease,G} from './loft.mjs'
import {front,timer} from './blueprint.mjs'
const {PI,sin,cos,sqrt,max,min,abs}=Math
const unit=.002239
const datum=y=>1.8859-y*unit
const shell=[[1.2,.141,-.092,.108],[1.26,.16,-.105,.115],[1.32,.176,-.128,.118],[1.36,.183,-.132,.112],[1.4,.193,-.13,.085],[1.425,.205,-.12,.065],[1.438,.205,-.115,.056],[1.447,.193,-.11,.049],[1.463,.148,-.103,.038],[1.471,.11,-.1,.033],[1.477,.079,-.098,.031]]
const depth=(x,y,back)=>{
 let w=S(shell,y),b=S(shell,y,2),f=S(shell,y,3)
 return ((b+f)+(back?-1:1)*(f-b)*sqrt(max(0,1-(x/w)**2)))/2
}
const lerp=(a,b,t)=>(1-t)*a+t*b
const control=(s,t)=>{
 if(s<.438){
  // The inner edges roll toward one another below the lamp, then
  // straighten into the two gold end cuts (front.png, rows 226–268).
  const x=(lerp(S(front,s),S(front,s,3),t)-225.4)*unit+
    (.018*t*(1-t)-.0016*t*t)*ease(.108,0,s)
  const y=datum(lerp(S(front,s,2),S(front,s,4),t))
  // Follow the crown of the pectoral. A constant lift on the original
  // elliptical shell left a visible gap at the upper outside corner.
  const slope=sqrt(max(0,1-(x/S(shell,y))**2))
  const chest=.0084*G(x-.080,.064)*G(y-1.332,.063)*slope
  const z=depth(x,y,false)+.0075+chest+.0016*G(x-.076,.051)
    +.0013*G(y-1.294,.048)-.0018*ease(.315,.437,s)*ease(.32,1,t)
  return [x,y,z]
 }
 const q=control(.43799,t)
 const p=[[.438,...q],[.473,.126+.061*t,1.465-.024*t,.026-.018*t],
  [.505,.127+.068*t,1.472-.016*t,.011-.022*t],
  [.55,.129+.067*t,1.474-.014*t,-.030],[.596,.127+.06*t,1.464-.018*t,-.086],[.66,.123+.061*t,1.425-.026*t,-.118+.019*t],
  [.725,.107+.063*t,1.39-.051*t,-.122+.028*t],[.862,.066+.043*t,1.356-.077*t,-.132+.018*t],
  [1,0,1.345-.082*t,-.14+.024*t]]
 let x=S(p,s),y=S(p,s,2),z=S(p,s,3)
 if(s>=.66){
   // Taper the rear return into the curved back instead of letting the
   // lower outside edge stand proud near the armpit.
   const back=depth(x,y,true)-.008
   z=lerp(z,min(z,back),ease(.66,.77,s))
   z=lerp(z,back,.77*ease(.67,.796,s)*ease(.44,.99,t))
   z-=.012*G(s-.70,.054)*ease(.42,.90,t)*ease(.66,.69,s)
 }
 // Seat the return inside the shoulder line, clear of the moving arm.
 const tuck=G(s-.644,.067)*ease(.35,.99,t)
 x-=.016*tuck;z-=.012*tuck
 return [x,y,z]
}
// Fair the transition from traced frontal coordinates to curved shoulder
// in all three directions with the same kernel on both gold inlays.
function plate(s,t){
 const p=control(s,t)
 if(s<.23||s>.74)return p
 const radius=.015*ease(.23,.306,s)*ease(.74,.63,s)
 const sum=p.map(x=>x*6)
 for(const offset of [-2,-1,1,2]){
   const a=control(s+offset*radius,t)
   for(let k=0;k<3;k++)sum[k]+=a[k]*(abs(offset)===1?4:1)
 }
 return sum.map(x=>x/16)
}
// Fitting offsets along the wrap direction normal (mm at suit scale).
// Each station spans the inner lip, both inlays and the sleeve edge at
// t = 0, .2, .4, .6, .8, 1. Sampled against the combined torso and
// deltoid surfaces, including their neck and clavicle relief. The outer
// lip clears the moving shoulder while the inner edge seats on the chest.
const fit=[
 [0,-3.4,-3.1,-2.5,-3.8,-4,-4.3],
 [.075,-4,-4.1,-3.2,-2.6,-3.5,-3],
 [.16,-4,-4.3,-4,-2.2,-2.9,-3.9],
 [.23,-3.9,-4,-4.1,-2.5,-2,-3.2],
 [.30,-3.8,-3.6,-3.6,-2.3,-1.8,-1],
 [.355,-3.4,-3.5,-3.2,-1.6,-1.4,-.6],
 [.406,-1.6,-2.3,-2.8,-1,-1,-1.4],
 [.432,-1.5,-1.7,-1.4,.5,1.1,5.7],
 [.457,-4.5,-3.1,-.8,2.9,4.7,9.2],
 [.482,-6.8,-4.8,-3,.5,2,5.2],
 [.51,-5.3,-4.8,-4.3,-3,-.5,2.4],
 [.54,-2.9,-2.7,-3.3,-2.6,2.4,4.1],
 [.571,-1.1,-1,-1.9,1.8,8,11.8],
 [.588,-2.3,-2.8,-3.8,.3,5.4,9.5],
 [.62,-7,-7,-7.4,-2.6,.3,4.5],
 [.661,-11.3,-11,-9.5,-3.8,-1.8,2.8],
 [.685,-9,-9.3,-10,-7.5,-6.8,-1.8],
 [.714,-6.2,-6.5,-9.5,-14.3,-15.8,-5.3],
 [.745,-5,-5.4,-7.5,-11,-16.4,-14],
 [.78,-4.4,-4.5,-5.8,-7.5,-8.7,-8.9],
 [.85,-3.1,-2.4,-3.1,-4.8,-6,-5.8],
 [.9,-2.5,-1.2,-.6,-2.2,-3,-3],
 [.96,-3.2,-2.3,-2.7,-2.8,-2.4,-3],
 [1,-6.7,-6.2,-7.5,-8,-8.2,-8.8]
]
// Fair the contacts across both principal directions. Extrapolated
// control points at the lips preserve the measured edge position.
function seatOffset(s,t){
 const k=t*5,i=Math.min(Math.floor(k),4),u=k-i,v=1-u
 const c=j=>.25*S(fit,s-.008,j)+.5*S(fit,s,j)+.25*S(fit,s+.008,j)
 const b=c(i+1),d=c(i+2),a=i?c(i):2*b-d,e=i===4?2*d-b:c(i+3)
 return (a*v**3+b*(4-6*u*u+3*u**3)+d*(4-6*v*v+3*v**3)+e*u**3)/6000
}
export function makeChest(T,emit){
 const patch=surface(T,emit),c='spineChest001'
 // Locate the gold end cuts in the front projection. Both metal surfaces
 // sample the same cut even on the steep inner edge of the collar.
 const tracks=[[.172,.366],[.583,.789]]
 const endX=t=>.0579+(.28-t)*.0115
 const start=t=>{
   let lo=0,hi=.21
   for(let k=0;k<18;k++){
     const s=(lo+hi)/2
     if(plate(s,t)[0]<endX(t))lo=s;else hi=s
   }
   return (lo+hi)/2
 }
 const cut=Array.from({length:49},(_,i)=>[i/48,start(i/48)])
 const steps=232
 for(const j of [-1,1]){
   const vertex=(s,t,h,shade,under=0)=>{
     let [x,y,z]=plate(s,t)
     // Lift the upper step relative to the lower. Both the casting
     // and the inserts use this same cross section, including the return.
     h+=seatOffset(s,t)+(.00075-.00145*ease(.365,.57,t))*ease(0,.086,s)*ease(1,.81,s)
     const theta=PI*ease(.355,.708,s)
     x+=.0035*ease(.70,1,t)*ease(.36,.46,s)*ease(.60,.52,s)
     x-=under*t*ease(.06,.225,s)*(.005+.016*ease(.55,.715,s)*ease(.98,.816,s))
     const w=ease(1.272,1.417,y),n=ease(1.417,1.49,y)
     return [j*x,y+sin(theta)*h,z+cos(theta)*h,shade,{spineChest:1-w,chestUpper:w-n,neckLower:n}]
   }
   // The silver casting has a rolled perimeter. Each gold ribbon sits
   // inside its own shallow rebate with a visible shaded shoulder.
   const dist=t=>min(...tracks.map(([a,b])=>max(a-t,t-b)))
   const surfacePoint=(s,t)=>{
     const [x]=plate(s,t)
     const d=s<.3?max(dist(t),(endX(t)-x)*15):dist(t)
     const relief=ease(-.006,.045,d)
     const border=ease(0,.043,min(t,1-t))*ease(0,.016,s)
     const camber=.00043*sin(PI*t)+.00047*G(t-.459,.061)+.00024*G(t-.079,.044)+.00023*G(t-.886,.066)
     const floor=-.00154
     const h=lerp(-.0021,lerp(floor,.00204+camber,relief),border)
     const shade=(.33+.67*border)*(.20+.80*relief)
     return vertex(s,t,h,shade)
   }
   patch('Armor_Silver',{},steps,138,surfacePoint,j<0)
   // Close the three exposed boundaries into the ribcage. The lower point
   // folds back along the same trace and no longer has a hollow visible end.
   const hem=(s,t,q)=>{
     const drop=.0064+.006*ease(.29,.433,s)*ease(.80,.69,s)
     return vertex(s,t,-.0021-drop*q,.36*(1-.84*q)*(.82+.18*G(q-.048,.043)),q)
   }
   for(const t of [0,1]){
     patch('Armor_Silver',{},steps,9,(s,q)=>hem(s,t,q),t===0?j>0:j<0)
   }
   // A dyed rubber welt under the silver flange. Use the suit pigment
   // basis so it switches with the form and flexes with the same weights.
   patch('Body',{},steps,16,(s,q)=>{
     const [x,y,z,,w]=hem(s,1,.025+.44*q)
     const trim=ease(.013,.16,s)*ease(.948,.744,s)
     const a=ease(.17,.544,s)*PI*.51
     const roll=trim*(.00067+.0022*sin(PI*q)**.82)
     const l=.61+.34*G(q-.46,.354)
     return [x+j*roll*sin(a),y-roll*cos(a),z-.00021,[.094*l,.012*l,.807*l],w]
   },j<0)
   patch('Armor_Silver',{},48,9,(t,q)=>hem(0,t,q),j<0)
   for(const [a,b] of tracks){
     const starts=Array.from({length:29},(_,i)=>S(cut,lerp(a,b,i/28)))
     patch('Armor_Gold',{},steps,28,(u,v)=>{
       const t=lerp(a,b,v)
       const origin=starts[Math.round(v*28)]
       // Concentrate an extra few rings on the short end chamfer.
       const along=u*(1-.71*ease(.08,0,u))
       const s=along+origin*ease(.32,0,along)
       // Recess the edge just below the channel floor. A rolled bevel
       // blends into a broad, very slightly convex contact face.
       const d=min(v,1-v)
       const bevel=ease(0,.126,d)*ease(0,.011,along)
       const crown=.00018*sin(PI*v)+.000095*G(d-.13,.051)
       const h=-.00177+(.002079+crown)*bevel
       const brightness=(.27+.71*bevel)*(.858+.12*sin(PI*v)+.022*cos(PI*v))
       return vertex(s,t,h,[brightness,.979*brightness,.947*brightness])
     },j<0)
   }
 }
 // A single, domed cover in a shallow recess. The small lenslets of
 // the reflector register to the UV coordinates used by the timer shader.
 const mid=datum((timer.top+timer.rim)/2+.08)
 const r=unit*(timer.right-timer.left)*.5, ry=.0217, base=depth(0,mid,false)+.00425
 const seat=(a,t=1)=>{
   const dy=ry*cos(a)*t
   return [r*t*sin(a)*(1-.158*max(0,dy/ry)**1.28),mid+dy,base-.683*dy]
 }
 const latitude=84,azimuth=180
 const lamp=surface(T,(g,b,name)=>{
   const uv=[]
   for(let j=0;j<=latitude;j++)for(let i=0;i<azimuth;i++){
     const theta=2*PI*i/azimuth,q=sin(.0001+j/latitude*1.535)
     uv.push(.5+.5*sin(theta)*q,.5+.5*cos(theta)*q)
   }
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));emit(g,b,name)
 })
 lamp('Timer_Glow',c,azimuth,latitude,(u,v)=>{
   const a=2*PI*u,b=.0001+v*1.535,q=sin(b)
   const [x,y,z]=seat(a,.925*q)
   const lobe=cos((PI*.5-a+.24)*6)
   const d=min(q,sqrt(max(0,q*q+.47*.47-2*q*.47*cos(Math.acos(lobe)/6))))
   const well=G(d,.149),groove=G(d-.184,.023)
   const facet=(.5+.5*cos(24*a))*G(q-.82,.096)
   const pattern=.55*well-.19*groove+.08*facet
   // Slightly rounded lens wells over a continuous convex cover.
   // UV and azimuth share the sixfold phase of the live timer shader.
   const dome=.0171*cos(b)+.00057*pattern+.00014*G(q-.868,.032)
   const shade=1-.36*ease(.73,.96,q)+pattern-.085*G(q-.92,.035)
   return [x,y+dome*.365,z+dome,[.46*shade,.74*shade,.96*shade]]
 },true,true)
 // Dark inner gasket, narrow polished lip, bevel, then the shaded
 // sidewall disappearing beneath the fabric. Radii follow the same seat.
 const rim=[[0,.900,-.0005,.091],[.07,.905,.002,.125],[.16,.912,.00283,.19],
   [.22,.925,.00289,.39],[.29,.943,.00331,.83],[.39,.975,.00352,1],
   [.46,1.009,.00272,.88],[.53,1.019,.00149,.64],[.59,1.018,.00031,.61],
   [.66,1.005,-.00134,.36],[.71,.988,-.00197,.29],[.77,.987,-.00349,.50],
   [.89,.984,-.00911,.36],[1,.93,-.023,.135]]
 patch('Timer_Ring',c,azimuth,44,(u,v)=>{
   const [x,y,z]=seat(2*PI*u,S(rim,v)),l=S(rim,v,3)
   return [x,y,z+S(rim,v,2),[l*.93,l*.963,l]]
 },true,true)
 // The lower housing is folded silver, with a soft centre arris. The
 // recessed clearance under the glass and the return into the fabric
 // share their actual boundary vertices with the front of the housing.
 const cheek=(u,v)=>{
   const x=r*.97*u*(.0002+.9998*v**1.05)
   const y=lerp(datum(timer.bottom),datum(timer.rim-4.74-2.74*u**2.36),v)
   const slope=.61*u+.39*u**2
   const tip=depth(0,datum(timer.bottom),false)+.0043
   const crown=base+.0251-.0137*slope
   const raised=.0011*G(u,.077)+.00059*G(u-.87,.096)-.00081*ease(.93,1,u)
   const lip=.00107*G(v-.968,.04)-.00019*G(v-.917,.017)
   const z=lerp(tip,crown,v)+v*(raised+lip*(1-u*u))+.0013*sin(PI*v)-.00013*u*v*(1-v)
   return [x,y,z]
 }
 for(const side of [-1,1]){
   patch('Timer_Ring',c,54,64,(u,v)=>{
     const [x,y,z]=cheek(u,v)
     const fold=(.841+.072*side+.19*G(u,.066)-.27*ease(.86,1,u))*
                (.68+.32*ease(0,.26,v)-.08*G(v-.92,.018)+.15*G(v-.968,.031))
     return [side*x,y,z,[fold*.933,fold*.961,fold]]
   },side<0)
   patch('Timer_Ring',c,14,64,(u,v)=>{
     const [x,y,z]=cheek(1,v)
     const l=(.52-.32*u)*(.74+.26*ease(0,.28,v))
     return [side*x*(1-.165*u),y,lerp(z,depth(x,y,false)-.007,u),l]
   },side<0)
   patch('Timer_Ring',c,54,18,(u,v)=>{
     const [x,y,z]=cheek(u,1)
     const l=.24+.65*G(v,.24)-.095*G(v-.35,.15)
     return [side*x,y-.00028*sin(PI*v),lerp(z,base-.005,v),l]
   },side<0)
 }
}
