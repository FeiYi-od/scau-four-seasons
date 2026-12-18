// SPDX-License-Identifier: MIT
// Independent lower hall. Room azimuth is +Y from the lake, datum -4.70.
const servingBays=[
 ['潮汕猪杂汤粉',3.05,2],['炒粉炒饭',2.42,2],['鸡公煲',1.94,1],
 ['西园小厨',1.95,1],['小炒盖浇饭',2.55,2],['精品快餐',4.12,3],
 ['香辣烤鱼',2.74,2],['麻辣香锅',2.49,2],['梅州腌面',1.8,1],
 ['杂粮饭',1.85,1],['烧腊快餐',3.22,2],['老西安油泼面',4.06,3],
 ['西北风味',3.22,2],['杂粮煎饼',1.9,1],['南昌拌粉',1.89,1],
 ['肉夹馍',2.92,2],['粗粮包点',2.4,1],['奶茶果汁',2.18,1],['水饺',3.17,2],['糖水甜品',3.74,2]
];
const art={
 shop:[0,2048,1400,520],cola:[0,2576,1090,635],coast:[0,3220,1120,443],
 safety:[1410,2050,615,408],hours:[1410,2470,393,485],direction:[1810,2470,224,485],
 tea:[0,3675,1664,260],exit:[1110,2580,285,236],wash:[1110,2830,283,134],
 ribbon:[0,3944,2040,148],prices:[1135,3010,880,366],warning:[1685,3440,348,486],
 hygiene:[1135,3410,514,231],milk:[1110,2970,257,34]
};
function cell(j,row=0){return [2056+j%2*1018,6+Math.floor(j/2)*408+row*204,1004,197]}
function lakeAtlas(g,photo,rect){
 const print=(key,x,y,w,h)=>g.drawImage(photo,...rect[key],x,y,w,h);
 const fill=(c,x=0,y=0,w=1000,h=200)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
 const text=(t,x,y,size,c,max,font='KaiTi,SimSun,serif',outline)=>{
   g.font='bold '+size+'px '+font;g.textBaseline='middle';g.textAlign='center';
   if(outline){g.lineWidth=size*.105;g.strokeStyle=outline;g.strokeText(t,x,y,max)}
   g.fillStyle=c;g.fillText(t,x,y,max);
 };
 function tile(r,h,fn){
   g.save();g.translate(r[0],r[1]);g.scale(r[2]/1000,r[3]/h);
   g.beginPath();g.rect(0,0,1000,h);g.clip();fn();g.restore();
 }
 function grad(c,d,h){let t=g.createLinearGradient(0,0,0,h);t.addColorStop(0,c);t.addColorStop(1,d);return t}
 function bowl(x,y,r,n){
   g.save();g.translate(x,y);g.scale(r,.73*r);let seed=812+n;
   const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
   function dot(a,b,k,col){g.beginPath();g.arc(a,b,k,0,6.284);g.fillStyle=col;g.fill()}
   dot(.03,.09,1.01,'#69594f80');dot(0,0,1,'#fefdf7');dot(0,0,.91,'#dac7ac');
   dot(0,0,.87,['#a3501d','#983d1c','#e0c69e'][n%3]);
   for(let i=0;i<154;i++){
     let a=rnd()*6.284,q=.78*Math.sqrt(rnd());
     dot(q*Math.cos(a),q*Math.sin(a),.027+rnd()*.125,['#ffdf92','#f3bf60','#b44614','#752a16','#773220','#5b3519','#6c9732','#d94112','#fff1ce'][Math.floor(rnd()*9)]);
   }
   g.restore();
 }
 for(const [j,[title]] of servingBays.entries()){
   tile(cell(j),200,()=>{
     const neon=j===12,blue=j>5,hot=j===19;
     fill(neon?'#232022':j===17?'#b6ea79':grad(blue?'#d6ecfc':'#ebdfce',blue?'#fbfffa':'#fffaf2',200));
     g.lineWidth=3;g.strokeStyle=neon?'#742512':blue?'#7b9caf':'#876c5f';g.strokeRect(9,8,982,184);
     const pict=!neon&&j!==11;
     if(pict)bowl(865,99,110,j);
     if(neon){
       g.shadowColor='#fc2806';g.shadowBlur=20;
       text('传 统',97,70,50,'#ffc1ae',150);text('美 食',97,133,50,'#ffc1ae',150);
     }
     const ink=neon?'#ff3528':hot?'#ae4735':j===11?'#24296d':blue?'#244869':'#32201d';
     text(title.split('').join(j===12?'  ':' '),pict?372:neon?575:500,105,143,ink,pict?680:neon?668:943,undefined,neon?'#8a1309':'#fffef6');
   });
   tile(cell(j,1),200,()=>{
     fill(grad(j%3?'#fff6e1':'#eedabc',j%3?'#e4c9a4':'#fff8ec',200));
     fill('#8e3022',0,190,1000,10);bowl(790,96,128,j+1);
     text(title,300,68,89,'#772522',490);
     text(['现 做 现 卖','风 味 美 食','招 牌 推 荐'][j%3],300,150,42,'#59402c',505);
     if(j===19||j===16||j===17)print(j===19?'sugar':j===17?'juice':'snack',0,0,1000,200);
   });
 }
 tile(art.shop,370,()=>{
   fill(grad('#087cef','#dbf4ff',370),0,0,1000,370);
   for(let i=0;i<33;i++)fill('#94c9ee',i*32,237+28*Math.sin(i*4),22,138);
   for(let i=0;i<35;i++)for(const x of [0,1000]){
     g.beginPath();g.arc(x+(x? -1:1)*(i*93%175),370-(i*33%340),8+i%6*4,0,6.29);g.fillStyle=i%2?'#ffa609':'#ffe543';g.fill()
   }
   g.save();g.translate(132,210);g.rotate(.25);
   fill('#ffb50e',-51,-98,102,229);fill('#ffe852',-37,-110,56,226);fill('#ff9c05',-21,-148,42,47);
   fill('#e54417',-27,-157,54,22);fill('#155ac8',-51,-44,102,81);
   text('橙汽',0,-4,35,'#fff',94);g.restore();
   for(const [j,s] of ['西 园 一 楼','小   卖   部'].entries())
     text(s,564,114+147*j,123,'#eb8410',635,'Microsoft YaHei','#fff9ea');
 });
 tile(art.cola,586,()=>{
   fill(grad('#2a151a','#9c2321',586),0,0,1000,586);
   print('refresh',0,0,1000,585);fill('#5a081777',0,0,1000,586);
   text('可口可乐',500,288,164,'#fff5ee',820);
   text('畅 享 美 味',512,443,50,'#fff5ee',625);
 });
 tile(art.coast,400,()=>{
   fill(grad('#80b8cd','#fff6da',240),0,0,1000,241);
   fill(grad('#4e9ba0','#94c9b9',160),0,240,1000,160);
   for(let i=0;i<125;i++)fill('#f6f9d654',i*397%1000,247+i*61%151,8+i%53,2);
   for(let j=0;j<8;j++){
     g.save();g.translate(j%2?1000:0,383);g.scale(j%2?-1:1,1);
     fill('#c8b076',0,-29+j*4,220+j*22,35);
     const x=54+j*34,y=-343+j*23;
     g.beginPath();g.moveTo(x-63,0);g.quadraticCurveTo(x-67,y*.7,x,y);g.strokeStyle='#64452c';g.lineWidth=11;g.stroke();
     for(let i=0;i<11;i++){
       g.save();g.translate(x,y);g.rotate(-1.9+i*.38);
       g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(56,-72,145,7);g.quadraticCurveTo(49,-36,0,0);g.fillStyle=i%2?'#354b32':'#667342';g.fill();g.restore()
     }g.restore();
   }
 });
 tile(art.tea,156,()=>{
   fill(grad('#bf8c49','#d9b879',156));bowl(77,78,65,1);bowl(928,78,65,3);
   text('西 园 一 楼',351,83,92,'#92211b',385,undefined,'#fff8df');
   text('茶 餐 厅',710,82,84,'#281710',275,undefined,'#fff8df');
 });
 tile(art.ribbon,74,()=>{
   fill('#f3e3bd');fill('#9e4734',0,68,1000,3);
   for(const [j,s] of ['文明就餐　自觉排队','节约是美　浪费是丑','珍惜粮食　反对浪费'].entries()){
     text(s,j*333+165,37,31,'#852a21',275);bowl(j*333+321,35,18,j)
   }
 });
 for(const [key,bg,ink,lines,h] of [
   ['hours','#396b59','#fffef4',['茶餐厅','营业时间','上午 11:00–13:30','下午 17:00–19:30'],1250],
   ['direction','#13447b','#fff',['沿着楼梯 ↑','西园食堂二楼','由此入口直上'],2000],
   ['safety','#fff9f5','#98272a',['温 馨 提 示','地面湿滑　注意安全'],660],
   ['warning','#fff','#b5251d',['禁 止','携带宠物','进入食堂'],1300],
   ['hygiene','#20665b','#ffea9f',['爱护环境卫生','请勿乱贴乱放'],440],
   ['wash','#3db5ca','#14374c',['洗 手 池'],430],
   ['exit','#a51d21','#fff',['出 口'],720],
   ['prices','#faf6ea','#973228',['营业时间','早餐 06:30–08:30　午餐 11:00–13:00','晚餐 17:00–19:00　夜宵 19:00–21:30'],425]
 ]){
   tile(art[key],h,()=>{
     fill(bg,0,0,1000,h);g.strokeStyle=ink;g.lineWidth=13;g.strokeRect(15,15,970,h-30);
     lines.forEach((s,i)=>text(s,500,(i+.5)*h/lines.length,h/lines.length*.63,ink,890,'Microsoft YaHei'));
   })
 }
}
// Map signs in the same atlas as the original facade, allowing floor decals.
function board(out,pt,u,v,z,w,h,[x,y,W,H],floor=false){
 const q=(s,t)=>pt(u+(s-.5)*w,v+(floor?t*h:0),z+(floor?0:t*h));
 const [a,b]=pt(0,0,0),[A,B]=pt(0,1,0);
 for(const [s,t] of [[0,0],[1,0],[1,1],[1,1],[0,1],[0,0]])
   out.push(...q(s,t),(x+2+(W-4)*s)/4096,(y+2+(H-4)*(1-t))/4096,0,(x>=2056||y===2048?54:41)/255,...(floor?[0,0,1]:[A-a,B-b,0]));
}
function tube3(face,pt,a,b,r,color,k=45,n=8){
 const d=b.map((v,i)=>v-a[i]),L=Math.hypot(...d),[x,y,z]=d.map(t=>t/L);
 const m=Math.hypot(x,y),u=m?y/m:1,v=m?-x/m:0;
 function p(q,i){
   const X=r*Math.cos(i*Math.PI*2/n),Y=r*Math.sin(i*Math.PI*2/n);
   return pt(q[0]+u*X-z*v*Y,q[1]+v*X+z*u*Y,q[2]+(x*v-y*u)*Y);
 }
 for(let i=0;i<n;i++)face(p(a,i),p(b,i),p(b,i+1),p(a,i+1),color,k);
}
function lakeEntrance({frame,face,out},pt){
 const {box,lathe,panel}=frame(pt),front=lakeDoor,cream=0xf5f1e9,metal=0x9fa6a7,ink=0x333c40;
 const sign=(x,y,z,w,h,src)=>board(out,(a,d,k)=>pt(x+a,y-d,k),0,0,z,w,h,src);
 const left=-10.35,right=2.08,c=(left+right)/2;
 // Continuous soffit below the projecting balcony, at the same level as the colonnade.
 const [X,Y]=westArc.point(0,3),a=[3.9,lakeEdge],b=[X,Y];
 face(pt(left,lakeEdge,3.946),pt(...a,3.946),pt(...b,3.946),pt(right,front,3.946),cream);
 face(pt(left,lakeEdge,3.946),pt(right,front,3.946),pt(left,front,3.946),pt(left,lakeEdge,3.946),cream);
 box(c,front-.16,3.69,right-left,.31,.26,cream);
 for(const x of [-7.9,-4.27,-.28]){
   lathe(x,9.33,[[3.891,0],[3.891,.132],[3.947,.14]],ink,45,20);
   lathe(x,9.33,[[3.884,0],[3.886,.12],[3.89,.12]],0xfff7e4,39,20);
 }
 // From the side landing to the door jamb: three fixed panes, no wall in the foyer.
 function sash(p,length,n){
   const f=frame(p);f.panel(0,length,0,.077,3.62,0x82a0a3,49);
   for(let i=0;i<=n;i++)f.box(length*i/n,0,.05,.048,.082,3.68,ink,45);
   for(const z of [.052,1.97,2.47,3.66])f.box(length/2,0,z,length,.088,.051,metal,45);
   f.box(length/2,0,0,length,.16,.079,cream,40);
   const m=length*.5;
   for(const z of [2.019,2.405])f.box(m,-.036,z,length/n,.032,.04,ink,45);
   for(const i of [-1,1])f.box(m+i*(length/n-.061)*.5,-.036,2.02,.032,.035,.414,ink,45);
   f.box(length/2,0,3.7,length,.173,.73,cream);
 }
 sash((u,v,z)=>pt(left+u,front+v,z),3.38,3);
 const dx=X-right,dy=Y-front,L=Math.hypot(dx,dy);
 sash((u,v,z)=>pt(right+(u*dx-v*dy)/L,front+(u*dy+v*dx)/L,z),L,5);
 // Silver reveals with a recessed illuminated fascia, transom and vinyl strips.
 for(const x of [-6.78,.12])box(x,front,0,.407,.392,3.916,0xa7a8a5,45);
 box(-3.33,front,3.476,6.55,.29,.43,0xa8a7a3,45);
 box(-3.33,front-.08,2.658,6.54,.344,.821,ink);
 sign(-3.33,front-.257,2.683,6.489,.77,art.tea);
 panel(-6.58,-.08,front,2.139,.51,0xabc3c2,49);
 for(const z of [2.125,2.613])box(-3.33,front,z,6.52,.122,.065,metal,45);
 for(let j=0;j<=8;j++)box(-6.58+j*.8125,front,2.132,.044,.117,.503,metal,45);
 for(let j=0;j<30;j++){
   const x=-6.58+(j+.5)*6.5/30,len=(x>-5.85&&x< -4.11)?.23:2.08;
   panel(x-.103,x+.103,front-.035,2.13-len,len,0xccdbd9,49);
   box(x+.1,front-.04,2.13-len,.012,.023,len,metal,45);
   if(len>1)box(x,front-.04,.046,.202,.026,.065,metal,45);
 }
 box(-3.33,front,.001,6.55,.335,.013,0x734335);
 sash((u,v,z)=>pt(.33+u,front+v,z),right-.33,2);
 // Tray return offset to the right, fully under cover. Recessed floor drain at both steps.
 for(const x of [-.44,1.79])for(const y of [10.008,10.62]){
   box(x,y,.068,.046,.047,.791,metal,45);box(x,y,0,.075,.081,.076,ink);
 }
 for(const z of [.145,.81])box(.675,10.315,z,2.33,.7,.055,metal,45);
 box(.675,9.967,.211,2.265,.029,.52,0x14583f);
 for(let j=0;j<2;j++)for(let i=0;i<11;i++)box(-1.6+.69*j,10.315,.002+i*.046,.646,.481,.042,i%2?0x1858ac:0x2350a0);
 lathe(-2.31,10.29,[[.002,.164],[.395,.207],[.395,.183],[.023,.14]],cream);
 for(let j=0;j<3;j++)box(.13+j*.6,10.31,.866,.566,.462,.131,0x215395);
 for(let i=0;i<2;i++){
   const y=7.904+i*.026;
   box(-3.48,y,-.303,13.64,.021,.014,ink,45);
 }
 for(let i=0;i<221;i++)box(-10.28+i*.062,7.902,-.302,.023,.142,.013,metal,45);
 // Warm end wall with the landscape, glazed return and a service door behind the seats.
 const wall=(u,v,z)=>pt(-10.31+v,u,z),f=frame(wall);
 f.box(19.372,0,0,16.78,.14,4.44,cream);
 f.box(19.372,.08,0,16.78,.035,.121,0x512d24);
 f.box(16.67,.107,1.233,3.31,.119,1.268,0x583e29);
 f.box(16.67,.169,1.268,3.241,.018,1.196,0xcdab7d,45);
 board(out,wall,16.67,.18,1.297,3.16,1.149,art.coast);
 for(let j=0;j<7;j++){
   const u=20.39+j*1.099;
   f.box(u,.083,.923,1.093,.03,2.556,0x72888d);
   f.box(u-.53,.112,.93,.052,.082,2.56,metal,45);
   for(const z of [.92,1.78,2.681,3.45])f.box(u,.12,z,1.1,.059,.052,metal,45);
 }
 f.box(13.59,.085,.02,1.36,.033,2.475,metal,45);
 f.box(13.59,.11,.14,1.24,.032,2.239,0x7398a0);
 f.box(13.59,.13,1.06,1.244,.022,.042,0x24416b);
 box(14.31,30.23,0,49.4,.17,4.43,cream,40);
}
function wallBasin({frame,out},p,L,n){
 const {box,lathe}=frame(p),steel=0xa2a5a3,pipe=0xe9e8df,blue=0x165089,sections=n>8?4:3;
 box(0,.098,.625,L,.072,.319,steel,45);
 box(0,.342,.632,L,.492,.036,0x747974,45);
 box(0,.596,.609,L,.052,.204,steel,45);
 box(0,.602,.797,L,.066,.033,0xd2d5d3,45);
 box(0,.179,.946,L-.214,.051,.045,blue);
 for(let j=0;j<=sections;j++){
   const u=(L-.036)*(j/sections-.5);
   box(u,.357,.636,.032,.531,.18,steel,45);
   box(u,.117,.203,.044,.044,.429,0x555954,45);
   box(u,.347,.578,.045,.503,.047,0x717878,45);
   for(let k=0;k<11;k++)box(u,.117+k*.039,.218+k*.036,.036,.069,.048,steel,45);
 }
 for(let j=0;j<n;j++){
   const x=L*((j+.5)/n-.5);
   box(x,.236,.949,.024,.158,.033,pipe);
   lathe(x,.298,[[.894,.019],[.961,.016],[.972,.009],[.982,.014]],pipe,0,9);
   box(x,.283,.98,.027,.06,.013,pipe);
   lathe(x,.353,[[.669,.024],[.672,.023],[.672,0]],0x383a39,45,7);
 }
 const span=n>8?L-.72:1.33;
 for(let j=0;j<=(n>8?8:1);j++){
   const x=span*(j/(n>8?8:1)-.5);
   lathe(x,.236,[[.282,.044],[.308,.037],[.521,.037],[.546,.052],[.633,.052]],pipe,0,10);
 }
 box(0,.236,.274,span+.05,.09,.083,pipe);
 for(let j=1;j<sections;j++)box(L*(j/sections-.5),.236,.265,.034,.106,.106,steel,45);
 if(n>8){
   board(out,p,-.48,.624,.621,.319,.164,art.wash);
   for(const x of [-1.34,.075,1.97]){
     lathe(x,.041,[[1.08,.046],[1.169,.043],[1.18,.022],[1.203,.013]],0xbaccca,0,10);
     box(x,.064,1.202,.014,.068,.019,pipe);
   }
 }
}
function landingFinish({frame,face,out},p,i,L,H){
 const {box,lathe}=frame(p),w=0xf2f1eb,s=0x939b9a,k=0x4d2220;
 const d=L*.5;
 if(i){
   box(0,-.025,.02,L,.148,1.027,w,43);box(0,.016,1.044,L,.224,.04,w);
   for(let u=-d+.05;u<d;u+=.155)box(u,-.26,1.065,.016,.017,.927,0x313630,45);
   for(const z of [1.14,1.889])box(0,-.26,z,L,.029,.028,0x2a302e,45);
   box(0,-.01,3.469,L,.26,H-3.469,w);
   // The painted low return is on the outside only, clear of the stair mouth.
   box(-d+.942,6.344,.013,1.876,.191,.787,w,40);
   box(-d+.942,6.344,.477,1.876,.2,.326,0xdb9692,40);
   box(-d+.942,6.344,.8,1.892,.209,.104,w,40);
   box(-d+1.801,5.794,.013,.165,1.068,.823,w,43);
   box(-d+1.801,5.794,.826,.209,1.097,.08,w,40);
   box(-d+1.801,5.706,.026,.172,1.076,.105,k);
   box(-d+1.932,3.55,.027,.752,.591,.005,0xa52726);
   board(out,p,-d+1.932,3.286,.033,.724,.529,art.exit,true);
   face(p(-d+1.562,3.17,.033),p(-d+1.174,3.55,.033),p(-d+1.562,3.93,.033),p(-d+1.562,3.17,.033),0x9d2220);
 }else{
   // Solid tiled wall, open lattice gate at left, no imaginary cubicle by the stair.
   box(-.21,.021,.018,L+.42,.17,1.838,w,43);
   box(-.21,0,1.854,L+.42,.177,H-1.854,w);
   board(out,p,.521,.111,1.318,.531,.337,art.safety);
   box(-.21,.123,.027,L+.42,.034,.14,k);
   for(const u of [-.05,1.39]){
     lathe(u,1.39,[[.034,.327],[.038,.33],[.038,0]],0x48433d,45,36);
     for(let j=-6;j<=6;j++)box(u+j*.04,1.39,.038,.014,2*Math.sqrt(.074-j*j*.0016),.002,0x67655e,45);
   }
   box(d-.646,.75,.033,.295,.272,.58,0x263138);box(d-.646,.75,.611,.313,.292,.094,0x132026);
   // The grille is fixed to the tower, independent of the new basin wall.
   {
   const fixed=(u,v,z)=>p(u,v-2.56,z),{box}=frame(fixed);
   const gate=-d-.729;
   // Two open leaves attached to opposite jambs; the high grille bears on the side wall.
   box(gate,.975,.022,.138,1.92,2.27,w,43);
   box(gate,1.005,0,.154,1.93,.124,k);
   for(const j of [0,1]){
     const u=gate+j*.022,v=j?3.904:1.936;
     const F=frame((a,b,z)=>j?fixed(u+b,v+a,z):fixed(u+a,v+b,z));
     for(let t=0;t<=16;t++)F.box(t*.059,0,.03,.016,.037,2.247,s,45);
     for(let t=0;t<24;t++)F.box(.477,0,.049+.096*t,.952,.034,.017,s,45);
     F.box(.477,0,.963,.952,.063,.333,s,45);
     for(const a of [0,.95])F.box(a,0,.018,.047,.065,2.307,s,45);
   }
   box(gate,5.663,.022,.143,1.532,2.268,w,43);
   for(let j=0;j<33;j++)box(gate,1.93+j*.094,2.274,.027,.021,1.868,0x4a514d,45);
   for(let j=0;j<7;j++)box(gate,3.436,2.316+j*.29,.043,3.056,.031,s,45);
   box(gate,5.663,2.274,.141,1.532,1.91,w);
   }
   for(let j=0;j<6;j++)box(d-.335,3.34,.084+j*.203,.439,1.146,.019,0x33302c,45);
   for(let j=0;j<8;j++)box(d-.335,2.79+j*.158,.042,.378,.018,1.152,0x34312e,45);
   board(out,p,-2.917,3.887,1.438,.467,.625,art.hours);
   board(out,p,-3.379,3.887,1.438,.345,.625,art.direction);
 }
 box(0,.098,.025,L,.033,.131,k);
 for(const u of [-.283*L,.283*L]){
   lathe(u,2.57,[[H-.143,0],[H-.143,.147],[H-.077,.15]],0x424745,45,24);
   lathe(u,2.57,[[H-.153,0],[H-.153,.131],[H-.142,.134]],0xf1eee5,0,24);
   box(u,1.339,H-.091,.022,2.51,.02,s);
 }
}
function retailCorner(ctx,pt){
 const {frame,out,face}=ctx,bright=0xe6edf1,silver=0xa7b4b8,iron=0x483e36;
 const P=(u,d,z)=>pt(...lakeShop.point(u,d,z)),{box,lathe}=frame(P);
 mark('building',out.length,'一楼右门 · 小卖部与玻璃冷柜');
 box(0,-2.348,3.319,4.56,4.81,.119,bright);
 box(0,-4.708,.02,4.56,.083,3.3,0xe6eff0);
 for(const x of [-1.12,1.12]){
   board(out,(u,v,z)=>P(-u,-v,z),x,4.753,.016,2.214,1.924,art.cola);
 }
 box(0,.014,2.067,4.55,.18,1.351,iron,45);
 board(out,P,0,.112,2.101,4.476,1.262,art.shop);
 signRelief(face,P,'西园一楼',0,.122,2.777,1.86,.422,55);
 signRelief(face,P,'小卖部',0,.122,2.213,1.58,.484,55);
 for(const side of [-1,1]){
   const sidePt=(u,d,z)=>P(side*(2.234+d),-2.351+u*side,z),f=frame(sidePt);
   for(let j=0;j<3;j++){
     const v=1.57*(j-1);
     f.box(v,0,0,1.571,.074,1.823,0x513236);
     board(out,sidePt,v,.041,.026,1.519,1.757,art.cola);
     f.panel(v-.771,v+.771,0,1.828,1.487,0xb4c9d2,49);
     f.box(v,0,3.41,1.57,.072,.979,0xc2d0cb);
     f.box(v+.77,0,0,.054,.115,4.423,silver,45);
   }
   for(const z of [.03,1.817,3.344,4.367])f.box(0,0,z,4.75,.11,.065,silver,45);
   box(side*2.228,.002,0,.088,.18,4.4,silver,45);
   for(const y of [-1.22,-2.859])box(side*1.096,y,3.292,.582,.569,.036,bright,39);
 }
 for(let i=-2;i<=2;i++){
   box(i*.91,.01,3.465,.9,.056,.924,0xd9e0da);box(i*.91+.437,.014,3.443,.036,.125,.956,silver,45);
 }
 // Frosted leaf, open on the cashier side. The main passage stays on the left.
 box(1.86,.002,.005,.691,.1,2.082,0xbabbb2);
 board(out,P,1.858,.057,.05,.68,1.355,art.cola);
 const pane=frame((x,d,z)=>P(.836+.936*x+.35*d,.203-.35*x+.936*d,z));
 pane.box(0,0,.057,1.4,.044,1.936,0xb4c2be);
 for(const a of [-.701,.701])pane.box(a,0,.01,.055,.075,2.052,silver,45);
 for(const z of [.026,1.993])pane.box(0,0,z,1.44,.078,.064,silver,45);
 // The cashier's worktop and terminal clear the handles on the right fridge bank.
 const desk=.595,front=desk-.417;
 const register=(u,d,z)=>P(front-d,-1.216+u,z);
 box(desk,-1.215,0,.834,1.59,.907,0x941422);
 box(desk,-1.215,.902,.902,1.66,.053,iron);
 box(desk-.092,-1.123,.943,.24,.257,.188,0x242738);
 box(desk-.215,-1.123,.971,.012,.215,.121,0x5e8396);
 box(desk-.25,-1.623,.956,.142,.139,.12,0x241c26);
 board(out,register,0,.004,.12,1.42,.583,art.shop);
 const colors=[0x922027,0xcb1f32,0xe6b921,0xf3cf26,0xb41721];
 function fridge(p,index){
   const {box,lathe,panel}=frame(p),col=colors[index%5];
   box(0,0,0,.855,.759,2.186,col);
   box(0,.384,.198,.76,.024,1.782,0x283034);
   for(let i=0;i<6;i++){
     const h=.216+i*.29;
     box(0,.491,h,.76,.217,.019,bright,45);
     for(let j=-3;j<=3;j++){
       const c=[0xbd241e,0xf4cd34,0x95b744,0xeef4eb,0xdd842b,0x427db2][(i+index+Math.floor((j+3)/4))%6];
       const x=j*.098;
       lathe(x,.514,[[h+.023,.037],[h+.192,.039],[h+.219,.019],[h+.242,.019]],c,0,6);
       box(x,.551,h+.092,.064,.008,.047,bright);
     }
   }
   panel(-.36,.36,.607,.196,1.78,0xdef0fa,49);
   for(const a of [-1,1]){
     box(.393*a,.483,.157,.062,.246,1.843,col);
     box(.343*a,.536,.199,.017,.017,1.774,0xdbffff,39);
   }
   box(0,.497,1.981,.851,.25,.197,col);
   box(0,.491,.018,.84,.254,.181,col);
   box(.28,.641,.812,.031,.057,.482,bright,45);
   board(out,p,0,.625,1.997,.797,.169,art.cola);
 }
 for(let j=0;j<4;j++)fridge((u,d,h)=>P(-1.747+j*.865+u,-4.25+d,h),j);
 for(let j=0;j<3;j++)fridge((u,d,h)=>P(1.806-d,-3.15+j*.864-u,h),j+2);
 // Wall shelving, on the left as the customer walks in. A single set
 // of shared posts runs from the entry jamb up to the rear cooler doors.
 mark('building',out.length,'一楼小卖部 · 左墙通长货架');
 const {start,end,bays,tiers}=lakeShop.rack;
 const pitch=(start-end)/bays,middle=(start+end)/2;
 const rack=frame((a,b,z)=>P(-2.16+b,middle-a,z));
 const cream=0xf6efdf,ruby=0xbc2e2a;
 rack.box(0,.022,.049,start-end,.033,2.036,0xbfc5c1,45);
 rack.box(0,.204,.014,start-end,.395,.151,0x383f40);
 for(let j=0;j<=bays;j++){
   const x=(j-bays/2)*pitch;
   rack.box(x,.052,.01,.036,.067,2.116,silver,45);
   rack.box(x,.232,.027,.036,.415,.112,silver,45);
 }
 const palette=[0xf1bd2d,0xbf3422,0x539842,0x3164ae,0xf4d298,0xd66930,0x933f62,0x4fadaa];
 for(let row=0;row<=tiers;row++){
   const h=.158+row*.32,depth=.428-row*.012;
   rack.box(0,depth/2+.054,h,start-end,depth,.026,cream,45);
   rack.box(0,depth+.051,h-.013,start-end,.023,.046,ruby);
   if(row===tiers)break;
   for(let j=0;j<bays;j++){
     const x=(j-(bays-1)/2)*pitch,mode=(row+j*2)%3;
     for(let side of [-1,1]){
       const label=x+side*.216;
       rack.box(label,depth+.064,h-.009,.142,.005,.037,cream);
       rack.box(label-.021,depth+.068,h+.004,.073,.004,.008,0x553f33);
     }
     for(let n=0;n<6;n++){
       const a=x+(n-2.5)*.136,c=palette[(j*3+row+Math.floor(n/3))%8];
       const b=depth-.028,t=h+.026;
       if(mode===0){ // cylindrical tins with light rims
         rack.lathe(a,b,[[t,.056],[t+.197,.06],[t+.208,.055],[t+.208,0]],c,0,10);
         rack.lathe(a,b,[[t+.171,.061],[t+.196,.061]],cream,45,10);
         rack.box(a,b+.059,t+.067,.067,.006,.05,cream);
       }else{
         const H=(mode===1?.24:.204)+.008*(n%3);
         rack.box(a,b,t,.12,.126,H,c);
         rack.box(a,b+.064,t+.074,.087,.005,.084,cream);
         rack.box(a,b+.068,t+.128,.062,.004,.016,ruby);
         rack.box(a,b+.065,t+.038,.081,.005,.014,0xe4bf72);
         if(mode===1)rack.box(a,b,t+H,.119,.045,.022,c);
       }
       rack.box(a,b-.134,t,.116,.112,.181,c);
     }
   }
 }
 mark('building',out.length,'一楼小卖部 · 手推车与整箱饮料');
 // The narrow trolley parks between the cashier and the glazed entrance.
 for(const z of [.124,.688])box(1.91,.326,z,.628,.5,.028,silver,45);
 for(const u of [1.64,2.18])for(const v of [.132,.522]){
   box(u,v,.055,.025,.026,.682,silver,45);
   box(u,v,.008,.072,.098,.083,iron);
 }
 for(let k=0;k<4;k++){
   for(let j=-2;j<=2;j++)for(let i=0;i<3;i++){
     lathe(-.66+j*.108,-2.89+i*.105,[[k*.261,.046],[k*.261+.211,.046],[k*.261+.239,.021],[k*.261+.26,.021]],0xb1cad5,0,7);
   }
   box(-.66,-2.777,.04+.261*k,.564,.336,.088,0xb0181e);
 }
}
function hotLine(ctx,pt){
 const {frame,face,out}=ctx,white=0xfaf0de,steel=0x939a9e,black=0x312e2b;
 mark('building',out.length,'一楼档口 · 连续取餐窗与转角甜品档');
 // Anchor the end on the actual lower pane. Mitre every depth of the
 // counter and canopy so the angled run closes against the glazed wall.
 const [G,J]=westArc.point(westLake.serviceBay/80,3);
 const [endX,endY]=westArc.point((westLake.serviceBay+1)/80,3);
 const slope=(endY-J)/(endX-G);
 const bend=[35.72,27.55],knee=[G-.72,15.75],turn=[G,14.03];
 const pieces=[];
 let at=[-6.4,27.55];
 const add=(i,end,count,label=servingBays[i][0])=>{
   const [x,y]=at,dx=end[0]-x,dy=end[1]-y;
   pieces.push({i,label,count,x,y,w:Math.hypot(dx,dy),theta:Math.atan2(dy,dx)});
   at=end;
 };
 // Signs visible in the overlapping views of the tea room, long
 // tables and window. The last four signs turn toward the lake.
 const straight=servingBays.slice(0,13).map(([name,w,count],i)=>[i,w,count,name]);
 straight.splice(5,0,[5,3.11,2,'海南砂锅米线'],[5,3.26,2,'尚品卤味']);
 const scale=(bend[0]-at[0])/straight.reduce((sum,p)=>sum+p[1],0);
 for(const [i,w,count,label] of straight)add(i,[at[0]+w*scale,bend[1]],count,label);
 const along=t=>bend.map((n,j)=>n+(knee[j]-n)*t);
 add(13,along(.158),2);add(14,along(.317),2);add(15,along(.557),3);
 add(16,along(.795),2);add(17,knee,2);add(17,turn,1,'');
 add(18,[G,10.62],3);add(19,[G,J],3);
 for(const [j,{i,label,x,y,w,count,theta}] of pieces.entries()){
   const c=Math.cos(theta),s=Math.sin(theta);
   const X=x+w*c/2,Y=y+w*s/2;
   const m=Math.tan(((pieces[j-1]?.theta??theta)-theta)/2);
   const n=j===pieces.length-1 ? slope : Math.tan(((pieces[j+1]?.theta??theta)-theta)/2);
   const P=(u,v,h)=>{
     const k=u+v*(m*(.5-u/w)+n*(.5+u/w));
     return pt(X+c*k+s*v,Y+s*k-c*v,h);
   };
   const {box,lathe,panel}=frame(P),height=i<13?3.35:3.06;
   // Closed back, service pass, a dark reveal, counter and tills in front.
   box(0,-2.89,0,w,.152,4.426,0xeaeee9,43);
   box(0,-1.9,.012,w,.66,.842,0xb0b1a9,45);
   box(0,-1.87,.86,w,.758,.069,steel,45);
   box(0,-1.88,2.16,w,.781,.435,0xcdd0cf,45);
   box(0,-1.558,2.131,w*.87,.056,.027,0xf7d8ac,39);
   box(0,-.196,0,w,.703,.836,0xe3dbcc,43);
   for(const h of [.084,.462,.598,.734])box(0,.162,h,w,.018,.036,steel,45);
   box(0,-.123,.837,w,.941,.067,black,45);
   box(0,-.134,.904,w,.622,.042,steel,45);
   box(0,-.23,height-.903,w,.491,4.424-height+.903,white);
   box(0,.081,height-.923,w-.012,.181,.917,i===12?0x1e2526:0xabb7bd,45);
   const z=height-.886;
   if(label){
     const neon=i===12;
     box(0,.178,z,w-.048,.016,.835,neon?black:white,neon?55:57);
     signRelief(face,P,label,0,.192,z+.19,Math.min(w-.23,.468*label.length),.44,neon?57:55);
     if(label===servingBays[i][0])board(out,P,0,.179,z,w-.048,.835,cell(i));
     if(typeof hi==='function'&&label==='尚品卤味')photoPanel(out,P,-w*.49,w*.49,.219,z,.83,1504,912,540,108);
   }
   box(0,.089,z-.037,w,.179,.028,0xfcebcf,39);
   if(typeof hi==='function'&&(label==='海南砂锅米线'||label==='尚品卤味')){
     photoPanel(out,P,-w*.48,w*.48,.012,1.845,z-1.875,label==='海南砂锅米线'?1504:960,label==='海南砂锅米线'?800:912,540,108);
   }
   for(let j=0;j<count;j++){
     const W=w/count,u=(j+.5)*W-w/2;
     box(u-W/2,-.055,.911,.052,.162,z-.913,steel,45);
     if(i<13){
       box(u,-.051,1.832,W-.038,.082,z-1.844,white);
       if(label===servingBays[i][0])board(out,P,u,.003,1.843,W-.067,z-1.871,cell(i,1));
       panel(u-W/2+.026,u+W/2-.026,-.076,1.497,.328,0xa4c9d4,typeof hi==='function'?15:49);
       box(u,-.056,1.482,W,.071,.045,steel,45);
       if((i+j)%4===0)box(u,-.054,.942,W-.04,.058,.532,steel,45);
       else panel(u-W/2+.023,u+W/2-.023,-.07,.957,.518,0xacc1c8,typeof hi==='function'?15:49);
     }
     if(typeof hi==='function'){
       for(let a=-1;a<=1;a++)hi('pan',P,u+W*.261*a,-.547,.925,(i+j+a+1)%5);
       hi('till',P,u+.263,.121,.925);
       if(i<16)hi('prep',P,u,-1.85,.929,(i+j)%2);
       continue;
     }
     for(let a=-1;a<=1;a++){
       box(u+W*.261*a,-.547,.924,.239,.354,.09,steel,45);
       box(u+W*.261*a,-.547,1.016,.21,.296,.034,[0xbf783c,0xc09452,0x719748][a+1]);
     }
     box(u+.263,.155,.95,.046,.05,.193,black);
     box(u+.263,.155,1.117,.218,.078,.164,black);
     box(u+.263,.198,1.141,.183,.012,.12,0x69b9f6,39);
   }
   if(i>=16){
     for(const u of [-.272,.28]){
       lathe(u,-1.516,[[.93,.171],[1.314,.171],[1.348,.153],[1.353,0]],steel,45,18);
       box(u,-1.394,1.221,.093,.108,.053,black);
     }
   }
   if(i===19){
     panel(-w/2,w/2,-.055,1.06,1.087,0x788e8f,49);
     box(-1.394,.483,.009,.633,.56,1.95,steel,45);
     box(-1.394,.77,.165,.569,.019,1.637,0x88b5d4);
     for(let j=0;j<6;j++)box(-1.394,.782,.17+j*.321,.567,.019,.014,white,39);
   }
   if(i>=13){
     box(0,.017,3.09,w,.259,1.332,0xe6beb1);
   }
   if(i>=13){
     box(0,-.028,1.91,w,.076,.066,steel,45);
     for(let k=1;k<count;k++)box(w*(k/count-.5),-.028,.914,.046,.086,.99,steel,45);
   }
 }
 // Egg crate ceiling over the serving strip; hanging festival lights below its front rail.
 const {box,lathe}=frame(pt);
 box(12.87,24.505,3.581,45.82,6.1,.824,0x695746);
 for(let i=0;i<352;i++)box(-9.98+i*.13,24.505,3.426,.009,6.1,.153,i%54<5?0x19354b:0xe6d5b2);
 for(let i=0;i<48;i++)box(12.87,21.449+i*.13,3.425,45.82,.009,.153,0xe8d8b6);
 for(let i=0;i<7;i++){
   const u=-6.12+i*6.91;
   box(u,24.503,3.42,.728,6.106,.047,0x1e384b);
   box(u,24.512,3.392,.559,1.16,.031,0xedfafa,39);
   box(u+1.1,24.53,3.38,.783,.786,.067,white);
   for(let q=-5;q<=5;q++)box(u+1.1,24.53+.042*q,3.366,.48,.021,.021,0x5c6265);
   lathe(u+3.15,24.29,[[3.167,0],[3.185,.12],[3.273,.101],[3.274,.019],[3.431,.019]],0x346461,45,12);
   for(let q=0;q<3;q++){const a=q*Math.PI*2/3;box(u+3.15+.339*Math.cos(a),24.29+.339*Math.sin(a),3.217,.58,.125,.022,0x517573,45,a)}
 }
 for(let i=0;i<9;i++){
   const u=-7.35+i*5.09;
   box(u,21.454,3.421,5.09,.143,.464,0xf3e3bf);
   board(out,(x,d,z)=>pt(x,-d,z),u,-21.379,3.439,5.088,.419,art.ribbon);
   for(let j=0;j<24;j++){
     const x=u-2.418+j*.207,z=3.078+.133*Math.sin(31*x);
     box(x,21.618,z,.004,.005,3.43-z,steel);
     for(let v=z;v<3.4;v+=.091)box(x,21.618,v,.016,.012,.023,[0x527cff,0x92ffcb,0xffdd93,0xebae49][(j+i)%4],39);
   }
 }
}
function lowerDining(ctx,poly){
 const {frame,face,out}=ctx,pt=(x,y,z)=>[x,y,z-4.7],{box,lathe}=frame(pt);
 const wood=0xd5a469,teal=0x166456,iron=0x2f2825,metal=0x928e85,rose=0xe49b90;
 const fits=(x,y,w,d)=>[-w,w].every(a=>[-d,d].every(b=>routeInside(x+a,y+b,poly)));
 const rod=(a,b,r,c=iron)=>tube3(face,pt,a,b,r,c,45,6);
 hotLine(ctx,pt);retailCorner(ctx,pt);
 // Inward face of the right entrance, with the two air curtains directly
 // over the opening. The cash desk abuts the outer fixed lite.
 const [a,b]=[17,19].map(j=>westArc.point(j/40,3));
 const L=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/L,dy=(b[1]-a[1])/L;
 const gate=frame((u,v,z)=>pt(a[0]+dx*u-dy*v,a[1]+dy*u+dx*v,z));
 for(const u of [0,L]){
   gate.box(u,.034,0,.071,.104,2.776,metal,45);
   gate.box(u,.031,2.189,.121,.125,.247,iron,45);
 }
 for(const u of [L/4,3*L/4]){
   gate.box(u,.123,2.223,L/2-.064,.241,.216,0xe9ecee);
   for(let k=0;k<9;k++)gate.box(u,.249,2.256+.018*k,L/2-.105,.012,.009,0x374749,45);
   gate.box(u,.118,2.216,L/2-.083,.151,.017,0x222d31);
 }
 // Recessed track and sliding leaves resting over the two sidelights.
 gate.box(L/2,.061,.003,L,.118,.011,metal,45);
 for(const side of [-1,1]){
   const x=side===1?L:0;
   const leaf=frame((u,v,z)=>pt(a[0]+dx*(x+side*u)-dy*(v+.115),a[1]+dy*(x+side*u)+dx*(v+.115),z));
   leaf.panel(.053,1.394,0,.074,2.114,0x90b4bc,49);
   for(const u of [.032,1.404])leaf.box(u,0,.021,.045,.048,2.181,metal,45);
   for(const z of [.03,2.152])leaf.box(.719,0,z,1.41,.048,.063,metal,45);
   for(const z of [.891,1.366])leaf.box(.095,.046,z,.024,.084,.022,metal,45);
   leaf.box(.095,.088,.886,.021,.021,.495,metal,45);
 }
 gate.box(L/2,.039,2.719,2*L-.014,.066,.509,0x8998af,45);
 for(let j=0;j<4;j++)rod([23.13,5.3,3.61+j*.054],[27.66,.174,3.61+j*.054],.02,j?0xb9ad8d:iron);
 for(let j=0;j<4;j++)rod([23.13,5.3,3.61+j*.054],[17.97,5.3,3.61+j*.054],.02,j?0xb9ad8d:iron);
 mark('building',out.length,'一楼 · 粉梁、管线与五头吊灯');
 for(const y of [7,15.78,23]){
   let a=-9.96,b=54;
   while(!fits(a,y,.1,.21)&&a<54)a+=.1;
   while(!fits(b,y,.1,.21)&&b>a)b-=.1;
   box((a+b)/2,y,3.876,b-a,.398,.562,rose);
 }
 for(let x=-2;x<=48;x+=10){
   let y=-.3;while(!fits(x,y,.21,.13)&&y<14)y+=.1;
   box(x,(y+26)/2,3.899,.416,26-y,.532,rose);
 }
 function chandelier(x,y,h){
   const z=h+.324;
   lathe(x,y,[[h+.029,0],[h+.058,.044],[h+.124,.093],[h+.152,.043],[z+.111,.032],[z+.18,.082],[z+.21,.014],[4.44,.012]],iron,45,10);
   for(let j=0;j<5;j++){
     const a=j*1.25664+.14,dx=Math.cos(a),dy=Math.sin(a),p=(d,z)=>[x+d*dx,y+d*dy,z];
     for(let i=0;i<5;i++){
       const q=t=>p(t*.354,z+.032-.198*(1-t)**2+.051*Math.sin(t*Math.PI));
       rod(q(i/5),q((i+1)/5),.013);
     }
     const X=x+dx*.354,Y=y+dy*.354;
     lathe(X,Y,[[h,0],[h,.106],[h+.055,.104],[h+.135,.085],[h+.192,.052],[h+.206,.03]],0xffca8c,39,10);
     lathe(X,Y,[[h,.106],[h+.012,.107]],0x6d503b,45,10);
     lathe(X,Y,[[h+.192,.051],[h+.229,.045],[z+.052,.014]],iron,45,8);
   }
 }
 for(let x=-8.6;x<50;x+=4.53)for(const y of [4,8.12,12.447,17.107,20.23,25.71]){
   if(!fits(x,y,.65,.66)||y===4&&x>22&&x<29||x>27.8&&x<34.9&&y<6||y>20&&x>35)continue;
   chandelier(x,y,y>23?2.68:2.775);
 }
 for(const y of [9.693,18.697]){
   const l=y<12?8:-9;
   box((l+44)/2,y,3.625,44-l,.174,.094,metal,45);
   for(let j=-1;j<3;j++)rod([l,y+j*.058,3.612],[44,y+j*.058,3.612],.024,j===2?iron:0xd7c8a5);
   for(let x=l+1;x<45;x+=1.57)box(x,y,3.64,.013,.016,.797,metal,45);
   for(const x of [-4,5,14,23,32,41]){
     if(x<l)continue;
     box(x,y,3.403,.923,.93,.429,0x88857f,45);
     box(x,y,3.355,1.015,1.012,.089,0xf5f1e7);
     for(let j=-8;j<=8;j++)box(x,y+j*.038,3.349,.629,.031,.01,0x504e47);
     for(let j=0;j<4;j++){
       const a=j*1.571;
       box(x-.408*Math.sin(a),y+.408*Math.cos(a),3.345,.724,.041,.011,iron,45,a);
     }
     for(const a of [-.395,.395])for(const b of [-.385,.385])box(x+a,y+b,3.799,.01,.01,.641,iron);
   }
 }
 mark('building',out.length,'一楼 · 绿皮卡座与低花架');
 function table(x,y,w,d,col,box=frame(pt).box){
   box(x,y,0,.48,.394,.041,iron,45);
   box(x,y,.04,.123,.134,.692,iron,45);
   box(x,y,.723,w,d,.055,col);
   box(x+.11,y+.051,.778,.109,.106,.002,0xe5e2d4);
   box(x+.11,y+.051,.78,.061,.063,.001,0x676251);
 }
 function booth(x,y,box=frame(pt).box){
   if(typeof hi==='function'){hi('booth',pt,x,y);return}
   for(const side of [-1,1]){
     const a=x+side*.781;
     box(a,y,.091,.603,1.461,.337,wood);
     box(a-side*.052,y,.421,.52,1.418,.072,teal);
     box(a+side*.249,y,.39,.103,1.456,.69,wood);
     box(a+side*.148,y,.47,.122,1.405,.591,teal);
     for(const d of [-.69,.69])box(a+side*.16,y+d,.395,.159,.046,.658,wood);
     for(const d of [-.61,.61])for(const t of [-.23,.23])box(a+t,y+d,0,.06,.055,.095,wood);
   }
   table(x,y,.751,1.305,wood,box);
 }
 function flowerRail(x,y,L){
   box(x,y,.566,L,.214,.213,iron);
   box(x,y,.778,L,.217,.147,0x936337);
   for(const h of [.757,.86,.934])for(const s of [-.135,.135])box(x,y+s,h,L,.013,.013,iron);
   for(let j=-L/2+.02;j<L/2;j+=.1)box(x+j,y,.747,.013,.275,.206,iron);
   for(let j=-L/2+.15;j<L/2;j+=.301){
     for(const s of [-1,1])rod([x+j+s*.143,y,.054],[x+j-s*.143,y,.572],.012);
     for(let k=0;k<7;k++){
       const a=k*2.399+j*42,X=x+j+.147*Math.cos(a),Y=y+.12*Math.sin(a),z=.98+.17*Math.sin(a*5)**2;
       const leaf=(d,h)=>pt(X+d*Math.sin(a),Y-d*Math.cos(a),z+h);
       const col=[0x416d2c,0x335c24,0x78a639,0x315126][k%4];
       for(const t of [-1,1])face(pt(x+j,y,.886),leaf(t*.057,-.059),leaf(t*.032,.004),leaf(0,.044),col);
     }
     if(Math.sin(j*24)>-.2){
       const z=1.207+.084*Math.cos(j*4);
       rod([x+j,y,.92],[x+j,y,z],.007,0x466221);
       const p=(u,v,h)=>pt(x+j+u,y+v,z+h);
       for(const s of [-1,1])face(p(0,0,-.026),p(.078*s,.014,.013),p(.052*s,.022,.097),p(0,.01,.086),0xc31625);
       rod([x+j,y,z],[x+j+.024,y-.05,z+.084],.008,0xf7be42);
     }
   }
   for(let j=-L/2;j<=L/2;j+=1.087)box(x+j,y,0,.039,.23,.761,iron);
 }
 // Tea room: shared booth backs, flower screens and cross-aisles.
 for(const y of [16.889,19.519]){
   for(const [first,n] of [[-8.59,1],[-2.62,2],[3.56,4],[13.97,4]]){
     for(let i=0;i<n;i++)booth(first+i*2.189,y);
     flowerRail(first+(n-1)*1.0945,y+.898,n*2.189-.033);
   }
 }
 // The first flower screen starts one bay later, leaving the open
 // diagonal across the bend clear even with the loose chairs pulled out.
 for(const [y,first] of [[10.02,13.63],[12.281,11.44]]){
   for(const x of [11.44,13.63,15.82,20.08])if(x>=first)booth(x,y);
   flowerRail((first+15.82)/2,y+.898,15.82-first+2.15);
   flowerRail(20.08,y+.898,2.16);
 }
 // Follow the window tangent. The former through-route at bay 10 now
 // terminates at a fixed pane with upholstered seats on its inside.
 mark('building',out.length,'一楼弧窗 · 半圆软座与对坐卡座');
 for(const t of [.319,.348,.377,.406]){
   const [X,Y]=westArc.point(t,4.02),[A,B]=westArc.point(t+.001,4.02);
   const a=Math.atan2(B-Y,A-X),c=Math.cos(a),s=Math.sin(a);
   if(typeof hi==='function')hi('booth',(u,v,z)=>pt(X+c*u-s*v,Y+s*u+c*v,z));
   else booth(0,0,frame((u,v,z)=>pt(X+c*u-s*v,Y+s*u+c*v,z)).box);
 }
 for(const t of [.092,.222,.267]){
   const [X,Y]=westArc.point(t,4.415),[A,B]=westArc.point(t+.001,4.415);
   const a=Math.atan2(B-Y,A-X),c=Math.cos(a),s=Math.sin(a);
   if(typeof hi==='function'){hi('arc',(u,v,z)=>pt(X+u*c-v*s,Y+u*s+v*c,z));continue}
   const f=frame((u,v,z)=>pt(X+u*c-v*s,Y+u*s+v*c,z));
   for(let i=0;i<26;i++){
     const a=(i+.5)*Math.PI/26;
     for(const [r,h,d,w,col] of [[1.15,0,1.115,.102,wood],[.948,0,.397,.44,wood],[.94,.398,.091,.462,teal],[1.04,.486,.592,.136,teal]])
       f.box(-r*Math.cos(a),-r*Math.sin(a),h,w,r*.122+.009,d,col,0,a);
   }
   f.lathe(0,0,[[0,.36],[.061,.36],[.066,.053],[.715,.053]],iron,45);
   f.lathe(0,0,[[.714,0],[.714,.644],[.768,.644],[.768,0]],wood,0,32);
   for(const u of [-.41,.41]){
     for(const i of [-1,1])for(const j of [-1,1])f.box(u+i*.174,.787+j*.172,0,.037,.033,j>0?.823:.436,wood);
     f.box(u,.787,.424,.434,.446,.047,teal);f.box(u,.963,.752,.466,.053,.091,wood);
   }
 }
 mark('building',out.length,'一楼右厅 · 白色长桌与金属椅');
 function place(X,Y,timber,across=false){
   if(typeof hi==='function'){hi(timber?'oakSet':'steelSet',(u,v,z)=>across?pt(X+v,Y-u,z):pt(X+u,Y+v,z));return}
   const {box}=frame((u,v,z)=>across?pt(X+v,Y-u,z):pt(X+u,Y+v,z));
   const x=0,y=0;
   const col=timber?0xbd8242:metal;
   table(x,y,.79,1.337,timber?0xc98d48:0xf0e4d3,box);
   if(!timber)for(const j of [-.539,.539])for(const i of [-.278,.278])
     box(i,j,.012,.048,.043,.712,metal,45);
   for(const side of [-1,1])for(const d of [-.332,.332]){
     const X=x+side*.604,Y=y+d;
     for(const i of [-1,1])for(const j of [-1,1])
       box(X+i*side*.179,Y+j*.173,0,.031,.033,i>0?.827:.423,col,timber?0:45);
     box(X,Y,.409,.431,.424,.043,timber?0xb57839:0xdabe95);
     if(timber){
       // Spindle backs and curved timber rails on the flower-screen side.
       for(let j=-2;j<=2;j++)box(X+side*(.211-.007*j*j),Y+.068*j,.446,.019,.021,.33,col);
       for(let j=-3;j<=3;j++)box(X+side*(.212-.005*j*j),Y+.061*j,.771,.051,.069,.083,col);
     }else for(const h of [.569,.696,.809])box(X+.187*side,Y,h,.029,.411,h>.8?.07:.048,col,45);
     box(X,Y,.159,.353,.027,.027,col);
   }
 }
 // Long tables run towards the dumpling windows. Keep the cross aisle
 // to the shop, the main walk and the approach to each counter clear.
 const allowed=(x,y,rx,ry)=>{
   if(!fits(x,y,rx,ry)||x+rx>44.31||x+rx+y+ry>58.54)return false;
   if(x+rx>28.65&&x-rx<32.46&&y-ry<14.22)return false;
   if(x+rx>32.35&&x-rx<37.95&&y-ry<7.52)return false;
   return ![18,28,38].some(u=>Math.abs(x-u)<rx+.394&&[7,15.78,23].some(v=>Math.abs(y-v)<ry+.394));
 };
 for(const y of [6.812,9.135,15.82,18.01,20.91,23.10]){
   for(const [first,n] of [[22.4,3],[28.94,5],[37.76,5]]){
     for(let j=0;j<n;j++){
       const x=first+j*1.344;
       if(allowed(x,y,.689,.864))place(x,y,false,true);
     }
   }
 }
 for(const x of [22.68,24.84,28.36,32.94,35.12,37.3,39.48,41.66,43.84])
   if(allowed(x,12.21,.856,.681))place(x,12.21,true);
 const gapEnd=westArc.point(18/40,3)[0]+1.15;
 flowerRail((gapEnd+41.702)/2,13.269,41.702-gapEnd);flowerRail(23.98,13.267,3.77);
 box(16.97,14.21,.002,53.92,.786,.002,0xc8a693,43);
 box(26.985,12.51,.003,1.12,21.616,.002,0xd0c0a9,43);
}
