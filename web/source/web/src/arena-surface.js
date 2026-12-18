// SPDX-License-Identifier: MIT
// Arena surface: binds the gym's WalkMap to the campus walker as an alternative
// world. Plain script: the page concatenates sources into one function scope.
// Coordinates are campus metres (east, north, altitude). The gym model counts
// heights from its own ground floor, so every height the page uses is lifted
// by the campus terrain height at the north door: the walker, the engine layer
// and the gym lights then share one datum. The page calls load(model) once the
// indoor JSON is available.
function createArenaSurface(WalkMap){
 const DOOR_X=146.5,DOOR_HALF=1.75;
 // The campus porch has no steps in the model: its edge is a continuous low
 // wall at y≈-511.4 and the facade is a wall at y≈-514. The doorway crosses
 // both, so the corridor starts where the walker's collision circle meets the
 // low wall (y≈-510.9). The 3.5 m lobby door is centred on x=146.5 at y≈-516.
 const PORCH_Y=-510.75,FACADE_Y=-513.7,DOOR_Y=-516;
 const EXIT_X=146.5,EXIT_Y=-512.7,EXIT_YAW=0; // north (+y) faces the campus
 let model=null,map=null,on=false,floor=null,spot=null,exitY=DOOR_Y,lift=null;
 function load(next){
  model=next||null;map=model?new WalkMap(model):null;on=false;floor=null;spot=null;exitY=DOOR_Y;lift=null;
  if(map&&model.route&&model.route.entry){
   const entry=model.route.entry;
   // The lobby's north door is the northernmost walkable surface at the door.
   for(let y=DOOR_Y-2;y<=DOOR_Y+1.5;y+=.01)if(map.at(DOOR_X,y,entry[2]))exitY=y;
  }
  return api
 }
 // Campus datum minus the gym's own. The terrain is there once the world is
 // open, so the lift is measured at the door the first time the walker needs it.
 function datum(){
  if(lift==null&&typeof renderer!=='undefined'&&renderer&&model&&model.route&&model.route.entry){
   lift=rideSurface(EXIT_X,EXIT_Y,renderer.land)-model.route.entry[2];
   if(renderer.lift!=null)renderer.lift=lift;
   if(renderer.gymFloor!=null)renderer.gymFloor=model.route.entry[2]+lift
  }
  return lift||0
 }
 // Match the indoor map's .255 m clearance. Never override campus
 // collisions along the entire north-south line beyond this vestibule.
 function inside(x,y){return Math.abs(x-DOOR_X)<=DOOR_HALF-.255&&y<=PORCH_Y&&y>=DOOR_Y-1.5}
 // Under the building: in the doorway beyond the facade, or anywhere on the map.
 function covered(x,y){return on||inside(x,y)&&y<=FACADE_Y}
 // The engine draws the gym layer, and cuts the doorway through the campus
 // facade, from a few metres out on the lawn so the door reads as a door.
 function shown(x,y){return on||inside(x,y)||Math.abs(x-DOOR_X)<=18&&y<=-487&&y>=-516.5}
 // How far the camera has gone in: 0 on the porch, 1 past the facade.
 function mix(x,y){return on?1:inside(x,y)?Math.min(1,Math.max(0,(EXIT_Y-y)/(EXIT_Y-FACADE_Y+.8))):0}
 // What the engine should do for a camera at campus eye position [x,y,z]:
 // 0 outside, 1 at the doorway, 2 inside the building, 3 inside and below
 // the campus terrain (the basement, where no terrain may be drawn).
 function camera(x,y,z){
  if(!shown(x,y))return 0;
  if(!covered(x,y))return 1;
  return on&&typeof renderer!=='undefined'&&renderer&&z<rideSurface(x,y,renderer.land)-.5?3:2
 }
 function atExit(x,y){return on&&Math.abs(x-DOOR_X)<=DOOR_HALF&&y>=exitY}
 function ground(x,y,z){
  if(!map)return null;
  const d=datum(),hit=map.at(x,y,z-d);
  return hit?hit.p[2]+d:null
 }
 function solid(x,y,z,dx,dy){
  if(!map)return true;
  return !map.at(x,y,z-datum())
 }
 // Switch to the gym world on the lobby floor. The walker arrives with the
 // campus altitude, so fall back to the door's survey height there.
 function enter(x,y,z){
  if(!map)return null;
  const d=datum();
  let hit=map.at(x,y,z-d);
  if(!hit&&model.route&&model.route.entry)hit=map.at(x,y,model.route.entry[2]);
  if(!hit)return null;
  on=true;floor=hit.p[2]+d;spot=[x,y,floor];
  return floor
 }
 // Put the walker on the gym map at a model position [x, y, z] in the gym's
 // own coordinates. Returns the campus floor height, or null when it is not
 // walkable there.
 function place(p){
  if(!map)return null;
  const hit=map.at(p[0],p[1],p[2]);
  if(!hit)return null;
  const d=datum();
  on=true;floor=hit.p[2]+d;spot=[p[0],p[1],floor];
  return floor
 }
 // Switch back to the campus world. Returns [x,y,yaw]: the campus side of the
 // door, facing north.
 function leave(){
  on=false;floor=null;spot=[EXIT_X,EXIT_Y];
  return [EXIT_X,EXIT_Y,EXIT_YAW]
 }
 // The room under a campus position [x,y,z], or null.
 function room(x,y,z){
  if(!map)return null;
  const hit=map.at(x,y,z-datum());
  if(!hit||!hit.q.room)return null;
  return hit.q.room
 }
 // Every destination with its name and target in campus coordinates.
 function rooms(){
  if(!model||!model.rooms)return [];
  const d=datum();
  return Object.entries(model.rooms).map(([id,r])=>({id,name:r.name,target:[r.target[0],r.target[1],r.target[2]+d]}))
 }
 // Plan a walk between two campus positions [x,y,z]; the waypoints come back
 // in campus coordinates too.
 function route(from,to){
  if(!map)return [];
  const d=datum();
  return map.path([from[0],from[1],from[2]-d],[to[0],to[1],to[2]-d]).map(p=>[p[0],p[1],p[2]+d])
 }
 const api={
  load,inside,covered,shown,mix,camera,atExit,ground,solid,enter,place,leave,room,rooms,route,
  get active(){return on},
  get ready(){return !!map},
  get map(){return map},
  get height(){return floor},
  get lift(){return datum()},
  get pose(){return spot?spot.slice():null},
  get exit(){return [EXIT_X,EXIT_Y,EXIT_YAW]},
  // The lobby's north door on the gym map, in campus coordinates: the goal
  // of the tour's "out through the north door" destination.
  get entry(){
   const e=model&&model.route&&model.route.entry;
   return e?[e[0],e[1],e[2]+datum()]:null
  }
 };
 return api
}
const arenaSurface=createArenaSurface(WalkMap);
// Load the gym model in the background through the same verified pack the gym
// client uses; the facade stays closed until the map is ready.
let doorLoad=null,doorRetryAt=0;
function prepareArena(){
 if(arenaSurface.ready||doorLoad||performance.now()<doorRetryAt)return;
 doorLoad=wushanNet.read('arenaIndoor').then(async buffer=>{
  let bytes=new Uint8Array(buffer);
  if(bytes[0]===0x1f&&bytes[1]===0x8b)
   bytes=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const decoded=typeof bytes==='string'?bytes:new TextDecoder().decode(bytes);
  arenaSurface.load(JSON.parse(decoded));
  if(typeof request==='function'&&typeof renderer!=='undefined'&&renderer)request();
 }).catch(error=>{
  doorRetryAt=performance.now()+5000;
  console.warn('体育馆地面暂未载入',error);
 }).finally(()=>{doorLoad=null});
}
if(typeof wushanNet!=='undefined'&&wushanNet)prepareArena();
// Shared stepper for the campus arena tour: walks a planned route [x,y,z] at a
// steady pace and turns toward each waypoint at a bounded rate. It only
// decides this frame's displacement and facing; the page applies them through
// the normal walker translate() (real collision), the Node walk check through
// moveWalker(). No DOM and no walker state live here.
function createArenaGuide(path,options){
 const points=(path||[]).map(p=>[p[0],p[1],p[2]]);
 const speed=options&&options.speed>0?options.speed:5.76;
 const turn=options&&options.turn>0?options.turn:5.8*180/Math.PI;
 const wrap=d=>((d+180)%360+360)%360-180;
 let next=points.length>1?1:points.length;
 const guide={
  get path(){return points.map(p=>p.slice())},
  get index(){return next},
  get done(){return next>=points.length},
  remaining(pos){
   const out=[];
   if(pos)out.push([pos[0],pos[1],pos[2]]);
   for(let i=next;i<points.length;i++)out.push(points[i].slice());
   return out
  },
  step(pos,yaw,dt){
   if(next>=points.length)return {dx:0,dy:0,yaw:wrap(yaw),arrived:true,distance:0};
   const h=Math.max(0,Math.min(dt||0,.25));
   let budget=speed*h,px=pos[0],py=pos[1],dx=0,dy=0,heading=null;
   while(next<points.length){
    const to=points[next],ux=to[0]-px,uy=to[1]-py,d=Math.hypot(ux,uy);
    if(d<.028){next++;continue}
    heading=Math.atan2(ux,uy)*180/Math.PI;
    if(budget<=0)break;
    if(d-budget<.028){
     // Land on the waypoint exactly, then spend what is left on the next leg.
     px=to[0];py=to[1];dx+=ux;dy+=uy;budget-=d;next++;continue
    }
    const k=budget/d,uxK=ux*k,uyK=uy*k;
    px+=uxK;py+=uyK;dx+=uxK;dy+=uyK;budget=0;break
   }
   const arrived=next>=points.length;
   if(heading==null)heading=yaw;
   const delta=wrap(heading-yaw),limit=turn*h;
   const out=wrap(yaw+Math.max(-limit,Math.min(limit,delta)));
   return {dx,dy,yaw:out,arrived,distance:Math.hypot(dx,dy)}
  }
 };
 return guide
}
