// SPDX-License-Identifier: MIT
// Terrain coordinates in metres. v=0 is the original plaza construction line,
// x is positive to the right when looking uphill from the lake.
const hillside=(()=>{
 const point=(x,v,z=0)=>{
   const [a,b]=xiyuanGate.point(-10.88+v,8.12+x);
   return [a+7.45,b-.35,z];
 };
 // Coordinates from the paired red road edges, in the gate frame. Keep
 // the new incline straight and its physical width about 6.7 metres.
 const slope=.674,curb=v=>23.72+slope*v;
 const rampStart=-23.5;
 const grade=[[rampStart,-5],[-16,-5],[-4.3,-2.04],[3.25,0],[4.5,0]];
 // Stair stations control the 3 x 11 risers and the two intermediate
 // landings. Each row gives (nominal run, wall-side v, bank-side v).
 // Both ends of station zero meet the new platform edge.
 const template=[[0,-2.25,-3.18],[-3.63,-5.26,-6.68],[-5.63,-6.56,-8.19],
   [-9.26,-9.52,-11.66],[-11.26,-10.8,-13.26],[-14.89,-14.15,-17.55]];
 // Keep the fitted fan independent of changes to the building bow.
 // This quintic reproduces the original inner cheek within 0.01 mm.
 const cheek=v=>{
   const t=Math.min(1,Math.max(0,v/-14.15));
   return -3.60016479+t*(-3.83509589+t*(-4.4886661+t*(.75776785+t*(-.12020367+t*.02121459))));
 };
 const centre=([_,l,r],x)=>[(cheek(l)+x)/2,(l+r)/2];
 const startCentre=centre(template[0],2.89),endCentre=centre(template.at(-1),6.49);
 const vector=endCentre.map((x,i)=>x-startCentre[i]);
 const [lakeX,moveV]=vector.map(a=>5*a/Math.hypot(...vector));
 // The last mark-up shifts both rails toward the dining hall, across
 // the incline. Retain the independent five-metre downhill setting.
 const acrossShift=-2.68,moveX=lakeX+acrossShift;
 const profile=template.map(([s,l,r])=>[s,l+moveV,r+moveV]);
 const [toe,innerToe,low]=profile.at(-1),reach=-profile[0][2];
 const interpolate=(x,from,to)=>{
   for(let i=1;i<profile.length;i++){
     const a=profile[i-1],b=profile[i];
     if(x>=b[from])return a[to]+(b[to]-a[to])*Math.max(0,(x-a[from])/(b[from]-a[from]));
   }
   return profile.at(-1)[to];
 };
 const innerV=v=>interpolate(v,0,1),rightV=v=>interpolate(v,0,2),station=y=>interpolate(y,2,0);
 // Retain the inner arc and the splayed foot. The bank and the outer
 // cheek use the same curve regardless of the number of steps.
 const inner=y=>moveX+cheek(y-moveV);
 const rightX=v=>{
   const t=(rightV(v)+reach)/(low+reach);
   return moveX+2.89+t*(.51+t*(3.85-.76*t));
 };
 const section=(v,t)=>{
   const y=innerV(v),l=inner(y);
   return [l+t*(rightX(v)-l),y+t*(rightV(v)-y)];
 };
 const head=[section(0,0),section(0,1)],headWidth=head[1][0]-head[0][0];
 const stepPoint=(x,v,z=0)=>point(...section(v,x/headWidth+.5),z);
 const railPoint=(s,d,v,z)=>{
   const [x,y]=section(v,s<0?0:1);
   return point(x+d,y,z);
 };
 const sections=Array.from({length:121},(_,i)=>[0,1].map(t=>point(...section(toe*i/120,t))));
 function road(v){
   for(let j=1;j<grade.length;j++){
     const [a,z]=grade[j-1],[b,w]=grade[j];
     if(v<=b)return z+(w-z)*Math.max(0,(v-a)/(b-a));
   }
   return 0;
 }
 const width=8.08,half=.86,n=12,run=.34,foot=-4.3,shift=curb(foot)-15.37,start=14.54+shift,rise=-road(foot)/n;
 const small=(s,d,h)=>[start-.8*s+.6*d,foot+.6*s+.8*d,h];
 const local=(x,v)=>[-.8*(x-start)+.6*(v-foot),.6*(x-start)+.8*(v-foot)];
 const surface=(v,d=0,h=0)=>point(curb(v)+d,v,road(v)+h);
 const path=(s,d,h)=>point(...small(s,d,h));
 const survey={sections,profile,move:[lakeX,moveV],acrossShift,shift,slope,curb0:curb(0),rise,run,half,n,width,foot,origin:point(0,0),along:point(0,1),across:point(1,0),
   steps:[path(0,0,road(foot)),path(n*run,0,0)],lanes:grade.map(([v])=>surface(v,width/2)),
   center:point(7.4,0),tree:point(13.24+shift,.78),road:surface(-6.8,width/2),bank:point(8,-8),stairs:stepPoint(0,-7.5)};
 return {point,pavingEdge:-16.05,rampStart,headWidth,head,reach,inner,railPoint,rightV,rightX,station,low,innerToe,shift,stepPoint,curb,road,grade,width,half,n,run,foot,rise,small,path,local,survey};
})();

const lakeWells=[[5.72,-6.49],[14.64,-6.79],[23.82,-6.92],[38.65,-6.72],[45.05,-5.31],[22.95,-10.89],[35.4,-10.93]];
function buildHillside({frame,face,tri,out}){
 const {point:P,curb,road,grade,width,half,n,run,foot,rise,small,path,local}=hillside;
 const {rampStart,inner,head,reach,shift,station,rightV,rightX,low,innerToe}=hillside;
 const f=frame(P),edge=v=>rightX(station(v))+.16,base=-5.265,cap=n*run;
 let seed=7013621;
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const {cos,sin,PI,hypot}=Math, mix=(a,b,t)=>a+(b-a)*t;
 const ramp=t=>Math.max(0,Math.min(1,t));
 const ease=t=>ramp(t)**2*(3-2*ramp(t));
 const shade=(c,a)=>[16,8,0].reduce((v,s)=>v+((Math.min(255,Math.max(0,(c>>s&255)*a))|0)<<s),0);
 const soil=0x695741,trim=0xb0aba0,asphalt=0x747476,paint=0xe9ca7c,paver=0xd8cebc;
 const curtain=(a,b,c,k=0,h=base)=>face(P(...a),P(...b),P(b[0],b[1],h),P(a[0],a[1],h),c,k);
 const quad=(a,b,c,d,col,k=0)=>face(P(...a),P(...b),P(...c),P(...d),col,k);
 const A=(v,d=0,h=0)=>[curb(v)+d,v,road(v)+h];
 const gap=[-5.42,-3.18];
 const cuts=[...new Set([...grade.map(p=>p[0]),...gap,foot,low,0,...Array.from({length:1+(4.5-rampStart)*2},(_,i)=>i/2+rampStart)])].sort((a,b)=>a-b);
 mark('building',out.length,'场地 · 上坡路与路缘');
 for(let i=1;i<cuts.length;i++){
   const a=cuts[i-1],b=cuts[i],m=(a+b)/2;
   quad(A(a),A(a,width),A(b,width),A(b),shade(asphalt,.995+.01*rnd()),55);
   if((m+31)%5.5<2.5)for(const d of [width/2-.043])
     quad(A(a,d,.009),A(a,d+.086,.009),A(b,d+.086,.009),A(b,d,.009),paint,57);
   for(const sign of [-1,1]){
     const d=sign>0?width:0,t=d+sign*.172;
     const access=sign<0&&(m<low||m>3.25||m>gap[0]&&m<gap[1]);
     const h=access?.008:.135;
     quad(A(a,d),A(b,d),A(b,d,h),A(a,d,h),0x97958e);
     quad(A(a,d,h),A(b,d,h),A(b,t,h),A(a,t,h),shade(trim,.95+.07*rnd()));
     quad(A(a,t,h),A(b,t,h),A(b,t,-.16),A(a,t,-.16),0x908c82);
     if(!access)for(const v of [a,b])if([...gap,foot,low,3.25,rampStart,4.5].includes(v))
       quad(A(v,d),A(v,t),A(v,t,h),A(v,d,h),trim);
   }
   // Sidewalk follows the outside edge, with no slab across the fork.
   const d=width+.172,e=width+2.11;
   quad(A(a,d,.134),A(a,e,.135),A(b,e,.135),A(b,d,.134),paver,58);
   curtain(A(a,e,.135),A(b,e,.135),trim);
 }
 for(const a of [-2.61,-2.27,-1.93])quad(A(a,.15,.014),A(a,width-.15,.014),A(a+.134,width-.15,.014),A(a+.134,.15,.014),0xe2dabe);
 // Lower paving and the upper brick forecourt are actual scene geometry.
 mark('building',out.length,'场地 · 坡脚铺地与二层门前广场');
 const slab=(x,y,w,d,h,c,k=43)=>f.box(x,y,base,w,d,h-base,c,k);
 const lowerLeft=hillside.pavingEdge;
 // Run the paving up to the two risers and finish on the same oblique
 // cut as the hillside. Keep the outside paving below the threshold.
 const g=frame((x,y,z)=>[x,y,z]);
 const [x0,y0]=P(lowerLeft,rampStart),[x1,y1]=P(lowerLeft,0);
 const pathBase=-5,tile=0xc0b4a5;
 const paving=(a,b,c,d)=>g.box((a+b)/2,(c+d)/2,base,b-a,d-c,pathBase-base,tile,50);
 // Fill from the road's actual inside kerb to the stair apron. No
 // rectangular slab projecting under (or past) the curved lake road.
 const {arms,dir,add}=campusRoads;
 const bank=arms[2][1].map(q=>add(q.r,dir(q.p,q.r),.172)).reverse();
 const join=bank.at(-1),end=P(curb(rampStart)-.172,rampStart);
 const top=x=>Math.min(0,y0+(x-x0)*(end[1]-y0)/(end[0]-x0));
 const upper=x=>x<x0?0:top(x);
 for(let i=1;i<bank.length;i++){
   const [a,b]=[bank[i-1],bank[i]];
   const ground=(x,h)=>[x,h,pathBase];
   const ys=x=>a[1]+(x-a[0])*(b[1]-a[1])/(b[0]-a[0]);
   const paint=(x,X)=>face(ground(x,ys(x)),ground(X,ys(X)),ground(X,upper(X)),ground(x,upper(x)),tile,50);
   if(a[0]<x0&&b[0]>=x0){
     face(ground(a[0],a[1]),ground(x0,ys(x0)),ground(x0,0),ground(a[0],0),tile,50);
     paint(x0,b[0]);
   }else paint(a[0],b[0]);
 }
 paving(-10.35,x0,0,8.415);
 paving(-24,-16.86,0,20.54);
 const p0=[x0,y0,pathBase],p1=[x1,y1,pathBase],p2=[x0,y1,pathBase];
 tri(p0,p1,p2,tile,50);
 for(const [a,b] of [[p0,p1],[p1,p2]]){
   face(a,b,[b[0],b[1],base],[a[0],a[1],base],trim);
 }
 // Tile joints are continuous in world space across all apron faces.
 mark('building',out.length,'场地 · 湖侧小方砖与树池');
 for(const [x,y] of lakeWells){
   g.box(x,y,-5.04,1.92,1.92,.11,soil,55);
   for(let i=0;i<4;i++){
     const a=i*PI/2,c=cos(a),s=sin(a);
     const curb=frame((u,d,z)=>[x+c*u-s*d,y+s*u+c*d,z]);
     curb.box(0,1,-5.015,2.18,.192,.235,trim,56);
     for(let j=-5;j<=5;j++){
       curb.box(.198*j,1,-4.78,.194,.216,.044,paver);
       for(let t=0;t<2;t++)curb.box(.198*j,1.1,-4.996+t*.108,.194,.016,.104,paver,58);
     }
   }
 }
 for(const [x,y] of [[10.42,-10.54],[33.72,-8.77],[43.17,-10.09]]){
   g.lathe(x,y,[[-5.01,.432],[-4.986,.432],[-4.986,.372],[-4.982,.372],[-4.982,0]],0x505156,45,36);
 }
 for(const [x,y] of [[-20.81,4.14],[-20.64,10.04],[-21.81,16.65]]){
   g.lathe(x,y,[[-5.02,.972],[-4.812,.972],[-4.812,.815],[-4.915,.815]],trim,0,24);
   g.lathe(x,y,[[-4.923,.823],[-4.923,0]],soil,0,24);
 }
 for(const [a,b] of [[rampStart,low]]){
   const l=lowerLeft;
   quad([l,a,-5],A(a,-.172),A(b,-.172),[l,b,-5],0xc8beab,50);
   curtain([l,a,-5],[l,b,-5],0x999386);
 }
 curtain([lowerLeft,rampStart,-5],A(rampStart,-.172),0x999386);
 // Splay the paving along the bottom riser. Its right end meets the
 // planting curb on the flat portion of the road.
 const toeLeft=[inner(innerToe),innerToe,-5];
 quad([lowerLeft,low,-5],[edge(low),low,-5],toeLeft,[lowerLeft,innerToe,-5],tile,50);
 curtain([lowerLeft,low,-5],[lowerLeft,innerToe,-5],trim);
 // Continue the low paving just under the curved wall, never across a riser.
 for(let j=0;j<50;j++){
   const a=innerToe*(1-j/50),b=innerToe*(1-(j+1)/50);
   quad([lowerLeft,a,-5],[inner(a),a,-5],[inner(b),b,-5],[lowerLeft,b,-5],0xc8beab,50);
 }
 for(const rad of [.48,.413,.356])f.lathe(-1.49,low-.51,[[-5.006,rad],[-4.981-.028*rad,rad],[-4.981-.028*rad,0]],rad===.413?0x878781:0x525352,45,36);
 // The sector between the porch, the stairs and the road widens upstream.
 // Tie the approach to the stair head, then continue below the recessed glazing.
 const left=v=>-8.14-.92*v;
 // Flush paving, from the first nosing to the main plaza. No separate
 // rectangular stair cap projects into the approach.
 const [[lx,ly],[rx,ry]]=head;
 quad([lx,ly,-.003],[rx,ry,-.003],[rx,0,-.003],[lx,0,-.003],paver,50);
 const lip=v=>mix(11.65+shift,curb(v)-.172,ease(v/3.25));
 const plaza=v=>v>=3.25?curb(v)-.172:Math.min(lip(v),curb(v)-.172);
 const rows=cuts.filter(v=>v>=0);
 for(let j=1;j<rows.length;j++){
   const a=rows[j-1],b=rows[j];
   const q=(y,t)=>[mix(left(y),plaza(y),t),y,-.003];
   quad(q(a,0),q(a,1),q(b,1),q(b,0),paver,50);
   curtain(q(a,0),q(b,0),0xbfb29f);
   curtain(q(a,1),q(b,1),0xb5a590);

   if(a<3.25){
     const r=(v,u,h)=>[plaza(v)+u,v,h];
     quad(r(a,0,0),r(b,0,0),r(b,0,.128),r(a,0,.128),trim);
     quad(r(a,0,.128),r(b,0,.128),r(b,.132,.128),r(a,.132,.128),0xd1d0c2);
   }
 }
 buildCampusRoads({face,tri,out},left,plaza);
 // Extend the left side of the forecourt over the bank. Keep the head
 // of the stair open and taper to the path from the small roadside steps.
 const wingEnd=15.07;
 const wingV=x=>-reach*(1-ease((x-6.5)/(wingEnd-6.5)));
 const border=(a,b)=>{
   curtain(a,b,trim);
   const p=(q,y,z)=>[q[0],q[1]+y,z];
   quad(p(a,0,.008),p(b,0,.008),p(b,.15,.008),p(a,.15,.008),trim,45);
 };
 for(let i=0;i<36;i++){
   const a=reach*(i/36-1),b=reach*((i+1)/36-1);
   quad([rx,a,-.003],[6.5,a,-.003],[6.5,b,-.003],[rx,b,-.003],paver,50);
   const p=t=>{const x=mix(6.5,wingEnd,t);return [x,wingV(x),-.003]};
   const q=p(i/36),r=p((i+1)/36);
   quad(q,r,[r[0],0,-.003],[q[0],0,-.003],paver,50);
   border(q,r);
 }
 border([rx,-reach,-.003],[6.5,-reach,-.003]);
 // Ground profile at the large stair matches its inclined tile cheeks.
 function stair(v){
   const f=Math.min(2,Math.floor(Math.max(v+14.89,0)/5.63));
   return -5+(f+ramp((v+14.89-f*5.63)/3.63))*5/3;
 }
 const lower=v=>[curb(v)-.172,v,road(v)+.006];
 const landing=[lower(gap[0]),lower(gap[1])];
 const crest=d=>[10.32+shift+1.22*d,0,.002];
 // Slope follows the cheek at the left and the road at the right. Sculpt a
 // shallow cut underneath the oblique treads and ease back into the bank.
 function height(x,v){
   const end=curb(v)-.172,dx=end-x;
   const u=ramp((x-edge(v))/(end-edge(v))),w=ease(dx/4.45);
   const edgeH=road(v)+.104;
   const z=stair(station(v))+.055+(.37+.19*sin(.92*x+v*.43)+.093*cos(v*1.29-x*.89))*sin(u*PI)*sin(PI*ramp((v-low)/(-low)));
   let h=mix(edgeH,z,w);
   if(v>0)h=mix(edgeH,.064+.19*sin(PI*ramp((x-plaza(v))/Math.max(.01,end-plaza(v)))),ease(dx/Math.max(.25,end-plaza(v))));
   const [s,d]=local(x,v);
   const k=1-ease((Math.abs(d)-half-.07)/.83);
   const bed=road(foot)+rise*ramp(s/cap)*n-.085;
   h=mix(h,bed,k*ease((s+1.05)/.96)*(1-ease((s-cap-.12)/.52)));
   if(v<.33&&v> -2.88){
     const mid=10.32+shift-.51*v;
     h=mix(h,-.046,ease((v+2.89)/.44)*(1-ease((Math.abs(x-mid)-1.22)/.48))*(1-ease((v-.02)/.28))*ease((s-cap+.44)/.42));
   }
   if(dx<1.94&&s<.29&&v> -5.76&&v< -2.85){
     const k=ease((1.94-dx)/.34)*ease((v+5.76)/.29)*ease((-2.85-v)/.31);
     h=mix(h,Math.min(road(foot),road(v))-.07,k);
   }
   // Keep soil below the curb opening, including along its downhill lip.
   if(s<.28&&v>=gap[0]-.04&&v<=gap[1]+.04&&dx<1.36)h=Math.min(h,road(v)-.052,road(foot)-.042);
   if(v<0&&x<wingEnd)h=mix(h,-.06,ease((v-wingV(x)+.26)/.21));
   return h;
 }
 mark('building',out.length,'场地 · 绿化坡体');
 const lo=low,hi=3.25;
 const banks=[...new Set([lo,0,hi,...[-11.26,-9.26,-5.63,-3.63].map(rightV),...gap,...cuts.filter(v=>v>lo&&v<hi),...Array.from({length:264},(_,i)=>lo+(hi-lo)*i/264)])].sort((a,b)=>a-b);
 function meadow(v,j){
   const x=mix(v<0?edge(v):plaza(v),curb(v)-.172,j/88);
   return [x,v,height(x,v)];
 }
 function inWalk(x,v){
   const [s,d]=local(x,v);
   return (v<0&&x<wingEnd+.13&&v>wingV(x)-.17)||(Math.abs(d)<half+.085&&s>=-.5&&s<=cap+.12)||
    (x>12.1+shift&&v>gap[0]-.21&&v<gap[1]+.26&&s<=.65)||
    (v>-2.68&&v<.17&&s>cap-.16&&Math.abs(x-10.32-shift+.51*v)<1.32);
 }
 for(let i=1;i<banks.length;i++){
   const a=banks[i-1],b=banks[i];
   if(b-a<.00001)continue;
   const r=(v,j)=>v===0?meadow(a<0?-1e-8:1e-8,j):meadow(v,j);
   for(let j=0;j<88;j++){
     const p=r(a,j),q=r(a,j+1),t=r(b,j+1),u=r(b,j);
     const [x,v]=p,patch=.51+.21*cos(x*1.13+v*.91)+.18*sin(x-v*1.19)+.1*sin(x*3+v*2);
     const c=patch<.29?0x655b39:patch<.5?0x677342:0x627a3c;
     quad(p,q,t,u,shade(c,.923+rnd()*.115),52);
     if(a===lo)curtain(p,q,soil);
     if(b===0)curtain(u,t,soil);
     if(a===0)curtain(p,q,soil);
   }
   curtain(r(a,0),r(b,0),soil);
   curtain(r(a,88),r(b,88),soil);
 }
 // Stone edge around the nose of the bank.
 const edgeStart=edge(lo),edgeEnd=curb(lo)-.172;
 const nose=t=>[mix(edgeStart,edgeEnd,t),lo-.69*Math.sin(PI*t)**1.15];
 for(let j=0;j<40;j++){
   const [x,y]=nose(j/40),[X,Y]=nose((j+1)/40);
   quad([x,y,-4.908],[X,Y,-4.908],[X,lo,-4.908],[x,lo,-4.908],soil,56);
   f.box((x+X)/2,(y+Y)/2,-5.067,Math.hypot(X-x,Y-y)-.002,.162,.228,shade(trim,.92+rnd()*.12),58,Math.atan2(Y-y,X-x));
 }
 mark('building',out.length,'场地 · 路边小台阶与上平台');
 function fillQuad(p,q,r,t,c,k){
   quad(p,q,r,t,c,k);
   for(const [a,b] of [[p,q],[q,r],[r,t],[t,p]])curtain(a,b,0x777266);
 }
 // A centre seam keeps the route level at the kerb cut. Each side then
 // follows the road grade to the cheek of the first riser.
 const middle=lower(foot),toe=small(0,0,road(foot));
 for(const sign of [-1,1]){
   const outer=landing[sign>0?1:0],inner=small(0,sign*half,road(foot));
   const pts=sign>0?[middle,outer,inner,toe]:[middle,toe,inner,outer];
   quad(...pts,0x98968a,51);
   for(const [a,b] of [[middle,outer],[outer,inner],[inner,toe]])curtain(a,b,0x777266);
 }
 const smallBox=frame(path).box;
 for(let i=0;i<n;i++){
   const a=i*run,b=a+run,h=road(foot)+(i+1)*rise;
   smallBox((a+b)/2,0,base,run,2*half,h-base,shade(0x716e63,.94+.07*rnd()),51);
   smallBox((a+b)/2-.006,0,h-.033,run+.012,2*half+.013,.033,shade(0x9c9886,.95+.08*rnd()),51);
 }
 fillQuad(small(cap,-half,.002),small(cap,half,.002),crest(half),crest(-half),0xadab99,51);
 // Thin sign at the road shoulder, seen from the back in the photos.
 const sx=curb(-1.85)-.7,sy=-1.85,sz=height(sx,sy);
 f.lathe(sx,sy,[[sz-.19,.047],[sz+2.34,.047],[sz+2.34,0]],0x70797a,45,12);
 f.box(sx,sy+.068,sz+1.64,.564,.042,.821,0xabb0ab,45, .27);
 for(const h of [1.786,2.332])f.box(sx,sy+.037,sz+h,.436,.051,.045,0x7d8580,45,.27);
 // The planted edge separates the upper apron and the lane.
 mark('building',out.length,'场地 · 二楼广场花槽与防撞柱');
 for(let i=0;i<3;i++){
   const x=.91+i*1.34,v=15.93+i*.028;
   f.box(x,v,-.003,1.19,.68,.419,0x454946,56,.102);
   f.box(x,v,.394,1.213,.715,.064,0x53524f,45,.102);
   f.box(x,v,.452,1.1,.619,.013,soil,55,.102);
   for(let j=0;j<16;j++){
     const u=x+.91*(rnd()-.5),w=v+.42*(rnd()-.5);
     for(let a=0;a<8;a++){
       const t=a*PI/4+j,h=.19+.22*rnd(),s=.164+.087*rnd();
       const l=(m,d,z)=>P(u+m*cos(t)-d*sin(t),w+m*sin(t)+d*cos(t),.457+z);
       face(l(0,0,0),l(s*.57,.051,h*.74),l(s,0,h),l(s*.57,-.051,h*.74),shade(0x567338,.74+rnd()*.58),48);
     }
   }
 }
 for(const [u,v] of [[9.8,14.56],[8.5,14.56],[7.2,14.56]]){
   for(const [z,h,c] of [[0,.53,0x292a27],[.53,.08,0xf5bc37],[.61,.063,0x292a27],[.673,.084,0xf5bc37],[.757,.076,0x292a27]])
     f.lathe(u,v,[[z,.082],[z+h,.082],[z+h,0]],c,45,12);
 }
 buildPlanting({P,f,face,tri,out,height,plaza,curb,road,inWalk,edge,rnd,shade});
}


function buildPlanting({P:sitePoint,f,face,tri,out,height,plaza,curb,road,inWalk,edge,rnd,shade}){
 // Shape the crowns away from the open wash gallery and the glass stairwell.
 let byWall=false;
 const P=(...args)=>{
   const p=sitePoint(...args);
   if(byWall&&p[0]>-18.29)p[0]=-18.29+.58*Math.tanh((p[0]+18.29)/2);
   return p;
 };
 const {cos,sin,PI,hypot}=Math,TAU=2*PI;
 const pick=colors=>colors[Math.floor(rnd()*colors.length)];
 const greens=[0x59783b,0x455f31,0x768b43,0x5b783d,0x809b45,0x4b6b35];
 // Branch frusta use a local orthonormal frame, including for low horizontal limbs.
 function twig(a,b,r,R,c,s=7){
   const [x,y,z]=b.map((q,i)=>q-a[i]),L=hypot(x,y,z),xy=hypot(x,y);
   if(L<.00001)return;
   const u=xy?[-y/xy,x/xy,0]:[1,0,0],v=[-u[1]*z/L,u[0]*z/L,xy/L];
   const circle=(p,j,r)=>P(...p.map((q,i)=>q+r*(cos(j*TAU/s)*u[i]+sin(j*TAU/s)*v[i])));
   for(let j=0;j<s;j++)face(circle(a,j,r),circle(a,j+1,r),circle(b,j+1,R),circle(b,j,R),shade(c,.92+.13*rnd()),53);
 }
 function leaf(p,a,r,c,lift=.26){
   const [x,y,h]=p,from=(s,t,z)=>P(x+r*(s*cos(a)-t*sin(a)),y+r*(s*sin(a)+t*cos(a)),h+z*r);
   const base=from(0,0,0),tip=from(1,0,lift),k=lift*.81+.17;
   face(base,from(.47,-.206,k),tip,from(.46,.223,k-.04),c,53);
 }
 mark('building',out.length,'场地 · 林下地被');
 for(let j=0;j<9100;j++){
   const v=hillside.low+.17+rnd()*(3-hillside.low),l=v<-.04?edge(v)+.11:plaza(v)+.18;
   const x=l+(curb(v)-.29-l)*rnd();
   if(inWalk(x,v)||l>curb(v)-.33||x<l||x>curb(v)-.23)continue;
   const z=height(x,v);
   const grass=sin(2*x+v)*.5+sin(2.9*v-x)*.23+rnd()*.5;
   if(grass<.12&&x<curb(v)-.88&&rnd()>.24)continue;
   const h=(.085+rnd()*.119)*(v>1?.72:1),c=pick(greens);
   for(let k=0;k<4;k++)leaf([x,v,z-.018],k*1.57+.61*rnd(),h*(.65+.5*rnd()),shade(c,.84+.33*rnd()),.44+.72*rnd());
 }
 // Irregular, overlapping foliage masses. Loose leaf sprays break the silhouette.
 function crown(x,y,z,w,h,c,sprays=18){
   if(typeof detailMode!=='undefined'&&detailMode&&w>.43)return fineCrown(leaf,shade,x,y,z,w,h,c,sprays);
   const segments=7,a0=TAU*rnd(),rings=[];
   for(const [i,t] of [[0,-.62],[1,.12],[2,.65]]){
     let ring=[];
     for(let j=0;j<segments;j++){
       const a=a0+j*TAU/segments+i*.38,r=(i===1?1:.71)*(.83+.34*rnd())*w;
       ring.push(P(x+cos(a)*r,y+sin(a)*r*.88,z+h*(t+.36*(rnd()-.5))));
     }
     rings.push(ring);
   }
   for(let j=0;j<segments;j++){
     const k=(j+1)%segments,[a,b,d]=rings;
     tri(P(x,y,z-h),a[k],a[j],shade(c,.67),53);
     face(a[j],a[k],b[k],b[j],shade(c,.76+.14*rnd()),53);
     face(b[j],b[k],d[k],d[j],shade(c,.91+.165*rnd()),53);
     tri(d[j],d[k],P(x,y,z+h),shade(c,1.06+.11*rnd()),53);
   }
   for(let i=0;i<sprays;i++){
     const a=TAU*rnd(),t=rnd()*1.86-.93,r=Math.sqrt(1-t*t)*w*.89;
     const p=[x+cos(a)*r,y+sin(a)*r*.88,z+h*t];
     for(let j=-1;j<=1;j++)
       leaf(p,a+j*.82,w*(.125+.28*rnd()),shade(c,.75+.55*rnd()),t*.54+rnd()*.52-.14);
   }
 }
 for(const [x,y,r] of [[5.27,-9.51,.56],[6.56,-9.9,.77],[8.1,-9.14,.56],[13.11,-2.83,.66],[14.63,-3.92,.8],[15.2,-4.92,.55],[9.12,-11.98,.41]]){
   for(let j=0;j<9;j++){
     const a=TAU*j/9,u=x+.64*r*cos(a),v=y+.48*r*sin(a),h=height(u,v);
     crown(u,v,h+.32*r,r*.53,r*.56,j%4===0?0x627e33:pick(greens),9);
   }
 }
 for(const [x,v,c] of [[5.5,-9.35,0x547433],[7.53,-9.16,0x843f42]]){
   const z=height(x,v);
   twig([x,v,z-.08],[x,v,z+1.13],.071,.046,0x574538);
   for(let i=0;i<7;i++)crown(x+.34*sin(i),v+.34*cos(i),z+1.22+.19*rnd(),.47,.41,c,22);
 }
 // Follow the falling pavement on the inside of the street, stopping
 // short of the steps, the tactile paving and the front-door axis.
 mark('building',out.length,'场地 · 二楼广场路边绿带');
 const verge=(u,d=0)=>{
   const rows=campusRoads.upperStreet;
   const i=Math.floor(u),a=rows[i].r,b=rows[i+1].r;
   const t=roadWall.local(a[0],a[1])[0]+(roadWall.local(b[0],b[1])[0]-roadWall.local(a[0],a[1])[0])*(u-i);
   const q=roadWall.point(t,3.858+d),[v,x]=xiyuanGate.local(q[0]-7.45,q[1]+.35);
   return [x-8.12,v+10.88,.138+a[2]+(b[2]-a[2])*(u-i)];
 };
 for(const [from,to] of [[1.77,10.64],[12.9,22.11],[24.56,31.08]]){
   const sample=(t,r,h)=>{
     const u=from+t*(to-from),d=.418*r*Math.sqrt(Math.max(0,1-Math.max(0,1-Math.min(u-from,to-u)/1.15)**2));
     const [x,y,z]=verge(u,d);
     return P(x,y,z+h);
   };
   for(let j=0;j<48;j++){
     const a=j/48,b=(j+1)/48;
     face(sample(a,-1,.19),sample(b,-1,.19),sample(b,1,.19),sample(a,1,.19),0x635b4e,55);
     for(const r of [-1,1]){
       face(sample(a,r,-.012),sample(b,r,-.012),sample(b,r,.23),sample(a,r,.23),0xb4aea1,56);
       face(sample(a,r,.23),sample(b,r,.23),sample(b,r*.82,.23),sample(a,r*.82,.23),0xd9d6cb,58);
       face(sample(a,r*.82,.23),sample(b,r*.82,.23),sample(b,r*.82,.19),sample(a,r*.82,.19),0x938c81,45);
     }
   }
   for(let j=from+.51;j<to-.22;j+=.337){
     const [x,y,z]=verge(j,.075*sin(j*4.2));
     const w=.251+rnd()*.093;
     crown(x,y,z+.29,w,w*.85,pick(greens),14);
     for(let k=0;k<5;k++)leaf([x,y,z+.28],k*1.257+j,.256,pick(greens),.25+rnd()*.63);
   }
 }
 // These parts can be hidden as a group without losing the slope or footpath.
 mark('building',out.length,'乔木 · 坡顶老树与路旁树列');
 function banyan(x,y,z,H,R,rotation,hero=false){
   if(typeof hi==='function'){hi('tree',P,x,y,z,H,R,rotation,hero);return}
   if(typeof detailMode!=='undefined'&&detailMode){
     const [u,v]=P(x,y,z);
     mark('building',out.length,'乔木 · 榕树 '+[u,v,z].map(f=>f.toFixed(3)).join(' '));
   }
   const bark=pick([0x504638,0x433e36,0x56493e,0x54483d]);
   const p=(s,d,h)=>[x+H*(s*cos(rotation)-d*sin(rotation)),y+H*(s*sin(rotation)+d*cos(rotation)),z+h*H];
   const base=p(0,0,-.08),bleach=p(-.011,.006,.095),fork=p(-.034,.005,hero?.18:.31);
   twig(base,bleach,R*1.38,R,0xd4cfbe,12);
   twig(bleach,fork,R*1.024,R*.875,bark,12);
   for(let j=0;j<8;j++){
     const a=j*.785,r=R*(1.48+.66*rnd());
     twig([x+r*cos(a),y+r*sin(a),z-.31],p(-.006,.003,.062),R*.225,R*.37,0xc9c4b4,6);
   }
   const add=(q,a,l,h)=>[q[0]+cos(a)*l*H,q[1]+sin(a)*l*H,q[2]+H*h];
   function forked(q,a,span,r,level,vertical){
     let prev=q,dir=a;
     for(let j=1;j<=3;j++){
       dir+=(rnd()-.5)*.78;
       const end=add(prev,dir,span/3,vertical/3+(rnd()-.5)*span*.21);
       twig(prev,end,r*(1.08-.12*(j-1)),r*(1-.12*j),bark,level>=2?9:5);
       if(j===2&&level>0&&rnd()>.4){
         const spur=add(end,dir-.8,span*.41,.077);
         twig(end,spur,r*.49,r*.18,bark,5);
       }
       prev=end;
     }
     if(level>0){
       forked(prev,dir+.24+.51*rnd(),span*.76,r*.584,level-1,.104+.106*rnd());
       forked(prev,dir-.29-.61*rnd(),span*.82,r*.55,level-1,.079+.13*rnd());
     }else{
       const tint=pick([0x426139,0x416738,0x567640,0x678346,0x476e3b,0x658446,0x4c6c35]);
       for(let k=0;k<3;k++){
         const d=add(prev,a+k*2.094,span*.56,.056*rnd()-.02);
         const w=H*(.094+.054*rnd());
         crown(...d,w,w*(.51+.24*rnd()),shade(tint,.84+.32*rnd()),hero?26:15);
       }
       if(hero&&rnd()<.23)for(let k=0;k<3;k++){
         const a=[prev[0]+rnd()*.13,prev[1]+rnd()*.1,prev[2]-.1];
         twig(a,[a[0]+.06,a[1]-.035,a[2]-.42-1.16*rnd()],.014,.005,bark,4);
       }
     }
   }
   const count=hero?7:5;
   for(let i=0;i<count;i++){
     const a=rotation+i*TAU/count+.24*rnd();
     forked(fork,a,(hero?.256:.19)+rnd()*.074,R*(.44+.21*rnd()),2,i===1?.44:.176+rnd()*.17);
   }
   forked(fork,rotation+.31,.108,R*.56,2,.486);
 }
 for(const [x,y,h,a] of [[-20.81,4.14,10.45,1.32],[-20.64,10.04,10.72,2.12],[-21.81,16.65,11.13,.84],...lakeWells.map(([x,y],i)=>[x,y,8.86+.45*Math.cos(i*2),i*1.24])]){
   const [u,d]=xiyuanGate.local(x-7.45,y+.35);
   byWall=x<0;
   banyan(d-8.12,u+10.88,-4.95,h,.296,a);
 }
 for(let i=0;i<10;i++){
   const [x,y]=roadWall.point(4.33+6.71*i,streetAccess.treeRow);
   const [u,d]=xiyuanGate.local(x-7.45,y+.35);
   banyan(d-8.12,u+10.88,.785,6.4+.46*(i%4),.174+.018*(i%3),i*.61);
 }
 for(let i=0;i<2;i++){
   const [x,y]=roadWall.point(streetAccess.front+1.12+i*5.21,streetAccess.treeRow);
   const [u,d]=xiyuanGate.local(x-7.45,y+.35);
   banyan(d-8.12,u+10.88,.79,7.5-i,.21,1+i*.87);
 }
 for(const u of [6.48,17.28,27.68]){
   const [x,y,z]=verge(u);
   banyan(x,y,z+.151,5.7+.33*sin(u),.139,u*.33);
 }
 if(typeof detailMode!=='undefined'&&detailMode){
   for(const [x,y,h,r] of [[79.72,23.04,8.64,.235],[83.47,20.79,8.11,.198]]){
     const [u,d]=xiyuanGate.local(x-7.45,y+.35);
     banyan(d-8.12,u+10.88,.147,h,r,1.56*x);
   }
 }
 const well=13.24+hillside.shift;
 banyan(well,.78,height(well,.78),9.33,.545,2.91,true);
 for(const [x,v,h,r,a] of [[9.35,-12.65,9.21,.34,.3],[11.37,-8.84,10.14,.31,1.44],[9.18,-9.41,9.87,.286,2.1],[20.72,1.42,9.16,.31,-2.05]]){
   banyan(x,v,height(x,v),h,r,a);
 }
 for(const [v,h] of [[-13.8,9.1],[-4.82,10.71],[5.03,9.32],[13.43,9.76]]){
   banyan(curb(v)+hillside.width+1.04,v,road(v)+.16,h,.302,1.37+v);
 }
}


// The street, two forks and lake road use one set of 3D cross sections.
// A mouth belongs to both adjoining meshes, including the sloping road.
const campusRoads=(()=>{
 const {point:P,curb,width,road,rampStart}=hillside;
 const add=(p,u,d)=>[p[0]+d*u[0],p[1]+d*u[1],p[2]];
 const dir=(a,b)=>{const x=b[0]-a[0],y=b[1]-a[1],l=Math.hypot(x,y);return [x/l,y/l]};
 const left=([x,y])=>[-y,x];
 const section=(p,u,r)=>({p,l:add(p,left(u),r),r:add(p,left(u),-r)});
 const reverse=({p,l,r})=>({p,l:r,r:l});
 const ramp=v=>({p:P(curb(v)+width/2,v,road(v)),l:P(curb(v),v,road(v)),r:P(curb(v)+width,v,road(v))});
 const street=(t,h=0)=>({p:roadWall.point(t,9.37,h),l:roadWall.point(t,6,h),r:roadWall.point(t,12.74,h)});
 // Intersect the two measured bearings. Continued road arms are clipped
 // to the extent shown by the arrows at the top of the hill.
 const x0=ramp(0).p,x1=ramp(1).p;
 const [u0,d0]=roadWall.local(...x0),[u1,d1]=roadWall.local(...x1);
 const crestV=(9.37-d0)/(d1-d0),crestU=u0+(u1-u0)*crestV;
 const high=ramp(crestV).p,low=ramp(-28.4).p;
 const mouth=(p,t,len,r)=>{const u=dir(p,t);return section(add(p,u,len),u,r)};
 const upper=[street(crestU+11),reverse(ramp(4.5)),reverse(street(crestU-10)),mouth(high,ramp(crestV+20).p,10,3.35)];
 const lower=[mouth(low,[40,-18.8],11,3.05),ramp(rampStart),mouth(low,[101,-38.2],10,3.05)];
 const start=street(streetAccess.far-.12,.643),end=street(roadWall.length,.643);
 const nw=add(end.p,dir(start.p,end.p),33.5);
 const back=[mouth(nw,[-38,106],7.6,1.48),mouth(nw,end.p,7.6,3.37),mouth(nw,[-25,140],7.6,3.37)];
 const bez=(p,q,r,s,t)=>p.map((x,i)=>x*(1-t)**3+3*q[i]*t*(1-t)**2+3*r[i]*t*t*(1-t)+s[i]*t**3);
 const trace=(a,b,k1,k2,n=40)=>{
   const A=add(a.p,left(dir(a.l,a.r)),k1),B=add(b.p,left(dir(b.l,b.r)),-k2);
   const at=t=>bez(a.p,A,B,b.p,t);
   const radius=q=>Math.hypot(q.l[0]-q.r[0],q.l[1]-q.r[1])/2;
   return Array.from({length:n+1},(_,i)=>{
     if(!i)return a;if(i===n)return b;
     const t=i/n;
     return section(at(t),dir(at(t-.001),at(t+.001)),radius(a)*(1-t)+radius(b)*t);
   });
 };
 const part=(a,b,r)=>section(a,dir(a,b),r);
 const westLake=[-30,-31.6,-5];
 const west=[mouth(westLake,[-32,12],6.8,1.48),mouth(westLake,[8,-21],9,3.05),mouth(westLake,[-58,-43],8,3.05)];
 const lakeB=part([24,-21.55,-5],[-16,-25.36],3.05);
 const upperStreet=Array.from({length:41},(_,i)=>{
   const t=i/40,k=Math.min(1,t/.661);
   return reverse(street((streetAccess.far-.12)*(1-t)+(crestU+11)*t,.643*(1-k*k*(3-2*k))));
 });
 const tail=(a,p,w)=>[a,part(p,add(p,left(dir(a.l,a.r)),1),w)];
 const lakeRoad=[...trace(lower[0],lakeB,12,14),...trace(lakeB,reverse(west[1]),14,15).slice(1)];
 const wb=part([-33.7,95,0.643],[-34,124],1.48),wc=part([-30.4,110,.643],[-9,118.7],1.48);
 const northPath=[...trace(west[0],wb,30,29),...trace(wb,wc,7,5,24).slice(1),...trace(wc,reverse(back[0]),4,4,18).slice(1)];
 // Extend the central normal of the recessed doors through the plaza.
 // The last few metres taper to the inside of the angled junction.
 const A=streetDoor.bearing,c=Math.cos(A),s=Math.sin(A);
 const onAxis=(d,w)=>[streetDoor.X+c*d-s*w,streetDoor.mid+s*d+c*w,-.001];
 // Leave the two roadside corners at the original kerb. Only the
 // building end of the paving moves when the door changes bays.
 const [px,py]=streetDoor.point(xiyuanGate.datum),ca=Math.cos(westArc.bearing),sa=Math.sin(westArc.bearing);
 const kerbEnd=(d,w)=>[px+ca*d-sa*w,py+sa*d+ca*w,-.001];
 const apron=[[onAxis(5.09,4.02),kerbEnd(32.3,3.92)],[onAxis(5.09,-4.02),kerbEnd(38.44,-3.92)]];
 const arms=[
   ['临街延伸',upperStreet],['东侧延伸',[upper[2],reverse(street(crestU-24))]],
   ['湖边路',lakeRoad],['湖边东段',tail(lower[2],[105,-40.18,-5],3.05)],
   ['北段',trace(end,reverse(back[1]),7,7)],['北侧延伸',tail(back[2],[-22.46,137,.643],3.37)],
   ['西侧步道',northPath],['湖边西段',tail(west[2],[-54,-41.37,-5],3.05)]
 ];
 const nodes=[[high,upper],[low,lower],[nw,back],[westLake,west]];
 const axes=arms.map(([,rows])=>rows.map(q=>q.p));
 const slope=Array.from({length:1+(4.5-rampStart)*2},(_,i)=>ramp(rampStart+.5*i).p);
 slope.splice(2*(-4-rampStart),0,ramp(-4.3).p);
 const paths=[[end.p,start.p],...axes,slope,...nodes.flatMap(([p,rows])=>rows.map(q=>[p,q.p]))];
 const spur=tail(upper[3],ramp(crestV+18).p,3.35);
 arms.push(['坡顶延伸',spur]);paths.push(spur.map(q=>q.p));
 const plan={paths,apron,streetAccess,nodes:nodes.map(n=>n[0])};
 return {nodes,arms,plan,upperStreet,apron,dir,left,add};
})();
hillside.survey.network=campusRoads.plan;

function buildCampusRoads({face,tri,out},leftLimit,plaza){
 const {nodes,arms,upperStreet,apron,dir,left,add}=campusRoads;
 const {point:P}=hillside;
 const asphalt=0x747476,trim=0xb0aba0,paving=0xd8cebc,paint=0xeee6cd;
 const lift=(p,d)=>[p[0],p[1],p[2]+d],ground=p=>[p[0],p[1],-5.265];
 const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const skin=(a,b,c,k)=>face(a,b,ground(b),ground(a),c,k);
 const strip=(a,b,r,c,k,d=.009)=>{
   const u=left(dir(a,b)),p=lift(a,d),q=lift(b,d);
   face(add(p,u,r),add(q,u,r),add(q,u,-r),add(p,u,-r),c,k);
 };
 // Low edge stones and narrow paint margins stop at pedestrian crossings.
 function kerb(a,b,sa,sb,open=false){
   const h=open?.007:.132,A=lift(a,h),B=lift(b,h);
   const C=lift(sa,h),D=lift(sb,h);
   face(a,b,B,A,trim,58);face(A,B,D,C,trim,58);skin(C,D,trim,56);
 }
 for(const [name,rows] of arms){
   mark('building',out.length,'场地 · '+name);
   const walk=name==='西侧步道';
   let offset=0;
   for(let i=1;i<rows.length;i++){
     const a=rows[i-1],b=rows[i],len=length(a.p,b.p);
     face(a.l,b.l,b.r,a.r,walk?paving:asphalt,walk?56:55);
     for(const k of ['l','r']){
       const v=dir(a.p,a[k]),w=dir(b.p,b[k]);
       kerb(a[k],b[k],add(a[k],v,.172),add(b[k],w,.172),walk);
       if(!walk)strip(add(a[k],v,-.264),add(b[k],w,-.264),.045,paint,58);
     }
     if(!walk)for(let d=0;d<len-1e-6;){
       const phase=(offset+d+.00001)%6.71;
       const step=Math.min(len-d,(phase<2.73?2.73:6.71)-phase+.00001);
       if(phase<2.73&&step>.0001)
         strip(lerp(a.p,b.p,d/len),lerp(a.p,b.p,(d+step)/len),.046,paint,57);
       d+=step;
     }
     offset+=len;
   }
   if(name.endsWith('延伸')&&name!=='临街延伸'||name==='湖边西段'||name==='湖边东段'){
     const b=rows.at(-1);
     skin(b.r,b.l,asphalt,55);
   }
 }
 const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
 let innerTurn;
 for(const [o,ends] of nodes){
   mark('building',out.length,'场地 · 道路交汇处');
   const az=q=>Math.atan2(q.p[1]-o[1],q.p[0]-o[0]);
   const sorted=ends.slice().sort((a,b)=>az(a)-az(b));
   for(let i=0;i<sorted.length;i++){
     const a=sorted[i],b=sorted[(i+1)%sorted.length];
     tri(o,a.r,a.l,asphalt,55);
     // Round the boundary between the two adjoining offset lines.
     const u=dir(a.p,o),v=dir(b.p,o),delta=b.r.map((x,j)=>x-a.l[j]);
     const run=cross(delta,v)/cross(u,v);
     const c=Number.isFinite(run)&&run>0&&run<length(o,a.p)+4?add(a.l,u,run):lerp(a.l,b.r,.5);
     const at=t=>lerp(lerp(a.l,c,t),lerp(c,b.r,t),t);
     const chain=Array.from({length:21},(_,j)=>at(j/20));
     const lip=chain.map((p,j)=>add(p,left(dir(chain[Math.max(0,j-1)],chain[Math.min(j+1,20)])),-.172));
     for(let j=0;j<20;j++){
       tri(o,chain[j],chain[j+1],asphalt,55);
       kerb(chain[j],chain[j+1],lip[j],lip[j+1],o===nodes[0][0]&&a===ends[0]&&j>10);
     }
     if(o===nodes[0][0]&&a===ends[0])innerTurn=lip;
     if(o===nodes[1][0]&&a===ends[1]&&b===ends[0]){
       const [x]=lip.at(-1),q=P(hillside.pavingEdge,hillside.rampStart,-5.004),e=lip[0];
       const anchor=[x,q[1]+(e[1]-q[1])*(x-q[0])/(e[0]-q[0]),-5.004];
       for(let j=1;j<lip.length;j++)tri(anchor,[...lip[j-1].slice(0,2),-5.004],[...lip[j].slice(0,2),-5.004],paving,50);
     }
   }
 }
 // Continuous forecourt, bounded by the existing landing, street and
 // inside of the turn. The high pavement falls to grade at the steps.
 const anchor=P(1,10,-.003);
 const {front}=streetAccess;
 const side=upperStreet.map(q=>add(q.r,dir(q.p,q.r),.172));
 const toe=side.map((p,i)=>{
   const [x]=roadWall.local(...p);
   return roadWall.point(x,3.28,-.003);
 });
 // Bring the walk down along the road. Keep a level strip behind the
 // cross-steps so the approach from the long street stays continuous.
 const deck=side.map((p,i)=>[p[0],p[1],p[2]+.138]);
 const lip=toe.map((p,i)=>[p[0],p[1],deck[i][2]]);
 const Pwall=roadWall.point;
 for(let i=1;i<side.length;i++){
   const a=i-1,b=i;
   face(deck[a],deck[b],lip[b],lip[a],0xd5d1c7,43);
   face(lip[a],lip[b],toe[b],toe[a],trim,56);
   const touch=j=>Pwall(roadWall.local(...side[j])[0],5.28,deck[j][2]+.008);
   strip(touch(a),touch(b),.161,0xb3aa9e,45,0);
   for(const d of [-.105,-.035,.035,.105]){
     const edge=j=>add(touch(j),dir(toe[j],side[j]),d);
     strip(edge(a),edge(b),.012,paving,58,.009);
   }
 }
 skin(deck.at(-1),lip.at(-1),trim,56);
 const sill=[Pwall(front,0,-.003),Pwall(front,3.28,-.003),toe[0]];
 tri(...sill,paving,50);
 const boundary=[P(leftLimit(4.5),4.5,-.003),P(-16.65,18.94,-.003),P(-15.4,25.14,-.003),sill[0],...toe,...innerTurn,P(plaza(4.5),4.5,-.003)];
 // Close the fan along v=4.5. The rotated path only covers part of this
 // triangle, so the ground must extend independently under both borders.
 for(let i=0;i<boundary.length;i++)tri(anchor,boundary[i],boundary[(i+1)%boundary.length],paving,50);
 mark('building',out.length,'场地 · 正门步行通道');
 // Side strips remain legible in the untextured study. No kerb across the lane.
 const path=(s,t,d=0)=>lift(lerp(...apron.map(([p,q])=>lerp(p,q,s)),t),d);
 if(typeof detailMode!=='undefined'&&detailMode)return fineWalk({face,path});
 for(const [l,r,k] of [[0,.025,56],[.025,.041,57],[.041,.959,58],[.959,.975,57],[.975,1,56]]){
   face(path(0,l,.010),path(1,l,.010),path(1,r,.010),path(0,r,.010),paving,k);
 }
 for(const d of [.092,.908]){
   face(path(0,d-.006,.014),path(1,d-.006,.014),path(1,d+.006,.014),path(0,d+.006,.014),paint,57);
 }
}
