// SPDX-License-Identifier: GPL-3.0-only
// Vehicle-space instrument cluster for the Zijing-04 test drive.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const {sin,cos,PI,abs,round}=Math;
const clamp=T.MathUtils.clamp;
const angle=fraction=>(clamp(fraction,0,1)-.5)*1.40*PI;
const ink=map=>new T.MeshBasicMaterial({map,toneMapped:false});
function part(parent,name,geometry,material,x,y,z){
  const mesh=new T.Mesh(geometry,material);
  mesh.name=name;mesh.position.set(x,y,z);parent.add(mesh);
  return mesh;
}
function surface(width,height){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const g=canvas.getContext('2d',{alpha:false});
  g.textAlign='center';g.textBaseline='middle';
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return {g,map};
}
function text(g,value,x,y,size,fill='#f5fcff'){
  g.fillStyle=fill;g.font='bold '+size+'px Arial, sans-serif';g.fillText(value,x,y);
}
function box(g,x,y,w,h,r,fill){
  g.fillStyle=fill;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
}
function line(g,x0,y0,x1,y1,w,color){
  g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);g.stroke();
}

// The print is static. Only the two independent vehicle-mounted needles
// rotate; drawing a dial texture every animation frame would waste bandwidth.
function dial(parent,x,r,rpm,metal){
  const name=rpm?'Motor':'Speed';
  const {g,map}=surface(1024,1024);
  g.translate(512,512);
  const face=g.createRadialGradient(-55,-190,50,0,0,509);
  face.addColorStop(0,'#25313b');face.addColorStop(.8,'#10171e');face.addColorStop(1,'#030609');
  g.fillStyle=face;g.fillRect(-512,-512,1024,1024);
  const warm=rpm?5/6:4/6;
  for(const [a,b,color] of [[0,warm,'#92dcd7'],[warm,1,rpm?'#ff6853':'#ffbc52']]){
    g.beginPath();g.arc(0,0,465,angle(a)-PI/2,angle(b)-PI/2);
    g.strokeStyle=color;g.lineWidth=13;g.stroke();
  }
  for(let i=0;i<=60;i++){
    const p=i/60,theta=angle(p),u=sin(theta),v=-cos(theta);
    const major=i%10===0,mid=i%5===0,inner=major?364:mid?392:417;
    const color=p<warm?'#f6faff':rpm?'#ff7564':'#ffd275';
    line(g,inner*u,inner*v,447*u,447*v,major?20:mid?12:5,color);
    if(major)text(g,rpm?i/10:i,290*u,290*v+5,92,color);
  }
  text(g,rpm?'×1000':'km/h',0,195,69,'#d4edf5');
  if(rpm)text(g,'r/min',0,271,59,'#c5d7e3');
  const y=.007;
  part(parent,name+'.Bezel',new T.TorusGeometry(r,.0028,12,96),metal,x,y,.003);
  part(parent,name+'.Face',new T.CircleGeometry(r,96),ink(map),x,y,.0038);
  const shape=new T.Shape();
  shape.moveTo(-.0023,-.012);shape.lineTo(-.0023,.007);
  shape.lineTo(-.00065,r*.89);shape.lineTo(.00065,r*.89);
  shape.lineTo(.0023,.007);shape.lineTo(.0023,-.012);shape.closePath();
  const needle=part(parent,name+'.Needle',new T.ShapeGeometry(shape),
    new T.MeshBasicMaterial({color:0xff5437,toneMapped:false}),x,y,.0058);
  part(parent,name+'.Hub',new T.CylinderGeometry(.0056,.0068,.004,32),metal,x,y,.007)
    .rotation.x=PI/2;
  return needle;
}

function display(parent){
  const {g,map}=surface(640,480);
  part(parent,'Driver.LCD',new T.PlaneGeometry(.144,.108),ink(map),0,0,.0019);
  const face=g.createLinearGradient(0,0,0,480);
  face.addColorStop(0,'#19353c');face.addColorStop(.48,'#0b2329');face.addColorStop(1,'#0b181f');
  let last='';
  return (kmh,gear,soc,state)=>{
    const turn=abs(state.steer)>.09?Math.sign(state.steer):0;
    const warn=!state.belted||!state.secured;
    const stop=state.brake>.08||!!state.stopping;
    const next=[kmh,gear,soc,turn,warn,stop].join('/');
    if(last===next)return;
    last=next;
    g.fillStyle='#080e13';g.fillRect(0,0,640,480);
    box(g,6,6,628,468,22,'#51636b');
    box(g,11,11,618,458,19,face);
    const mint='#8afcd0',amber='#ffc96c',red='#ff675a';
    // Solid arrows show steering direction. No flashing turn signal is inferred.
    for(const side of [-1,1]){
      g.save();g.translate(320+side*232,62);g.scale(side,1);
      const color=turn===-side?mint:'#304951';
      line(g,-33,0,29,0,18,color);
      line(g,4,-26,34,3,14,color);line(g,4,26,34,-3,14,color);
      g.restore();
    }
    const status=gear==='P'?'PARK':warn?'BELT':stop?'STOP':'READY';
    text(g,status,320,65,53,status==='BELT'?red:stop?amber:mint);
    box(g,44,146,120,145,19,gear==='R'?amber:mint);
    text(g,gear,104,228,113,'#0a262d');
    text(g,kmh,322,234,237);
    text(g,'km/h',531,273,57,'#d1f5fa');
    const color=soc<10?red:soc<25?amber:mint;
    box(g,41,359,356,70,9,'#aad3d7');box(g,47,365,344,58,4,'#08191e');
    box(g,398,379,11,29,3,'#aad3d7');
    for(let i=0;i<10;i++)box(g,54+i*33.2,371,29,46,2,i<Math.ceil(soc/10)?color:'#27424b');
    text(g,soc+'%',518,398,70,color);
    map.needsUpdate=true;
  };
}

export function makeInstruments(bus,node){
  // Keep the original paired switches, lip, seal and visor together. Raise
  // the pod on a plinth so its lettering clears the moving steering rim.
  const centre=new T.Vector3(.302,1.123,2.228),tilt=.4;
  const old=new T.Vector3(.342,.988+.072*sin(.23),2.209-.072*cos(.23));
  const lift=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),tilt-.23);
  for(const part of bus.children){
    const key=part.userData.name||part.name;
    if(/^Cab\.(ClockRim|ClockFace|DialMinors|FacePrint|Graduations|Needle|Hub|Battery|ChargeFrame)\./.test(key)){
      part.visible=false;
    }else if(/^Cab\.(Instruments|InstrumentHood|Binnacle|Visor|Switch|SwitchCap|SwitchFrame|Pilot)\./.test(key)){
      part.position.sub(old).applyQuaternion(lift).add(centre);
      part.quaternion.premultiply(lift);
    }
  }
  part(bus,'Cluster.Plinth',new RoundedBoxGeometry(.416,.146,.163,4,.03),
    node('Cab.InstrumentHood.seat_trim').material,centre.x,.977,2.293);
  part(bus,'Cluster.Seal',new RoundedBoxGeometry(.429,.03,.185,3,.012),
    node('Cab.Binnacle.seat_rubber').material,centre.x,.915,2.29);
  const panel=new T.Group();
  panel.name='Driver.Instruments';panel.position.copy(centre);panel.rotation.set(tilt,PI,0);
  bus.add(panel);
  const metal=node('Cab.Hub.seat_alloy').material;
  const speed=dial(panel,-.145,.063,false,metal),motor=dial(panel,.143,.060,true,metal);
  const lcd=display(panel);
  // Fixed reduction is illustrative. Derive motor rpm from the exported
  // wheel radius and actual wheel speed rather than a second time base.
  const rpmPerMps=60*12/(2*PI*bus.userData.wheel_radius_m);
  let reading;
  return (state,dt)=>{
    const mps=abs(state.speed),kmh=mps*3.6;
    const gear=state.parked?'P':kmh<.28?'N':state.speed<0?'R':'D';
    reading=reading===undefined||!mps?mps:T.MathUtils.damp(reading,mps,18,dt);
    speed.rotation.z=-angle(reading*3.6/60);
    motor.rotation.z=-angle(reading*rpmPerMps/6000);
    lcd(round(kmh),gear,round(clamp(state.charge,0,1)*100),state);
  };
}
