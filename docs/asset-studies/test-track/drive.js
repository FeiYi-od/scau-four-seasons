// SPDX-License-Identifier: GPL-3.0-only
// Metres, seconds. Vehicle front is local +Z, left is +X in the exported glTF.
const {abs, atan, atan2, cos, hypot, PI, sin, sqrt, tan, min, max} = Math;
export const R = 26.86, straight=120, half=straight+PI*R, length=half*2;
export const mod=(s,n)=>((s%n)+n)%n;
export const clamp=(x,a,b)=>min(b,max(a,x));
const approach=(x,t,n)=>x+clamp(t-x,-n,n);
export function point(s){
  const u=mod(s,length), sign=u>=half?-1:1, d=mod(u,half);
  if(d<=straight) return {x:-R*sign,z:(d-60)*sign,a:sign<0?PI:0};
  const phi=(d-straight)/R;
  return {x:-R*cos(phi)*sign,z:(60+R*sin(phi))*sign,a:phi+(sign<0?PI:0)};
}
export function progress(x,z){
  if(z>60)return 120+R*atan2(z-60,-x);
  if(z< -60)return half+120+R*atan2(-z-60,x);
  return x<0?z+60:half+60-z;
}
// Station names from models/zijing_shuttle/station.py. Spacing and return leg are illustrative.
const names=['泰山九栋','教四','经管学院','教六','西南门'];
export const baysPerSide=[26,46,74,94];
export const stops=[0,half].flatMap(offset=>baysPerSide.map((d,i)=>{
  const s=offset+d;
  return {...point(s),s,name:names[offset?names.length-1-i:i],terminal:i===0};
}));
const next=i=>(i+1)%stops.length;
export const motion={belt:1.45,boarding:2.6,driver:2.8,stagger:.52,clearance:1.55,layover:5};
const {belt,boarding,stagger}=motion;
const transfer=1.5*boarding+belt;
// Keep the travel lock active through the entire hand movement, including
// the return to the rim. A toggle is a request, never an instant latch.
export class ShuttleService{
  constructor(car,seats){
    this.car=car;
    this.seats=seats;
    this.riders=[];
    this.driver={};
    this.beginRide(0);
  }
  // Starting a different role starts a fresh trip, even during a transfer.
  // Keep the references held by the vehicle renderer and radio controller.
  beginRide(seatNumber){
    if(!Number.isInteger(seatNumber)||seatNumber<0||seatNumber>16||
       (seatNumber&&!this.seats[seatNumber-1]))throw RangeError('座位编号须为 0 至 16');
    this.car.reset(0);
    this.riders.length=0;
    this.personal=null;
    this.station=0;
    this.lastServed=0;
    this.delivered=0;
    this.parked=false;
    Object.assign(this.driver,{board:1,strap:0,belted:false});
    this.door=null;
    this.adjust=null;
    this.busy=null;
    this.hold=0;
    this.nextID=1;
    if(seatNumber){
      // The viewer starts seated and remains on board at both termini.
      this.personal={seat:this.seats[seatNumber-1],goal:null,id:this.nextID++,personal:true,
        board:1,strap:0,belted:false,leaving:false};
      this.riders.push(this.personal);
      this.adjust={r:this.driver,closing:true,t:0,next:this.personal};
    }
    return this.personal;
  }
  get stop(){return stops[this.station]}
  get driverBelt(){return this.driver.belted}
  get secured(){return !this.parked&&!this.door&&!this.adjust&&this.driverBelt&&this.riders.every(r=>r.belted)}
  get locked(){return !this.secured||!!this.busy||this.hold>0}
  get available(){return !this.parked&&!this.door&&!this.adjust&&!this.busy}
  get boardable(){return this.available&&this.hold===0&&this.car.at(this.stop)&&abs(this.car.v)<.09}
  get emptyEndpoint(){
    return this.available&&!this.riders.length&&this.stop.terminal&&this.car.at(this.stop)&&this.car.v===0;
  }
  get canPark(){return !this.driverBelt&&this.emptyEndpoint}
  get canToggleBelt(){return !this.personal&&this.available&&this.car.v===0}
  get driverFree(){return !this.parked&&!this.door&&this.adjust?.r!==this.driver}
  toggleBelt(){return this.startBelt(this.driver)}
  togglePassengerBelt(seat){return this.startBelt(this.riders.find(r=>r.seat===seat))}
  startBelt(r){
    if(!r||!this.canToggleBelt)return false;
    this.adjust={r,closing:!r.belted,t:0};
    r.belted=false;
    return true;
  }
  toggleParking(){
    if(this.door||(!this.parked&&!this.canPark))return false;
    this.door={entering:this.parked,t:0};
    this.hold=0;
    return true;
  }
  service(){
    if(!this.boardable)return false;
    this.car.v=0;
    const off=this.riders.filter(r=>r.goal===this.station);
    const arrival=this.stop.terminal&&off.length>0;
    const actions=[];
    // The rear guard and ticket rail form a closed frame on this GLB.
    // Keep the rear anchors, but never send a walking actor through them.
    // Board the inner seat before the aisle seat. At the terminal, clear
    // the aisle first. The third row is for single-stop passengers.
    const lanes=new Map();
    off.sort((a,b)=>this.seats.indexOf(b.seat)-this.seats.indexOf(a.seat));
    let dwell=0;
    for(const r of off){
      const row=r.seat.userData.row;
      const start=max(stagger*actions.length,lanes.get(row)||0);
      actions.push({r,out:true,start});
      lanes.set(row,start+transfer);
      dwell=max(dwell,start+transfer+motion.clearance);
    }
    if(!arrival){
      const leg=this.station%baysPerSide.length;
      // [seat number, through to terminus]. The short trips outside 08
      // and 11 can leave without crossing either seated passenger.
      const manifest=[
        [[1],[2,true],[6],[8,true]],
        [[1],[11,true],[6],[4,true]],
        [[1],[10],[6],[13]],
        [[1],[13],[6],[10]]
      ][leg];
      const terminus=this.station<baysPerSide.length?baysPerSide.length:0;
      const reserved=this.personal?.seat.userData.row;
      for(const [number,through] of manifest){
        const seat=this.seats[number-1];
        // Nobody walks past the viewer. Rear-facing seats don't displace
        // any scheduled riders, so leave the 06 slot for that avatar.
        if(seat.userData.row===reserved||(reserved===6&&number===6))continue;
        const goal=through?terminus:next(this.station);
        const r={seat,goal,id:this.nextID++,board:-.5,strap:0,belted:false,leaving:false};
        actions.push({r,out:false,start:dwell+[0,.61,1.04,1.68][actions.length-off.length]});
      }
    }
    this.busy={actions,t:0,board:actions.length-off.length,exit:off.length,dwell,arrival,
      duration:Math.max(dwell,...actions.map(a=>a.start+transfer))};
    return true;
  }
  exchange(dt){
    this.hold=max(0,this.hold-dt);
    const door=this.door;
    if(door){
      door.t+=dt/motion.driver;
      if(door.t>1-1e-9)door.t=1;
      this.driver.board=door.entering?door.t:1-door.t;
      if(door.t>=1){
        this.parked=!door.entering;
        this.door=null;
      }
      return;
    }
    const m=this.adjust;
    if(m){
      m.t+=dt/belt;
      if(m.t>1-1e-9)m.t=1;
      m.r.strap=m.closing?m.t:1-m.t;
      if(m.t>=1){
        m.r.belted=m.closing;
        this.adjust=m.next?{r:m.next,closing:true,t:0}:null;
      }
      return;
    }
    const b=this.busy;
    if(!b)return;
    b.t+=dt;
    for(const a of b.actions){
      if(a.done||b.t<a.start)continue;
      const {r,out}=a;
      if(!a.started){
        if(!out)this.riders.push(r);
        r.leaving=out;r.belted=false;
        a.started=true;
      }
      const elapsed=b.t-a.start;
      // Reverse the order on exit. The feet only move once the belt is stowed.
      const t=out?transfer-elapsed:elapsed;
      r.board=clamp(t/boarding-.5,-.5,1);
      r.strap=clamp((t-1.5*boarding)/belt,0,1);
      if(elapsed+1e-9<transfer)continue;
      a.done=true;
      if(out){a.cleared=a.start+transfer;this.riders.splice(this.riders.indexOf(r),1);this.delivered++}
      else {r.strap=1;r.belted=true}
    }
    if(b.t+1e-9<b.duration)return;
    this.lastServed=this.station;
    if(!b.arrival)this.station=next(this.station);
    this.hold=b.arrival?motion.layover:.65;
    this.busy=null;
  }
}
export const distanceRoad=(x,z)=>hypot(x,max(0,abs(z)-60))-24;
export class Vehicle{
  constructor(meta) {
    this.wheelbase=meta.wheelbase_m;
    this.track=meta.track_m;
    this.radius=meta.wheel_radius_m;
    this.rear=-meta.rear_axle_forward_m;
    this.limit=meta.max_steer_deg*PI/180;
    this.width=meta.collision_half_width_m;
    this.len=meta.collision_half_length_m;
    if(![this.wheelbase,this.track,this.radius,this.rear,this.limit,this.width,this.len].every(v=>v>0)) throw Error('车辆参数缺失');
    this.reset(0);
  }
  reset(index){
    const p=stops[index];
    this.ax=p.x-this.rear*sin(p.a);this.az=p.z-this.rear*cos(p.a);
    this.a=p.a;this.v=0;this.steer=0;this.blocked=false;
    this.roll=[0,0,0,0];this.yaw=[0,0];
  }
  get x(){return this.ax+this.rear*sin(this.a)}
  get z(){return this.az+this.rear*cos(this.a)}
  get s(){return progress(this.x,this.z)}
  at(p){
    return abs(this.x-p.x)<1.42 && abs(this.z-p.z)<4.25 && cos(this.a-p.a)>.935;
  }
  distance(p) {
    return this.at(p)?0:mod(p.s-this.s,length);
  }
  fits(ax,az,a){
    for(const side of [-this.width,this.width])for(const f of [this.rear-this.len,this.rear+this.len]){
      if(abs(distanceRoad(ax+side*cos(a)+f*sin(a),az-side*sin(a)+f*cos(a)))>4.16)return false;
    }
    return true;
  }
  step(dt,{drive=0,turn=0,brake=false,auto=false,lock=false},destination) {
    let desired=turn*this.limit, v=this.v;
    this.blocked=false;
    if (lock){desired=0;v=0;}
    else if (auto) {
      const look=clamp(5+.35*abs(v),5,9);
      const q=point(progress(this.ax,this.az)+look),dx=q.x-this.ax,dz=q.z-this.az;
      desired=clamp(atan(2*this.wheelbase*(dx*cos(this.a)-dz*sin(this.a))/(dx*dx+dz*dz+.001)),-this.limit,this.limit);
      const delta=mod(destination.s-this.s+2,length)-2;
      const target=delta<.3 ? 0 : min(9.5,sqrt(max(0,5.25*(delta-.24))));
      v=approach(v,target,(target>v?2.65:4.6)*dt);
    }else if(brake) v=approach(v,0,7.3*dt);
    else if(drive) v=approach(v,drive>0?11.1:-3.6,(v*drive<0?5.7:2.95)*dt);
    else v=approach(v,0,1.27*dt);
    this.steer=approach(this.steer,desired,(desired===0?1.52:1.05)*dt);
    const curvature=tan(this.steer)/this.wheelbase;
    let ds=(v+this.v)*.5*dt;
    if(lock)ds=0;
    const da=ds*curvature;
    const factor=abs(da)<1e-8?ds:2*sin(da*.5)/curvature;
    const ax=this.ax+factor*sin(this.a+da*.5),az=this.az+factor*cos(this.a+da*.5);
    if(!this.fits(ax,az,this.a+da)){
      this.blocked=abs(ds)>0; v=0; ds=0;
    }else{
      this.ax=ax; this.az=az; this.a+=da;
    }
    this.v=v;
    for(let i=0;i<4;i++){
      const x=(i%2?-1:1)*this.track*.5;
      const r=1-x*curvature;
      const f=i<2?tan(this.steer):0;
      if(i<2)this.yaw[i]=atan2(f,r);
      this.roll[i]+=ds*hypot(r,f)/this.radius;
    }
  }
}
