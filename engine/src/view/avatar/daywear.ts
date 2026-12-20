// SPDX-License-Identifier: MIT
import {facing,jacketCloth} from './season'

// Measurements are in metres in the 1.76 m rest pose. Keep all changes
// continuous across duplicate UV vertices and use the same cut for depth.
export const daywearCut=/* glsl */`
if(collection>=5){
  bool vest=collection==5,summer=collection==6;
  float y=p.y;
  float harness=layers.z;
  if(arm>.005&&y>.904){
    vec2 radial=p.xz-sleeveAxis(p);
    float ell=length(radial*vec2(1.,.91));
    float radius=.045+.006*smoothstep(1.095,1.318,y);
    float join=sleeveJoin(p,arm)*clamp(radius-ell,-.039,.024);
    float v=y+.122*p.z+.058*x;
    float folds=(.0031*sin(135.*v)+.0024*sin(71.*v))*(1.-.75*smoothstep(1.112,1.201,y));
    float wrist=smoothstep(.912,.944,y);
    float upper=1.-smoothstep(1.305,1.426,y);
    float cuff=smoothstep(.942,.988,y);
    float fullness=vest?(.004+.009*cuff+folds):(.006+.016*cuff+folds);
    if(collection>=8)fullness=.009+(collection==8?.016:.01)*cuff+folds;
    // Let brushed cotton hang from the shoulder instead of tracing a
    // short sleeve under the fleece. Keep a little volume over the elbow.
    if(collection==7)fullness=.004+.011*cuff+folds*.64;
    float ease=summer?smoothstep(1.178,1.21,v)*(.017+folds):wrist*fullness;
    // Less excess cloth on the inner seam, where the hand passes the hip.
    float inner=smoothstep(-.048,.004,radial.x*sign(p.x));
    ease*=mix(.42,1.,inner)*(1.-.47*harness);
    d.xz+=arm*upper*radial*(ease+join*(summer?.62:wrist))/max(.031,length(radial));
  }
  if(arm<.99&&y>.861){
    float panel=(1.-arm)*smoothstep(.861,.91,y)*(1.-smoothstep(1.361,1.466,y));
    float rib=smoothstep(.945,.99,y);
    float front=1.-smoothstep(-.084,-.028,p.z);
    float chest=smoothstep(1.04,1.328,y);
    float ease=vest?.038+.056*rib:summer?.078+.073*(1.-chest):.069+.101*rib;
    float placket=abs(x-(.044+.075*(1.29-y)));
    float lapel=1.-smoothstep(.012,.049,placket);
    float pouch=(1.-smoothstep(.081,.13,x+.49*max(0.,y-1.01)))*
      smoothstep(.942,.998,y)*(1.-smoothstep(1.097,1.132,y));
    float opening=summer?.015*lapel:vest?0.:.021*pouch;
    if(collection>=8){
      float gap=x-${facing};
      ease=collection==8?.051+.091*rib:.043+.059*rib;
      opening=.013*(1.-smoothstep(.009,.047,abs(gap-.012)))-.006*(1.-smoothstep(-.008,.002,gap));
    }
    if(collection==7){
      ease=.047+.053*rib;
      opening*=.53;
    }
    float volume=panel*(1.-.82*harness);
    vec2 room=vec2(p.x,p.z-.023)*ease;
    if(collection==7)room.y-=.112*(p.z-.023)*rib;
    d.xz+=volume*(room-vec2(0.,front*opening));
    if(summer)d.y-=volume*.018*(1.-chest)*(.5+.5*sin(29.*p.x));
  }
  if(arm<.21&&y<.885){
    vec2 radial=vec2(p.x-sign(p.x)*(.11+.006*(1.-y)),p.z-.063+.046*smoothstep(.2,.52,y));
    radial.x*=smoothstep(.006,.059,x);
    float ankle=smoothstep(.13,.183,y);
    float taper=smoothstep(.197,.254,y);
    float folds=.0027*sin(99.*y-12.*p.z)+.0023*sin(79.*y+13.*x);
    float cut=vest?.009+.57*folds:summer?mix(-.005,.015+folds,taper):mix(-.006,.021+folds,taper);
    if(collection>=8)cut=collection==8?.012+.72*folds:.004+.009*taper+folds;
    float leg=ankle*(1.-smoothstep(.663,.856,y))*(1.-arm);
    d.xz+=radial*leg*cut/max(.052,length(radial));
  }
  return d;
}
`

// Knit diamonds, open camp shirt and brushed fleece are all dyed in
// rest space. Distance filtering keeps the woven checks from sparkling.
export const daywearCloth=/* glsl */`
bool vest=collection==5,summer=collection==6;
float y=p.y;
float rear=smoothstep(-.025,.061,p.z);
float front=1.-rear;
vec3 paper=vec3(.84,.808,.718),navy=vec3(.022,.053,.092);
vec3 fir=vec3(.024,.107,.072),ivy=vec3(.158,.294,.175);
vec3 poppy=vec3(.55,.081,.042),clay=vec3(.301,.037,.022);
vec3 fogBlue=vec3(.255,.374,.553),storm=vec3(.114,.187,.31);
float edge=texel*1.23+.00065;
float yarn=1.+dot(grain,vec4(.082,.144,.133,.085));
if(y<1.505){
  float hem=summer?1.179:collection>=8?.911:.933;
  float full=(collection>=8?smoothstep(.15,.37,arm):smoothstep(.20,.68,arm))*smoothstep(hem-.003,hem+.003,y)*(1.-smoothstep(1.28,1.368,y));
  float cover=max(cotton,full);
  if(cover>.001){
    float sleeveMix=smoothstep(.14,.63,arm);
    float weaveNoise=sin(746.*(p.x-.42*p.z))*(1.-smoothstep(.002,.006,texel));
    // The cut covers the folded edge and piping of the base T-shirt.
    relief*=1.-sleeveMix*(1.-smoothstep(.038,.11,abs(cuff)));
    float sleeveLine=abs(y-hem-.043+.085*p.z);
    float sleeveRib=sleeveMix*(1.-smoothstep(.002,.0035+edge,sleeveLine));
    vec3 dye;
    if(vest){
      vec3 shirt=vec3(.754,.824,.856);
      float neck=front*(y-1.288-1.85*x)+rear*(y-1.404-.386*x);
      float inset=max(arm-.155,neck*3.);
      float neckBand=1.-smoothstep(.016,.02+edge,abs(neck+.017));
      float border=1.-smoothstep(.001,.003+edge,abs(neck+.019));
      float waist=smoothstep(.955,.958+edge,y);
      float rib=max(1.-smoothstep(.993,1.+edge,y),neckBand);
      float knit=(1.-smoothstep(-.012,.011+edge,inset))*waist;
      // Alternate large intarsia diamonds and fine diagonal overchecks.
      vec2 q=vec2(p.x/.108,(y-1.16)/.128);
      vec2 cell=abs(fract(q+.5)-.5);
      float lozenge=cell.x+cell.y;
      float motif=1.-smoothstep(.418,.431+9.*texel,lozenge);
      float thread=1.-smoothstep(.009,.019+8.*texel,abs(lozenge-.5));
      float panel=smoothstep(.997,1.018,y)*(1.-smoothstep(1.298,1.315,y));
      float dark=mod(floor(q.x+.5)+floor(q.y+.5),2.);
      vec3 check=mix(fir,mix(ivy,vec3(.043,.18,.132),dark),motif);
      check=mix(check,vec3(.68,.619,.352),thread*.71*(1.-smoothstep(.0018,.007,texel)));
      vec3 body=mix(fir,check,panel);
      body=mix(body,fir*(.71+.064*weaveNoise),rib);
      body=mix(body,paper,max(border,1.-smoothstep(.0008,.0022+edge,abs(y-.977)))*.8);
      float placket=front*(1.-smoothstep(.001,.003+edge,abs(x-.012)));
      shirt*=1.-.27*sleeveRib-.137*placket;
      dye=mix(shirt,body,knit);
      relief+=cover*(.0019*knit+.00084*sleeveRib+.00025*weaveNoise*knit+.00072*neckBand);
      polish=.9;
    }else if(summer){
      float open=x-(.044+.075*(1.29-y));
      float gap=(1.-smoothstep(-edge,edge,open))*front*(1.-sleeveMix);
      float border=1.-smoothstep(.0009,.0021+edge,abs(open-.01));
      float rise=abs(fract((y+.028*p.x)*24.)-.5);
      float stripe=1.-smoothstep(.148,.159+21.*texel,rise);
      vec3 tee=mix(paper,navy,stripe*.93);
      float turnback=1.-smoothstep(.003,.048,y-hem);
      float shoulder=abs(y-1.355+.176*x);
      float seam=(1.-smoothstep(.0009,.0024+edge,shoulder))*rear;
      dye=mix(poppy,clay,turnback*sleeveMix*.78+.3*seam);
      dye*=1.+.036*weaveNoise-.23*(1.-smoothstep(.0,.012,abs(open)))*front;
      dye=mix(dye,tee,gap);
      dye=mix(dye,paper,.64*max(sleeveRib,border*front*(1.-sleeveMix)));
      float strap=abs(p.x-.081+.648*(1.401-y));
      float canvas=(1.-smoothstep(.015,.018+edge,strap))*(1.-sleeveMix)*(1.-layers.z);
      float welt=1.-smoothstep(.001,.0025+edge,abs(strap-.012));
      dye=mix(dye,mix(navy,vec3(.29,.285,.206),welt*.66),canvas);
      relief+=cover*(.0036*canvas+.0024*(1.-gap)+.0014*sleeveRib-.0012*seam);
      polish=.842;
    }else if(collection>=8){
      ${jacketCloth}
    }else{
      float band=max(1.-smoothstep(.985,.992,y),sleeveMix*(1.-smoothstep(.972,.978,y)));
      float kangaroo=max(abs(y-1.043)-.082,x+.57*max(0.,y-1.007)-.135);
      float pocket=(1.-smoothstep(-edge,edge,kangaroo))*front*(1.-sleeveMix);
      float seam=(1.-smoothstep(.001,.003+edge,abs(kangaroo)))*front*(1.-sleeveMix);
      // Stop the diagonal seam at the armhole instead of wrapping it
      // around the entire upper arm like a short-sleeved undershirt.
      float raglan=(1.-smoothstep(.001,.0035+edge,abs(x+.913*(y-1.412)-.105)))*
        smoothstep(1.275,1.317,y)*(1.-smoothstep(.195,.241,x));
      float tail=(1.-smoothstep(.929,.935,y))*(1.-sleeveMix);
      dye=mix(fogBlue,storm,band*.65);
      dye*=1.-.31*seam-.178*raglan-.079*pocket+.108*band*weaveNoise;
      // Twin ridges and a moon embroidered over the wearer's left chest.
      vec2 badge=vec2(p.x+.091,y-1.286);
      float rise=max(.012-.85*abs(badge.x-.006),.005-.8*abs(badge.x+.011));
      float hill=max(abs(badge.y-rise)-.00155,-.007-badge.y);
      float moon=length(badge-vec2(-.009,.013))-.004;
      float thread=front*(1.-smoothstep(-edge,edge,min(hill,moon)));
      dye=mix(dye,moon<0.?vec3(.939,.633,.263):paper,thread);
      relief+=thread*.0008;
      dye=mix(dye,paper,tail);
      float stitch=1.-smoothstep(.0006,.002+edge,abs(y-.977));
      dye+=vec3(.11,.13,.16)*stitch;
      relief+=cover*(.0036*pocket-.0012*seam-.00098*raglan+.00027*band*weaveNoise);
      polish=.948;
    }
    float light=mix(clamp(.97+(brightness-.86)*1.34,.69,1.085),.95,full);
    diffuseColor.rgb=mix(diffuseColor.rgb,dye*yarn*light,cover);
    cotton=cover;
  }
}
if(arm<.21&&y>.112&&y<.884){
  float outer=smoothstep(.115,.162,x);
  float side=abs(p.z-.04+.034*(y-.463));
  float line=1.-smoothstep(.001,.003+edge,side);
  float pleat=1.-smoothstep(.002,.009+edge,abs(x-.106));
  vec3 dye;
  if(vest){
    dye=vec3(.477,.376,.241)*(1.+.19*pleat*front-.21*line*outer);
    float hem=1.-smoothstep(.001,.003+edge,abs(y-.19));
    dye*=1.-.16*hem;
    relief+=.0017*pleat*front-.001*hem;
  }else if(summer){
    float cuffed=1.-smoothstep(.263,.268+edge,y);
    float fade=1.-smoothstep(.03,.166,abs(y-.51));
    dye=mix(vec3(.026,.077,.134),vec3(.145,.231,.29),cuffed);
    dye=mix(dye,vec3(.632,.364,.153),line*outer*.72);
    dye*=1.+.286*fade*front;
    float sock=1.-smoothstep(.205,.209+edge,y);
    dye=mix(dye,paper,sock);
    relief+=.002*cuffed+.001*line;
  }else if(collection>=8){
    float hem=1.-smoothstep(.001,.003+edge,abs(y-.178));
    dye=collection==8?vec3(.211,.269,.344)*(1.+.12*pleat*front-.25*outer*line):
      mix(vec3(.021,.025,.042),paper,outer*line*.71);
    dye*=1.-.19*hem;
    relief+=.0014*pleat*front-.001*hem+.0009*outer*line;
  }else{
    float ankle=1.-smoothstep(.205,.213,y);
    dye=mix(vec3(.085,.11,.071),vec3(.035,.047,.034),ankle);
    dye+=vec3(.034,.036,.026)*outer*line;
    relief+=.0013*line*outer;
  }
  diffuseColor.rgb=dye*yarn*clamp(.84+brightness*1.93,.84,1.18);
  cotton=1.;
}
if(y<=.112){
  float sole=1.-smoothstep(.024,.043,y);
  float lace=smoothstep(.124,.44,brightness)*(1.-smoothstep(-.031,.028,p.z));
  vec3 leather=vest?vec3(.095,.04,.019):summer?paper:fogBlue;
  vec3 tape=vest?vec3(.022,.014,.011):summer?navy:paper;
  if(collection>=8){leather=paper;tape=collection==8?vec3(.251,.257,.172):navy;}
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(leather*yarn,tape,lace),.86*(1.-sole));
  polish=vest?.45:.78;
}
`
