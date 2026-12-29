// Rebuilt in section curves from the supplied front, three-quarter and side images.
// Coordinates use the portrait's centreline and a 140-unit chin-to-fin scale.
import {series as S,smooth as fade,G,surface} from './loft.mjs'
const {PI,sin,cos,sqrt,abs,max,min,pow}=Math, tau=2*PI
const d=.002219, H=p=>1.81905-d*(p-30)
const head='head',silver='Mask_Silver'
// The portrait describes the section curves, not the paint. Re-light silver in each scene.
// Profile sections in portrait pixels. The cheek drops in two planes,
// with a second edge meeting the chin instead of a continuous oval.
const cut=[
 [30,.04,-5.25,-5.29],[33,2.49,3.46,-6.54],[40,5.67,15.65,-10.41],[47,8.82,24.57,-15.09],
 [53,13.52,31.53,-19.8],[59,20.15,37.36,-23.1],[68,28.11,44,-29.45],
 [77,33.96,47.8,-34.2],[85,38.3,50.05,-37.44],[95,39.08,53.4,-39.82],
 [105,39.34,55.32,-40.66],[116,39.46,56.13,-39.75],[126,38.88,54.53,-36.24],
 [136,36.76,51.59,-30.45],[145,35.35,49.1,-24],[150,33.06,47.87,-18.56],
 [155,29.57,46.79,-11.4],[161,23.93,45.94,1],[165,18.35,45.57,12],
 [168,13.92,45.27,22],[169.9,8.26,44.38,32],[170.45,.12,41,40.91]]
// Fair only the broad longitudinal panels. Averaging continuous sections
// before sampling avoids bands in the specular response at the CAD stations.
// The fin tip, chin end and stamped details retain their precise outlines.
const panels=[]
for(let i=0;i<=562;i++){
 const p=30+i*.25, r=fade(33,54,p)*fade(169.9,157,p)
 const row=[p]
 for(let k=1;k<=3;k++){
   let val=0
   // Widen the fairing pass in the cheek only. The lens lip and the crest
   // retain their own sections and the side outline is not sanded down.
   const reach=.78*r*(1+(k===1?0:.73)*fade(100,123,p)*fade(164,142,p))
   for(let j=-8;j<=8;j++)val+=S(cut,p+reach*j,k)*(9-abs(j))/81
   row.push(val)
 }
 panels.push(row)
}
function section(p,k=1){
 if(p<33||p>169)return S(cut,p,k)
 const h=(p-30)*4,i=Math.floor(h),t=h-i
 return panels[i][k]*(1-t)+panels[i+1][k]*t
}
const width=p=>section(p)+1.055*G(p-63,12.82)+.875*G(p-159.3,4.15)
// A continuous pair of flutes cut into the crown. Azimuthal sections
// continue past the visible outline, including the recess at the back.
// Two swept transitions, lower return curving up towards the temple.
// Keep the upper ribbon broad in profile with no pointed pit at the brow.
const flutes=[[.389,89.9,89.9],[.398,86.4,93.65],[.447,81.49,95.74],[.562,74.5,96.58],
 [.737,66.97,95.25],[.94,60.89,92.43],[1.17,56.32,87.3],[1.41,54.07,81.39],
 [1.68,52.34,75.72],[1.96,53.36,72.98],[2.39,58.72,68.43],[2.57,63.2,63.2]]
function crown(angle,p){
 const az=min(tau-angle,angle)
 if(az<=.389||az>=2.57||p<52||p>97)return [0,0]
 const a=S(flutes,az),b=S(flutes,az,2),t=(p-a)/max(.09,b-a)
 const w=fade(.389,.498,az)*fade(2.57,2.1,az)
 // The bevels are of comparable width even as the channel tapers.
 const width=5.58/max(16,b-a)
 const roll=y=>{const w=min(1,max(0,y/width)),f=.162
   return (w<f?w*w/(2*f):w>1-f?1-f-(1-w)**2/(2*f):w-.5*f)/(1-f)}
 const k=roll(t)*roll(1-t)
 return [w*k*2.77,w*(.275*k-1.84*G(t-1+.52*width,width*.475)-1.91*G(t-.46*width,width*.52))]
}
// The lip is a press-formed part of the same shell. Vary the physical
// section with lateral distance. Only the narrow central groove darkens.
const mouth=[
 [-3.4,0,1],[-1.74,.09,.992],[-.82,.209,.972],[-.3,.203,.922],[-.05,.197,.7],
 [.18,-.02,.34],[.47,-.27,.19],[.85,-.29,.19],[1.12,-.14,.42],[1.52,.37,.89],
 [2.36,.89,.97],[3.52,1.19,.89],[4.16,1.27,.935],[4.8,1.12,.88],[5.78,.86,.765],
 [6.42,.435,.581],[6.93,.217,.492],[7.56,.215,.718],[8.47,.197,.966],[10.55,.003,1],[10.7,0,1]]
function relief(x,p,k=1){
 const a=abs(x)/17.32
 if(a>=1||p<144||p>160)return k===1?0:1
 const edge=fade(1,.853,a)
 // The lower roll is straight over the chin and tapers into short,
 // blunt corners. Round the transition instead of pinching the ends.
 const t=a-.356
 const scale=1-.062*a*a-1.073*.5*(t+sqrt(t*t+.0051))
 const u=(p-147.79-.435*a*a+.109*G(a-.4,.32))/scale
 return k===1?S(mouth,u,1)*edge*(1-.502*a*a):1+edge*(S(mouth,u,2)-1)
}
const chinCorner=p=>16.18-.034*(p-150)-.044*max(0,p-151)**2-.35*G(p-148.1,1.68)
function zFront(x,p){
 const a=width(p),f=section(p,2),b=section(p,3),X=abs(x)
 const rx=min(1,X/a),q=sqrt(max(0,1-rx*rx))
 const z=(f+b+(f-b)*q)*.5
 const brow=G(p-98+.32*(X-17),5)*G(X-21,16)
 const dish=G(p-116+.405*(X-18),11.8)*G(X-18,17)
 const ridge=(5.84*max(0,1-X/28)**1.62+.27*max(0,1-X/2.4))*fade(77,100,p)*(1-.535*fade(127.4,154.6,p))
 const bladeWidth=2.94+4.98*fade(32,55,p)
 const sail=(.75*G(X,bladeWidth*.83)+.25*max(0,1-X/bladeWidth))*fade(30,51,p)*fade(106,78,p)*8.7
 const bevelFin=.86*fade(36,57,p)*fade(95,79,p)*fade(bladeWidth+1.21,bladeWidth-.86,X)
 const chinWidth=4.35+.012*(p-155)
 const keel=fade(149.68,158.3,p)*fade(170.45,168.72,p)
 // The lower centre is a narrow, softly chamfered flat, distinct from
 // the sharper centre ridge above the lip. Turn into it below the roll.
 const flat=fade(149.9,155,p)*fade(170.32,168.29,p)*fade(chinWidth+.37,chinWidth-.85,X)
 const chin=(2.30*fade(chinWidth+.91,chinWidth-.48,X)-.11*G(X-chinWidth-1.65,1.86))*keel+
   flat*(-.533+.202*X+.008*X*X)
 const line=34.37-.297*(p-114)-.0038*(p-126)**2
 const jaw=(.44*G(X-line+4.0,5.12)-.91*G(X-line-1.4,4.58))*fade(110,134,p)*fade(168,151,p)
 const cheekPlane=fade(109,127,p)*fade(169,158,p)
 // One wide malar plane, carried down and inwards from the outer
 // eye. The broad return takes the highlight right down to the jaw.
 const cheekAxis=25.35-.254*(p-126)
 const bevel=.682*G(X-cheekAxis,17.6)*G(p-130,24.15)*fade(3.8,19.5,X)
 const hollow=.59*G(X-14.1,10.57)*G(p-135.7,14.21)
 // Swept cheek turns into the small plane beside the chin. The outer
 // line leaves the corner almost upright before it runs in under the jaw.
 const end=chinCorner(p)
 const lower=fade(146.79,150.83,p)*fade(168.36,162.16,p)*(
   -.658*fade(end+2.95,end-1.55,X)*fade(2.75,7.12,X)+.055*G(X-end-1,3.3)-.048*G(X-end,1.75))
 // Carry the temple forward to support the lens at its outer return. This
 // keeps the eye rounded when seen obliquely without moving the front outline.
 const orbital=5.79*fade(14.65,37.9,X)*G(p-108.55,18.62)
 // A shallow chord across the cheek, with zero slope at either return.
 // This keeps a single highlight travelling from the temple into the jaw.
 const arc=fade(.112,.614,rx)*fade(.978,.613,rx)
 const facet=-1.39*arc*fade(111,132,p)*fade(157,142,p)
 const sculpt=sail+bevelFin+ridge+facet+.95*brow-1.06*dish+.19*jaw+relief(x,p)+chin+orbital+cheekPlane*(bevel-hollow+lower)
 const wrap=fade(0,.44,q)
 const fair=sin(min(1,q/.592)*PI*.5)**2
 return z+(wrap+(fair-wrap)*fade(97,115,p)*fade(160,144,p))*sculpt*fade(170.415,169.9,p)
}
const xyz=(x,p,z,c)=>[x*d,H(p),z*d,c]
// Fair the normals on the broad mask panels in physical space. Use sample
// spacing on the nonuniform grid, so the extra rows at the lip line cannot
// pull the jaw highlight upward. Keep the sharp features out of both passes.
function cheekFinish(g,cols){
 const {position:p,normal:n}=g.attributes
 const mix=new Float32Array(p.count)
 const src=n.array
 for(let i=0;i<p.count;++i){
   const px=abs(p.getX(i))/d,y=30+(1.81905-p.getY(i))/d
   const slot=1-fade(22,16.3,px)*fade(140.5,146.76,y)
   const surface=fade(108,129,y)*fade(167,151,y)*fade(3,15,px)
   mix[i]=slot*surface*fade(.01,.51,cos(tau*(i%cols)/cols))
 }
 for(const across of [true,false]){
   const original=src.slice(),step=across?1:cols
   for(let i=0;i<p.count;++i){
     const w=mix[i]
     if(w<=0)continue
     let sx=0,sy=0,sz=0,weight=0
     for(const sign of [-1,1]){
       let r=0,last=0
       for(let j=i;j>=0&&j<p.count;j+=sign*step){
         if(j!==i){
           const k=j-sign*step
           const dx=p.getX(j)-p.getX(k),dy=p.getY(j)-p.getY(k),dz=p.getZ(j)-p.getZ(k)
           last=r;r+=sqrt(dx*dx+dy*dy+dz*dz)/d
           if(r>10.5||mix[j]<.001)break
           const v=G((r+last)*.5,across?4.8:5.6)*(r-last)
           sx+=.5*v*(original[3*k]+original[3*j])
           sy+=.5*v*(original[3*k+1]+original[3*j+1])
           sz+=.5*v*(original[3*k+2]+original[3*j+2])
           weight+=v
         }
       }
     }
     if(weight<.001)continue
     const a=.91*w,b=a/weight
     const x=original[3*i]*(1-a)+b*sx,y=original[3*i+1]*(1-a)+b*sy,z=original[3*i+2]*(1-a)+b*sz
     const q=1/sqrt(x*x+y*y+z*z)
     n.setXYZ(i,x*q,y*q,z*q)
   }
 }
}
// At the chin pole the last ring has finite width. Stitch across the
// underside with the existing boundary vertices, winding towards -Y.
function sealChin(g,cols){
 const start=g.attributes.position.count-cols
 const old=g.index
 const faces=new old.array.constructor(old.count+3*(cols-2))
 faces.set(old.array)
 let pos=old.count
 for(let i=0;i<cols/2;i++){
   const a=start+i,b=start+(cols-i)%cols
   if(i>0){faces[pos++]=a;faces[pos++]=b;faces[pos++]=a+1}
   if(i+1<cols/2){faces[pos++]=a+1;faces[pos++]=b;faces[pos++]=start+cols-i-1}
 }
 g.setIndex(new old.constructor(faces,1))
 g.computeVertexNormals()
}
export function makeHead(T,emit){
 const patch=surface(T,(g,bone,mat)=>{
   if(mat===silver&&g.attributes.position.count===rows.length*600){
     sealChin(g,600)
     cheekFinish(g,600)
   }
   if(mat==='Eye_Glow'){
     // Parameterise the whole asymmetric eye up to its actual rolled edge.
     // The coordinate radius is independent of the slant of the almond.
     const uv=[],a=g.getAttribute('position')
     for(let i=0;i<a.count;i++){
       const theta=tau*(i%192)/192,r=(.0002+1.0028*Math.floor(i/192)/52)*.998
       uv.push(.5-.5*cos(theta)*r,.5+.5*sin(theta)*r)
     }
     g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   }
   emit(g,bone,mat)
 })
 // Concentrate rows at the slot, without intersecting auxiliary lip faces.
 const rows=[]
 for(let i=0;i<=408;i++){
   const p=30+140.45*(.5-.5*cos(PI*i/408))
   if(p<144||p>160)rows.push(p)
 }
 for(let i=0;i<=176;i++)rows.push(144+16*i/176)
 rows.sort((a,b)=>a-b)
 patch(silver,head,600,rows.length-1,(u,v)=>{
   const p=rows[Math.round(v*(rows.length-1))],ang=u*tau
   const x=width(p)*sin(ang),q=cos(ang),X=abs(x)
   const b=section(p,3),f=section(p,2)
   const [flute,inner]=crown(ang,p)
   const nape=G(p-56,13)*G(X,4.3)*fade(-9,-28,b)*fade(0,-.92,q)
   // Carry a fine fold over the crown and taper it out at the nape.
   const dorsal=fade(31,59,p)*fade(130,88,p)*fade(-.52,-.98,q)
   const crest=dorsal*(.76*G(X,1.84)-.17*G(X-2.33,.67))
   const occiput=fade(-.26,-.72,q)*G(p-136-1.4*G(X,6),2.35)
   const z=(q>0?zFront(x,p):(b+f+(f-b)*q)*.5)-flute*q-crest+occiput-1.4*nape+2.48*fade(0,-.93,q)*G(p-120,23)
   // The silver edge turns upward under the ear rather than hanging
   // down in a second lobe behind the vent.
   const up=fade(26,-35,z)*fade(109,171,p)
   const cutback=fade(27,-8,z)*fade(-.95,-.28,q)*fade(106,139,p)
   const rim=G(p-116+.405*(X-18),11.6)*G(X-18,15)
   const sidewall=(.823-.267*rim*max(0,q))*(1-.144*fade(122,142,p)*fade(26,5,X))
   const rolled=q>0?relief(x,p,2):1
   const temple=G(p-94,12)*fade(37,33,X)*fade(19,34,X)
   const line=34.37-.311*(p-114)-.0038*(p-126)**2
   const plane=1-.022*G(X-line-1,8.03)*fade(108,132,p)*fade(169,153,p)
   const edgeLight=1+.164*G(X-26+.23*(p-128),13.3)*G(p-135,22)*fade(.09,.53,q)
   const chinReturn=1-.15*G(X-chinCorner(p),1.68)*fade(146.84,149.17,p)*fade(166,156,p)
   const shade=sidewall*edgeLight*chinReturn*plane*(1-.39*inner)*(1-.21*occiput)*rolled
      *(1-.16*temple)*(1-.409*fade(107,87,p))
   return xyz(x-flute*sin(ang),p-29.04*up-3.38*cutback,z+12.37*up+2.55*cutback,[shade*.962,shade*.979,shade*1.032])
 },false,true)
 // The median fin is a folded continuation of the shell ending at the gem.
 for(const j of [-1,1]){
   patch(silver,head,123,13,(u,v)=>{
     const p=30.08+59.01*u,h=fade(.0,.24,u)*fade(1,.834,u)
     const x=v*(1.29+.46*u)*h
     const z=zFront(x,p)+(.045+1.26*(1-v))*h
     const cc=(.746+.06*v+.115*G(v,.165))*(j===1?1:.787)
     return xyz(j*x,p,z,[cc*.90,cc*.942,cc*1.1])
   },j===1)
 }
 // The inset follows the central ridge instead of hovering at a fixed depth.
 // Make the narrow rolled seat and the stepped, polished facets separately.
 const rhombus=[[0,88.55],[5.13,99.10],[0,109.2],[-5.13,99.10]]
 function cutPoint(i,r,z){
   const x=r*rhombus[i%4][0],p=99.23+r*(rhombus[i%4][1]-99.23)
   return [x,p,Math.max(zFront(x,p),61.34-.025*(p-99.23)-.37*abs(x))+z]
 }
 function facets(mat,outline,light){
   for(let i=0;i<4;i++){
     const g=new T.BufferGeometry(),verts=[],colors=[],indices=[]
     for(const [r,z,tint] of outline){
       for(let k=0;k<2;k++){
         const [x,p,y]=cutPoint(i+k,r,z)
         verts.push(x*d,H(p),y*d)
         const col=light[i].map(f=>tint*f)
         colors.push(...col)
       }
     }
     for(let l=2;l<outline.length*2;l+=2)indices.push(l-2,l,l-1,l-1,l,l+1)
     g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
     g.setAttribute('ink',new T.Float32BufferAttribute(colors,3))
     g.setIndex(indices);g.computeVertexNormals();emit(g,head,mat)
   }
 }
 const bezel=[[.69,.73,.85],[.43,.44,.50],[.27,.29,.33],[.85,.89,.96]]
 facets(silver,[[1.13,-1.37,.46],[1.043,.43,.79],[1.005,.54,1],[.965,.48,.8],[.9,.15,.22]],bezel)
 facets('Edge',[[.94,.37,.75],[.735,.115,.48]],bezel)
 const jewel=[[1.12,1.064,.958],[.649,.603,.511],[.386,.361,.338],[.859,.87,.906]]
 facets('Crystal',[[.903,.37,.32],[.87,.55,.51],[.786,.997,1.52],[.696,1.099,.5],[.339,2.128,1.21],[.265,2.315,.57],[.056,2.692,1.36],[.0001,2.703,1.2]],jewel)
 // Rounded almond diffusers seat on a tapered dark gasket, each with its own rim.
 for(const j of [-1,1]){
  // The inside return and the outer temple are different radii.
  // Independent conics would lose the flat lower inner reflectors.
  const arcs=j<0 ? [
    [[6.27,120.94],[6.24,113.19],[16.78,104.97],[25.97,105.08]],
    [[25.97,105.08],[32.32,105.16],[35.15,107.31],[34.93,111.68]],
    [[34.93,111.68],[34.60,118.52],[26.28,126.72],[18.82,126.86]],
    [[18.82,126.86],[14.93,126.94],[6.29,124.48],[6.27,120.94]]
  ] : [
    [[6.45,121.14],[6.42,114.65],[17.49,106.68],[27.63,105.98]],
    [[27.63,105.98],[33.09,105.60],[36.68,107.38],[36.55,111.43]],
    [[36.55,111.43],[36.27,117.86],[26.75,127.60],[18.59,127.70]],
    [[18.59,127.70],[14.30,127.76],[6.47,124.96],[6.45,121.14]]
  ]
  function lensSection(u,r){
    const t=4*u%1,b=1-t,seg=arcs[Math.floor(4*u)%4]
    const bez=k=>b**3*seg[0][k]+3*b*b*t*seg[1][k]+3*b*t*t*seg[2][k]+t**3*seg[3][k]
    const xx=21.2+(j>0?.4:0),yy=116.17+.34*j
    return [xx+(bez(0)-xx)*r*.974,yy+(bez(1)-yy)*r*1.046+.037*(bez(0)-xx)*r]
  }
  function diffuser(name,outer,inner,depth,profile){
    patch(name,head,192,name==='Eye_Glow'?52:16,(u,v)=>{
      const r=inner+(outer-inner)*v,[x,p]=lensSection(u,r)
      // A single dished lens, tilted to follow the mask instead of a
      // convex meniscus draped across the nose bridge.
      const temple=fade(19,36,x)*fade(1.063,1.005,r)
      const z=zFront(x,p)+depth(v,u,r)+temple*.56
      return xyz(j*x,p,z,profile(v,u))
    },j===1,true)
  }
  diffuser('Edge',1.037,.89,(v,u)=>-.08+.14*sin(v*PI),(v,u)=>u>.62?.57:.8)
  diffuser(silver,1.033,.945,(v,u)=>-.03+1.16*(1-v)+.29*sin(v*PI),(v,u)=>{
    const under=G(u-.866,.11),amber=G(u-.325,.109)
    const level=(.744+.292*sin(v*PI))*(1-.46*under-.22*amber)
    return [level,level*(.903-.25*amber),level*(.718-.49*amber)]
  })
  diffuser('Eye_Glow',1.003,.0002,(v,u,r)=>1.02+7.37*(1-v*v)**.567,
    (v,u)=>{
      const amber=(j<0?.65:.42)*G(u-.346,.146)*v**7+.061*v**6
      return [1,1-.32*amber,1-.91*amber]
    })
  // Local casting coordinates: t runs aft to the forward edge and m
  // runs down the long diagonal. The front bevel, chamfer at the crown
  // and the inner face of the vent all share the same skewed section.
  function cast(t,m,depth,top=0){
    const f=(t+1)*.5,y=(m+1)*.5
    // A raked top cap projects above the vent in profile but recedes
    // towards the shell in front view. Keep the full lower tip.
    const upper=fade(.49,.0,y), rake=upper*max(0,1-f)
    const p=94.47+8.39*f+(43.16+3.73*f)*y+2.34*upper*(1-.12*f)+top+4.64*rake+4.57*f*upper
    const z=-14.14+25.26*f+(16.43-10.29*f)*y+.24*sin(PI*y)+1.95*rake-.93*f*upper
    const w=48.17+.34*f-7.38*y-(3.68+4.58*f)*y*y-.77*fade(0,.78,f)*upper+.57*G(y-.11,.118)-.262*G(y-.39,.16)+.56*G(y-.687,.125)-1.11*fade(.791,.984,y)
      +1.28*rake-1.75*G(y-.508,.263)+.43*G(y-.95,.151)
    return [w+depth,p,z]
  }
  function auricle(name,profile){
    patch(name,head,192,profile.length-1,(u,v)=>{
      const [r,hue,depth,top=0,retreat=0]=profile[Math.round(v*(profile.length-1))]
      const b=u*tau, sn=sin(b),cs=cos(b)
      const mag=pow(abs(sn)**12+abs(cs)**12,-1/12)
      const m=sn*mag,t=cs*mag
      const blend=fade(.29,1,r)
      const y=m*r+.146*(1-blend),f=t*r+.053*(1-blend)
      const cap=fade(.45,.99,-m)
      const [w,p,z]=cast(f,y,depth,top*cap)
      const lip=fade(-.37,-.84,m)*G(y+.78,.046)
      const l=hue*(1-.11*fade(120,148,p))*(1-.33*lip)*(1-.19*cap*fade(-.44,-3.2,depth))
      return xyz(j*(w+.287*fade(-.724,-.831,y)),p,z-retreat*fade(.52,.999,t)-cap*fade(-4,-11,depth)*1.12,[.94*l,.963*l,1.024*l])
    },j===-1,true)
  }
  auricle('Edge',[[.0001,.66,-1.92],[.23,.76,-1.9],[.327,.67,-1.81],[.341,.48,-1.67]])
  auricle(silver,[[.341,.12,-1.67],[.348,.215,-1.32],[.353,.26,-.37],[.369,.65,-.031],[.4,.91,.03],
    [.458,.9,.05],[.64,.894,.064],[.708,.89,.052],[.749,.85,.062],[.776,.8,.056],[.79,.83,.058],[.818,.849,.059],[.855,.86,.067],[.88,.86,.062],[.915,.99,.15],
    [.959,.86,.145],[.982,.84,.064],[.997,.78,-.071],[1,.77,-.315],
    [1.003,.85,-.745,-.48,.03],[1.004,.967,-2.44,-1.69,.13],[1.005,.961,-4.55,-3.13,.199],
    [1.004,.886,-5.18,-3.58,.305],[1.002,.841,-5.7,-3.94,.46],[1.001,.83,-6.25,-4.32,.73],
    [1.001,.8,-7.3,-5.08,.92],[1.001,.79,-9.41,-6.57,1.32],[1.001,.731,-11.5,-8.12,1.32],[1.001,.62,-12.23,-8.36,1.32],[1.001,.495,-13.2,-8.1,1.32],[1.001,.42,-17.6,-7.36,1.32]])
 }
}
