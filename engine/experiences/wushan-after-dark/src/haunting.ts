// Projected into the rest mesh, so the gaze follows the imported head and its skin weights.
export function haunting(model){
 const reveal={value:0}
 model.root.traverse(o=>{
  if(!o.isSkinnedMesh)return
  const mat=o.material,original=mat.onBeforeCompile.bind(mat)
  mat.onBeforeCompile=(sh,r)=>{
   original(sh,r);sh.uniforms.reveal=reveal
   sh.vertexShader='varying vec3 shadePos;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshadePos=position;')
   sh.fragmentShader='uniform float reveal;varying vec3 shadePos;\n'+sh.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   if(shadePos.z<-.018 && shadePos.y>1.39 && reveal>.001){
     vec2 uv=(shadePos.xy-vec2(-.002,1.625))*10.;
     float fray=sin(uv.x*230.+uv.y*4.)*.02+sin(uv.x*52.+uv.y*3.)*.04;
     vec2 m=vec2(abs(uv.x)-.308,uv.y-.04*uv.x);
     float haze=length(m*vec2(.85,1.37));
     float lid=1.-smoothstep(.062,.089,length(m*vec2(.66,1.31))+fray*.091);
     float pupil=1.-smoothstep(.032,.055,length(m));
     float glint=1.-smoothstep(.008,.015,length(m-vec2(.017,.02)));
     float slit=length(vec2(uv.x*2.84+fray*.25,(uv.y+.81-.38*uv.x*uv.x)*1.75));
     float wound=smoothstep(.54,.72,slit)*(1.-smoothstep(.76,.82,slit+fray*.3));
     float tooth=smoothstep(.05,.32,fract((uv.x+.03)*13.))*smoothstep(.22,.36,abs(uv.y+.81-.38*uv.x*uv.x));
     float sockets=exp(-8.1*haze);
     float tissue=(.36+.64*abs(sin(110.*uv.x+sin(uv.y*16.)*.45)))*(1.-smoothstep(.21,.58,abs(uv.x)+fray));
     diffuseColor.rgb*=1.-min(1.,reveal)*max(.96*sockets,(1.-smoothstep(.74,.89,slit)));
     totalEmissiveRadiance+=reveal*(vec3(.68,.8,.725)*(sockets*.12+lid*(1.-pupil)*.46+glint)+vec3(.102,.012,.006)*exp(-11.*abs(slit-.84))+wound*tooth*vec3(.107,.087,.072)+.016*vec3(.8,.92,.85)*tissue*(1.-sockets)*smoothstep(.85,.98,slit));
   }`)
  }
  mat.customProgramCacheKey=()=>'night.reflection'
 })
 return reveal
}
