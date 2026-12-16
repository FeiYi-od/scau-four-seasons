// SPDX-License-Identifier: MIT
async()=>{
 // Measure occupancy every 10 cm separately from the physical wheel sweep.
 // Keep seeded parked vehicles in the scene for all the through routes.
 const q=__deck(), {land}=q.renderer, rad=Math.PI/180;
 q.flowState(false);
 const exclusions={};
 for(const [label,x,y] of [['Library',-496.72,19.12],['Gym',158.21,-551.22],['Lab',715.86,-521.73],['Hongze',-772.26,-196.25],['Ningyin',-577.54,339.02],['West Lake',-1229.32,344.38],['Qilin W1',463,191],['Qilin W2',463,199],['Qilin E1',647,244],['Qilin E2',647,252]])exclusions[label]=!q.rideClear(x,y,land);
 const clear=(x,y)=>q.rideClear(x,y,land),elev=(x,y)=>q.rideSurface(x,y,land);
 function ride(name,[x,y,yaw],target,bridge=true,model='blue',live=null){
   const c=live??{...q.cycle,model,wide:false,spot:[x,y,yaw],x,y,yaw,steer:0,total:0,speed:0,drag:0,lean:0,spin:0,headPitch:0,tilt:0,lift:undefined,pitch:undefined,trail:[[x,y]],dip:0,block:false};
   const sn=Math.sin(yaw*rad),cs=Math.cos(yaw*rad);
   let error=0,maxStep=0,prev=elev(x,y),hurdles=0,blocked=false,where=[],pos=0,peak=0,heights=[];
   for(let u=0;u<=target*10;u++){
    const a=x+sn*u/10,b=y+cs*u/10,z=elev(a,b),deck=q.grade.zijing?.(a,b);
    if(deck!=null)error=Math.max(error,Math.abs(deck-z));
    if(Math.abs(prev-z)>maxStep){maxStep=Math.abs(prev-z);pos=+a.toFixed(2)}
    if(u%100===0)heights.push(+z.toFixed(3));
    prev=z;
    if(!clear(a,b)){
     if(!blocked){hurdles++;where.push([+a.toFixed(2),+b.toFixed(2)])}
     blocked=true
    }else blocked=false;
   }
   q.keys.clear();q.keys.add('w');
   q.setBikeView(c,1);
   for(let k=0;k<120*160;k++){
    q.integrateRide(c,1/120);
    if(k%4===0){q.setBikeView(c,1/30);peak=Math.max(peak,Math.abs(c.pitch))}
    if(c.block||c.total>=target)break;
   }
   q.keys.clear();
   return {name,model,bridge,hurdles,where,distance:+c.total.toFixed(2),target,block:c.block,stop:[+c.x.toFixed(2),+c.y.toFixed(2)],maxStep:+maxStep.toFixed(4),pos,peak:+peak.toFixed(3),heights,error};
 }
 const rides=[],rails=[];
 for(const [name,x0,y0,slope] of [['南幅',311.48,-487.355,3.566/243.518],['北幅',310.948,-480.489,2.282/244.603]]){
  const cy=x=>y0+(x-x0)*slope;
  for(const dir of [1,-1]){
   const x=dir>0?290:580;
   for(const offset of [0,-1.5,1.5])rides.push(ride(name+(dir>0?'东行':'西行')+offset+'m',[x,cy(x)+offset,dir*90-Math.atan(slope)/rad],290,true,offset===0?'blue':'yellow'));
   rails.push(ride(name+'护栏'+dir,[430,cy(430),dir>0?0:180],10).distance);
  }
 }
 for(const [label,dist] of [['紫荆桥',180],['行政楼',75],['西南门',55],['综合体育馆',140],['教三',85],['启林北',90]]){
  const p=q.roadSpawns.find(r=>r[0]===label);
  rides.push(ride(label,p[2],dist,label==='紫荆桥'));
 }
 const approaches=[];
 // Pure pursuit at 3.8 m. Only change throttle and steering after spawning.
 function follow(name,way){
    const [x,y]=way[0],yaw=Math.atan2(way[1][0]-x,way[1][1]-y)/rad;
    const c={...q.cycle,model:'blue',wide:false,spot:[x,y,yaw],x,y,yaw,steer:0,total:0,speed:0,drag:0,lean:0,spin:0,headPitch:0,tilt:0,lift:undefined,pitch:undefined,trail:[[x,y]],dip:0,block:false};
    const coords=[];
    for(let j=0;j<way.length-1;j++){
      const [u,v]=way[j],[a,b]=way[j+1],len=Math.hypot(u-a,v-b),n=Math.ceil(len/.2);
      for(let k=0;k<n;k++)coords.push([u+(a-u)*k/n,v+(b-v)*k/n]);
    }
    const [a,b]=way.at(-1);
    q.keys.clear();q.keys.add('w');q.setBikeView(c,1);
    let j=0,peak=0;
    for(let k=0;k<120*300;k++){
      while(j<coords.length&&Math.hypot(coords[j][0]-c.x,coords[j][1]-c.y)<3.8)j++;
      const [tx,ty]=coords[j]||[a,b],delta=Math.atan2(tx-c.x,ty-c.y)-c.yaw*rad;
      const desired=Math.atan2(2*c.axles*Math.sin(delta),3.8);
      c.drag=desired*(1+Math.abs(c.speed)*.195)/.575;
      q.integrateRide(c,1/120);
      if(k%4===0){q.setBikeView(c,1/30);peak=Math.max(peak,Math.abs(c.pitch))}
      if(c.block||Math.hypot(c.x-a,c.y-b)<.4)break;
    }
    q.keys.clear();
    approaches.push({name,distance:+c.total.toFixed(2),stop:[+c.x.toFixed(2),+c.y.toFixed(2)],peak:+peak.toFixed(3),success:!c.block&&Math.hypot(c.x-a,c.y-b)<.4});
 }
 const south=[[-127.16,-484.21],[311.48,-487.355],[554.998,-483.789],[817.428,-483.867]];
 const north=[[817.244,-477.1],[555.551,-478.207],[310.948,-480.489],[-126.935,-475.981]];
 follow('华农紫荆路全程东行',south); follow('华农紫荆路全程西行',north);
 follow('东桥头往南支路',[[530,-484.15],[619.16,-483.81],[620.23,-612.6]]);
 follow('东南支路往西过桥',[[620.23,-612.6],[619.11,-477.93],...north.slice(1,3),[280,-480.17]]);
 follow('西南支路往东过桥',[[313.39,-512.35],[309.2,-487.32],south[2],[620,-483.81]]);
 follow('西桥头往南支路',[[389,-479.76],[309,-480.49],[309,-490.5],[313.39,-512.35]]);
 follow('西桥头北侧支路',[[356.69,-456.72],[169.47,-454.34]]);
 const tunnel=[[436.081,186.525],[472.832,198.198],[503.941,219.518],[544.492,244.89],[556.585,248.877],[685.036,247.493],[760.74,246.685]];
 follow('启林联系通道东行',tunnel);follow('启林联系通道西行',tunnel.slice().reverse());
 // Use the actual bike created by #zijing, including the browser-selected
 // spawn, yaw and camera offset. Apply W only, with no steering or reset.
 if(q.cycle.label==='紫荆桥西'){
   const c=q.cycle,spawn=[c.x,c.y,c.yaw];
   const route=ride('#zijing 西桥头直行东岸',spawn,290,true,c.model,c);
   rides.push({...route,spawn});
 }
 // Exercise the real walking and boarding code after the road sweeps.
 const unit=q.parkedBikes.find(b=>b.key==='s01');
 q.selectRig(1);const beside=q.beside(unit);
 const closest=q.closestBike()?.key;
 await q.boardNear();
 const active=__deck().cycle;
 const discovery={parked:[unit.x,unit.y,unit.yaw],closest,beside,key:active?.key};
 if(active){
   q.keys.clear();q.keys.add('w');
   for(let k=0;k<120*20;k++){
     q.integrateRide(active,1/120);
     if(k%4===0)q.setBikeView(active,1/30);
     if(active.block||active.total>=16)break;
   }
   discovery.travel=+active.total.toFixed(2);q.keys.clear();
 }
 return {exclusions,rides,rails,discovery,approaches,start:{which:q.cycle.which,expected:q.initialRide(),label:q.cycle.label}};
}
