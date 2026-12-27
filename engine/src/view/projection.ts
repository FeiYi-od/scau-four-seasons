// SPDX-License-Identifier: MIT
import type * as T from 'three'

// Off-centre framing (the phone, a split viewport) changes both the
// principal point and the focal length of the actual scene camera. All
// passes, including wet-floor reprojection, must use the same frustum.
export function screenProjection(camera:T.PerspectiveCamera,slope:T.Vector2,principal:T.Vector2){
  const p=camera.projectionMatrix.elements
  slope.set(1/p[0],1/p[5])
  principal.set(p[8],p[9])
}

// Maximum distance from the eye to a corner at unit axial depth. Use the
// actual off-axis frustum when testing a wall sweep or a water crossing.
export function cornerScale(camera:T.PerspectiveCamera){
  const p=camera.projectionMatrix.elements
  return Math.hypot(1,(1+Math.abs(p[8]))/p[0],(1+Math.abs(p[9]))/p[5])
}

// A survey camera can sit exactly at the travel anchor. Apply the existing
// eye cut only if the lens reaches the animated head, not at a fixed world
// height above the actor. The capsule follows the collar and 21 cm crown
// in head-bone space. Allow the 55 mm near rectangle, capped at one
// head radius so an extreme survey FOV never cuts distant portraits.
export function witnessAtHead(head:T.Bone,camera:T.PerspectiveCamera){
  const {x,y,z}=head.worldToLocal(camera.position.clone())
  const radius=.115,top=.21-radius
  const dy=y-Math.max(0,Math.min(y,top))
  return Math.hypot(x,dy,z)<radius+Math.min(radius,.055*cornerScale(camera))
}
