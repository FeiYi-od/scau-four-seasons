// SPDX-License-Identifier: MIT
import {Mesh,PlaneGeometry,ShaderMaterial,Vector3,type Object3D,type Scene} from 'three'
import type {BodyRig} from '../../view/avatar/identity'
import type {StepProgress} from '../../systems/clips/locomotion'

/** A camera-following treadmill. The studio stays still, while the marks
 * travel by exactly one recorded stride per cycle and wrap out of sight. */
export function runway(scene:Scene,rig:BodyRig,root:Object3D){
  const left=new Vector3(),right=new Vector3()
  const uniforms={left:{value:left},right:{value:right},stride:{value:1},offset:{value:0}}
  const material=new ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 ground;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        ground=p.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 ground;
      uniform vec3 left,right;
      uniform float stride,offset;
      float contact(vec3 foot){
        vec2 d=(ground-foot.xz)/vec2(.135,.20);
        return exp(-dot(d,d)-max(0.,foot.y)*10.);
      }
      void main(){
        vec2 p=ground;
        float shade=exp(-dot(p,p)*1.55)*.25+.5*(contact(left)+contact(right));
        float edge=abs(abs(p.x)-.68);
        float px=max(.002,fwidth(p.x));
        float rail=1.-smoothstep(.002,.002+px,edge);
        float z=(p.y-offset)/stride;
        float band=abs(fract(z+.5)-.5);
        float tick=(1.-smoothstep(.004,.004+fwidth(z),band))*(1.-smoothstep(.012,.06,edge));
        float ink=(.24*rail+.43*tick)*exp(-.33*p.y*p.y);
        gl_FragColor=vec4(mix(vec3(.045,.095,.078),vec3(.99,.97,.86),ink/(ink+shade+.001)),min(.84,ink+shade));
      }`
  })
  const floor=new Mesh(new PlaneGeometry(4,10),material)
  floor.rotation.x=-Math.PI/2
  floor.position.y=-.006
  floor.visible=false
  scene.add(floor)
  function foot(out:Vector3,bone:Object3D){
    out.set(0,-.105,-.064).applyQuaternion(bone.quaternion).add(bone.position)
      .multiply(root.scale).applyQuaternion(root.quaternion).add(root.position)
  }
  return {
    pose(visible:boolean,progress?:StepProgress){
      floor.visible=visible
      if(!visible)return
      foot(left,rig.footL);foot(right,rig.footR)
      const length=progress?.period||1
      uniforms.stride.value=root.scale.z*length/Math.max(1,Math.round(length/.46))
      uniforms.offset.value=root.scale.z*(progress?.travel??0)
    },
    dispose(){floor.removeFromParent();floor.geometry.dispose();material.dispose()}
  }
}
