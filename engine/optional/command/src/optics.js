// The campus engine renders HDR light, contact occlusion, MSAA and atmospheric
// scattering into a shared target. Grade in the same final pass, avoiding a
// second full-resolution buffer. Low-end WebGL retains its native direct path.
import * as T from 'three';
import {clamp} from './sim.js';
export function photographic(view){
 const material=view.finish?.finish?.material;
 const {renderer,sky}=view;
 const point={shader:material?.fragmentShader,land:view.landscape?.update,range:view.landscape?.range?.[0],
   sky:sky.update,scale:view.scale,detail:view.detail,exposure:renderer.toneMappingExposure,globe:sky.globe?.scale.clone()};
 if(material){
  material.fragmentShader=material.fragmentShader.replace('#include <colorspace_fragment>',`
   float intensity=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
   vec3 c=mix(vec3(intensity),gl_FragColor.rgb,0.817);
   float fade=smoothstep(.012,.52,intensity);
   c=mix(c*(vec3(.913,1.015,1.086))+vec3(.003,.005,.007),c*vec3(1.041,1.017,.978),fade);
   float green=max(c.g-max(c.r,c.b),0.);
   c+=vec3(.15,-.11,.05)*green;
   c=clamp(c*(1.+.052*fade)-.0035,0.,1.);
   gl_FragColor.rgb=c;
   #include <colorspace_fragment>
  `);
  material.needsUpdate=true;
 }
 // At command altitude, the camera-to-ground offset alone used to turn
 // the entire play area into the distant horizon. Move the fade to the
 // perimeter of the loaded campus while leaving street-level fog intact.
 const land=view.landscape;
 if(land?.colors?.veil){
  const terrainFrame=land.update.bind(land),baseRange=land.range[0];
  land.update=(eye,...args)=>{
   // Preserve the horizontal streaming radius as the camera rises.
   land.range[0]=Math.hypot(baseRange,Math.max(0,eye.position.y-10));
   const result=terrainFrame(eye,...args);
   const w=clamp((eye.position.y-65)/100,0,1);
   if(w){
    const v=land.colors.veil.value;
    v.set(v.x*(1-w)+.00057*w,v.y*(1-w)+.0005*w,v.z*(1-w)+.0044*w,v.w*(1-w)+w/410)
   }
   return result
  }
 }
 const update=sky.update.bind(sky),focus=new T.Vector3(),cool=new T.Color(0x9eacb5);
 // Stabilise the sun's shadow map around the subject when the eye is high.
 sky.update=(t,h,eye,...rest)=>{
  update(t,h,eye,...rest);
  const high=clamp((eye.y-32)/65,0,1);
  // Keep the sky dome beyond the ground even in the screen corners.
  sky.globe?.scale.setScalar(1+.4*high);
  sky.fog.density=Math.min(sky.fog.density,.0022-.00155*high);
  sky.outdoorFog=Math.min(sky.outdoorFog,.0026-.00146*high);
  sky.sky.intensity*=1.124;
  sky.sky.groundColor.lerp(cool,.42);
  sky.fill.intensity+=.19;
  if(view.commandFocus && eye.y>22 && sky.shadowGrid){
   let [x,y,z]=view.commandFocus;
   sky.shadowGrid.follow(sky.sun,focus.set(x,y,z),sky.light)
  }
 };
 renderer.toneMappingExposure=1.13;
 let last='',budget=0,count=0,frames=0,energy=1,wait=0,scale=-1;
 function configure(mode){
  const q=mode==='high'?1.24:mode==='low'?.71:energy;
  const s=view.software?Math.min(q,mode==='high'?1:.7):q;
  if(s!==scale){scale=s;view.scale=s;view.resize()}
  view.detail=mode!=='low';
 }
 const draw=(game,dt)=>{
   if(game.quality!==last){
    last=game.quality;energy=1;wait=2;count=budget=0;configure(last);
   }
   frames++;
   if(last!=='auto'||game.big||document.hidden||frames<65)return;
   if(wait>0){wait-=dt;return}
   budget+=dt;count++;
   if(budget<1.65)return;
   const ms=budget*1000/count;
   const prev=energy;
   if(ms>24)energy=clamp(Math.round((energy-.1)*10)/10,.7,1);
   else if(ms<16.9)energy=clamp(Math.round((energy+.1)*10)/10,.7,1);
   if(prev!==energy){configure(last);wait=2.4}
   budget=count=0
 };

 draw.dispose=()=>{
  if(material){material.fragmentShader=point.shader;material.needsUpdate=true}
  if(land){land.update=point.land;if(land.range)land.range[0]=point.range}
  sky.update=point.sky;
  if(point.globe)sky.globe.scale.copy(point.globe);
  renderer.toneMappingExposure=point.exposure;view.scale=point.scale;view.detail=point.detail;view.resize()
 };
 return draw
}
