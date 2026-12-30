// One local, non-colour sampler shared by every opaque campus page.
// Only the existing asphalt swatches execute this block. See ASPHALT.md.
import * as T from 'three'
import {assetURL} from './assets.js'

const uniforms=/*glsl*/`
uniform sampler2D wsAsphaltMap;
uniform float wsAsphaltGain;
vec4 wsAsphaltRead(vec2 p) {
  vec4 src=texture2D(wsAsphaltMap,p);
  float luminance=dot(src.rgb,vec3(.299,.587,.114));
  vec2 normalXY=(src.rb-luminance-.004)*vec2(1.1976,1.2121);
  float microRoughness=.77255+(src.a-.76863)*.10;
  return vec4(normalXY,luminance-.511,microRoughness);
}
`;
const layer=/*glsl*/`
  if(d<40. && wsAsphaltGain>.001){
    float surfaceFade=(1.-smoothstep(24.,40.,d))*wsAsphaltGain;
    // OpenGL tangent X points east and tangent Y points north. A second
    // rotated octave breaks up repeats. Unrotate its tangents before mixing.
    vec2 asphaltUV=vec2(point.x,-point.z)/2.1;
    vec4 aggregate=wsAsphaltRead(asphaltUV);
    mat2 asphaltTurn=mat2(.8,.6,-.6,.8);
    vec4 aggregateB=wsAsphaltRead(asphaltTurn*asphaltUV*.377+vec2(.39,.127));
    aggregateB.xy=aggregateB.xy*asphaltTurn;
    aggregate=mix(aggregate,aggregateB,.26+.21*scale.b);
    float film=clamp(.77255+(aggregate.a-.77255)*7.5-.052*wear,.52,.91);
    vec3 east=normalize(vec3(1.,0.,0.)-n*n.x);
    vec3 north=cross(n,east);
    vec3 microNormal=normalize(n+.86*surfaceFade*(east*aggregate.x+north*aggregate.y));
    // Preserve the existing road grade, shadow visibility, lamps and weather.
    // Use the sampled normal for diffuse response and the engine's glint.
    sun=max(0.,dot(microNormal,sunDir))*sunPower*direct*mix(.008,1.,exposure);
    n=microNormal;
    float microFacing=1.-clamp(dot(n,eye),0.,1.);
    float microFilm=(1.-film);
    float microFresnel=.04+.96*pow(microFacing,5.);
    smoothness=mix(smoothness,.067+microFilm*.256+.049*wear,surfaceFade);
    specular+=sky*skyTint*microFresnel*microFilm*.205*surfaceFade;
    float gravel=clamp(1.+1.7*aggregate.z,.65,1.47);
    tint*=mix(vec3(1.),vec3(1.024,1.003,.98)*gravel,surfaceFade);
    ambient*=1.+.49*aggregate.z*surfaceFade;
  }
`;

// On failed image decode the procedural pavement stays active. Neither the
// scene loader nor gameplay waits for the new texture to become available.
export function surfaceDetail(material,marker,enabled=true){
  const state=material.userData??={};
  const noop=()=>{};
  const off=()=>{state.wsAsphalt='off';return noop};
  if(!enabled||typeof Image==='undefined'||new URLSearchParams(globalThis.location?.search||'').get('surface')==='0')return off();
  if(!material.fragmentShader.includes(marker)||!material.uniforms.surfaceNoise)return off();
  if(state.wsAsphaltTick)return state.wsAsphaltTick;
  let texture=null,dead=false;
  const source=new Image(),map={value:material.uniforms.surfaceNoise.value},gain={value:0};
  material.uniforms.wsAsphaltMap=map;
  material.uniforms.wsAsphaltGain=gain;
  material.fragmentShader=uniforms+material.fragmentShader.replace(marker,marker+layer);
  function tick(dt){
    if(!texture||dead||gain.value>=1)return;
    gain.value=Math.min(1,gain.value+Math.max(.001,Math.min(.09,dt||.016))*2.8);
  }
  function pagehide(e){if(!e.persisted)dispose()}
  function dispose(){
    if(dead)return;
    dead=true;
    source.onload=source.onerror=null;
    source.removeAttribute('src');
    gain.value=0;map.value=material.uniforms.surfaceNoise.value;
    texture?.dispose();texture=null;
    material.removeEventListener('dispose',dispose);
    globalThis.removeEventListener?.('pagehide',pagehide);
    delete state.wsAsphaltTick;
    state.wsAsphalt='released';
  }
  tick.dispose=dispose;state.wsAsphaltTick=tick;
  state.wsAsphalt='loading';
  source.onload=()=>{
    if(dead)return;
    if(source.naturalWidth!==1024||source.naturalHeight!==1024){state.wsAsphalt='fallback';return}
    texture=new T.Texture(source);
    texture.name='Poly Haven · Asphalt 01 · packed surface';
    texture.colorSpace=T.NoColorSpace;
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.minFilter=T.LinearMipmapLinearFilter;
    texture.magFilter=T.LinearFilter;
    texture.anisotropy=4;
    texture.generateMipmaps=true;
    texture.premultiplyAlpha=false;
    texture.needsUpdate=true;
    map.value=texture;
    state.wsAsphalt='ready';
  };
  source.onerror=()=>{if(!dead)state.wsAsphalt='fallback'};
  material.addEventListener('dispose',dispose);
  globalThis.addEventListener?.('pagehide',pagehide);
  source.decoding='async';
  source.src=assetURL('asphalt-01-pbr.webp');
  return tick;
}
