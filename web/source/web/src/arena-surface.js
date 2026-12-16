// SPDX-License-Identifier: MIT
// Arena surface: binds the gym's WalkMap to the campus walker as an alternative
// world. Plain script: the page concatenates sources into one function scope.
// Coordinates are campus metres (east, north, altitude); gym floor heights are
// the WalkMap's own values so stairs, doors, margins and equipment match the
// gym client. The page calls load(model) once the indoor JSON is available.
function createArenaSurface(WalkMap){
 const DOOR_X=146.5,DOOR_HALF=1.75;
 // The campus facade is a continuous wall at y≈-514; the arcade columns stand
 // at y≈-511. Its collision radius reaches about 0.35 m in front of the wall,
 // so the doorway starts just north of the facade plane. The 3.5 m lobby door
 // is centred on x=146.5 at y≈-516, so the adapter opens only that width.
 const FACADE_Y=-513.7,DOOR_Y=-516;
 const EXIT_X=146.5,EXIT_Y=-512.7,EXIT_YAW=0; // north (+y) faces the campus
 let model=null,map=null,on=false,floor=null,spot=null,exitY=DOOR_Y;
 function load(next){
  model=next||null;map=model?new WalkMap(model):null;on=false;floor=null;spot=null;exitY=DOOR_Y;
  if(map&&model.route&&model.route.entry){
   const entry=model.route.entry;
   // The lobby's north door is the northernmost walkable surface at the door.
   for(let y=DOOR_Y-2;y<=DOOR_Y+1.5;y+=.01)if(map.at(DOOR_X,y,entry[2]))exitY=y;
  }
  return api
 }
 function inside(x,y){return Math.abs(x-DOOR_X)<=DOOR_HALF&&y<=FACADE_Y}
 function atExit(x,y){return on&&Math.abs(x-DOOR_X)<=DOOR_HALF&&y>=exitY}
 function ground(x,y,z){
  if(!map)return null;
  const hit=map.at(x,y,z);
  return hit?hit.p[2]:null
 }
 function solid(x,y,z,dx,dy){
  if(!map)return true;
  return !map.at(x,y,z)
 }
 // Switch to the gym world on the lobby floor. The walker arrives with the
 // campus altitude, so fall back to the door's survey height there.
 function enter(x,y,z){
  if(!map)return null;
  let hit=map.at(x,y,z);
  if(!hit&&model.route&&model.route.entry)hit=map.at(x,y,model.route.entry[2]);
  if(!hit)return null;
  on=true;floor=hit.p[2];spot=[x,y,floor];
  return floor
 }
 // Switch back to the campus world. Returns [x,y,yaw]: the campus side of the
 // door, facing north.
 function leave(){
  on=false;floor=null;spot=[EXIT_X,EXIT_Y];
  return [EXIT_X,EXIT_Y,EXIT_YAW]
 }
 const api={
  load,inside,atExit,ground,solid,enter,leave,
  get active(){return on},
  get ready(){return !!map},
  get map(){return map},
  get height(){return floor},
  get pose(){return spot?spot.slice():null},
  get exit(){return [EXIT_X,EXIT_Y,EXIT_YAW]}
 };
 return api
}
const arenaSurface=createArenaSurface(WalkMap);
// Load the gym model in the background through the same verified pack the gym
// client uses; the facade stays closed until the map is ready.
if(typeof wushanNet!=='undefined'&&wushanNet&&!arenaSurface.ready){
 wushanNet.read('arenaIndoor').then(async buffer=>{
  let bytes=new Uint8Array(buffer);
  if(bytes[0]===0x1f&&bytes[1]===0x8b)
   bytes=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const decoded=typeof bytes==='string'?bytes:new TextDecoder().decode(bytes);
  arenaSurface.load(JSON.parse(decoded));
 }).catch(()=>{});
}
