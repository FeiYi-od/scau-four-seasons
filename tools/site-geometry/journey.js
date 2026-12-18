// SPDX-License-Identifier: MIT
// Local QA only. browser.py inserts this into an in-memory copy of the page.
// All dismounts, teleports, collisions and stair steps use the shipped functions.
window.campusJourney={
 state(){
   const [x,y,z]=eyeAt();
   return {rig,season,minutes,feet:[x,y,z-1.65],yaw:view[4],inside:arenaSurface.active,
     bike:cycle&&{key:cycle.key,model:cycle.model,total:cycle.total,lamp:cycle.lamp,
       trail:cycle.trail.length,position:[cycle.x,cycle.y,cycle.yaw]},
     title:$('title').textContent,hash:location.hash};
 },
 forward(distance){translate(distance,0);request();return this.state()},
 interrupt(){
   const z=eyeAt()[2];
   startJump();
   if(!leap)throw Error('Jump not started');
   leap.z+=.52;
   const p=eyeAt();p[2]+=.52;aim(p,view[4],view[5]);
   releaseMotion();
   if(leap||Math.abs(z-eyeAt()[2])>.002)throw Error('Landing lost its floor');
 },
 routes({id,routes}){
   const site=buildings.sites.find(s=>s.id===id),runs=[];
   for(const route of routes)for(const dir of [1,-1]){
     const ps=route.points.map(site.world);if(dir<0)ps.reverse();
     releaseMotion();stopAuto();cancel();if(arenaSurface.active)arenaSurface.leave();
     leaveRide();rig=1;showRig();
     aim([ps[0][0],ps[0][1],ps[0][2]+1.65],0,0);
     let n=0,max=0;
     for(let k=1;k<ps.length;k++){
       const a=ps[k-1],b=ps[k],steps=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/.121)||1;
       for(let j=1;j<=steps;j++){
         const p=a.map((v,i)=>v+(b[i]-v)*j/steps),before=eyeAt();
         translate(p[1]-before[1],p[0]-before[0]);
         const q=eyeAt();max=Math.max(max,Math.abs(before[2]-q[2]));
         if(Math.hypot(p[0]-q[0],p[1]-q[1])>.02||Math.abs(p[2]-q[2]+1.65)>.24)
           throw Error(JSON.stringify({id,route:route.id,dir,k,j,n,p,q}));
         n++;
       }
     }
     if(ps.at(-1)[2]>ps[0][2]+1)this.interrupt();
     runs.push({route:route.id,dir,n,max});
   }
   request();return runs;
 },
};
