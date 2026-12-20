// SPDX-License-Identifier: MIT
import {portraitRanges,type Portrait} from './portrait'
import {recipes} from './portraitFeatures'

type Key=keyof typeof portraitRanges
// Balance independent features over short runs of consecutive seeds.
// Mixing opposite families at the edge of each pair avoids six almost
// identical profiles even when the player locks every non-facial layer.
const contour=[0,1,2,3,4,5,6,7,8,9,10,11]
const aperture=[6,2,3,7,4,9,8,5,1,0,11,10]
const profile=[3,1,5,2,7,4,0,6]
const brow=[0,3,4,1,6,5,7,2,8,12,13,10,11,14,15,9]
const lip=[1,3,6,2,5,4,0,7,8,10,11,12,14,13,9,15]
const expression=[3,2,0,1]
const tint=['#483126','#68412c','#332729','#784b29','#484034','#36211c','#674630','#3f3033'] as const
function shuffle(seed:number,salt:number){
  let state=(seed^salt^Math.imul(Math.floor(seed/4294967296),0x59e65d23))|0
  return ()=>{
    state=(state+0x9e3779b9)|0
    let x=Math.imul(state^state>>>16,0x21f0aaad)
    x=Math.imul(x^x>>>15,0x735a2d97)
    return ((x^x>>>15)>>>0)/4294967296
  }
}
function deal(deck:readonly number[],seed:number,salt:number){
  const n=deck.length,block=Math.floor(seed/n),at=seed-block*n
  const draw=shuffle(block,salt)
  const a=deck.slice()
  for(let j=n-1;j>=2;j--){
    const k=2*Math.floor(draw()*(1+(j>>1)))+(j&1)
    ;[a[j],a[k]]=[a[k],a[j]]
  }
  // Shuffle within each pair too. Keeping the parity in every column
  // would tie a narrow jaw to narrow eyes for the entire sequence.
  let flip=false
  for(let pair=0;pair<=(at>>1);pair++)flip=draw()<.5
  return a[at^(deck!==contour&&flip?1:0)]
}

export function composeIdentity(p:Portrait,seed:number,gender:'male'|'female'){
  const female=gender==='female'
  const r=shuffle(seed,0xad897b2)
  const signed=(a:number)=>(r()*2-1)*a
  const mix=(k:Key,target:number,t:number,scatter=0)=>{
    const [lo,hi]=portraitRanges[k]
    p[k]=Math.min(hi,Math.max(lo,p[k]+(target-p[k])*t+signed(scatter)))
  }
  const shape=(section:string,index:number,weight:number,scatter:number)=>{
    const axes=recipes[section][index][1]
    for(const k of Object.keys(axes) as Key[])mix(k,axes[k]!,weight,scatter)
  }
  const skull=deal(contour,seed,0x54fd357d)
  const lid=deal(aperture,seed,0x3600ae14)
  const nose=deal(profile,seed,0x266bd25)
  // Interleave close relatives of the artist-designed faces with wider
  // variations. One weight for the whole feature family keeps the
  // relationships of brow to lid and nasal projection to mouth intact.
  const relative=shuffle(Math.floor(seed/3),0x2a20b39)()
  const amount=(seed%3+3)%3===Math.floor(3*relative) ? .73 : 1
  shape('轮廓',skull,.84,.07)
  shape('眼睛',lid,.89*amount,.085)
  shape('鼻子',nose,.85*amount,.098)
  shape('眉毛',deal(brow,seed,0x78c6178e),.87*amount,.112)
  shape('嘴唇',deal(lip,seed,0x510b921),.78*amount,.095)
  shape('眼神',deal(expression,seed,0x3152243),.92,.113)
  p.irisColor=tint[Math.floor(r()*tint.length)]
  mix('spacing',.5*p.faceWidth+signed(.72),.84)
  mix('browPeak',p.browPeak+signed(.24),1)
  mix('browTail',p.browTail+signed(.24),1)
  mix('browDensity',p.browDensity+signed(.17),1)
  mix('browWidth',p.browWidth*.92,1)
  mix('eyeSize',.5*p.eyes+signed(.72),1)
  mix('eyes',p.eyes*1.34-.28*p.eyeSize,1)
  mix('eyeWidth',p.eyeWidth*1.22,1)
  mix('nose',p.nose*1.29,1)
  mix('mouth',p.mouth*1.44,1)
  mix('noseLength',p.noseLength*1.25,1)
  mix('irisRim',p.irisRim*1.16,1)
  mix('brow',p.brow+p.eyes*.25,1,.12)
  mix('bridge',p.bridge*1.26,1)
  mix('eyeDepth',p.eyeDepth-.36*p.bridge,1,.09)
  mix('tilt',p.tilt*1.24,1,.07)
  mix('iris',p.iris+.16*p.eyes,1,.075)
  // Avoid compressing the eye-to-chin distance while widening the
  // mandible. Limit a *combination* of traits rather than flattening the
  // individual sliders. Manual edits never go through this projection.
  const span=.58*p.faceWidth+.58*p.jaw+.33*p.chinWidth+.36*p.fullness
  const rise=.83*p.length+.87*p.midface+.71*p.chin
  const squat=Math.max(0,span-.72*rise-.62)
  const long=Math.max(0,rise-.59*span-.89)
  const correction=squat-long
  mix('faceWidth',p.faceWidth-.23*correction,1)
  mix('length',p.length+.26*correction,1)
  mix('midface',p.midface+.17*correction,1)
  mix('chin',p.chin+.13*correction,1)
  mix('jaw',p.jaw-.14*correction,1)
  mix('chinWidth',p.chinWidth-.15*correction,1)
  mix('chinCurve',p.chinCurve-.12*correction,1)
  const flat=Math.max(0,p.jaw*.64+p.chinWidth*.54+p.chinCurve*.72-.69)
  p.jaw-=flat*.25;p.chinCurve-=flat*.44;p.chinWidth-=flat*.38
  // Condition the opening on eye width, and the chin on the profile. A
  // low, wide slit or a projecting chin plus a very broad jaw should be
  // deliberate edits. Keep scale and separation independently legible.
  p.tilt*=.84
  p.mouth*=.81
  p.browTilt*=.76
  p.chinDepth=Math.min(.39-.26*Math.max(0,p.jaw+p.chinWidth),p.chinDepth)
  p.eyes=Math.min(.50-.18*p.eyeSize,p.eyes)
  p.eyeWidth*=.89
  p.spacing=Math.max(-.68,Math.min(.68,p.spacing+.16*p.eyeSize))
  p.browArch=Math.min(.5,p.browArch)
  p.browDensity*=.83
  p.browArch*=.86
  p.lipCurve*=.84
  // Don't compound large bow, projection and volume at the same time.
  p.lipDepth*=.9-.3*Math.max(0,p.lips)
  p.lipRatio*=.86
  p.lipLine*=.86
  p.lipBow*=.91
  const paint=shuffle(seed,0xddf6042)
  p.lipSpan=(paint()*2-1)*.72
  p.lipEdge=(paint()*2-1)*.36
  p.lipShine=(paint()*2-1)*.43
  p.noseCurve*=.84
  // Preserve support at the lower lip and avoid exaggerated peaks.
  if(p.look==='jun'&&p.jaw>.27)p.jaw*=.78
  if(p.look==='lin'&&p.jaw<-.32)p.jaw*=.82
  if(female){
    p.chinDepth=Math.max(.12,p.chinDepth)
    p.eyeSize=Math.max(-.53,p.eyeSize)
    p.eyes=Math.max(-.18-.22*p.eyeSize+.18*p.eyeWidth,p.eyes)
    p.tilt*=.92
    p.jaw-=Math.max(0,p.jaw+.65*p.fullness-.19)*.23
    p.chinWidth-=Math.max(0,p.chinWidth+.4*p.jaw-.12)*.27
    p.iris=Math.max(-.18,Math.min(.36,p.iris))
    p.browDensity=Math.min(.16,p.browDensity-.09)
    p.browTilt*=.81
    p.jaw*=.75;p.chinCurve*=.69;p.chinWidth*=.85;p.length*=.85;p.browWidth=Math.min(.05,p.browWidth-.08)
  }else{
    p.browWidth=Math.max(-.71,p.browWidth)
    p.midface*=.91
    p.eyes=Math.max(-.36-.18*p.eyeSize+.2*p.eyeWidth,p.eyes)
    p.browArch*=.82
    p.lips=Math.max(-.36,p.lips)
    p.eyes=Math.min(.43-.15*p.eyeSize,p.eyes)
    p.lash=Math.min(.14,p.lash)
    p.browTilt=Math.min(.52,Math.max(-.56,p.browTilt))
  }
}
