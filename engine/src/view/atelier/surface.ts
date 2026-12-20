// SPDX-License-Identifier: MIT
import {BufferAttribute,BufferGeometry,Vector3} from 'three'
import type {Portrait} from '../../content/portrait'
import {fairFace} from './fairing'
import {settleEyes} from './eyelids'
import {splitFaces,type Cage} from './cage'

const clamp=(x:number)=>Math.min(1,Math.max(0,x))
export function ramp(x:number,a:number,b:number){
  const t=clamp((x-a)/(b-a))
  return t*t*(3-2*t)
}
function bell(x:number){return Math.exp(-x*x)}
function spot(x:number,y:number,w:number,h:number){return bell(x/w)*bell(y/h)}
// The eye line is registered to the upper spine, not the end of the
// shirt. Stand the ear above the shoulder and preserve calibrated height.
export const eyeLevel=1.627,frontOffset=.040
export const headOffset=[0,eyeLevel-1.55,-frontOffset-.01] as const
// Body breadth and stature are independent controls. A tall, narrow
// resident should not acquire a long face while editing the shoulders.
export function proportion(p:Portrait){
  const h=p.height/176
  const scale=1+.58*(h-1)+.15*(p.build-1)
  // The measured unshod crown of the four rest meshes is 107.91–108.05
  // mm above eye level. Deduct this *before* scaling the body. A larger
  // head or a longer neck must not silently add centimetres, and a taller
  // character must not stretch their head or the item in their hands.
  const neck=-.006+.005*p.neckLength+.010*Math.max(0,p.neckLength)+.003*p.length+.0024*p.chin
  const bodyY=(p.height*.01-(.108+.078)*scale*p.headSize)/(eyeLevel+neck-.078)
  const vertical=scale/bodyY
  const lift=neck+.078*(p.headSize*vertical-1)
  return {ratio:scale/p.build,vertical,lift,bodyY}
}

// The 13 rows of each new pinna use the same 24-knot attachment in all
// four forms. Index the rows once. Coordinates alone would pick up the
// cheek behind the lobe, causing a notch when the ear was moved down.
const folds=new WeakMap<Cage,Float32Array|null>()
function cartilage(c:Cage){
  const old=folds.get(c)
  if(old!==undefined)return old
  const Q=c.quads,step=24*4,rows=13,one=(rows+1)*step
  const end=Q.length-126*4,first=end-2*one
  if(!c.visibility||first<0){folds.set(c,null);return null}
  const w=new Float32Array(c.tag.length)
  for(let start=first;start<end;start+=one){
    const pole=Q[start+rows*step+2]
    for(let j=start+rows*step;j<start+one;j+=4)if(Q[j+2]!==pole||Q[j+3]!==pole){
      folds.set(c,null);return null
    }
    for(let i=0;i<rows;i++){
      const weight=ramp(i+1,0,4.7)
      for(let j=0;j<step;j+=4)w[Q[start+i*step+j+2]]=weight
    }
    w[pole]=1
  }
  folds.set(c,w)
  return w
}

/** Signed distance to the actual upper lid in each neutral chart. Using a
 * generic ellipse here leaves a double line when swapping head forms. */
const upperLids=new WeakMap<Float32Array,Float32Array>()
function crease(c:Cage,form:Float32Array){
  const old=upperLids.get(form)
  if(old)return old
  const band=new Float32Array(c.tag.length)
  for(const sign of [-1,1]){
    const points:number[]=[]
    for(let i=0;i<c.tag.length;i++)if(c.tag[i]===10&&form[i*5]*sign>0)points.push(i*5)
    if(points.length<2)continue
    points.sort((a,b)=>sign*(form[a]-form[b]))
    for(let i=0;i<c.tag.length;i++){
      const x=sign*form[i*5],y=form[i*5+1]
      if(x<3||x>76||y< -35||y>49||form[i*5+2]<-30)continue
      let j=1
      while(j<points.length-1&&sign*form[points[j]]<x)j++
      const a=points[j-1],b=points[j]
      const t=clamp((sign*x-form[a])/(form[b]-form[a]||1))
      band[i]=y-form[a+1]-(form[b+1]-form[a+1])*t
    }
  }
  upperLids.set(form,band)
  return band
}

// Locate the mouth from its upper and lower seam, not a fixed head
// height. Both sexes share topology, including the interior of the mouth.
const centres=new WeakMap<Cage,number[]>()
function mouthAnchor(c:Cage,a:Float32Array,b:Float32Array,t:number){
  let ids=centres.get(c)
  if(!ids){
    ids=[26,36].map(tag=>{
      let axis=-1
      for(let i=0;i<c.tag.length;i++)if(c.tag[i]===tag&&
        (axis<0||Math.abs(a[i*5])<Math.abs(a[axis*5])))axis=i
      return axis
    })
    centres.set(c,ids)
  }
  if(ids.some(i=>i<0))return -65
  const y=(i:number)=>a[i*5+1]*(1-t)+b[i*5+1]*t
  return (y(ids[0])+y(ids[1]))*.5
}

// The lining has a separate material chart but duplicates the lip rim.
// Resolve pairs once on the undeformed cage, including the corner shared
// by both rolls. Keep all three relative morph targets watertight.
const rims=new WeakMap<Cage,number[]>()
function sealMouth(c:Cage,targets:Float32Array[],paint:Float32Array){
  let rim=rims.get(c)
  if(!rim){
    rim=[]
    const ring:number[]=[],a=c.forms[0]
    for(let i=0;i<c.tag.length;i++)if(c.tag[i]===26||c.tag[i]===36)ring.push(i)
    for(let i=0;i<c.tag.length;i++)if(c.tag[i]===2){
      const j=ring.find(k=>a[k*5]===a[i*5]&&a[k*5+1]===a[i*5+1]&&a[k*5+2]===a[i*5+2])
      if(j!==undefined)rim.push(i,j)
    }
    rims.set(c,rim)
  }
  for(let k=0;k<rim.length;k+=2){
    const i=rim[k],j=rim[k+1]
    for(const a of targets)a.copyWithin(3*i,3*j,3*j+3)
    paint[2*i]=c.tag[j]===26?1:-1
  }
}

const lipWeight=[0,.47,.92,1,1,1,1]
const upperPaint=[1,.99,.5],lowerPaint=[.33,.123,.016]
export const masculine=(p:Portrait)=>p.look==='lin'||p.look==='jun'

/** Millimetres relative to the glabella with +Z forward. This is the export
 * space as well as the artist's space. Baking affects neither armature
 * lengths nor grip offsets. Grounding runs on the skeleton afterwards. */
export function faceSurface(c:Cage,p:Portrait){
  const n=c.tag.length,m=Number(masculine(p))
  const a=p.look==='ning'&&c.alternates?c.alternates[0]:c.forms[0]
  const b=p.look==='jun'&&c.alternates?c.alternates[1]:c.forms[1]
  const ref=m===0?a:b,lidBand=crease(c,ref)
  const g=new BufferGeometry(),points=new Float32Array(n*3)
  const visibility=new Float32Array(n)
  const rest=new Float32Array(n*4),blink=new Float32Array(n*3),margin=new Float32Array(n*2)
  const talk=new Float32Array(n*3),smile=new Float32Array(n*3)
  const folds=cartilage(c)
  const mix=(i:number)=>a[i]+(b[i]-a[i])*p.frame
  const lipCentre=mouthAnchor(c,a,b,p.frame)
  for(let i=0;i<n;i++){
    if(c.visibility){
      const first=c.visibility[(p.look==='ning'?2:0)*n+i],second=c.visibility[(p.look==='jun'?3:1)*n+i]
      visibility[i]=(first+(second-first)*p.frame)/255
    }
    const k=i*5,j=i*3,tag=c.tag[i]
    const x=mix(k),y=mix(k+1),z=mix(k+2)
    const X=Math.abs(x),s=Math.sign(x),neck=ramp(z,-71,-20),front=ramp(z,-16,10)
    const eye=spot(X-32,y,27,12)*front,ocular=ramp(X,4,15)*ramp(X,60,49)*ramp(Math.abs(y),19,7)*front
    const cheek=spot(X-46,y+38,24,29)*neck
    const jaw=spot(X-46,y+78,39,32)*ramp(z,-80,-15)
    const chin=spot(X,y+105,26,24)*neck
    const nose=spot(X,y+37,16,19)*front,bridge=spot(X,y+23,10,31)*front
    const brow=spot(X-35,y-20,26,9)*front
    const mouth=spot(X,y+65,37,14)*front
    const corner=spot(X-24-p.frame*3,y+62,15,10)*front
    const lipY=y+65-(p.look==='ning'?3:0)-Math.pow(Math.min(1,X/25),2.76)*3.52
    const stretch=ramp(y,-39,-108)*ramp(y,-141,-115)*ramp(z,-45,-11)
    const scale=1+(p.headSize-1)*ramp(y,-146,-91)
    const scaleEye=p.eyeSize*ocular
    const orbit=.19*scaleEye+(.173*p.eyes-.065*(1-p.frame)+p.lidArc*(.18-.34*ramp(Math.abs(X-32),1,16)))*ocular
    const auricle=folds?folds[i]:ramp(X,61,76)*ramp(z,-43,-62)*ramp(y,19,0)*ramp(y,-72,-48)
    const lobe=auricle*ramp(y,-22,-44)
    const hinge=auricle*ramp(z,-61,-96)
    const wing=spot(X-11,y+40,6,8)*front
    const apex=spot(X,y+35,7.9,9)*front
    const arch=spot(X-36,y-19,15,12)*front
    const outerLid=(X-32)*(.169*p.eyeWidth*ocular+.153*scaleEye)
    const temple=ramp(y,98,41)*ramp(y,-123,-76)*ramp(z,-116,-51)
    const chinPad=ramp(X,0,19)*spot(X-15,y+96,21,18)*ramp(z,-36,9)
    // A short lower face still needs support beneath the lower lip.
    // Move the mental pad as a volume, separate from the occluded mouth.
    const young=1-p.frame,softChin=young*(p.look==='ning'?1:0)
    const pad=spot(X,y+88.7,22.55,15.8)*ramp(z,-2,19)*ramp(y,-68,-81)
    const throat=spot(X,y+98,28,15)*ramp(z,-24,15)
    const lipRoll=spot(X,y+67,19,8)*front
    // Move the corners as a unit. The peak shifts on the upper lid and
    // the lower arc moves independently. Evaluate that deformation again
    // on the closed target so a lifted lid cannot expose a strip of iris.
    const inner=(1.86*p.innerCorner+1.68+.78*young)*spot(X-17.7,y+4.3,6.85,8.7)*front
    const canthus=1.78*p.outerCorner*spot(X-49,y-.5,8.9,11)*ramp(z,-17,2)
    const slope=ocular*ramp(X,15,24)*ramp(X,51,43)
    const crest=.194*p.lidPeak*(X-33)*slope
    const under=1.55*p.lowerLid*bell((X-33)/14)*slope
    const arc=crest*ramp(y,-4,5)+under*ramp(y,3,-6)
    const browFlow=p.browTilt*(X-30)*.131*brow
    // Extend the mandible into the side planes instead of sliding only the chin point.
    const mandible=m*ramp(z,-76,-5)*ramp(X,19,37)*spot(X-45,y+76,26,28)
    const lipEnd=m*ramp(X,12,25)*ramp(X,34,24)*spot(X-23,y+62,12,8)*front
    const sideSkull=spot(X-61,y+4,24,49)*ramp(z,-116,-50)
    const forehead=spot(X,y-51,47,31)*ramp(z,-51,4)*ramp(y,17,42)
    const angle=spot(X-48,y+72,21,26)*ramp(z,-78,-37)
    // Separate the angle of the ramus from the mental pad. Altering
    // the latter alone used to leave almost the same jaw silhouette.
    const lower=ramp(y,-39,-77)*ramp(y,-116,-89)*ramp(z,-91,-38)
    const flank=lower*ramp(X,9,41)*ramp(z,22,1)
    const tipPlane=ramp(y,-82,-103)*ramp(y,-134,-117)*ramp(z,-69,-26)
    const chinSide=ramp(X,2,24)*tipPlane
    const volume=spot(X-49,y+57,25,26)*ramp(z,-69,-26)
    const middle=ramp(y,0,-38)*ramp(y,-138,-103)
    const profile=spot(X,y+22,7.7,11.5)*front
    const sx=x*(1+p.faceWidth*.074*temple)+s*(outerLid+p.nostril*1.8*wing+
      p.earTilt*4.7*hinge+1.32*p.earlobe*lobe+p.spacing*(3.37*ocular+2.06*brow)+p.eyes*.043*(X-31)*eye+
      p.chinCurve*2.27*chinSide+p.fullness*4.12*volume+p.jaw*2.11*flank+
      p.chinWidth*(3.3*chinPad+2.45*chinSide)+p.temples*3.62*sideSkull+p.ears*3.89*auricle+p.jaw*(4.55*jaw+1.94*mandible)+p.cheeks*3.56*cheek+p.chin*.54*chin*ramp(X,2,15)+
      p.nose*.16*X*nose+p.mouth*.21*X*mouth)
    const sy=y-4.95*p.midface*middle-2.56*p.chinCurve*chinSide-2.01*p.chin*tipPlane+inner+canthus+arc+3.74*p.earHeight*auricle-4.45*p.earlobe*lobe+p.tipTilt*2.75*apex+p.browArch*3.22*arch+
      p.ears*.112*(y+23)*auricle-p.length*5.6*stretch-p.chin*4.22*chin+orbit*y+browFlow+
      p.tilt*(X-31)*.157*ocular+p.brow*3.8*brow+(p.lips*.25+.081*m)*lipY*mouth+p.nose*1.28*nose+2.95*p.lipCurve*corner-1.34*lipEnd-5.2*p.jawAngle*angle-3.3*p.noseLength*nose
    const sz=z+.74*scaleEye+2.85*p.noseCurve*profile+p.nose*.99*bridge+
      p.fullness*3.16*volume+3.25*p.earTilt*hinge+p.ears*.079*(z+72)*auricle+p.noseTip*3.44*apex+p.bridge*5.85*bridge+p.chinDepth*(2.84*chin+2.88*pad)+p.cheeks*3*cheek+
      3.27*p.eyeDepth*ocular+5.2*p.forehead*forehead+
      p.nose*1.4*nose+p.brow*1.25*brow+p.lips*1.68*mouth

    // The curvature of the lateral face must flow from the brow to the
    // cheek pad. Taper out below the ear, keep the eye and lip rings free.
    const upperSide=ramp(z,-104,-53)*ramp(z,16,-5)
    const outer=spot(X-62,y+32,21,38)*upperSide
    const fold=spot(X-40,y+35,12.8,25)*ramp(z,-14,10)*ramp(y,-8,-25)
    const buccal=spot(X-52,y+30,16,28)*ramp(z,-37,-2)*ramp(y,-5,-18)
    const browSide=spot(X-70,y-31,17,16)*ramp(z,-124,-65)
    const point=spot(X-43,y+77,18,14)*ramp(z,-85,-48)
    const root=ramp(X,58,70)*ramp(z,-43,-65)*ramp(z,-115,-90)*ramp(y,-61,-45)*ramp(y,13,4)
    const ax=(1.61-.97*p.frame)*outer-1.48*browSide+
      (1.97-3.55*p.frame)*point+(.79-.22*p.frame)*buccal+
      root*(-2.67+1.38*ramp(y,-10,11)+1.3*ramp(y,-21,-47))-
      1.83*spot(y+52,z+68,10,16)*ramp(X,44,58)*(1-auricle)
    const az=-1.6*fold+1.51*buccal-.73*spot(X-42,y+59,17,19)*ramp(z,-32,9)-
      2.1*spot(X,y+35,14,15)*front-1.36*mouth-.83*spot(X-8,y+91,20,17)*front+
      (3.15*young+1.47*softChin)*pad-.61*young*lipRoll+.43*young*throat
    const ay=-root*(y+20)*.062-.33*cheek-(.71*young+1.7*softChin)*throat
    // Keep the muzzle, chin and mandibular angle on one profile.
    // Moving the corner in isolation previously left a long crease
    // extending into the cheek even at zero expression.
    const sideJaw=ramp(X,16,38)*ramp(z,-75,-23)*ramp(y,-44,-69)*ramp(y,-105,-87)
    const mouthEdge=spot(X-22,y+63,12,10)*front
    const lipSupport=spot(X,y+64,23,13)*front
    const mental=spot(X,y+93,28,16)*ramp(z,-18,19)
    const overhang=mental*(1.21+.38*young+1.1*Math.max(0,p.chinDepth)+.44*p.jaw)
    const malar=spot(X-44,y+28,22,25)*ramp(z,-47,4)
    const cheekLine=spot(X-39,y+52,19,21)*ramp(z,-38,5)
    const dx=-sideJaw*(1.48+1.01*young+.86*p.jaw)-mouthEdge*(.61+.22*young)+1.21*cheekLine
    const baseJaw=ramp(y,-48,-102)*ramp(y,-139,-105)*ramp(z,-69,-14)
    const dy=.92*mental-.44*mouthEdge+.48*malar+.59*sideJaw+baseJaw*(.38+2.8*p.frame)
    const dz=.29*lipSupport+.77*mouthEdge+1.58*cheekLine+1.14*malar-overhang-.86*apex+.85*m*spot(X-27,y+61,14,16)*front
    // Upper and lower rolls meet on one deforming contact line. Evaluate
    // the same continuous field on cheek and inner-mouth vertices to
    // avoid a slit or floating corner on strong smiles.
    const lipMask=ramp(z,5,20)*ramp(X,37,21)*ramp(Math.abs(y-lipCentre),20,9)
    let lift=0,pout=0,spread=0
    if(lipMask>0){
      const u=X/(22.4+4.7*p.frame),h=y-lipCentre-2.1*u*u
      const middle=bell(X/16),peak=bell((X-5.73-1.85*p.lipSpan)/3.63),notch=bell(X/3.2)
      const arch=ramp(h,.1,5.8)*(peak-.66*notch)
      const line=(.68*bell((X-8.9)/5.3)-.74*bell(X/5.8))*bell(h/6.1)
      const upper=ramp(h,-1.2,2.6)
      const ratio=p.lipRatio*(.27*upper-.234*(1-upper))*h
      const weight=lipMask*bell(h/14)
      lift=weight*(1.61*p.lipHeight+middle*ratio+1.37*p.lipBow*arch+1.53*p.lipLine*line)
      pout=weight*middle*(2.12*p.lipDepth*(.44+.56*bell(h/5.1))+
        .83*p.lipRatio*(2*upper-1)+.42*p.lipBow*arch)
      spread=weight*(.85*p.lipBow+2.26*p.lipSpan)*spot(X-7,h-4,5.6,5.9)*ramp(X,0,4)
    }
    const band=tag>=40
    if(band){
      const ring=tag-40
      // The first ring lives under the jaw behind the chin. Pitch the
      // collar toward the nape and broaden into the trapezius at the base.
      const taper=ramp(ring,4,0)
      // The middle rings widen into the garment in attachNeck. Taper
      // the lateral control cage below a narrow jaw before that blend.
      const inset=.19*(1-p.frame)*ramp(ring,0,2)*ramp(p.neckWidth,1,.18)
      points[j]=x*(1+(p.headSize-1)*taper*.55+p.neckWidth*.17*(1-.53*taper)-.037*ramp(ring,0,2)-inset)
      points[j+1]=y-(p.length*3+(p.headSize-1)*79)*taper
      points[j+2]=(z+74)*(1+(p.headSize-1)*taper*.68+p.neckWidth*.105*(1-.57*taper)-.031*ramp(ring,0,2))-74
    }else{
      points[j]=(sx+s*(ax+dx+spread))*scale;points[j+1]=(sy+ay+dy+lift)*scale;points[j+2]=(sz+az+dz+pout+74)*scale-74
    }
    rest[i*4]=ref[k];rest[i*4+1]=ref[k+1];rest[i*4+2]=ref[k+2]
    rest[i*4+3]=tag<=2?tag:0
    margin[i*2+1]=lidBand[i]
    if(tag>=10&&tag<=15){
      margin[i*2]=tag<13?upperPaint[tag-10]:lowerPaint[tag-13]
    }else if(tag>=20&&tag<37){
      margin[i*2]=-lipWeight[tag%10]
      margin[i*2+1]=(tag>=30?1:-1)*[7,5.4,3.6,1.65,.93,.42,.09][tag%10]
    }
    const shut=y+mix(k+3)
    blink[j+1]=(mix(k+3)*(1+orbit)+crest*ramp(shut,-4,5)+under*ramp(shut,3,-6)-arc)*scale
    blink[j+2]=mix(k+4)*scale
    if(band)continue
    // Suppress the aperture at the lip corners only. Restricting
    // the entire jaw by X breaks its first neck ring during a turn.
    const aperture=ramp(y,-88,-73)*front
    const opening=4.2+(4.7*ramp(X,25+p.frame*3,14)-4.2)*aperture
    const upperLip=tag>=20&&tag<=26,lowerLip=tag>=30&&tag<=36
    const speak=(upperLip||lowerLip)?ramp(X,22+4*p.frame,10):0
    const lowerMix=(lowerLip?speak:0)+(1-speak)*ramp(lipY,1,-1)
    const drop=opening*lowerMix*ramp(y,-125,-103)*ramp(y,-46,-66)*neck
    talk[j+1]=tag===2?-2.74:-drop-.7*mouth+speak*(upperLip?.87:-1.43)
    talk[j+2]=-.55*chin+.44*mouth
    smile[j]=s*2.61*corner
    smile[j+1]=2.56*corner+1.52*cheek+1.44*eye*ramp(y,-1,-6)
    smile[j+2]=.85*cheek-.39*corner
  }
  fairFace(c,ref,points,p.headSize)
  sealMouth(c,[points,blink,talk,smile],margin)
  settleEyes(c,points,rest,blink,p.headSize,m)
  g.setAttribute('cavity',new BufferAttribute(visibility,1))
  g.setIndex(splitFaces(c.quads))
  g.setAttribute('position',new BufferAttribute(points,3))
  g.setAttribute('chart',new BufferAttribute(rest,4))
  g.setAttribute('uv',new BufferAttribute(margin,2))
  g.computeVertexNormals()
  softenContours(g,false)
  g.morphTargetsRelative=true
  g.morphAttributes.position=[blink,talk,smile].map(v=>new BufferAttribute(v,3))
  return g
}

/** Retain the mouth seam and canthi while unifying the normals of the
 * coloured rims. A coloured lip shouldn't look like several glossy rings. */
export function softenContours(g:BufferGeometry,world:boolean){
  const N=g.getAttribute('normal'),C=g.getAttribute('chart')
  softenPlanes(g)
  const a=new Vector3(),b=new Vector3(),s=world?-1:1
  for(let i=0;i<N.count;i++){
    const x=C.getX(i),y=C.getY(i),z=C.getZ(i)
    if(z<0||C.getW(i)!==0)continue
    const lip=spot(x,y+65,35,14)
    const eyes=spot(Math.abs(x)-34,y,27,15)
    const amount=ramp(z,4,16)*Math.max(.30*ramp(lip,.01,.50),.46*eyes)
    if(amount<.01)continue
    a.set(x*.035*s,.03,s).normalize()
    b.fromBufferAttribute(N,i).lerp(a,amount).normalize()
    N.setXYZ(i,b.x,b.y,b.z)
  }
}

// Smooth the changing pitch of normals over the cheek without blurring
// the rims of the eye, nose or outer ear. Edge weights fall off on the
// boundary, even for a very narrow jaw with pronounced cheekbones.
function softenPlanes(g:BufferGeometry){
  const N=g.getAttribute('normal'),C=g.getAttribute('chart')
  const falloff=new Float32Array(N.count)
  const mixed=new Float32Array(4*N.count),ix=g.index!.array
  for(let i=0;i<N.count;i++){
    if(C.getW(i)!==0)continue
    const x=Math.abs(C.getX(i)),y=C.getY(i),z=C.getZ(i)
    const bridge=ramp(x,15,36)*ramp(z,-70,-48)*ramp(y,-115,-78)
    const rim=ramp(x,51,63)*ramp(y,-70,-33)
    const eye=ramp(Math.abs(y),4,19)
    const lower=ramp(x,16,40)*ramp(y,-18,-46)*ramp(z,-75,-39)
    const arc=ramp(y,-65,-82)*ramp(y,-117,-102)*ramp(z,-20,21)
    falloff[i]=.73*Math.max(bridge*eye,lower,arc*.64,rim*ramp(z,-65,-43))
  }
  for(let pass=0;pass<2;pass++){
    mixed.fill(0)
    for(let k=0;k<ix.length;k+=3){
      for(let j=0;j<3;j++){
        const i=ix[k+j],b=ix[k+(j+1)%3]
        if(!falloff[i]||C.getW(b)!==0)continue
        const X=N.getX(b),Y=N.getY(b),Z=N.getZ(b)
        const d=X*N.getX(i)+Y*N.getY(i)+Z*N.getZ(i)
        if(d<.46)continue
        const w=ramp(d,.46,.94)
        const a=i*4
        mixed[a]+=X*w;mixed[a+1]+=Y*w;mixed[a+2]+=Z*w;mixed[a+3]+=w
      }
    }
    const v=new Vector3(),u=new Vector3()
    for(let i=0;i<N.count;i++){
      const a=i*4
      if(mixed[a+3]<1)continue
      u.fromArray(mixed,a).normalize()
      v.fromBufferAttribute(N,i).lerp(u,falloff[i]).normalize()
      N.setXYZ(i,v.x,v.y,v.z)
    }
  }
}
