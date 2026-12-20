// SPDX-License-Identifier: MIT
// All distances are metres in the rest garment. Deformation, seam placement
// and the light response remain attached to the same points through a turn.

export const shoulderField=/* glsl */`
uniform vec3 scapula;
vec4 backYoke(vec3 p,float sleeve){
  float x=abs(p.x);
  float side=smoothstep(-.063,.063,p.x);
  float reach=mix(scapula.y,scapula.z,side);
  float back=smoothstep(.081,.145,p.z)*(1.-smoothstep(.23,.82,sleeve))
    *smoothstep(1.097,1.164,p.y)*(1.-smoothstep(1.388,1.476,p.y));
  float y=p.y-.024*reach-.014*strain.w*(side-.5);
  vec2 local=vec2(x-.096-.59*(y-1.298)-.023*reach,y-1.298);
  float blade=1.-smoothstep(.021,.094,length(local*vec2(1.28,.87)));
  float groove=(1.-smoothstep(.004,.039,x))*smoothstep(1.102,1.29,y)*(1.-smoothstep(1.328,1.43,y));
  float pull=y-1.166-.77*(x-.104)+2.9*(x-.104)*(x-.104);
  float wall=smoothstep(.027,.124,x)*(1.-smoothstep(.15,.196,x));
  float pinch=wall*(.78*rollAt(pull/.014)+.44*rollAt((pull+.046-.26*(x-.095))/.017));
  float yoke=y-1.391+.61*(x-.075);
  float tension=wall*(.81-.32*reach)*rollAt(yoke/.016);
  return vec4(blade,groove,pinch,tension)*back;
}
`

export const shirtCut=/* glsl */`
if(position.y>1.088&&position.y<1.48){
  float x=abs(position.x);
  vec4 panels=backYoke(position,sleeve);
  float rise=dot(panels,vec4(.0069,-.0037,.0022,.00184));
  float chest=(1.-smoothstep(.12,.186,x))*(1.-smoothstep(.057,.175,abs(position.y-1.269)));
  float inhale=chest*scapula.x;
  transformed.z+=rise+mix(-.0045,.00163,smoothstep(-.022,.073,position.z))*inhale;
  transformed.x+=.019*position.x*inhale;
  float neck=1.4457+.2047*position.z+.0259*x+3.3285*x*x+3.8876*position.z*position.z-position.y;
  float rim=1.-smoothstep(.003,.015,abs(neck-.008));
  transformed.xz+=rim*.023*(1.-smoothstep(-.023,.023,position.z))*vec2(position.x,position.z-.021);
}
`

export const jersey=/* glsl */`
if(p.y>1.096&&cotton>.01){
  vec4 panels=backYoke(p,arm);
  float shape=dot(panels,vec4(.046,-.071,.071,.061));
  diffuseColor.rgb*=1.+cotton*shape;
  relief+=cotton*dot(panels,vec4(.0022,-.0014,.0028,.0024));
  // Set-in shoulder seam, two parallel rows of stitching and a stretch
  // binding below the neck. The tiny thread contrast fades before aliasing.
  float seamX=x-.072+.612*(p.y-1.455)-1.42*(p.y-1.361)*(p.y-1.361);
  float shoulder=smoothstep(1.187,1.262,p.y)*(1.-smoothstep(1.439,1.481,p.y));
  float ridge=shoulder*(1.-smoothstep(.00068,.00236+texel,abs(seamX)));
  float thread=shoulder*(1.-smoothstep(.00025,.00098+texel*.78,abs(abs(seamX)-.0028)));
  float border=1.-smoothstep(.00042,.0013+texel*.72,abs(collar-.018));
  float ribRow=1.-smoothstep(.00024,.00112+texel*.78,abs(collar-.022));
  float fleck=1.-smoothstep(.0013,.0036,texel);
  float shortStitch=.74+fleck*.26*sin(1122.*(p.y+p.x*.212));
  float seam=cotton*(ridge+.77*border);
  float stitch=cotton*(thread+.67*ribRow)*shortStitch;
  diffuseColor.rgb*=1.-.188*seam+.073*stitch;
  relief+=.00044*stitch-.00078*seam;
  if(layers.x+layers.y+layers.z<.5){
    float loop=1.-smoothstep(.00077,.00175+texel*.6,abs(collar-.006));
    float binding=1.-smoothstep(.00031,.00104+texel*.63,abs(cuff-.0064));
    float line=max(loop,binding*smoothstep(.29,.72,arm))*cotton;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.064,.19,.136)*(1.+knit),.68*line);
    // Small woven back-neck tape with a raised folded end.
    float edge=max(x-.0132,abs(p.y-1.413)-.0077);
    float tab=(1.-smoothstep(-.00052,.00043+texel,edge))*smoothstep(.13,.161,p.z)*cotton;
    float mark=1.-smoothstep(.00037,.00103+texel*.5,abs(abs(x-.0041)+.61*(p.y-1.413)-.0024));
    float tint=mark*(1.-smoothstep(.006,.009,x))*smoothstep(1.409,1.41,p.y);
    vec3 ink=mix(vec3(.025,.116,.091),vec3(.88,.613,.211),tint);
    diffuseColor.rgb=mix(diffuseColor.rgb,ink*(1.+knit),tab);
    relief+=.00124*tab+.00017*tint*tab;
  }
}
`

export const workwear=/* glsl */`
if(layers.x+layers.y<.5&&arm<.18&&p.y>.14&&p.y<.905){
  // Indigo serge with a rubbed thigh, a bias yoke, two patch pockets
  // and staggered creases where cloth gathers behind the knee.
  float rear=smoothstep(.058,.11,p.z);
  float front=1.-smoothstep(-.051,.023,p.z);
  float centre=x-.1;
  float plane=1.-smoothstep(.028,.081,abs(centre));
  float wear=smoothstep(.218,.513,p.y)*(1.-smoothstep(.696,.818,p.y));
  float indigo=.82+.21*grain.a+.164*grain.g+.084*grain.b;
  vec3 twill=vec3(.017,.033,.052)*indigo;
  twill+=vec3(.016,.018,.017)*plane*wear*(.53*rear+.85*front);
  float denim=smoothstep(.139,.189,p.y)*(1.-smoothstep(.859,.895,p.y));
  diffuseColor.rgb+=twill*denim;
  float fold=p.y-.482+.32*centre+2.72*centre*centre+.032*p.x;
  float ripple=rollAt(fold/.014)+.72*rollAt((fold+.047-.51*centre)/.018);
  float gather=rear*plane*ripple;
  float lap=p.y-.741+.33*centre-.044*p.x;
  float crease=front*plane*(rollAt(lap/.011)+.62*rollAt((lap-.039-.37*centre)/.012));
  diffuseColor.rgb*=1.+.118*gather+.135*crease;
  relief+=.0025*gather+.0021*crease;
  if(rear>.01&&p.y>.664){
    float yoke=p.y-.841-.151*x;
    float pocketY=p.y-.772-.106*centre;
    float pocketX=abs(centre-.059*pocketY);
    float inset=.052+.095*pocketY-pocketX;
    float bevel=.061+pocketY-.375*pocketX;
    float side=min(inset,bevel);
    float top=.049-pocketY;
    float hem=min(side,top);
    float pocket=smoothstep(-.001-texel,.0016+texel,hem);
    float edge=1.-smoothstep(.0002,.0019+texel,abs(hem+.0005));
    float doubleStitch=min(abs(hem-.0036),abs(hem-.0062));
    float welt=1.-smoothstep(.00028,.00167+texel,min(abs(yoke),abs(hem-.0013)));
    float seam=1.-smoothstep(.00026,.00118+texel*.74,min(doubleStitch,abs(yoke-.0034)));
    float tack=1.-smoothstep(.0012,.0025+texel,length(vec2(pocketX-.049,pocketY-.045)));
    float bar=1.-smoothstep(.001,.0022+texel,abs(top-.012));
    float belt=1.-smoothstep(.00079,.00234+texel,abs(p.y-.872));
    float stitch=.64+.34*grain.g;
    float shade=.359*edge+.19*welt+.172*bar*pocket+.28*belt;
    vec3 thread=vec3(.041,.044,.033)*seam*stitch+vec3(.16,.091,.036)*tack;
    diffuseColor.rgb*=1.+rear*(.083*pocket-shade);
    diffuseColor.rgb+=rear*thread;
    relief+=rear*(.00144*pocket+.00028*seam-.000418*welt-.00047*bar*pocket+.00086*tack);
  }
}
`
