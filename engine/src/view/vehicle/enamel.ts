// SPDX-License-Identifier: MIT
import * as T from 'three'

// The enamel profile is authored by the dual-coat exporter. It supplements
// direct lighting in renderers which have a hemisphere but no environment map.
// The sky and ground lobes use the live light rig and the real view matrix.
// No history buffer, external lookup image or extra pass is required.
const brdf=`
  uniform vec2 wsFinishPart;
  varying vec3 wsBodyPos;
  vec3 wsTransport(vec3 reflected,float rough){
    vec3 radiance=vec3(0.);
    #if NUM_HEMI_LIGHTS > 0 && !defined(USE_ENVMAP)
      vec3 sky=hemisphereLights[0].skyColor;
      vec3 earth=hemisphereLights[0].groundColor;
      vec3 w=inverseTransformDirection(reflected,viewMatrix);
      float y=dot(reflected,hemisphereLights[0].direction);
      float blur=rough*rough;
      // A low horizon, a dark middle belt and the soft limb of open sky.
      // Broader highlights on satin alloy than on the lacquered panels.
      float h=.102+.056*w.x+.032*w.z;
      float fall=.065+.82*blur;
      float up=smoothstep(h-fall,h+fall,y);
      float base=smoothstep(-.28-.91*blur,-.04+.37*blur,y);
      vec3 lower=mix(.28*earth,.028*sky,base);
      vec3 upper=mix(.67*sky+earth*.23,.282*sky,smoothstep(h,h+.39+blur,y));
      float rim=(y-h-.048)/(.054+blur*.53);
      upper+=sky*.27*exp2(-1.2*rim*rim);
      radiance=mix(lower,upper,up);
    #endif
    return radiance;
  }
  float wsTreadGroove(vec3 p){
    float r=length(p.yz);
    float a=atan(p.z,p.y)*13.36901522; // 84 closed repeats about the tyre axis
    float u=a+.71*abs(p.x/.084)+.18*sign(p.x);
    float pix=length(fwidth(p))/.023;
    float k=abs(fract(u+.5)-.5);
    float visible=(1.-smoothstep(.12,.48,pix))*smoothstep(.007,.033,abs(p.x));
    float groove=1.-smoothstep(.052-pix*.5,.078+pix*.5,k);
    return 1.-.46*visible*groove*smoothstep(.31,.348,r);
  }
`

type Shader=Parameters<T.Material['onBeforeCompile']>[0]

export function enamel(shader:Shader,part:string){
  const glass=part==='glassFront'?1:part==='glassRoof'?2:part==='glassOptic'?3:part.startsWith('glass')?4:0
  shader.uniforms.wsFinishPart={value:new T.Vector2(glass,part.startsWith('wheel')?1:0)}
  shader.vertexShader='varying vec3 wsBodyPos;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nwsBodyPos=position;')
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <lights_pars_begin>','#include <lights_pars_begin>\n'+brdf)
    .replace('#include <opaque_fragment>',`
      vec3 viewRay=normalize(vViewPosition);
      vec3 reflected=reflect(-viewRay,normal);
      float cosine=clamp(dot(viewRay,normal),0.,1.);
      float side=1.-cosine;
      float fresnel=side*side*side*side*side;
      float rough=material.roughness;
      float pane=wsFinishPart.x;
      if(pane>0.){
        if(gl_FrontFacing){
          vec3 radiance=wsTransport(reflected,.156);
          bool front=pane==1.;
          bool lens=pane==3.;
          vec3 tint=vec3(.011,.024,.038);
          outgoingLight=outgoingLight*.14+tint*.165+radiance*((lens?.091:.112)+.331*fresnel);
          diffuseColor.a=lens?.21+.34*fresnel:pane==2.?.903:front?.49+.47*fresnel:.644+.297*fresnel;
        }
      }else if(rough<.64){
        vec3 sky=wsTransport(reflected,rough);
        vec3 f0=material.specularColor;
        bool lacquer=abs(wsFinish.y-.415)<.0001;
        float metal=wsFinish.y;
        vec3 gain=mix(f0,vec3(1.-rough*.38),fresnel);
        if(lacquer){
          // Attenuate deep grazing colour under the dielectric clear layer.
          float grazing=side*side;
          vec3 coat=wsTransport(reflected,.11);
          outgoingLight*=.747+.178*inverseTransformDirection(normal,viewMatrix).y-.201*grazing;
          outgoingLight+=.75*sky*f0+coat*(.053+grazing*.075+fresnel*.32);
        }else outgoingLight+=sky*gain*mix(.276,.941,smoothstep(.11,.52,metal));
      }
      if(wsFinishPart.y>0.&&wsFinish.x>.73)outgoingLight*=wsTreadGroove(wsBodyPos);
      #include <opaque_fragment>
    `)
}
