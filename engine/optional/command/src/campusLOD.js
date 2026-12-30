// Only the ground and its flat shadow mask use the current campus plate.
// Buildings are original, immutable Wushan fragments in horizon.js.
import * as T from 'three';
import {buildings} from './horizon.js';
import {sceneryFade} from './sceneryFade.js';
import {terrain as survey} from './terrainRevision.js';

const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const step=(n,a,b)=>{const t=clamp((n-a)/(b-a),0,1);return t*t*(3-2*t)};
const W=1600,H=992;
const common=`
 varying vec3 point;
 varying vec3 norm;
 uniform vec3 sun;
 uniform float high,day,cloud;
 uniform sampler2D aerial,shade;
`;
const vertexShader=common+`
 void main(){
   point=position;
   norm=normal;
   point.y-=mix(2.5,.42,high);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
 }`;
const fragmentShader=common+`
 uniform float span;
 uniform vec3 haze;
 uniform float flying;
 void main(){
   vec2 st=(point.xz+vec2(1600.,1152.))/vec2(3200.,1984.);
   vec3 c=texture2D(aerial,vec2(st.x,1.-st.y)).rgb;
   vec3 n=normalize(norm);
   float projection=dot(n,sun);
   float shadow=texture2D(shade,st).r;
   float direct=(1.-.72*cloud)*day;
     c*=1.-.49*shadow*direct;
     c*=1.+clamp((projection-sun.y)*1.54,-.32,.29)*direct;
   c*=mix(vec3(.24,.34,.49),vec3(1.02,1.007,.982),day);
   float air=(1.-smoothstep(165.,370.,span))*smoothstep(172.,485.,length(cameraPosition-point));
   float horizon=flying*smoothstep(215.,670.,length(cameraPosition-point));
   c=mix(c,haze,max(horizon*.97,air*.17));
   gl_FragColor=vec4(c,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`;

// Project the coarse triangles toward the ground on the CPU, once per change
// of sun angle. A single-channel, filtered mask also preserves enclosed courts.
function shadowSheet(points,indices){
 const pixels=new Uint8Array(W*H);
 const map=new T.DataTexture(pixels,W,H,T.RedFormat);
 map.minFilter=map.magFilter=T.LinearFilter;
 const prev=new T.Vector3(0,-2,0),screen=new Float32Array(points.length/3*2);
 function draw(sun){
   if(prev.distanceToSquared(sun)<.0016)return;
   prev.copy(sun);pixels.fill(0);
   const sx=sun.x/Math.max(.28,sun.y),sz=sun.z/Math.max(.28,sun.y);
   for(let j=0,i=0;j<points.length;j+=3){
     const h=points[j+1];
     screen[i++]=(points[j]-sx*h+1600)*.5;
     screen[i++]=(points[j+2]-sz*h+1152)*.5;
   }
   for(let t=0;t<indices.length;t+=3){
     const a=2*indices[t],b=2*indices[t+1],c=2*indices[t+2];
     const x=screen[a],y=screen[a+1],u=screen[b],v=screen[b+1],q=screen[c],r=screen[c+1];
     const lo=Math.max(0,Math.ceil(Math.min(y,v,r)-.5)),hi=Math.min(H,Math.ceil(Math.max(y,v,r)-.5));
     for(let row=lo;row<hi;row++){
       const z=row+.5;
       const xy=(z<y)!==(z<v),uv=(z<v)!==(z<r);
       const p=xy?x+(u-x)*(z-y)/(v-y):q+(x-q)*(z-r)/(y-r);
       const s=uv?u+(q-u)*(z-v)/(r-v):q+(x-q)*(z-r)/(y-r);
       const left=Math.max(0,Math.ceil(Math.min(p,s)-.5)),right=Math.min(W,Math.ceil(Math.max(p,s)-.5));
       if(right>left)pixels.fill(255,row*W+left,row*W+right)
     }
   }
   map.needsUpdate=true
 }
 return {map,draw}
}
// Silhouettes exist only as input to the CPU shadow texture.
function footprints(){
 const a=survey.shadows,shadow=[],indices=[];
 let k=0,count=0;
 while(k<a.length){
   const y=a[k++]/10,base=a[k++]/10,n=a[k++],faces=a[k++],rings=a.slice(k,k+n);
   k+=n;count++;
   const start=shadow.length/3;
   for(const size of rings)for(let i=0;i<size;i++)shadow.push(a[k++]/10,Math.max(0,y-base),a[k++]/10);
   for(let j=0;j<faces;j++)indices.push(start+a[k++],start+a[k++],start+a[k++]);
   let head=start;
   for(const size of rings){
     for(let i=0;i<size;i++){
       const r=head+i,t=head+(i+1)%size,b=shadow.length/3;
       shadow.push(shadow[r*3],0,shadow[r*3+2],shadow[t*3],0,shadow[t*3+2]);
       indices.push(r,t,b,t,b+1,b)
     }
     head+=size
   }
 }
 return {count,shadows:shadowSheet(shadow,indices)}
}
function relief(P,coarse){
 const g=new T.PlaneGeometry(3200,1984,coarse?250:400,coarse?155:248);
 g.rotateX(-Math.PI/2);g.translate(0,0,-160);
 const a=g.attributes.position;
 for(let i=0;i<a.count;i++)a.setY(i,P.height(a.getX(i),a.getZ(i)));
 g.computeVertexNormals();return g
}

// The atlas has a fixed extent. Space beyond that rectangle is clearly marked
// as off-map, instead of extending the last strip of real roads indefinitely.
function margin(){
 const m=new T.ShaderMaterial({toneMapped:false,depthWrite:false,
  vertexShader:`varying vec2 xy;void main(){xy=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
   varying vec2 xy;
   void main(){
     vec2 grid=abs(fract(xy/128.+.5)-.5)/max(fwidth(xy/128.),vec2(.0001));
     float rule=1.-smoothstep(.25,.8,min(grid.x,grid.y));
     vec2 q=abs(xy-vec2(0.,-160.))-vec2(1600.,992.);
     float edge=length(max(q,vec2(0.)));
     vec3 c=vec3(.007,.017,.025)+vec3(.007,.016,.019)*rule;
     c*=.44+.56*smoothstep(0.,92.,edge);
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
   }`});
 const g=new T.PlaneGeometry(24000,24000);
 g.rotateX(-Math.PI/2);g.translate(0,-38,-160);
 return new T.Mesh(g,m)
}

export function campusTerrain(view,P,image,horizon,damage){
 const {scene,sky,camera,landscape:land}=view;
 const buildingsLOD=footprints(),terrain=relief(P,view.compact||view.software);
 const {shadows}=buildingsLOD,sun=new T.Vector3(.45,.81,-.3).normalize();
 const uniforms={
   wsFar:{value:0},sun:{value:sun},day:{value:1},cloud:{value:0},high:{value:0},span:{value:0},
   aerial:{value:image},shade:{value:shadows.map},haze:{value:sky.fog.color},flying:{value:0}
 };
 const ground=new T.Mesh(terrain,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide})),edge=margin();
 const items=[ground,edge];
 for(const [i,o] of items.entries()){
   o.name=i?'Wushan / extent':'Wushan / campus relief';
   o.visible=false;o.renderOrder=i?1000:-91;
   scene.add(o)
 }
 const fadeLayer=sceneryFade(view,uniforms.wsFar,ground,damage);
 const streamAt=new T.Vector3(),pivot=new T.Vector3();
 let anchor=null;
 const before={far:camera.far,near:camera.near,sky:sky.update,land:land?.update};
 let enabled=false,span=0,remote=false;
 const stats={polygons:buildingsLOD.count,triangles:terrain.index.count/3+(horizon?.meta.total||0),remote:false,visible:false};
 // The optional app keeps streaming native campus meshes when no offline atlas is supplied.
 const facades=horizon?buildings(view,horizon,uniforms,stats,damage):null;
 // After native camera setup and the photographic grade, extend the dome,
 // relax distance fog and preserve depth precision on the long aerial lens.
 sky.update=function(...args){
   const value=before.sky.apply(this,args);
   if(enabled){
     const normal=1+.4*clamp((camera.position.y-32)/65,0,1);
     sky.globe?.scale.setScalar(Math.max(normal,camera.far*.975/284));
     const fade=step(span,105,225);
     sky.fog.density*=1-fade*.973;
     sky.outdoorFog*=1-fade*.973;
     sun.copy(sky.sun.position).sub(sky.sun.target.position).normalize();
     uniforms.day.value=clamp(sky.day??1,0,1);uniforms.cloud.value=clamp(sky.overcast??0,0,1);
     shadows.draw(sun);
     camera.near=Math.max(.055,span*.017*fade);
     camera.updateProjectionMatrix()
   }
   return value
 };
 if(before.land)land.update=function(eye,v,time,indoors){
   // Native streaming uses distance from the eye. At altitude that would
   // unload a whole district at once. Move only the streaming origin toward
   // the subject. Projection, world transforms and picking stay untouched.
   let source=eye;
   if(ground.visible&&!remote&&!indoors&&span>95){
     if(!anchor||Object.getPrototypeOf(anchor)!==eye)
       anchor=Object.create(eye,{position:{value:streamAt}});
     streamAt.copy(eye.position).lerp(pivot,step(span,95,208));source=anchor
   }
   const result=before.land.call(this,source,v,time,indoors||remote);
   fadeLayer.connect();
   facades?.sync(ground.visible,uniforms.wsFar.value>0||indoors);
   if(enabled&&!remote&&land.colors?.veil){
     const a=land.colors.veil.value,f=step(span,94,202);
     a.x*=1-f*.79;a.y*=1-f*.77;a.z*=1-f*.93
   }
   return result
 };
 function update(active,rig,plane){
   const {x,z}=rig,d=plane?Math.max(rig.d,158+plane.y*.18):rig.d;
   const was=enabled;
   span=d;enabled=active&&d>82;
   if(enabled||was){
     if(!enabled)camera.near=before.near;
     const far=enabled?Math.max(before.far,Math.min(10000,430+3.2*(d-82))):before.far;
     if(far!==camera.far){camera.far=far;camera.updateProjectionMatrix()}
   }
   const visible=enabled&&!!image.image;
   const small=view.compact||view.software;
   const end=small?263:366;
   const mix=visible&&facades?step(span,small?110:175,end):0;
   remote=mix>=.999999;
   stats.blend=uniforms.wsFar.value=remote?1:mix;
   if(visible&&!remote){
    const reach=land?.range?.[0]??240;
    const lift=Math.min(.78*reach,span*.76);
    pivot.set(x,P.height(x,z)+lift,z)
   }
   ground.visible=visible;edge.visible=visible&&span>136&&!plane;
   uniforms.flying.value=plane?1:0;
   stats.visible=visible;stats.remote=remote;
   if(!visible)return;
   uniforms.span.value=span;
   uniforms.high.value=mix
 }
 function dispose(){
   fadeLayer.dispose();
   for(const o of items){o.removeFromParent();o.material.dispose();o.geometry.dispose()}
   facades?.dispose();shadows.map.dispose();sky.update=before.sky;
   if(before.land)land.update=before.land;
   camera.far=before.far;camera.near=before.near;camera.updateProjectionMatrix()
 }
 return {update,dispose,stats}
}
