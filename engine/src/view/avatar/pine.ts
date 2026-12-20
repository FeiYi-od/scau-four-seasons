// SPDX-License-Identifier: MIT
// A tucked crew tee, high-rise denim and canvas trainers. Work on the
// shared bind coordinates so cloth, shadow, moving skeleton and the optional
// authoring bake use exactly the same hem. No overlay belt or draw call.
export const pineCut=/* glsl */`
if(collection==10){
  float y=p.y;
  float waist=y+.048*p.z-.077*x;
  // The untucked base shirt folds under at the hip. Dress the folded
  // edge to one continuous trouser section instead of dyeing the old hem.
  float saddle=smoothstep(.79,.875,y)*(1.-smoothstep(.927,.986,y))*(1.-arm);
  if(saddle>.0){
    vec2 centre=vec2(0.,.027);
    vec2 ray=p.xz-centre;
    vec2 unit=abs(ray)/vec2(.178,.133);
    float q=pow(pow(unit.x,2.35)+pow(unit.y,2.35),1./2.35);
    d.xz+=ray*(1./max(.55,q)-1.)*(.96*saddle);
  }
  float loose=smoothstep(1.047,1.078,waist)*(1.-smoothstep(1.114,1.302,waist));
  float belt=smoothstep(1.,1.013,waist)*(1.-smoothstep(1.044,1.054,waist));
  float panel=(1.-arm)*smoothstep(.849,.99,y)*(1.-smoothstep(1.31,1.426,y));
  float gather=.004*sin(x*68.+p.z*47.+y*52.)+.003*sin(101.*waist-p.x*17.);
  float ease=loose*(.013+gather)+.004*belt+.006*smoothstep(1.1,1.28,y);
  d.xz+=(p.xz-vec2(0.,.025))*(panel*ease/.146);
  vec2 radial=p.xz-sleeveAxis(p);
  float a=smoothstep(1.203,1.244,y)*(1.-smoothstep(1.278,1.411,y));
  float easeArm=.005+.002*sin(y*71.+p.z*58.);
  d.xz+=arm*radial*a*easeArm/max(.042,length(radial));
  vec2 leg=vec2(p.x-sign(p.x)*(.11+.006*(1.-y)),p.z-.063+.046*smoothstep(.2,.52,y));
  float jeans=(1.-arm)*smoothstep(.128,.169,y)*(1.-smoothstep(.61,.818,y));
  float folds=.0024*sin(82.*y+x*16.)+.0017*sin(91.*y-p.z*23.);
  d.xz+=leg*((.005+folds)*jeans/max(.051,length(leg)));
  return d;
}
`
export const pineCloth=/* glsl */`
float y=p.y;
float aa=max(.0008,texel);
float fine=1.-smoothstep(.0015,.0057,aa);
float front=1.-smoothstep(-.018,.051,p.z);
float waist=y+.048*p.z-.077*x;
float weave=1.+.147*grain.r+.078*grain.g+.061*grain.b;
if(arm>.41||waist>1.048){
  if(torso){
    float shoulder=1.-smoothstep(.0007,.0021+aa,abs(x+.288*(y-1.416)-.159-.23*p.z));
    float binding=1.-smoothstep(.011,.016+aa,collar);
    float sleeve=smoothstep(.35,.75,arm);
    float rolled=sleeve*(1.-smoothstep(.014,.017+aa,cuff));
    float edge=1.-smoothstep(.00032,.00155+aa,min(abs(collar-.016),abs(cuff-.015)+.014*(1.-sleeve)));
    float waistfold=1.-smoothstep(.001,.026,waist-1.047);
    float tuck=(.5+.5*sin(75.*p.x+48.*p.z+17.*y))*waistfold;
    vec3 dye=vec3(.023,.082,.087)*weave;
    dye*=1.-.28*binding-.12*rolled+.12*edge-.108*shoulder-.217*tuck;
    dye*=.93+.085*smoothstep(1.064,1.108,waist);
    float ribs=sin(1070.*(x+.84*p.z))*.047*fine*binding;
    dye*=clamp(.71+brightness*.48,.79,1.088)+ribs;
    diffuseColor.rgb=mix(diffuseColor.rgb,dye,cotton);
    relief=cotton*(.0013*binding+.0007*rolled-.00051*shoulder+.00031*edge+.0011*tuck+.00089*ribs);
    polish=.855;
  }
}else if(y>.112){
  float hem=1.-smoothstep(.001,.003+aa,abs(y-.154));
  float outer=smoothstep(.155,.174,x);
  float side=abs(p.z-.027+.022*sin(y*7.2));
  float thread=1.-smoothstep(.0005,.0017+aa,abs(side-.004));
  float denim=.95+.13*grain.r+.072*grain.b+.075*grain.a+.035*sin(1300.*(p.x-.64*y+.41*p.z))*fine;
  vec3 dye=vec3(.026,.042,.074)*denim;
  float fly=abs(p.x-.016)+max(0.,.912-y);
  float stitch=front*(1.-smoothstep(.0005,.002+aa,fly));
  float pocket=front*(1.-smoothstep(.001,.004+aa,abs(y-.997+.47*max(0.,x-.085))))*smoothstep(.046,.078,x);
  float back=(1.-front)*smoothstep(.118,.14,p.z);
  vec2 q=vec2(x-.083,y-.886);
  float panel=max(abs(q.x)-.057,max(q.y-.067,abs(q.x)*.55-q.y-.069));
  float pocketRim=1.-smoothstep(.001,.002+aa,abs(panel));
  float piping=max(max(outer*thread,stitch),max(pocket,pocketRim*back));
  dye*=(1.+(clamp(.90+brightness*.82,.87,1.14)-1.)*(1.-smoothstep(.732,.85,y)))*(1.-.17*hem-.14*pocket+.11*back*(1.-smoothstep(-.006,.001,panel)));
  dye+=vec3(.044,.029,.021)*piping;
  float leather=smoothstep(1.008-aa,1.011+aa,waist);
  float beltEdge=1.-smoothstep(.0007,.0018+aa,abs(abs(waist-1.029)-.016));
  float loop=1.-smoothstep(.006,.007+aa,min(abs(x-.069),abs(x-.133)));
  vec3 belt=vec3(.037,.025,.021)*weave*(1.+.44*beltEdge);
  vec2 buckle=abs(vec2(p.x,waist-1.029))-vec2(.027,.014);
  float metal=(1.-smoothstep(.0013,.0028+aa,abs(max(buckle.x,buckle.y))))*front;
  float catchPin=(1.-smoothstep(.0008,.0016+aa,max(x-.023,abs(waist-1.028))))*front;
  metal=max(metal,catchPin);
  dye=mix(dye,belt,leather*(1.-loop));
  diffuseColor.rgb=mix(dye,vec3(.62,.506,.328),metal);
  relief=.0012*leather+.0018*loop*leather+.0013*piping+.0029*metal;
  cotton=1.;
  polish=mix(.863,.305,metal);
}else{
  float sole=1.-smoothstep(.024,.037,y);
  float lace=smoothstep(.105,.47,brightness)*(1.-smoothstep(-.037,.015,p.z));
  float toe=1.-smoothstep(-.09,-.045,p.z);
  vec3 suede=mix(vec3(.21,.26,.184),vec3(.695,.655,.509),max(toe,lace));
  diffuseColor.rgb=mix(suede*weave*clamp(.63+.71*brightness,.62,1.15),vec3(.648,.603,.484),sole);
  polish=.72;
}
`
