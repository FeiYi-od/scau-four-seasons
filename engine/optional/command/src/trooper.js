// Wushan exercise | original figures. Single skin and shared materials across each fireteam.
// Metres, +Z forward. Shape sections use radii rather than full widths.
import * as T from 'three';
import {legLength as L,bootHeight as ankle,legSolver,ease,stroke,crawlMeters,strideMeters} from './trooperIK.js';
const {sin,cos,PI,abs,max,min,sqrt,pow}=Math, tau=PI*2;
const V=T.Vector3, sides=[-1,1], cache=new Map(), colours=new Map();
const black=0x202223, charcoal=0x343633, rubber=0x20211e, iron=0x42484a, dust=0x8b816a;
const palettes=[
 {camo:[0x818f72,0x516553,0xbab89c,0x34433f,0x737862],cloth:0x7e866d,tape:0x62654e,hem:0xa8aa8a,web:0x505744,pack:0x6c795c,tag:0x289fe9,shine:0xa7e2ff},
 {camo:[0xa29073,0x746846,0xd0c3a1,0x4c4438,0x907e59],cloth:0x937e60,tape:0x807057,hem:0xc4af84,web:0x584e37,pack:0x8b7859,tag:0xe85339,shine:0xffb17c}
];
// Four atlas strips share colour, roughness and metalness lookup. No network resources.
function uniform(team){
 const k='material'+team;
 if(cache.has(k))return cache.get(k);
 const n=256,texels=n*n*2,rgb=new Uint8Array(texels*4),orm=new Uint8Array(texels*4);
 let state=19571;
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
 const field=new Float32Array(n*n);
 for(let i=0;i<field.length;i++)field[i]=random();
 const value=(x,z)=>field[(x&255)+((z&255)<<8)];
 const noise=(x,y,q)=>{
   let a=x/q,b=y/q,i=a|0,j=b|0;a-=i;b-=j;
   return (value(i,j)*(1-a)+value(i+1,j)*a)*(1-b)+(value(i,j+1)*(1-a)+value(i+1,j+1)*a)*b
 };
 for(let y=0;y<2*n;y++)for(let x=0;x<n;x++){
  const u=x&~1,v=y&~1,i=(x+y*n)*4;
  let c=0xffffff,r=225,m=0,grit=0;
  if(y<n){
   const f=noise(u,v,32)*.42+noise(u,v,16)*.31+noise(u,v,8)*.16+noise(u,v,4)*.11;
   c=palettes[team].camo[f>.648?3:f>.54?1:f>.451?0:f>.389?4:2];
   grit=(random()-.51)*20+(((x^y)&1)?3:-3);
  }else if(y<380){
   // Desaturated fabric wear and a fine weave on the carrier panels.
   grit=-30*random()-24*noise(x,y,8)-(((x^y)&1)?4:0);
   r=214;m=6;
  }
  else if(y<422){r=118;m=142}
  else if(y<460){r=46;m=72}
  else r=196;
  for(let j=0;j<3;j++)rgb[i+j]=min(255,max(0,((c>>(16-j*8))&255)+grit));
  rgb[i+3]=orm[i]=orm[i+3]=255;orm[i+1]=r+grit;orm[i+2]=m;
 }
 function texture(buf,srgb){
  const t=new T.DataTexture(buf,n,n*2);
  if(srgb)t.colorSpace=T.SRGBColorSpace;
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t
 }
 const aux=texture(orm,false),mat=new T.MeshStandardMaterial({map:texture(rgb,true),vertexColors:true,roughnessMap:aux,metalnessMap:aux,roughness:1,metalness:1});
 cache.set(k,mat);return mat
}
const rest=.944;
const rig=[
 [-1,0,rest,0],          // pelvis
 [0,0,.057,0],           // spine
 [1,.015,.517,.052],        // neck
 [1,0,.45,.035],        // shoulder girdle and weapon
 [0,-.098,0,0],[4,0,-L,0],[5,0,-L,0],
 [0,.098,0,0],[7,0,-L,0],[8,0,-L,0],
 [3,0,0,0],[3,0,0,0]    // elbow offsets, with the hands bound to the weapon
];
const rawCube=new T.BoxGeometry();
function createGeometry(team,low,variant){
 const key=[team,low,variant].join('/');
 if(cache.has(key))return cache.get(key);
 const p=palettes[team],positions=[],idx=[],joints=[],weights=[],rgb=[],uv=[];
 const jointsWorld=rig.map(([,x,y,z])=>new V(x,y,z));
 rig.forEach(([parent],i)=>{if(parent>=0)jointsWorld[i].add(jointsWorld[parent])});
 const point=new V(),rot=new T.Quaternion(),mat=new T.Matrix4(),axis=new V(0,1,0);
 let joint=0,offset=jointsWorld[0];
 function bone(j){joint=j;offset=jointsWorld[j]}
 function vertex(x,y,z,c,shade=1,u=.5,v=.93){
  positions.push(x+offset.x,y+offset.y,z+offset.z);joints.push(joint,0,0,0);weights.push(1,0,0,0);
  if(!colours.has(c))colours.set(c,new T.Color(c));
  // Reflective recognition tabs stay readable under a tree canopy.
  if(c===p.tag)shade*=1.6;
  const a=colours.get(c);rgb.push(a.r*shade,a.g*shade,a.b*shade);uv.push(u,v);
 }
 function box(c,x,y,z,w,h,d,rx=0,ry=0,rz=0,v=.94){
  mat.makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).scale(point.set(w,h,d)).setPosition(x,y,z);
  const a=rawCube.attributes.position,base=positions.length/3;
  for(let i=0;i<a.count;i++){
   point.fromBufferAttribute(a,i).applyMatrix4(mat);
   vertex(point.x,point.y,point.z,c,.85+.23*a.getY(i),.5,v)
  }
  for(let k of rawCube.index.array)idx.push(base+k)
 }
 // Superelliptic cross-sections allow tailored silhouettes, gathered cuffs and bevelled webbing.
 // [height, radius X, radius Z, centre Z, occlusion, centre X]
 function form(c,x,y,z,rows,steps=12,e=.88,q=null,pattern=false){
  const start=positions.length/3,N=low?min(steps,7):steps;
  const signed=a=>Math.sign(a)*pow(abs(a),e);
  for(let t=0;t<rows.length;t++){
   const [h,w,d,dz=0,shade=1,dx=0]=rows[t];
   for(let i=0;i<=N;i++){
    const a=i*tau/N-PI;
    let r=pattern?1+.035*sin(5*a+25*h+joint)+.027*cos(3*a-17*h):1;
    point.set(dx+signed(sin(a))*w*r,h,dz+signed(cos(a))*d*r);
    if(q)point.applyQuaternion(q);
    let u=.064+.84*i/N, v=.023+.451*t/(rows.length-1);
    if(pattern){
     // Different bias for each cut of fabric keeps motifs from repeating across a seam.
     u+=.036*cos(joint+variant+t*.32);if((joint+variant)&1)u=1-u;
     if((joint+variant)&2)v=.49-v;
    }
    vertex(point.x+x,point.y+y,point.z+z,c,pattern?shade:shade*1.19,u,pattern?v:.565+v*.28);
    if(t&&i){
     const b=start+(t-1)*(N+1)+i-1;
     idx.push(b,b+1,b+N+1,b+1,b+N+2,b+N+1)
    }
   }
  }
  const top=start+(rows.length-1)*(N+1);
  for(let i=1;i<N-1;i++)idx.push(start,start+i+1,start+i,top,top+i,top+i+1)
 }
 const cam=(...args)=>form(0xffffff,...args,null,true);
 function soft(c,x,y,z,w,h,d,bevel=.12){
  if(low){box(c,x,y,z,w,h,d);return}
  const a=w*.5,b=h*.5,m=d*.5,k=min(b,min(m,a))*bevel*2;
  form(c,x,y,z,[[-b,a-k,m-k,0,.56],[k-b,a,m,0,.8],[b-k,a,m],[b,a-k,m-k,0,1.17]],10,.44)
 }
 function link(c,a,b,w,w2=w,cloth=false,n=9){
  const p1=new V(...a),p2=new V(...b),dz=p2.sub(p1),l=dz.length();
  rot.setFromUnitVectors(axis,dz.normalize());
  const r=cloth?
   [[-.014,w*.76,w*.76,0,.72],[.018,w,w],[l*.28,w*1.06,w],[l*.59,w*.95,w],[l*.69,w*.91,w*.87,0,.68],[l*.74,w*.97,w*.94],[l*.91,w2,w2],[l+.012,w2*.81,w2*.87,0,.7]]:
   [[0,w,w],[l,w2,w2]];
  form(c,...a,r,n,.95,rot,cloth)
 }
 const metal=(c,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>box(c,x,y,z,w,h,d,rx,ry,rz,.782);
 // Belt, tucked shirt, side kit.
 bone(0);
 cam(0,0,0,[[-.116,.118,.085,0,.65],[-.073,.183,.108,-.015,.8],[.028,.182,.122],[.092,.154,.104]],14,.78);
 form(p.web,0,.046,0,[[-.034,.189,.132,0,.62],[.035,.191,.136]],14,.61);
 for(let s of sides){
  soft(p.tape,s*.19,.026,-.034,.083,.14,.132);
  if(!low){
   box(p.hem,s*.229,.054,-.034,.011,.022,.118);
   box(p.web,s*.236,.012,-.035,.012,.05,.035);
   box(p.web,s*.092,.042,.134,.035,.07,.013)
  }
 }
 if(!low){metal(iron,0,.046,.137,.094,.051,.019);box(black,0,.046,.151,.041,.023,.008)}
 // Jacket, front and rear inserts, yoke, cummerbund, pouches.
 bone(1);
 cam(0,0,0,[[.012,.154,.114,0,.6],[.088,.176,.119],[.141,.163,.109,0,.81],[.27,.19,.122],[.385,.213,.113],[.451,.205,.099],[.49,.109,.086]],14,.88);
 form(p.web,0,.09,0,[[0,.18,.133,0,.56],[.052,.196,.142],[.185,.207,.148],[.271,.187,.141],[.355,.126,.119]],14,.5);
 soft(p.pack,0,.276,.136,.3,.293,.052);
 for(let s of sides){
  link(p.tape,[s*.108,.421,.13],[s*.145,.46,-.1],.041,.046);
  box(p.tape,s*.113,.372,.148,.061,.13,.033,-.23,0,-s*.088);
  if(!low){
   metal(charcoal,s*.111,.358,.169,.062,.044,.021,-.21);
   box(p.hem,s*.111,.361,.181,.043,.016,.009,-.21);
   for(let j=0;j<3;j++)box(p.tape,s*.199,.136+j*.044,.018,.017,.023,.193);
   soft(p.tape,s*.169,.188,.128,.063,.131,.077)
  }
 }
 if(!low){
  for(let j=0;j<3;j++)box(p.hem,0,.307+j*.038,.165,.147,.015,.009);
  soft(p.web,0,.354,.17,.116,.054,.016);
  box(p.tag,0,.356,.18,.093,.034,.006)
 }
 for(let i=-1;i<2;i++){
  const x=i*.089;
  soft(p.tape,x,.19,.191,.086,.176,.061);
  if(!low){
   box(black,x,.281,.192,.065,.054,.042);
   soft(p.cloth,x,.236,.22,.083,.057,.018);
   box(p.web,x,.177,.226,.026,.092,.013);
   box(p.hem,x,.159,.235,.027,.021,.008)
  }
 }
 // Rear pack. Different load silhouettes make four men legible from behind.
 const pack=variant===1?p.tape:p.pack;
 const back=variant===2?-.287:-.318;
 soft(p.web,0,.266,-.154,.326,.393,.088);
 soft(pack,0,.272,-.221,.305,.37,variant===2?.119:.173);
 if(low)box(p.cloth,0,.216,back,.254,.224,.071);
 else form(p.cloth,0,.216,back,[[-.112,.103,.021,.009,.56],[-.094,.123,.032,.006,.75],[-.026,.13,.04],[.046,.126,.036],[.084,.121,.035,.002,.86],[.093,.121,.037],[.112,.114,.026]],16,.46);
 soft(p.tape,0,.386,back+.008,.255,.098,.067);
 box(charcoal,0,.377,back-.031,.218,.081,.011);
 box(p.tag,0,.377,back-.038,.199,.063,.006);
 if(!low){
  for(let i=0;i<=variant;i++)box(0xd9d6bd,(i-variant*.5)*.021,.377,back-.043,.011,.028,.005,0,0,-.29);
  for(let j=0;j<4;j++)box(p.tape,0,.136+j*.041,back-.038,.235,.02,.008);
  for(let s of sides){
   box(p.web,s*.08,.212,back-.043,.024,.209,.008);
   box(p.hem,s*.084,.279,back-.05,.029,.052,.01);
   metal(charcoal,s*.08,.228,back-.054,.035,.029,.012);
   soft(p.tape,s*.155,.206,-.205,.066,.183,.113);
   for(let j=0;j<2;j++)box(p.web,s*.188,.174+j*.083,-.199,.013,.02,.115)
  }
  if(variant===1||variant===3){
   link(p.cloth,[-.149,.443,-.219],[.149,.443,-.219],.048);
   for(let s of sides)link(p.web,[s*.092-.017,.443,-.219],[s*.092+.017,.443,-.219],.05)
  }
  if(variant!==2){
   soft(charcoal,-.168,.323,-.194,.066,.145,.072);
   link(black,[-.175,.38,-.216],[-.194,.627+(variant===0?.1:0),-.255],.005,.003,false,6)
  }
  box(p.tape,0,.448,-.26,.155,.022,.032);
  // Rolled hydration tail and anchor webbing break up an otherwise flat rear silhouette.
  if(variant===1||variant===2){
   link(p.web,[-.121,.072,-.255],[.121,.072,-.255],.042);
   for(let s of sides)link(p.hem,[s*.069-.009,.072,-.255],[s*.069+.009,.072,-.255],.043)
  }
  for(let s of sides){
   link(p.web,[s*.112,.434,-.253],[s*.149,.32,-.285],.012);
   link(p.tape,[s*.143,.32,-.294],[s*.16,.225,-.234],.011);
   link(p.web,[s*.079,.216,back-.057],[s*.065,.125,back-.072],.007);
   box(charcoal,s*.083,.393,back-.034,.015,.017,.01);
   metal(iron,s*.071,.23,back-.063,.009,.013,.005);
   soft(p.web,s*.115,.153,back-.033,.029,.084,.013)
  }
  for(let j=0;j<3;j++)box(p.hem,0,.208-j*.04,back-.044,.12,.009,.007)

 }
 // Hood and folded collar.
 form(p.tape,0,.458,.024,[[0,.115,.119,0,.53],[.026,.126,.117],[.05,.111,.106,0,.71],[.073,.11,.097],[.084,.087,.086]],13);


 // Balaclava and curved protective lenses. Rear shroud extends below helmet rim.
 bone(2);
 form(charcoal,0,0,0,[[-.046,.066,.068,0,.58],[.044,.074,.083,.009],[.067,.071,.1,.019],[.119,.087,.108,.009],[.184,.088,.101]],14,.82);
 form(p.web,0,.031,0,[[0,.06,.071,.023],[.014,.071,.085,.025],[.042,.084,.092,.03,1.15],[.065,.081,.091,.025,.72]],14,.84);
 if(!low){
  for(let i=0;i<3;i++)box(p.tape,0,.054+i*.009,.117,.072-i*.008,.004,.007);
  for(let s of sides){
   soft(0xaa8060,s*.039,.11,.102,.069,.046,.021);
   box(black,s*.045,.114,.106,.101,.061,.035,.019,s*.33);
   box(0x334852,s*.045,.114,.121,.086,.045,.019,.026,s*.33,0,.85);
   box(0x8da49d,s*.045,.129,.131,.077,.006,.004,0,s*.33,0,.85);
   box(0x49616a,s*.062,.105,.127,.03,.009,.005,0,s*.33,0,.85);
   link(black,[s*.073,.062,.079],[s*.095,.115,-.004],.011);
   soft(p.web,s*.097,.106,-.013,.04,.109,.088);
   soft(p.cloth,s*.114,.106,-.015,.029,.077,.062);
   box(black,s*.127,.1,-.009,.012,.04,.026)
  }
  link(charcoal,[-.105,.092,.023],[-.067,.052,.129],.006,.005,false,6);
  link(black,[-.068,.052,.128],[-.042,.052,.133],.01,.009)
 }else box(0x202e33,0,.112,.09,.18,.054,.057);
 form(black,0,0,-.006,[[.124,.112,.135],[.146,.119,.14]],16);
 cam(0,0,-.006,[[.133,.118,.146,0,.72],[.14,.126,.15],[.16,.125,.147],[.197,.117,.131,-.004],[.222,.094,.112,-.004],[.241,.063,.073,-.006],[.25,.021,.027]],18,.96);
 soft(p.web,0,.129,-.119,.153,.065,.053);
 if(!low){
  box(p.web,0,.098,-.142,.107,.027,.018);
  box(black,0,.084,-.148,.067,.007,.012)
 }
 box(p.tag,0,.144,-.155,.132,.032,.007);
 box(p.tag,0,.244,-.044,.071,.009,.064,.334);
 if(!low){
  // Rails, shroud and IR patch.
  for(let s of sides){
   metal(charcoal,s*.118,.158,.001,.014,.026,.136,-.103);
   box(p.hem,s*.123,.163,-.005,.009,.014,.114,-.103);
   for(let j=-1;j<=1;j++)metal(iron,s*.129,.163+.004*j,-.006-.041*j,.006,.009,.01);
   box(p.web,s*.074,.209,.001,.018,.045,.139,0,0,-s*.68)
  }
  box(p.web,0,.227,-.044,.077,.026,.101,.334);
  metal(black,0,.165,.134,.059,.063,.02,-.188);
  metal(iron,0,.17,.147,.038,.029,.019,-.188);
  box(0xc4c8b3,0,.139,-.16,.045,.006,.007)
 }
 // Shoulders, elbows, wrists, gloves and rifle share a pivot so the grip cannot drift.
 bone(3);
 for(let s of sides){
  const begin=joints.length;
  const a=[s*.194,-.018,-.019],b=s===1?[.264,-.236,.086]:[-.245,-.218,.18],
        c=s===1?[.129,-.068,.286]:[.044,-.036,.493];
  link(0xffffff,a,b,.087,.069,true,11);
  link(0xffffff,b,c,.066,.049,true,10);
  link(p.tape,b,[b[0],b[1]-.034,b[2]-.03],.068,.054);
  const t=s===1?.036:.076;
  soft(p.web,s*.266,-.091,t,.031,.121,.113);
  box(p.tag,s*.285,-.077,t,.014,.072,.106,-.3);
  if(!low){
   box(p.shine,s*.294,-.059,t-.006,.006,.009,.083,-.3);
   for(let j=0;j<3;j++)metal(iron,s*.265,-.247-j*.008,b[2]+.001,.061,.011,.019);
   const p1=new V(...c),p0=new V(...b);
   link(black,new V().lerpVectors(p1,p0,.02).toArray(),new V().lerpVectors(p1,p0,.14).toArray(),.051)
  }
  // Weight the sleeve toward its elbow, leaving both grips and shoulders fixed.
  for(let i=begin;i<joints.length;i+=4){
   const j=3*i/4,x=positions[j]-offset.x,y=positions[j+1]-offset.y,z=positions[j+2]-offset.z;
   const d=Math.hypot(x-b[0],y-b[1],z-b[2]);
   const w=Math.round(255*max(0,min(1,(.247-d)/.17)))/255;
   joints[i+1]=s<0?10:11;weights[i]=1-w;weights[i+1]=w
  }
  soft(charcoal,...c,.096,.095,.114,.22);
  if(!low){
   for(let j=0;j<4;j++)soft(p.web,c[0]-.022*s,c[1]+.032-j*.019,c[2]+.044,.081,.017,.024);
   link(p.tape,[c[0],c[1]+.018,c[2]-.03],[c[0]-.018*s,c[1]+.053,c[2]+.034],.019,.016)
  }
 }
 const gx=.098;
 metal(black,gx,.012,.164,.064,.065,.24);
 metal(iron,gx,.012,.33,.065,.076,.239);
 box(charcoal,gx,-.046,.291,.04,.116,.05,.247);
 metal(black,gx,-.071,.382,.049,.159,.076,-.18);
 metal(charcoal,gx,.009,.54,.057,.067,.241);
 link(iron,[gx,.012,.632],[gx,.012,.782],.014,.013);
 link(black,[gx,.012,.752],[gx,.012,.817],.022,.021);
 metal(black,gx,.062,.342,.049,.033,.101);
 link(black,[gx,.089,.29],[gx,.089,.408],.031,.027);
 if(!low){
  for(let s of sides){
   metal(p.web,gx+s*.028,.004,.54,.012,.046,.188);
   for(let j=0;j<6;j++)metal(rubber,gx+s*.035,.006,.478+j*.025,.004,.011,.019)
  }
  for(let j=0;j<8;j++)metal(black,gx,.051,.427+.026*j,.038,.012,.016);
  box(0x425664,gx,.089,.41,.032,.034,.003,0,0,0,.85);
  for(let s of sides){
   metal(charcoal,gx+s*.033,.009,.337,.005,.044,.098);
   metal(iron,gx+s*.036,.018,.337,.007,.012,.061);
   for(let k=0;k<3;k++)metal(iron,gx+s*.027,-.038-.036*k,.39+.006*k,.009,.014,.055,-.18);
   link(iron,[gx+s*.025,.089,.348],[gx+s*.04,.089,.348],.016,.014)
  }
  metal(black,gx,.061,.628,.015,.037,.015);
  metal(iron,gx,.073,.203,.037,.042,.016);
  // Sling.
  link(p.web,[-.127,.03,.035],[-.052,-.118,.215],.013,.011,false,6);
  link(p.web,[-.052,-.118,.215],[.087,-.113,.345],.011,.011,false,6)
 }
 // Reinforced trousers, articulated kneepads, gaiters and boots.
 for(let s of sides){
  const j=s===-1?4:7;
  bone(j);
  cam(0,0,0,[[-.456,.072,.073,0,.57],[-.398,.086,.078],[-.367,.077,.084,.007,.8],[-.328,.091,.093,.009],[-.275,.091,.089,.008,.78],[-.251,.088,.091,.018],[-.15,.102,.107,.011],[-.054,.113,.118,0,.87],[.018,.092,.099,0,.66]],12,.84);
  if(!low){
   soft(p.cloth,s*.094,-.213,-.011,.053,.153,.154);
   soft(p.tape,s*.117,-.165,-.011,.024,.059,.154);
   box(p.hem,s*.129,-.19,-.017,.006,.007,.133);
   box(p.web,s*.132,-.2,-.03,.009,.038,.023)
  }
  form(p.web,0,-.347,.01,[[-.018,.09,.086],[.015,.092,.094]],10);
  bone(j+1);
  cam(0,0,0,[[-.359,.057,.063,0,.76],[-.303,.073,.071],[-.289,.067,.066,0,.66],[-.269,.078,.077],[-.235,.068,.071,-.004,.75],[-.163,.084,.089,-.014],[-.09,.077,.083,-.011,.9],[-.046,.083,.084],[.032,.071,.073,0,.73]],12,.88);
  form(p.tape,0,-.021,.068,[[-.089,.043,.028,-.012,.68],[-.039,.07,.035],[.041,.063,.039],[.088,.045,.027,-.013]],10,.71);
  if(!low){
   soft(charcoal,0,-.016,.103,.095,.116,.033,.32);
   for(let k=-1;k<=1;k++)box(p.tape,0,-.018+k*.025,.122,.079,.008,.008);
   form(p.web,0,-.098,-.005,[[-.016,.082,.089],[.017,.082,.088]],10);
   form(p.tape,0,-.297,0,[[-.029,.073,.077],[-.014,.077,.082],[.011,.072,.076]],10)
  }
  form(p.web,0,-.4,0,[[-.062,.054,.068],[.026,.061,.068],[.097,.069,.075]],10,.74);
  bone(j+2);
  form(rubber,0,0,.047,[[-ankle,.059,.134,0,.69],[-.08,.066,.143],[-.055,.066,.141]],12,.56);
  form(p.web,0,0,.048,[[-.056,.064,.139],[-.026,.063,.132],[.006,.057,.106,-.023],[.036,.054,.077,-.041],[.058,.052,.06,-.047]],12,.73);
  if(!low){
   soft(charcoal,0,-.036,.147,.109,.046,.077);
   for(let k=0;k<6;k++)box(0x171817,0,-.087,-.063+k*.044,.108,.009,.022);
   box(black,0,-.029,-.086,.064,.045,.009);
   box(p.tape,0,.005,-.08,.036,.023,.007);
   for(let i=0;i<3;i++)box(dust,0,-.003+i*.017,.132-i*.016,.084,.01,.009,.57)
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setAttribute('skinIndex',new T.Uint8BufferAttribute(joints,4));
 g.setAttribute('skinWeight',new T.Uint8BufferAttribute(weights.map(w=>w*255),4,true));
 g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();cache.set(key,g);return g
}


// Soft contact under the weight-bearing foot; one blended quad for both boots.
const contactGeometry=new T.PlaneGeometry(1,1);
function contact(){
 if(!cache.has('contact')){
  const n=64,d=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const a=(x+.5)/32-1,b=(y+.5)/32-1;
   const f=max(0,1-a*a-b*b),sole=max(0,1-((abs(a)-.198)**2*16+b*b*3.5));
   d.set([12,14,12,110*f*f+54*sole*sole],4*(x+y*n))
  }
  const map=new T.DataTexture(d,n,n);
  map.magFilter=T.LinearFilter;map.needsUpdate=true;
  cache.set('contact',new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}))
 }
 const shadow=new T.Mesh(contactGeometry,cache.get('contact'));
 shadow.rotation.x=-PI/2;shadow.position.set(0,.019,.035);return shadow
}
const flareGeo=new T.OctahedronGeometry(1),flareMat=new T.MeshBasicMaterial({color:0xffca6d,toneMapped:false,blending:T.AdditiveBlending,transparent:true,depthWrite:false});
const stature=[1,.982,1.017,.993];
export const kitScale=style=>stature[style];
export function makeTrooper(team=0,batched=false,style=0){
 let variant=style;
 const root=new T.Group(),phase0=.21*variant+team*.065;
 let low=createGeometry(team,true,variant),high=createGeometry(team,false,variant);
 const skin=new T.SkinnedMesh(high,uniform(team));
 skin.name='Infantry';skin.castShadow=skin.receiveShadow=true;
 const parts=rig.map(([,x,y,z])=>{const b=new T.Bone();b.position.set(x,y,z);return b});
 rig.forEach(([parent],i)=>(parent<0?skin:parts[parent]).add(parts[i]));
 skin.bind(new T.Skeleton(parts));skin.boundingSphere=new T.Sphere(new V(0,.8,0),1.7);
 // Geometry belongs to the soldier's kit. A pooled skeleton can serve a
 // different person next frame without inheriting its previous uniform.
 function setStyle(next){
  if(variant!==next){
   const coarse=skin.geometry===low;
   variant=next;
   low=createGeometry(team,true,next);high=createGeometry(team,false,next);
   skin.geometry=coarse?low:high
  }
  root.name='Patrol '+(team?'R':'B')+(next+1);
  skin.scale.setScalar(kitScale(next))
 }
 setStyle(variant);
 const [hip,spine,head,arms]=parts;
 const muzzle=new T.Group(),flashMesh=new T.Mesh(flareGeo,flareMat);
 muzzle.position.set(.098,.012,.817);flashMesh.position.z=.117;
 arms.add(muzzle);muzzle.add(flashMesh);
 const shade=batched?null:contact();root.add(skin);if(shade)root.add(shade);
 const solve=legSolver(parts,skin,root);
 let phase=phase0,gait=0,crawl=0,previous=null,crouch=0,shoulder=0,knee=0,prone=0,move=0;
 let targetPose=0,startKnee=0,startProne=0,elapsed=0,duration=.36,feet;
 function update(dt=0,speed=0,gunAngle=0,flash=0,clock=0,distance=0,strideClock,pose=0,snap=false,creep=false,ground){
  if(snap)skin.geometry=distance>22.5?low:high;
  else if(distance>24)skin.geometry=low;
  else if(distance<21)skin.geometry=high;
  if(shade)shade.visible=distance<58;
  skin.castShadow=distance<49;
  // Advance by simulation time for paused games and accelerated playback.
  snap=snap||previous===null||clock<previous||clock-previous>.46;
  const delta=previous===null?dt:max(0,min(.35,clock-previous));
  previous=clock;
  const v=abs(speed),want=pose>=3?0:min(1,v/2.75),breath=sin(clock*2.6+variant*2);
  const downPose=pose>=3?pose:0;
  if(snap||targetPose!==downPose){
   startKnee=knee;startProne=prone;elapsed=0;
   duration=downPose===4?.55:targetPose===4?.405:.355;targetPose=downPose
  }
  elapsed=snap?duration:min(duration,elapsed+delta);
  const progress=ease(elapsed/duration);
  knee=startKnee+(+(downPose===3)-startKnee)*progress;
  prone=startProne+(+(downPose===4)-startProne)*progress;
  const rate=snap?1:1-Math.exp(-delta*13);
  gait+=(want-gait)*rate;
  move+=((pose>=3?0:ease((v-.045)/.44))-move)*rate;
  if(strideClock!=null)phase=strideClock/tau%1;
  else if(v>.01)phase=(phase+delta*v/(creep?crawlMeters:strideMeters(v)))%1;
  shoulder+=((pose===1||pose>=3||flash?1:0)-shoulder)*(snap?1:1-Math.exp(-delta*17));
  const wantLow=(pose===2?1:pose===1?.34+.068*variant:0)*(1-move);
  crouch+=(wantLow-crouch)*rate;
  // A supported pull starts only after both elbows are near the ground.
  const effort=creep&&pose===4?min(1,v/.56):0;
  crawl+=(effort-crawl)*rate;
  const pull=ease((prone-.61)/.39)*crawl;
  const lowered=knee+prone,lean=.169*knee+1.22*prone;
  const run=ease((v-.95)/2.45);
  const shift=sin(phase*tau),sway=cos(phase*tau);
  const bob=cos((phase-(.565-.225*run)*.5)*tau*2);
  const liftBody=pull*(.025+.015*bob);
  for(let j=0;j<2;j++){
   const f=(phase+.5*(1-j))%1,raise=sin(PI*max(0,(f-.29)/.71))**2;
   parts[10+j].position.set((j?1:-1)*pull*(.023+.034*raise),.064*raise*pull,crawlMeters*stroke(f,.29)*pull)
  }
  const fall=.389*knee+.782*prone-.24*prone*(1-prone);
  const flex=move*(.024+.012*bob)+gait*(.063+.017*bob);
  hip.position.set(-.029*move*shift+.036*shift*pull,rest+liftBody-(flex+crouch*.245)*(1-lowered)-fall,.019*pull*bob);
  // Individual rigs already have a bounded torso arc. Legacy formations
  // use the group heading and can still turn to face a target behind them.
  const yaw=batched?0:gunAngle*(1-gait);
  hip.rotation.y=yaw-.082*pull*sway;
  spine.rotation.set(.058+.135*gait-.068*flash+.16*crouch+lean,gunAngle-yaw-.06*shift*gait+.17*pull*sway,.026*sway*gait+.065*pull*shift,'YXZ');
  spine.position.y=.057+.0035*breath;
  head.rotation.set(-.022-.102*gait-.13*crouch-lean+.18*prone+.014*breath+.036*flash,.104*sin(clock*.82+variant)*(1-gait)*(1-shoulder),-.04-.023*sway*gait);
  head.position.z=.052-.046*prone;
  head.position.x=.015-.034*prone+.014*flash+.009*shift*gait;
  arms.rotation.set(.022+.34*(1-shoulder)+.048*gait*shift+.006*breath-.16*crouch-lean-.027*knee-.171*prone-.106*flash,.03*gait*shift,.023*gait*sway);
  arms.position.z=.035-.035*flash+.008*prone-.015*pull;
  arms.position.y=.45+.033*pull*(1-bob);
  arms.rotation.y+=.102*pull*sway;
  feet=solve(delta,phase,v,move,run,knee,prone,crouch,pull,snap,ground);
  if(shade)shade.scale.set(1.05+.46*prone,1.02+gait*.36+1.6*prone+.46*knee,1);
  flashMesh.visible=flash>.01;
  if(flashMesh.visible){
   const a=.25*sqrt(min(1,flash));flashMesh.scale.set(.22*a,.25*a,a);flashMesh.rotation.z=clock*21
  }
 }
 update();
 return {root,muzzle,update,setStyle,get feet(){return feet},get prone(){return prone},get knee(){return knee}}
}

// A brigade-only match keeps every rig in the crowd pool, outside the
// vehicle hierarchy. Retire its shared textures when the field is closed.
export function releaseTrooperAssets(){
 for(const asset of cache.values()){
  asset.map?.dispose();asset.roughnessMap?.dispose();asset.dispose()
 }
 cache.clear();colours.clear();
 contactGeometry.dispose();flareGeo.dispose();flareMat.dispose()
}
