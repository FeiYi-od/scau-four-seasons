// SPDX-License-Identifier: MIT
import type {ExtraHost} from './types'
import type {FieldArt} from './air'
import {bayVertex} from '../../src/view/skylineBays'
import {expandAsset} from './compressed'

declare const __OUTING_SKYLINE__:string
type Graphics=ExtraHost['gfx']
let cached:Promise<Uint8Array>|undefined
export function loadSkyline(){
  cached??=expandAsset(__OUTING_SKYLINE__).then(b=>new Uint8Array(b),()=>new Uint8Array())
  return cached
}
export function releaseSkyline(){cached=undefined}

// World-space coordinates and source colours from spatial pages. All facets
// share one draw call. Only signed window bays receive a window pattern.
export function shell(T:Graphics,art:FieldArt,raw:Uint8Array){
  const count=raw.length/28
  const coords=new Float32Array(9*count),inks=new Uint8Array(12*count),bays=new Uint16Array(3*count)
  const word=(i:number,j:number)=>raw[j*count+i]|raw[(j+1)*count+i]<<8
  const origin=new Int16Array(3)
  for(let i=0;i<count;i++){
    for(let j=0;j<9;j++){
      const n=(word(i,2*j)+origin[j%3])<<16>>16
      if(j<3)origin[j]=n
      coords[i*9+j]=n/(j%3===1?100:20)
    }
    for(let j=0;j<3;j++){
      bays[i*3+j]=word(i,22+j*2)
      const k=i*12+j*4
      for(let c=0;c<4;c++)inks[k+c]=raw[(18+c)*count+i]
    }
  }
  // Keep the packed channels on upload. BufferAttribute borrows the arrays
  // rather than making a second copy of half a million corners at launch.
  const geometry=art.keep(new T.BufferGeometry())
  geometry.setAttribute('position',new T.BufferAttribute(coords,3))
  geometry.setAttribute('paint',new T.BufferAttribute(inks,4))
  geometry.setAttribute('paneCorner',new T.BufferAttribute(bays,1))
  return geometry
}

// The opaque campus streams beneath both passes on approach. Compress
// *depth*, never XY, so opaque bank geometry cannot punch through the
// fading plate. Start behind the aircraft, then push the handover past
// each approaching roof so a distant mesh cannot bleed through it.
// Keep the clip-space transform monotone at every blend strength.
const approach=/* glsl */`
  uniform float reach,blend;
  float handover(){
    return mix(.82,-.07,smoothstep(.13,.965,blend))*reach;
  }
`
export const flightProjection=/* glsl */`
  ${approach}
  vec4 flightPosition(vec3 p){
    vec4 q=projectionMatrix*modelViewMatrix*vec4(p,1.);
    // Retain true depth through the centre of the cross-fade. Walls
    // behind a locally streamed roof must fail the roof's depth test.
    float guard=max(36.,handover()+.165*reach);
    q.z+=projectionMatrix[3].z*max(0.,q.w-guard)*(blend/max(76.,guard*blend+10.));
    return q;
  }
`

// Borrow the sky's cloud field. Project it in world metres, with the same
// direction and advection on the plate, vertical facades and roof details.
export const daylight=/* glsl */`
  uniform sampler2D reflectedNoise;
  uniform float reflectedTime,reflectedMist,overcast;
  uniform vec3 sun,haze;
  uniform float day;
  float coverAt(vec3 p){
    vec2 q=(p.xz+sun.xz*(480.-p.y)/max(.24,sun.y))*vec2(.00033,.00041)
      +vec2(.000462,-.000187)*reflectedTime+vec2(.173,.61);
    float cloud=.72*texture2D(reflectedNoise,q).r+.28*texture2D(reflectedNoise,q*2.36+.387).r;
    return smoothstep(.46-.18*overcast,.64-.18*overcast,cloud);
  }
  // Widen the high-detail radius during descent rather than dissolving
  // the entire landscape at once. Both layers have identical depth and
  // opacity functions. Geometry behind the front wall stays occluded.
  ${approach}
  float approach(float d){
    float edge=handover();
    return smoothstep(edge,edge+.225*reach,d)*smoothstep(.01,.32,blend);
  }
  float outskirts(vec2 uv,vec2 pos){
    float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
    if(edge>=.104)return 1.;
    // Let the cloud bank break up the straight limits of the source plate.
    float wisp=texture2D(reflectedNoise,pos*.0018+vec2(.26,.137)).r;
    return smoothstep(.0,.054+.05*wisp,edge);
  }
  vec3 atmosphere(vec3 c,vec3 p,float d,float cloud){
    vec3 dir=(p-cameraPosition)/max(.1,d);
    float front=pow(max(0.,dot(dir,sun)),5.);
    float range=d*(1.+reflectedMist*.85);
    float air=1.-exp(-range*(.00019+.00000176*range));
    float settle=1.-smoothstep(.1,.6,blend);
    air=mix(air,1.,settle*smoothstep(reach*.48,reach*1.5,d));
    vec3 mist=mix(haze*vec3(.75,.885,.99),haze,smoothstep(280.,1100.,range));
    mist+=vec3(.10,.061,.019)*front*day;
    c*=mix(vec3(1.),vec3(.72,.78,.875),cloud*day);
    return mix(c,mist,air);
  }
`

export const shellVertex=/* glsl */`
  attribute vec4 paint;
  attribute float paneCorner;
  varying vec4 ink;
  varying vec3 panel,point;
  ${flightProjection}
  void main(){
    point=position;ink=vec4(paint.rgb/255.,paint.a);panel=vec3(0.);
    if(paneCorner>0.){
      ${bayVertex}
    }
    gl_Position=flightPosition(position);
  }
`
export const shellFragment=/* glsl */`
  varying vec4 ink;
  varying vec3 panel,point;
  uniform sampler2D base,tile;
  uniform float detail;
  uniform vec4 bounds,localBounds;
  ${daylight}
  void main(){
    vec3 ray=point-cameraPosition;
    float d=length(ray);
    vec2 at=(point.xz-bounds.xy)*bounds.zw;
    float fade=approach(d)*outskirts(at,point.xz)*(1.-smoothstep(810.,1230.,d));
    vec3 n=normalize(cross(dFdx(point),dFdy(point)));
    if(fade<.012)discard;
    vec3 c=ink.rgb;
    if(n.y>.58){
      // Retain authored ridges and rooftop equipment in the relief plate.
      vec3 roof=texture2D(base,at).rgb;
      vec2 st=(point.xz-localBounds.xy)*localBounds.zw;
      vec2 margin=min(st,1.-st)/localBounds.zw;
      float local=detail*smoothstep(8.,31.,min(margin.x,margin.y));
      if(local>0.)roof=mix(roof,texture2D(tile,st).rgb,local);
      c=mix(c,roof,.90);
    }
    float window=ink.w==6.?1.:0.;
    if(panel.z<0.){
      // Only surveyed bay coordinates get reveals, mullions and a sill.
      // Filter the thin trim away below pixel size.
      vec2 uv=fract(panel.xy)-vec2(.5,.53);
      vec2 q=abs(uv);
      vec2 aa=clamp(fwidth(panel.xy)*.52,vec2(.003),vec2(.35));
      float height=mod(-panel.z,8.);
      float span=step(.0,panel.y)*step(panel.y,height);
      float trim=(1.-smoothstep(.026,.14,max(aa.x,aa.y)))*span;
      vec2 glass=1.-smoothstep(vec2(.285,.28)-aa,vec2(.285,.28)+aa,q);
      window=span*glass.x*glass.y;
      float divider=1.-smoothstep(.008-aa.x,.008+aa.x,q.x);
      float inset=smoothstep(-.24,.20,uv.y);
      c*=1.-trim*window*(.15+.22*inset);
      window*=1.-trim*divider*.7;
      float ledge=(1.-smoothstep(.003-aa.y,.03+aa.y,abs(uv.y+.31)))*glass.x;
      c+=vec3(.084,.077,.064)*trim*ledge;
      c*=.81+.19*smoothstep(-.48,.15,panel.y);
    }
    float incidence=max(0.,dot(n,sun));
    float grazing=pow(1.-clamp(dot(n,-ray/d),0.,1.),4.);
    vec3 reflection=mix(vec3(.25,.35,.413),vec3(.52,.662,.74),grazing);
    c=mix(c,reflection,window*(ink.w==6.?.51:.885));
    // Cooler ambient on vertical surfaces and warm, directional sunlight
    // keep the same hierarchy as the full campus facade materials.
    vec3 light=mix(vec3(.387,.461,.548),vec3(.67,.73,.79),max(0.,n.y));
    light+=incidence*vec3(.545,.456,.356)*(1.-.6*window);
    c=pow(c,vec3(2.2))*mix(vec3(.115,.16,.22),light,day);
    gl_FragColor=vec4(atmosphere(c,point,d,coverAt(point)),fade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
