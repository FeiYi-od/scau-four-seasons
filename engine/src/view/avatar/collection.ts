// SPDX-License-Identifier: MIT
import {CanvasTexture,SRGBColorSpace} from 'three'
import {pineCut} from './pine'
import {daywearCut} from './daywear'

// This atlas replaces the plain club badge only while the letter jacket is
// worn. The upper half is for the back yoke, lower left for the lapel.
// Draw the kapok petals, chain-stitch outline and monogram without a font
// dependency for the emblem, even on devices without Chinese text support.
export function campusPatch(){
  const sheet=document.createElement('canvas')
  sheet.width=sheet.height=512
  const c=sheet.getContext('2d')!
  const ivory='#fff0cd',ochre='#edac53',claret='#70202c',rust='#e04a28'
  c.lineCap='round';c.lineJoin='round'
  function welt(dye:string,edge:string,width:number){
    c.fillStyle=dye;c.strokeStyle=edge;c.lineWidth=width;c.stroke();c.fill()
    c.setLineDash([4,3]);c.lineWidth=1.8;c.strokeStyle='#fff5ddbb';c.stroke();c.setLineDash([])
  }
  function bloom(x:number,y:number,r:number){
    c.save();c.translate(x,y);c.scale(r,r)
    for(let i=0;i<5;i++){
      c.beginPath();c.moveTo(0,0)
      c.bezierCurveTo(-13,-14,-37,-25,-25,-46)
      c.bezierCurveTo(-15,-62,16,-63,24,-44)
      c.bezierCurveTo(32,-24,9,-16,0,0)
      welt(rust,ivory,7)
      c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-7,-18,-2,-38)
      c.strokeStyle=claret;c.lineWidth=2.7;c.stroke()
      c.rotate(2*Math.PI/5)
    }
    c.fillStyle=ochre;c.beginPath();c.arc(0,0,13,0,7);c.fill()
    for(let i=0;i<9;i++){
      c.rotate(2*Math.PI/9)
      c.beginPath();c.arc(19,0,2.8,0,7);c.fill()
    }
    c.restore()
  }
  c.textAlign='center';c.textBaseline='middle'
  c.font='900 88px Arial, sans-serif'
  for(let i=0;i<6;i++){
    const k=i-2.5
    c.save();c.translate(256+76*k,73+5*k*k);c.rotate(k*.118);c.scale(.91,1.25)
    c.lineWidth=10;c.strokeStyle=ochre;c.strokeText('WUSHAN'[i],0,0)
    c.lineWidth=5;c.strokeStyle=claret;c.strokeText('WUSHAN'[i],0,0)
    c.fillStyle=ivory;c.fillText('WUSHAN'[i],0,0)
    c.restore()
  }
  for(const side of [-1,1]){
    c.save();c.translate(256,0);c.scale(side,1)
    c.beginPath();c.moveTo(76,178);c.lineTo(222,190);c.lineTo(76,196);c.closePath()
    welt(ochre,ivory,4);c.restore()
  }
  bloom(256,187,.96)
  c.beginPath()
  for(const [i,[x,y]] of [[31,304],[75,304],[99,405],[120,347],[145,347],[167,405],[187,304],[229,304],
    [187,468],[150,468],[131,415],[111,468],[75,468]].entries()){
    if(!i)c.moveTo(x,y);else c.lineTo(x,y)
  }
  c.closePath();welt(ochre,ivory,19);welt(ochre,claret,8)
  bloom(197,431,.76)
  const atlas=new CanvasTexture(sheet)
  atlas.flipY=false;atlas.colorSpace=SRGBColorSpace;atlas.anisotropy=4
  return atlas
}

// Rest-space tailoring against the same shoulder, elbow and trouser
// centres used by the scanned body's bind pose. No joint is rescaled.
// Identical displacements in depth, reflection and colour passes.
export const collectionCut=/* glsl */`
uniform int collection;
vec2 sleeveAxis(vec3 p){
  float fore=clamp((p.y-.905)/.2,0.,1.);
  float upper=max(0.,p.y-1.105);
  return vec2(sign(p.x)*(.293-.042*fore-.218*upper),.028+.044*fore-.063*upper);
}
float sleeveJoin(vec3 p,float arm){
  if(collection>=5)return smoothstep(.35,.85,arm)*(1.-smoothstep(.054,.098,abs(p.y-1.229)));
  return smoothstep(.44,.89,arm)*(1.-smoothstep(.026,.076,abs(p.y-1.23+.07*p.z)));
}
vec3 cutSuit(vec3 p,float arm){
  vec3 d=vec3(0.);
  if(p.y<.112||p.y>1.475)return d;
  bool line=collection==1,school=collection==2||collection==4;
  float x=abs(p.x);
  ${pineCut}
  ${daywearCut}
  if(arm>.01&&p.y>.912){
    vec2 rad=p.xz-sleeveAxis(p);
    float rise=smoothstep(.913,.949,p.y)*(1.-smoothstep(1.286,1.416,p.y));
    float seam=p.y+.16*p.z+.11*x;
    float folds=.0034*sin(121.*seam)+.0019*sin(68.*seam);
    float ease=line?.003:school?.016+folds:(.012+folds)*smoothstep(1.072,1.134,p.y);
    // Taper the original short-sleeve hem into a long continuous arm.
    // Remap its radius before adding fabric, including in shadow passes.
    float ellipse=length(rad*vec2(1.,.93));
    float radius=.049+.018*smoothstep(1.135,1.319,p.y);
    float smoothJoin=sleeveJoin(p,arm)*clamp(radius-ellipse,-.017,.017);
    float clearGrip=1.-smoothstep(.954,1.021,p.y);
    d.xz+=arm*rise*rad*(ease+smoothJoin-layers.z*(.005+.005*clearGrip))/max(.029,length(rad));
  }
  if(arm<.98&&p.y>.849){
    float panel=(1.-arm)*smoothstep(.849,.915,p.y)*(1.-smoothstep(1.364,1.469,p.y));
    float nip=1.-smoothstep(.005,.038,abs(p.y-.934));
    float cinch=1.-smoothstep(.041,.206,abs(p.y-1.073));
    float ease=line?-.037-.071*cinch:school?.086+.062*nip:.112;
    // Fit underneath the belay rig's existing belt and shoulder hardware.
    ease=mix(ease,min(.017,ease),layers.z);
    d.xz+=panel*vec2(p.x,p.z-.023)*ease;
  }
  if(arm<.2&&p.y<.88){
    float y=p.y;
    vec2 rad=vec2(p.x-sign(p.x)*(.11+.006*(1.-y)),p.z-.063+.046*smoothstep(.2,.52,y));
    float hem=smoothstep(.112,.165,y)*(1.-smoothstep(.688,.871,y));
    float tapered=smoothstep(.154,.192,y);
    float pleat=.0033*sin(104.*y-14.*p.z)+.0019*sin(52.*y+17.*x);
    float cut=line?-.012+.004*smoothstep(.38,.64,y):
      school?mix(-.005,.012+pleat,tapered):mix(.003,.009+pleat,smoothstep(.251,.317,y));
    rad.x*=smoothstep(.005,.054,x);
    d.xz+=hem*rad*cut/max(.054,length(rad));
  }
  return d;
}
`

export const sleeveNormal=/* glsl */`
if(collection==10&&sleeve<.4&&position.y>.79&&position.y<.986){
  float band=smoothstep(.79,.875,position.y)*(1.-smoothstep(.927,.986,position.y));
  vec2 hip=(position.xz-vec2(0.,.027))/vec2(.178,.133);
  vec2 normalHip=hip*pow(abs(hip),vec2(.35))/vec2(1.338,1.);
  vec3 n=normalize(vec3(normalHip.x,.05,normalHip.y));
  objectNormal=normalize(mix(objectNormal,n,.987*band));
}
if(collection>0&&sleeve>.4&&position.y>1.13&&position.y<1.33){
  vec2 radial=(position.xz-sleeveAxis(position))*vec2(1.,.8649);
  vec3 axis=vec3(radial.x,.218*radial.x*sign(position.x)+.063*radial.y,radial.y);
  float continuous=(collection>=5?.989:.913)*sleeveJoin(position,sleeve);
  objectNormal=normalize(mix(objectNormal,axis/max(.003,length(axis)),continuous));
}
`

// Graphite stretch shell with metallic side cables and pressure zones.
// Each path runs lengthwise. The cables bunch near the fastening points
// and fan across the side panels under the moving shoulder.
const filament=/* glsl */`
float side=x-.099-.032*smoothstep(1.06,1.36,p.y);
float flank=smoothstep(-.023,.025,side);
float vent=smoothstep(.033,.079,abs(p.z-.02));
float front=1.-smoothstep(-.003,.037,p.z);
float shoulder=1.-smoothstep(.008,.019,abs(p.y-1.376+.28*x));
float edge=abs(p.x-.013*max(0.,1.377-p.y));
float zip=(1.-smoothstep(.0024,.005+texel,edge))*front;
base=mix(vec3(.034,.061,.081),coal,.89*flank);
base=mix(base,petrol,.76*flank*(1.-vent));
base=mix(base,slate,shoulder);
base=mix(base,coal,max(zip,1.-smoothstep(.017,.025,collar)));
float fore=smoothstep(.33,.79,arm);
float bicep=p.y-1.233+.191*p.z;
float band=1.-smoothstep(.006,.011,abs(bicep));
float braid=1.-smoothstep(.001,.003+texel,abs(abs(bicep)-.017));
float brace=1.-smoothstep(.023,.037,abs(bicep));
float tab=1.-smoothstep(.005,.009+texel,abs(p.y-1.017+.21*p.z));
vec3 sleeveDye=mix(slate,petrol,.54*smoothstep(1.03,1.113,p.y));
sleeveDye=mix(sleeveDye,coal,brace);
sleeveDye=mix(sleeveDye,p.x<0.?gold:aqua,max(band,.74*braid));
sleeveDye=mix(sleeveDye,steel,tab);
base=mix(base,sleeveDye,fore);
// Torso panels and sleeve tubes have independent reinforced anchors.
vec2 apron=vec2(.5+p.x/.4,(1.482-p.y)/.593);
vec2 top=vec2(apron.x*.5+.5*step(.021,p.z),apron.y*(2./3.));
float breadth=1.-smoothstep(.166,.20,x);
float join=1.-smoothstep(.039,.062,abs(p.z-.022));
float panel=breadth*(1.-join)*smoothstep(.896,.981,p.y)*(1.-smoothstep(1.398,1.482,p.y));
float armY=clamp((p.y-.905)/.2,0.,1.);
float upper=max(0.,p.y-1.105);
vec2 centre=vec2(.293-.042*armY-.222*upper,.028+.044*armY-.08*upper);
vec2 radial=vec2(x,p.z)-centre;
float theta=atan(radial.y,radial.x+.00001)/6.2831853+.5;
vec2 sleeveUv=vec2(clamp((1.44-p.y)/.547,.007,.993)*.5+.5*step(0.,p.x),(2.+theta)/3.);
float cuffPrint=smoothstep(.917,.955,p.y)*(1.-smoothstep(1.282,1.398,p.y))*(1.-.87*brace);
float inseam=1.-smoothstep(.366,.489,abs(theta-.5));
vec4 trunk=texture2D(printed,top),sleevePrint=texture2D(printed,sleeveUv);
vec3 light=mix(trunk.rgb,sleevePrint.rgb,fore);
float silk=trunk.a*panel*(1.-fore)+sleevePrint.a*fore*inseam*cuffPrint;
base=mix(base,light,silk);
relief+=cover*(.00135*silk+.00077*zip+.0012*brace*fore+.0006*shoulder);
polish=mix(polish,.63-.326*silk,cover);
`

const letter=/* glsl */`
float raglan=x-.092+.50*(p.y-1.43);
float cut=smoothstep(-.002,.002+texel,raglan)*smoothstep(1.21,1.295,p.y);
float sleeves=max(cut,smoothstep(.42,.79,arm));
float facing=1.-smoothstep(.009,.012,x);
float row=abs(fract((p.y-.96)/.075+.5)-.5)*.075;
float button=(1.-smoothstep(.005,.0078+texel,length(vec2(x,row))))*smoothstep(.02,.06,-p.z);
float piping=1.-smoothstep(.0013,.0035+texel,abs(raglan+.007));
float pocket=abs(x-.104-.61*(p.y-1.044));
float slash=(1.-smoothstep(.005,.009+texel,pocket))*(1.-smoothstep(.051,.057,abs(p.y-1.046)));
base=mix(wine,linen,sleeves);
base=mix(base,ochre,piping*smoothstep(1.287,1.351,p.y));
float armline=p.y-1.196+.097*p.z;
float rib=1.-smoothstep(.006,.009+texel,abs(armline));
float twin=1.-smoothstep(.0015,.004+texel,abs(abs(armline)-.017));
base=mix(base,wine,max(twin,rib)*sleeves);
float edge=abs(x-.013);
base*=1.-.11*facing*smoothstep(.017,.044,-p.z);
float thread=(1.-smoothstep(.0006,.002+texel,edge))*smoothstep(.017,.044,-p.z);
base=mix(base,mix(linen,ochre,thread),max(max(.7*thread,button),slash*smoothstep(.02,.044,-p.z)));
float cuffBand=1.-smoothstep(.963,.969,p.y);
float bands=1.-smoothstep(.0029,.005+texel,abs(abs(p.y-.93)-.009));
base=mix(base,mix(wine*.63,linen,bands),cuffBand);
relief+=cover*(.0023*button+.0009*facing-.0008*thread+.0014*slash+.00097*cuffBand);
if((p.z>.087&&x<.147&&abs(p.y-1.293)<.076)||
   (p.z<-.019&&abs(p.x+.085)<.051&&abs(p.y-1.306)<.049)){
  vec2 uv=p.z>.087?vec2(.5+p.x/.294,.25-(p.y-1.293)/.304):
                       vec2(.25-(p.x+.085)/.204,.75-(p.y-1.306)/.196);
  vec4 badge=texture2D(printed,uv);
  base=mix(base,badge.rgb,badge.a);
  relief+=.0018*badge.a;
}
polish=mix(polish,.92-.27*sleeves,cover);
`

// The track jacket uses the letter jacket's cut. Bind-space seams stay
// on the same cloth through sleeve flexion and the handover animation.
const trackJacket=/* glsl */`
float front=1.-smoothstep(-.034,.01,p.z);
float sleeve=smoothstep(.38,.81,arm);
float chevron=p.y-1.167-.55*min(x,.233);
float trim=1.-smoothstep(.021,.023+texel,abs(chevron));
float echo=1.-smoothstep(.003,.005+texel,abs(chevron+.037));
float shell=smoothstep(-.094,.029,chevron);
float outer=smoothstep(.219,.252,x+.154*(p.y-1.225));
float tape=p.z-.028-.042*clamp((p.y-.905)/.2,0.,1.);
float braid=(1.-smoothstep(.012,.014+texel,abs(tape)))*sleeve*outer*(1.-smoothstep(-.017,.002,chevron));
vec3 ink=vec3(.006,.026,.096);
base=mix(vec3(.011,.062,.294),wine,max(shell,sleeve));
base=mix(base,vec3(.084,.476,.839),echo);
base=mix(base,linen,max(trim,braid));
float pocket=abs(x-.105-.54*(p.y-1.046));
float welt=(1.-smoothstep(.003,.006+texel,pocket))*(1.-smoothstep(.053,.059,abs(p.y-1.046)));
float zip=(1.-smoothstep(.005,.008+texel,x))*front;
float edge=(1.-smoothstep(.001,.002+texel,x))*front;
float rib=max(1.-smoothstep(.939,.945,p.y),1.-smoothstep(.015,.021,collar));
base=mix(base,ink,max(max(rib,zip),welt*front));
float binding=(1.-smoothstep(.001,.002+texel,abs(collar-.009)))*smoothstep(1.39,1.419,p.y);
base=mix(base,linen,max(.68*edge,.59*binding));
if(p.z<-.026&&abs(p.x+.086)<.041&&abs(p.y-1.31)<.037){
  vec2 uv=vec2(.5-(p.x+.086)/.217,.844-(p.y-1.31)/.217);
  vec4 badge=texture2D(printed,uv);
  base=mix(base,badge.rgb,badge.a);
  relief+=.0014*badge.a;
}
relief+=cover*(.0015*zip+.0008*trim+.0011*welt*front+.0014*rib);
polish=mix(polish,.67,cover);
`

const ramble=/* glsl */`
float sleeve=smoothstep(.3,.63,arm);
float facing=1.-smoothstep(.012,.015+texel,x);
float shoulder=smoothstep(1.298,1.313,p.y+.28*x);
float back=smoothstep(.024,.051,p.z);
float hem=1.-smoothstep(.93,.938,p.y);
float yoke=1.-smoothstep(.002,.004+texel,abs(p.y+.28*x-1.30));
float snap=(1.-smoothstep(.0034,.0068+texel,length(vec2(x,abs(fract((p.y-.965)/.078+.5)-.5)*.078))))*(1.-back);
vec3 sand=vec3(.616,.417,.195),khaki=vec3(.328,.215,.105),sage=vec3(.102,.151,.102);
base=mix(sand,khaki,.31*shoulder);
base=mix(base,khaki,max(facing*(1.-back),hem));
base=mix(base,coal,.53*yoke);
base=mix(base,ochre,snap);
float pocket=abs(x-.092);
float flap=(1.-smoothstep(.046,.051,pocket))*(1.-smoothstep(.041,.046,abs(p.y-1.046)))*(1.-back);
float rim=1.-smoothstep(.004,.008,abs(p.y-1.065));
base=mix(base,mix(sand*.81,khaki,rim),flap);
float shoulderStrap=abs(x-.087-.043*smoothstep(1.211,1.397,p.y));
float tape=(1.-smoothstep(.016,.02+texel,shoulderStrap))*smoothstep(1.07,1.125,p.y);
float binding=1.-smoothstep(.001,.0027+texel,abs(shoulderStrap-.013));
base=mix(base,mix(vec3(.079,.046,.021),ochre,.44*binding),tape);
float roll=1.-smoothstep(.016,.024+texel,abs(p.y-1.112+.13*p.z));
base=mix(base,mix(sage,sage*1.76,roll),sleeve);
relief+=cover*(.0016*tape-.00056*binding-.0008*yoke+.0021*flap+.00091*roll*sleeve+.0012*snap);
polish=mix(polish,.84,cover);
`

export const collectionCloth=/* glsl */`
bool line=collection==1,school=collection==2||collection==4;
vec3 coal=vec3(.009,.018,.027),slate=vec3(.036,.065,.091),petrol=vec3(.012,.102,.132);
vec3 gold=vec3(.945,.43,.049),aqua=vec3(.058,.606,.621),steel=vec3(.126,.215,.255);
bool track=collection==4;
vec3 wine=track?vec3(.014,.16,.657):vec3(.209,.021,.042);
vec3 linen=track?vec3(.899,.943,1.):vec3(.861,.762,.57),ochre=vec3(.888,.446,.082);
float fleck=1.+dot(grain,vec4(.073,.19,.133,.141));
if(p.y<1.506){
  float wrist=line||school?.903:1.076;
  float full=smoothstep(.18,.61,arm)*smoothstep(wrist-.006,wrist,p.y)*(1.-smoothstep(1.273,1.325,p.y));
  float cover=max(cotton,full);
  if(track&&p.y>1.398)cover=max(cover,(1.-smoothstep(.092,.112,x))*smoothstep(-.012-texel,-.011+texel,collar));
  if(cover>.001){
    relief*=1.-.96*smoothstep(.48,.83,arm)*(1.-smoothstep(.031,.072,abs(cuff)));
    vec3 base=coal;
    if(line){
      ${filament}
    }else if(track){
      ${trackJacket}
    }else if(school){
      ${letter}
    }else{
      ${ramble}
    }
    if(layers.z>.5){
      float harness=abs(x-.084-.027*smoothstep(1.268,1.443,p.y)-.049*(1.-smoothstep(.961,1.228,p.y)));
      float strap=(1.-smoothstep(.015,.019+texel,harness))*(1.-smoothstep(.063,.582,arm));
      float edging=1.-smoothstep(.0005,.0021+texel,abs(harness-.012));
      base=mix(base,mix(coal,linen,.34*edging),strap);
      relief+=.002*strap;
    }
    float lit=mix(clamp(.94+(brightness-.88)*1.62,.68,1.08),.93,full);
    vec4 panels=backYoke(p,arm);
    float fibre=1.+dot(panels,vec4(.045,-.067,.072,.054));
    diffuseColor.rgb=mix(diffuseColor.rgb,base*(lit*fleck*fibre),cover);
    relief+=cover*(.00023*grain.b+.00019*grain.a);
    cotton=cover;
  }
  if(line&&arm>.5&&p.y<.908){
    float leather=smoothstep(.787,.795,p.y);
    float pad=smoothstep(.292,.318,x)*smoothstep(.796,.823,p.y)*(1.-smoothstep(.86,.889,p.y));
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(coal,steel,pad)*fleck,leather);
    polish=mix(polish,.51,leather);
    cotton=max(cotton,leather);
  }
}
if(arm<.21&&p.y<.883&&p.y>.112){
  float outer=smoothstep(.131,.168,x);
  float side=abs(p.z-.042+.022*(p.y-.426));
  float trim=1.-smoothstep(.002,.005+texel,abs(side-.016));
  vec3 base;
  if(line){
    float knee=abs(p.y-.493+.115*p.z);
    float guard=1.-smoothstep(.074,.081,knee);
    float rim=1.-smoothstep(.0017,.0045+texel,abs(knee-.072));
    float ridge=1.-smoothstep(.0021,.005+texel,abs(x-.146-.041*sin(6.2*p.y)));
    float arrow=1.-smoothstep(.0035,.006+texel,abs(p.y-.30+.54*p.z));
    base=mix(coal,slate,.82*outer);
    base=mix(base,petrol,guard*.68);
    base=mix(base,aqua,outer*(1.-guard)*.56*max(trim,ridge));
    base=mix(base,gold,max(outer*arrow,rim*.76));
    polish=.65;relief+=.0016*guard+.0009*rim;
  }else if(school){
    float stripe=1.-smoothstep(.008,.011+texel,side);
    float sock=1.-smoothstep(.157,.16,p.y);
    base=mix(track?vec3(.012,.025,.063):vec3(.041,.028,.046),wine,.61*outer*stripe);
    base=mix(base,linen,max(trim*outer,sock));
    relief+=.00091*stripe*outer;
  }else{
    float kneePatch=max(abs(p.y-.496+.127*p.z)-.083,abs(x-.111)-.047);
    float brace=1.-smoothstep(.0007,.003+texel,abs(kneePatch));
    float gaiter=1.-smoothstep(.23,.247,p.y);
    base=mix(vec3(.051,.083,.064),vec3(.131,.15,.087),1.-smoothstep(-.003,.003,kneePatch));
    base=mix(base,vec3(.114,.058,.024),gaiter);
    base=mix(base,linen,.24*brace);
    relief+=.00062*brace;
  }
  diffuseColor.rgb=base*fleck*clamp(.835+brightness*2.,.82,1.18);
  cotton=1.;
}
if(p.y<=.112){
  float shell=smoothstep(.029,.045,p.y);
  float eyelet=smoothstep(.099,.45,brightness)*(1.-smoothstep(-.043,.011,p.z));
  float edge=1.-smoothstep(.004,.009+texel,abs(p.y-.064-.3*p.z));
  vec3 boot=line?slate:school?wine:vec3(.129,.071,.038);
  vec3 tape=line?gold:school?linen:ochre;
  float laces=max(edge*smoothstep(.129,.16,x),eyelet);
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(boot*fleck,tape,laces),shell*.86);
  if(line)diffuseColor.rgb=mix(diffuseColor.rgb,coal,.8*(1.-shell));
}
`
