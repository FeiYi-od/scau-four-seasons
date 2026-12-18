// SPDX-License-Identifier: MIT
// Model geometry is shared. Ownership, speed capability and plates belong to each unit.
const discoveries=finds.types;
const byUnit=new Map(finds.units.map(v=>[v.key,v]));
const canShift=c=>!!byUnit.get(c?.key)?.fast;
const models=new Map([...customize.bikes,...discoveries].map(b=>[b.id,b]));
const parkedBikes=[],borrowed=new Set();
let fleetRevision=0,selected='blue',boarding=false,nearbyId=null;
const stock=Object.entries(parkedStock).map(([code,v])=>{
 const [x,y,yaw]=v.pose;
 return {key:'stock'+code,model:v.kind,x,y,yaw,stock:v}
});
// Index the baked racks once. Only the handful of neighbouring racks are picked.
const racks=new Map();
const rackCell=(x,y)=>Math.floor(x/8)*2048+Math.floor(y/8);
for(const b of stock){
 const key=rackCell(b.x,b.y);
 if(!racks.has(key))racks.set(key,[]);
 racks.get(key).push(b);
}
function park(b){
 b.lean=b.steer=b.speed=b.look=b.headPitch=b.dip=0;b.pose=1;
 b.pitch=b.lift=undefined;
 setBikeView(b,1,true);parkedBikes.push(b);fleetRevision++;
}
function takeOut(key){
 const i=parkedBikes.findIndex(b=>b.key===key);
 if(i!==-1){parkedBikes.splice(i,1);fleetRevision++}
}
function seedFleet(){
 for(const spec of finds.units){
  const [label,st,[x,y,yaw]]=rideStops[spec.stop];
  const a=yaw*rad,s=Math.sin(a),c=Math.cos(a);
  // Keep a clear way off the stand. A tyre-sized test alone can land on
  // steps or leave a lamp facing a kerb. Search in road coordinates.
  let spot=null;
  candidates:for(const along of [spec.dist,spec.dist-2,spec.dist+2,5,3]){
   for(const side of [spec.side,spec.side*.71,-spec.side*.8,spec.side*.4,0]){
    const heading=yaw+(side>0?-7:7);
    const px=x+side*c+along*s,py=y-side*s+along*c;
    const dx=Math.sin(heading*rad),dy=Math.cos(heading*rad);
    let free=true,prev;
    for(let i=-3;i<36;i++){
     const u=px+i*.22*dx,v=py+i*.22*dy,z=rideSurface(u,v,renderer.land);
     if(!rideClear(u,v,renderer.land)||!clearOfParked(u,v,.6)||
        (prev!==undefined&&Math.abs(z-prev)>.14)){free=false;break}
     prev=z;
    }
    if(free){spot=[px,py,heading];break candidates}
   }
  }
  if(!spot)spot=bikespot([x+spec.dist*s,y+spec.dist*c,yaw]);
  if(!spot)continue;
  park({key:spec.key,model:spec.model,label,st,which:spec.stop,x:spot[0],y:spot[1],yaw:spot[2],phase:0,spot});
 }
}
function closestBike(){
 // Inside the gym the walker is on the venue's own map: a bike parked by the
 // north door must not pull the walker back out through it.
 if(!renderer||!mode||rig!==1||arenaSurface.active)return null;
 const [x,y,z]=eyeAt(),a=view[4]*rad;
 let best=null,score=Infinity;
 function test(b){
  const dx=b.x-x,dy=b.y-y,d2=dx*dx+dy*dy;
  if(d2>3.15*3.15||borrowed.has(b.key)&&b.stock)return;
  const h=b.lift??rideSurface(b.x,b.y,renderer.land);
  if(Math.abs(h+1.65-z)>1.45)return;
  const ahead=dx*Math.sin(a)+dy*Math.cos(a);
  if(ahead<-.22)return;
  // Prefer the saddle under the crosshair, not a closer vehicle at the edge.
  const pitch=view[5]*rad;
  const side=dx*Math.cos(a)-dy*Math.sin(a);
  const vertical=(h+.59-z)*Math.cos(pitch)+ahead*Math.sin(pitch);
  const value=Math.hypot(side,vertical)+Math.sqrt(d2)*.15+Math.max(0,-ahead);
  if(value<score){score=value;best=b}
 }
 parkedBikes.forEach(test);
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)racks.get(rackCell(x+8*i,y+8*j))?.forEach(test);
 return best;
}
function updateWalk(){
 const walk=mode&&rig===1&&!cycle;

 const near=walk?closestBike():null;
 const id=near?.key??(walk?'onfoot':'');
 if(nearbyId===id)return;
 nearbyId=id;
 $('boost').hidden=!canShift(cycle);
 if(walk)$('ridePanel').setAttribute('aria-label','步行中');
 $('stick').setAttribute('aria-label',walk?'步行摇杆，上推前进，下拉后退，左右横移':'骑行摇杆，上推前进，下拉倒车，左右转向');
 document.body.classList.toggle('onFoot',walk);
 if(walk)$('ridePanel').hidden=false;
 else if(!cycle)$('ridePanel').hidden=true;
 const text=near?'骑上'+models.get(near.model).name:walk?'召车':'骑车';
 $('rideText').textContent=text;
 $('ride').setAttribute('aria-keyshortcuts',near?'F':walk?'G':'4');
 $('ride').title=near?'骑上'+models.get(near.model).name+'（F）':walk?'把'+models.get(selected).name+'召到面前（G）':'骑车（4）';
 $('board').hidden=!near;
 if(near)$('board').append($('ride'));else $('rigs').append($('ride'));
 $('summon').hidden=!walk;
 $('summon').title='召唤'+models.get(selected).name+'（G）';
}
function beside(b){
 const a=b.yaw*rad,s=Math.sin(a),c=Math.cos(a);
 const z=rideSurface(b.x,b.y,renderer.land);
 // At a walking entrance, step through in the direction of travel. Check
 // the entire segment, including the parked vehicle and the new threshold.
 if(buildings.rideHeight(b.x,b.y)!=null){
   let floor=z;
   for(let i=1;i<=14;i++){
     const x=b.x+i*.12*s,y=b.y+i*.12*c;
     const h=buildings.step(x,y,floor,rideSurface(x,y,renderer.land));
     if(typeof h!=='number'||Math.abs(h-floor)>.14||!clearOfParked(x,y,.39,b.key))break;
     floor=h;
     if(i===14&&buildings.rideHeight(x,y)==null){
       aim([x,y,h+1.65],b.yaw,0);return true
     }
   }
 }
 // At the four surveyed stops dismount facing the open door. A player
 // parking elsewhere still steps to the side and looks back at the bike.
 const stop=customize.landmarks[b.which-firstLandmark];
 if(stop?.site&&Math.hypot(b.x-stop.position[0],b.y-stop.position[1])<.35){
   const yaw=stop.position[2],dir=yaw*rad;
   const x=b.x+1.95*Math.sin(dir),y=b.y+1.95*Math.cos(dir);
   const floor=rideSurface(x,y,renderer.land);
   if(Math.abs(z-floor)<.32&&rideClear(x,y,renderer.land)&&clearOfParked(x,y,.39)
      &&!buildings.across(x,y,floor,b,z)){
     aim([x,y,floor+1.65],yaw,0);return true
   }
 }
 for(const radius of (innerWidth<innerHeight?[2.65,2.43,2.1,1.6,1.15]:[2.18,1.8,1.15,2.5,.91])){
  for(const delta of [-1.92,1.92,-1.42,1.42,-2.58,2.58,Math.PI,0]){
   const x=b.x+radius*Math.sin(a+delta),y=b.y+radius*Math.cos(a+delta);
   if(!rideClear(x,y,renderer.land)||!clearOfParked(x,y,.39))continue;
   const floor=rideSurface(x,y,renderer.land);
   if(Math.abs(z-floor)>.8)continue;
   if(typeof buildings!=='undefined'&&buildings?.across(x,y,floor,b,z))continue;
   aim([x,y,floor+1.65],Math.atan2(b.x-x,b.y-y)/rad,Math.atan2(floor-z+1.06,radius)/rad);return true
  }
 }
 return false;
}
function clearOfParked(x,y,r=.44,except=null){
 for(const b of parkedBikes){
  if(b.key===except||Math.abs(b.x-x)>1.45||Math.abs(b.y-y)>1.45)continue;
  const dx=x-b.x,dy=y-b.y,s=Math.sin(b.yaw*rad),c=Math.cos(b.yaw*rad);
  const along=clamp(dx*s+dy*c,-.53,.51);
  if((dx-s*along)**2+(dy-c*along)**2<r*r)return false;
 }
 return true;
}
function recall(){
 if(!renderer||!mode)return;
 if(cycle){toast('先按 F 下车，再召车');return}
 if(rig!==1){toast('切到步行后可以召车');return}
 if(arenaSurface.active){toast('馆内不能召车，步行到竞赛馆北门出馆后再试');return}
 const [x,y,z]=eyeAt(),a=view[4]*rad;
 const key='home-'+selected;
 for(const r of [2.1,1.68,2.55])for(const d of [0,-.45,.45,-1,1,-1.6,1.6,Math.PI]){
  const bx=x+r*Math.sin(a+d),by=y+r*Math.cos(a+d),yaw=view[4]+d/rad+74;
  if(Math.abs(rideSurface(bx,by,renderer.land)+1.65-z)>.65)continue;
  if(stock.some(b=>!borrowed.has(b.key)&&(b.x-bx)**2+(b.y-by)**2<2.55))continue;
  if(![-.55,0,.54].every(t=>{
    const u=bx+t*Math.sin(yaw*rad),v=by+t*Math.cos(yaw*rad);
    return rideClear(u,v,renderer.land)&&clearOfParked(u,v,.52,key)
  }))continue;
  takeOut(key);
  const spot=[bx,by,yaw];
  park({key,model:selected,x:bx,y:by,yaw,phase:0,spot,which:-1,label:visit?.[1]||address(station),st:station});
  aim([x,y,z],view[4]+d/rad,Math.atan2(z-rideSurface(bx,by,renderer.land)-.59,r)/rad);
  nearbyId=null;cancel();releaseMotion();request();return
 }
 toast('这里停不下车，往开阔处走几步')
}
async function boardNear(){
 if(boarding||!renderer||!mode)return;
 if(cycle){selectRig(1);return}
 const b=closestBike();
 if(!b){toast(arenaSurface.active?'馆内不能上车，步行到竞赛馆北门出馆后再试':rig===1?'走近车辆再按 F，或按 G 召车':'请先切换到步行');return}
 boarding=true;
 const world=renderer;
 try{
  if(b.model==='yellow'){
    $('ride').setAttribute('aria-busy','true');
    $('rideText').textContent='正在准备小黄…';
    await world.yellow();
  }
  if(!mode||world!==renderer||document.hidden||cycle||closestBike()?.key!==b.key||dialog.open||$('settings').open)return;
  const spot=b.stock?.near?.slice(0,3)??bikespot([b.x,b.y,b.yaw],true);
  if(!spot||Math.hypot(spot[0]-b.x,spot[1]-b.y)>3.2){toast('这里不好起步，换旁边那辆试试');return}
  const name=b.label||b.stock?.label.split(' · ').at(-1)||address(station);
  const walk=view.slice(),previous=saddle,midair=!!leap;
  mountRide(b.which??-1,[name,b.st??station,spot],b);
  if(cycle&&!midair)seatChange(cycle,view,walk,false,previous);
 }catch(err){console.warn('Board',err);toast('车辆加载失败，请重试')}
 finally{
  boarding=false;
  if($('ride').hasAttribute('aria-busy')){
    $('ride').removeAttribute('aria-busy');nearbyId=null;
    if(mode&&renderer)updateWalk();
  }
 }
}
function setVehicle(model){
 chosenBike=model;
 const v=models.get(model);
 $('rideName').style.setProperty('--vehicle',v.color);
 $('rideName').title='正在骑'+v.name+'，点此换车或选择起点';
 $('ridePanel').setAttribute('aria-label','骑行中，当前车辆'+v.name);
 $$('#bikes button').forEach(k=>a11y(k,k.dataset.bike===model));
 const fast=canShift(cycle);
 $('boost').hidden=$('limiter').hidden=!fast;
 $('rateUnit').hidden=fast;
 $('lamp').hidden=!v.lamp;
 const label=v.pedal?'蹬车':'油门';
 $('pedalName').textContent=label;
 const pedal=$('pedalName').parentElement;
 pedal.title='按住'+label+' (W)';pedal.setAttribute('aria-label','按住'+label);
 document.body.classList.toggle('onPedal',!!v.pedal);
 updateLimit();
}
function speedLimit(c){
 const model=models.get(c.model);
 if(model.pedal)return 20/3.6;
 if(!model.top)return 6.65;
 return (canShift(c)&&c.unlocked?model.top:25)/3.6;
}
function updateLimit(){
 a11y($('lamp'),!!cycle?.lamp);
 $('lamp').title=cycle?.lamp?'关闭车灯（T）':'打开车灯（T）';
 if(!canShift(cycle))return;
 const active=!!cycle.unlocked,top=models.get(cycle.model).top;
 $('boost').textContent=active?'恢复限速':'解除限速';
 $('limiter').textContent='限 '+(active?top:25);
 $('limiter').title=(active?'恢复限速':'解除限速')+'（L）';
 for(const el of [$('boost'),$('limiter')]){
   el.setAttribute('aria-label',(active?'恢复 25':'解锁 '+top)+' 公里每小时档位');
   a11y(el,active);
 }
}
function toggleLimit(){
 if(!canShift(cycle)){
   if(cycle&&models.get(cycle.model)?.lamp)toast('通勤版 · 固定 25 km/h',1400);
   return;
 }
 cycle.unlocked=!cycle.unlocked;updateLimit();
 toast((cycle.unlocked?'游戏极速档':'已恢复')+' · '+Math.round(speedLimit(cycle)*3.6)+' km/h',1500);
 startMotor();
}
function toggleLamp(){
 if(!cycle||!models.get(cycle.model).lamp)return;
 cycle.lamp=!cycle.lamp;
 updateLimit();
 request();
}
$('lamp').onclick=toggleLamp;
$('limiter').onclick=$('boost').onclick=toggleLimit;

$('summon').onclick=()=>{if($('settings').open)$('settings').close();recall()};
