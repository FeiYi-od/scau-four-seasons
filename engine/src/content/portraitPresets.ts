// SPDX-License-Identifier: MIT
import {resolvePortrait,type Portrait} from './portrait'

// A lookbook entry is a reproducible starting point, not a limit on the
// creator's controls. The hair / wardrobe lists are art direction for the
// sampler only. Every combination is editable on either body in the desk.
export const genderOptions=['female','male','any'] as const
export type Gender=(typeof genderOptions)[number]
export const genderOf=(p:Pick<Portrait,'look'>):'male'|'female'=>p.look==='lin'||p.look==='jun'?'male':'female'
type Style=Portrait['style']
type Kit=Exclude<Portrait['attire'],'authored'>
function design(id:string,title:string,look:Portrait['look'],styles:Style[],kits:Kit[],colors:Portrait['dye'][],p:Partial<Portrait>){
  const gender=genderOf({look})
  const female=gender==='female'
  const model=resolvePortrait({look,style:styles[0],attire:kits[0],dye:colors[0],neckLength:-.13,
    headSize:female?1.014:1,neckWidth:female?-.18:0,shoulders:female?-.09:.09,
    shoulderSlope:female?.17:.01,chinDepth:female?.25:.09,mole:0,blush:female?.38:.2,...p})
  return {id,title,gender,model,styles,kits,colors}
}

export const lookbook=[
  design('pear','梨音','qiao',['lob','long','earbob','silk','ribbon','cascade'],['pine','mist','scholar','sprig'],['darkTea','chestnut','walnut'],{
    lipBow:.36,lipRatio:-.19,lipLine:.22,lipSpan:-.22,lipShine:.28,
    frame:.04,height:166,build:.96,faceWidth:-.09,jaw:-.13,cheeks:.14,chin:-.12,chinWidth:.17,chinCurve:.15,
    fullness:.13,midface:-.15,length:-.08,chinDepth:.27,brow:.05,browTilt:.08,browArch:-.22,
    browPeak:.38,browWidth:-.28,browLength:.08,browDensity:-.25,browTail:-.14,
    eyeSize:.16,eyeWidth:.15,eyes:.04,tilt:.17,iris:.04,irisColor:'#513125',pupil:.12,glint:.4,
    spacing:.19,lidArc:.11,lidPeak:-.21,lidFold:.34,innerCorner:.18,outerCorner:.08,lash:.22,
    bridge:.23,nose:-.18,tipTilt:.13,nostril:-.15,mouth:-.11,lips:.16,lipCurve:.21,blush:.37,
    tone:.267,warmth:.04,part:.13,volume:-.09,sheen:.43
  }),
  design('dew','疏影','ning',['ribbon','chignon','hime','long','braid','tail'],['scholar','home','mist','trail'],['ink','plum','darkTea'],{
    lipBow:.53,lipLine:.3,lipSpan:.37,lipEdge:.2,lipDepth:.1,
    frame:.06,height:170,build:.98,faceWidth:-.15,temples:.17,chinDepth:.29,midface:.12,fullness:-.11,
    chin:.04,chinWidth:-.05,jaw:.08,cheeks:.16,eyeSize:.14,eyeWidth:.41,eyes:-.17,lidArc:-.03,tilt:.3,
    outerCorner:.35,lowerLid:.1,browLength:.21,browArch:-.21,browWidth:-.25,browTail:.16,browPeak:.34,
    browTilt:.15,browDensity:-.1,spacing:.12,iris:-.03,irisColor:'#45322d',lash:.24,glint:.23,
    noseLength:.09,bridge:.35,noseTip:.12,nose:-.19,nostril:-.21,lipCurve:.07,mouth:.05,lips:-.09,
    mole:.36,moleX:.54,moleY:.12,tone:.22,blush:.2,part:.18,sheen:.49
  }),
  design('citrus','柚宁','qiao',['cascade','page','bob','lob','twintail','knot','pixie'],['varsity','relay','sprig','pine'],['chestnut','cocoa','copper'],{
    lipBow:-.44,lipRatio:.17,lipLine:-.27,lipShine:.36,lipDepth:.14,
    frame:.09,height:163,build:.96,length:-.22,midface:-.08,cheeks:.1,chinWidth:.26,chin:-.1,
    faceWidth:.12,jaw:.05,fullness:.21,chinDepth:.22,eyeSize:.25,eyes:.06,spacing:.27,brow:.22,
    browWidth:-.24,browDensity:-.15,browLength:-.12,browArch:.09,browTilt:-.1,eyeWidth:-.08,tilt:-.08,
    iris:.18,irisColor:'#704329',glint:.38,tipTilt:.26,noseLength:-.18,bridge:.08,nose:-.12,lipCurve:.38,
    lips:.17,freckles:.23,tone:.34,warmth:.13,blush:.31,part:-.15,volume:-.12,sheen:.4
  }),
  design('harbor','闻舟','lin',['comma','part','wave','ivy','feather','curtain'],['scholar','pine','relay','varsity'],['ink','darkTea','walnut'],{
    frame:.91,height:182,build:1.016,faceWidth:-.17,temples:.08,jaw:-.17,jawAngle:.04,cheeks:.12,
    chinWidth:.13,chinDepth:.24,chinCurve:-.16,midface:.03,length:.03,eyeSize:.12,eyeWidth:.29,eyes:-.09,
    tilt:.23,browArch:-.36,browTilt:.23,browWidth:-.26,browTail:.19,browLength:.22,browPeak:.4,spacing:.16,
    lipBow:.21,lipRatio:-.27,lipSpan:.26,lipEdge:.19,
    lidArc:-.11,outerCorner:.23,lidFold:.22,iris:.03,eyeDepth:-.08,irisColor:'#44322a',glint:.28,
    bridge:.43,nose:-.16,noseTip:.08,noseLength:.16,nostril:-.05,lips:.1,lipCurve:.09,tone:.36,volume:-.18,sheen:.43
  }),
  design('hill','青峦','jun',['ivy','side','brush','quiff','fade','sweep'],['court','trail','expedition','home'],['darkTea','ink','haze'],{
    frame:.89,height:185,build:1.04,shoulders:.23,faceWidth:.07,jaw:.17,jawAngle:.19,chinWidth:.13,
    chin:-.01,chinDepth:.16,midface:-.06,cheeks:.27,eyeSize:-.04,eyeWidth:.17,eyes:.13,spacing:.02,
    brow:-.07,browArch:-.18,browTilt:.18,browLength:.17,browPeak:.24,browWidth:-.22,browDensity:-.12,
    eyeDepth:-.19,bridge:.3,nose:.11,noseLength:-.12,nostril:-.12,iris:-.09,irisColor:'#4e3422',
    lipRatio:.26,lipLine:-.07,lipSpan:.32,lipEdge:-.14,
    mouth:.24,lips:.21,lipCurve:.23,tone:.48,warmth:.19,volume:-.07
  }),
  design('rainfall','晴川','lin',['wave','perm','bowl','fringe','crop','shag'],['sprig','mist','pine','home'],['chestnut','darkTea','cocoa'],{
    lipBow:-.19,lipRatio:-.19,lipLine:-.19,lipDepth:.15,
    frame:.82,height:178,build:.985,faceWidth:-.03,chinWidth:.06,chinDepth:.17,jaw:-.11,length:-.15,
    midface:-.16,cheeks:.17,fullness:.15,eyeSize:.18,eyes:.13,tilt:-.1,lidArc:.06,iris:.1,spacing:.19,
    irisColor:'#61402e',glint:.38,browWidth:-.26,browPeak:.21,browArch:-.06,browLength:-.07,browTail:-.18,
    browDensity:-.21,bridge:.18,noseLength:-.11,nose:-.12,lipCurve:.28,mouth:-.08,lips:.08,tone:.32,
    warmth:.07,blush:.25,part:.12,sheen:.36
  }),
  design('willow','清棠','qiao',['lob','bob','silk','long','page','cascade','hime'],['pine','sprig','home','scholar','relay'],['chestnut','darkTea','walnut'],{
    tone:.22,faceWidth:-.12,cheeks:.08,temples:.14,chinWidth:-.12,jaw:-.17,chin:.04,
    eyes:.12,eyeWidth:.26,lidArc:.23,iris:.13,tilt:.12,browWidth:-.25,browArch:.13,browLength:.27,
    nose:-.19,bridge:.26,noseTip:.13,tipTilt:.19,nostril:-.2,lipCurve:.27,lips:.12,fringe:-.18,volume:-.05
  }),
  design('iris','知夏','ning',['tail','braid','pixie','knot','twists','page','twintail'],['sprig','mist','court','varsity','pine'],['darkTea','ink','chestnut'],{
    frame:.03,build:.96,height:165,shoulders:.04,cheeks:.31,faceWidth:.13,forehead:.19,
    length:-.22,chin:-.12,chinWidth:.14,chinDepth:.29,eyes:.21,eyeWidth:.23,lidArc:.33,spacing:.09,
    brow:.08,browArch:-.24,browTilt:.08,browWidth:-.2,tilt:.16,iris:.26,bridge:-.06,
    tipTilt:.34,noseLength:-.27,mouth:.12,lips:.21,lipCurve:.43,tone:.33,warmth:.18,mole:.34,moleY:.57
  }),
  design('moon','闻溪','qiao',['silk','knot','lob','long','chignon','cascade','ribbon'],['scholar','kapok','pine','home','sprig'],['ink','darkTea','plum'],{
    frame:.055,height:169,build:.925,faceWidth:-.21,length:.12,chinDepth:.31,jaw:-.23,chin:.08,cheeks:-.06,
    eyes:-.09,eyeWidth:.38,eyeDepth:.23,lidArc:-.17,tilt:.37,spacing:-.09,browArch:.28,browWidth:-.29,browTilt:.22,
    browLength:.38,noseLength:.11,bridge:.47,nose:-.31,noseTip:.18,mouth:-.15,lips:.26,lipCurve:.08,
    tone:.16,warmth:-.16,blush:.3,sheen:.55,rootShade:.47,fringe:-.27,tips:.14
  }),
  design('shore','晴岚','ning',['pixie','bob','braid','tail','twists','earbob'],['relay','trail','sprig','court','expedition'],['chestnut','ink','copper'],{
    frame:.105,build:.99,height:168,headSize:1,shoulders:.16,scapula:.19,neckWidth:-.035,
    faceWidth:.08,jaw:.16,jawAngle:.23,length:-.09,chin:.01,chinWidth:.09,temples:.13,
    eyes:-.09,eyeWidth:.26,tilt:.29,lidArc:-.24,browArch:-.19,browWidth:.08,browTilt:.42,
    bridge:.29,nose:.09,tipTilt:.03,mouth:.26,lips:.05,lipCurve:.25,
    tone:.51,warmth:.13,blush:.24,earlobe:-.3,volume:.06,part:.14
  }),
  design('mist','亦然','qiao',['bob','lob','tail','knot','page','chignon','ribbon','twintail'],['kapok','home','mist','pine','varsity'],['walnut','chestnut','darkTea'],{
    height:162,build:.924,faceWidth:.12,cheeks:.23,jaw:-.06,chin:-.06,chinWidth:.12,
    eyes:.19,eyeWidth:.09,tilt:-.07,lidArc:.34,spacing:.21,iris:.26,brow:.17,
    browLength:-.07,browArch:.28,browWidth:-.31,noseLength:-.15,nose:-.19,bridge:.13,tipTilt:.23,
    mouth:-.24,lips:.2,lipCurve:.41,blush:.43,tone:.25,warmth:.08,part:-.23,tint:.16
  }),
  design('reed','南星','ning',['long','silk','braid','lob','cascade','chignon','hime','earbob'],['mist','scholar','varsity','pine','sprig'],['darkTea','ink','chestnut'],{
    frame:.035,height:171,build:.96,shoulders:.065,neckLength:-.04,chinDepth:.35,chin:.05,jawAngle:-.26,
    length:.14,cheeks:-.13,forehead:.11,temples:.06,eyes:.035,eyeWidth:.32,lidArc:.06,eyeDepth:.15,
    iris:.04,tilt:.11,browWidth:-.16,browArch:-.29,browLength:.32,browTilt:.16,
    noseLength:.08,nose:-.11,bridge:.36,noseTip:.27,mouth:.15,lips:-.02,lipCurve:.1,tone:.37,warmth:-.09,
    volume:-.07,tips:-.12,fringe:-.26
  }),
  design('line','砚川','lin',['part','wave','sweep','curtain','brush','shag','comma'],['relay','scholar','pine','varsity','home'],['ink','darkTea','chestnut'],{
    height:181,build:1.02,tone:.29,volume:.12,
    frame:.93,faceWidth:-.32,temples:.11,forehead:.19,length:.23,cheeks:.04,jaw:-.48,
    jawAngle:-.33,chin:.22,chinWidth:.04,chinDepth:.29,eyes:-.19,eyeWidth:.52,lidArc:-.33,
    eyeDepth:-.17,tilt:.51,spacing:-.12,iris:-.09,browWidth:-.44,browArch:-.4,browTilt:.29,
    browLength:.36,brow:-.28,bridge:.56,nose:-.26,noseLength:.27,noseTip:.13,tipTilt:-.18,
    nostril:-.22,mouth:.2,lipCurve:-.07,lips:-.21
  }),
  design('oak','阿屿','jun',['quiff','crop','fade','sweep','brush','perm','ivy'],['court','sprig','trail','relay','expedition'],['ink','darkTea','chestnut'],{
    build:1.055,height:185,shoulders:.27,neckWidth:.16,scapula:.23,tone:.54,warmth:.13,ears:.15,
    frame:1,faceWidth:.29,temples:.22,forehead:.1,length:-.05,cheeks:0,jaw:.49,
    jawAngle:.31,chin:-.16,chinWidth:.57,chinDepth:.15,eyes:-.25,eyeWidth:.2,lidArc:-.17,
    eyeDepth:-.18,tilt:-.2,spacing:.14,iris:-.06,browWidth:.08,browLength:-.11,browTilt:-.48,
    browArch:.35,brow:-.16,bridge:.29,nose:.35,noseLength:.06,noseTip:.13,nostril:.34,
    mouth:.37,lipCurve:.05,lips:.15
  }),
  design('dawn','叙白','lin',['curtain','fringe','wave','part','bowl','shag','feather'],['sprig','mist','home','pine','kapok'],['chestnut','darkTea','walnut'],{
    build:.964,height:176,shoulders:-.08,headSize:1.014,neckWidth:-.12,tone:.25,blush:.28,fringe:-.27,tint:.08,
    frame:.72,faceWidth:.23,temples:.16,length:-.5,jaw:-.11,chin:-.23,chinWidth:.16,
    jawAngle:-.15,chinDepth:.21,cheeks:.38,eyes:.29,eyeWidth:.03,lidArc:.44,iris:.33,
    tilt:-.22,spacing:.26,eyeDepth:.24,brow:.43,browArch:-.45,browTilt:-.53,browLength:-.24,
    browWidth:-.64,bridge:-.19,nose:-.38,noseLength:-.29,noseTip:-.06,tipTilt:.48,nostril:-.19,
    mouth:-.29,lips:.18,lipCurve:.49
  }),
  design('ridge','远岑','jun',['sweep','quiff','part','crop','brush','perm','side'],['expedition','trail','varsity','scholar','relay'],['darkTea','ink','chestnut'],{
    height:182,build:1.03,tone:.43,part:-.16,
    frame:1,length:.42,faceWidth:-.34,forehead:-.13,temples:-.12,jaw:.22,jawAngle:.23,
    chin:.08,chinWidth:.16,chinDepth:.32,cheeks:-.31,eyes:-.43,eyeWidth:.3,eyeDepth:-.22,
    lidArc:-.24,tilt:.36,spacing:-.28,iris:-.13,brow:-.21,browTilt:.27,browArch:.41,
    browWidth:-.32,browLength:.25,nose:.18,noseLength:.46,bridge:.57,noseTip:.31,tipTilt:-.31,
    mouth:.03,lips:-.34,lipCurve:-.16
  }),
  design('rain','嘉树','lin',['wave','fringe','crop','curtain','shag','bowl','feather','comma'],['scholar','kapok','mist','relay','sprig'],['darkTea','chestnut','ink'],{
    height:178,build:.997,neckLength:-.22,tone:.22,warmth:-.12,sheen:.49,
    frame:.88,length:.02,faceWidth:-.02,temples:.08,forehead:.2,chin:.06,jaw:-.38,
    jawAngle:.28,chinWidth:-.35,chinDepth:.24,cheeks:.19,eyes:.17,eyeWidth:.17,lidArc:.38,
    tilt:.22,iris:.12,spacing:-.17,eyeDepth:.11,brow:.1,browWidth:-.42,browLength:.07,
    browTilt:.07,browArch:.33,bridge:.21,nose:-.31,noseLength:.01,noseTip:.24,tipTilt:.21,
    mouth:-.19,lips:.37,lipCurve:.26
  }),
  design('tide','陆阳','jun',['fade','crop','fringe','quiff','bowl','perm','ivy','side'],['varsity','pine','home','court','trail'],['ink','chestnut','darkTea'],{
    height:180,build:1.027,shoulders:.14,tone:.63,warmth:.07,blush:.22,ears:-.14,
    frame:.84,faceWidth:.32,length:-.29,forehead:.15,temples:-.15,chin:-.16,chinWidth:-.09,
    jaw:-.14,jawAngle:-.25,cheeks:.28,chinDepth:.11,eyes:.16,eyeWidth:.48,spacing:.34,
    lidArc:.21,tilt:.02,iris:.19,eyeDepth:.06,browWidth:-.42,browTilt:-.13,browArch:-.31,
    brow:.2,browLength:.33,bridge:-.17,nose:.17,tipTilt:.04,nostril:-.11,noseLength:-.24,
    mouth:.46,lips:.36,lipCurve:.62
  })
]
