// SPDX-License-Identifier: MIT
import {Tailor,type Point,type Seam} from './geometry'

// The open ends follow the jacket facing. Each sample crosses the rib
// from the outside lip to the neck lining, then back beneath the collar.
type Rib=[height:number,offset:number,tint:number]
const olive=0x83876e,leaf=0x757b5e,lining=0x45483a,ivory=0xe9d7ba
const indigo=0x333748,edge=0x292c3d,shadow=0x1c1f2e
const striped:Rib[]=[
  [1,0,leaf],[.91,.002,leaf],[.79,.004,olive],[.77,.004,ivory],[.60,.005,ivory],
  [.58,.005,olive],[.42,.006,olive],[.40,.006,ivory],[.23,.005,ivory],[.21,.005,olive],
  [.08,.004,leaf],[.04,.005,olive],[0,.003,leaf],[-.05,-.003,leaf],[.2,-.012,lining],
  [.87,-.009,lining],[.98,-.005,leaf]
]
const stand:Rib[]=[
  [1,0,edge],[.98,.003,indigo],[.91,.004,indigo],[.88,.004,edge],[.86,.004,indigo],
  [.49,.006,indigo],[.12,.004,indigo],[.06,.003,edge],[0,0,indigo],[-.03,-.006,shadow],
  [.32,-.01,shadow],[.89,-.008,shadow],[.99,-.005,edge]
]
const rings=35
function rim(sport:boolean,u:number,h:number,d:number):Point{
  const cut=sport?.403+.456*h:.656-.367*h
  const a=cut*(1-2*u)+Math.PI*2*u
  const c=Math.cos(a),s=Math.sin(a),front=Math.max(0,c)/Math.cos(cut),back=Math.max(0,-c)
  const y=sport?
    (.253+.022*s*s+.032*back-.037*front**3)*(1-h)+(.36+.004*back-.067*front**2)*h:
    (.269+.022*s*s+.014*back-.065*front**3)*(1-h)+(.347+.014*back-.129*front**3)*h
  const width=sport?.118+.009*h:.113-.029*h
  const depth=sport?.119+.008*h:.126-.016*h
  const lower=sport?.016*(1-h)**3:.005*(1-h)
  const fold=sport?0:(.025-.009*h)*front**3
  return [s*(width+d),y,.009-c*(depth+d)+lower*front-fold]
}
function band(m:Tailor,sport:boolean){
  const profile=sport?stand:striped
  const steps:Seam[]=Array.from({length:rings},()=>[0,0,0])
  const sample=(t:number)=>profile[Math.round(t*profile.length/(Math.PI*2))%profile.length]
  m.loft(steps,(_,t)=>sample(t)[2],profile.length,1,(p,i,t)=>{
    const [h,d]=sample(t)
    p.set(...rim(sport,i/(rings-1),h,d))
  })
  for(const u of [0,1]){
    if(!sport){
      m.cord([0,.18,.42,.64,.88,1].map(h=>rim(false,u,h,.0047)),.0025,leaf,6)
      continue
    }
    const path=Array.from({length:31},(_,i)=>rim(true,u,i/30,.0026))
    m.cord(path,.0024,i=>i%2?0xd8cdc1:0x68656b,5)
  }
}

// An enamel leaf and raised brass outline share one mesh with the rib.
// The leaf points to the wearer's left, on the same side as the heart.
function brooch(m:Tailor){
  const gilt=0xe7b866,shine=0xffe3a6
  const at=(x:number,y:number,z=0):Point=>[-.091+x-.58*y,.17+y,-.143+z+.37*y-.28*x]
  const outline=[[-.001,-.011],[.003,-.0104],[.007,-.008],[.0094,-.005],[.01,-.002],
    [.009,.003],[.006,.007],[.003,.01],[0,.013],[-.004,.008],[-.008,.004],
    [-.0095,.001],[-.0094,-.004],[-.008,-.007],[-.005,-.0096],[-.001,-.011]]
  m.loft([[-.011,.002,.003],[-.007,.008,.005],[-.001,.01,.006],[.006,.007,.005],
    [.013,.0008,.001]],(_,t)=>Math.sin(t)>0?0x8e9a4e:0x667738,12,.89,p=>{
    p.set(...at(p.x,p.y,p.z+.004))
  })
  m.cord(outline.map(([x,y])=>at(x,y,-.001)),.00155,(_,a)=>Math.cos(a)>0?shine:gilt,7)
  m.cord([at(.001,-.015,-.001),at(0,-.009,-.002),at(0,0,-.003),at(0,.012,-.001)],
    [.0013,.001,.00068,.00033],shine,6)
  for(const s of [-1,1])for(const y of [-.005,.001]){
    m.cord([at(0,y,-.003),at(.0052*s,y+.0045,-.002)],[.00042,.00022],shine,4)
  }
}
export function sprigCollar(m:Tailor){band(m,false);brooch(m)}
export function relayCollar(m:Tailor){band(m,true)}

// One measured opening in the vertex, depth and surface passes.
export const facing=/* glsl */`(collection==8?.021+.019*(1.-smoothstep(.934,1.391,y)):
  .12*max(0.,y-1.135)+.029*pow(smoothstep(1.302,1.42,y),2.))`

export const jacketCloth=/* glsl */`
bool sprig=collection==8;
vec3 moss=vec3(.236,.247,.169),shell=vec3(.697,.587,.447);
vec3 ink=vec3(.028,.031,.057),cord=vec3(.826,.721,.617);
float waist=1.-smoothstep(.949,.957+edge,y);
float wrist=sleeveMix*(1.-smoothstep(.977,.983+edge,y));
float band=max(waist,wrist);
float cuffY=y+.024*sleeveMix+.039*(1.-sleeveMix);
float stripe=1.-smoothstep(.0028,.0038+edge,abs(abs(cuffY-.963)-.008));
float opening=${facing};
float gap=x-opening;
float crew=sprig?.077*smoothstep(1.339,1.437,y):.08*smoothstep(1.352,1.429,y);
float tee=front*(1.-smoothstep(-edge,edge,x-max(crew,opening)))*(1.-sleeveMix);
float zip=front*(1.-smoothstep(.001,.003+edge,abs(gap)))*(1.-smoothstep(1.381,1.40,y));
float slash=x-.094-.39*(y-1.04);
float pocket=(1.-smoothstep(.002,.006+edge,abs(slash)))*
  (1.-smoothstep(.048,.053,abs(y-1.037)))*front;
float yoke=x-.075-.091*(1.-smoothstep(1.217,1.425,y));
float top=p.z-mix(.028+.043*clamp((y-.905)/.2,0.,1.),.013-.032*smoothstep(.118,.208,x),smoothstep(1.294,1.416,y));
float outer=smoothstep(.191,.227,x+.211*(y-1.26));
float neck=1.-smoothstep(.096,.107,x);
float track=(1.-smoothstep(.002,.004+edge,abs(top)))*max(outer,smoothstep(1.394,1.427,y))*(1.-band)*(1.-neck);
float seam=(1.-smoothstep(.0011,.0031+edge,abs(yoke)))*smoothstep(1.24,1.258,y)*(1.-smoothstep(1.396,1.413,y));
float ridge=1.-smoothstep(.001,.0028+edge,abs(collar-.016));
float facing=front*(1.-smoothstep(.001,.002+edge,abs(gap-.02)))*(1.-smoothstep(1.363,1.412,y));
float metal=0.;
if(sprig){
  float lap=y+.42*(x-.203)-1.318;
  float sleeve=smoothstep(.14,.205,x)*(1.-smoothstep(-edge,edge,lap));
  float join=(1.-smoothstep(.002,.005+edge,abs(lap)))*smoothstep(.148,.204,x);
  dye=mix(moss,shell,sleeve);
  dye=mix(dye,moss*.68,join);
  dye=mix(dye,mix(moss*.71,cord,stripe),band);
  dye*=1.-.175*max(seam,track)-.116*facing-.23*zip;
  float row=abs(fract((y-1.353)/.082+.5)-.5)*.082;
  vec2 disk=vec2(gap-.013,row);
  float dist=length(disk);
  metal=(1.-smoothstep(.0057,.0068+edge,dist))*front*(1.-smoothstep(1.36,1.373,y));
  float bevel=1.-smoothstep(.003,.0064,dist);
  dye*=1.-.43*(1.-smoothstep(.005,.01,dist))*front*(1.-smoothstep(1.36,1.373,y));
  dye=mix(dye,vec3(.86,.714,.441)*(.79+.32*bevel),metal);
  relief+=cover*(.0023*join-.0011*seam-.0008*track+.0026*metal+.0012*metal*bevel);
}else{
  float braid=max(track,seam);
  float teeth=.718+.281*cos(1396.*y)*(1.-smoothstep(.0015,.003,texel));
  float slider=max(x-.0057,abs(y-1.12)-.016);
  float hole=max(x-.0027,abs(y-1.114)-.006);
  float pull=front*(1.-smoothstep(-edge,edge,max(slider,-hole)));
  metal=max(pull,zip);
  dye=mix(ink,cord,braid);
  dye*=1.-.28*band-.143*facing-.29*front*(1.-smoothstep(.004,.012,abs(gap)));
  dye=mix(dye,mix(vec3(.528,.468,.42)*teeth,cord,pull),metal);
  relief+=cover*(.0018*braid+zip*teeth*.0026+.0032*pull);
}
dye*=1.-.282*pocket+.069*band*weaveNoise;
dye=mix(dye,vec3(.882,.812,.807)*(1.-.14*ridge),tee*(1.-metal));
relief+=cover*(.0016*band+.0012*zip-.00078*facing-.0017*pocket-.0011*tee*ridge);
polish=mix(sprig?.856:.763,.349,metal);
`
