// SPDX-License-Identifier: MIT
import * as T from 'three'
import {HZ,type TravelState} from '../kernel/protocol'
import {vehicleId,vehicleLamp,vehicleLens,vehiclePowered} from './vehicleLighting'

/** Unit square in projected lens coordinates. A broad fan below the horizon
 * lights the lane edges. The central lobe reaches ahead, with enough falloff
 * under the lens to keep the first few metres from blowing out. */
export function lowBeam(u:number,v:number){
  const side=u*u,shoulder=Math.exp(-3.3*side)
  const cutoff=1-T.MathUtils.smoothstep(v,.003-.026*side,.135-.045*side)
  const lift=Math.max(0,-v)
  const throwLight=.84*shoulder+.16*Math.exp(-1.18*side)
  const spill=.013*Math.exp(-3.6*side-22*v*v)
  const lower=1-T.MathUtils.smoothstep(lift,.24,.415)
  return Math.min(1,lower*(cutoff*throwLight+spill)/(1+lift*lift*(40+1200*lift)))
}

function optics(){
  // A low grazing ray spans several metres of tarmac. Eight-bit linear values
  // band visibly there after distance attenuation, especially on a phone.
  const n=128,pixels=new Uint16Array(n*n*4),one=T.DataUtils.toHalfFloat(1)
  // Left and right lobes are symmetric. Keep generation off the startup
  // path and calculate both sides together on the first powered frame.
  for(let j=0;j<n;j++)for(let i=0;i<n/2;i++){
    const k=4*(j*n+i),mirror=4*(j*n+n-1-i)
    const light=T.DataUtils.toHalfFloat(lowBeam((2*i+1)/n-1,(2*j+1)/n-1))
    pixels[k]=pixels[k+1]=pixels[k+2]=light
    pixels[mirror]=pixels[mirror+1]=pixels[mirror+2]=light
    pixels[k+3]=pixels[mirror+3]=one
  }
  const texture=new T.DataTexture(pixels,n,n,T.RGBAFormat,T.HalfFloatType)
  texture.minFilter=texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}

type Mount={id:string;root:T.Object3D;node:T.Object3D}
type BeamFrame=Pick<TravelState,'tick'|'hour'|'vehicles'>&{actor:Pick<TravelState['actor'],'p'|'riding'>}
const runningLevel=vehicleLamp(12,true)

/** Only the current rider (or the nearest rolling vehicle) owns the projection.
 * The visible light and the fork always come from the same presented pose. */
export class VehicleBeam{
  private readonly mounts:Mount[]=[]
  private readonly rotation=new T.Quaternion()
  private readonly axis=new T.Vector3()
  private readonly lastPos=new T.Vector3()
  private readonly lastRotation=new T.Quaternion()
  private lastTick=-1
  private owner?:string
  private light?:T.SpotLight
  private idle?:T.DataTexture
  private cookie?:T.DataTexture

  constructor(private scene:T.Scene,private compact:boolean,private software:boolean){}

  attach(id:string,root:T.Object3D){
    const node=vehicleLens(root)
    if(!node)return
    this.mounts.push({get id(){return vehicleId(root,id)},root,node})
    this.light??=this.create()
  }

  private create(){
    const lamp=new T.SpotLight(0xfff0d9,0,this.software?15:22,.64,.38,2)
    lamp.name='VehicleBeam'
    // The count of spot lights, projected maps and shadow samplers is
    // part of Three's program key. Reserve just one slot for a world
    // with an actual lens. No shadow pass or full cookie while idle.
    this.idle=new T.DataTexture(new Uint8Array(4),1,1)
    this.idle.needsUpdate=true
    lamp.map=this.idle
    lamp.castShadow=!this.software
    const shadow=lamp.shadow
    shadow.mapSize.setScalar(this.compact?256:512)
    shadow.camera.near=.025
    shadow.bias=-.000009
    shadow.normalBias=this.compact?.045:.028
    shadow.radius=this.compact?1.22:1.72
    shadow.autoUpdate=false
    this.scene.add(lamp,lamp.target)
    return lamp
  }

  update(s:BeamFrame){
    if(!this.mounts.length)return
    const strength=(vehicleLamp(s.hour,true)-runningLevel)/(1-runningLevel)
    let best:Mount|undefined,distance=Infinity
    if(strength>.001)for(const m of this.mounts){
      const vehicle=s.vehicles[m.id],ridden=s.actor.riding===m.id
      if(!vehicle||!m.root.visible||!vehiclePowered(vehicle,ridden))continue
      if(ridden){best=m;break}
      const p=m.root.position,d=(p.x-s.actor.p[0])**2+(p.z-s.actor.p[2])**2
      if(d<distance){best=m;distance=d}
    }
    if(!best){
      if(this.light&&this.owner){
        this.light.intensity=0
        this.light.map=this.idle!
        this.light.shadow.needsUpdate=false
      }
      this.owner=undefined
      return
    }
    const lamp=this.light!,shadow=lamp.shadow
    best.node.getWorldPosition(lamp.position)
    best.node.getWorldQuaternion(this.rotation)
    this.axis.set(0,-.055,-1).normalize().applyQuaternion(this.rotation)
    lamp.position.addScaledVector(this.axis,.022)
    lamp.target.position.copy(lamp.position).add(this.axis)
    shadow.camera.up.set(0,1,0).applyQuaternion(this.rotation)
    lamp.map=this.cookie??=optics()
    lamp.intensity=910*strength
    // Moving optics must use a matching depth projection. At a standstill
    // update at 10 Hz for passing objects, never per mirror or capture pass.
    if(lamp.castShadow&&(this.owner!==best.id||this.lastTick>s.tick||s.tick-this.lastTick>=HZ/10||
        this.lastPos.distanceToSquared(lamp.position)>1.e-6||
        Math.abs(this.lastRotation.dot(this.rotation))<.9999999)){
      shadow.needsUpdate=true
      this.lastTick=s.tick
      this.lastPos.copy(lamp.position)
      this.lastRotation.copy(this.rotation)
    }
    this.owner=best.id
  }

  get metrics(){
    const light=this.light
    return this.owner&&light?.visible?{id:this.owner,position:light.position.toArray(),
      direction:this.axis.toArray(),candela:light.intensity,range:light.distance,
      shadow:light.castShadow?light.shadow.mapSize.width:0}:undefined
  }
}

/** Three shares the model's spot matrices, projected map and shadow texture with
 * the paged custom material. Use view space for the native light calculation. */
export const beamVertex=/*glsl*/`
#if NUM_SPOT_LIGHT_COORDS > 0
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
    vSpotLightCoord[ i ]=spotLightMatrix[ i ]*world;
  }
  #pragma unroll_loop_end
#endif
`

export const beamFragment=/*glsl*/`
#if NUM_SPOT_LIGHTS > 0
  #include <lights_pars_begin>
  #if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
    uniform mat4 spotLightMatrix[NUM_SPOT_LIGHT_COORDS];
  #endif
  vec3 projectedLight(vec3 relativePosition,vec3 normalWorld){
    vec3 sum=vec3(0.);
    #if NUM_SPOT_LIGHTS == 1
      if(spotLights[0].color==vec3(0.))return sum;
    #endif
    vec3 viewPosition=mat3(viewMatrix)*relativePosition;
    vec3 n=mat3(viewMatrix)*normalWorld;
    IncidentLight lamp;
    float cosine;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
      getSpotLightInfo(spotLights[ i ],viewPosition,lamp);
      cosine=dot(n,lamp.direction);
      if(lamp.visible&&cosine>0.){
        #if UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS
          #define BEAM_MAP UNROLLED_LOOP_INDEX
        #elif UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS
          #define BEAM_MAP NUM_SPOT_LIGHT_MAPS
        #else
          #define BEAM_MAP (UNROLLED_LOOP_INDEX-NUM_SPOT_LIGHT_SHADOWS+NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS)
        #endif
        #if BEAM_MAP < NUM_SPOT_LIGHT_MAPS
          vec4 coord=vSpotLightCoord[ i ];
          lamp.color*=texture2D(spotLightMap[BEAM_MAP],coord.xy/coord.w).rgb;
        #endif
        #undef BEAM_MAP
        #if defined(USE_SHADOWMAP) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS
          SpotLightShadow shadow=spotLightShadows[ i ];
          // This receiver derives normals per fragment. Offset the PCF lookup
          // along that normal, just as Three does for ordinary vertex normals.
          vec4 biased=spotLightMatrix[ i ]*vec4(cameraPosition+relativePosition+
            normalWorld*shadow.shadowNormalBias,1.);
          lamp.color*=getShadow(spotShadowMap[ i ],shadow.shadowMapSize,shadow.shadowIntensity,
            shadow.shadowBias,shadow.shadowRadius,biased);
        #endif
        sum+=lamp.color*cosine*RECIPROCAL_PI;
      }
    }
    #pragma unroll_loop_end
    return sum;
  }
#endif
`
