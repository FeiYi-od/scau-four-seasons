// SPDX-License-Identifier: MIT
import {Color,Vector2} from 'three'
import {bottoms,shoes,sneakers,trousers,type Separates} from '../../systems/garments'

/** Keep the dye and construction on the same skinned surface. No second
 * skeleton, material slot, texture fetch or overlapping transparent mesh. */
export function garmentLayers(){
  const ids=new Vector2(),pants=new Color(),stitch=new Color(),upper=new Color(),trim=new Color()
  return {
    uniforms:{layersChosen:{value:ids},trouserDye:{value:pants},trouserTrim:{value:stitch},
      shoeDye:{value:upper},shoeTrim:{value:trim}},
    set(p:Separates={}){
      const b=p.bottom??'match',s=p.shoes??'match'
      ids.set(bottoms.indexOf(b),shoes.indexOf(s))
      pants.set(trousers[b].main);stitch.set(trousers[b].trim)
      upper.set(sneakers[s].main);trim.set(sneakers[s].trim)
    }
  }
}
export const garmentUniforms='uniform vec2 layersChosen; uniform vec3 trouserDye,trouserTrim,shoeDye,shoeTrim;\n'
// Bind positions in metres match the daywear cuff and waistband. Retain
// the baked creases, overlaid pocket stitching and the common wet pass.
export const lowerCloth=`
if(layersChosen.x>.5 && p.y>.112 && p.y<.879 && arm<.21){
  float y=p.y;
  float aa=clamp(fwidth(y)+fwidth(p.z),.0007,.009);
  float outseam=smoothstep(.111,.169,x);
  float line=abs(p.z-.038+.029*(y-.48));
  float front=1.-smoothstep(-.031,.035,p.z);
  float weave=(.86+clamp(2.27*brightness,.0,.34))*(.945+.11*grain.r);
  vec3 dye=trouserDye;
  float seam=1.-smoothstep(.001,.0025+aa,line);
  float edge=1.-smoothstep(.001,.002+aa,abs(y-.172));
  if(layersChosen.x<1.5){
    float worn=(1.-smoothstep(.01,.23,abs(y-.493)))*front;
    dye*=1.+.42*worn;
    dye=mix(dye,trouserTrim,.51*max(outseam*seam,edge));
    dye*=.78+.22*smoothstep(.164,.17,y);
  }else if(layersChosen.x==3.){
    float band=1.-smoothstep(.005,.006+aa,abs(line-.013));
    dye=mix(dye,trouserTrim,outseam*band*smoothstep(.158,.18,y));
    dye*=1.-.29*(1.-smoothstep(.168,.178,y));
  }else if(layersChosen.x==4.){
    float cargo=max(abs(p.z-.014)-.071,abs(y-.608)-.074);
    float flap=max(abs(p.z-.014)-.071,abs(y-.663)-.016);
    float pocket=outseam*(1.-smoothstep(-aa,aa,cargo));
    float border=1.-smoothstep(.001,.002+aa,min(abs(cargo),abs(flap)));
    dye=mix(dye,trouserTrim,outseam*.66*border+.18*pocket);
    relief+=.0028*pocket+.0012*outseam*(1.-smoothstep(-aa,aa,flap));
  }else{
    float crease=front*(1.-smoothstep(.001,.012+aa,abs(x-.108)));
    dye*=1.+.11*crease-.12*seam*outseam-.18*edge;
    relief+=.002*crease;
  }
  relief+=.0011*seam*outseam-.0007*edge;
  diffuseColor.rgb=dye*weave;
  cotton=1.;
}
if(layersChosen.y>.5 && p.y<=.112){
  float aa=clamp(fwidth(p.y)+fwidth(p.z),.0005,.006);
  float outer=smoothstep(.1,.144,x);
  float sole=1.-smoothstep(.024,.033,p.y);
  float toe=1.-smoothstep(-.18,-.145,p.z);
  float panel=abs(p.z+.07-.62*(p.y-.05));
  float side=outer*(1.-smoothstep(.014,.019+aa,panel));
  float stitch=1.-smoothstep(.0006,.0018+aa,abs(panel-.02));
  float heel=smoothstep(.047,.072,p.z);
  float lace=(1.-outer)*smoothstep(.15,.5,brightness)*(1.-smoothstep(-.067,.014,p.z));
  vec3 foam=vec3(.83,.799,.7);
  bool leather=layersChosen.y==4.;
  float stripe=layersChosen.y==2.?side:layersChosen.y==3.?side*(.6+.4*sin(p.z*363.)):0.;
  vec3 skinShoe=mix(shoeDye,shoeTrim,max(heel*.88,stripe));
  skinShoe*=.83+.24*smoothstep(.005,.31,brightness)-.23*toe-.17*outer*stitch;
  skinShoe=mix(skinShoe,leather?shoeTrim:foam,lace*.86);
  skinShoe=mix(skinShoe,leather||layersChosen.y==1.?shoeTrim:foam,sole);
  diffuseColor.rgb=skinShoe*(.42+.58*smoothstep(.012,.02,p.y));
  relief+=.0009*outer*stitch+.0017*lace;
  polish=leather?.51:.78;
}
`
