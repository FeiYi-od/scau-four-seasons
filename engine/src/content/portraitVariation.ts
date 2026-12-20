// SPDX-License-Identifier: MIT
import {composeIdentity} from './portraitIdentity'
import {studies} from './portraitStudies'
import {genderOptions,genderOf,lookbook,type Gender} from './portraitPresets'
import {campusKits,styles,basePortrait,resolvePortrait,portraitRanges,type Portrait} from './portrait'

export const variationModes=['face','upper','lower','nose','ears','hair','body','skin','eye','iris','brow','jaw','mouth','attire','cast'] as const
export type VariationMode=(typeof variationModes)[number]
type Axis=keyof typeof portraitRanges
/** Explicit groups are also used for resetting one section of the desk.
 * They are not flags on a global generator: eye-only edits never touch
 * the jaw, the blend between skulls, the skin marks, or the haircut. */
const labial=['lipBow','lipRatio','lipLine','lipDepth','lipHeight','lipSpan','lipEdge','lipShine'] as const
const ocular=['eyeSize','eyes','eyeWidth','lidArc','spacing','tilt','eyeDepth','innerCorner','outerCorner',
  'lidPeak','lowerLid','lidFold','foldHeight','lash'] as const
export const regions={
  eye:ocular,
  iris:['iris','pupil','irisRim','glint','irisTint'],
  brow:['brow','browArch','browTilt','browWidth','browLength','browPeak','browTail','browDensity'],
  mouth:['mouth','lips','lipCurve',...labial],
  jaw:['jaw','jawAngle','chin','chinWidth','chinDepth','length','chinCurve','fullness','midface'],
  upper:[...ocular,'iris','pupil','irisRim','glint','brow','browArch','browTilt','browWidth','browLength','browPeak','browTail','browDensity'],
  lower:['jaw','jawAngle','chin','chinWidth','chinDepth','length','chinCurve','fullness','midface','mouth','lips','lipCurve',...labial],
  nose:['nose','noseLength','nostril','bridge','noseTip','tipTilt','noseCurve'],
  ears:['ears','earlobe','earTilt','earHeight'],
  bone:['frame','temples','forehead','faceWidth','cheeks'],
  hair:['hairline','part','tips','volume','fringe','rootShade','tint','sheen','hairWave','flyaway'],
  skin:['tone','warmth','blush','freckles','patch','patchX','patchY','patchSize','mole','moleX','moleY','irisTint'],
  body:['bodyFrame','height','build','headSize','neckWidth','neckLength','shoulders','scapula','shoulderSlope','strength','waist','posture','chestDepth']
} as const satisfies Record<string,readonly Axis[]>
const eyeDetail=new Set<Axis>([...labial,'eyeSize','innerCorner','outerCorner','lidPeak','lowerLid','lidFold','foldHeight','lash','pupil','irisRim','glint'])
const face=[...regions.bone,...regions.upper,...regions.lower,...regions.nose,...regions.ears]
export const locks=['face','hair','skin','body','attire'] as const
export type Pin=(typeof locks)[number]
export type Options={gender?:Gender;locks?:readonly Pin[]}
const lockedFields={
  face:['look',...face,'browColor','irisColor','lipColor','irisTint'],
  skin:regions.skin.filter(k=>k!=='irisTint'),
  hair:['style','dye','hairColor','tipColor',...regions.hair],
  body:regions.body,attire:['attire','model']
} satisfies Record<Pin,readonly (keyof Portrait)[]>
function checkOptions(o:Options){
  if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>k!=='gender'&&k!=='locks')
    ||o.gender!==undefined&&!genderOptions.includes(o.gender)
    ||o.locks!==undefined&&(!Array.isArray(o.locks)||o.locks.some(k=>!locks.includes(k))))throw Error('请检查造型类型和锁定项目')
}
// SplitMix-style integer avalanche. Nearby seeds, and adding a face slider,
// must not make consecutive wardrobe or haircut draws run in lockstep.
function stream(seed:number,salt:number){
  let phase=seed^Math.imul(Math.trunc(seed/4294967296),0x1b873593)^salt
  return ()=>{
    phase=(phase+0x9e3779b9)|0
    let h=Math.imul(phase^phase>>>16,0x21f0aaad)
    h=Math.imul(h^h>>>15,0x735a2d97)
    return ((h^h>>>15)>>>0)/4294967296
  }
}
function next<T>(pool:readonly T[],old:T,rng:()=>number){
  const other=pool.filter(value=>value!==old)
  return other.length?other[Math.floor(rng()*other.length)]:pool[0]
}
/** A shuffled block contains every design once. Consecutive seed runs
 * are useful both for the R key and for authoring an entire crowd. */
export function designAt(seed:number,gender:Gender){
  const deck=lookbook.filter(e=>gender==='any'||e.gender===gender)
  const pool=deck.slice()
  const block=Math.floor(seed/deck.length),at=(seed%deck.length+deck.length)%deck.length
  // Make every block a permutation and avoid the same starting identity
  // at the seam. The preceding tail stays independent of its first two slots.
  const u=stream(block,11)
  for(let i=deck.length-1;i>0;i--){
    const k=Math.floor(u()*(i+1)),v=deck[i]
    deck[i]=deck[k];deck[k]=v
  }
  if(at<2&&deck.length>2){
    const prev=stream(block-1,11)
    if(deck[0]===pool[Math.floor(prev()*deck.length)]){
      const first=deck[0];deck[0]=deck[1];deck[1]=first
    }
  }
  return deck[at]
}
function cast(current:Portrait,seed:number,amount:number,options:Options,worn?:string){
  const filter=options.gender??'any',pins=options.locks??[]
  const pick=designAt(seed,filter)
  const round=Math.floor(seed/lookbook.filter(e=>filter==='any'||e.gender===filter).length)
  const p={...pick.model,...(round%2===0?undefined:studies[pick.id])}
  const rng=stream(seed,21),color=stream(seed,22)
  const noise=(width:number)=>(rng()+rng()-1)*width
  const balanced=(key:Axis,bias:number)=>{
    const [lo,hi]=portraitRanges[key]
    p[key]=Math.max(lo,Math.min(hi,p[key]+bias))
  }
  const width=noise(.24),length=noise(.2),rise=noise(.26),sport=noise(.23)
  // Keep the authored relationships, while varying silhouette and detail
  // independently. Nose/eye spacing follow width. Brow follows eye slant.
  // Keep existing seed streams stable as further face controls appear.
  const detail=stream(seed,0x5846bb5)
  const vary=(a:number)=>(detail()+detail()-1)*a
  for(const k of face){
    if(eyeDetail.has(k)||k==='browPeak'||k==='browTail'||k==='browDensity'||k==='chinCurve'||k==='midface'||k==='fullness'||k==='noseCurve')continue
    if(k!=='frame')balanced(k,noise(.22))
  }
  balanced('innerCorner',vary(.58));balanced('outerCorner',vary(.44)+.32*p.tilt)
  balanced('lidPeak',vary(.78));balanced('lowerLid',vary(.51)-p.eyes*.22)
  p.lidFold=detail()<.21?.035:.23+detail()*.52
  balanced('foldHeight',vary(.72));balanced('lash',vary(.38)+(pick.gender==='female'?.07:-.14))
  balanced('irisRim',vary(.51));balanced('glint',vary(.39));balanced('pupil',vary(.34))
  balanced('faceWidth',width);balanced('jaw',width*.74);balanced('spacing',width*.44)
  balanced('length',length);balanced('noseLength',length*.58);balanced('chin',length*.28)
  balanced('tilt',rise);balanced('browTilt',rise*.76);balanced('brow',rise*.4)
  balanced('bridge',noise(.26));balanced('earlobe',noise(.38))
  if(pick.gender==='female')p.chinDepth=Math.max(.1,p.chinDepth)
  else{
    // Change the planes at the temples, cheek and mandibular angle together.
    // Independent streams keep changing one feature from rerolling clothes.
    const sub=stream(seed,0x6a09e667)
    const sweep=(a:number)=>(2*sub()-1)*a
    const taper=sweep(.27),arch=sweep(.31),brow=sweep(.32),depth=sweep(.21),tip=sweep(.26)
    balanced('frame',sweep(.064))
    balanced('temples',-.42*taper);balanced('cheeks',-.57*taper)
    balanced('jaw',taper);balanced('jawAngle',.64*taper);balanced('chinWidth',.68*taper)
    balanced('chinDepth',sweep(.11));balanced('forehead',sweep(.16))
    balanced('lidArc',arch);balanced('eyeWidth',-.29*arch+sweep(.11));balanced('iris',.31*arch)
    balanced('browArch',brow);balanced('browTilt',-.6*brow)
    balanced('browWidth',sweep(.18));balanced('browLength',sweep(.22))
    balanced('eyeDepth',-depth*.48);balanced('bridge',depth);balanced('noseTip',.63*depth)
    balanced('tipTilt',tip);balanced('noseLength',-.48*tip);balanced('nostril',sweep(.19))
    balanced('lipCurve',sweep(.17));balanced('mouth',sweep(.19))
    p.browTilt=Math.max(-.64,Math.min(.47,p.browTilt))
    p.browWidth=Math.max(-.69,Math.min(.25,p.browWidth))
    p.lipCurve=Math.min(.65,p.lipCurve)
    if(sub()<.13){p.mole=.36;p.moleX=(sub()<.5?-1:1)*(.42+.28*sub());p.moleY=.54*sub()}
  }
  composeIdentity(p,seed,pick.gender)
  balanced('hairWave',vary(.6));balanced('flyaway',vary(.76))
  balanced('height',Math.round(noise(9)));balanced('headSize',noise(.024));balanced('build',sport*.11+noise(.022))
  balanced('shoulders',sport+noise(.16));balanced('shoulderSlope',noise(.21));balanced('scapula',sport*.55+noise(.21))
  balanced('strength',sport*.61+noise(.15));balanced('waist',noise(.24));balanced('posture',noise(.27));balanced('chestDepth',noise(.18))
  balanced('neckLength',noise(.19));balanced('neckWidth',sport*.73+noise(.18))
  for(const k of ['tips','fringe','hairline','part','volume'] as const)balanced(k,noise(k==='fringe'?.17:.27))
  balanced('tone',(color()+color()-1)*.26);balanced('warmth',(color()+color()-1)*.19)
  balanced('sheen',(color()+color()-1)*.17);balanced('blush',(color()+color()-1)*.12)
  p.dye=pick.colors[Math.floor(color()**1.4*pick.colors.length)]
  p.style=next(pick.styles,current.style,stream(seed,33))
  p.attire=next(pick.kits,current.attire==='authored'?worn:current.attire,stream(seed,44)) as Portrait['attire']
  const out={...current}
  const keep=new Set<keyof Portrait>(pins.flatMap<keyof Portrait>(k=>lockedFields[k]))
  for(const k of Object.keys(p) as (keyof Portrait)[]){
    if(keep.has(k))continue
    if(Object.hasOwn(portraitRanges,k)){
      const key=k as Axis,v=current[key]+(p[key]-current[key])*amount
      out[key]=key==='height'?Math.round(v):Math.round(v*1e4)/1e4
    }else if(amount>=.5)Object.assign(out,{[k]:p[k]})
  }
  return out
}

export function portraitVariation(current:Portrait,seed:number,mode:VariationMode='face',amount=1,options:Options={},worn?:string):Portrait{
  if(!Number.isSafeInteger(seed))throw Error('需要一个整数种子')
  if(!variationModes.includes(mode))throw Error('未知的造型分区')
  if(!Number.isFinite(amount)||amount<0||amount>1)throw Error('变化幅度应在 0 到 1 之间')
  checkOptions(options)
  if(!amount)return {...current}
  if(mode==='cast')return cast(current,seed,amount,options,worn)
  if(mode==='attire'){
    const kit=next(campusKits,current.attire==='authored'?worn:current.attire,stream(seed,44))
    return {...current,attire:amount>=.5?kit as Portrait['attire']:current.attire}
  }
  const uniform=stream(seed,91)
  const delta=(scale=1)=>(uniform()+uniform()-1)*scale
  const pick=<T>(a:readonly T[])=>a[Math.floor(uniform()*a.length)]
  const out={...current},base=basePortrait(current.look)
  const wide=delta(.83),lower=delta(.73),lift=delta(.89),plane=delta(.76),athletic=delta(.89)
  const locks=stream(seed,0x311acd6)
  const candidate:Record<Axis,number>={
    jaw:base.jaw*.68+.54*wide+delta(.47),cheeks:base.cheeks*.59+.33*wide+delta(.55),
    length:base.length*.4+.87*lower-.17*wide,chin:base.chin*.47-.11*wide+.3*lower+delta(.43),
    chinWidth:.28*wide+delta(.56),chinDepth:.24*(1-current.frame)+.14*plane+delta(.42),jawAngle:lower*.39+delta(.46),
    chinCurve:delta(.84),fullness:delta(.77),midface:delta(.63),noseCurve:delta(.67),
    eyeSize:delta(.88),faceWidth:wide,eyes:base.eyes*.5-.14*lower+delta(.51),eyeWidth:.12*wide+delta(.53),lidArc:delta(.51),
    spacing:.28*wide+delta(.54),brow:.38*lift+delta(.49),browArch:.28*lift+delta(.53),
    browLength:delta(.64),browWidth:delta(.67),browTilt:lift*.28+delta(.64),
    browPeak:delta(.78),browTail:delta(.61),browDensity:delta(.63),
    lipBow:0,lipLine:0,lipRatio:0,lipDepth:0,lipHeight:0,lipSpan:0,lipEdge:current.lipEdge,lipShine:current.lipShine,
    tilt:.36*lift+delta(.49),nose:plane*.48+wide*.22+delta(.34),noseTip:.12*plane+delta(.52),
    bridge:plane*.76+lower*.22,lips:delta(.66),mouth:wide*.19+delta(.6),lipCurve:delta(.61),
    nostril:delta(.5),noseLength:lower*.32+delta(.51),tipTilt:delta(.54),eyeDepth:delta(.65),
    forehead:delta(.54),temples:.17*wide+delta(.48),iris:delta(.47),irisTint:.46*uniform()**3,
    ears:delta(.66),earlobe:delta(.83),earTilt:delta(.59),earHeight:delta(.71),
    frame:base.frame*.9+.05+delta(.14),volume:delta(.71),fringe:delta(.61),hairline:delta(.55),
    part:delta(.65),tips:delta(.69),hairWave:(locks()+locks()-1)*.76,flyaway:(locks()+locks()-1)*.8,rootShade:current.rootShade,tint:current.tint,sheen:current.sheen,
    bodyFrame:current.bodyFrame,height:base.height+delta(15),build:base.build+.087*athletic,headSize:1+delta(.054),
    strength:.52*athletic+delta(.23),waist:delta(.31)-.087*athletic,posture:delta(.37),chestDepth:delta(.29),
    neckWidth:athletic*.27-.18+delta(.39),neckLength:-.12+delta(.3)-.12*athletic,
    shoulders:.49*athletic+delta(.48),shoulderSlope:delta(.63),scapula:.17*athletic+delta(.5),
    tone:.095+.779*uniform(),warmth:delta(.59),blush:.32+delta(.19),
    freckles:current.freckles,mole:current.mole,
    moleX:current.moleX,moleY:current.moleY,
    innerCorner:delta(.72),outerCorner:delta(.73),lidPeak:delta(.85),lowerLid:delta(.67),
    lidFold:uniform()*.83,foldHeight:delta(.7),lash:delta(.66),pupil:delta(.47),irisRim:delta(.71),glint:delta(.55),
    patch:current.patch,patchX:current.patchX,patchY:current.patchY,patchSize:current.patchSize
  }
  // Local reshaping draws the same coherent proportions as the outfit
  // generator. Only the requested axes are copied, including on a partial
  // roll. The source look, wardrobe and manual colour choices stay intact.
  if(['face','jaw','lower','upper','eye','brow','nose','mouth'].includes(mode)){
    const draft={...current,...candidate}
    composeIdentity(draft,seed,genderOf(current))
    for(const k of face)candidate[k]=draft[k]
  }
  const keys=mode==='face'?face:regions[mode]
  for(const key of keys){
    const [lo,hi]=portraitRanges[key]
    if(candidate[key]===current[key])continue
    const target=Math.max(lo,Math.min(hi,candidate[key]))
    const v=current[key]+(target-current[key])*amount
    out[key]=key==='height'?Math.round(v):Math.round(v*1e4)/1e4
  }
  if(mode==='hair'){
    // Discrete cuts do not have an interpolation. Never replace them on
    // a slight nudge. Continuous fields always honour the exact strength.
    const style=pick(styles.filter(f=>f!==out.style))
    if(amount>=.5)out.style=style
  }
  return resolvePortrait(out)
}
