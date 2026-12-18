// SPDX-License-Identifier: MIT
// Local construction grid, metres. XY follows the south eave, Z=0 at the road entrance.
const xiyuanStorey=5,lakeEdge=8.2,lakeRecess=3,lakeDoor=10.98,upperDoor=28.8;
const lakeGallery={lip:lakeEdge,right:3.9,back:12.56,doors:[[-8.42,.12,12.56]],opening:2.04};
// The door and the WC return share a single datum on each floor.
// At ground level the stair landing fixes the other end of the sink.
const washBays=[lakeDoor,lakeGallery.back].map((right,i)=>{
  const left=i?right-7.51:7.33;
  return {right,left,length:right-left,center:(left+right)/2,taps:i?16:7};
});
// On 1F the basin is on a partition. The shared passage is just past
// its right end, with a WC on either side behind that partition.
Object.assign(washBays[0],{face:-14.23,turn:-15.52,pass:11.77,split:12.56});
const lakeFace={point:(x,y,z=0)=>[x,-y,z],local:(x,y)=>[x,-y]};
const survey=(()=>{
 const angle=-Math.atan2(7,216),c=Math.cos(angle),s=Math.sin(angle);
 const extend=([a,b],x,y,len)=>[a+(c*x-s*y)*len/Math.hypot(x,y),b+(s*x+c*y)*len/Math.hypot(x,y)];
 // Three independent lengths. The fourth control point is digitised, not measured.
 const A=[-16.68,0],B=extend(A,-40,666,91),C=[A[0]+29,0],D=[62.64,37.2],E=extend(D,-391,360,73);
 return {A,B,C,D,E,roadStart:extend(D,-391,360,3.513)};
})();
function routeInside(x,y,poly){
 let inside=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [a,b]=poly[i],[c,d]=poly[j];
  if((y<b)!==(y<d)&&x<a+(y-b)*(c-a)/(d-b))inside=!inside;
 }
 return inside;
}
const stairPortal=12.4,stairDoor=1.5,stairWidth=2.18;
const stairWest=stairPortal-stairWidth/2,stairMiddle=stairPortal+stairWidth/2,stairReturn=stairWest;
const stairFoot=-5,stairTurn=stairFoot-10*.30,stairExit=-11.14;
const stairRuns=[stairWest,stairMiddle,stairReturn].map((u,i)=>({
 u,v:i===1?stairTurn:stairFoot,du:0,dv:i===1?1:-1,n:10,start:10*i,width:stairWidth
}));
const stairEdge=18-(stairDoor+1.68)*24.94/53.26;

// Keep the surveyed road and stair landing fixed. Rotate the door frame
// around its right jamb until its circular fascia passes through C.
const xiyuanGate=(()=>{
 const radius=35.2,halfSpan=9.12,depth=Math.sqrt(radius*radius-halfSpan*halfSpan);
 const s0=.083275,c0=Math.sqrt(1-s0*s0),hinge=9.82;
 const a=survey.D[0]+(hinge-stairEdge)*s0,b=survey.D[1]+(hinge-stairEdge)*c0;
 const at=(r,u,v)=>[a+(u-hinge)*Math.sin(r)+(v-stairDoor)*Math.cos(r),b+(u-hinge)*Math.cos(r)-(v-stairDoor)*Math.sin(r)];
 let lo=0,hi=.72;
 for(let i=0;i<50;i++){
   const t=(lo+hi)/2,[x,y]=at(t,0,stairDoor-depth);
   if(Math.hypot(x-survey.C[0],y)>radius)hi=t;else lo=t;
 }
 const c=Math.cos(lo),s=Math.sin(lo),origin=at(lo,0,stairDoor-depth);
 const point=(u,v,z=0)=>[a+(u-hinge)*s+(v-stairDoor)*c,b+(u-hinge)*c-(v-stairDoor)*s,z];
 const local=(x,y)=>[hinge+(x-a)*s+(y-b)*c,stairDoor+(x-a)*c-(y-b)*s];
 return {edge:6,datum:-2.85,door:-1.14,half:3.99,point,local,radius,halfSpan,origin,depth};
})();
const DX=20.1018,DY=-4.3559;
const gateXY=(u,v)=>xiyuanGate.point(u,v).slice(0,2);
const xiyuanPlan=[survey.A,[-10.35,0],[-10.35,lakeEdge],[2,lakeEdge],survey.C,[41,1],
 gateXY(-10.79,0),gateXY(10.79,0),gateXY(9.14,-1.95),gateXY(9.14,-3.12),gateXY(9.82,-3.12),gateXY(9.82,1.5),
 survey.roadStart,survey.E,[-5,90.7],survey.B];
const roadWall=(()=>{
 const [a,b]=xiyuanPlan[12],[c,d]=xiyuanPlan[13];
 const length=Math.hypot(c-a,d-b),dx=(c-a)/length,dy=(d-b)/length;
 return {length,yaw:Math.atan2(dy,-dx)*180/Math.PI,point:(t,v,z)=>[a+t*dx+v*dy,b+t*dy-v*dx,z],
   local:(x,y)=>[(x-a)*dx+(y-b)*dy,(x-a)*dy-(y-b)*dx]};
})();
// The left jamb stays against the arc. The flight axis follows D→E.
const stairFrame=(()=>{
 const [t0,d0]=roadWall.local(...gateXY(9.82,stairDoor));
 const point=(u,v,z=0)=>roadWall.point(t0+stairDoor-v,d0+u-9.82,z);
 const local=(x,y)=>{const [t,d]=roadWall.local(x,y);return [d-d0+9.82,t0+stairDoor-t]};
 // The tower returns from the street at the jamb. The door faces the plaza.
 const right=9.82-d0,frontV=stairDoor+t0-roadWall.local(...survey.D)[0];
 const width=5.15,recess=right-9.82;
 const face=(u,d,z=0)=>roadWall.point(roadWall.local(...survey.D)[0]+u-width/2,d,z);
 const backLeft=point(9.82,frontV).slice(0,2);
 const jamb=face(-width/2,0).slice(0,2),heel=face(-width/2,-recess).slice(0,2);
 const arrival=(u,d,z=0)=>face(-width/2-d,u-recess/2,z);
 return {point,local,t0,right,frontV,width,face,arrival,recess,jamb,heel,backLeft};
})();
// Road coordinates: t along the building, d from the facade toward the kerb.
// The five stone risers run across the walk beside the entrance.
const streetAccess=(()=>{
 const front=roadWall.local(...stairFrame.jamb)[0],near=front-1.91,far=near-5.80;
 const outer=5.828,inner=.315,run=.343,count=5,level=.781,landing=inner+count*run;
 return {front,near,far,outer,inner,run,count,level,landing,parking:1.55,treeRow:3.48,walk:4.10};
})();
const stairXY=(u,v)=>stairFrame.point(u,v).slice(0,2);
const roofHead={l:9.82,r:stairFrame.right,back:-12.04,front:stairFrame.frontV,high:5.43};
const stairCut=[stairXY(9.82,-8),stairXY(14.69,-8),stairXY(14.69,-4.04),stairXY(13.85,-3.42),stairXY(9.82,-3.42)];
// Recessed return, lake frontage and south-east bow. Offset the pillars along the local normal.
// Lay out the turn before the glazing so the doorway can face a real bay.
const serving=(()=>{
 const lockerStart=[18.15,48.96],lockerX=lockerStart[0];
  const widths=[2,2,3,4,3,2,2,2,2,2,2,2,4,2],bay=1.27;
  // The first lightbox starts next to the double sash on the end wall.
  // Keep the opposite end of the straight run fixed at the surveyed bend.
  const windows=[],line=[[-32.26,31.42],[-28.93,31.42],[-25.62,31.42],[-22.31,31.42],[-19,31.42]];
  for(let i=0;i<4;i++) windows.push({x:line[i][0],y:31.42,c:1,s:0,w:line[i+1][0]-line[i][0]});
 // The final eight bays form a straight run, nearly square to the lockers.
 // Solve the two lengths so the last counter ends at the jamb without a gap.
 const turn=[0,0,0,0,0,0,3,12,28,47,61,66,66,66].map(a=>a*Math.PI/180);
 const elbow=turn.slice(6,11),leg=turn[11],jamb=.39;
 const reach=(fn)=>elbow.reduce((l,a,i)=>l+widths[i+6]*bay*fn(a),0);
 const rise=lockerStart[1]-31.42-reach(Math.sin),run=rise/Math.sin(leg);
 const straight=(lockerX+19-reach(Math.cos)-run*Math.cos(leg))/16;
 for(const [i,a] of turn.entries()){
   const c=Math.cos(a),s=Math.sin(a),[x,y]=line.at(-1);
   const w=widths[i]*(i<6?straight:i<11?bay:(run-jamb)/8);
   windows.push({x,y,c,s,w});
   line.push([x+w*c,y+w*s]);
 }
 return {line,windows,bay,lockerStart,turnPoint:[line[13][0]+DX,line[13][1]+DY]};
})();
const westArc=(()=>{
 const {halfSpan}=xiyuanGate;
 // C fixes the 29 m station measured along the straight gallery.
 // The map puts the roof return behind this line. Ease from it into
 // the circular crown; the door and tower remain separate survey ties.
 const radius=44,ox=30.65,oy=radius-1.16;
 const corner=[lakeGallery.right,lakeEdge],crown=3.12,end=-halfSpan;
 const tea=[survey.C[0],1.22],circle=.4125,joint=.475;
 const first=Math.asin((27.96-ox)/radius)-Math.PI/2;
 const angle=Math.asin((33.16-ox)/radius)-Math.PI/2;
 const rate=(angle-first)/(joint-circle);
 // Keep the oblique doorway at the gallery while the main bow moves.
 const start=(24.5-180)*Math.PI/180;
 const span=(lakeGallery.back-lakeEdge)/-Math.cos(start);
 // Positive u heads back to the main doors. d points out onto the balcony.
 const side=(u,d=0,z=0)=>[corner[0]+u*Math.sin(start)+d*Math.cos(start),corner[1]-u*Math.cos(start)+d*Math.sin(start),z];
 const sideMid=side(span/2,-.051),sideEnd=side(span,-.051);
 const sidePlan={sideMid,sideEnd,span,corner:side(0,-.051),angle:(Math.PI+start)*180/Math.PI,opening:lakeGallery.opening,
   path:[side(span/2,1.96),side(span/2,-2.12)]};
 const sample=(depth,n=40)=>Array.from({length:n+1},(_,j)=>point(j/n,depth).slice(0,2));
 // The recessed entrance glazing has its own shallow sweep. Preserve
 // the position of the doors independently of the projecting roof edge.
 const R=27,outer=R+2.84,X=59.07;
 const aisleY=21.820659738517257+DY;
 const [tx,ty]=serving.turnPoint;
 // The original aisle fixes the centre of curvature. Slide the gate on
 // this arc without moving the glazing, the porch, or the dining rows.
 let bearing=0;
 const phi=u=>bearing+(u-xiyuanGate.datum)/R;
 const middle=()=>aisleY+R*(Math.sin(bearing)-Math.sin(phi(xiyuanGate.datum-xiyuanGate.half/2)));
 for(let i=0;i<10;i++)bearing=Math.atan2(middle()-ty,X-tx);
 const cy=middle()-R*Math.sin(bearing),cx=X-R*Math.cos(bearing);
 const ring=(a,r,z)=>[cx+r*Math.cos(a),cy+r*Math.sin(a),z];
 // The curved eave dies into the middle of the tower side wall.
 // Keep the street portal and its independent plane fixed.
 const contact=stairFrame.face(-stairFrame.width/2,-stairFrame.recess/2).slice(0,2);
 const meeting=7.98;

 // One curvature-matched quintic from the lake crown, around the outside
 // stair and across the plaza. All reveals use the curve's unit normal.
 const entryU=-11.97,A=angle+Math.PI/2,B=99.77*Math.PI/180;
 const p0=[ox+radius*Math.cos(angle),oy+radius*Math.sin(angle)];
 const step=([x,y],a,u,v=0)=>[x+u*Math.cos(a)-v*Math.sin(a),y+u*Math.sin(a)+v*Math.cos(a)];
 // Fit the map bow between the lake datum and tower. The inner
 // controls preserve curvature at the lake and tighten at the return.
 // At either end of a quintic, offset control 2 by (5/4) k |P1-P0|²
 // along the normal to share signed curvature k across the splice.
 function blend(p,q,heading,exit,k0,k1,a,b,c,d){
   return quintic([p,step(p,heading,a),step(p,heading,b,1.25*a*a*k0),
     step(q,exit,-d,1.25*c*c*k1),step(q,exit,-c),q]);
 }
 const teaAngle=-11.54*Math.PI/180;
 const sideCurve=blend(corner,tea,start+Math.PI/2,teaAngle,.024,.001,2.136,5.98,1.63,4.09);
 const teaCurve=blend(tea,[27.96,oy+radius*Math.sin(first)],teaAngle,first+Math.PI/2,
   .001,1/radius,3.146,6.488,3.45,6.268);
 const evaluate=blend(p0,contact,A,B,1/radius,1/22.505,10.801,19.003,9.959,20.16);
 function quintic(net){
   const delta=net.slice(1).map(([x,y],i)=>[x-net[i][0],y-net[i][1]]);
   return (t,depth,z)=>{
     const f=1-t;
     const w=[f**4,4*f**3*t,6*f*f*t*t,4*f*t**3,t**4];
     let x=0,y=0,dx=0,dy=0;
     for(let i=0;i<5;i++){
       dx+=w[i]*delta[i][0];dy+=w[i]*delta[i][1];
       x+=w[i]*net[i][0];y+=w[i]*net[i][1];
     }
     const k=depth/Math.hypot(dx,dy);
     return [x+t*dx-k*dy,y+t*dy+k*dx,z];
   };
 }
 // Match pane stations by length and the street bays by ordinate. Both
 // lookups address the same curve even at the change in bay spacing.
 const n=1536,dist=[0],ys=[p0[1]];
 let prev=p0;
 for(let i=1;i<=n;i++){
   const p=evaluate(i/n,0,0);
   dist.push(dist[i-1]+Math.hypot(p[0]-prev[0],p[1]-prev[1]));ys.push(p[1]);prev=p;
 }
 function index(table,value){
   let l=0,r=n;
   while(r-l>1){const i=(l+r)>>1;if(table[i]<value)l=i;else r=i}
   return l+(value-table[l])/(table[r]-table[l]);
 }
 const byBay=u=>index(ys,10.178+(contact[1]-10.178)*(u-entryU)/(meeting-entryU));
 const rim=(u,d=0,z=0)=>evaluate(byBay(u)/n,d,z);
 const at=byBay(entryU),i=Math.floor(at),length=dist[i]+(at-i)*(dist[i+1]-dist[i]);
 function point(t,d=0,z=0){
   if(t>=.925)return rim(entryU+(t-.925)*(end-entryU)/.075,d,z);
   if(t>=joint)return evaluate(index(dist,length*(t-joint)/(.925-joint))/n,d,z);
   if(t>=circle){
     const theta=first+(t-circle)*rate;
     return [ox+(radius-d)*Math.cos(theta),oy+(radius-d)*Math.sin(theta),z];
   }
   if(t>=.225)return teaCurve((t-.225)/(circle-.225),d,z);
   return sideCurve(t/.225,d,z);
 }
 // Stations are shared by the deck, parapet and crown. The fascia returns
 // into the straight gallery just above the side door.
 const canopy=point,lakeN=480,streetN=96;
 const edgeAt=(i,d=0,z=0)=>i<=lakeN?point(i/lakeN,d,z):rim(end+(i-lakeN)*(meeting-end)/streetN,d,z);
 const edge=Array.from({length:lakeN+streetN+1},(_,i)=>edgeAt(i).slice(0,2));
 // The glazed entry bay continues behind the solid return to the
 // lake window. Both faces finish at a jamb, with no tapered pane.
 const pier=.90,firstBay=-14.25;
 const windowPoint=(t,d=0,z=0)=>t<pier?point(t,d+.051,z):
   ring(phi(firstBay+(t-pier)*(end-firstBay)/(1-pier)),R-d,z);
 return {edge,edgeAt,lakeN,streetN,pier,firstBay,corner,radius,crown,R,phi,ring,aisleY,canopy,rim,outer,center:[cx,cy],meeting,contact,bearing,end,circle,joint,lakeCenter:[ox,oy],point,sample,windowPoint,side,sidePlan,columns:Array.from({length:10},(_,i)=>point([.05,.126,.188,.313,.376,.552,.653,.754,.843,.946][i],.51))};
})();
// Arc length on the glass is the common coordinate for every portal part.
const streetDoor=(()=>{
 const {door,half}=xiyuanGate,l=door-half,r=door+half;
 const {phi,R,ring,aisleY}=westArc;
 const point=(u,d=0,z=0)=>ring(phi(u),R+d,z);
 const [X,mid]=point(door);
 const bearing=Math.atan2(mid-serving.turnPoint[1],X-serving.turnPoint[0]);
 const directions=[door-half/2,door+half/2];
 // Locate the reference post at the right lip of the curved fascia.
 const lipPost=u=>{
   const [x,y]=point(u),a=phi(u),c=Math.cos(a),s=Math.sin(a);
   const side=([px,py])=>(py-y)*c-(px-x)*s;
   const i=westArc.edge.findIndex(q=>side(q)>0);
   const p=westArc.edge[i-1],q=westArc.edge[i],w=side(p)/(side(p)-side(q));
   const [dx,dy]=[q[0]-p[0],q[1]-p[1]];
   const normal=(dy*c-dx*s)/Math.hypot(dx,dy);
   return [u,(p[0]+w*dx-x)*c+(p[1]+w*dy-y)*s-.462/normal];
 };
 const guide=Array.from({length:79},(_,i)=>point(westArc.firstBay+i*.285).slice(0,2));
 const rim=[...Array.from({length:12},(_,i)=>westArc.rim(-11.97+i*2.85/12).slice(0,2)),
   ...westArc.edge.slice(westArc.lakeN)];
 const walk=[door-half+.41,door+half-.41].map(u=>[0,22.8].map(d=>{
   const [x,y]=point(u);
   return [x+d*Math.cos(bearing),y+d*Math.sin(bearing)];
 }));
 const lanes=directions.map(u=>[point(u,-1.18),point(u,4.16)].map(p=>p.slice(0,2)));
 // Project the entrance normal to the parapet for the two raised letters.
 let lo=-11.97,hi=westArc.meeting;
 for(let i=0;i<32;i++){
   const t=(lo+hi)/2,[x,y]=westArc.rim(t);
   if((y-mid)*Math.cos(bearing)<(x-X)*Math.sin(bearing))lo=t;else hi=t;
 }
 const signU=(lo+hi)/2+.105,letterScale=.84;
 const letters=[-2.46,2.46].map(u=>westArc.rim(signU+letterScale*u,-.1).slice(0,2));
 // Reflect the right post across the perpendicular bisector of the
 // bronze letters. The glass and the parapet have different curvatures:
 // equal arc offsets on the glazing would not centre the two columns.
 const post=lipPost(3.87),right=point(...post).slice(0,2);
 const [W,E]=letters,delta=E.map((v,i)=>v-W[i]);
 const span=Math.hypot(...delta),tangent=delta.map(v=>v/span);
 const signCenter=W.map((v,i)=>(v+E[i])/2);
 const halfSpan=tangent.reduce((s,v,i)=>s+v*(right[i]-signCenter[i]),0);
 const left=right.map((v,i)=>v-2*halfSpan*tangent[i]);
 const [dx,dy]=left.map((v,i)=>v-westArc.center[i]);
 const leftPost=[R*(Math.atan2(dy,dx)-phi(0)),Math.hypot(dx,dy)-R];
 const pillars=[left,right];
 return {letters,signU,letterScale,leftPost,post,l,r,mid,X,aisleY,bearing,turn:serving.turnPoint,heel:stairFrame.heel,jamb:point,point,directions,R,guide,rim,lanes,pillars,walk,firstBay:westArc.firstBay,center:westArc.center,meeting:westArc.contact,
   portal:[stairFrame.heel,stairFrame.jamb],stair:[stairFrame.jamb,survey.D]};
})();
// Three individual A-frames per row, angled toward an approaching visitor.
const posterRows=(()=>{
 const row=([x,y],a,shift=0)=>{
   const c=Math.cos(a),s=Math.sin(a);
   return [-.878,0,.878].map(step=>({x:x+(step+shift)*c,y:y+(step+shift)*s,c,s}));
 };
 // Keep the wash-side row clear of the pillar and its downpipe.
 const u=streetDoor.l-1.4;
 const left=row(streetDoor.point(u,4.55),westArc.phi(u)+148*Math.PI/180,-.32);
 // Right row starts at the red tile border and runs diagonally out
 // onto the plaza. Use the post frame, not the stair-side railing.
 const [x,y]=streetDoor.pillars[1],a=westArc.phi(streetDoor.post[0]);
 const n=Math.cos(a),t=Math.sin(a);
 const middle=[x+.39*n+.84*t,y+.39*t-.84*n];
 return [...left,...row(middle,a+28*Math.PI/180)];
})();
// The kiosk's cashier-side corner is at the fixed pane of the right door.
// Its depth follows the glass chord. The opening faces across the hall.
const lakeShop=(()=>{
 // The clear opening occupies bays 17–19. Bay 19–20 is a fixed
 // sidelight behind the sliding door, not part of the entrance.
 const jamb=westArc.point(19/40,3),end=westArc.point(19/40+.002,3);
 const angle=Math.atan2(end[1]-jamb[1],end[0]-jamb[0]),c=Math.cos(angle),s=Math.sin(angle);
 const point=(u,d,z=0)=>[jamb[0]+(.16-d)*c-(2.565-u)*s,jamb[1]+(.16-d)*s+(2.565-u)*c,z];
 const rack={start:-.107,end:-3.515,bays:4,tiers:6};
 rack.line=[rack.start,rack.end].map(d=>point(-1.86,d));
 rack.aisle=[-.16,-2.33].map(d=>point(-.89,d));
 const outline=[[-2.28,0],[2.28,0],[2.28,-4.75],[-2.28,-4.75]].map(p=>point(...p));
 return {point,jamb,rack,outline,desk:point(.595,-1.215),rear:point(0,-4.1),corner:point(2.28,0),threshold:point(-1,0),inside:point(-1,-1.3),approach:point(-1,1.95)};
})();
// The short street basin runs from the rainwater stack to the glass.
// Local s increases towards the glazing, d towards the open entrance lane.
const porchSink=(()=>{
 const column=streetDoor.pillars[0];
 // Run the trough behind the left half of the column. The off-centre
 // connection leaves standing room beside the folded entrance leaf.
 const u=streetDoor.leftPost[0]-.26;
 const a=westArc.phi(u),N=[Math.cos(a),Math.sin(a)],T=[-N[1],N[0]];
 const anchor=streetDoor.point(u).slice(0,2),jamb=streetDoor.point(streetDoor.l).slice(0,2);
 const gap=.156,depth=N.reduce((sum,v,i)=>sum+v*(column[i]-anchor[i]),0),len=depth-.484-gap;
 const point=(s,d,z=0)=>[...anchor.map((x,i)=>x+N[i]*(gap+len/2-s)+T[i]*(d-.34)),z];
 const plan=(u,d)=>point(u,d).slice(0,2);
 const pipe=column.map((x,i)=>x-.479*T[i]-.156*N[i]);
 return {point,len,taps:5,column,pipe,anchor,jamb,before:[[54.086,10.368],[52.463,12.108]],
   tangent:[-1.25,1.25].map(k=>anchor.map((x,i)=>x+k*T[i])),
   ends:[plan(-len/2,.34),plan(len/2,.34)],access:[plan(-.4*len,1.15),plan(.4*len,1.15)],
   outline:[[-1,.08],[1,.08],[1,.636],[-1,.636]].map(([u,d])=>plan(u*len/2,d))};
})();

// Bay between the two fixed mullions beyond the sliding leaves.
const outlet={u:streetDoor.r+1.71,z:2.35,r:.144,projection:.43};
const coldBay={u:streetDoor.r+1.64,width:2.28,depth:.786};
const headOutline=[[roofHead.l,roofHead.front],[roofHead.l,roofHead.back],[roofHead.r,roofHead.back],[roofHead.r,roofHead.front]].map(p=>stairXY(...p));
// Trim both steps on the same radial seam as the curved colonnade.
const lakeSteps={rise:.15,top:.30,height:()=>0,tiers:[-.418,.003].map((d,i)=>{
 const a=westArc.point(0,d),b=westArc.point(0,3),y=i?8.4:a[1];
 return [[-10.35,y],[a[0]-.434,y],a.slice(0,2),b.slice(0,2),[2.08,lakeDoor],[-10.35,lakeDoor]];
})};
const lakeTower=(()=>{
 const levels=[lakeSteps.top-2*xiyuanStorey,-xiyuanStorey,0];
 // From the gallery the observer looks towards the lake (-Y). The first
 // flight ascends on the masonry side. The second meets the curved glass.
  const back=-16.68,front=-10.35,outer=6.9,far=1.56,near=5.12;
  const mid=-12.68,width=2.04,steps=15;
 const radius=2.26,arcX=front-radius,arcY=radius,paneEnd=2.96;
 const corner=(a,r=radius)=>[arcX+r*Math.sin(a),arcY-r*Math.cos(a)];
  const doors=[9.73],wall=-16.79,doorX=-15.81;
 const edge=y=>survey.A[0]+(survey.B[0]-survey.A[0])*y/survey.B[1];
 const flights=[],turns=[],up=mid-width/2,down=mid+width/2,landing=(near+outer)/2,turnY=1.01;
 for(let i=0;i<2;i++){
   const low=levels[i],high=levels[i+1],turn=(low+high)/2;
   turns.push(turn);
   flights.push({x:up,y:i?near:4.52,run:(i?near:4.52)-far,dir:-1,lo:low,hi:turn},
                {x:down,y:far,run:near-far,dir:1,lo:turn,hi:high});
 }
 // Local coordinates along the sloping end wall and into the terrace.
 const slope=(edge(outer)-edge(upperDoor))/(upperDoor-outer),scale=Math.hypot(slope,1);
 const stage={length:(upperDoor-outer)*scale,center:10.44,half:4.57,depth:2.74,
   point:(s,d)=>[edge(outer)+(d-s*slope)/scale,outer+(s+d*slope)/scale],
 };
  return {levels,far,near,mid,width,outer,doors,wall,doorX,edge,flights,turns,back,front,radius,arcX,arcY,paneEnd,corner,steps,up,down,landing,turnY,stage};
})();
const westHall=(()=>{
 const local=(x,y)=>{const [a,b]=lakeFace.local(x,y);return [a,-b]};
 const point=(x,y,h=0)=>lakeFace.point(x,-y,h);
 const outline=xiyuanPlan.map(p=>local(...p));
 const [a,b]=outline[0],[c,d]=outline.at(-1);
 // Only the upper floor turns in from the street. Register the supplied
 // 1278 x 1290 plan on A and B (91 m), retaining the measured street edge.
 const toSite=(u,v)=>[a+.08125*(u-139)-.00197*(v-1184),b-.00197*(u-139)-.08125*(v-1184)];
 const turn=roadWall.local(...toSite(808,427))[0];
 const shoulder=roadWall.point(turn,0).slice(0,2);
 // Fit the little back step inside the roof of level two at E and B.
 const rear=[shoulder,toSite(715,529),toSite(494,541),[10.96,87.54],
    toSite(248,110),[-6.1,90.66],survey.B];
 const ring=[[a+(c-a)*(upperDoor-b)/(d-b),upperDoor],[10,upperDoor],[44.25,30.94],
    stairXY(9.82,-12.46),stairFrame.backLeft,survey.D,outline[12],...rear];
 const lowerRoof=[shoulder,...outline.slice(13),...rear.slice(1,-1).reverse()];
 // Sliding door midway along the slanted wall beside the stair landing.
 // Positive d is on the covered walk. This frame also locates the jambs.
 const sideEntry=(()=>{
   const [[a,b],[c,d]]=ring.slice(2,4),len=Math.hypot(c-a,d-b);
   const ux=(c-a)/len,uy=(d-b)/len,cx=(a+c)*.5,cy=(b+d)*.5,half=1.26;
   const point=(u,v)=>[cx+ux*u+uy*v,cy+uy*u-ux*v];
   const local=(x,y)=>[(x-cx)*ux+(y-cy)*uy,(x-cx)*uy-(y-cy)*ux];
   return {point,local,half,yaw:Math.atan2(-uy,ux)*180/Math.PI};
 })();

 // The three-floor entrance sketch is registered on the glass break and door.
 // +u is right when entering the hall. +h measures distance inside.
 const entryXY=(u,h)=>sideEntry.point(u,-h);
 // The five entry stalls share one diagonal frontage ending at the glass.
 const corner=[38.92,41.28],end=roadWall.point(16.52,-.045).slice(0,2);
 const frontage=Math.hypot(end[0]-corner[0],end[1]-corner[1]);
 const shops=[[0,2.25,'粉面','powder'],[2.25,5.07,'黑金卤肉饭','rice'],[5.07,8.02,'炊班主蒸菜','steam'],
   [8.02,11.17,'第9味大骨汤馄饨','wonton'],[11.17,frontage,'悦轻荷自选轻餐','cold']];
 const hallRoute={corner,end,shops,threshold:entryXY(0,0),approach:entryXY(0,-1.92),
   order:entryXY(7.01,4.78),queue:entryXY(7.01,5.56),
   tea:[[3.23,.24],[3.23,4.78],[9.52,4.78],[9.52,.24]].map(p=>entryXY(...p)),
   walk:[entryXY(0,0),entryXY(0,3.34),entryXY(-.91,6.63),[39.58,39.18],[35,39.18],[27.5,39.18]]};
 // The arched strip follows the glass all the way into the stair wall.
 // Its last edge is shared with the flat roof over the outdoor return.
 const depth=3.99;
 const [su,sv]=stairFrame.local(...sideEntry.point(0,depth));
 const [eu,ev]=stairFrame.local(...sideEntry.point(1,depth));
 const glassSlope=(ev-sv)/(eu-su),sideAt=u=>sv+glassSlope*(u-su);
 const elbow=sideAt(9.82);
 const awning=[[ring[1],[10,upperDoor-3.86]],[ring[2],[45.93,27.12]],
    [ring[3],stairXY(9.82,elbow)]];
 const [postU,postV]=stairFrame.local(...awning[1][1]);
 const deckReturn={width:7.56,front:elbow,back:stairFrame.frontV,counter:-5.31,
    skew:(postV-elbow)/(9.82-postU),point:(s,v)=>stairXY(9.82-s,v)};
 // Looking down the food aisle, s runs left to right, d into the alcove.
 // The right side steps away from the dining room past the last till.
 const diningReturn={width:5.65,mouth:corner[1]-37.18,depth:5.26,bevel:.73,point:(s,d)=>[-8.17-d,37.18+s]};
 const {width:w,depth:h,point:bay}=diningReturn;
 const {width:span,front,skew,back,counter,point:deck}=deckReturn;
 const returns={
   inside:{outline:[bay(0,0),bay(0,h),bay(w,h),bay(w,diningReturn.bevel),bay(w-.62,0),bay(diningReturn.mouth,0)],
     till:bay(diningReturn.mouth,-2.1),
     bench:[bay(.51,.41),bay(.51,h)],door:bay(3.21,h),roast:bay(-1.8,0),noodle:bay(w,2.87)},
   deck:{outline:[deck(0,front),deck(0,back),deck(span,back),deck(span,front+skew*span)],
     bench:[deck(.17,counter),deck(5.44,counter)],exit:deck(0,stairExit),glass:hallRoute.threshold}
 };
 const posts=[];
 for(let i=1;i<awning.length;i++){
   const b=awning[i-1][1],d=awning[i][1],dx=d[0]-b[0],dy=d[1]-b[1],n=Math.ceil(Math.hypot(dx,dy)/1.16);
   for(let j=2;j<n-(i===awning.length-1?1:0);j+=4){
     const x=b[0]+j*dx/n,y=b[1]+j*dy/n;
     posts.push([x,y]);
   }
 }
 const tables=[],columns=[],outside=[],picnic=[],communal=[],seats=[];
 // After the left turn the main aisle faces -X. Keep the frontage to the
 // right, seating to the left and both exterior door cross-aisles free.
 for(let i=0;i<=5;i++){
   const x=1.75+7.48*i;
   for(const y of [32.71,37.72])columns.push([x,y<34?y+Math.max(x-27,0)*.041:y]);
 }
 for(let i=-2;i<18;i++){
   const x=1.75+7.48*(i+.5)/3;
   for(const y of [34.03,36.59]){
     if(Math.abs(x-6.9)<1.54||Math.abs(x-15)<1.14)continue;
     // The last window-side pair reaches the entrance. Stop the other file
     // one setting earlier to preserve the diagonal approach to the counter.
     if(i===17&&y>35)continue;
     tables.push([x,y<35?34.275+.33*Math.min(1,Math.max(0,(x-30)/7)):36.59]);
   }
 }
 function addSet(x,y,length,wallAngle){
   const a=wallAngle+Math.PI/2;
   picnic.push([x,y,length,a]);
 }
 for(const x of [-11.18,-8.69,-6.2,-3.71,-1.22,1.27,3.76,6.25,8.74]){
   for(const y of [11.13,13.91,16.69,19.47,22.25,25.03]){
     if(x<-10&&y<13||x===6.25&&y>22||x===-6.2&&y>22)continue;
     addSet(x,y,1.39,0);
   }
 }
 const angle=Math.atan2(ring[2][1]-ring[1][1],ring[2][0]-ring[1][0]);
 for(const x of [12.81,15.29,17.77,20.25,22.73,25.21,27.69,30.17,32.65,35.13,37.61,40.09,42.57]){
   addSet(x,upperDoor+(x-10)*Math.tan(angle)-1.145,1.37,angle);
 }
 // Tables on the oblique pane finish before the sliding door.
 for(const u of [-4.87,-2.74])addSet(...sideEntry.point(u,.87),1.23,-sideEntry.yaw*Math.PI/180);
  const shelter={rails:[12.6,18.1,23.6],front:7.35,back:28.79};
  for(const y of [9.33,12.86,16.39,19.92,23.45]) {
    const x=shelter.rails[1],length=9.84;
   communal.push([x,y,length]);
   for(let j=-6;j<=6;j++)for(const s of [-1,1]){
     const a=x+j*.752,b=y+s*.877;
     seats.push([a,b,s]);
   }
 }

 // Leave the ring of posts free and keep a clear walk to the side entrance.
  for(const x of [27.84,31.45,35.06])for(const y of [10.2,13.84,17.48])outside.push([x,y]);
  for(const x of [38.96,42.33,45.7,49.02]){
    if(x<44)outside.push([x,14.17]);
    outside.push([x,18.58]);
 }
 const exits=[-5,6.9];
 return {ring,lowerRoof,awning,returns,deckReturn,diningReturn,posts,sideEntry,hallRoute,local,point,tables,columns,outside,picnic,communal,seats,shelter,exits,bearing:0};
})();

const westLake={serviceBay:62,tables:[-8.11,-1.92,.51]};
const westBay=(roadWall.length-12.55)/10;
const westDiningPlan=(()=>{
 const local=(x,y)=>[x-DX,y-DY],point=(x,y,z=0)=>[x+DX,y+DY,z];
 const gate=(u,d)=>local(...xiyuanGate.point(u,d));
 const arc=Array.from({length:41},(_,i)=>local(...westArc.windowPoint(i/40)));
 arc.splice(36,0,local(...westArc.point(westArc.pier,.051)));
 const gateLine=Array.from({length:31},(_,i)=>{
   const u=-9.12+i*.57;
   return local(...streetDoor.point(u));
 });
 const road=(t,d)=>local(...roadWall.point(t,d));
 const back=road(roadWall.length,-2.82),start=road(12.55,-2.82);
  const alcove=-12.36;
  const ring=[local(alcove,lakeGallery.back),local(...westArc.sidePlan.sideEnd),...arc,...gateLine.slice(1),
    local(...stairFrame.backLeft),local(...stairXY(9.82,-12.46)),local(...stairXY(stairFrame.right,-12.46)),
    start,back,local(...xiyuanPlan[13]),local(...xiyuanPlan[14]),local(...xiyuanPlan[15]),
    local(lakeTower.edge(19.56),19.56),local(alcove,19.56)];
 // Register the kiosk end on the first fixed bay beyond the two coolers.
 // Angles are estimates from the floor joints and the annotated overhead view.
 const barEnd=local(...streetDoor.point(7.98,-.088)),retreat=barEnd[1]-29.49;
 const grillEnd=14.16;
 const shopFront=23.34,side=1.6,register={x:shopFront+.08+side*.5,y:29.806,dx:side,dy:.66};
 const end=register.y+register.dy*.5+side+.042,len=end-grillEnd;
 const corner=[26.12,41.65],endX=corner[0];
 const vx=barEnd[0]-endX,vy=barEnd[1]-corner[1],span=Math.hypot(vx,vy);
 const c=vx/span,s=vy/span,shopDeg=-Math.atan2(s,c)*180/Math.PI,scale=span/len;
 const shop=(t,d)=>[endX+c*t*scale-s*d,corner[1]+s*t*scale+c*d];
 const depth=4.03, rear=shop(0,depth),endY=rear[1];
 const {line,windows,bay,lockerStart}=serving;
 const lockerDeg=Math.atan2(lockerStart[1]-endY,rear[0]-lockerStart[0])*180/Math.PI;
 const kitchenY=lockerStart[1]+2.21;
 const stall=[...line,lockerStart,rear,[rear[0],kitchenY],[5.28,kitchenY],[-5.49,36.07],[-19,34.59]];
 // The bank and the pointed stock bay rotate in the same frame as the glass.
 const store=[corner,rear,shop(len-10.12,4.03),shop(len-8.394,2.387),shop(len-5.65,1.86),shop(len-3.45,1.24),barEnd];
 // In the shop frame X is depth, Y runs towards the lockers. The two
 // short runs butt up to the glass-side run without sharing any uprights.
 const shelves=[[23.73,25.115,.52,2.17],[23.73,22.975,.52,2.10],
                [24.524,24.49,1.06,.476],[24.434,22.69,.88,.476]];
 // Loose stock in the taper, continuous with the sales floor. Each
 // footprint is [centre X, centre Y, width, length, layers, package].
 const stock=[
    [23.775,21.49,.55,.66,3,0],[23.775,20.79,.55,.66,5,0],
    [23.77,20.09,.54,.66,4,0],[23.765,19.36,.52,.68,3,2],
    [23.755,18.65,.52,.68,4,2],[23.735,17.95,.49,.65,3,0],
    [23.72,17.25,.46,.65,2,0],[23.699,16.596,.41,.56,3,0],
    [25.097,21.11,.402,.56,3,1],[24.929,20.50,.40,.56,2,1],
    [24.47,19.30,.53,.60,2,0],[24.35,18.63,.51,.65,4,0],
    [24.20,17.94,.398,.64,2,0],[24.166,17.29,.403,.56,3,1],
 ];
  return {entry:(v)=>local(...streetDoor.jamb(streetDoor.directions[0],v-.22)),retreat,ring,gateLine,arc,windows,line,corner,shop,scale,register,shopFront,barEnd,len,grillEnd,depth,endY,lockerStart,shelves,stock,store,stall,bay,point,local,shopDeg,lockerDeg,kitchenY};
})();

// Local grid in the second-floor room. Photo estimates; only the three
// survey lines above are fixed by map readings. A module has four seats.
const diningFit=(()=>{
  const door=westDiningPlan.entry(.22),main=westArc.aisleY-DY,cross=1.75;
  const module=1.28,rowStep=2.5,aisle=3.12,crossWidth=3.06,soffit=5.71;
  const front=westDiningPlan.windows[0].y-soffit;
  const piers=[-22,-12,-2,8,18,28].map(x=>[x,front+.23]);
  for(const x of [-12,-2,8,18,28])piers.push([x,12.98]);
  return {door,main,cross,module,rowStep,aisle,crossWidth,soffit,piers,front};
})();
