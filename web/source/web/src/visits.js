// SPDX-License-Identifier: MIT
// Eye / aim pairs in the same world as the scooter and the Blender assemblies.
// A visit is separate from the 32 archived frames, which keep their own season.
const visits=[
 [0,'扬子江路 · 教二',[-1187,206,42],[-1187,166,20],[-1179,184.6,13.28],[-1196,182,13.05]],
 [1,'稻香园', [1214,609,9],[1217,642,4],[1218.73,624.2,.13],[1217.8,641,2.63]],
 [9,'第三教学楼',[-640,179,56],[-684.6,89,22],[-685,133,14],[-685,99,22]],
 [10,'绿榕园',[-400,-67,36],[-354.6,-129.7,14],[-383,-89,11],[-366,-107,17]],
 [11,'三角市',[-383,-108,38],[-320.8,-65.4,19],[-354.68,-83.57,13.05],[-337,-73,17]],
 [12,'数信学院',[-737.6,381.7,53.1],[-714.5,393.6,30.5],[-650.4,395.8,20.3],[-693.3,415.1,38.6]],
 [13,'第五教学楼',[801,233,63],[721,365,16],[754,264,6],[717,300,20]],
 [14,'芷园',[683,-452,47],[759,-429,8],[740.1,-431.1,1.7],[755.2,-428.3,9.3]],
 [15,'泰山九栋',[884,-551,49],[913,-462,13],[903.3,-480.3,4.9],[912.3,-467.5,5.7]],
 [16,'泰山钟楼',[602,-611,44],[677.6,-552,30],[658,-564,43],[677.6,-552,41.5]],
 [16,'教四东圆厅',[845.1,-584.8,45.4],[767.1,-584.4,14.6],[816,-588,20],[778,-586,17]],
 [16,'东区实验楼',[829.3,-584.2,30.7],[749.2,-535,20.5],[773.6,-560.2,11.9],[770.3,-546.2,15.8]]
];
let visit=null;
function visitCamera(v){
 const i=inStudy?4:2,eye=v[i],target=v[i+1],dir=subtract(target,eye),dist=Math.hypot(...dir);
 return [...target,dist,Math.atan2(dir[0],dir[1])/rad,-Math.asin(dir[2]/dist)/rad]
}
async function loadVisit(v){
 dialog.close();if(!mode)await toggle(true);if(!mode)return;
 stopAuto();resetRig();visit=v;station=rideStops[v[0]][1];inStudy=false;
 caption();travel(visitCamera(v),true)
}
function rideView(c){
 const a=c.yaw*rad,front=u=>[c.x+Math.sin(a)*u,c.y+Math.cos(a)*u];
 const behind=front(-9),z=rideSurface(...behind,renderer.land);
 const spot=[c.which,c.label,[...behind,Math.max(c.lift,z)+7],[...front(5),c.lift+1.8],
 [...front(0),c.lift+1.65],[...front(14),c.lift+1.65]];
 spot.parking=[c.x,c.y,c.yaw];return spot
}
function addVisits(container){
 for(const v of [...visits].sort((a,b)=>Number(!!b.landmark)-Number(!!a.landmark))){
   let b=document.createElement('button');b.textContent=v[1];b.onclick=()=>v.landmark?goToLandmark(v.landmark):loadVisit(v);
   if(v.landmark)b.dataset.landmark=v.landmark;
   b.dataset.visit=visits.indexOf(v);container.append(b)
 }
}
