// SPDX-License-Identifier: MIT
// High-detail additions to the survey. Metres, Z up. Only included in --detail builds.
let fineSeed=140491;
function fineRand(){fineSeed=(1664525*fineSeed+1013904223)>>>0;return fineSeed/4294967296}
function fineCrown(leaf,shade,x,y,z,w,h,c,sprays){
  const rand=fineRand;
  // Separate leaf fans leave openings through the canopy, including in reflections.
  for(let i=0;i<sprays*2.65;i++){
    const a=rand()*6.283,t=rand()*1.88-.94,r=Math.sqrt(1-t*t)*w*Math.sqrt(rand());
    const p=[x+Math.cos(a)*r,y+Math.sin(a)*r*.92,z+t*h];
    for(let j=-1;j<=1;j++){
      const size=w*(.19+.22*rand());
      leaf(p,a+.95*j+.45*rand(),size,shade(c,.68+.52*rand()+t*.1),t*.39+.85*rand()-.43);
    }
  }
}
function buildFine({frame,face,tri,out}){
 const rand=fineRand,world=(x,y,z)=>[x,y,z],W=frame(world);
 const tint=(rgb,value)=>rgb.reduce((n,v)=>n*256+Math.min(255,Math.round(v*value)),0);
 const markPart=s=>mark('building',out.length,s);
 const {sin,cos,PI}=Math,tau=PI*2;
 const mix=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));
 // Follow the actual offset curves, including the tangent into the tower.
 markPart('弧檐 · 分块面砖与倒角');
 for(let i=Math.round(.0375*westArc.lakeN);i<westArc.edge.length-1;i++){
   const p=(t,d,z)=>mix(westArc.edgeAt(i,d,z),westArc.edgeAt(i+1,d,z),t);
   const length=Math.hypot(...westArc.edge[i+1].map((v,j)=>v-westArc.edge[i][j]));
   const count=Math.max(1,Math.round(length/.071));
   for(const [z0,height,rows,rgb] of [[4.11,1.11,11,swatches.ivory[3]],[5.22,.51,5,swatches.rose[2]]]){
     for(let j=0;j<count;j++)for(let r=0;r<rows;r++){
       const color=tint(rgb,(z0<5?1.14:1.17)*(.965+rand()*.066));
       const loop=(gap,d)=>{
         const a=j/count+gap/length,b=(j+1)/count-gap/length;
         const lo=z0+r*height/rows+gap,hi=z0+(r+1)*height/rows-gap;
         return [p(a,d,lo),p(b,d,lo),p(b,d,hi),p(a,d,hi)];
       };
       const base=loop(.00145,0),top=loop(.0027,-.0036-rand()*.00055);
       face(...top,color,61);
       for(let n=0;n<4;n++){const k=(n+1)%4;face(base[n],base[k],top[k],top[n],color,61)}
     }
   }
   // Drip groove, stained lower fascia, folded metal coping and tucked flashing.
   for(const [z,d,Z,D,col,k] of [[4.018,-.063,4.173,-.063,0xd5cebf,63],[4.173,-.063,4.18,-.003,0xc6beb4,62],
     [4.018,-.063,4.018,.005,0x857e72,62],[4.014,-.059,4.018,-.063,0x625953,45],
     [5.812,-.063,5.86,-.063,0xbab9b6,45],[5.86,-.063,5.864,-.059,0xdddddc,45],
     [5.864,-.059,5.86,.312,0xbebcba,45],[5.86,.312,5.792,.312,0x868787,45]]){
     face(p(0,d,z),p(1,d,z),p(1,D,Z),p(0,D,Z),col,k);
   }
 }
 markPart('门厅 · 铭牌底托与柱身收口');
 for(const sign of [-1,1]){
   const panel=(u,d,z)=>westArc.rim(streetDoor.signU+streetDoor.letterScale*(sign*2.46+u),-d,z);
   const F=frame(panel);
   F.box(0,.009,4.126,1.087,.014,1.063,0xd1bd8f,61);
   for(const t of [-1,1]){
     F.box(t*.544,.015,4.126,.012,.015,1.067,0x825f3f,45);
     F.box(0,.015,4.648+t*.53,1.1,.015,.015,0x936c48,45);
   }
 }
 for(const [x,y] of streetDoor.pillars){
   for(const z of [.78,2.85,3.29]){
     W.lathe(x,y,[[z-.008,.386],[z+.009,.423],[z+.014,.426],[z+.02,.426],[z+.023,.422]],0xaea69e,45,96);
     W.lathe(x,y,[[z+.095,.424],[z+.1,.425],[z+.106,.422],[z+.119,.388]],0xd4ccc8,61,96);
   }
   W.lathe(x,y,[[.018,.421],[.058,.421],[.065,.416],[.073,.386]],0x706d6a,45,96);
   for(let i=0;i<36;i++){
     const a=i*tau/36,p=(r,z)=>[x+.3852*cos(r),y+.3852*sin(r),z];
     face(p(a, .073),p(a+.006,.073),p(a+.006,4.014),p(a,4.014),0x806059,62);
   }
 }
 markPart('门廊 · 折门合页与玻璃压条');
 const G=streetDoor,door=frame(G.jamb);
 for(const mid of G.directions)for(const sign of [-1,1]){
   const x=mid+sign*(xiyuanGate.half/2-.099);
   for(const h of [.255,1.21,2.334]){
     door.lathe(x,.974,[[h,0],[h,.021],[h+.114,.021],[h+.117,.017],[h+.117,0]],0x969894,45,18);
     for(const r of [.012,.062,.101])door.lathe(x,.974,[[h+r,.022],[h+r+.004,.022]],0x353833,45,18);
   }
   for(const step of [0,1]){
     const u=x-sign*step*.065;
     for(const d of [.045,.907])door.box(u,d,.133,.042,.014,2.462,0x222623);
     for(const h of [.135,1.042,1.107,2.594])door.box(u,.476,h,.04,.869,.012,0x292e30);
     for(const h of [.111,1.078,2.63])for(const d of [.086,.852])
       tube3(face,G.jamb,[u,d,h],[u-sign*.032,d,h],.006,0x434943,45,8);
   }
 }
 markPart('三楼梯口 · 灯箱压条与井盖');
 const pt=stairFrame.arrival,E=frame(pt);
 for(const h of [2.646,3.708]){
    E.box(0,.032,h-.016,4.83,.051,.032,0x1d2121,45);
    for(let i=-8;i<=8;i++)tube3(face,pt,[i*.289,.055,h],[i*.289,.061,h],.005,0xb9baba,45,8);
 }
 for(const s of [-1,1]){
   E.box(s*2.408,.033,2.63,.034,.061,1.094,0x151a1c,45);
   for(const h of [.86,1.58])for(const d of [1.34,1.404]){
     tube3(face,pt,[s*2.076-(s>0?.42:0),d,h],[s*2.211-(s>0?.42:0),d,h],.013,0xb6b4a6,45,12);
   }
 }
 // Raised hatching and two lifting holes above the existing survey cover.
 const F=frame(roadWall.point),u=streetAccess.front-7.85,v=-1.72;
 F.lathe(u,v,[[.014,.332],[.019,.33],[.02,.32],[.016,.316],[.016,0]],0x453e38,45,96);
 for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++){
    if(i*i+j*j>66||(!i&&Math.abs(j)===6))continue;
    F.box(u+.036*i,v+.036*j,.016,.028,.007,.0035,0x685d53,45,((i+j)%2===0?1:-1)*.7854);
 }
 for(const s of [-1,1])F.lathe(u,v+s*.217,[[.017,0],[.017,.017],[.021,.019],[.021,.025],[.016,.027]],0x2a2623,45,40);
 markPart('乔木 · 梯口棕榈与环纹');
 for(const [t,d,z,H,r] of [[1.08,1.65,.56,13.82,.248],[1.28,2.84,.56,12.28,.218],[3.79,3.17,.73,14.46,.229]]){
   const [x,y]=roadWall.point(streetAccess.front-t,d,z);
   const palm=(u,v,h)=>[x+u+.042*sin(h*.74),y+v+.013*h,z+h],L=frame(palm);
   for(let i=0;i<168;i++){
     const a=i/168,b=(i+1)/168,R=r*(1.09-.29*a+.34*Math.exp(-44*a)+.1*sin(a*13)+rand()*.019);
     const color=tint(a*H<1.1?[224,219,210]:[119,115,108],.93+.14*rand());
     L.lathe(0,0,[[a*H,R-.004],[a*H+.006,R+.001],[b*H,R+.003]],color,62,32);
     L.lathe(0,0,[[b*H,R+.003],[b*H,R-.021]],0x73695e,62,32);
   }
   L.lathe(0,0,[[H-.2,r*.92],[H+.7,r*.66],[H+.98,.04]],0x74803c,62,24);
   for(let j=0;j<17;j++){
     const a=j*2.4,L=2.2+rand()*1.39,lift=.64+j*.19,fall=3.3-1.75*j/17;
     const frond=(s,o=0,q=0)=>[L*s*cos(a)-o*sin(a),L*s*sin(a)+o*cos(a),H+.43+s*lift-s*s*fall-q];
     const c=tint([76,108,44],.67+.51*rand());
     for(let n=0;n<28;n++){
       const s=n/28;tube3(face,palm,frond(s),frond((n+1)/28),.036-.029*s,0x827f45,53,5);
       if(n<3)continue;
       for(const side of [-1,1]){
         const o=side*(.29+.34*sin(s*PI))*(1-.6*s*s)*(.87+.22*rand());
         const point=(f,w)=>palm(...frond(s+.141*f+w,o*f,.27*f*f+.14*f));
         face(point(0,0),point(.47,-.002),point(1,0),point(.49,.038),tint([(c>>16),(c>>8)&255,c&255],.72+.41*rand()),53);
       }
     }
   }
 }
}


function photoPanel(out,pt,left,right,d,z,h,x,y,w,H){
 const vertex=(s,t)=>{
   const p=pt(left+s*(right-left),d,z+t*h);
   const q=pt(left+s*(right-left),d+.01,z+t*h);
   return [...p,(x+2+s*(w-4))/2048,(y+2+(1-t)*(H-4))/1024,0,69/255,
     (q[0]-p[0])*100,(q[1]-p[1])*100,0];
 };
 const a=vertex(0,0),b=vertex(1,0),c=vertex(1,1),e=vertex(0,1);
 out.push(...a,...b,...c,...a,...c,...e);
}
function fineWalk({face,path}){
 const rnd=fineRand,{sin,cos,PI}=Math;
 // The inlaid centre field follows the door axis above the continuous slab.
 face(path(0,0,.007),path(1,0,.007),path(1,1,.007),path(0,1,.007),0xd6cdbc,50);
 // Pink inset courses border the approach. Interrupt the yellow route where it has worn away.
 for(let j=0;j<2;j++)for(let i=0;i<118;i++){
   const tile=(t,d,z)=>{
     const w=.004*sin(t*10)+.019*Math.exp(-((t-.68)**2)/.011)-.039*Math.exp(-((t-.94)**2)/.005);
     return path(t,j?1-d-w:d+w,z);
   };
   const a=i/118,b=(i+1)/118;
   const band=(l,r,z,c,k)=>face(tile(a,l,z),tile(b,l,z),tile(b,r,z),tile(a,r,z),c,k);
   band(.014,.049,.009,0xcea5a0,65);
   if(rnd()>.034)band(.079+.002*rnd(),.095-.002*rnd(),.013,0xf4bf53,66);
 }
 // Narrow planted island on the street side. Set out the kerb in real segments.
 const point=(a,r,z)=>[80.48+4.66*r*cos(a)+.851*r*sin(a),22.56-2.69*r*cos(a)+1.473*r*sin(a),z];
 for(let i=0;i<84;i++){
   const a=i*PI/42,b=(i+1)*PI/42;
   const arc=(r,z,R,h,c,k)=>face(point(a,r,z),point(b,r,z),point(b,R,h),point(a,R,h),c,k);
   arc(0,.103,1,.103,0x6e703d,52);
   arc(1,.092,1,.138,0xc0bcb2,62);
   arc(1,.138,1.056,.138,0xcbc6bd,62);
   arc(1.056,.138,1.062,.124,0xb2aea9,62);
   arc(1.062,.124,1.062,-.03,0x9a9691,62);
   if(i>42&&i<78)arc(1.14,.009,1.181,.009,0xe2b056,66);
 }
 for(let j=0;j<6500;j++){
   const [x,y,z]=point(rnd()*PI*2,Math.sqrt(rnd())*.996,.102);
   for(let n=0;n<3;n++){
     const a=2.094*n+j,h=.04+.089*rnd(),p=[x,y,z],q=[x+.014*cos(a),y+.014*sin(a),z];
     const t=[x+.038*sin(a),y+.045*cos(a),z+h];
     face(p,q,t,t,[0x718644,0x93904b,0x536b2b,0x708a33][j%4],53);
   }
 }
}
