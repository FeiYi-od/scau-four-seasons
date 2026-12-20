// SPDX-License-Identifier: MIT
import * as T from 'three'
import {applyMeter,applyTransfer} from './bikeMeter'

/** A sky and ground reflection for PBR parts in a scene without an
 * environment map. Use the same colours and exposure as the light rig.
 * The broad lobe survives on leather, a narrow edge picks out bare metal.
 * No screen-space history, lookup textures or additional passes. */
export const bikeFinish=`
  float wsDotNoise(vec3 p){
    vec3 h=fract(p*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z)-.5;
  }
  float wsBand(float x,float size,float pixel){
    return 1.-smoothstep(size-pixel,size+pixel,abs(x));
  }
  vec3 wsSkyFinish(vec3 V,vec3 N,vec3 f0,float rough,float wet){
    #if NUM_HEMI_LIGHTS > 0 && !defined(USE_ENVMAP)
      vec3 sunward=hemisphereLights[0].direction;
      float h=dot(reflect(-V,N),sunward);
      float width=.07+.34*rough*rough;
      vec3 sky=hemisphereLights[0].skyColor,ground=hemisphereLights[0].groundColor;
      vec3 source=mix(.38*ground,.88*sky,smoothstep(-width,.35+width,h));
      float edge=(h-.19)/width;
      source+=sky*(.71-.40*rough)*exp2(-edge*edge);
      float grazing=1.-clamp(dot(N,V),0.,1.);
      float falloff=grazing*grazing*grazing*grazing*grazing;
      vec3 reflectance=mix(f0,max(f0,vec3(1.-rough)),falloff);
      float film=wet*(.28+.72*max(0.,dot(N,sunward)));
      return source*(reflectance*(.94-.48*rough)+film*(.018+.22*falloff));
    #else
      return vec3(0.);
    #endif
  }
  vec3 wsGrain(vec3 local,float part,float pixel){
    if(part!=3.&&part!=4.)return vec3(1.);
    float pitch=part==3.?610.:910.;
    float visible=1.-smoothstep(.54,1.45,pixel*pitch);
    float grain=wsDotNoise(floor(local*pitch))*visible;
    return vec3(1.+grain*(part==3.?.27:.21));
  }
  float wsPrism(vec2 p,float pixel){
    const float pitch=.0031;
    vec2 tile=vec2(1.,1.73205);
    vec2 a=mod(p/pitch,tile)-.5*tile,b=mod(p/pitch+.5*tile,tile)-.5*tile;
    vec2 cell=dot(a,a)<dot(b,b)?a:b;
    float rim=max(abs(cell.x),dot(abs(cell),vec2(.5,.866)));
    float facet=max(cell.x,dot(vec2(-.5,.866),vec2(cell.x,abs(cell.y))));
    float visible=1.-smoothstep(.22,.78,pixel/pitch);
    return mix(1.,.89+.34*facet+.22*smoothstep(.35,.49,rim),visible);
  }
`

/** Shoulder moulding and tread on a smooth commuter tyre. The polar
 * coordinate rotates with its own wheel. Integer repeats hide the seam.
 * Fade relief below a pixel before it can strobe when the wheel spins. */
const tyreFilm=`
  float wsTread(vec3 p,vec2 section,float pixel){
    float R=section.x,W=section.y;
    float x=abs(p.x)/W,depth=R-length(p.yz);
    float side=wsBand(depth-W*.66,.00075,pixel)+wsBand(depth-W*1.27,.00042,pixel);
    float count=floor(6.2831853*R/.021+.5);
    float a=atan(p.y,p.z)*.15915494*count;
    float key=a+.59*x-.21*smoothstep(.24,.74,x);
    float w=clamp(pixel/.021,.017,.42);
    float groove=wsBand(fract(key+.5)-.5,.061,w);
    float lip=wsBand(fract(key+.403)-.5,.036,w);
    float relief=1.-smoothstep(.11,.45,w);
    float cap=(1.-smoothstep(.63,.91,x))*(1.-smoothstep(.54,.90,depth/W));
    float bead=side*(1.-smoothstep(.0011,.003,pixel));
    return 1.+.35*bead+cap*relief*(.18-.69*groove+.22*lip);
  }
`

/** Bind only on signed, palette-restored commuter parts. The shader
 * reuses the authored roughness and metal channels to identify rubber,
 * vinyl and prismatic inserts. Paint and normals stay untouched. */
export function commuterFinish(root:T.Object3D,radius:number,halfWidth:number,plate:T.Vector4,rear?:T.Vector4){
  const wet={value:0},reading=new T.Vector2(-1,0),serial=new T.Vector2(-1,0)
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial)||!o.geometry.hasAttribute('_ws_pbr'))return
    const kind=o.userData.ws_part
    const wheel=kind==='front'||kind==='rear'
    const section=new T.Vector2(wheel?radius:0,halfWidth)
    const lamp=new T.Vector3()
    if(kind==='headlamp'||kind==='stop'){
      // Measure each actual cover around its light pivot. No geometry
      // outside the authored lamp is added to portray its reflector.
      const box=new T.Box3().setFromBufferAttribute(o.geometry.getAttribute('position'))
      box.getSize(lamp).multiplyScalar(.5)
      lamp.z=kind==='headlamp'?1:-1
    }
    const material=o.material,compile=material.onBeforeCompile,key=material.customProgramCacheKey()
    material.customProgramCacheKey=()=>key+'|bike-paint-1'+(kind==='steering'?'|meter':kind==='frame'&&rear?'|transfer':'')
    material.onBeforeCompile=(shader,renderer)=>{
      compile.call(material,shader,renderer)
      shader.uniforms.wsWet=wet
      shader.uniforms.wsSection={value:section}
      shader.uniforms.wsLamp={value:lamp}
      shader.vertexShader='varying vec3 wsBikePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nwsBikePoint=position;')
      shader.fragmentShader=`
        varying vec3 wsBikePoint;
        uniform float wsWet;
        uniform vec2 wsSection;
        uniform vec3 wsLamp;
        `+shader.fragmentShader
          .replace('#include <lights_pars_begin>','#include <lights_pars_begin>\n'+bikeFinish+tyreFilm)
          .replace('roughnessFactor=wsFinish.x;','roughnessFactor=wsFinish.x*(1.-.24*wsWet);')
          .replace('#include <opaque_fragment>',`
            float part=0.;
            if(wsFinish.y<.01)part=wsFinish.x>.7?4.:3.;
            if(abs(wsFinish.x-.27)<.001&&abs(wsFinish.y-.28)<.001)part=7.;
            float px=max(.00001,.707*length(fwidth(wsBikePoint)));
            outgoingLight+=wsSkyFinish(normalize(vViewPosition),normal,material.specularColor,material.roughness,wsWet);
            outgoingLight*=wsGrain(wsBikePoint,part,px);
            if(part==4.&&wsSection.x>0.)outgoingLight*=wsTread(wsBikePoint,wsSection,px);
            if(part==7.)outgoingLight*=wsPrism(wsBikePoint.yz,px);
            if(wsLamp.z!=0.){
              vec2 glass=wsBikePoint.xy/wsLamp.xy;
              float r=length(glass);
              float form;
              if(wsLamp.z>0.){
                // A round, fluted cover and a recessed warm reflector.
                // The centre stays bright. At distance, integrate the ribs.
                float flute=cos(glass.x*88.)*(1.-smoothstep(.0008,.003,px));
                float band=cos(glass.y*157.)*(1.-smoothstep(.00045,.0015,px));
                float focus=exp2(-21.*dot(glass*vec2(.84,1.12),glass*vec2(.84,1.12)));
                float bezel=1.-smoothstep(.79,.98,r);
                float bowl=wsBand(r-.76,.059,.021);
                float facing=max(0.,dot(normal,normalize(vViewPosition)));
                form=.014+bezel*(.25+.75*facing)*(.16+.064*flute+.036*band+1.9*focus+.25*bowl);
              }else{
                float prisms=wsPrism(wsBikePoint.xy,px);
                float edge=1.-smoothstep(.78,1.,max(abs(glass.x),abs(glass.y)));
                form=(.10+.35*edge)*prisms;
              }
              vec3 tint=wsLamp.z>0.?vec3(1.):vec3(1.,.38,.24);
              outgoingLight=(outgoingLight-totalEmissiveRadiance)*(.46+.54*form)+totalEmissiveRadiance*tint*form;
            }
            #include <opaque_fragment>
          `)
      if(kind==='steering')applyMeter(shader,plate,reading,serial)
      if(kind==='frame'&&rear)applyTransfer(shader,'wsBikePoint',rear,serial)
    }
  })
  return {wet,reading,serial}
}
