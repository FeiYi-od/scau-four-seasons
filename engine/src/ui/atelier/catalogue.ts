// SPDX-License-Identifier: MIT
import {portraitRanges,type Portrait} from '../../content/portrait'
import type {VariationMode} from '../../content/portraitVariation'

export type Axis=keyof typeof portraitRanges
export const label:Record<Axis,string>={
  frame:'骨相',faceWidth:'脸宽',length:'脸长',cheeks:'颧骨',temples:'太阳穴',forehead:'额头饱满度',
  chinCurve:'下巴尖圆',fullness:'面颊饱满度',midface:'中庭长度',noseCurve:'鼻背弧度',
  jaw:'下颌宽度',jawAngle:'下颌角高度',chin:'下巴长度',chinWidth:'下巴宽度',chinDepth:'下巴前突',
  eyeSize:'眼睛大小',eyes:'眼睛开合',eyeWidth:'眼睛宽度',lidArc:'眼睑弧度',tilt:'眼尾倾角',spacing:'眼距',eyeDepth:'眼窝深浅',
  innerCorner:'内眼角高度',outerCorner:'外眼角高度',lidPeak:'上睑峰位',lowerLid:'下睑弧度',
  lidFold:'重睑深浅',foldHeight:'重睑高度',lash:'睫毛浓淡',pupil:'瞳孔大小',irisRim:'虹膜外圈',glint:'眼神光',
  browPeak:'眉峰位置',browTail:'眉尾高低',browDensity:'眉色浓淡',
  iris:'虹膜大小',irisTint:'瞳色偏青',brow:'眉位',browTilt:'眉尾倾角',browWidth:'眉毛粗细',browLength:'眉毛长度',browArch:'眉峰',
  bridge:'鼻梁高度',nose:'鼻梁宽度',noseTip:'鼻尖高度',tipTilt:'鼻尖上翘',nostril:'鼻翼宽度',noseLength:'鼻长',
  lipSpan:'唇峰间距',lipEdge:'唇线清晰度',lipShine:'唇面光泽',lipBow:'唇峰起伏',lipLine:'唇线弧度',lipRatio:'上下唇比例',lipDepth:'嘴唇前突',lipHeight:'嘴唇位置',
  lips:'唇厚',mouth:'嘴宽',lipCurve:'嘴角弧度',ears:'耳廓大小',earTilt:'耳廓外展',earHeight:'耳位',earlobe:'耳垂长度',
  tone:'肤色深浅',warmth:'肤色冷暖',blush:'面颊红润度',freckles:'雀斑',patch:'红斑浓度',patchSize:'红斑大小',
  patchX:'红斑左右',patchY:'红斑高低',mole:'痣的大小',moleX:'痣的位置 · 左右',moleY:'痣的位置 · 高低',
  bodyFrame:'身形基底',height:'身高',headSize:'头部大小',build:'体格',neckWidth:'颈部粗细',neckLength:'颈部长度',
  shoulders:'肩宽',scapula:'肩胛饱满度',shoulderSlope:'溜肩程度',strength:'健壮程度',chestDepth:'胸廓厚度',waist:'腰腹厚度',posture:'含胸 ↔ 挺胸',
  rootShade:'发根深度',tint:'渐染强度',sheen:'光泽',hairWave:'发束弯度',flyaway:'碎发松散度',hairline:'发际线',part:'分缝位置',tips:'发尾长度',fringe:'刘海长度',volume:'蓬松度'
}
type Strip=[string,Axis[]]
type Tab={name:string,icon:string,mode:VariationMode,panes:Strip[]}
export const tabs:Tab[]=[
  {name:'脸型',icon:'face',mode:'face',panes:[
    ['轮廓',['faceWidth','length','midface','cheeks','fullness','temples','forehead','frame']],
    ['下颌',['jaw','jawAngle','chin','chinWidth','chinCurve','chinDepth']],
    ['耳朵',['ears','earlobe','earTilt','earHeight']],['精选',[]]
  ]},
  {name:'五官',icon:'eye',mode:'upper',panes:[
    ['眼睛',['eyeSize','spacing','eyes','eyeWidth','lidArc','tilt','eyeDepth','innerCorner','outerCorner','lidPeak','lowerLid','lidFold','foldHeight','lash']],
    ['眉毛',['brow','browTilt','browArch','browPeak','browTail','browWidth','browLength','browDensity']],
    ['鼻子',['bridge','noseCurve','nose','noseTip','tipTilt','nostril','noseLength']],
    ['嘴唇',['lipLine','lipEdge','lipBow','lipSpan','lipRatio','lipCurve','mouth','lips','lipDepth','lipHeight','lipShine']],
    ['眼神',['iris','pupil','irisRim','glint','irisTint']]
  ]},
  {name:'特征',icon:'star',mode:'skin',panes:[
    ['肤色',['tone','warmth','blush','freckles']],
    ['红斑',['patch','patchSize','patchX','patchY']],
    ['痣',['mole','moleX','moleY']]
  ]},
  {name:'发型',icon:'hair',mode:'hair',panes:[['发型',['volume','fringe','part','hairline','tips','hairWave','flyaway']],['发色',['rootShade','tint','sheen']]]},
  {name:'身形',icon:'body',mode:'body',panes:[
    ['比例',['bodyFrame','height','build','headSize','neckWidth','neckLength']],
    ['躯干与肩背',['strength','chestDepth','waist','posture','shoulders','scapula','shoulderSlope']],
    ['衣装',[]]
  ]}
]
export const looksCN={qiao:'乔一',lin:'林澈',ning:'小宁',jun:'阿骏'}
export const cuts={
  bob:'微卷短发',long:'及肩长发',tail:'高马尾',knot:'盘发',
  wave:'侧分卷发',sweep:'斜分',fringe:'碎刘海',crop:'短碎发',lob:'慵懒卷',silk:'轻帘直发',pixie:'耳际短发',braid:'高束编发',
  part:'三七逗号',curtain:'中分微卷',quiff:'纹理前刺',fade:'低渐变寸头',
  brush:'后梳背头',perm:'蓬松卷',bowl:'齐碎盖',shag:'层次狼尾',
  page:'齐刘海短发',cascade:'长卷发',twists:'双丸子',chignon:'低盘发',
  ivy:'清爽短寸',side:'斜背短发',comma:'弧形刘海',feather:'轻羽碎发',
  ribbon:'低束马尾',twintail:'双马尾',hime:'侧切长发',earbob:'齐耳短发'
}
export const colors={
  ink:['墨黑','#272127'],chestnut:['栗棕','#664537'],darkTea:['黑茶','#402e2b'],
  walnut:['胡桃','#956143'],copper:['赤铜','#c97d53'],haze:['烟灰','#9f9c9b'],plum:['莓紫','#7a384e'],
  cocoa:['可可','#7c513e'],sand:['砂棕','#ab805b'],flax:['亚麻金','#d3b080'],silver:['银白','#dfdbcf'],
  indigo:['靛蓝','#384469'],moss:['青灰','#525c50'],rose:['雾粉','#c88389']
} as const
export const skinSamples=[
  ['瓷杏',.08,-.1],['米杏',.22,0],['暖杏',.32,.21],['蜜糖',.45,.1],['小麦',.58,.21],['栗褐',.76,.08],['深棕',.9,-.04]
] as const
export {recipes,irises} from '../../content/portraitFeatures'
export const modeName:Record<VariationMode,string>={face:'面部',upper:'眉眼',lower:'下半脸',nose:'鼻子',ears:'耳朵',hair:'头发',body:'身形',skin:'肤色',eye:'眼睛',iris:'眼神',brow:'眉毛',jaw:'下颌',mouth:'嘴唇',attire:'衣装',cast:'整套随机'}
