// SPDX-License-Identifier: MIT
// Local sign planes have +u to the viewer's right and +v towards the viewer.
function signRelief(face,point,label,x,v,z,w,h,k=57,depth=.014){
 const [coords,front,side]=lettering[label];
 const skin=d=>coords.map(([s,t])=>point(x+w*(s/(1020*label.length)-.5),v+d,z+h*(t/1000+.102)));
 const A=skin(0),B=skin(depth);
 for(let i=0;i<front.length;i+=3){
   const [a,b,c]=[front[i],front[i+1],front[i+2]];
   const fine=typeof detailMode!=='undefined'&&detailMode;
   const ink=label==='黑金卤肉饭'?0x304c9a:label==='兰州拉面'?0x07624f:['炊班主','蒸菜','港式烧腊'].includes(label)?0xffd06b:0xfafafa;
   face(B[a],B[b],B[c],B[a],fine?ink:0xeaeaea,fine&&(label==='餐具回收区'||(typeof hi==='function'&&['港式烧腊','0090汉堡工厂','黑金卤肉饭','粉面','第9味','大骨汤馄饨','悦轻荷','自选轻餐','蒸菜','炊班主','许记麻辣烫','点单','蜜雪冰城'].includes(label)))?68:k);
 }
 for(let i=0;i<side.length;i+=2){
   const a=side[i],b=side[i+1];
   face(A[a],A[b],B[b],B[a],0x797979,k===57?45:k);
   if(label==='黑金卤肉饭'){
     // Narrow white stroke outside the raised blue letters.
     const dx=(coords[b][0]-coords[a][0])*w/(1020*label.length);
     const dz=(coords[b][1]-coords[a][1])*h/1000;
     const r=.012/Math.hypot(dx,dz);
     const edge=(i,s)=>point(x+w*(coords[i][0]/(1020*label.length)-.5)+s*r*dz,
       v+depth-.003,z+h*(coords[i][1]/1000+.102)-s*r*dx);
     if(Number.isFinite(r))face(edge(a,1),edge(b,1),edge(b,-1),edge(a,-1),0xf4f6ff,68);
   }
 }
}

function stairArrival({frame,face,out}){
 const pt=stairFrame.arrival,{box,lathe}=frame(pt),half=stairFrame.recess/2;
 const metal=0x656963,stone=0xa29c93,ivory=0xefece5;
 mark('building',out.length,'广场 · 三楼灯箱与外开门扇');
 // The sill, jambs, door leaves and sign share the same plaza plane.
 box(0,1.03,.018,2*half,2.152,.029,stone,43);
 box(0,-.195,2.465,2*half,.39,1.401,metal,60);
 box(0,.012,2.664,4.76,.024,1.027,ivory,57);
 if(typeof detailMode!=='undefined'&&detailMode)westSign(out,pt,0,0,.032,2.664,4.76,1.027,0);
 else signRelief(face,pt,'西园餐厅三楼',0,.024,2.86,4.38,.671,55,.023);
 for(const s of [-1,1]){
   box(2.393*s,.024,2.65,.032,.045,1.06,stone,45);
   const leaf=2.086*s-(s>0?.42:0);
   box(leaf+.064*s,-.075,.068,.102,.15,2.4,metal,55);
   box(leaf,.861,.069,.028,1.43,2.316,metal,59);
   for(const z of [.082,2.325])box(leaf,.86,z,.077,1.43,.083,metal,55);
   for(const d of [.182,1.55])box(leaf,d,.071,.074,.062,2.318,metal,45);
   for(const z of [.79,1.55])box(leaf,1.373,z,.25,.038,.038,metal,45);
   for(const x of [1.966,2.206])box(leaf+s*(x-2.086),1.373,.68,.034,.035,.996,metal,45);
 }
 for(const x of [-1.53,0,1.53])lathe(x,-.22,[[2.452,0],[2.452,.065],[2.47,.071]],ivory,57);
 // The black menu casing projects onto the square along the left jamb.
 box(-2.43,1.37,.044,.284,2.74,2.396,metal,55);
 box(-2.268,1.37,.227,.04,2.47,2.022,ivory,57);
 for(let i=0;i<5;i++)box(-2.244,1.37,.515+.321*i,.012,2.18,.149,stone,i%2?45:58);
 box(2.028,1.742,.048,.816,.133,1.823,stone,55);
 box(2.028,1.821,.123,.746,.028,1.655,ivory,58);
 box(2.028,1.74,.049,.832,.465,.06,metal,45);
 if(typeof detailMode!=='undefined'&&detailMode)frame(pt).panel(1.654,2.402,1.84,.121,1.66,0xffffff,64);
 else for(let i=0;i<7;i++)box(2.028,1.844,.2+i*.212,.66,.025,.146,stone,i%2?45:55);
 for(const d of [-1.12,-3.022])box(0,d,3.074,1.481,.137,.05,ivory,57);
 streetReturn({frame,face,out});
 // The first flight remains open on the left, with a steel-clad
 // service hatch and menu board below the return landing.
 const stair=stairFrame.point,S=frame(stair);
 for(let i=0;i<5;i++)S.box(12.658+i*.408,-4.887,.047,.398,.068,2.716,stone,45);
 S.box(13.48,-4.86,2.767,2.16,.097,.35,ivory);
 S.box(13.891,-4.842,.064,1,.079,1.906,metal,55);
 S.box(13.891,-4.796,.089,.946,.022,1.849,stone,58);
 S.box(13.543,-4.755,1.02,.172,.051,.046,metal,55);
 S.box(12.935,-4.595,.057,.847,.092,1.643,metal,55);
 S.box(12.935,-4.542,.106,.793,.031,1.554,ivory);
 for(let j=0;j<6;j++)S.box(12.935,-4.518,.189+j*.222,.682,.02,.13,metal,j%2?58:45);
 S.box(12.935,-4.58,.048,.899,.423,.046,metal,45);
 S.box(12.375,-3.458,2.82,4.406,.27,.514,ivory);
 S.box(12.375,-3.452,2.779,1.54,.081,.054,ivory,57);
 for(const x of [12.326]){
   for(const j of [0,2,4,6,8])S.lathe(x,-5.15-j*.3,[[.167*(j+1),.026],[1.06+j/6,.026]],metal,45,10);
   tube3(face,stair,[x,-4.925,.992],[x,-8.04,2.722],.044,metal,45,12);
 }
}


// The wayfinding arrow stays on the inner wall along the first run.
function streetReturn({frame,face,out}){
 const pt=stairFrame.face,{box,lathe}=frame(pt);
 const metal=0x656963,stone=0xa29c93,ivory=0xefece5;
 const rear=-stairFrame.recess+.209;
 box(-.19,rear,1.37,2.164,.033,.605,metal,55);
 signRelief(face,pt,'三楼入口',-.476,rear+.022,1.512,1.305,.324,57);
 box(.408,rear+.03,1.642,.436,.019,.057,ivory,57);
 const arrow=[[.765,1.67],[.518,1.805],[.518,1.536]].map(([u,z])=>pt(u,rear+.047,z));
 face(...arrow,arrow[0],ivory,57);
 box(0,rear,.053,4.712,.032,.144,metal,45);
 for(const u of [-.45,-.343]){
   lathe(u,.092,[[3.868,.038],[8.35,.038]],ivory,45,10);
   for(const z of [4.04,5.74,7.54])lathe(u,.092,[[z,.052],[z+.062,.052]],metal,55,10);
 }
 // Looking from the square, the stair climbs to the right. The top
 // landing and tactile strip continue along the kerb, past the tower.
 mark('building',out.length,'梯口右边 · 五级横向石阶与人行道');
 const {near,far,front,inner,level,count,run,landing}=streetAccess;
 const road=roadWall.point,F=frame(road),mid=(near+far)/2,w=near-far;
 for(let i=0;i<count;i++){
   const d=inner+i*run,h=(i+1)*level/count;
   F.box(mid,d+run/2,-.08,w,run,h+.08-.034,stone,56);
   F.box(mid,d+run/2,h-.034,w,run+.014,.034,ivory,58);
   F.box(mid,d+.024,h,w,.013,.003,metal,55);
   for(let j=-2;j<=2;j++)F.box(mid+(j+(i%2)*.5)*.776,d+run/2,h,.006,run,.002,metal,55);
 }
 for(const t of [near+.059,far-.059]){
   const a=(u,d)=>road(t+u,d,.162+level*(d-inner)/(landing-inner));
   const l=inner,r=landing;
   face(a(-.06,l),a(.06,l),a(.06,r),a(-.06,r),ivory,58);
   for(const u of [-.06,.06])face(a(u,l),a(u,r),road(t+u,r,-.12),road(t+u,l,-.12),stone,56);
   for(const d of [l,r])face(a(-.06,d),a(.06,d),road(t+.06,d,-.12),road(t-.06,d,-.12),stone,56);
 }
 // Grass strip against the raised scooter parking, away from the landing.
 const edge=near+.12;
 for(let j=0;j<14;j++){
   const a=j/14,b=(j+1)/14;
   const bank=(t,r)=>road(t,inner-.225+(landing-inner+.225)*r,.038+.734*r);
   face(bank(edge,a),bank(front,a),bank(front,b),bank(edge,b),0x849258,56);
   for(let i=0;i<24;i++){
     const t=edge+(.5+i+.18*Math.cos(i+j))*(front-edge)/24;
     const r=(j+.5+.285*Math.sin(i*3+j))/14;
     for(const q of [-1,1]){
       const tip=bank(t+.054*q,r+.018*Math.cos(i*j));
       tip[2]+=.072+.032*Math.sin(2*i+9*j+q);
       const p=bank(t-.026,r);
       face(p,bank(t+.026,r),tip,p,0x69824a,i%3===0?55:56);
     }
   }
   face(bank(edge,a),bank(edge,b),road(edge,inner-.225+(landing-inner+.225)*b,-.06),road(edge,inner-.225+(landing-inner+.225)*a,-.06),stone,56);
 }
 for(let j=0;j<9;j++){
   const t=near-.02-j*.053;
   F.box(t,inner-.137,.003,.034,.217,.004,metal,55);
 }
 // Cover set into the landing in front of the two door leaves.
 for(const [r,z,c] of [[.371,.008,metal],[.346,.012,stone],[.316,.015,metal]])
   F.lathe(front-7.85,-1.72,[[z-.008,r],[z,r],[z,0]],c,55,48);
}

// Common local frames keep tops, chairs and lights on the same axes.
function fitout({frame,face,tri},pt){
 const form=frame(pt);
 const rod=(a,b,r=.017,k=45,n=7)=>tube3(face,pt,a,b,r,0x62696b,k,n);
 const fine=typeof detailMode!=='undefined'&&detailMode;
 const tones={45:0xaab0b4,55:0x312f2c,56:0xc9bbaa,57:0xfcfaf2,58:0xd5b085,59:0x72858a,60:0x202123};
 const block=(x,y,z,w,d,h,k=0,a=0)=>form.box(x,y,z,w,d,h,
   fine?(tones[k]??0xe7e5dd):0xe7e5dd,fine&&k===59?49:k,a);
 function slab(x,y,z,w,d,h,r,k=0){
   const bottom=[],top=[];
   for(let j=0;j<4;j++)for(let t=0;t<4;t++){
     const a=(j+t/3)*Math.PI*.5;
     const u=x+(j===0||j===3?1:-1)*(w*.5-r)+r*Math.cos(a);
     const v=y+(j<2?1:-1)*(d*.5-r)+r*Math.sin(a);
     bottom.push(pt(u,v,z));top.push(pt(u,v,z+h));
   }
   for(let j=0;j<16;j++){
     const i=(j+1)%16;
     face(bottom[j],bottom[i],top[i],top[j],0xab8963,k);
     tri(pt(x,y,z+h),top[j],top[i],0xe5d7c5,k);
     tri(pt(x,y,z),bottom[i],bottom[j],0xa6765a,k);
   }
 }
 const ring=(x,y,z,r,t,h,k=0,n=36)=>{
   const p=(i,d,b)=>pt(x+d*Math.cos(2*Math.PI*i/n),y+d*Math.sin(2*Math.PI*i/n),z+b);
   for(let j=0;j<n;j++){
     for(const d of [r-t,r])face(p(j,d,0),p(j+1,d,0),p(j+1,d,h),p(j,d,h),0x999999,k);
     for(const b of [0,h])face(p(j,r-t,b),p(j+1,r-t,b),p(j+1,r,b),p(j,r,b),0xfafafa,b?k:(typeof hi==='function'&&k===58?39:57));
   }
 };
 function bin(x,y){
   block(x,y,.056,.421,.402,.612,56);
   block(x,y,.625,.46,.439,.094,55);
   block(x,y,.727,.46,.45,.029,45);
   block(x,y,.758,.364,.358,.007,60);
   for(const s of [-1,1])block(x+s*.205,y,.702,.043,.399,.077,55);
 }
 return {...form,pt,rod,block,slab,ring,bin};
}

function upperDining(g,pt){
 const {frame,face,out}=g;
 const {block:B,lathe:ringPost,slab,rod,ring}=fitout(g,pt);
 const group=s=>mark('building',out.length,'三楼 · '+s);
 const fine=typeof detailMode!=='undefined'&&detailMode;
 const sign=(p,...a)=>signRelief(face,p,...a);
 const wall=(x,y,a=0)=>(u,d,z)=>pt(x+u*Math.cos(a)+d*Math.sin(a),y+u*Math.sin(a)-d*Math.cos(a),z);
 group('露台侧玻璃及卡座');
 const slope=Math.atan2(2.14,34.25),glass=wall(10,28.8,slope),G=fitout(g,glass),L=Math.hypot(34.25,2.14);
 G.block(L/2,0,3.78,L,.29,1.38);
 G.block(L/2,0,5.13,L,.37,.67,58);
 G.block(L/2,0,5.79,L,.54,.093);
 G.block(L/2,.124,4.33,L,.129,.64,58);
 G.block(L/2,0,.044,L,.143,.106,55);
 for(let j=0;j<=24;j++){
   const s=j*L/24;
   G.block(s,0,.066,.061,.153,3.77,55);
   if(j===24)continue;
   G.block(s+L/48,0,.132,L/24-.055,.011,3.654,59);
 }
 for(const z of [1.02,2.72,3.74])G.block(L/2,0,z,L,.14,.061,55);
 for(let j=0;j<10;j++)G.block((j+.5)*L/10,0,.046,.152,.255,3.736,55);
 G.block(L/2,-1.044,.031,L,2.05,.014,56);
 const booth=(p,width)=>{
   if(typeof hi==='function'){hi('terraceSeat',p,0,0,.032);return}
   const {block:b,slab:soft,rod}=fitout(g,p);
   for(const d of [-1,1]){
     b(d*1.005,0,.049,.55,width,.358,56);
     soft(d*.963,0,.38,.573,width,.123,.056,58);
     b(d*1.222,0,.401,.126,width,.581,58);
     for(let i=0;i<8;i++)soft(d*1.166,-width*.5+width/8*(i+.5),.493,.143,width/8-.006,.446,.032,0);
     b(d*.984,width/2,.302,.613,.058,.211,56);
   }
   b(0,0,.05,.54,.64,.054,55);
   rod([0,0,.1],[0,0,.771],.057,45,10);
   soft(0,0,.741,.953,width-.092,.062,.054,0);
   b(.218,-width/3,.806,.174,.104,.132,58);
 };
 for(let j=0;j<12;j++)booth((u,v,z)=>glass(1.848+2.822*j+u,-1.01-v,z),1.423);
 for(const x of [-1.36,1.53,4.39])booth((u,v,z)=>pt(x+u,29.91+v,z),1.42);
 // The glazing at the street end is beyond the tea shop. Keep the
 // entrance hall clear all the way to the mitred serving counters.
 const H=westHall.hallRoute;
 const inside=(u,h,z)=>pt(...westHall.sideEntry.point(u,-h),z);
 const angle=Math.atan2(H.end[1]-H.corner[1],H.end[0]-H.corner[0]);
 const frontLine=wall(...H.corner,angle);

 const side=fitout(g,(u,v,z)=>pt(...roadWall.point(13.367+u,-.483-v,z)));
 for(let i=-3;i<=3;i++){
   side.slab(i*.72,0,.062,.717,.76,.41,.052,56);
   side.slab(i*.72,0,.472,.716,.711,.115,.046,58);
   side.slab(i*.72,-.302,.546,.711,.138,.551,.038,58);
 }
 group('木饰面方柱与柱帽');
 for(const [x,y] of westHall.columns){
   if(x>38&&y>36)continue;
   B(x,y,.043,.846,.846,.081,55);
   slab(x,y,.124,.793,.793,.741,.043);
   slab(x,y,.861,.823,.823,1.471,.062,58);
   slab(x,y,2.333,.79,.79,2.588,.052);
   B(x+.415,y,1.478,.026,.19,.244,45);
   B(x+.433,y,1.547,.012,.143,.143);
   B(x+.434,y,1.501,.012,.128,.026,55);
   B(x+.421,y,2.559,.067,.224,.109,45);
   for(const s of [-1,1])rod([x+.414,y+s*.065,2.64],[x+.48,y+s*.085,2.733],.038,45,9);
   if(y<35)continue;
   ringPost(x,y,[[3.699,.51],[3.71,.796],[3.79,.832],[4.04,.832],[4.04,.57]],0xf1ece6,58,32);
   ring(x,y,3.696,.773,.042,.021,57);
 }
 group('四人桌和曲面靠背椅');
 const tablePoint=pt;
 for(const [cx,cy] of westHall.tables){
   // Local u spans the two diners side by side. Chairs face along the hall.
   const pt=(u,v,z)=>tablePoint(cx-v,cy+u,z);
   if(typeof hi==='function'){hi('third',pt,0,0,.033);continue}
   const x=0,y=0,{block:B,slab,rod}=fitout(g,pt);
   B(x,y,.033,1.096,.479,.038,55);
   for(const side of [-1,1])B(x+.391*side,y,.071,.063,.302,.669,56);
   slab(x,y,.738,1.444,.782,.048,.039,56);
   B(x,y,.786,.131,.084,.107,58);
   for(const s of [-1,1])for(const d of [-1,1]){
     const u=x+.366*s,v=y+.696*d;
     const chair=(i,j,z)=>pt(u+i,v+d*j,z);
     for(const i of [-1,1])for(const j of [-1,1])
       rod([u+.2*i,v+.213*j,.036],[u+.163*i,v+.149*j,.463],.011,55,5);
     const shell=(i,j)=>{
       const [a,z,r]=[[-.21,.477,.18],[-.16,.454,.218],[.109,.45,.22],[.177,.478,.207],[.214,.568,.185],[.241,.737,.213],[.246,.809,.196],[.246,.843,.154]][j];
       const k=i/3;
       return chair(r*k,a-(j>3?.064:0)*k*k,z+(j<4?.019:j===7?-.019:.004)*k*k);
     };
     for(let j=1;j<8;j++)for(let i=-3;i<3;i++)face(shell(i,j-1),shell(i+1,j-1),shell(i+1,j),shell(i,j),0x697052,56);
   }
 }
 // Counter coordinate s runs along the fascia, +d faces the queue.
 group('售餐线与回收区');
 function counter(o,w,label,type='hot'){
   const {block:b,lathe,rod,slab}=fitout(g,o);
   b(0,-2.07,.038,w,.196,4.874,56);
   b(0,-.386,.04,w,.838,.113,55);
   b(0,-.374,.152,w,.814,.783,58);
   const n=Math.ceil(w/.061);
   for(let j=0;j<n;j++)b((j+.5)*w/n-w/2,.051,.145,w/n*.619,.04,.78,fine?58:0);
   b(0,-.268,.926,w+.018,1.025,.061,0);
   b(0,-.247,2.388,w,.622,.687,56);
   if(fine)frame(o).box(0,-.222,3.064,w,.613,.893,type==='noodle'?0xd2b78e:label==='自选餐'?0xdc1c1f:label==='自选快餐'?0x166440:typeof hi==='function'?0x342f2f:type==='roast'?0x8f122e:0x23564a,67);
   else b(0,-.222,3.064,w,.613,.893,55);
   b(0,-.227,3.939,w,.624,.958,58);
   b(0,.291,3.894,w,1.472,.19);
   b(0,.111,3.129,w,.082,.068,45);
   // Each letter group, menu and fitting belongs to a single bay.
   const detailed=typeof hi==='function',trim=frame(o).box;
   if(type==='steam'){
     trim(-.53,.112,3.313,1.35,.046,.434,0xbf2109,67);
     sign(o,'炊班主',-.53,.14,3.355,1.224,.34);
     sign(o,'蒸菜',.719,.112,3.307,.947,.442);
   }else if(type==='cold'){
     sign(o,'悦轻荷',-.283,.104,3.308,1.232,.401);
     trim(.665,.114,3.298,.498,.041,.459,0x89342d,67);
     for(const [j,name] of ['自选','轻餐'].entries())sign(o,name,.665,.141,3.521-.198*j,.361,.166);
   }else if(type==='powder'&&detailed){
     photoPanel(out,o,-.911,.911,.114,3.273,.518,0,1662,560,154);
   }else if(type==='rice'){
     sign(o,label,0,.102,3.305,w-.58,.425,57,.027);
   }else if(type==='wonton'){
     sign(o,'第9味',-.661,.103,3.296,1.338,.476);
     sign(o,'大骨汤馄饨',.712,.103,3.332,1.314,.282);
   }else if(type!=='noodle'&&label)sign(o,label,0,.102,3.317,Math.min(w-.68,label.length*.502),.416);
   const menuId={'0090汉堡工厂':0,'港式烧腊':1,'许记麻辣烫':2,'第9味大骨汤馄饨':3,'悦轻荷自选轻餐':4,'炊班主蒸菜':5,'黑金卤肉饭':6,'粉面':10,'料理':12,'':13}[label];
   const fullMenu=detailed&&menuId!==undefined;
   if(fullMenu){
     const menu=(id,l,r)=>photoPanel(out,o,l,r,.13,2.453,.532,960+(id%2)*544,464+Math.floor(id/2)*112,540,108);
     menu(menuId,-w/2+.144,type==='steam'?0:w/2-.144);
     if(type==='steam')menu(11,0,w/2-.144);
   }
   const count=Math.max(3,Math.round(w/.814));
   for(let i=0;i<count;i++){
     const a=-w/2+(i+.5)*w/count,k=w/count;
     if(fine&&type==='noodle'){
       b(a,.082,2.447,k-.028,.079,.543,55);
       photoPanel(out,o,a-k*.48,a+k*.48,.124,2.459,.514,1192,128,512,312);
       continue;
     }
     b(a,.082,2.447,k-.028,.079,.543,57);
     if(typeof hi==='function'){
       if(!fullMenu){
         trim(a,.126,2.455,k-.028,.01,.52,label==='自选餐'?0xbb2024:0x218562,67);
         if(i%2===1)sign(o,label,a,.138,2.622,k-.14,.179);
       }
       else if(i>0)b(a-k/2,.136,2.441,.014,.021,.549,45);
       if(i%2===0)lathe(a,.589,[[3.874,0],[3.874,.054],[3.9,.068]],0x999999,55,16);
       if(type==='wonton'||type==='powder'){
         hi('prep',o,a,-.393,.987,i%2);
       }else if(!['burger','steam','spicy'].includes(type)){
         for(let j=0;j<2;j++)hi('pan',o,a+(j-.5)*.297,-.424,.987,
           type==='cold'?[1,2,1,3][(i+j)%4]:type==='rice'?[0,4,3][(i+j)%3]:(i+j)%5);
       }
       continue;
     }
     b(a,.133,2.502,k*.43,.022,.353,58);
     for(let j=0;j<4;j++)b(a,.157,2.527+j*.088,k*(j===3?.61:.32+.06*(i+j)%3),.012,.024,45);
     if(i%2===0)lathe(a,.589,[[3.874,0],[3.874,.054],[3.9,.068]],0x999999,55,10);
     if(type!=='burger'){
       for(let j=0;j<2;j++){
         b(a,-.51+.277*j,.992,k-.099,.242,.061,45);
         b(a,-.51+.277*j,1.052,k-.145,.197,.024,55);
         b(a-.036,-.526+.277*j,1.072,k*.59,.138,.041,58);
       }
     }
   }
   for(const d of [-1,1]){
     b(d*(w/2-.079),-.31,.036,.158,.869,3.904,58);
     b(d*(w/2-.169),.055,.18,.031,.071,3.629,45);
   }
   const lights=Math.ceil(w/1.92);
   for(let i=0;i<lights;i++){
     if(typeof hi==='function'){
       const u=-w/2+(i+.5)*w/lights,span=w/lights;
       frame(o).panel(u-span/2+.023,u+span/2-.023,-.034,1.411,.963,0xadc6cc,15);
       b(u,-.032,1.396,span-.021,.037,.024,45);
       b(u,-.357,2.331,span-.082,.056,.025,57);
       hi('prep',o,u,-1.665,1.078,i%2);
       for(let l=1;l<=3;l++){
         if((i+l+label.length)%4===1)continue;
         hi('shelf',o,u+((l+i)%2-.5)*.42,-1.785,1.078+l*.342,(i+l)%3);
       }
     }else b(-w/2+(i+.5)*w/lights,-.034,1.224,w/lights-.046,.022,1.155,59);
     b(-w/2+(i+1)*w/lights,-.034,.983,.035,.054,1.415,55);
   }
   for(let j=0;j<(w>7?3:1);j++){
     const u=w*.19-j*1.468;
     if(typeof hi==='function'){hi('till',o,u,.143,.987);continue}
     b(u,.057,.991,.317,.194,.115,55);
     b(u,.047,1.104,.331,.135,.138,45);
     b(u,.121,1.134,.284,.013,.082,60);
     b(u,.134,1.156,.196,.006,.029,58);
   }
   b(0,-1.708,.057,w-.28,.537,.943,45);
   for(let j=0;j<4;j++)b(0,-1.783,1.04+.342*j,w-.26,.271,.038,0);
   if(type==='steam'){
     for(const x of [-.896,-.374]){
       for(let j=0;j<2;j++){
         const z=.987+.132*j;
         lathe(x,-.335,[[z,.222],[z+.012,.231],[z+.118,.231],[z+.132,.223],[z+.132,0]],0xb2895c,58,36);
       }
     }
     if(detailed)for(const u of [.23,.95])hi('prep',o,u,-.414,.987,0);
   }
   if(type==='burger'){
     const u=-w*.264;
     b(u,-.509,.989,.786,.499,.677,55);
     b(u,-.259,1.26,.707,.042,.361,57);
     for(let j=0;j<5;j++)b(u+(j-2)*.119,-.229,1.151,.052,.082,.146,45);
     b(u,-.17,.993,.763,.212,.028,45);
   }
   if(type==='spicy'){
     b(.54,-.658,1.015,2.331,.209,1.313,55);
     for(let j=0;j<4;j++){
       b(.54,-.399,1.064+j*.32,2.341,.384,.036,45);
       b(.54,-.187,1.071+j*.32,2.342,.055,.026,57);
       for(let r=-2;r<=2;r++)b(.54+r*.448,-.406,1.106+j*.32,.424,.319,.073,58);
     }
     for(let j=0;j<3;j++)slab(.514+(j-1)*.765,.52,.037,.748,.503,.128,.044,56);
     b(.514,.925,.034,2.522,.29,.012,55);
   }
   if(type==='roast'){
     rod([-1.35,-.425,2.264],[1.35,-.425,2.264],.018);
     for(let i=-1;i<=1;i++){
       const x=i*.359;
       if(typeof hi==='function'){hi('roast',o,x,-.41,1.508,i+1);continue}
       lathe(x,-.41,[[1.519,.039],[1.633,.116],[1.839,.118],[1.956,.063],[2.075,.026]],0x88513c,56,9);
       rod([x,-.41,2.07],[x,-.41,2.264],.009);
     }
   }
   // Paired shoe marks on the queuing side of the sill.
   for(let j=0;j<3;j++)for(const d of [-1,1]){
     const u=d*.096+w*.237,v=1.38+j*.741;
     if(typeof hi==='function'){
       const stain=type==='roast'||type==='burger'?0xad772c:0xb72b29;
       for(const [y,r,t] of [[-.045,.044,1],[.048,.031,.98]]){
         lathe(u,y+v,[[.033,r*t],[.037,r*t],[.037,0]],stain,0,14);
       }
       for(let n=0;n<4;n++)lathe(u+(n-1.5)*.02,v-.11+.004*n,[[.034,.009],[.037,.009],[.037,0]],stain,0,9);
       continue;
     }
     slab(u,v,.034,.082,.184,.006,.036,56);
     for(let n=0;n<4;n++)b(u+(n-1.5)*.022,v-.12+.005*n,.034,.016,.027,.006,56);
   }
 }
 // On the long side, use the photographed menu panel where the name
 // is illegible. The five signed shops all face the entry across the turn.
 const bays=[[.17,5.09,'自选快餐'],[5.09,10.02,'自选快餐'],[16.6,23.12,''],[23.12,30.94,'料理'],[30.94,H.corner[0],'许记麻辣烫','spicy']];
 for(const [l,r,label,t] of bays)counter(wall((l+r)/2,H.corner[1]),r-l,label,t);
 for(const [l,r,label,type] of H.shops){
   group('进门正对 · '+label);
   counter((u,d,z)=>frontLine((l+r)/2+u,d,z),r-l,label,type);
 }
 // Small upright menu between the steam and soup windows.
 if(typeof hi==='function'){
   const stand=fitout(g,frontLine);
   stand.block(8.02,.416,.048,.639,.063,.986,55);
   stand.block(8.02,.416,.036,.658,.398,.029,45);
   photoPanel(out,frontLine,7.716,8.324,.453,.094,.921,836,1452,256,396);
 }
 // The return wraps around the same corner below the long light band.
 B(H.corner[0],H.corner[1]+.054,.037,.241,.305,4.846,58);
 const lid=fitout(g,inside);
 lid.block(-.121,5.139,4.845,12.89,10.246,.062,60);
 for(const h of [1.74,5.62,8.72]){
   lid.block(-.73,h,4.256,10.146,.208,.535,56);
   lid.block(-.94,h,3.734,8.671,.082,.088,45);
   lid.block(-.94,h,3.718,8.671,.061,.02,57);
 }
 for(const u of [-4.146,-.96,2.203]){
   lid.block(u,5.23,3.732,.084,7.04,.087,45);
   lid.block(u,5.23,3.716,.06,7.04,.021,57);
   for(const h of [1.77,5.62,8.71])lid.block(u,h,3.8,.021,.021,.94,55);
 }
 for(const h of [3.714,7.153])for(const u of [-2.5,.72]){
   lid.ring(u,h,3.548,.569,.061,.085,58,32);
   for(const s of [-1,1])lid.block(u+s*.482,h,3.616,.015,.015,1.23,55);
 }
 // Keep the two end stalls in one plane, facing down the long aisle.
 const bay=westHall.diningReturn;
 const [lip,left]=bay.point(0,0),[rear,right]=bay.point(bay.width,bay.depth);
 const stallEnd=(29+left)/2+.31;
 counter(wall(lip,(28.96+stallEnd)/2,Math.PI/2),stallEnd-28.96,'0090汉堡工厂','burger');
 counter(wall(lip,(stallEnd+left)/2,Math.PI/2),left-stallEnd,'港式烧腊','roast');
 for(const [a,b] of [[lip,.5*(lip+.17)],[.5*(lip+.17),.17]])
   counter(wall((a+b)/2,H.corner[1]),b-a,'自选餐');
 // From the hall the short end of the self-serve counter faces the
 // scales. Turn into the stall and splay the noodle jamb at the back.
 const nose=H.corner[1],jamb=lip-bay.bevel;
 counter(wall((rear+jamb)/2,right),jamb-rear,'兰州拉面','noodle');
 const reveal=(x,y,X,Y)=>{
   const a=Math.atan2(Y-y,X-x),len=Math.hypot(X-x,Y-y);
   const {block:q}=fitout(g,wall((x+X)/2,(y+Y)/2,a));
   q(0,-.108,.036,len+.052,.22,4.851,58);
   q(0,.011,.037,len+.02,.028,.105,55);
   q(0,.015,2.984,len+.026,.042,.043,45);
 };
 // The noodle fascia turns towards the aisle, under the low rear soffit.
 const fascia=wall(rear+2.884,right-.269,-.368);
 fitout(g,fascia).block(0,0,3.031,1.918,.234,.636,58);
 sign(fascia,'兰州拉面',0,.124,3.177,1.478,.334,55);
 reveal(jamb,right,lip,right-.62);
 reveal(lip,right-.62,lip,nose);
 B(lip+.55,(nose+right)/2+1.05,.038,.146,right-nose+2.09,4.85,56);
 B((lip+jamb)/2+.24,right+2.07,.038,lip-jamb+.6,.196,4.85,56);
 group('室内餐具回收 · 烧腊旁凹位');
 // Local depth increases behind the roast frontage, toward the wash room.
 const recess=(s,d,z)=>pt(...bay.point(s,d),z);
 const {block:b,lathe:post,rod:tube,slab:top,bin:waste}=fitout(g,recess);
 const w=bay.width,h=bay.depth;
 const panel=(s,d,z,a,l,k=58)=>b(s,d,z,a,.18,l,k);
 b(-.092,h/2,.036,.184,h,4.86,58);
 b(-.108,0,.036,.33,.366,3.95,58);
 // Leave the hatch and service door open in the back wall.
 panel(.50,h,.035,1,.876);
 panel(.50,h,1.46,1,3.423);
 panel(1.84,h,.035,1.68,4.848);
 panel(3.21,h,2.174,1.06,2.709);
 panel((w+3.74)/2,h,.035,w-3.74,4.848);
 for(const s of [.05,.95])b(s,h+.24,.904,.091,.74,.574,45);
 b(.5,h+.24,1.444,1,.74,.07,45);
 b(.5,h+.63,.905,1,.06,.565,60);
 for(const s of [2.68,3.74])b(s,h,.037,.077,.252,2.15,45);
 b(3.21,h,2.142,1.14,.252,.079,45);
 b(3.21,h+1.58,.035,2.04,.091,2.88,55);
 for(const s of [2.52,3.89])b(s,h+.831,.035,.083,1.543,2.58,56);
 // The wash room is visible behind an open frame. Set its worktop to
 // one side so that the threshold and a strip of floor remain visible.
 b(3.285,h+.82,.034,1.35,1.51,.015,60);
 b(2.862,h+1.146,.049,.632,.572,.884,55);
 b(2.862,h+1.146,.933,.632,.592,.052,45);
 for(const x of [2.77,3.036]){
   post(x,h+1.07,[[.985,.096],[1.107,.113],[1.11,.093]],0x686868,45,12);
 }
 b(3.729,h+.472,.039,.048,.938,2.081,56);
 b(3.691,h+.805,1.018,.043,.116,.043,45);
 b(3.21,h-.104,2.23,.239,.067,.082,55);
 for(const [a,l,k] of [[.704,.945,45],[.643,.881,0]]){
   b(1.746,h-(k?.104:.131),1.263-l/2,a,.052,l,k);
 }
 b(1.933,h-.16,1.315,.187,.012,.304,56);
 b(1.487,h-.162,1.241,.028,.024,.108,55);
 for(const [s,width] of [[1.34,2.68],[(w+3.74)/2,w-3.74]])b(s,h-.098,.039,width,.031,.086,60);
 // Long stainless return with a recessed belt leading through the hatch.
 b(.546,(h+.41)/2,.053,1.066,h-.41,.819,45);
 b(.55,(h+.41)/2,.869,1.1,h-.41,.056);
 b(.47,(h+.928)/2,.922,.791,h-.124,.027,55);
 for(const x of [.064,.89,1.06])b(x,h/2+.213,.914,.039,h-.396,.066,45);
 for(let j=0;j<7;j++){
   const y=.926+.599*j;
   top(.466,y,.948,.657,.542,.022,.051,45);
   top(.466,y,.969,.57,.456,.011,.046,58);
   b(.984,y,.931,.117,.474,.022,56);
 }
 post(.253,.597,[[.925,.123],[1.176,.151],[1.204,.155],[1.204,.139],[1.116,.127]],0x992c21,56,20);
 waste(.023,-.182);waste(.674,-.182);
 if(fine){
   frame(recess).box(.023,-.182,.055,.427,.414,.594,0x1d548f);
   frame(recess).box(.674,-.182,.055,.427,.414,.594,0x383639);
   frame(recess).box(.023,-.182,.766,.389,.376,.094,0x1d548f);
 }else b(.023,-.182,.766,.389,.376,.094,56);
 b(.023,-.182,.861,.286,.251,.009,60);
 for(const s of [1.391,2.328])for(const d of [h-.977,h-.598]){
   tube([s,d-.043,.114],[s,d+.043,.114],.079,55,12);
   b(s,d,.119,.042,.055,.115,45);
 }
 b(1.86,h-.792,.21,1.189,.55,.044,45);
 for(const d of [h-.985,h-.595])tube([1.31,d,.25],[1.174,d,.773],.018,55);
 tube([1.174,h-.985,.773],[1.174,h-.595,.773],.023,55);
 if(fine)frame(recess).box(1.673,h-.792,.254,.563,.45,.293,0x28548c);
 else b(1.673,h-.792,.254,.563,.45,.293,56);
 b(1.673,h-.792,.546,.594,.466,.04,45);
 // Continuous dropped soffit and light box, inset from the counter fronts.
 b(w/2,h/2,3.665,w,h+.16,1.218);
 // The threshold header joins the projecting sign bands above both stalls.
 b(w/2,-.427,3.665,w,.854,.241);
 for(const s of [.64,w-.52])post(s,-.55,[[3.646,0],[3.646,.054],[3.672,.068]],0xaaaaaa,45,16);
 b(.45,.483,2.938,.562,.136,.264,45);
 for(let j=0;j<8;j++)b(.45,.41,2.963+j*.028,.502,.016,.013,55);
 for(const s of [.254,.646])tube([s,.483,3.202],[s,.483,3.665],.008,55);
 b(w/2,h-1.018,2.773,w,2.106,.902);
 for(const s of [.949,3.681])for(const d of [.57,1.83,3.658]){
   const z=d<3?3.665:2.773;
   post(s,d,[[z-.017,0],[z-.017,.047],[z-.01,.067],[z+.004,.067]],0xbcbcbc,45,16);
 }
 const board=h-2.154;
 b(1.182,board,2.789,2.275,.168,.565,55);
 if(fine)frame(recess).box(1.182,board-.089,2.812,2.226,.015,.514,0x0e9959,68);
 else b(1.182,board-.089,2.812,2.226,.015,.514,56);
 const copy=(s,d,z)=>recess(s,board-d,z);
 sign(copy,'餐具回收区',1.477,.104,2.866,1.496,.366);
 tube([.261,board-.111,3.071],[.261,board-.124,3.071],.17,57,28);
 for(let i=0;i<24;i++){
   const rim=j=>[.261+.17*Math.cos(Math.PI*j/12),board-.125,3.071+.17*Math.sin(Math.PI*j/12)];
   tube(rim(i),rim(i+1),.009,57);
 }
 for(const s of [.529,.614])b(s,board-.111,2.898,.023,.018,.343,57);
 for(const s of [.497,.561,.641])b(s,board-.111,3.115,.017,.018,.123,57);
 // The scale and menu board sit to the right of the open passage.
 b(bay.mouth-.19,1.23,.045,.836,.062,1.87,56);
 if(fine)frame(recess).box(bay.mouth-.19,1.191,.211,.746,.019,1.57,0xb8181a);
 else b(bay.mouth-.19,1.191,.211,.746,.019,1.57,55);
 b(bay.mouth-.19,1.222,.036,.926,.42,.049,45);
 if(fine){
   photoPanel(out,recess,bay.mouth-.555,bay.mouth+.177,1.169,.731,1.041,464,128,484,720);
   photoPanel(out,recess,1.432,2.057,h-.17,.833,.855,960,128,215,321);
 }else sign((x,d,z)=>recess(x,1.177-d,z),'自选餐',bay.mouth-.19,.005,1.471,.662,.137);
 for(let j=0;j<(fine?2:4);j++)b(bay.mouth-.19,1.175,.431+j*.206,.642,.02,.17,58);
 if(fine){
   const fill=frame(recess).box;
   fill(bay.mouth-.09,.467,.04,.781,.389,.045,0x368c42);
   for(const s of [bay.mouth-.355,bay.mouth+.175])fill(s,.467,.085,.063,.089,.68,0x14833a);
   fill(bay.mouth-.09,.467,.765,1.075,.5,.047,0x6fb34d);
 }else{
 b(bay.mouth-.09,.467,.04,.781,.389,.045,56);
 for(const s of [bay.mouth-.355,bay.mouth+.175])b(s,.467,.085,.063,.089,.68,56);
 top(bay.mouth-.09,.467,.765,1.075,.5,.047,.043,56);
 }
 b(bay.mouth-.011,.467,.812,.356,.241,.115,45);
 b(bay.mouth-.011,.343,.849,.285,.02,.058,55);

 group('服务台 · 展示柜和弧形吊顶');
 const desk=wall(13.31,H.corner[1]+1.622),F=fitout(g,desk),D=F.block;
 D(0,-.099,.035,6.586,.22,4.856,58);
 for(const d of [-1,1])D(d*3.116,.52,.034,.344,1.28,3.931,58);
 D(0,.09,1.014,4.613,.212,2.247);
 for(let j=-1;j<=1;j++)for(let i=0;i<2;i++)D(.397+1.292*j,.255,1.123+i*.994,1.278,.138,.982,60);
 for(let i=0;i<5;i++)D(-2.2,.337,.56+i*.505,1.087,.558,.036);
 for(const u of [-2.718,-1.692])D(u,.337,.526,.049,.56,2.154);
 for(let i=0;i<6;i++)D(-2.434+i%3*.222,.435,.598+Math.floor(i/3)*.505,.15,.25,.205,56);
 for(const u of [-2.22,-1.514]){
   for(const v of [-1,1])for(const t of [-1,1])F.rod([u+.221*v,.887+.202*t,.041],[u+.169*v,.887+.14*t,.766],.013);
   F.slab(u,.887,.748,.429,.418,.058,.054,58);
   D(u,.714,.779,.411,.051,.263,58);
   D(u,1.08,.293,.421,.039,.03,45);
 }
 D(.548,1.96,.04,2.17,.74,.983);
 D(.548,1.96,1.023,2.261,.775,.056,58);
 D(.548,2.336,.559,2.175,.024,.166,55);
 for(let i=0;i<4;i++)D(.548,2.335,.156+.082*i,2.163,.016,.012,45);
 sign(desk,'服务台',.55,2.34,.775,1.047,.225,55);
 D(-1.282,1.947,.044,1.465,.725,.116,45);
 D(-1.282,1.947,.16,1.465,.725,.716,59);
 for(let j=0;j<3;j++){
   D(-1.282,1.947,.353+.253*j,1.481,.737,.026,45);
   for(let i=0;i<4;i++)D(-1.804+i*.336,2.062,.188+.249*j,.234,.248,.128,56+i%3);
 }
 for(const s of [-1,1])D(-1.282+s*.71,2.273,.124,.042,.049,.76,45);
 D(0,.525,3.625,6.654,2.124,1.288);
 F.lathe(0,1.035,[[3.572,0],[3.572,2.176],[3.879,2.176],[3.879,0]],0xdedbd3,58,56);
 F.ring(0,1.877,3.541,.534,.033,.029,45);
 group('进门右手 · 蜜雪冰城与排队栏杆');
 // The entrance-facing right bay follows the red box, not the main aisle.
 // The serving face points across the route, towards the dining tables.
 const tea=(u,d,z)=>inside(3.23-d,2.51-u,z),T=fitout(g,tea),C=T.block;
 const backSign=(u,d,z)=>tea(-2.27-d,-3.15+u,z);
 // Facing the island, the order desk runs along its left (long) face.
 // The short return is a solid white screen with a bag sign at the corner.
 {
 const Q=fitout(g,backSign),q=Q.block,panel=frame(backSign).box;
 const v11=typeof hi==='function',red=0xcf1720;
 C(2.172,-3.15,.038,.196,6.3,3.287,58);
 C(0,-6.216,.038,4.54,.171,3.33,56);
 C(.042,-4.993,.038,3.34,.747,.921,45);
 C(.08,-.365,.038,4.38,.73,1.401);
 C(.08,-.365,1.437,4.392,.758,.044);
 C(.08,.007,.042,4.38,.02,.086,45);
 q(-.475,-.422,.04,5.35,.836,.957);
 q(-.475,-.009,.044,5.35,.055,.085,45);
 panel(-.475,-.385,.997,5.375,.93,.055,red,67);
 q(2.67,-.421,.038,.966,.856,1.397);
 q(2.67,-.423,1.435,.982,.902,.046);
 if(v11){
   photoPanel(out,backSign,2.28,2.92,.014,.202,1.196,0,1032,196,412);
   photoPanel(out,backSign,-2.438,1.983,.029,.169,.758,0,1452,832,202);
 }else sign(backSign,'打包袋自取处',2.66,.041,.877,.808,.14);
 // Sloped customer display and card reader at the left register, distinct
 // from the row of tea urns inside the booth.
 const register=(u,d,z)=>backSign(u-.63,d-.074-.33*(z-1.108),z);
 const screen=frame(register).box;
 q(-.63,-.163,1.052,.54,.324,.032,55);
 screen(0,0,1.079,.585,.064,.387,0x272525,55);
 screen(0,.036,1.11,.537,.012,.322,0x6d919f,67);
 screen(-.125,.045,1.141,.232,.006,.252,0xe0eaea,57);
 for(let i=0;i<4;i++)screen(.119,.046,1.156+i*.062,.171,.006,.027,0xaad2d2,57);
 if(v11)hi('till',backSign,-1.112,.007,1.052);
 q(.03,-.208,1.053,.45,.293,.724);
 panel(.03,-.057,1.297,.421,.015,.204,red,67);
 sign(backSign,'点单',.03,-.046,1.313,.362,.166);
 for(const u of [-2.476,1.593]){
   q(u,-.45,1.052,.767,.59,.599,45);
   q(u,-.153,1.078,.698,.037,.219,55);
   q(u,-.09,1.068,.692,.235,.027,45);
   for(const v of [-.22,0,.22])q(u+v,-.14,1.43,.164,.039,.112,56);
 }
 q(.19,-2.343,.038,5.26,.844,.929,45);
 q(.19,-2.343,.967,5.26,.842,.247,45);
 const urn=(u,v,z)=>backSign(u,v,z+.247);
 const rack=fitout(g,urn);
 for(let j=0;j<8;j++){
   const u=-1.89+j*.52;
   rack.lathe(u,-2.28,[[.967,.19],[1.023,.21],[1.47,.21],[1.483,.22]],0xb5b1a4,45,32);
   rack.lathe(u,-2.28,[[1.478,.226],[1.526,.226],[1.555,.068],[1.59,.054],[1.59,0]],0x312d2a,55,32);
   frame(urn).box(u,-2.065,1.224,.228,.027,.139,red,67);
   rack.block(u,-2.022,1.092,.055,.157,.046,45);
   if(v11&&j>4)hi('drinks',backSign,u,-.548,1.052,j%2);
 }
 C(0,-3.15,2.694,4.54,6.3,.883,55);
 frame(tea).box(0,.01,2.694,4.597,.16,.881,0xe40014,67);
 panel(0,0,2.694,6.306,.137,.881,0xe40014,67);
 sign(tea,'蜜雪冰城',0,.101,2.856,3.336,.546);
 sign(backSign,'蜜雪冰城',0,.078,2.852,3.816,.565);
 for(let j=0;j<9;j++){
   const u=-2+j*.5;
   C(u,-3.12,2.636,.044,6.177,.071,56);
   C(u,-1.24,3.57,.029,.029,1.28,45);
   T.lathe(u,-.13,[[2.538,0],[2.538,.052],[2.661,.052]],0xfdfdfc,57,16);
 }
 for(let j=-2;j<=2;j++)C(0,-3.12+1.226*j,2.607,4.5,.053,.06,55);
 for(let i=0;i<4;i++){
   const u=(i-1.5)*.892-.26;
   q(u,-.281,2.426,.03,.03,.215,55);
   q(u,-.281,1.956,.889,.074,.502,55);
   if(v11){
     if(i===2){
       panel(u,-.24,1.975,.86,.02,.462,red,67);
       sign(backSign,'蜜雪冰城',u,-.222,2.111,.789,.185);
     }else photoPanel(out,backSign,u-.427,u+.427,-.235,1.975,.463,...(i===3?[204,1032,400,230]:[616,1032,288,162]));
   }
 }
 const belt=[[.036,.151],[.068,.151],[.088,.036],[.927,.036],[.946,.047],[1.013,.047],[1.026,0]];
 for(let i=0;i<5;i++){
   const u=-2.77+i*.919;
   Q.lathe(u,1.56,belt,0x999999,45,24);
   if(i<4)panel(u+.46,1.56,.921,.919,.018,.053,red,67);
 }
 for(const u of [1.23,2.101])T.lathe(u,.649,belt,0x999999,45,24);
 frame(tea).box(1.665,.649,.921,.871,.018,.053,red,67);
 }
 group('格栅、方框灯、吊环和空调');
 B(18.77,37.352,4.846,55.944,14.321,.062,60);
 for(let j=0;j<12;j++){
   if(typeof hi==='function')frame(pt).box(18,31.18+j*.161,3.922,51.94,.064,.218,0x245738);
   else B(18,31.18+j*.161,3.922,51.94,.064,.218,56);
 }
 for(let i=0;i<7;i++){
   const x=-4.37+i*7.479;
   B(x,37.35,4.331,.323,14.35,.519,56);
   for(const y of [33.226,37.9,40.68])rod([x-3.66,y,4.184],[x+3.85,y,4.184],.041,55,8);
   for(const y of [34.02,39.3]){
     const u=x+.072;
     B(u,y,3.921,1.014,1.014,.502,56);
     slab(u,y,3.855,1.153,1.153,.081,.073);
     B(u,y,3.846,.662,.668,.016,55);
     for(let j=-7;j<=7;j++)B(u,y+j*.043,3.837,.663,.02,.016,45);
     for(const d of [-1,1]){
       B(u,y+d*.467,3.845,.689,.057,.019,56);
       B(u+d*.468,y,3.845,.061,.691,.019,56);
     }
   }
   for(const y of [32.96,38.43]){
     B(x,y,3.666,7.482,.075,.092,45);
     B(x,y,3.648,7.482,.061,.022,typeof hi==='function'?39:57);
     for(const d of [-1,1])B(x+d*2.863,y,3.754,.014,.014,1.1,55);
   }
   for(const u of [x-3.738,x+1.065]){
     B(u,35.696,3.666,.074,5.464,.09,45);
     B(u,35.696,3.651,.062,5.464,.019,typeof hi==='function'?39:57);
   }
   for(const u of [x-1.412,x+2.475])for(const y of [34.54,36.85]){
     ring(u,y,3.492,.562,.059,.092,58,typeof hi==='function'?72:28);
     for(const d of [-1,1])B(u+.464*d,y,3.567,.013,.014,1.301,55);
   }
   for(let j=0;j<8;j++){
     const u=x+1.137+.206*j;
     B(u,35.691,3.906,.067,5.32,.156,56);
   }
   B(x+1.891,35.755,3.875,1.031,.086,.046,57);
 }
}



function terraceDetails(g,pt){
 const {face,tri,out}=g,{block:B,rod,lathe,slab,bin}=fitout(g,pt);
 const group=s=>mark('building',out.length,'露台 · '+s);
 group('弯管连体桌凳');
 // The steel leg continues under the bench and turns up at the centre.
 for(const [x,y,w,a] of westHall.picnic){
   const c=Math.cos(a),s=Math.sin(a);
   if(typeof hi==='function'){
     hi('picnic',(u,v,z)=>pt(x+u*c-v*s,y+v*c+u*s,z),0,0,.032,Math.round(w*1000));
     continue;
   }
   const f=fitout(g,(u,v,z)=>pt(x+u*c-v*s,y+v*c+u*s,z));
   f.slab(0,0,.75,w,.746,.033,.072,58);
   for(const t of [-1,1]){
     f.slab(0,.725*t,.456,w-.128,.278,.032,.093,58);
     f.block(0,.725*t,.42,w-.302,.063,.039,45);
     f.block(0,t*.194,.713,w-.173,.054,.036,45);
     const path=[[.737,.045],[.737,.338],[.721,.394],[.672,.428],[.175,.428],[.101,.456],[.061,.526],[.061,.746]];
     for(const d of [-1,1]){
       const u=d*(w*.5-.239);
       for(let j=1;j<path.length;j++){
         const v=i=>[u,t*path[i][0],path[i][1]];
         f.rod(v(j-1),v(j),.022,45,6);
       }
     }
   }
 }
 group('舞台侧开放廊与金属栅门');
 B(-10.34,17.8,4.196,.455,21.95,1.025,58);
 for(const y of [7.12,12.66,22.12,28.53]){
   B(-10.336,y,.054,.539,.576,4.211,58);
   B(-10.336,y,.043,.615,.66,.183);
 }
 B(-10.337,9.521,1.24,.082,4.54,3.032,59);
 for(const x of [-15.499,-11.81]){
   for(let j=0;j<10;j++)B(x+(j-4.5)*.181,6.92,.051,.028,.048,4.463,45);
   for(let j=0;j<8;j++)B(x,6.912,.303+j*.56,1.79,.055,.034,45);
 }
 for(let j=0;j<=11;j++)B(-14.55+j*.174,6.918,2.36,.026,.058,2.216,45);
 B(-13.595,6.917,2.327,2.567,.077,.09,45);
 B(-13.595,7.019,2.49,.468,.076,.184,55);
 signRelief(face,(u,v,z)=>pt(-13.595-u,7.065+v,z),'出口',0,0,2.518,.312,.118);
 for(let j=0;j<15;j++)B(-14.91+j*.049,7.021,.04,.027,.13,2.26,45);
 B(-14.578,7.055,.897,.718,.136,.461,45);
 B(-16.65,10.106,.063,.261,2.13,2.558,56);
 B(-16.465,10.101,.119,.153,2.022,2.434,55);
 for(const y of [12.8,21.47])lathe(-16.35,y,[[.042,.228],[4.88,.228]],0xdddddd,58,16);
 bin(-10.643,8.801);
 group('网架圆柱与收边');
 for(const y of [8.38,27.7]){
   lathe(10.22,y,[[.044,.408],[.189,.424],[.252,.379],[3.016,.379],[3.046,.413],[3.129,.413],[3.14,.366],[5.902,.366],[5.927,.405],[6.01,.405],[6.018,.366],[6.64,.366],[6.704,.409],[6.788,.409],[6.791,.316],[6.941,.316],[6.941,0]],0xe2e2e2,58,24);
   for(const z of [3.142,6.017])lathe(10.22,y,[[z,.369],[z+.529,.369]],0xb4b4b4,45,24);
 }
 group('伸缩桁架与篷布裙边');
 const {rails,front,back}=westHall.shelter,pitch=(back-front)/18;
 const height=(x,y)=>westCanopyHeight(y)-.046;
 for(const x of [rails[0],rails[2]])for(const y of [14.58,21.735]){
   lathe(x,y,[[.044,.135],[.069,.135],[.074,.081],[height(x,y),.081]],0x535558,55,12);
 }
 for(let j=0;j<=18;j++){
   const y=back-j*pitch,h=height(18.1,y);
   for(let i=0;i<12;i++){
     const a=12.6+i*11/12,b=a+11/12;
     rod([a,y,h-.263],[b,y,h-.263],.017,55,6);
     rod([a,y,h-.263],[a,y,h+.048],.011,55,5);
     rod([a,y,h-.263],[b,y,h+.055],.013,55,6);
     if(j<18&&(i===3||i===8))for(const t of [-1,1])
       rod([a,y,h-.246+.115*t],[a,y-pitch,h-.301-.115*t],.014,55,6);
   }
   if(j===18)break;
   for(const x of [12.54,23.66]){
     rod([x,y,h-.523],[x,y,h+.053],.019,55,7);
     for(const t of [-1,1])rod([x,y,h-.329+.201*t],[x,y-pitch,h-.385-.201*t],.016,55,6);
     const point=(t,d)=>pt(x,y-pitch*t,h+.127-.046*pitch*t-.095*Math.sin(Math.PI*t)-d);
     for(let i=0;i<6;i++){
       const a=i/6,b=(i+1)/6;
       face(point(a,0),point(b,0),point(b,.228),point(a,.228),0xcab19a,58);
     }
   }
 }
 // The centre span of the round shelter has a short raised vent.
 group('圆顶亭、折叠棚和偏心伞');
 const gazebo=(i,r,z)=>pt(31.4+r*Math.cos(Math.PI*i/12),13.85+r*Math.sin(Math.PI*i/12),z);
 for(let i=0;i<24;i++){
   tri(pt(31.4,13.85,4.541),gazebo(i,2.715,4.055),gazebo(i+1,2.715,4.055),0xdecbb5,58);
   face(gazebo(i,2.415,3.854),gazebo(i,2.415,4.093),gazebo(i+1,2.415,4.093),gazebo(i+1,2.415,3.854),0x585858,55);
   if(i%2===0)continue;
   const [x,y]=gazebo(i,6.998,0);
   lathe(x,y,[[.044,.041],[3.425,.041]],0x555555,55,7);
 }
 const green=(i,j,h)=>[37.04+13.65*i,10.25+6.28*i+(12.88-6.04*i)*j,h];
 for(let k=0;k<10;k++){
   for(const j of [0,1])for(const s of [-1,1])
     rod(green(k/10,j,3.184+.372*s),green((k+1)/10,j,3.184-.372*s),.02,45);
 }
 function umbrella(x,y,a,fold){
   const r=fold?.22:1.594,X=x+Math.cos(a)*1.375,Y=y+Math.sin(a)*1.375;
   slab(X,Y,.049,.556,.551,.142,.041,45);
   rod([X,Y,.163],[X,Y,2.762],.041,45,10);
   rod([X,Y,2.1],[X-.42*Math.cos(a),Y-.42*Math.sin(a),2.732],.022);
   const u=fold?X-.35*Math.cos(a):x,v=fold?Y-.35*Math.sin(a):y;
   rod([X,Y,2.68],[u,v,2.865],.031);
   const p=(i,f,h)=>[u+f*r*Math.cos(i*Math.PI/8),v+f*r*Math.sin(i*Math.PI/8),h];
   for(let i=0;i<16;i++){
     const shell=(j,t)=>{
       const q=j%2;
       return p(j,t*(fold?1-.279*q:1-.058*q),2.841-t*(fold?1.746:.582)-q*.064*t);
     };
     const xyz=v=>pt(...v);
     tri(pt(u,v,2.839),xyz(shell(i,1)),xyz(shell(i+1,1)),0xe0d1c2,i%2?0:58);
     if(!fold&&i%2===0)rod([u,v,2.775],shell(i,.987),.012,45,5);
     if(!fold)tri(pt(u,v,2.945),xyz(p(i,.226,2.787)),xyz(p(i+1,.226,2.787)),0xd3bcaa,58);
   }
   if(fold)lathe(u,v,[[1.744,.159],[1.802,.159]],0x858585,45,12);
 }
 for(const [x,y,a,t] of [[26.56,22.16,0,0],[30.84,22.311,1.5,0],[35.21,22.435,0,1],[39.1,24.291,1.38,0],[42.15,24.079,0,1],[46.89,25.34,.9,1],[50.88,25.84,-.96,0],[54.94,24.75,1.27,1],[54.82,20.9,-.82,0],[27.075,5.421,2,0],[31.191,5.612,0,1],[35.527,5.81,.8,0]]){
   umbrella(x,y,a,t);
   slab(x,y,.766,.887,.878,.062,.049,56);
   B(x,y,.045,.515,.518,.034,45);
   rod([x,y,.063],[x,y,.772],.052,45,10);
   for(const s of [-1,1]){
     slab(x+.743*s,y,.46,.419,.456,.049,.071,56);
     B(x+.941*s,y,.477,.034,.422,.406,56);
     for(const d of [-1,1])for(const m of [-1,1])rod([x+s*.743+.196*d,y+.19*m,.043],[x+s*.743+.172*d,y+.162*m,.471],.015);
   }
 }
 group('梯口外侧 · 连廊旁回收棚');
 // s runs from the tiled stair wall toward the parasols. Use the corridor
 // edge as the leading purlin and the tower corner as the far edge.
 const deck=westHall.deckReturn,W=deck.width;
 const start=s=>deck.front+s*deck.skew;
 const end=deck.back;
 const p=(s,v,z)=>pt(...deck.point(s,v),z);
 const R=fitout(g,p),bar=R.block;
 const roof=(s,t,z)=>p(s,start(s)*(1-t)+end*t,z);
 for(const [z,k] of [[3.055,56],[3.15,58]])
   face(roof(0,0,z),roof(W,0,z),roof(W,1,z),roof(0,1,z),0xb8b9b7,k);
 for(let j=0;j<=12;j++){
   const s=j*W/12;
   bar(s,(start(s)+end)/2,2.913,j%4?.045:.087,end-start(s),j%4?.146:.236,45);
 }
 for(let j=0;j<=9;j++){
   const t=j/9,a=start(0)*(1-t)+end*t,b=start(W)*(1-t)+end*t;
   bar(W/2,(a+b)/2,j%9?2.993:2.822,Math.hypot(W,b-a),.066,j%9?.068:.332,45,Math.atan2(b-a,W));
 }
 // The two front posts already belong to the arched corridor.
 for(const s of [.16,2.292,6.88,W-.073]){
   const y=end-.149;
   R.rod([s,y,.04],[s,y,3.031],.039,45,12);
   bar(s,y,.044,.174,.174,.023,45);
 }
 for(const s of [.062,W-.041])bar(s,(start(s)+end)/2,2.839,.084,end-start(s),.312,45);
 // Low wash trough at the wall, paired steel bins facing the hall mat.
 const v=deck.counter;
 bar(.028,(deck.front+end)/2,.037,.056,end-deck.front,.171,45);
 for(const z of [.736,1.127]){
   R.rod([.055,-9.914,z],[.055,v+.143,z],.022,45);
   R.rod([.055,v+.143,z],[.055,v+.143,2.921],.022,45);
   for(const y of [-9.64,-8.2,-6.76,-5.32])bar(.049,y,z-.041,.055,.041,.082,56);
 }
 bar(.074,-8.732,1.265,.083,.177,.127,58);
 R.rod([.064,-8.732,1.278],[.064,-8.732,3.521],.012,45);
 for(const s of [.303,2.167])for(const y of [v-.312,v+.304])
   R.rod([s,y,.047],[s,y,.798],.035);
 bar(1.232,v,.547,2.121,.81,.298,45);
 bar(1.232,v,.846,2.145,.867,.063);
 for(const s of [.72,1.731]){
   R.slab(s,v,.908,.922,.624,.026,.084,55);
   R.slab(s,v,.932,.823,.544,.019,.078,45);
   R.rod([s,v+.352,.863],[s,v+.352,1.202],.021);
   R.rod([s,v+.352,1.202],[s,v+.117,1.202],.021);
 }
 for(const s of [3.107,4.662]){
   for(const a of [-.697,.697])for(const d of [-.362,.362])bar(s+a,v+d,.045,.062,.062,.141,55);
   bar(s,v,.169,1.548,.875,1.046,45);
   bar(s,v,.472,1.557,.894,.038,56);
   bar(s,v,1.202,1.562,.925,.057,45);
   bar(s,v,1.259,1.403,.77,.014,55);
   bar(s,v-.45,.802,.229,.016,.306,56);
   for(let i=0;i<4;i++)bar(s,v-.461,.874+i*.043,.139,.012,.011,58);
 }
 R.bin(5.702,v-.594);R.bin(6.199,v-.486);R.bin(.574,-8.836);
 const mat=westHall.sideEntry.point(0,1.125);
 B(...mat,.044,2.31,1.34,.012,56,-westHall.sideEntry.yaw*Math.PI/180);
}
