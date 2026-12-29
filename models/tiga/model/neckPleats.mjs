// Soft suit between the raised chest trim and the jaw. All distances are
// in bind metres, before the 53 m scene transform. The two sides share the
// same tailoring but their pull lines do not meet in a symmetrical ring.
import {G, smooth} from './loft.mjs'

// A rounded lip on the stretched side and a tighter recess on the return.
function pinch(d, width) {
  const u=d/width
  return G(u-.65,.84)-.63*G(u+.29,.60)
}

export function neckPleats(x,y,z,q,h,side,skin) {
  const base=[side*x,y,z]
  if(y<=1.411 || y>=1.543 || x<=.014 || x>=.111)return base
  // Leave the contact strip of the rigid shoulder yoke untouched. Across
  // the front the diagonal stroke fans out from the root of the clavicle.
  const room=smooth(.014,.046,x)*smooth(.111,.082,x)*smooth(1.411,1.437,y)
  const front=room*smooth(.12,.68,h)*smooth(1.487,1.467,y)
  const u=x-.062
  const d=y-1.448+.38*u+1.86*u*u-.0026*side
  const pull=G(u-.006,.039)
  const crest=G(d-.0037,.0069)*pull
  const fork=d+.011+.19*u
  const tip=G(u-.014,.023)
  const fold=front*(.00083*pinch(d,.0086)*pull+.00051*pinch(fork,.0072)*tip)

  // A short fold at the side of the throat turns under the jaw, and
  // another dies into the nape. Taper before reaching the mask rim.
  const neck=room*smooth(1.469,1.492,y)*smooth(1.543,1.522,y)*q*q
  const rise=y-1.502+.018*h-.006*side*q+.012*h*h
  const jaw=y-1.526+.021*h+.005*side*q-.011*h*h
  const tuck=neck*(.00049*pinch(rise,.0074)*G(h+.04,.54)+
                   .00035*pinch(jaw,.0068)*G(h-.26,.39))
  base[0]+=side*q*tuck
  base[1]+=.34*fold
  base[2]+=h*tuck+fold

  // Advance only the crests with the existing clavicle and upper arm.
  // The troughs retain their neck/chest weights. Their relative travel
  // tightens the folds when the arm comes up or the chin tucks in.
  const collar=front*(.028*crest+.013*G(fork-.003,.0058)*tip)+
               neck*.022*G(rise-.003,.0065)*G(h-.15,.52)
  const arm=front*.0042*G(d+.0025,.0054)*pull
  if(collar+arm>1e-7){
    for(const key in skin)skin[key]*=1-collar-arm
    const tag=side===1?'_L':'_R'
    skin['Collar'+tag]=collar
    if(arm>0)skin['Shoulder'+tag]=arm
  }
  return base
}
