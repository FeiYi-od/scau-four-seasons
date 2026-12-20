// SPDX-License-Identifier: MIT

// Shared by the beauty and shadow shaders. Stretch in the original fabric
// plane, not along split UV normals, to avoid opening gaps at the seams.
// layers.x = court, layers.y = trail, layers.z = belay harness.
export const cutPattern=`
uniform vec3 layers;
uniform float pocketOpen;
vec3 overlayer(vec3 p,float arm){
  float x=abs(p.x);
  vec3 delta=vec3(0.);
  if(p.y>1.482){
    // Relax the lip corners, soften the underside of the jaw and let
    // the throat narrow before it widens into the shoulder girdle.
    float front=1.-smoothstep(-.091,-.06,p.z);
    float lift=1.-smoothstep(.003,.021,abs(p.y-1.562));
    float corner=smoothstep(.004,.022,x)*(1.-smoothstep(.023,.04,x));
    delta.y+=front*lift*corner*.00186;
    float throat=smoothstep(1.482,1.517,p.y)*(1.-smoothstep(1.543,1.598,p.y));
    delta.x-=.057*throat*p.x*smoothstep(-.076,.008,p.z);
    return delta;
  }
  if(arm>.05&&p.y>.896&&p.y<1.37){
    // Lower forearm, the elbow and the folded sleeve at the wrist.
    float fore=clamp((p.y-.905)/.20,0.,1.);
    vec2 centre=vec2(sign(p.x)*(.292-.041*fore-.204*max(0.,p.y-1.105)),.026+.049*fore);
    vec2 radial=p.xz-centre;
    float v=p.y+.13*p.z;
    float wrinkled=.0026*sin(v*127.)+.0017*sin(75.*v+.211);
    float cuff=smoothstep(.911,.929,p.y);
    float roll=(1.-smoothstep(1.174,1.257,p.y))*cuff;
    float d=mix(.0061,.0134,layers.y)+wrinkled;
    delta.xz+=arm*roll*max(layers.y,layers.z)*radial*d/max(.031,length(radial));
  }
  if(arm<.95&&p.y>.887&&p.y<1.452){
    float body=(1.-arm)*smoothstep(.887,.96,p.y)*(1.-smoothstep(1.366,1.452,p.y));
    delta.xz+=body*vec2(p.x,p.z-.023)*(.054*layers.y-.031*layers.z*(1.-layers.y));
  }
  if(arm<.18&&p.y>.132&&p.y<.892){
    float seat=1.-smoothstep(.686,.86,p.y);
    vec2 axis=vec2(p.x-sign(p.x)*.107,p.z-.04);
    vec2 radial=axis/max(.053,length(axis));
    // The gathered shell ends above the knee. Its tights continue into
    // the shoe. A trail trouser instead has room over the entire calf.
    float shorts=smoothstep(.561,.587,p.y-.033*p.z);
    float race=layers.x*(mix(-.014,.012,shorts)+.007*(1.-smoothstep(.586,.635,p.y))*shorts);
    float cut=race+layers.y*(.0075+.002*cos(69.*p.y+3.*p.z));
    if(x>.123&&p.y>.64){
      float v=p.y-.839-.31*(p.z-.018);
      float opening=(1.-smoothstep(.043,.082,abs(p.z-.01)))*smoothstep(.126,.177,x);
      float lip=smoothstep(-.095,-.016,v)*(1.-smoothstep(-.006,.006,v));
      float volume=smoothstep(-.18,-.118,v)*(1.-smoothstep(-.033,.032,v));
      float draw=p.x<0.?pocketOpen:0.;
      delta.x+=sign(p.x)*opening*(.003*volume+lip*(.004+.011*draw));
      delta.y-=.007*lip*opening*draw;
    }
    radial.x*=smoothstep(.001,.046,x);
    delta.xz+=radial*cut*seat*smoothstep(.132,.179,p.y);
  }
  return delta;
}
`

export const technicalCloth=`
if(max(layers.y,layers.z)>.5||layers.x>.5){
  vec3 chalk=vec3(.832,.817,.69),carbon=vec3(.0085,.022,.036);
  vec3 deep=vec3(.006,.098,.114),lagoon=vec3(.01,.384,.366);
  vec3 citrus=vec3(.974,.216,.018);
  bool alpine=layers.z>.5;
  bool wind=layers.y>.5;
  bool race=layers.x>.5;
  float textureK=1.+.16*grain.b+.12*grain.g+.14*grain.a;
  if((wind||alpine)&&p.y<1.51){
    float sleeveSide=smoothstep(.38,.72,arm);
    float forearm=smoothstep(.017,.24,arm)*(1.-smoothstep(1.272,1.325,p.y))*smoothstep(.897,.906,p.y);
    float cover=max(cotton,forearm);
    if(cover>.001){
      float fold=dot(grain,vec4(.084,.103,.193,.124));
      float shade=mix(clamp(.91+(brightness-.90)*1.68,.71,1.12),.91,forearm);
      float side=smoothstep(.106,.138,x)*(1.-sleeveSide);
      float dash=p.y-1.31-.072*p.x-.447*abs(p.z-.028)+.177*x;
      // A brushed flight jersey, a light court shell or a storm jacket.
      vec3 field=wind?vec3(.652,.092,.024):race?chalk:lagoon;
      vec3 stripe=wind?vec3(.113,.032,.028):race?lagoon:deep;
      vec3 panel=wind?vec3(.938,.555,.214):chalk;
      if(alpine&&wind){field=deep;stripe=carbon;panel=lagoon;}
      vec3 base=mix(field,stripe,side);
      float flank=x+.225*(p.y-1.147)-.154;
      float slash=smoothstep(-.007,.004,flank)*smoothstep(1.013,1.107,p.y)*(1.-sleeveSide);
      base=mix(base,stripe,slash);
      float cut=smoothstep(-.005,.005,dash);
      base=mix(base,panel,cut);
      float welt=1.-smoothstep(.0018,.0034+texel,abs(dash+.012));
      base=mix(base,alpine?citrus:chalk,welt);
      float sleeveZone=1.-smoothstep(1.139,1.219,p.y+.171*(p.z-.054));
      base=mix(base,stripe,forearm*sleeveZone);
      float edge=1.-smoothstep(.005,.009+texel,abs(p.y-1.151+.196*p.z));
      base=mix(base,wind?chalk:citrus,edge*forearm);
      float zip=smoothstep(.021,.073,-p.z)*(1.-smoothstep(.002,.006+texel,x))*(1.-sleeveSide);
      float tooth=1.-smoothstep(.0004,.001+texel,x);
      base=mix(base,mix(carbon,chalk,.42*tooth),zip);
      float hem=(1.-smoothstep(.911,.919,p.y))*(1.-sleeveSide);
      float cuffBand=(1.-smoothstep(.93,.937,p.y))*sleeveSide;
      base=mix(base,carbon,max(hem,cuffBand));
      // Zip pockets are mirrored about a centre seam on the front only.
      float pocket=abs(x-.101-.35*(p.y-1.052));
      float opening=(1.-smoothstep(.053,.056,abs(p.y-1.032)))*(1.-sleeveSide)*smoothstep(.017,.05,-p.z);
      float piping=(1.-smoothstep(.002,.005+texel,pocket))*opening;
      base=mix(base,carbon,piping);
      float pull=opening*(1.-smoothstep(.005,.008+texel,pocket))*smoothstep(1.06,1.071,p.y);
      base=mix(base,wind?chalk:citrus,pull);
      // The webbing shares the shirt's strain and sleeve weights. A rigid
      // belt along this curve would lift off when reaching above the head.
      float high=smoothstep(1.268,1.443,p.y);
      float low=1.-smoothstep(.961,1.228,p.y);
      float sling=abs(p.x+.621*(p.y-1.246));
      float harness=abs(x-.084-.027*high-.049*low);
      float line=alpine?harness:sling;
      float tape=(1.-smoothstep(.015,.019+texel,line))*(1.-smoothstep(.063,.582,arm));
      tape*=smoothstep(alpine?.916:.964,alpine?.964:1.052,p.y);
      float binding=1.-smoothstep(.0005,.0021+texel,abs(line-.012));
      vec3 belt=alpine?vec3(.014,.034,.047):vec3(.053,.037,.024);
      float weaveK=.25*grain.b+.11*grain.g;
      vec3 edging=mix(belt,alpine?chalk:vec3(.526,.345,.169),.41*binding);
      base=mix(base,edging*(1.+weaveK),tape);
      float trim=1.-smoothstep(.001,.004+texel,abs(line-.021));
      base*=1.-trim*.147*(1.-sleeveSide);
      if(alpine&&p.x<0.&&arm>.6){
        float strap=smoothstep(.928,.932,p.y)*(1.-smoothstep(.977,.981,p.y));
        float stripe=1.-smoothstep(.003,.006+texel,abs(p.y-.965));
        base=mix(base,mix(carbon,lagoon,stripe),strap);
      }
      vec3 warp=drapeAt(p,arm);
      float weave=(1.+fold)*(.954+.052*warp.x);
      diffuseColor.rgb=mix(diffuseColor.rgb,base*shade*weave,cover);
      polish=mix(polish,.673,cover);
      relief+=cover*(.0012*zip+.00062*welt-.00076*piping+.00031*grain.b+.0019*tape-.00084*trim);
      cotton=cover;
    }
    if(alpine&&arm>.6&&p.y<.91){
      // Full palm, open fingertips. Preserve the scanned finger ridges.
      float glove=smoothstep(.787,.797,p.y+.08*p.z);
      float pad=smoothstep(.292,.321,x)*smoothstep(.8,.823,p.y)*(1.-smoothstep(.857,.881,p.y));
      vec3 fabric=mix(carbon,deep,pad);
      float loop=1.-smoothstep(.003,.006+texel,abs(p.y-.853+.19*p.z));
      fabric=mix(fabric,citrus,loop*pad);
      diffuseColor.rgb=mix(diffuseColor.rgb,fabric*textureK,glove);
      relief+=.0011*glove*pad;
      cotton=max(cotton,glove);
    }
  }
  if(arm<.18&&p.y<.875&&p.y>.112){
    vec3 pants=wind?vec3(.121,.123,.081):carbon;
    if(alpine&&wind)pants=vec3(.047,.069,.073);
    float trim=abs(p.z-.048-.038*(p.y-.45));
    float outer=smoothstep(.125,.175,x);
    float stripe=outer*(1.-smoothstep(.004,.008+texel,trim));
    float shorts=1.;
    if(race){
      float k=p.y-.033*p.z;
      shorts=smoothstep(.568,.573,k);
      pants=mix(vec3(.014,.026,.039),alpine?deep:vec3(.012,.079,.071),shorts);
      float rim=1.-smoothstep(.002,.004+texel,abs(k-.584));
      pants=mix(pants,chalk,rim*shorts);
      float sock=1.-smoothstep(.228,.232,p.y);
      pants=mix(pants,chalk,sock);
      float rib=1.-smoothstep(.003,.005+texel,abs(p.y-.207));
      pants=mix(pants,alpine?lagoon:deep,rib*sock);
    }
    float shine=clamp(.839+brightness*2.1,.801,1.21);
    pants=mix(pants,alpine?citrus:race?chalk:carbon,stripe*shorts*.91);
    if(alpine){
      float cuff=abs(abs(p.y-.496)-.053);
      float strap=1.-smoothstep(.012,.016+texel,cuff);
      pants=mix(pants,vec3(.019,.043,.057),strap);
      relief+=.001*strap;
    }
    diffuseColor.rgb=pants*textureK*shine;
    relief+=.00052*stripe;
    cotton=1.;
  }
  if(p.y<.113){
    float tab=smoothstep(.067,.088,p.z)*(1.-smoothstep(.008,.012+texel,abs(x-.111)));
    float shell=smoothstep(.03,.046,p.y)*(1.-smoothstep(.105,.116,p.y));
    float lace=smoothstep(.1,.46,brightness)*(1.-smoothstep(-.056,.002,p.z));
    float side=smoothstep(.016,.075,x-.119);
    float slash=1.-smoothstep(.003,.008+texel,abs(p.y-.066-.23*p.z));
    vec3 stripe=alpine?citrus:race?vec3(.942,.727,.391):vec3(.727,.243,.05);
    vec3 boot=wind?vec3(.079,.072,.049):alpine?deep:vec3(.021,.112,.084);
    diffuseColor.rgb=mix(diffuseColor.rgb,boot*textureK,shell*.55);
    diffuseColor.rgb=mix(diffuseColor.rgb,stripe,shell*max(max(tab,lace),slash*side));
  }
}
`
