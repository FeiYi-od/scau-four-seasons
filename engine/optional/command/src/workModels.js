// Models are aligned to the same local box used by the placement preview
// and surface tests. The foot extends below the grid to cover road cambers.
import * as T from 'three';
import {shape} from './earthworks.js';
import {portable,partHeight} from './terrainStock.js';

const buried=.42,footing=0x483d31,rope=0x827254,web=0x424846,steel=0x5c625f,
  iron=0x323836,edge=0x929186,rust=0x815036,ochre=0xe3b448,olive=0x5d6441;
const canvas=[0xb29f76,0xa99770,0x998562,0xb5a57b,0xbaab84,0x9d8e6c,0xa49772];
const sides=[-1,1];
export const streetKinds=['barricade','crates','debris'];
// One indexed geometry per type and LOD. Each vertex uses six extra bytes
// for colour and normal. All the individual parts share one draw call.
export function workGeometry(kind,near=true,damaged=false){
 const {dx,dz,h}=shape(kind,0,0);
 const [W,D,height]=streetKinds.includes(kind)?portable[kind].size:[dx,dz,h];
 const broken=damaged&&Object.hasOwn(partHeight,kind);
 const H=broken?partHeight[kind]:height;
 const xyz=[],rgb=[],normal=[],indices=[],paint=new T.Color();
 const u=new T.Vector3(),v=new T.Vector3(),n=new T.Vector3();
 let seed=17433;
 function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
 function point(p,k){
  xyz.push(...p);
  rgb.push(Math.round(255*paint.r*k),Math.round(255*paint.g*k),Math.round(255*paint.b*k));
  normal.push(Math.round(127*n.x),Math.round(127*n.y),Math.round(127*n.z))
 }
 function face(col,a,b,c,d,low=1,high=low){
  const at=xyz.length/3;
  u.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  v.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]);
  n.crossVectors(u,v).normalize();
  paint.setHex(col);
  point(a,low);point(b,low);point(c,high);
  indices.push(at,at+1,at+2);
  if(d){point(d,high);indices.push(at,at+2,at+3)}
 }
 function ring(x,y,z,w,d,b=0){
  const l=x-w/2,r=x+w/2,f=z+d/2,a=z-d/2;
  return b?[[l+b,y,f],[r-b,y,f],[r,y,f-b],[r,y,a+b],
    [r-b,y,a],[l+b,y,a],[l,y,a+b],[l,y,f-b]]:
    [[l,y,f],[r,y,f],[r,y,a],[l,y,a]]
 }
 function join(p,q,col,low=1,high=low){
  for(let i=0;i<p.length;i++){
   const j=(i+1)%p.length;
   face(col,p[i],p[j],q[j],q[i],low,high)
  }
 }
 function cap(p,col,shade=1){
  if(p.length===4)face(col,...p,shade);
  else for(let i=1;i+1<p.length;i++)face(col,p[0],p[i],p[i+1],null,shade)
 }
 function block(col,x,y,z,w,h,d,shade=1){
  const p=ring(x,y-h/2,z,w,d),q=ring(x,y+h/2,z,w,d);
  join(p,q,col,shade,1);cap(q,col);cap(p.reverse(),col,shade)
 }
 function beam(col,a,b,w,d,sides=4,offset=0){
  const y=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize();
  const x=(Math.abs(y.z)<.98?new T.Vector3(0,0,1):new T.Vector3(0,1,0)).cross(y).normalize();
  const z=new T.Vector3().crossVectors(x,y);
  const p=[],q=[];
  for(let i=0;i<sides;i++){
   const theta=(.5-i*2/sides)*Math.PI;
   const r=offset+(sides===4?i===0||i===3?-w/2:w/2:Math.cos(theta)*w/2);
   const s=sides===4?i<2?d/2:-d/2:Math.sin(theta)*d/2;
   const X=x.x*r+z.x*s,Y=x.y*r+z.y*s,Z=x.z*r+z.z*s;
   p.push([a[0]+X,a[1]+Y,a[2]+Z]);q.push([b[0]+X,b[1]+Y,b[2]+Z])
  }
  join(p,q,col);cap(p.reverse(),col);cap(q,col)
 }
 function base(x,z,w,d,top,col=footing){
  const a=ring(x,-buried,z,w,d),b=ring(x,top,z,w,d);
  join(a,b,col,.42,.82);cap(b,col,.68)
 }
 // Tilted, chipped fragments embedded into the supporting layer. Each
 // slab has an independent outline and an angular, split upper face.
 function shard(col,x,z,w,d,y,h,yaw,tilt=.18){
  const cs=Math.cos(yaw),sn=Math.sin(yaw),base=ring(0,y,0,w,d);
  const top=ring(w*.045,h,-.043*d,w*.79,d*.86);
  for(const p of top)p[1]-=(h-y)*random()*tilt;
  for(const set of [base,top])for(const p of set){
   const X=x+p[0]*cs+p[2]*sn,Z=z+p[2]*cs-p[0]*sn;
   p[0]=X;p[2]=Z
  }
  join(base,top,col,.46,.89);
  face(col,top[0],top[1],top[2],null,1.07);
  face(col,top[0],top[2],top[3],null,.96)
 }
 function flap(col,a,b,c){
  face(col,a,b,c);face(col,c,b,a,null,.61)
 }
 function splitQuad(col,a,b,c,d){
  face(col,a,b,c);face(col,a,c,d)
 }
 // Pinched canvas edges and darker seams. Offset shoulders keep the courses
 // uneven without leaving gaps through the wall at eye level.
 function bag(x,z,w,d,y,h,top){
  const col=canvas[Math.floor(random()*canvas.length)];
  const bend=Math.min(1,h/.221);
  const r=(random()-.5)*.023*bend,t=(random()-.5)*.017*bend;
  const bevel=Math.min(w,d)*.128;
  if(!near){block(col,x,y+h*.49,z,w*.987,h*.987,d*.984,.54);return}
  const p=ring(x-r,y-.006,z-t,w*.928,d*.924,bevel);
  const a=ring(x,y+h*.23,z,w*.992,d*.99,bevel*.81);
  const b=ring(x+r*.4,y+h*.72,z+t*.4,w*.974,d*.981,bevel);
  const q=ring(x+r,y+h+(top?0:.01),z+t,w*.941,d*.923,bevel*1.17);
  for(let i=0;i<8;i++){
   a[i][1]+=Math.sin(7*x+i*1.7)*.013*bend;
   b[i][1]+=Math.cos(8*z+i*2.4+x)*.014*bend;
   q[i][1]-=.011*(1+Math.sin(3*x+i*1.8))*.5*bend
  }
  join(p,a,col,.44,.84);join(a,b,col,.84,1);join(b,q,col,1,top?1.12:.73);
  cap(q,col,top?1.08:.72);
  if(top){
   if(w>d)block(rope,x+w*.33,y+h-.005,z+t,.018,.009,d*.48);
   else block(rope,x+r,y+h-.005,z+d*.33,w*.48,.009,.018)
  }
 }
 function sand(){
  const h=H/5;
  base(0,0,2*W-.146,2*D-.182,H-h*.5,0x837257);
  for(let i=0;i<5;i++){
   // Alternate headers and stretchers across the two faces.
   if(i%2){
    const w=2*W/10;
    for(let j=0;j<10;j++)bag((j-4.5)*w,0,w,2*D,h*i,h,false)
   }else{
    const w=2*W/7;
    for(const k of sides)for(let j=0;j<7;j++)bag((j-3)*w,k*D/2,w,D,h*i,h,i===4)
   }
  }
 }
 function tornSand(){
  // One intact course. Staggered short runs survive above it, with a
  // breach through the centre and a trail of spilled fill on both faces.
  base(0,0,2*W-.089,2*D-.065,.147,0x80684b);
  const w=W*2/7;
  function loose(x,z,w,d,y,h,angle){
   const start=xyz.length,c=Math.cos(angle),s=Math.sin(angle);
   bag(0,0,w,d,y,h,true);
   for(let i=start;i<xyz.length;i+=3){
    const X=xyz[i],Z=xyz[i+2],a=normal[i],b=normal[i+2];
    xyz[i]=x+c*X+s*Z;xyz[i+2]=z+c*Z-s*X;
    normal[i]=Math.round(c*a+s*b);normal[i+2]=Math.round(c*b-s*a)
   }
  }
  for(const k of sides)for(let j=0;j<7;j++)
   bag((j-3)*w,k*.245,w,.49,.005,.205+.018*Math.sin(5*j+k),false);
  for(const k of sides){
   for(const [j,h] of [[-3,.411],[-2,.423],[-1,k>0?.277:.344],[1,k>0?.357:.294],[2,.416],[3,.393]])
    bag(j*w,k*.224,w*.985,.511,.176,h-.176,true);
   loose(k*1.79,k*.051,.822,.551,.378,(k>0?H:.583)-.378,k*.374);
   loose(k*1.089,-k*.132,.599,.486,.316,.175,k*.392)
  }
  const a=ring(0,.109,0,1.97,.968,.154),b=ring(.049,.304,0,1.36,.765,.144);
  const c=ring(.089,.378,-.024,.741,.368,.119);
  join(a,b,0xc1975d,.61,.96);join(b,c,0xcdac72,.72,1);cap(c,0xbf985f);
  for(const k of sides){
   // A hanging panel is still attached by its rolled seam. Both faces
   // remain visible where the cloth folds back onto the exposed fill.
   let prev;
   for(let j=0;j<=7;j++){
    const x=(j-3.5)*.102+.304*k,z=k*(.342-.03*Math.cos(j*1.84));
    const line=[[x-.049,.383+.027*Math.sin(j),z-.174*k],[x,.354+.014*Math.sin(j),z],
     [x+.011,.309+.016*Math.sin(j),k*.453],[x+.018,.202+.071*Math.sin(3.78*j+k),k*.481]];
    if(prev){
     for(let i=0;i<3;i++){
      flap(0x93815b,prev[i],line[i],prev[i+1]);
      flap(0x9e8966,line[i],line[i+1],prev[i+1])
     }
     if(near)beam(0xb7a47b,prev[1],line[1],.014,.014)
    }
    prev=line
   }
   if(near)for(let i=0;i<15;i++){
    const x=k*(.012-.047*i);
    shard(i%3?0xc89d5c:0x9b774e,x,k*(.333+random()*.082),.118,.094,.165,
      .308+.037*random(),random(),.27)
   }
  }
 }
 function stop(){
  const y=H*.5;
  for(const x of [-2,0,2]){
   // A transverse girder pins two crossed steel sections together.
   for(const dir of sides){
    const z=dir*.126;
    const at=t=>[x+dir*t*.838,y+t*(y-.098),z];
    base(x-dir*.84,z,.32,.39,.06,iron);
    block(rust,x-dir*.836,.064,z,.312,.057,.38);
    if(!near){
     beam(steel,at(-1),at(1),.256,.226);
     beam(ochre,at(.61),at(.78),.261,.232);
     beam(iron,at(.52),at(.604),.261,.232);
     continue
    }
    beam(web,at(-1),at(1),.228,.061);
    for(const side of sides){
     const off=side*.109;
     beam(steel,at(-1),at(1),.04,.216,4,off);
     beam(ochre,at(.61),at(.78),.044,.221,4,off);
     beam(iron,at(.52),at(.604),.044,.221,4,off);
     beam(rust,at(-.98),at(-.85),.043,.22,4,off)
    }
    beam(ochre,at(.61),at(.78),.199,.065);
    beam(edge,at(.978),at(1.002),.253,.227)
   }
   block(web,x,y,0,.221,.076,1.994);
   for(const k of sides){
    block(steel,x,y+k*.105,0,.257,.032,1.997);
    block(ochre,x,y+k*.105,k*.801,.261,.036,.121);
    block(iron,x,y,k*.247,.592,.47,.05);
    if(near){
     block(rust,x,y,k*.275,.507,.359,.02);
     for(const a of sides)for(const b of sides)
      beam(edge,[x+.2*a,y+.127*b,k*.282],[x+.2*a,y+.127*b,k*.313],.057,.057,6)
    }
   }
  }
  if(near)for(const x of [-1,1]){
   const at=t=>[x+t,y-.31+.31*t*t,.295];
   for(let i=0;i<8;i++)beam(iron,at(-1+i*.25),at(-.75+i*.25),.037,.037)
  }
 }
 function nest(){
  const d=.57,front=D-d/2;
  base(0,0,2*W-.068,2*D-.068,.076);
  base(0,front,2*W-.146,d-.133,1.075,0x837257);
  for(const k of sides)base(k*(W-.3),-d/2,.462,2*D-d-.142,.864,0x837257);
  for(let j=0;j<5;j++){
   const n=4+j%2,w=2*W/n;
   for(let i=0;i<n;i++)bag(-W+(i+.5)*w,front,w,d,.233*j,.233,j===4)
   if(j===4)break;
   for(const k of sides)for(let i=0;i<2;i++)
    bag(k*(W-.3),-D+(i+.5)*(2*D-d)/2,.6,(2*D-d)/2,.247*j,.247,j===3)
  }
  if(near){
   for(let i=-3;i<=3;i++)block(i%3?rope:0x705841,i*.246,.089,-.294,.233,.036,1.391);
   for(const [x,z] of [[-.53,-.62],[.53,-.62],[0,.35]]){
    beam(web,[x,.117,z],[0,.904,-.043],.079,.083);
    block(iron,x,.119,z,.175,.047,.133)
   }
   block(olive,-.65,.261,-.188,.282,.313,.579,.75);
   block(web,-.65,.416,-.188,.298,.038,.601);
   for(const k of sides)block(rope,-.65,.286,-.188+k*.178,.297,.321,.038);
  }
  block(web,0,.606,-.042,.129,1.178,.131);
  block(olive,0,1.18,-.042,.332,.122,.303);
  block(iron,0,1.335,-.043,.24,.214,.701,.61);
  block(steel,0,H-.051,-.101,.203,.079,.456);
  beam(iron,[0,1.349,.2],[0,1.349,.975],.087,.087,near?10:4);
  block(olive,-.288,1.218,-.023,.278,.304,.322,.57);
  if(!near)return;
  block(web,-.285,1.379,-.023,.29,.034,.333);
  for(let i=0;i<6;i++){
   const x=-.275+i*.031;
   block(0xbd9255,x,1.391+.026*Math.sin(i*.629),-.006,.024,.029,.14)
  }
  for(const k of sides){
   block(web,k*.118,1.31,-.404,.063,.061,.172);
   block(0x73492f,k*.118,1.278,-.495,.062,.196,.063);
   for(let i=0;i<4;i++)block(steel,k*.122,1.348,i*.074+.008,.012,.077,.02)
  }
  for(let j=0;j<6;j++)beam(web,[0,1.349,.31+j*.061],[0,1.349,.341+j*.061],.113,.113,8);
  beam(steel,[0,1.349,.839],[0,1.349,.981],.121,.121,10);
  beam(0x101615,[0,1.349,.981],[0,1.349,.987],.083,.083,10);
  block(web,0,1.412,.782,.039,.134,.056)
 }
 function cover(){
  // Earth-filled wire baskets, braced corners and a rough gravel cap.
  const width=2*W/4;
  base(0,0,W*2-.114,D*2-.094,H-.172);
  for(let j=0;j<4;j++){
   const x=(j-1.5)*width,p=ring(x,-.11,0,width-.04,2*D-.052,.073),
     q=ring(x,H-.106,0,width-.053,2*D-.055,.09);
   join(p,q,j%2?0x97815d:0xa59271,.38,1.04);
   cap(q,0x6a5844);
   for(const k of sides){
    block(steel,x,H-.094,k*(D-.045),width-.016,.079,.071);
    block(web,x+k*(width*.5-.045),H-.094,0,.074,.084,2*D-.068);
    const z=k*(D-.022);
    for(const a of sides)block(steel,x+a*(width*.5-.059),H*.48,z,.065,H-.06,.039);
    if(near){
     for(let i=-3;i<=3;i++)block(web,x+i*.181,H*.47,z,.014,H-.121,.015);
     for(let i=0;i<9;i++)block(web,x,.108+i*.217,z+k*.009,width-.12,.014,.012);
    }
   }
   if(near&&(j===0||j===3))for(let i=0;i<9;i++)
    block(web,x+(j===0?-1:1)*(width*.5-.019),.108+i*.217,0,.024,.019,2*D-.133)
   if(near)for(let i=0;i<6;i++){
    const X=x+(i%3-1)*.434,z=(i<3?-1:1)*.493;
    const a=ring(X,H-.118,z,.419,.274,.06),b=ring(X,H-.064+random()*.055,z,.294,.169,.053);
    join(a,b,i%2?rope:0x75604a);cap(b,i%2?0x91795d:0x826f55)
   }
   bag(x,0,width*.918,.692,H-.163,.163,true)
  }
 }
 function barricade(){
  // Chamfered precast barriers with a wide kick, lifting slots and
  // alternating road stripes on both faces.
  for(const k of sides){
   const x=k*W/2;
   const foot=ring(x,-buried,0,W-.012,2*D-.012,.058);
   const step=ring(x,.152,0,W-.012,2*D-.012,.058);
   const shoulder=ring(x,.473,0,W-.044,.423,.056);
   const rail=ring(x,H-.046,0,W-.044,.36,.048);
   const lid=ring(x,H,0,W-.118,.274,.023);
   join(foot,step,0x827c6f,.36,.87);join(step,shoulder,0xaaa797,.74,1);
   join(shoulder,rail,0xb5b09f,.72,1);join(rail,lid,0xafab9d);cap(lid,0xbdb9b2);
   for(const s of sides){
    function mark(a,b,y,z,dx,col){
     const A=[x+a,y,s*z],B=[x+b,y,s*z],C=[x+b+dx,.96,s*.19],F=[x+a+dx,.96,s*.19];
     if(s===1)face(col,A,B,C,F);else face(col,B,A,F,C)
    }
    mark(-.99,.99,.561,.21,0,iron);
    for(let i=0;i<5;i++)mark(-.971+.37*i,-.788+.37*i,.561,.213,.268,ochre);
    if(near)for(const sign of sides){
     block(iron,x+sign*.65,.075,s*.49,.255,.136,.02);
     beam(steel,[x+sign*.79,.994,s*.175],[x+sign*.79,.994,s*.196],.05,.05,6)
    }
   }
  }
 }
 function shatteredBarrier(){
  // Crushed aggregate collects in the joint of the two precast segments.
  base(0,0,.084,.631,.214,0x71695e);
  shard(0x928c7a,.017,.038,.248,.411,.206,.347,.317);
  for(const k of sides){
   const x=k*W/2;
   const foot=ring(x,-buried,0,W-.012,2*D-.012,.058);
   const step=ring(x,.152,0,W-.012,2*D-.012,.058);
   const shoulder=ring(x,.318,0,W-.047,.672,.034);
   join(foot,step,0x766f63,.36,.87);join(step,shoulder,0xa29881,.74,1);cap(shoulder,0x756f64);
   // A broken crest goes in and out along the road. Split the top at a
   // rough centre line to catch the sun on individual fracture faces.
   const profile=k===1?[.551,.579,.452,.388,.407,.49,.583,.646,.61,.477,.493]:
    [.541,.615,.591,.484,.451,.361,.389,.501,.558,.481,.517];
   const stations=profile.map((y,i)=>{
    const X=x+(i-5)*.211;
    return [[X,.299,.312],[X,y-.028,.237+random()*.043],
     [X,(k===1&&i===7)?H:y+.019,-.055+random()*.103],
     [X,y-.054*random(),-.232-random()*.051],[X,.299,-.312]]
   });
   for(let j=0;j<stations.length-1;j++){
    const a=stations[j],b=stations[j+1];
    for(let i=0;i<4;i++){
     const hue=i===0||i===3?0x9b9686:(i+j)%3?0xc0b9a6:0x817965;
     splitQuad(hue,a[i],b[i],b[i+1],a[i+1])
    }
    // Short spalls taper down the fractured face. Each lies on one of
    // the existing triangles, leaving the sight line above the rim open.
    if(near&&j%3!==1)for(const s of sides){
     const i=s>0?1:3,corner=s>0?a[0]:b[4];
     const fissure=(t,v)=>a[i].map((p,k)=>(p*(1-t)+b[i][k]*t)*(1-v)+corner[k]*v+(k===2?.002*s:0));
     const L=fissure(.34,.005),R=fissure(.484,.005),Q=fissure(.57,j%2?.74:.4);
     if(s>0)face(0x594e42,L,Q,R);else face(0x594e42,L,R,Q)
    }
   }
   for(const s of sides){
    const e=stations[s>0?0:10];
    cap(s>0?e:[...e].reverse(),0x918b7d);
    for(const a of sides){
     block(iron,x+a*.65,.075,s*.494,.255,.136,.011);
     if(near)for(let i=0;i<4;i++){
      const X=x+.18*(i-1.5)+a*.629;
      shard(i%3?0xaca591:0x776e62,X,s*.39,.145,.106,.152,.255+.049*random(),random(),.46)
     }
    }
    for(let i=0;i<6;i++){
     if((i+k+2)%4===0)continue;
     const l=x-.942+i*.325,r=l+.132;
     const A=[l,.197,s*.46],B=[r,.197,s*.46],C=[r+.08,.301,s*.359],E=[l+.08,.301,s*.359];
     if(s>0)face(i%2?0xbe9242:iron,A,B,C,E);else face(i%2?0xbe9242:iron,B,A,E,C)
    }
   }
   for(const s of sides){
    const a=k>0?-.354:-.066,z=s*.118;
    const p=[x+a-.414,.281,z],q=[x+a-.205,.561+.03*s,z-.024],r=[x+a+.073,.592-.034*k,z+.033],
      t=[x+a+.429,.288,z];
    const bar=(A,B)=>beam(s<0?rust:iron,A,B,.027,.027,near?6:4);
    bar(p,q);bar(q,r);bar(r,t);
    if(near){
     bar([x+a+.033,.283,z],[x+a+.048,.607,z]);
     bar([x+a+.048,.607,z],[x+a+.155,.626,z+.029])
    }
   }
  }
 }
 function crates(){
  base(0,0,2*W-.072,2*D-.063,.073,0x503c28);
  for(let i=-3;i<=3;i++)block(0x936941,i*.453,.103,0,.417,.066,2*D-.034,.69);
  const h=(H-.136)*.5;
  for(const side of sides)for(let i=-1;i<=1;i++){
   const x=i*1.056,z=side*.56;
   for(let j=0;j<2;j++){
    if(j&&(i===0&&side===1||i===-1&&side===-1))continue;
    const y=.136+h*(j+.5),wood=(i+j+side)%2===0;
    const c=wood?0xaa8256:0x58654c,frame=wood?0xc59c66:0x737c59;
    block(c,x,y,z,.993,h-.029,1.032,.51);
    block(frame,x,y+h*.5-.039,z,1.021,.063,1.065,.78);
    block(wood?0x886340:web,x,y-h*.5+.031,z,1.021,.074,1.065);
    for(const k of sides){
     const a=x+k*.384;
     block(wood?0x86613c:iron,a,y+h*.5-.016,z,.054,.032,1.088);
     block(frame,x+k*.466,y,z+side*.542,.091,h-.065,.055);
     if(!near)continue;
     block(web,a,y,z+side*.529,.043,h-.019,.029);
     block(frame,x+k*.507,y,z+side*.432,.029,h-.082,.124);
     block(iron,x+k*.511,y+.036,z,.027,.116,.301);
     block(edge,x+k*.528,y+.047,z,.012,.034,.194)
    }
    if(!near)continue;
    if(wood){
     for(let l=-1;l<=1;l++)
      block(0x724b2f,x,y+h*.5-.01,z+l*.267,.943,.012,.012);
     beam(frame,[x-.4,y-h*.35,z+side*.549],[x+.4,y+h*.35,z+side*.549],.095,.038);
     if(j)beam(frame,[x-.4,y-h*.35,z-side*.538],[x+.4,y+h*.35,z-side*.538],.078,.022)
    }
    else{
     block(iron,x,y+.067,z+side*.522,.382,.142,.052);
     block(edge,x,y+.077,z+side*.55,.237,.051,.015)
    }
    block(0xe4dac0,x-.186,y+.145,z+side*.523,.205,.103,.016);
    for(let p=0;p<3;p++)block(0x514c3c,x-.21,y+.126+p*.021,z+side*.534,.119,.009,.009)
   }
  }
 }
 function debris(){
  // Deep core with broken slabs, uneven scree and exposed reinforcement.
  const paints=[0x827b6d,0x939082,0xb9ae9c,0x625e55,0x776756,0xa86f53,0x614f44];
  const a=ring(0,-buried,0,2*W,2*D,.29),b=ring(0,.081,0,2*W-.074,2*D-.065,.361),
   c=ring(-.103,.327,.065,3.11,1.68,.412),d=ring(.02,.673,-.024,1.528,.956,.237);
  join(a,b,0x544a41,.39,.85);join(b,c,0x776859,.51,.94);join(c,d,0x716962);cap(d,0x706553);
  for(let j=0;j<(near?124:45);j++){
   const chip=j>=45;
   const x=chip?(random()-.5)*4.04:(j%9-4)*.469+(random()-.5)*.1;
   const z=chip?(random()-.5)*2.36:(Math.floor(j/9)-2)*.502+(random()-.5)*.095;
   const r=Math.max(Math.abs(x)/W,Math.abs(z)/D);
   const h=.908-.731*r*r+(chip?.04:0)+(random()-.5)*.122;
   const w=chip?.114+.225*random():.364+.283*random(),f=chip?.095+.221*random():.314+.242*random();
   const yaw=(random()-.5)*1.7,c=Math.cos(yaw),s=Math.sin(yaw);
   const bottom=ring(0,.042,0,w,f),top=ring(.053,0,-.032,w*(.53+random()*.45),f*.759);
   for(const p of top)p[1]=Math.min(H-.036,h+(random()-.53)*(chip?.136:.315));
   for(const set of [bottom,top])for(const p of set){
    const X=x+p[0]*c+p[2]*s,Z=z+p[2]*c-p[0]*s;
    p[0]=Math.max(-W,Math.min(W,X));p[2]=Math.max(-D,Math.min(D,Z))
   }
   const col=paints[j%paints.length];join(bottom,top,col,.32,.91);
   face(col,top[0],top[1],top[2],null,.94);face(col,top[0],top[2],top[3])
  }
  beam(0xb8b3a6,[-.951,.844,.198],[.223,H-.084,-.034],.156,.47);
  if(near)for(const k of sides){
   beam(rust,[.14,.849,k*.135],[1.102,.793,k*.292],.028,.028,5);
   beam(rust,[1.102,.793,k*.292],[1.35,.931,k*.319],.028,.028,5)
  }
 }
 function compacted(){
  // Broad sunken paving slabs, crushed brick and small angular chippings.
  const a=ring(0,-buried,0,2*W,2*D,.23),b=ring(0,.092,0,2*W-.06,2*D-.056,.22),
   c=ring(-.027,.206,.051,3.748,2.003,.396);
  join(a,b,0x514843,.41,.65);join(b,c,0x6f6557,.67,.94);cap(c,0x60564e);
  const tones=[0x877968,0x59534c,0xa79784,0x805541,0x70665c];
  for(let i=0;i<32;i++){
   const x=(i%8-3.5)*.517,z=(Math.floor(i/8)-1.5)*.593;
   const peak=.462-.078*x*x-.116*z*z;
   shard(tones[i%5],x,z,.461,.442,.034,Math.max(.143,peak)+random()*.053,(random()-.5)*.568,.32)
  }
  shard(0xb8afa0,-.537,.113,1.141,.663,.146,H,-.281,.063);
  shard(0x908877,.651,-.204,.898,.741,.158,.488,.177,.174);
  beam(0xafa591,[-1.19,.454,.067],[-.252,H-.026,-.176],.046,.168);
  if(!near)return;
  for(let i=0;i<96;i++){
   const x=(i%12-5.5)*.363+(random()-.5)*.076,z=(Math.floor(i/12)-3.5)*.308+(random()-.5)*.089;
   const peak=.409-.053*x*x-.123*z*z;
   shard(tones[(i+2)%5],x,z,.107+random()*.114,.084+random()*.118,.062,
    Math.max(.124,peak)+random()*.105,random()*2,.49)
  }
  for(let i=0;i<7;i++)
   shard(i%2?0x985e46:0x744331,-.671+.256*i,.745+.072*Math.sin(i),.237,.123,.146,
    .373+.052*Math.cos(i),.3*Math.cos(i),.28)
 }
 function tower(){
  const zinc=0x69736a,paint=0x586448,wood=0x9f895d,post=1.171;
  // A braced steel trestle with four independent shoes set into the slope.
  for(const i of sides)for(const j of sides){
   const x=i*post,z=j*post;
   base(x,z,.494,.494,.216,0x9a9285);
   block(web,x,3.012,z,.166,5.661,.166);
   if(near){
    block(steel,x,.25,z,.359,.093,.359);
    for(const y of [.444,2.063,3.738,4.954,5.635])
     block(zinc,x,y,z,.208,.163,.208);
    for(const dx of sides)for(const dz of sides)
     block(iron,x+.132*dx,.311,z+.132*dz,.041,.043,.041)
   }
  }
  for(const s of sides)for(const axis of [0,1]){
   const at=(x,y,z)=>axis?[s*z,y,x]:[x,y,s*z];
   function rail(col,x,y,z,w,h,d){
    block(col,...at(x,y,z),axis?d:w,h,axis?w:d)
   }
   for(const y of [2.066,3.75])
    rail(steel,0,y,post,2.413,.153,.149);
   for(let j=0;j<2;j++){
    const y=.431+1.631*j;
    beam(zinc,at(-post,y,post-.058),at(post,y+1.63,post-.058),.097,.092);
    if(near)beam(0x515d54,at(post,y,post+.057),at(-post,y+1.63,post+.057),.097,.092)
   }
   // The landing has an open observation slit on all four sides.
   const access=s===-1&&axis===0;
   if(access){
    for(const side of sides)rail(paint,.841*side,4.437,1.217,.789,.823,.107)
   }else rail(paint,0,4.437,1.217,2.48,.823,.107);
   rail(steel,0,5.67,post,2.523,.144,.151);
   if(access)for(const side of sides)rail(wood,.843*side,4.897,1.202,.871,.099,.228);
   else rail(wood,0,4.897,1.202,2.56,.099,.228);
   if(!near)continue;
   rail(zinc,0,3.916,1.391,2.759,.123,.103);
   for(let i=-4;i<=4;i++){
    if(access&&Math.abs(i)<2)continue;
    rail(0x424e39,i*.257,4.435,1.274,.034,.767,.032)
   }
   for(const a of sides){
    rail(wood,.697*a,5.303,post,.055,.758,.077);
    beam(zinc,at(1.188*a,3.118,post),at(.476*a,3.819,post),.081,.081);
    rail(ochre,1.057*a,3.919,1.455,.267,.079,.031);
    for(const y of [2.064,3.731])rail(edge,post*a,y,1.297,.065,.064,.04)
   }
  }
  block(iron,0,3.895,0,2.88,.17,2.75);
  block(wood,0,4.012,0,2.77,.083,2.686);
  for(const k of sides){
   block(zinc,.353*k,2.221,-1.396,.064,4.556,.071);
   base(.353*k,-1.396,.154,.129,.149,web);
   if(near){
    for(let i=0;i<4;i++)block(steel,.353*k,.504+1.086*i,-1.29,.071,.073,.257);
    beam(ochre,[.353*k,4.413,-1.396],[.353*k,4.646,-1.213],.055,.055)
   }
  }
  for(let i=0;i<(near?14:9);i++)block(edge,0,.256+i*(near?.284:.46),-1.392,.694,.044,.054);
  const rim=ring(0,5.74,0,2*W-.016,2*D-.016,.126),eaves=ring(0,5.851,0,2*W,2*D,.128);
  const peak=ring(0,H,0,.923,.994,.093);
  join(rim,eaves,iron);join(eaves,peak,0x647454,.69,1);cap(peak,0x697b58);cap(rim.reverse(),web);
  if(!near)return;
  for(const x of sides)for(const z of sides)
   beam(zinc,[x*1.414,5.853,z*1.414],[x*.437,H-.036,z*.451],.053,.047);
  // Hooded signal lamp and a small optics case on the front railing.
  block(iron,0,5.641,1.325,.259,.148,.21);
  block(0xdfc889,0,5.631,1.444,.19,.077,.04);
  block(web,0,5.719,1.355,.304,.037,.266);
  block(iron,-.542,5.012,1.177,.282,.152,.239);
  for(const x of [-.604,-.473]){
   beam(web,[x,5.105,1.055],[x,5.105,1.367],.097,.097,8);
   beam(0x273538,[x,5.105,1.364],[x,5.105,1.391],.072,.072,8)
  }
 }
 function aid(){
  // Canvas dressing station. The green first-aid mark is visible from the
  // command camera and on both approaches to the open entrance.
  const white=0xeeeeda,green=0x217453,wall=0x738062,piping=0x555c44;
  base(0,0,3.642,3.496,.225,piping);
  block(wall,0,.975,0,3.548,1.792,3.413,.53);
  const rim=ring(0,1.781,0,3.898,3.784,.169);
  const hem=ring(0,1.885,0,2*W-.02,2*D-.02,.179);
  const shoulder=ring(0,2.313,0,3.109,3.873,.144);
  const ridge=ring(0,H-.061,0,1.713,3.662,.103);
  join(rim,hem,piping);join(hem,shoulder,0x89936d,.72,.98);
  join(shoulder,ridge,0x939c79);cap(ridge,0x879269);cap(rim.reverse(),web);
  block(white,0,H-.047,0,1.558,.035,1.574);
  block(green,0,H-.016,0,1.222,.032,.379);
  for(const k of sides)block(green,0,H-.016,k*.403,.379,.032,.431);
  for(const s of sides){
   const Z=z=>s*z;
   block(0x202b25,0,.875,Z(1.719),1.313,1.721,.04);
   block(0x565d49,0,.104,Z(1.855),1.559,.172,.281);
   for(const k of sides){
    block(piping,k*.685,.956,Z(1.741),.084,1.693,.089);
    const z=k*.854;
    block(piping,s*1.789,1.166,z,.046,.619,1.149);
    block(0x394b47,s*1.819,1.159,z,.045,.495,1.014,.57);
    if(!near)continue;
    // Tied-back canvas flaps, poles and straps.
    const tip=[k*.527,.792,Z(1.798)];
    flap(0x899470,[k*.289,1.672,Z(1.752)],[k*.682,1.747,Z(1.754)],tip);
    flap(wall,tip,[k*.677,1.753,Z(1.761)],[k*.701,.193,Z(1.8)]);
    flap(0x93a27c,tip,[k*.701,.193,Z(1.791)],[k*.346,.172,Z(1.793)]);
    block(rope,k*.603,.807,Z(1.793),.18,.067,.079);
    block(steel,k*1.755,.902,Z(1.706),.072,1.81,.069);
    beam(rope,[k*1.71,1.819,Z(1.788)],[k*1.939,.094,Z(1.945)],.034,.034);
    base(k*1.939,Z(1.945),.097,.093,.191,iron);
    block(0x9ca887,s*1.842,1.489,z,.181,.071,1.214);
    block(0x91a17c,s*1.849,1.158,z,.049,.044,1.008);
    for(const j of [-1,0,1])block(wall,s*1.853,1.173,z+.25*j,.044,.511,.041);
    for(const j of [-1,1])block(piping,s*1.827,1.524,z+.373*j,.228,.064,.057)
   }
   const x=s*1.153;
   block(white,x,1.168,Z(1.724),.682,.688,.051);
   block(green,x,1.168,Z(1.76),.537,.17,.036);
   for(const k of sides)block(green,x,1.168+k*.177,Z(1.76),.17,.187,.036);
   beam(0xa5a47e,[-.738,1.729,Z(1.817)],[.738,1.729,Z(1.817)],.175,.175,near?10:4);
   if(!near)continue;
   for(const k of sides)beam(piping,[k*.396-.038,1.729,Z(1.817)],[k*.396+.038,1.729,Z(1.817)],.188,.188,10);
   for(let i=-2;i<=2;i++){
    const z=i*.733;
    beam(0x758060,[s*1.975,1.891,z],[s*1.551,2.32,z],.033,.038);
    beam(0x758060,[s*1.551,2.32,z],[s*.842,H-.059,z],.034,.038);
    block(piping,s*1.78,.915,z,.047,1.695,.048)
   }
   // Sealed field cases on a short timber pallet.
   base(-x,Z(1.848),.781,.293,.096,rope);
   block(0x576046,-x,.329,Z(1.847),.683,.469,.274,.78);
   block(0x88855f,-x,.559,Z(1.847),.724,.069,.299);
   block(steel,-x,.361,Z(1.988),.175,.089,.019);
   for(const k of sides)block(web,-x+k*.24,.35,Z(1.848),.058,.508,.301)
  }
 }
 const build={sand,stop,nest,cover,barricade,crates,debris,tower,aid};
 const remains={sand:tornSand,barricade:shatteredBarrier,debris:compacted};
 (broken?remains:build)[kind]();
 const geo=new T.BufferGeometry();
 geo.setIndex(indices);
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
 geo.setAttribute('color',new T.Uint8BufferAttribute(rgb,3,true));
 geo.setAttribute('normal',new T.Int8BufferAttribute(normal,3,true));
 return geo
}
export function buildPose(b,fraction){
 // Keep the skirt buried even while a structure is under construction.
 return (fraction*b.h+buried)/(b.h+buried)
}
