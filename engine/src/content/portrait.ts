// SPDX-License-Identifier: MIT
/** The editable, portable part of a portrait. No scene handles, texture URLs,
 * save slots or executable instructions. Each actor owns a copy on write. */
export const looks=['qiao','lin','ning','jun'] as const
export const styles=['knot','tail','bob','long','sweep','crop','wave','fringe','lob','silk','pixie','braid','part','curtain','quiff','fade',
  'brush','perm','bowl','shag','page','cascade','twists','chignon',
  'ivy','side','comma','feather','ribbon','twintail','hime','earbob'] as const
export const campusKits=['pine','sprig','relay','home','scholar','kapok','mist','court','varsity','trail','expedition'] as const
export const attire=['authored',...campusKits] as const
export const dyes=['ink','chestnut','darkTea','walnut','copper','haze','plum','cocoa','sand','flax','silver','indigo','moss','rose'] as const
export const sculpt=['jaw','cheeks','length','chin','brow','eyes','spacing','tilt','bridge','nose','mouth','lips','warmth',
  'faceWidth','neckWidth','neckLength','ears','volume','fringe','chinWidth','chinDepth','jawAngle','chinCurve','fullness','midface','noseCurve',
  'eyeSize','innerCorner','outerCorner','lidPeak','lowerLid','foldHeight','lash','pupil','irisRim','glint',
  'forehead','temples','eyeDepth','browTilt','iris','noseLength','lipCurve','lipBow','lipRatio','lipLine','lipDepth','lipHeight','lipSpan','lipEdge','lipShine','hairWave','flyaway','hairline','part','tips',
  'shoulders','scapula','shoulderSlope','strength','waist','posture','chestDepth','eyeWidth','lidArc','browArch','browWidth','browLength','browPeak','browTail','browDensity',
  'noseTip','tipTilt','nostril','earlobe','earTilt','earHeight','patchX','patchY','patchSize','moleX','moleY'] as const
export const colorSlots=['hairColor','tipColor','browColor','irisColor','lipColor'] as const
export type ColorSlot=(typeof colorSlots)[number]
// An identity may select a content-addressed local body. It never carries
// a URL or raw geometry in a world command, replay or character preset.
export const modelPattern=/^(?:atelier|[0-9a-f]{64})$/
export const paintPattern=/^(?:auto|#[a-fA-F0-9]{6})$/
export const shades=['rootShade','tint','sheen','frame','bodyFrame','tone','blush','freckles','patch','mole','irisTint','lidFold'] as const
export type Portrait=Record<ColorSlot,'auto'|`#${string}`>&Record<(typeof sculpt)[number]|(typeof shades)[number],number>&{
  model:string
  height:number
  headSize:number
  build:number
  look:(typeof looks)[number]
  style:(typeof styles)[number]
  dye:(typeof dyes)[number]
  attire:(typeof attire)[number]
}
export const neutral:Readonly<Portrait>=Object.freeze({
  hairColor:'auto',tipColor:'auto',browColor:'auto',irisColor:'auto',lipColor:'auto',rootShade:.41,tint:0,sheen:.42,
  model:'atelier',attire:'authored',height:166,headSize:1,build:.94,look:'qiao',style:'bob',dye:'chestnut',frame:0,bodyFrame:0,tone:.27,
  eyeSize:0,innerCorner:0,outerCorner:0,lidPeak:0,lowerLid:0,lidFold:.29,foldHeight:0,lash:0,pupil:0,irisRim:0,glint:0,
  chinCurve:0,fullness:0,midface:0,noseCurve:0,
  jaw:0,cheeks:0,length:0,chin:0,brow:0,eyes:0,spacing:0,tilt:0,bridge:0,nose:0,mouth:0,lips:0,warmth:0,
  faceWidth:0,neckWidth:0,neckLength:0,ears:0,volume:0,fringe:0,
  chinWidth:0,chinDepth:0,jawAngle:0,forehead:0,temples:0,eyeDepth:0,browTilt:0,iris:0,
  noseLength:0,lipCurve:0,lipBow:0,lipRatio:0,lipLine:0,lipDepth:0,lipHeight:0,lipSpan:0,lipEdge:0,lipShine:0,hairWave:0,flyaway:0,hairline:0,part:0,tips:0,
  shoulders:0,scapula:0,shoulderSlope:0,strength:0,waist:0,posture:0,chestDepth:0,eyeWidth:0,lidArc:0,browArch:0,browWidth:0,browLength:0,browPeak:0,browTail:0,browDensity:0,
  noseTip:0,tipTilt:0,nostril:0,earlobe:0,earTilt:0,earHeight:0,irisTint:0,
  blush:.36,freckles:0,patch:0,patchX:.74,patchY:0,patchSize:0,mole:0,moleX:-.83,moleY:.45
})
export function basePortrait(look:Portrait['look']):Portrait{
  switch(look){
    case 'qiao':return {...neutral}
    case 'lin':return {...neutral,look,style:'wave',dye:'ink',frame:1,bodyFrame:1,tone:.35,height:179,build:1}
    case 'ning':return {...neutral,look,style:'tail',dye:'darkTea',frame:.08,tone:.28,mole:.65,moleX:-.83,moleY:.50,height:164,build:.93,
      chin:-.22,cheeks:.2,eyes:.12,length:-.3,tilt:.16}
    case 'jun':return {...neutral,look,style:'crop',dye:'ink',frame:1,bodyFrame:1,tone:.46,height:184,build:1.07,
      jaw:.18,chin:.1,eyes:-.16,cheeks:.13,nose:.11,mouth:-.1,chinWidth:.19,jawAngle:.28}
  }
}

function range<K extends string>(keys:readonly K[],lo:number,hi:number){
  return Object.fromEntries(keys.map(key=>[key,[lo,hi] as const])) as Record<K,readonly [number,number]>
}
// The pack compiler and the dependency-free command validator share this
// vocabulary. Body height is in integer centimetres, independent of build.
export const portraitRanges={
  height:[145,205],build:[.84,1.14],headSize:[.88,1.15],
  ...range(shades,0,1),...range(sculpt,-1,1)
} as const
export const portraitChoices={look:looks,style:styles,dye:dyes,attire} as const
export function isPortraitPatch(x:unknown):x is Partial<Portrait>{
  if(!x||typeof x!=='object'||Array.isArray(x))return false
  const proto=Object.getPrototypeOf(x)
  if(proto!==Object.prototype&&proto!==null)return false
  const keys=Reflect.ownKeys(x)
  if(!keys.length)return false
  for(const k of keys){
    if(typeof k!=='string')return false
    const field=Object.getOwnPropertyDescriptor(x,k)
    if(!field?.enumerable||!('value' in field))return false
    const v:unknown=field.value
    if(k==='model'){
      if(typeof v!=='string'||!modelPattern.test(v))return false
    }else if(colorSlots.includes(k as ColorSlot)){
      if(typeof v!=='string'||!paintPattern.test(v))return false
    }else if(Object.hasOwn(portraitChoices,k)){
      if(!portraitChoices[k as keyof typeof portraitChoices].some(option=>option===v))return false
    }else{
      if(!Object.hasOwn(portraitRanges,k)||typeof v!=='number'||!Number.isFinite(v))return false
      const [lo,hi]=portraitRanges[k as keyof typeof portraitRanges]
      if(v<lo||v>hi||k==='height'&&!Number.isInteger(v))return false
    }
  }
  return true
}

/** Resolve from a fresh preset on every read. Switching the base face keeps
 * all explicitly authored or edited details, never another actor's defaults. */
export function resolvePortrait(authored?:Partial<Portrait>|null,overlay?:Partial<Portrait>|null):Portrait{
  return {...basePortrait(overlay?.look??authored?.look??neutral.look),...authored,...overlay}
}
