// SPDX-License-Identifier: MIT
import {Vector3,type PerspectiveCamera} from 'three'
import type {Vec} from '../content/schema'
import {clamp} from '../kernel/math'

const point=new Vector3()

/** Slide the film gate, never the eye. Only the principal point changes:
 * the forward ray stays on the road and objects keep their projected size.
 * Use logical CSS dimensions, independent of adaptive render resolution. */
export function frameHandset(cam:PerspectiveCamera,width:number,lift:number,subject?:Vec){
  let skew=0
  const t=clamp((lift-.24)/.65)
  if(t>0&&cam.aspect<1&&width>0){
    // Match the dock in pocket.css. Keep at least 14% on the narrow side
    // of the forward ray on very small screens.
    const dock=width<=670?clamp(.61*width,214,289)+14:clamp(.38*width/cam.aspect,290,333)+.042*width
    const occupied=Math.min(.72,dock/width)
    const focal=cam.projectionMatrix.elements[0]
    let shoulder=0
    if(subject){
      // The chase camera already sits over one shoulder. Compensate in
      // eye space, independent of the previous projection and gait bob.
      point.fromArray(subject);point.y+=1.18
      point.applyMatrix4(cam.matrixWorldInverse)
      const room=(1-occupied)*.62
      shoulder=clamp(point.x*focal/Math.max(1,-point.z),-room,room)
    }
    skew=clamp(occupied+shoulder,0,.72)*t*t*(3-2*t)*cam.getFilmWidth()/focal
  }
  if(skew!==cam.filmOffset){
    cam.filmOffset=skew
    cam.updateProjectionMatrix()
  }
}
