// SPDX-License-Identifier: MIT
/** Actor pitch is the saved, networked aim (+up). The fitted motor points
 * its camera down for positive angles. An orbit has two different angles:
 * the boom clears the shoulder and the optical axis looks a little higher.
 * Keep these offsets out of the aim ray, including during hand-offs. */
export const walkFrame={
  distance:5.25, shoulder:.24, height:1.42, crouch:.55,
  drop:.205, rise:.064, landingUp:.08, portrait:.95, portraitReach:1.13,
  wideFov:56, tallFov:69
} as const

/** This reflection is its own inverse. Apply once at each domain boundary. */
export function exchangePitch(pitch:number,first:boolean){
  return (first?0:walkFrame.drop-walkFrame.rise)-pitch
}
