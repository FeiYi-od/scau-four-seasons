// SPDX-License-Identifier: MIT
import {Euler,Quaternion,Vector3,type PerspectiveCamera} from 'three'
import {blend,range,type FlightPath} from './flightPath'

/** A first-person eye can be *ahead* of the player. A look-at pointed
 * back at their feet flips the horizon there, and a vertical sightline
 * has no stable azimuth. Keep the heading of the screen's right axis all
 * the way to the atlas. Run the same curve backwards on descent. */
export function overfly(camera:PerspectiveCamera,frame:ReturnType<FlightPath['sample']>,h:number){
  const {p:[x,y,z],span,yaw}=frame
  const top=new Vector3(x,y+span/(2*Math.tan(Math.PI/6)),z)
  const start=camera.position.y
  const back=(camera.position.x-x)*Math.sin(yaw)+(camera.position.z-z)*Math.cos(yaw)
  camera.position.lerp(top,range(h,.14,.765))
  camera.position.y=blend(start,top.y,h*(.065+.935*h))
  const tilt=1-Math.pow(Math.max(0,1-h/.75),1.75)
  const q=new Quaternion().setFromEuler(new Euler(-Math.PI/2,yaw,0,'YXZ'))
  camera.quaternion.slerp(q,tilt)
  // On a long chase boom ease towards the subject in pitch only. The
  // influence vanishes before either layer hands over to the other.
  const follow=range(back,.58,2.05)*range(h,0,.29)*(1-range(h,.42,.73))
  if(follow){
    const pitch=Math.atan2(y+1.04-camera.position.y,back*(1-range(h,.14,.765)))
    q.setFromEuler(new Euler(pitch,yaw,0,'YXZ'))
    camera.quaternion.slerp(q,follow*.75)
  }
  camera.fov=blend(camera.fov,60,h)
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
}
