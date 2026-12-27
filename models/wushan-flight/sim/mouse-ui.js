// SPDX-License-Identifier: MIT
import * as T from 'three'

// The two markers are projections of directions, independent of distance
// from the aircraft. One shows the mouse course and one the actual nose.
export function courseDisplay(camera){
 const group=document.getElementById('course')
 const aim=document.getElementById('coursePoint'),nose=document.getElementById('courseNose')
 const direction=new T.Vector3()
 const project=(el,yaw,pitch)=>{
    direction.set(Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.sin(yaw)*Math.cos(pitch))
       .multiplyScalar(10000).add(camera.position).project(camera)
    const x=(1+direction.x)*innerWidth*.5,y=(1-direction.y)*innerHeight*.5
    const edge=22
    el.style.transform='translate3d('+Math.min(innerWidth-edge,Math.max(edge,x))+'px,'+Math.min(innerHeight-edge,Math.max(edge,y))+'px,0) translate(-50%,-50%)'
    el.style.opacity=direction.z>1?'0':x<edge||y<edge||x>innerWidth-edge||y>innerHeight-edge?'.62':'1'
 }
 return (enabled,m,mouse)=>{
    group.hidden=!enabled
    if(!enabled)return
    camera.updateMatrixWorld()
    const heli=m.kind!=='f'
    nose.hidden=heli;nose.style.display=heli?'none':''
    aim.style.display=heli&&!mouse.horizontal?'none':''
    aim.style.opacity='1'
    project(aim,mouse.horizontal?mouse.yaw:m.yaw,heli?-.09:mouse.vertical?mouse.pitch:m.pitch)
    project(nose,m.yaw,m.pitch)
 }
}
