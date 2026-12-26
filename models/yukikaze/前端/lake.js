// SPDX-License-Identifier: MIT
import * as T from 'three';

// Planar reflection of the visible ship above its modelled waterline.
// The orthographic mirror camera flips Y in world and camera space.
export function createLake(scene){
  const target=new T.WebGLRenderTarget(1024,576,{depthBuffer:true});
  const mirror=new T.OrthographicCamera();
  const reflect=new T.Matrix4().makeScale(1,-1,1);
  const clip=new T.Plane(new T.Vector3(0,1,0),0);
  const matrix=new T.Matrix4();
  const material=new T.ShaderMaterial({
    uniforms:{clock:{value:0},reflection:{value:target.texture},amount:{value:1}},
    transparent:true,depthWrite:true,
    vertexShader:`
      varying vec2 pos,uvScreen;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        pos=p.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
        uvScreen=gl_Position.xy*vec2(.5,-.5)+.5;
      }`,
    fragmentShader:`
      uniform float clock,amount;
      uniform sampler2D reflection;
      varying vec2 pos,uvScreen;
      float rand(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float n(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),
                   mix(rand(i+vec2(0,1)),rand(i+vec2(1,1)),f.x),f.y);
      }
      void main(){
        float t=clock;
        vec2 p=pos;
        float a=n(p*vec2(.37,1.4)+vec2(t*.065,-t*.17));
        float b=n(p*vec2(1.1,4.1)+vec2(a+t*.15,-t*.34));
        float c=n(p*vec2(3.2,8.7)+vec2(b-t*.26,t*.16));
        float ripple=.34*a+.4*b+.26*c;
        vec2 warp=vec2((b-.5)*.02,(ripple-.5)*.068)*amount;
        vec4 refl=texture2D(reflection,clamp(uvScreen+warp,vec2(.001),vec2(.999)));
        float shine=smoothstep(.73,.9,ripple);
        float d=length(p*vec2(.6,1.));
        vec3 deep=vec3(.011,.044,.072);
        vec3 surf=mix(deep,vec3(.069,.174,.222),ripple*ripple+.12*a);
        surf+=vec3(.40,.47,.5)*shine;
        float fade=1.-smoothstep(39.,150.,d);
        surf=mix(surf,refl.rgb*.78+vec3(.005,.015,.023),refl.a*.63);
        gl_FragColor=vec4(surf,fade);
        #include <colorspace_fragment>
      }`
  });
  const water=new T.Mesh(new T.PlaneGeometry(560,560),material);
  water.rotation.x=-Math.PI*.5;
  water.visible=false;
  water.renderOrder=-5;
  scene.add(water);
  let zoom=0,dirty=true,earliest=0;
  function update(renderer,now,camera,still,changed){
    if(!water.visible)return;
    material.uniforms.clock.value=still?0:now*.001;
    material.uniforms.amount.value=T.MathUtils.clamp(camera.zoom*.094,.5,2.7);
    dirty=dirty||changed||!camera.matrixWorld.equals(matrix)||camera.zoom!==zoom;
    if(!dirty||now<earliest)return;
    zoom=camera.zoom;matrix.copy(camera.matrixWorld);dirty=false;earliest=now+60;
    mirror.copy(camera);
    mirror.matrix.multiplyMatrices(reflect,matrix).multiply(reflect);
    mirror.matrix.decompose(mirror.position,mirror.quaternion,mirror.scale);
    mirror.updateMatrixWorld();
    const previous=renderer.getRenderTarget(),planes=renderer.clippingPlanes;
    water.visible=false;renderer.clippingPlanes=[clip];
    renderer.setRenderTarget(target);renderer.render(scene,mirror);
    renderer.setRenderTarget(previous);renderer.clippingPlanes=planes;
    water.visible=true;
  }
  return {show(on){water.visible=on;dirty=true;earliest=0},update};
}
