// SPDX-License-Identifier: MIT
import {Quaternion,Vector3,Vector4} from 'three'
import {shoulderField,shirtCut} from './garment'

/** The shirt is sewn into this skin, with no independent garment mesh. Resolve
 * the two sleeve pulls and spinal bend/twist in the rib cage's own frame.
 * The same pose always has the same folds, including in a reflection. */
export class ShirtStrain {
  readonly value=new Vector4(0,0,0,0)
  readonly scapula={value:new Vector3()}
  private readonly local=new Quaternion()
  private readonly relative=new Quaternion()
  private pull(arm:Quaternion){
    const q=this.relative.multiplyQuaternions(this.local,arm)
    // Angle between arm and chest -Y axes. Elbow roll cannot pull a sleeve.
    return Math.min(1,1.55*(q.x*q.x+q.z*q.z))
  }
  private protraction(arm:Quaternion){
    const q=this.relative.multiplyQuaternions(this.local,arm)
    return 2*(q.x*q.w+q.y*q.z)
  }
  sample(hip:Quaternion,chest:Quaternion,left:Quaternion,right:Quaternion,breath=0){
    this.local.copy(chest).conjugate()
    const q=this.relative.multiplyQuaternions(this.local,hip)
    const bend=2*(q.x*q.w+q.y*q.z),twist=2*(q.y*q.w-q.x*q.z)
    this.value.set(this.pull(left),this.pull(right),bend,twist)
    this.scapula.value.set(breath,this.protraction(left),this.protraction(right))
  }
}

// A rolled seam has a rounded ridge with a short valley directly beneath it.
export const drapeField=`
uniform vec4 strain;
float rollAt(float d){
  float v=d+1.12;
  return 1./(1.+d*d)-.95/(1.+4.*v*v);
}
${shoulderField}
vec3 drapeAt(vec3 p,float sleeve){
  float x=abs(p.x);
  float side=smoothstep(-.104,.104,p.x);
  float lift=mix(strain.x,strain.y,side);
  float front=1.-smoothstep(-.052,.099,p.z);
  float bend=strain.z*(2.*front-1.);
  float left=1.-side;
  float slack=clamp(1.-.66*lift+.87*bend,.27,1.52);
  float arm=smoothstep(.04,.78,sleeve);
  float body=1.-arm;
  float y=p.y-.032*lift-.264*p.x*strain.w*(2.*front-1.);
  float hem=p.y-.893;
  float waist=body*smoothstep(.003,.068,hem)*(1.-smoothstep(1.106,1.248,p.y));
  float sideFold=smoothstep(.042,.166,x);
  float bias=.079*p.x+.035*front;
  float lower=y-.943-.22*x+.013*sin(24.*p.x+2.*front)+bias;
  float tucked=y-1.005-.218*p.x-.039*front+1.62*x*x-.021*left;
  float upper=y-1.157+.55*x+.026*left-.091*front-.21*p.x;
  float fold=waist*slack*(.90*rollAt(lower/.017)
    +(.16+.36*left+.26*sideFold)*rollAt(tucked/.022)
    +(.09+.93*sideFold)*rollAt(upper/.024));
  // A pair of diagonal folds radiates from each armpit. Raising the arm
  // increases the angle of the fan and pulls the cloth flat at the hip.
  float shoulder=body*sideFold*smoothstep(1.078,1.19,p.y)*(1.-smoothstep(1.353,1.442,p.y));
  float fan=p.y-1.187-(.61+.46*lift)*(x-.052)-.028*left;
  fold+=shoulder*(.73*rollAt(fan/.016)+.49*rollAt((fan+.34*x-.099)/.021));
  float biasPull=(.72-abs(.49-lift))*(.32+.56*front+.15*sideFold);
  float chest=p.y-1.217-.571*(x-.064)-.21*lift-.104*p.x;
  fold+=body*biasPull*rollAt(chest/.028)*(1.-smoothstep(1.348,1.428,p.y));
  float cuff=p.y-1.2074+.1283*x-1.0666*x*x;
  float sleeveFold=arm*smoothstep(.004,.042,cuff)*(1.-smoothstep(1.314,1.422,p.y));
  float underarm=p.y-1.285+(.48+.6*lift)*(p.z-.063)-.39*(x-.22);
  fold+=sleeveFold*(.78*rollAt(underarm/.015)+.48*rollAt((underarm-.039+.44*(x-.21))/.011));
  return vec3(fold,waist*slack,body*sideFold*(1.-lift));
}
`

// Do broad silhouette changes on the actual vertices, then resolve the
// finer folds in the deformed tangent plane instead of splitting triangles.
// Both use the same bind-space distances so the badge stays on the fabric.
export const drapeVertex=`
${shirtCut}
if(position.y>.89&&position.y<1.449){
  vec3 f=drapeAt(position,sleeve);
  float arm=smoothstep(.08,.81,sleeve);
  vec2 centre=vec2(arm*sign(position.x)*.2,mix(.029,.071,arm));
  vec2 radial=position.xz-centre;
  float rise=clamp(.0041*f.x+.0052*f.y,-.0015,.0106);
  transformed.xz+=radial*rise/max(.064,length(radial));
}
`

export const drapeLight=`
  vec3 folds=drapeAt(p,arm);
  float fold=clamp(folds.x,-.84,1.28);
  float axilla=folds.z*smoothstep(1.104,1.239,p.y)*(1.-smoothstep(1.281,1.344,p.y));
  float shadow=(1.-smoothstep(.009,.121,abs(p.z-.038)))*axilla;
  float crease=1.+.099*fold-.37*max(0.,-fold)-.351*shadow;
`
