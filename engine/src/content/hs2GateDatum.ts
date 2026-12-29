// SPDX-License-Identifier: MIT
// Metres below the archived west-gate datum. This is an estimated
// approach profile, constrained by the exterior lip and the inner junction.
// Ease into the climb *after* the roadside booth. Rejoin the existing
// pavement without a change of level at the campus end.
const offsets=[
  [-65,0],[-63,.058],[-59,.249],[-55,.449],[-52,.578],[-50,.649],
  [-49,.681],[-48,.713],[-47,.744],[-46,.782],[-45,.818],[-44,.851],
  [-43,.865],[-42,.876],[-41,.885],[-40,.891],[-39,.894],[-38,.895],
  [-36.05,.894],[-30,.867],[-26,.809],[-23,.737],[-20,.667],
  [-15,.509],[-13.727,.474],[-11.48,.41],[-10,.344],[-8.07,.253],
  [-7.12,.208],[-5,.115],[-4,.076],[-3,.044],[-2,.02],[-1,.005],[0,0]
]
export function gateDrop(u:number){
  if(u<=-65||u>=0)return 0
  for(let j=1;j<offsets.length;j++){
    const [a,h]=offsets[j-1],[b,k]=offsets[j]
    if(u<=b)return h+(k-h)*(u-a)/(b-a)
  }
  return 0
}

// Distance from the exterior lip, in metres. Keep the street-facing
// screen, corner pier and the inner tree well on their surveyed seats.
// Return the fence to its old line between (not through) the piers.
export const gateReturn=22.5
export function gateSetback(u:number){
  if(u<=4.75||u>=gateReturn)return 0
  return 2.24*Math.min(1,(u-4.75)/2.47,(gateReturn-u)/4.22)
}

// The old continuous 31.88 m foundation needs a break at the return.
// Only the unmodified inner part stays on the original straight line.
export const gateWall=(u:number)=>8.09+gateSetback(u)
export const gateCourse=(u:number)=>.065*(u-4.36)

// Set the first inner well back from the walk-through. Its roots and
// foundation move with the rim. Leave the surrounding brick piers alone.
export function innerWell(u:number,t:number){
  return u>14.29&&u<17.16&&t>5.6&&t<8.035?1.31:0
}
