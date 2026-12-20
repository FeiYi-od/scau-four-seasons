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
const transferTime=.98, beltTime=.58, alightTime=3, layover=4;

export class ShuttleService{
  constructor(car,seats){
    this.car=car;
    this.seats=seats;
    this.riders=[];
    this.station=0;
    this.lastServed=0;
    this.delivered=0;
    this.parked=false;
    this.driverBelt=false;
    this.busy=null;
    this.hold=0;
  }
  get stop(){return stops[this.station]}
  get secured(){return this.driverBelt&&this.riders.every(r=>r.belted)}
  get locked(){return this.parked||!this.secured||!!this.busy||this.hold>0}
  // Manual boarding is possible before the driver buckles up, but driving is not.
  get boardable(){return !this.parked&&!this.busy&&this.hold===0&&this.car.at(this.stop)&&abs(this.car.v)<.09}
  get emptyEndpoint(){
    return !this.parked&&!this.busy&&!this.riders.length&&this.stop.terminal&&
           this.car.at(this.stop)&&this.car.v===0;
  }
  get canPark(){return !this.driverBelt&&this.emptyEndpoint}
  get canToggleBelt(){return !this.parked&&this.car.v===0}
  toggleBelt(){
    if(!this.canToggleBelt)return false;
    this.driverBelt=!this.driverBelt;
    return true;
  }
  togglePassengerBelt(seat){
    if(!this.canToggleBelt||this.busy)return false;
    const passenger=this.riders.find(r=>r.seat===seat);
    if(!passenger)return false;
    passenger.belted=!passenger.belted;
    return true;
  }
  toggleParking(){
    if(!this.parked&&!this.canPark)return false;
    this.parked=!this.parked;
    this.hold=0;
    return true;
  }
  service(){
    if(!this.boardable)return;
    this.car.v=0;
    const off=this.riders.filter(r=>r.goal===this.station);
    // Unload at a terminal before offering the driver a choice to park or reload.
    const arrival=this.stop.terminal&&off.length>0;
    const free=this.seats.filter(s=>!this.riders.some(r=>r.seat===s&&!off.includes(r)));
    const on=[];
    while(!arrival&&on.length<4&&free.length){
      const i=free.findIndex(s=>!on.some(r=>r.seat.userData.row===s.userData.row));
      const seat=free.splice(max(0,i),1)[0];
      // Alternating local and through passengers, all off by the next endpoint.
      const terminus=this.station<baysPerSide.length?baysPerSide.length:0;
      const goal=on.length%2?terminus:next(this.station);
      on.push({seat,goal,belted:false});
    }
    const actions=[...off.map(r=>({r,out:true})),...on.map(r=>({r,out:false}))];
    const dwell=off.length?max(alightTime,off.length*transferTime):0;
    this.busy={actions,step:0,t:0,board:on.length,exit:off.length,dwell,arrival};
  }
  exchange(dt){
    this.hold=max(0,this.hold-dt);
    const b=this.busy;
    if(!b)return;
    b.t+=dt;
    while(b.step<b.actions.length){
      const action=b.actions[b.step],{r,out}=action;
      const due=out?(b.step+1)*transferTime:b.dwell+(b.step-b.exit+1)*transferTime;
      // A passenger enters the seat before fastening, and unfastens before leaving.
      if(!action.started&&b.t>=due-beltTime){
        if(out)r.belted=false;
        else this.riders.push(r);
        action.started=true;
      }
      if(b.t<due)return;
      if(out){this.riders.splice(this.riders.indexOf(r),1);this.delivered++}
      else r.belted=true;
      b.step++;
    }
    if(b.t<b.dwell)return;
    this.lastServed=this.station;
    if(!b.arrival)this.station=next(this.station);
    this.hold=b.arrival?layover:.65;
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
