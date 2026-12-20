// SPDX-License-Identifier: MIT
import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping} from 'three'
import {drapeLight} from './drape'

/** A tiny tile sampled in bind coordinates. Independent channels for grain,
 * directional fibres, knitted loops and slow colour variation. Mip levels
 * remove individual threads before they can shimmer in the walk camera. */
export function fibres(){
  const n=128,tile=new Uint8Array(4*n*n),rows=new Int16Array(n*n)
  let state=0x91bda
  for(let i=0;i<tile.length;i+=4){
    state=(Math.imul(state,1664525)+1013904223)>>>0
    tile[i]=state>>>24
  }
  const noise=(x:number,y:number)=>tile[4*((x&127)+n*(y&127))]-127
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let fibre=0
    for(let j=-6;j<=6;j++)fibre+=noise(x,y+j)*(7-Math.abs(j))
    rows[x+n*y]=fibre
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=4*(x+n*y),fibre=rows[x+n*y]
    let cloud=0
    for(let i=-4;i<=4;i++)cloud+=rows[((x+i)&127)+n*y]*(5-Math.abs(i))
    const needle=Math.cos(Math.PI*x*.5+Math.sin(y*Math.PI*.25))
    const course=Math.cos(Math.PI*y*.5+Math.cos(x*Math.PI*.5))
    tile[k+1]=Math.max(0,Math.min(255,128+fibre*.036))
    tile[k+2]=128+Math.round(71*needle+40*course)
    tile[k+3]=Math.max(0,Math.min(255,128+cloud*.0031))
  }
  const map=new DataTexture(tile,n,n)
  map.wrapS=map.wrapT=RepeatWrapping
  map.magFilter=LinearFilter
  map.generateMipmaps=true
  map.minFilter=LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

// Source-space dimensions are measured on the 1.76 m CC0 body. Keep the
// collar and cuff profiles in rest space so the bindings deform with the skin.
export const clothSurface=`
float texel=clamp(max(length(dFdx(p)),length(dFdy(p))),.0001,.012);
vec4 grain=texture2D(fibreMap,vec2(p.x+.76*p.z,p.y-.12*p.z)*17.4)-.5;
float relief=0.;
float polish=.87;
float neckline=1.4457+.2047*p.z+.0259*x+3.3285*x*x+3.8876*p.z*p.z;
// A portrait is welded above the fabric. Hold this shoulder seam
// below the nape even for a deep posterior neck.
if(skinGain.x>0.){
  neckline+=.004+.006*smoothstep(.022,.078,x);
  // The 39-vertex weld is 62 mm wide per side. Curve the rib
  // around it instead of showing two skin wedges on the shoulder.
  float throatSide=min(x,.074);
  neckline=max(min(neckline,1.468+.7*x*x),1.443+7.2*throatSide*throatSide);
}
float collar=neckline-p.y;
float cuff=p.y-1.2074+.1283*x-1.0666*x*x;
float cotton=0.;
if(torso){
  // Replace the fringes of white that bleed into skin in the baked UVs.
  float neckMask=(1.-smoothstep(.092,.118,x))*smoothstep(1.399,1.423,p.y);
  float armMask=smoothstep(.32,.61,arm)*smoothstep(.14,.198,x);
  float atNeck=smoothstep(-.004-texel,-.003+texel,collar);
  float atSleeve=smoothstep(-.002-texel,-.001+texel,cuff);
  cotton=(1.-skin)*smoothstep(.011,.083,brightness);
  cotton=mix(cotton,atNeck,neckMask);
  cotton=mix(cotton,atSleeve,armMask);
}
`

export const tailoring=`
  float rib=1.-smoothstep(.013-texel,.015+texel,collar);
  float band=smoothstep(.32,.59,arm)*(1.-smoothstep(.024-texel,.025+texel,cuff));
  float welt=max(rib,band);
  float border=min(collar-.014,mix(1.,cuff-.024,smoothstep(.38,.5,arm)));
  float seam=1.-smoothstep(.00027,.0016+texel,abs(border));
  float piping=(1.-smoothstep(.001,.0016+texel,abs(cuff-.012)))*band;
  float trim=(1.-smoothstep(.0005,.0012+texel,abs(collar-.009)))*rib;
  float knit=(grain.b*.182+grain.g*.104+grain.r*.048);
  vec3 edgeTone=sport>.5?vec3(.010,.068,.057):vec3(.654,.558,.412);
  cloth=mix(cloth,edgeTone,welt);
  cloth=mix(cloth,sport>.5?vec3(.81,.52,.17):vec3(.92,.849,.665),
    clamp(piping+.36*trim,0.,1.));
  ${drapeLight}
  float tuck=1.-smoothstep(.0003,.0025+texel,abs(p.y-.907));
  float sideSeam=(1.-arm)*(1.-smoothstep(.0009,.002+texel,abs(p.z-.032)))*smoothstep(.119,.145,x);
  float occlusion=1.-.22*seam-.13*sideSeam-.19*tuck*(1.-arm)-.17*exp(-abs(collar+.002)*170.);
  float albedo=clamp(.91+(brightness-.90)*1.96,.70,1.09);
  albedo=mix(albedo,.92,welt);
  cloth*=albedo*occlusion*crease*(1.+knit+.099*grain.a);
  diffuseColor.rgb=mix(original,cloth,cotton);
  relief=cotton*(.00472*fold+.00115*welt-.00071*seam-.00047*tuck*(1.-arm)
    +.00014*grain.b+.00012*grain.a);
`

// Displace only the shading normal, in the current deformed tangent plane.
// Screen derivatives avoid a tangent buffer or a second skinned draw.
export const surfaceNormal=`
vec3 sx=dFdx(-vViewPosition);
vec3 sy=dFdy(-vViewPosition);
vec3 bx=cross(sy,normal),by=cross(normal,sx);
float det=dot(sx,bx);
vec3 slope=(dFdx(relief)*bx+dFdy(relief)*by)*sign(det)/max(abs(det),1.e-9);
float facing=smoothstep(.085,.51,dot(normal,normalize(vViewPosition)));
normal=normalize(normal-facing*slope*min(1.,(.168+.25*cotton)/max(.001,length(slope))));
`

// Local eye sockets and lips on the original mesh. The projection uses
// metric dimensions, so a turn of the head also turns the lids and iris.
export const complexion=`
if(p.y>1.512||arm>.47||p.y>1.405){
  float face=smoothstep(1.502,1.549,p.y);
  float bodySkin=(1.-cotton)*smoothstep(.038,.21,brightness);
  float wet=0.;
  if(p.y>1.512){
    float cheek=1.-smoothstep(.003,.037,length(vec2(x-.045,p.y-1.595)));
    float shadow=1.-smoothstep(.004,.026,length(vec2(x-.033,p.y-1.631)));
    float front=1.-smoothstep(-.071,-.034,p.z);
    diffuseColor.rgb*=1.-front*(vec3(.046,.149,.137)*cheek+vec3(.099,.124,.113)*shadow);
    float shave=(1.-smoothstep(1.523,1.574,p.y))*front;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.874,.91,.938),shave);
    float ear=smoothstep(.073,.085,x)*(1.-smoothstep(1.614,1.648,p.y));
    diffuseColor.rgb*=1.-ear*vec3(.01,.102,.113);
    if(p.z<-.064){
      float orbital=1.-smoothstep(.003,.015,abs(p.y-1.635));
      float socket=orbital*smoothstep(.009,.021,x)*(1.-smoothstep(.043,.062,x));
      diffuseColor.rgb*=1.-socket*vec3(.131,.168,.151);
      float brow=(1.-smoothstep(.007,.012,abs(p.y-1.6457-.003*(x-.033)*29.)))
        *smoothstep(.009,.02,x)*(1.-smoothstep(.051,.067,x));
      // Individual brow fibres run up at the bridge and out at the tail.
      float u=clamp((x-.012)/.048,0.,1.);
      float hair=.48*grain.r+.27*grain.g+.25*grain.a;
      float comb=texture2D(fibreMap,vec2(x-(.31+2.46*u)*(p.y-1.645),p.y)*17.4).g-.5;
      float tuft=(1.-smoothstep(.01,.22,brightness))*brow;
      vec3 hairTint=vec3(.057,.031,.019)*(1.+1.62*comb+.64*hair);
      diffuseColor.rgb=mix(diffuseColor.rgb,hairTint,tuft*.83);
      float tail=smoothstep(.035,.06,x);
      float root=1.-smoothstep(.011,.026,x);
      float edgeB=abs(p.y-1.6425-.0045*sin(u*2.782)+.0016*tail);
      float fade=smoothstep(.0027-.0017*tail,.0064-.0024*tail,edgeB+.0027*comb);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.462,.253,.171),tuft*clamp(.14*tail+.096*root+.84*fade,0.,.96));
      relief+=tuft*(.00027*comb+.000093*hair);
      float nose=1.-smoothstep(.004,.016,length(vec2(x-.011,p.y-1.583)));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.92,.985,.941),nose);
      float bridge=(1.-smoothstep(.0007,.008,x))*smoothstep(1.582,1.598,p.y)*
        (1.-smoothstep(1.612,1.632,p.y));
      float lipRoot=(1.-smoothstep(.0008,.006,abs(p.y-1.573)))*(1.-smoothstep(.005,.009,x));
      float cleft=lipRoot*(1.-smoothstep(.0,.004,x));
      float philtrum=lipRoot*(1.-smoothstep(.0003,.0036,abs(x-.0036+.092*(p.y-1.574))));
      diffuseColor.rgb*=1.+bridge*.083-.058*cleft+.039*philtrum;
      relief+=.00061*bridge+.00019*philtrum-.00022*cleft;
      // Keep the existing lip line. Restore the cut between the raised
      // lower lip and the shadow below without painting over the scan.
      float lip=1.-smoothstep(.016,.028,x);
      float groove=p.y-1.56155-.00164*smoothstep(.003,.024,x)+.00031*sin(p.x*91.);
      float edge=1.-smoothstep(.0005,.0016+texel*.5,abs(groove));
      float lower=1.-smoothstep(.001,.006,abs(groove+.0046));
      float upper=1.-smoothstep(.0013,.0047,abs(groove-.0023-.0013*sin(x*267.)));
      float corners=1.-smoothstep(.0006,.0046,length(vec2(x-.021,groove)));
      diffuseColor.rgb*=1.-lip*(edge*.31+upper*vec3(.039,.16,.107)+lower*vec3(.02,.136,.107)+corners*.163);
      relief+=lip*(.00094*lower+.00055*upper-.00079*edge-.00058*corners);
      wet=lip*max(lower,upper);
    }
  }
  float shade=arm>.49?1.-smoothstep(.009,.073,abs(cuff)):1.-smoothstep(1.462,1.548,p.y);
  // Separate the skin grain from the knit tile. The red channel
  // holds pores and the alpha channel carries softer tonal variation.
  float soft=bodySkin*(.68+.32*face);
  vec4 pores=texture2D(fibreMap,vec2(p.x+.683*p.y,p.y-.521*p.z)*7.16)-.5;
  float tint=.12*pores.a+.087*grain.a;
  diffuseColor.rgb*=mix(vec3(1.),vec3(.935,.896,.818)*
    (1.+.031*pores.r+tint*vec3(.35,1.,1.18)-.128*shade),soft);
  relief+=bodySkin*(.000039*pores.r+.00009*pores.a);
  if(p.y<1.606&&arm<.14&&bodySkin>.01){
    // Sternomastoid insertion below the ear and the shallow channel
    // between the extensor muscles. Skin shading follows head rotation.
    float nape=smoothstep(.045,.081,p.z);
    float pull=x-.017-.257*(p.y-1.493);
    float tendon=1.-smoothstep(.003,.017,abs(pull));
    float spine=1.-smoothstep(.003,.015,abs(x-.0008));
    float sternum=1.-smoothstep(.004,.019,abs(p.z+.034-.77*(p.y-1.478)));
    float side=smoothstep(.039,.063,x);
    float neck=bodySkin*smoothstep(1.451,1.482,p.y)*(1.-smoothstep(1.551,1.604,p.y));
    float shape=nape*(.51*tendon-.62*spine)+.64*side*sternum;
    relief+=neck*.0027*shape;
    diffuseColor.rgb*=1.+neck*(shape*.116-.093*nape*smoothstep(1.506,1.572,p.y));
  }
  polish=mix(polish,.65-.055*face-.141*wet+.066*grain.a,bodySkin);
}
if(p.z<-.063&&abs(x-.033)<.022&&abs(p.y-1.629)<.013){
  float side=sign(p.x);
  float u=(x-.0332)/.0147;
  float y=(p.y-1.6291-.00057*u);
  float envelope=max(0.,1.-u*u);
  float lower=-.00414*envelope*(1.+.13*u)+.0024*gaze.y;
  float upper=mix((.0045+.00014*side)*envelope*(1.-.179*u)+.0042*gaze.y,lower,gaze.z);
  float blur=clamp(texel*.58,.00036,.0028);
  float lid=smoothstep(-blur,blur,min(y-lower,upper-y))*smoothstep(.0,.095,envelope)*(1.-smoothstep(.85,1.,gaze.z));
  float mask=1.-smoothstep(.87,1.16,abs(u));
  float lash=(1.-smoothstep(.00019,.00084+blur,abs(y-upper-.00021)))*mask;
  float tear=(1.-smoothstep(.00012,.00078+blur,abs(y-lower)))*mask;
  float fold=(1.-smoothstep(.00027,.00103+blur,abs(y-upper-.0028*envelope-.0005)))*envelope;
  float lowerFold=(1.-smoothstep(.0004,.00128+blur,abs(y-lower+.00262*envelope+.0006)))*envelope;
  float lowerLid=(1.-smoothstep(.0006,.0021+blur,abs(y-lower+.0012)))*envelope;
  float upperLid=(1.-smoothstep(.0006,.0018+blur,abs(y-upper-.00161)))*envelope;
  float inner=(1.-smoothstep(.0004,.00234+blur,length(vec2((u+.859)*.014,y+.00081))));
  vec3 base=diffuseColor.rgb;
  vec3 flesh=vec3(.499,.273,.189)*(1.+.051*u-18.*y);
  base=mix(base,flesh,.78*mask*(1.-smoothstep(.004,.008,abs(y))));
  base*=1.-fold*.209-.054*lowerFold+.062*upperLid+.157*lowerLid;
  base=mix(base,vec3(.485,.199,.134),tear*.42);
  vec2 iris=vec2((x-.0332)+side*.0125*gaze.x,y-.00084-.0105*gaze.y);
  float r=length(iris);
  float tone=clamp(.62-iris.y/.0106,0.,1.);
  vec3 white=vec3(.628,.581,.553)*(.46+.54*envelope);
  vec3 brown=mix(vec3(.034,.014,.009),vec3(.182,.086,.043),tone);
  brown*=1.+.22*grain.r+.28*grain.g;
  brown=mix(vec3(.006,.003,.003),brown,smoothstep(.00205,.0028,r));
  brown*=1.-.75*smoothstep(.00408,.00524,r);
  vec3 eye=mix(white,brown,1.-smoothstep(.00537-blur,.00537+blur,r));
  eye=mix(eye,vec3(.324,.124,.083),inner*.91);
  eye*=.394+.63*smoothstep(-.0005,.0054,upper-y);
  eye+=vec3(.81,.88,.973)*(1.-smoothstep(.00029,.00101+.42*blur,length(iris-vec2(-.00143*side,.00139))));
  eye+=vec3(.214,.193,.172)*(1.-smoothstep(.00012,.0005+.23*blur,length(iris-vec2(.00165*side,-.0024))));
  diffuseColor.rgb=mix(base,eye,lid)*(1.-.74*lash);
  relief+=.00034*tear+.00058*lash-.0004*fold+lid*.00053*envelope+.00028*lowerLid+.00065*upperLid-.00012*lowerFold;
  polish=mix(polish,.32,lid);
}
`

export const combedHair=`
if(p.y>1.546&&(p.z>.011||x>.064||p.y>1.666)){
  float extent=max(smoothstep(1.673,1.695,p.y),smoothstep(-.047,.013,p.z));
  float hair=extent*(1.-smoothstep(.035,.134,brightness));
  float crown=smoothstep(1.668,1.719,p.y);
  float fade=(1.-smoothstep(1.56,1.659,p.y))*(.41+.59*smoothstep(.05,.083,x));
  // Opposing flows meet near a part. The taper runs down behind the
  // ears while a longer lock sweeps from the part over the crown.
  float lateral=p.x-.37*p.z;
  float part=lateral+.039-.79*(p.y-1.744);
  float sweep=p.z-.7*(p.y-1.719)+.18*lateral+3.3*lateral*lateral;
  float fringe=(p.y-1.658)+.26*p.z+.11*p.x+.28*abs(part);
  float arc=atan(p.x,p.z)*.092+(p.y-1.625)*.43;
  float flow=mix(fringe,sweep,smoothstep(-.091,-.017,p.z));
  vec2 upright=vec2(arc*3.2,p.y*1.61);
  vec2 swept=vec2(flow*3.9,p.x*1.41);
  vec4 shortLocks=texture2D(fibreMap,upright)-.5;
  vec4 locks=texture2D(fibreMap,swept)-.5;
  vec4 fibre=mix(shortLocks,locks,crown);
  float streak=dot(fibre,vec4(.20,.84,0.,.49));
  float line=(1.-smoothstep(.001,.005,abs(part)))*crown;
  float strand=clamp(1.+streak*1.24+.16*grain.r-.53*line,.46,1.77);
  vec3 dark=vec3(.021,.016,.014)+.35*original;
  vec3 colour=mix(dark,vec3(.068,.046,.037),fade);
  diffuseColor.rgb=mix(diffuseColor.rgb,colour*strand,hair);
  polish=mix(polish,.636+.126*fade-.109*fibre.g,hair);
  relief+=hair*(.00042*fibre.a+.00047*fibre.g-.00048*line+.000078*grain.r);
  if(p.z>.022&&p.y<1.632){
    // Taper the scanned hard edge behind the ears. A low centre, two
    // curved corners and a little visible skin between small strands.
    float mask=smoothstep(.023,.065,p.z)*(1.-smoothstep(1.601,1.63,p.y));
    float temple=max(0.,x-.026);
    float contour=1.558+.121*temple+13.*temple*temple
      +.0012*sin(141.*p.x)+.0022*sin(p.x*59.+.38);
    float offset=p.y-contour+.0042*shortLocks.g+.0023*grain.r;
    float cut=smoothstep(-.006+texel*.22,.037,offset);
    float roots=smoothstep(.004,.039,offset);
    vec3 skinNape=vec3(.56,.324,.237)*(1.+.12*grain.a+.05*grain.r);
    vec3 shortCut=mix(skinNape,vec3(.134,.075,.056)*(1.+.66*streak),cut);
    shortCut=mix(shortCut,dark*(1.+.92*streak),roots);
    float base=mask*smoothstep(-.009,-.003,offset);
    diffuseColor.rgb=mix(diffuseColor.rgb,shortCut,base);
    relief+=base*cut*.00041*streak;
    polish=mix(polish,.765,base);
  }
  // The sharply folded hairline on the scan is almost tangent to a
  // frontal view. Keep it matte to avoid sparkling along that edge.
  float root=(1.-smoothstep(-.087,-.053,p.z))*(1.-smoothstep(1.703,1.721,p.y))*smoothstep(1.666,1.684,p.y);
  relief*=1.-root;
  polish=mix(polish,.91,root);
}
`

// Use the final coverage of shirt, sleeve extensions, gloves and collar.
// Bind coordinates stay attached to the wearer through riding and gestures.
export const exposedSkin=`
if(skinGain.r>=0. && cotton<.995){
  bool limb=arm>.47 && p.y<1.298 && cuff<.002;
  bool throat=x<.114 && p.y>1.405 && p.y<1.512 && collar<.002;
  if(limb||throat){
    // Taper only above the incoming portrait seam, below the Mint jaw.
    float amount=(1.-cotton)*(1.-nailTip)*(1.-smoothstep(1.475,1.512,p.y));
    diffuseColor.rgb*=mix(vec3(1.),skinGain,amount);
    if(throat){
      // The cut follows a triangulated bind boundary. Fade grain before
      // that edge and meet the unlit skin colour of the incoming head.
      float fade=smoothstep(1.431,1.468,p.y)*(1.-cotton);
      diffuseColor.rgb=mix(diffuseColor.rgb,skinGain*vec3(.701102,.417885,.341914),fade);
      polish=mix(polish,.81,fade);
      relief*=1.-fade;
    }
  }
}
`

export const workDetail=`
float nailTip=0.;
if(arm>.69&&p.y<.929&&x>.234){
  // Follow the split pads, measuring each nail in a tangent frame
  // at the back of its last joint, away from the palmar surface.
  float ray=p.z+.069*(p.y-.752);
  float tip=1.-smoothstep(.792,.817,p.y);
  float finger=tip*smoothstep(.252,.278,x);
  float valley=min(abs(ray-.006),min(abs(ray-.0335),abs(ray-.056)));
  float narrow=(1.-smoothstep(.00041,.00157+texel*.62,valley))*finger;
  float wide=(1.-smoothstep(.0012,.0054+texel*.66,valley))*finger;
  vec3 plate=ray<.006?vec3(.283,.744,-.0036):ray<.0335?vec3(.285,.74,.021):
    ray<.056?vec3(.286,.747,.044):vec3(.294,.772,.066);
  float little=step(.056,ray);
  vec2 d=vec2(x,p.y)-plate.xy;
  vec2 q=vec2(ray-plate.z,dot(d,vec2(.703,.711)));
  float top=smoothstep(-.005,-.002,dot(d,vec2(.711,-.703)));
  bool thumb=p.z<-.011&&x<.281&&p.y>.781;
  if(thumb){
    q=vec2(x-.257-.279*(p.y-.806),p.y-.806);
    top=1.-smoothstep(-.024,-.018,p.z);
  }
  vec2 rect=abs(q)-vec2(.00272-.00131*little,.0038-.00097*little);
  float edge=length(max(rect,0.))-.0041;
  float aa=clamp(.62*texel,.00032,.0027);
  float nail=(1.-smoothstep(-aa,aa,edge))*top;
  float rim=(1.-smoothstep(.00012,.0012+aa,abs(edge)))*top;
  float white=(1.-smoothstep(-.00686+little*.001-aa,-.00593+little*.001+aa,q.y-38.*q.x*q.x));
  nailTip=nail*(.19+.66*white);
  float jointY=p.y-(thumb?.806:plate.y)+.236*abs(q.x);
  float joint=min(abs(jointY-.021),abs(jointY-.046+.009*little));
  float crease=(1.-smoothstep(.00044,.0019+aa,joint))*top*(1.-smoothstep(.005,.009,abs(q.x)));
  float knob=1.-smoothstep(.002,.012,abs(jointY-.045+.009*little));
  float metacarpal=ray-.021-.107*(p.y-.819)+.00179*sin(p.y*69.+p.z*157.);
  float spread=1.-3.38*(p.y-.819);
  float rayIndex=clamp(floor(metacarpal/(.023*spread)+.5),-1.,2.);
  float tendon=1.-smoothstep(.00064,.0068,abs(metacarpal-.023*spread*rayIndex));
  float dorsal=smoothstep(.292,.319,x)*smoothstep(.79,.822,p.y)*(1.-smoothstep(.848,.912,p.y));
  float ridges=(1.-smoothstep(.00018,.0009+aa,abs(joint-.00235)))*top*
    (1.-smoothstep(.0032,.008,abs(q.x)+.00086*grain.a));
  diffuseColor.rgb*=1.-.224*narrow-.18*wide-.18*crease-.113*ridges-.165*rim;
  float knuckle=mix(dorsal,1.,smoothstep(-.016,.001,p.z))*(1.-smoothstep(.003,.019,abs(p.y-.821)));
  diffuseColor.rgb*=1.-(.056*tip+.054*knob+.066*knuckle)*vec3(.021,.91,1.);
  float pad=(1.-top)*tip*(1.-wide);
  diffuseColor.rgb*=1.+.117*dorsal*(tendon-.4)+.129*grain.a*knob+pad*vec3(.075,.011,-.015);
  // The nail bed inherits skin tone through the translucent plate.
  // A shallow crown and narrow free edge give the nail its own highlight.
  float crown=1.-smoothstep(0.,.0069-.0014*little,abs(q.x));
  float moon=smoothstep(.0045,.0069,q.y-117.*q.x*q.x);
  vec3 bed=mix(diffuseColor.rgb*vec3(1.14,.96,1.08),vec3(.755,.415,.391),.56);
  bed+=vec3(.084,.094,.093)*moon+.044*crown;
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(bed,vec3(.902,.754,.648),white),.86*nail);
  relief+=(.00044+.00063*crown)*nail-.00028*rim-.00089*narrow-.00059*wide
    -.00048*crease-.00018*ridges+.00107*dorsal*tendon;
  polish-=.253*nail+.058*dorsal;
}
if(arm<.18&&p.y<.873&&p.y>.113){
  float outseam=smoothstep(.112,.158,x);
  float side=abs(p.z-.032-.009*sin(p.y*18.));
  float seam=(1.-smoothstep(.0005,.0026+texel,abs(side-.0031)))*outseam;
  float edge=1.-smoothstep(.001,.0035+texel,abs(p.y-.157));
  float shade=.81+.21*smoothstep(.126,.155,p.y);
  vec3 denim=original*1.64+vec3(.0079,.0152,.023);
  diffuseColor.rgb=denim*shade*(1.+.27*grain.b+.22*grain.a+.16*grain.g-.15*seam-.16*edge);
  relief=.000107*grain.b+.000094*grain.a-.00052*seam-.00037*edge;
  polish=.882;
}
if(p.y<.116){
  float rubber=1.-smoothstep(.026,.052,p.y);
  float rim=1.-smoothstep(.00026,.0014+texel,abs(p.y-.025));
  float canvas=(1.-rubber)*(1.-smoothstep(.06,.36,brightness));
  diffuseColor.rgb*=1.-.172*rim;
  diffuseColor.rgb+=canvas*vec3(.010,.014,.018);
  diffuseColor.rgb*=1.+canvas*(.156*grain.b+.076*grain.g);
  relief+=.00014*canvas*grain.b-.00061*rim;
  polish=.73+.14*canvas;
}
`
