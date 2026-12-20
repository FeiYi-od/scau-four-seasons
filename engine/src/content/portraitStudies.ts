// SPDX-License-Identifier: MIT
import type {Portrait} from './portrait'

// Alternate studies, paired with a wardrobe in the lookbook. Face-only
// fields keep this layer independent of the hair, clothes and body streams.
// Each study is a set of ordinary, editable slider values, never a mesh ID.
export const studies:Record<string,Partial<Portrait>>={
  line:{
    frame:.79,length:-.14,faceWidth:.15,temples:-.14,jaw:.02,jawAngle:.12,
    chin:-.11,chinWidth:.26,chinDepth:.18,cheeks:.24,
    eyes:-.13,eyeWidth:.22,tilt:.01,spacing:.26,lidArc:.23,brow:.13,browTilt:-.25,
    browWidth:-.23,browLength:-.03,browArch:.23,eyeDepth:.12,iris:.21,
    bridge:.09,nose:.23,nostril:.15,noseLength:-.14,noseTip:.23,tipTilt:.1,
    mouth:.31,lips:.16,lipCurve:.49
  },
  oak:{
    frame:.91,length:.24,faceWidth:-.11,jaw:-.22,jawAngle:-.05,cheeks:.22,temples:-.25,
    chin:.24,chinWidth:-.11,chinDepth:.27,
    eyes:.22,lidArc:-.27,eyeWidth:.14,tilt:-.08,spacing:-.22,eyeDepth:-.23,iris:.27,
    brow:.22,browWidth:-.34,browLength:.19,browArch:.2,browTilt:-.36,
    bridge:.53,nose:-.21,nostril:-.25,noseLength:.21,noseTip:.36,tipTilt:-.24,
    mouth:-.05,lipCurve:.3,lips:.12
  },
  dawn:{
    frame:.95,length:.06,faceWidth:-.16,jaw:.14,chinWidth:.42,jawAngle:.46,
    chin:.18,cheeks:-.28,temples:.27,
    eyes:-.34,eyeWidth:.13,tilt:.14,lidArc:-.28,spacing:-.11,iris:-.13,eyeDepth:-.31,
    brow:-.24,browArch:.57,browWidth:-.28,browLength:-.07,browTilt:-.13,
    bridge:.51,nose:.16,nostril:-.05,noseLength:.39,noseTip:.22,tipTilt:-.34,
    mouth:.36,lips:.32,lipCurve:.03
  },
  ridge:{
    frame:.77,length:-.36,faceWidth:.02,jaw:-.32,jawAngle:-.26,forehead:.24,
    chin:-.1,chinWidth:-.14,chinDepth:.23,cheeks:.07,
    eyes:.16,lidArc:.5,eyeWidth:.21,tilt:.31,spacing:.24,iris:.2,eyeDepth:.24,
    brow:.26,browWidth:-.41,browLength:.02,browTilt:.13,browArch:.13,
    noseLength:-.26,bridge:.09,nose:-.26,nostril:-.21,noseTip:.19,tipTilt:.43,
    mouth:-.36,lips:.31,lipCurve:.29
  },
  rain:{
    frame:.97,length:-.29,faceWidth:.33,temples:-.22,jaw:.28,jawAngle:.36,
    chin:-.21,chinWidth:.2,chinDepth:.22,cheeks:.32,
    eyes:-.27,eyeWidth:.34,tilt:.23,lidArc:-.18,spacing:.25,eyeDepth:-.18,iris:-.05,
    brow:-.03,browTilt:.29,browArch:-.32,browWidth:-.17,browLength:.2,
    noseLength:-.29,bridge:-.21,nose:.21,nostril:.2,tipTilt:.04,
    mouth:.44,lips:-.24,lipCurve:.56
  },
  tide:{
    frame:.88,length:.11,faceWidth:.06,temples:.16,cheeks:-.12,jaw:.18,jawAngle:-.32,
    chin:-.05,chinWidth:.29,chinDepth:.37,
    eyes:-.09,eyeWidth:-.07,lidArc:.28,tilt:.18,spacing:-.17,iris:.23,eyeDepth:.09,
    browWidth:-.03,browArch:.18,brow:.06,browLength:-.08,browTilt:-.36,
    bridge:.36,nose:.15,noseLength:.33,noseTip:.24,tipTilt:-.16,nostril:.02,
    mouth:-.26,lips:.16,lipCurve:.05
  }
}
