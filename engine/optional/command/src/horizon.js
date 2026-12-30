// SPDX-License-Identifier: MIT
// Decode the campus exterior baked for this exact build. Only the regional
// background uses these faces. The original interactive pages remain in front.
import * as T from 'three';
import {shell} from '../../breakout/skyline.ts';
import {bayVertex} from '../../../src/view/skylineBays.ts';

const vertexShader=`
 attribute vec4 paint;
 attribute float paneCorner;
 varying vec3 point,panel;
 varying vec4 ink;
 uniform float wsFar;
 void main(){
   point=position;
   ink=paint/255.;
   panel=vec3(0.);
   if(paneCorner>0.){
     ${bayVertex}
   }
   gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
   // Offset depth only. Matching roofs never slide sideways on approach.
   if(gl_Position.w>0.)
     gl_Position.z-=projectionMatrix[3].z*(1.-wsFar)*18./(gl_Position.w+18.);
 }`;
const fragmentShader=`
 uniform vec3 sun,haze;
 uniform float day,cloud,span,flying;
 varying vec3 point,panel;
 varying vec4 ink;
 float rangeFog(float d){
   float drift=(1.-smoothstep(100.,265.,span))*smoothstep(142.,540.,d);
   return max(.22*drift,flying*.94*smoothstep(275.,720.,d));
 }
 void main(){
   vec3 n=normalize(cross(dFdx(point),dFdy(point)));
   vec3 eye=cameraPosition-point;
   float d=length(eye);
   float up=max(n.y,0.);
   float light=max(dot(n,sun),0.)*(1.-cloud*.65)*day;
   vec3 base=sRGBTransferEOTF(vec4(ink.rgb,1.)).rgb;
   float tag=floor(ink.a*255.+.5);
   vec3 ambient=mix(vec3(.063,.091,.152),vec3(.38,.415,.51),day)*(.94+.32*up);
   vec3 lit=base*(ambient+vec3(.83,.78,.66)*light);
   // Only panels identified by the campus author receive window bays.
   if(panel.z<0.){
     vec2 uv=abs(fract(panel.xy)-vec2(.5,.53));
     vec2 aa=clamp(fwidth(panel.xy)*.54,vec2(.003),vec2(.31));
     vec2 glass=1.-smoothstep(vec2(.285,.28)-aa,vec2(.285,.28)+aa,uv);
     float window=glass.x*glass.y*step(0.,panel.y)*step(panel.y,mod(-panel.z,8.));
     vec3 reflection=vec3(.084,.156,.22)*(.4+.6*day);
     lit=mix(lit,reflection,window*.82);
   }
   if(tag==6.){
     float rim=pow(1.-abs(dot(n,eye/max(.001,d))),3.);
     lit=mix(lit,vec3(.085,.158,.226)*(.4+.6*day),.36)+(.04+.16*rim)*haze;
   }
   // The original green tiles alternate two inks every few centimetres.
   // Pre-filter this material at distance to stop subpixel striping.
   if(tag==2.&&ink.g>ink.r*1.28&&ink.g>ink.b*1.10){
     float blend=.98*smoothstep(60.,152.,d);
     vec3 tile=sRGBTransferEOTF(vec4(.225,.397,.306,1.)).rgb;
     // Average out normals of alternating ridges once a tile is
     // subpixel. Retain macro shading from roof slope and orientation.
     float diffuse=.12*light+.88*max(sun.y*.88,0.)*(1.-cloud*.65)*day;
     vec3 skyLight=mix(vec3(.063,.091,.152),vec3(.38,.415,.51),day)*(1.18+.04*up);
     lit=mix(lit,tile*(skyLight+vec3(.83,.78,.66)*diffuse),blend);
   }
   float fog=rangeFog(d);
   gl_FragColor=vec4(mix(lit,haze,fog),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`;

export function buildings(view,archive,uniforms,stats,damage){
 const geometry=shell(T,{keep:g=>g},archive.raw);
 const material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,side:T.DoubleSide});
 damage.bindHorizon(material);
 const mesh=new T.Mesh(geometry,material);
 mesh.name='Wushan / skyline';
 mesh.matrixAutoUpdate=false;mesh.visible=false;mesh.frustumCulled=false;
 mesh.raycast=()=>{};mesh.renderOrder=-92;
 view.scene.add(mesh);
 Object.assign(stats,{facadeTriangles:archive.meta.total,tiles:1,bytes:archive.raw.byteLength});
 return {
  sync(visible){mesh.visible=visible;stats.active=Number(visible)},
  dispose(){mesh.removeFromParent();geometry.dispose();material.dispose()}
 }
}
