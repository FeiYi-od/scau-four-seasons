// SPDX-License-Identifier: MIT
import type {Portrait} from './portrait'

type Feature=[string,Partial<Portrait>]
// Paired families alternate in the full-cast sampler. Each recipe is
// also independently addressable in the UI and the JSON authoring API.
function outline(name:string,faceWidth:number,cheeks:number,temples:number,length:number,midface:number,
  jaw:number,jawAngle:number,chin:number,chinWidth:number,chinCurve:number,fullness:number,chinDepth:number):Feature{
  return [name,{faceWidth,cheeks,temples,length,midface,jaw,jawAngle,chin,chinWidth,chinCurve,fullness,chinDepth}]
}
function eye(name:string,eyes:number,eyeWidth:number,lidArc:number,tilt:number,innerCorner:number,outerCorner:number,
  lidPeak:number,lowerLid:number,lidFold:number,foldHeight:number,lash:number,eyeDepth:number):Feature{
  return [name,{eyes,eyeWidth,lidArc,tilt,innerCorner,outerCorner,lidPeak,lowerLid,lidFold,foldHeight,lash,eyeDepth}]
}
function brow(name:string,brow:number,browArch:number,browTilt:number,browWidth:number,browLength:number,
  browPeak=0,browTail=0,browDensity=0):Feature{
  return [name,{brow,browArch,browTilt,browWidth,browLength,browPeak,browTail,browDensity}]
}
function nose(name:string,bridge:number,nose:number,noseTip:number,tipTilt:number,noseLength:number,nostril:number):Feature{
  return [name,{bridge,nose,noseTip,tipTilt,noseLength,nostril,noseCurve:tipTilt<-.4?.56:tipTilt>.4?-.44:.23*bridge}]
}
function lips(name:string,lips:number,lipCurve:number,mouth:number,lipBow:number,lipRatio:number,
  lipLine:number,lipDepth:number,lipHeight:number):Feature{
  return [name,{lips,lipCurve,mouth,lipBow,lipRatio,lipLine,lipDepth,lipHeight}]
}
// Shape only. Eye spacing, iris colour and gaze are personal details.
// Never replace them as a side effect of trying a different eyelid.
export const recipes:Record<string,Feature[]>={
  '轮廓':[
    outline('长椭圆',-.38,-.18,.12,.57,.43,-.21,-.19,.32,.02,-.06,-.18,.26),
    outline('短圆',.39,.17,.22,-.54,-.34,.18,-.37,-.42,.24,.36,.75,.23),
    outline('菱形',-.12,.72,-.41,.11,.26,-.56,-.29,.33,-.36,-.28,-.28,.32),
    outline('方阔',.41,.04,.25,-.07,-.19,.71,.65,-.28,.65,.55,.01,.27),
    outline('心形',.06,.3,.4,.03,-.24,-.54,-.33,.19,-.48,-.36,.01,.27),
    outline('柔方',.25,-.05,.06,-.25,.19,.48,.14,-.31,.36,.26,.41,.16),
    outline('长方',-.24,-.14,-.19,.6,.43,.48,.52,.17,.51,.39,-.27,.38),
    outline('短鹅蛋',.09,.01,.26,-.49,-.36,-.24,-.46,-.14,.07,-.02,.39,.24),
    outline('清瘦',-.47,.27,-.21,.36,.48,-.29,.31,.21,-.07,.04,-.59,.24),
    outline('梨形',.02,-.23,-.45,-.06,-.15,.54,-.17,-.15,.26,.12,.58,.19),
    outline('窄颌',-.19,.11,.22,.16,.16,-.63,.01,.26,-.33,-.12,.06,.41),
    outline('清圆',.24,.17,.15,-.24,-.15,-.03,-.19,-.14,.07,.05,.21,.21)
  ],
  '下颌':[
    ['鹅蛋',{jaw:0,chin:.07,chinWidth:0,chinDepth:0,jawAngle:0,chinCurve:0}],
    ['短圆',{jaw:.28,chin:-.62,chinWidth:.51,chinDepth:-.13,jawAngle:-.46,chinCurve:.24}],
    ['纤细',{jaw:-.61,chin:.24,chinWidth:-.45,chinDepth:.12,jawAngle:-.27,chinCurve:-.28}],
    ['方正',{jaw:.72,chin:.06,chinWidth:.73,chinDepth:.24,jawAngle:.71,chinCurve:.51}],
    ['微翘',{jaw:-.12,chin:.12,chinWidth:-.21,chinDepth:.69,jawAngle:.22,chinCurve:-.11}],
    ['平阔',{jaw:.46,chin:-.35,chinWidth:.74,chinDepth:.13,jawAngle:-.23,chinCurve:.74}],
    ['长弧',{jaw:.12,chin:.65,chinWidth:.22,chinDepth:.24,jawAngle:-.48,chinCurve:.15}],
    ['棱角',{jaw:.36,chin:.22,chinWidth:-.21,chinDepth:.43,jawAngle:.61,chinCurve:-.22}]
  ],
  '眼睛':[
    eye('清杏',.08,.04,.13,.02,.08,-.06,0,-.09,.49,.13,.02,.04),
    eye('弯月',-.32,.36,.07,.18,-.15,.17,-.22,.57,.27,-.24,-.04,.06),
    eye('圆润',.43,-.23,.48,-.12,.14,-.28,-.21,-.49,.58,.09,.16,-.03),
    eye('微挑',-.07,.37,-.26,.56,-.21,.38,.45,.19,.37,.12,.11,-.22),
    eye('内双',-.21,.16,.18,.09,.31,.02,.53,.05,.28,-.76,-.13,.07),
    eye('平行双',.23,.15,.21,.06,.12,-.16,-.19,-.07,.8,.67,.11,-.07),
    eye('单睑',-.36,.31,-.43,.07,.42,.06,.05,.22,0,-.39,-.34,.15),
    eye('开扇',.12,.16,.36,.29,-.29,.13,.64,-.26,.71,.23,.14,-.05),
    eye('细长',-.51,.56,-.38,.33,.18,.27,.31,.34,.19,.08,-.24,-.11),
    eye('桃花',.17,.4,.38,.23,-.4,.34,-.44,.25,.59,.38,.24,.12),
    eye('垂尾',.14,.08,.51,-.42,.39,-.59,-.31,-.05,.37,-.13,.05,-.04),
    eye('深邃',-.16,.19,.16,.11,.06,-.11,.12,-.13,.78,.4,.31,-.54)
  ],
  '眉毛':[
    brow('平直',-.19,-.45,-.13,-.04,.06),brow('柳叶',.19,.51,.11,-.67,.09),
    brow('剑眉',.01,-.29,.64,.25,.32),brow('柔弓',.27,.73,-.28,-.23,-.12),
    brow('英挺',-.31,.17,.42,.14,.21),brow('短眉',.11,-.14,-.08,-.2,-.62),
    brow('一字',.19,-.59,-.21,-.35,.26),brow('远山',.13,.38,-.44,-.49,.44,.13,-.31,-.19),
    brow('弦月',.04,.48,-.16,-.41,.18,-.48,-.52,-.31),brow('长锋',.01,-.31,.32,.09,.48,.53,.54,.2),
    brow('野生',.09,.03,-.08,.43,.04,-.13,-.28,-.35),brow('雾眉',.12,.14,.08,-.23,.17,.21,-.27,-.62),
    brow('折峰',-.19,.33,.27,.18,.2,.71,-.36,.15),brow('轻羽',.05,-.3,.09,-.49,-.18,-.26,.51,-.45),
    brow('墨锋',-.24,.11,.22,.24,.08,.4,.26,.55),brow('流星',.03,.17,.32,-.34,.44,.56,.38,-.24)
  ],
  '鼻子':[
    nose('秀直',.23,-.2,.06,.01,0,0),nose('圆鼻',-.36,.33,-.33,.26,-.22,.5),
    nose('微翘',-.16,-.22,.47,.71,-.46,-.31),nose('高挺',.82,.11,.31,-.2,.43,.06),
    nose('柔和',-.29,-.12,-.19,.09,-.13,.06),nose('窄峰',.44,-.5,.46,-.06,.17,-.39),
    nose('短直',.25,.08,.09,.13,-.51,-.07),nose('鹰钩',.61,.08,.39,-.62,.29,-.11)
  ],
  '嘴唇':[
    lips('自然',0,0,0,0,0,0,0,0),lips('轻扬',-.14,.61,.18,.23,.09,-.34,-.08,.26),
    lips('饱满',.61,-.11,-.13,-.19,-.16,.12,.42,-.14),lips('薄唇',-.65,-.22,.16,-.22,.18,-.07,-.34,.05),
    lips('小巧',.13,.24,-.61,.32,.14,.31,.11,.21),lips('舒展',.17,.35,.62,-.36,-.22,-.19,.06,-.23),
    lips('平直',-.21,-.41,-.17,-.48,-.02,.18,-.19,.16),lips('含笑',.37,.68,.08,.19,-.37,-.61,.09,.03),
    lips('弓形',.07,.07,.1,.92,.22,.56,.16,.08),lips('花瓣',.44,.04,-.29,.67,.43,.62,.22,.22),
    lips('柔圆',.29,-.06,-.17,-.91,.38,-.18,.23,.13),lips('薄上唇',-.02,.16,.07,.31,-.83,.34,.28,-.07),
    lips('上唇丰',.19,-.04,-.08,-.15,.84,.11,.44,-.16),lips('下唇丰',.32,-.16,.09,-.22,-.71,-.31,.39,.23),
    lips('浅弓',-.26,.18,.24,.56,.02,-.33,-.15,.31),lips('微翘',-.19,.14,-.12,.13,.06,.6,.57,-.32)
  ],
  '眼神':[
    ['自然',{iris:.02,pupil:0,irisRim:.1,glint:0}],['澄澈',{iris:.24,pupil:-.26,irisRim:.53,glint:.6}],
    ['柔光',{iris:.33,pupil:.28,irisRim:-.36,glint:-.44}],['凝神',{iris:-.21,pupil:-.35,irisRim:.68,glint:-.23}]
  ]
}
export const irises=[
  ['墨棕','#362425'],['栗褐','#6d4231'],['琥珀','#b47738'],['榛绿','#767249'],
  ['松石','#427774'],['雾蓝','#567c99'],['岩灰','#687180'],['藤紫','#88689e']
] as const
