// SPDX-License-Identifier: MIT
import * as T from 'three';
import {effects,audioOn,playSound} from './effects.js';

const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const v=(...xyz)=>new T.Vector3(...xyz);
const {degToRad,radToDeg,clamp,lerp}=T.MathUtils;
// Fixed traverse/elevation caps (degrees per second), game feel from
// https://wiki.warthunder.com/unit/jp_destroyer_yukikaze
// This model has twin main, triple AA and free single mounts, no twin AA.
const caps={
  main:{yaw:6,pitch:27,ramp:.32},
  triple:{yaw:15,pitch:10,ramp:.18},
  single:{yaw:75,pitch:65,ramp:.08}
};
const yawDegrees=(r,x)=>x<0?x*r.hi:-x*r.lo;
const normalizedYaw=(r,d)=>d<0?d/r.hi:-d/r.lo;
const pitchDegrees=(r,y)=>lerp(r.bars[0].lo,r.bars[0].hi,y);
const cooldown=r=>r.main?6000:230;

// Integrate in degrees, with finite acceleration, braking and no wrap around the stops.
function slew(r,dt){
  const {yaw:rate,pitch:vertical,ramp}=r.rate;
  const range=r.bars[0].hi-r.bars[0].lo;
  function axis(pos,goal,key,cap){
    const steps=Math.max(1,Math.ceil(dt*180)),h=dt/steps;
    const acc=cap/ramp;
    let vel=clamp(r[key],-cap,cap);
    for(let i=0;i<steps;i++){
      const remaining=goal-pos;
      const safeSpeed=Math.sqrt(2*acc*Math.abs(remaining));
      const demand=Math.sign(remaining)*Math.min(cap,safeSpeed);
      vel+=clamp(demand-vel,-acc*h,acc*h);
      if(!remaining||(remaining*vel>0&&Math.abs(vel*h)>=Math.abs(remaining))){
        r[key]=0;return goal;
      }
      pos+=vel*h;
    }
    r[key]=vel;
    return pos;
  }
  const wanted=yawDegrees(r,r.gx),high=pitchDegrees(r,r.gy);
  const yaw=axis(yawDegrees(r,r.x),wanted,'vx',rate);
  const pitch=axis(pitchDegrees(r,r.y),high,'vy',vertical);
  r.x=yaw===wanted?r.gx:clamp(normalizedYaw(r,yaw),-1,1);
  r.y=pitch===high?r.gy:clamp((pitch-r.bars[0].lo)/range,0,1);
  if(Math.abs(r.x)===1)r.vx=0;
  if(r.y===0||r.y===1)r.vy=0;
  transform(r);
}
const num=(n,fallback)=>Number.isFinite(n)?n:fallback;

export function readRigs(root){
  const list=[];
  root.traverse(base=>{
    const match=/^Rig_(M\d+|A\d+)$/.exec(base.name);
    if(!match)return;
    const id=match[1],main=id[0]==='M',find=s=>base.getObjectByName(base.name+'_'+s);
    const yaw=find('Yaw');
    if(!yaw)throw Error(id+' 缺少转动节点');
    yaw.matrixAutoUpdate=true;
    const bars=[],covers=[];
    base.traverse(n=>{
      if(n.name.startsWith(base.name+'_Hood'))covers.push(n);
      const suffix=n.name.match(/_Pitch(\d+)$/)?.[1];
      if(!suffix)return;
      const slide=find('Slide'+suffix),tip=find('Tip'+suffix);
      if(!slide||!tip)throw Error(id+' 装配节点不完整');
      slide.matrixAutoUpdate=n.matrixAutoUpdate=true;
      const lo=num(n.userData.minPitch,0),hi=num(n.userData.maxPitch,main?45:54);
      bars.push({pitch:n,slide,tip,x:slide.position.x,lo,hi,motion:0});
    });
    if(!bars.length)throw Error(id+' 缺少俯仰节点');
    const lo=num(yaw.userData.minYaw,main?-45:-28),hi=num(yaw.userData.maxYaw,main?45:28);
    const b=bars[0],rest=clamp((-radToDeg(b.pitch.rotation.z)-b.lo)/(b.hi-b.lo||1),0,1);
    const normal=main?v(0,0,1):v(0,0,Math.sign(base.getWorldPosition(v()).z)||1);
    const facing=v(-1,0,0).transformDirection(base.matrixWorld);
    const hand=v(0,1,0).cross(facing).dot(normal)>=0?1:-1;
    const title=main?(id==='M1'?'舰艏主炮':'舰艉主炮'):(bars.length===3?'三联防空炮':'单装机炮')+' '+id.slice(1);
    const item={base,id,title,main,yaw,bars,covers,lo,hi,rest,hand,x:0,y:rest,gx:0,gy:rest,vx:0,vy:0,ready:0};
    item.rate=main?caps.main:bars.length===3?caps.triple:caps.single;
    for(const key of ['Seat','Eye','Access','Sight','Hatch','Ingress']){
      const node=find(key);
      if(node){item[key]=node;node.matrixAutoUpdate=true}
      else if(main||!['Hatch','Ingress'].includes(key))throw Error(id+' 缺少 '+key);
    }
    list.push(item);
    transform(item);
  });
  return list.sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}));
}
function transform(r){
  r.yaw.rotation.y=degToRad(clamp(r.x<0?-r.x*r.hi:r.x*r.lo,r.lo,r.hi));
  for(const b of r.bars)b.pitch.rotation.z=-degToRad(lerp(b.lo,b.hi,r.y));
  r.Sight.rotation.z=r.bars[0].pitch.rotation.z;
}
function pivot(r){
  const mid=v();
  for(const b of r.bars)mid.add(b.pitch.getWorldPosition(v()));
  return mid.divideScalar(r.bars.length);
}
export function createRig({scene,camera,view,stage,redraw,onboard,authorized,onShot,focus,follow,press}){
  let active=false,list=[],selected,kind='M',detail=false,open=false,sound=false,mode='full';
  const last={M:null,A:null};
  const pending=[];
  const travelling=r=>r.gx!==r.x||r.gy!==r.y;
  const put=(el,value)=>{if(el.textContent!==value)el.textContent=value};
  const angleText=deg=>(Math.abs(deg)<.05?'0':deg.toFixed(1).replace(/\.0$/,''))+'°';
  const rateText=$('#rateText');
  const meters=['yaw','pitch'].map(id=>({
    input:$('#'+id),meter:$('#'+id+'Meter'),actual:$('#'+id+'Real'),goal:$('#'+id+'Goal'),
  }));
  let previous=0,trigger=false,dirty=false;
  const held=new Set();
  const fx=effects(scene);
  const fire=$('#fire'),hood=$('#hood'),pin=$('#pin');
  const disabled=()=>!active||$('#credits').open||!$('#progress').hidden;
  const locked=()=>disabled()||!authorized(selected);
  function output(){
    const r=selected;
    for(let i=0;i<2;i++){
      const {input,meter,actual,goal}=meters[i];
      const ratio=i?r.gy:r.gx,now=i?r.y:r.x;
      const degrees=i?pitchDegrees:yawDegrees;
      const pos=i?now*100:now*50+50;
      const value=angleText(degrees(r,now)),target=angleText(degrees(r,ratio));
      input.value=ratio;
      input.style.setProperty('--track',pos+'%');
      input.setAttribute('aria-valuetext','目标 '+target+'，当前 '+value);
      put(actual,value);put(goal,target);
      meter.classList.toggle('arrived',value===target);
    }
  }
  function sync(){
    press('view',mode);
    put($('#gunName'),selected.title);
    put(rateText,'回转 '+selected.rate.yaw+'°/s · 俯仰 '+selected.rate.pitch+'°/s');
    pin.querySelector('span').textContent=selected.title+(selected.main?'':' · 防空');
    for(const r of list)for(const n of r.covers)n.visible=!(open&&r===selected);
    hood.hidden=!selected.main;
    hood.setAttribute('aria-pressed',String(open));
    hood.querySelector('span').textContent=open?'主炮合盖':'主炮开盖';
    $('#fire span').textContent=selected.main?'开火':'按住连发';
    $('#reset').title='复位炮组与视角 (R)';
    dirty=true;output();redraw();
  }
  function stop(){
    held.clear();trigger=false;
    for(const b of $$('.holding'))b.classList.remove('holding');
  }
  function dismount(){
    stop();pending.length=0;
    selected.gx=selected.x;selected.gy=selected.y;
    selected.vx=selected.vy=0;
    output();
  }
  function reset(){
    stop();pending.length=0;fx.tick(0,true);
    for(const r of list){
      r.x=r.gx=r.vx=r.vy=0;r.y=r.gy=r.rest;r.ready=0;
      for(const b of r.bars){b.slide.position.x=b.x;b.motion=0}
      for(const n of r.covers)n.visible=true;
      transform(r);
    }
    detail=open=false;
    mode='full';kind='M';selected=last.M=list.find(r=>r.main);last.A=list.find(r=>!r.main);
    if(active){sync();focus(mode)}
  }
  function enable(rigs){
    list=rigs;active=true;
    reset();
  }
  function pick(r,close=detail||mode!=='full'){
    if(!r||disabled()||onboard())return;
    stop();
    if(r.main!==selected.main)open=false;
    selected=r;kind=r.id[0];last[kind]=r;detail=close;
    if(!detail)open=false;
    mode=detail?kind:'full';
    sync();focus(mode);
  }
  function mount(r){
    if(disabled()||!onboard()||!list.includes(r))return;
    stop();selected=r;kind=r.id[0];detail=open=false;
    mode='full';sync();
  }
  function show(next){
    if(disabled()||onboard()&&next!=='full')return;
    if(last[next])return pick(last[next],true);
    stop();mode=next;detail=open=false;
    if(next==='bridge'||next==='stern'){
      const pickId=next==='bridge'?'A01':'M2';
      selected=list.find(r=>r.id===pickId)||selected;
      kind=selected.id[0];last[kind]=selected;
    }
    sync();focus(mode);
  }
  function set(x,y){
    if(locked())return;
    if(!list.some(travelling)&&!held.size)previous=performance.now();
    const nx=clamp(x,-1,1),ny=clamp(y,0,1);
    selected.gx=nx;selected.gy=ny;
    output();redraw();
  }
  function nudge(dx,dy){set(selected.gx+dx,selected.gy+dy)}
  function drive(dx,dy,dt){
    const r=selected,rate=r.rate;
    const yaw=yawDegrees(r,r.gx),range=r.bars[0].hi-r.bars[0].lo;
    set(normalizedYaw(r,yaw+dx*rate.yaw*dt),r.gy+dy*rate.pitch*dt/range);
  }
  function snap(){
    for(const r of list){
      r.x=r.gx;r.y=r.gy;r.vx=r.vy=0;transform(r);
    }
    output();dirty=true;
    if(detail)follow();
    redraw();
  }
  function dispatch(now){
    while(pending.length&&pending[0].at<=now){
      const {r,b,at,voice}=pending.shift();
      if(now-at>500||locked()||r!==selected)continue;
      b.motion=Math.max(.001,at);
      fx.emit(b.tip,r.main,onboard()?24:camera.zoom,r===selected);
      if(onboard())onShot(b.tip,r.main,r===selected);
      if(sound&&voice)playSound(r.main,false);
    }
  }
  function shot(now){
    if(locked()||selected.ready>now)return;
    const r=selected;
    r.ready=now+cooldown(r);
    for(const [i,b] of r.bars.entries()){
      pending.push({r,b,at:now+i*(r.main?105:42),voice:r.main||!i});
    }
    dispatch(now);
    redraw();
  }
  function tick(now){
    if(!active)return;
    const dt=clamp(now-previous,0,160)/1000;previous=now;
    if(held.size){
      const dx=Number(held.has('right'))-Number(held.has('left'));
      const dy=Number(held.has('up'))-Number(held.has('down'));
      drive(dx,dy,dt);
    }
    const moved=travelling(selected);
    let running=!!held.size||(trigger&&!selected.main);
    for(const r of list)if(travelling(r)){
      if(r!==selected||!authorized(r))continue;
      slew(r,dt);
      dirty=true;running=true;
    }
    if(moved){output();if(detail)follow()}
    if(trigger&&!selected.main)shot(now);
    dispatch(now);
    const fxActive=fx.tick(now);
    for(const r of list){
      for(const b of r.bars){
        if(!b.motion)continue;
        const t=clamp((now-b.motion)/(r.main?950:163),0,1);
        const peak=r.main?70/950:.19;
        const u=clamp((t-peak)/(1-peak),0,1);
        // Sharp kick, hydraulic return and a short end-stop vibration.
        const k=t<peak?Math.sin(t/peak*Math.PI/2):1-u*u*(3-2*u)+.018*Math.sin(10*Math.PI*u)*(1-u);
        b.slide.position.x=b.x+(r.main?.368:.082)*k;
        dirty=true;
        if(t>=1)b.motion=0;
        else running=true;
      }
    }
    const ratio=clamp(1-(selected.ready-now)/cooldown(selected),0,1);
    put($('#reload'),ratio>=1?'就绪':selected.main?'装填 '+((selected.ready-now)/1000).toFixed(1)+' s':'连发');
    fire.style.setProperty('--fill',ratio*100+'%');
    fire.style.setProperty('--active',ratio<1?'1':'0');
    if(ratio<1||running||pending.length||fxActive)redraw();
    const changed=dirty;dirty=false;return changed;
  }
  function preset(wide){
    const r=selected;
    if(!detail)return null;
    const center=pivot(r);
    const forward=v(-1,0,0).transformDirection(r.yaw.matrixWorld);
    const side=v(0,1,0).cross(forward).multiplyScalar(r.hand);
    const dir=forward.clone().multiplyScalar(open?-.54:.64).addScaledVector(side,.88);
    dir.y=open?1.5:r.main?.55:.72;
    // Keep each outboard camera on its own side as the deck turns beneath it.
    const flank=Math.sign(r.base.getWorldPosition(v()).z);
    if(!r.main&&flank&&dir.z*flank<.34)dir.z=.34*flank;
    let target,span,minHeight;
    if(open){
      target=r.yaw.getWorldPosition(v()).addScaledVector(forward,-.28);
      target.y=center.y-.3;
      span=wide?8:6.7;minHeight=5.9;
    }else{
      const tip=v();
      for(const b of r.bars)tip.add(b.tip.getWorldPosition(v()));
      tip.divideScalar(r.bars.length);
      target=center.lerp(tip,r.main?.245:.2);
      target.y-=r.main?.14:.28;
      const triple=r.bars.length===3;
      span=r.main?(wide?13.2:10.8):triple?(wide?5.8:4.6):(wide?4.3:3.3);
      minHeight=r.main?6.65:triple?3.15:2.87;
    }
    return {target,dir,span,minHeight};
  }
  function label(can){
    pin.hidden=!active||mode!=='full'||!can;
    if(pin.hidden)return;
    const {clientWidth:w,clientHeight:h}=stage;
    const p=pivot(selected).project(camera);
    const x=(1+p.x)*w/2,y=(1-p.y)*h/2;
    const half=pin.offsetWidth*.5;
    const limit=$('.caption').getBoundingClientRect().bottom-stage.getBoundingClientRect().top+pin.offsetHeight+10;
    const top=Math.max(limit,y-clamp(h*.17,38,126));
    if(top>y-16){pin.hidden=true;return}
    const left=clamp(x,half+10,w-half-10);
    pin.style.left=left+'px';pin.style.top=top+'px';
    pin.style.setProperty('--line',(y-top)+'px');
    pin.style.setProperty('--pin',(x-left+half)+'px');
  }

  for(const b of $$('[data-view]'))b.onclick=()=>show(b.dataset.view);
  pin.onclick=()=>pick(selected,true);
  hood.onclick=()=>{open=!open;pick(selected,true)};
  $('#sound').onclick=()=>{
    try{audioOn(!sound);sound=!sound}
    catch{$('#sound').disabled=true;$('#sound').title='当前浏览器不支持音效';return}
    $('#sound').setAttribute('aria-pressed',String(sound));
    $('#sound').title=sound?'关闭音效':'开启音效';
    $('#sound use').setAttribute('href',sound?'#i-audio':'#i-mute');
  };
  meters[0].input.oninput=e=>set(+e.target.value,selected.gy);
  meters[1].input.oninput=e=>set(selected.gx,+e.target.value);
  for(const input of $$('.steer input'))input.onpointerup=()=>input.blur();
  function start(key){
    if(locked())return;
    if(key==='fire'){trigger=true;shot(performance.now());fire.classList.add('holding')}
    else{
      if(held.has(key))return;
      if(!held.size&&!list.some(travelling))previous=performance.now();
      held.add(key);
      $('[data-step="'+key+'"]').classList.add('holding');
      const dx=+(key==='right')-+(key==='left'),dy=+(key==='up')-+(key==='down');
      const step=selected.rate.yaw*.055;
      const yaw=normalizedYaw(selected,yawDegrees(selected,selected.x)+dx*step);
      const pitch=selected.y+dy*selected.rate.pitch*.055/(selected.bars[0].hi-selected.bars[0].lo);
      set(dx?yaw:selected.gx,dy?pitch:selected.gy);
    }
  }
  function end(key){
    if(key==='fire'){trigger=false;fire.classList.remove('holding')}
    else{held.delete(key);$('[data-step="'+key+'"]').classList.remove('holding')}
  }
  for(const b of $$('#fire,[data-step]')){
    const key=b.dataset.step||'fire';
    b.onpointerdown=e=>{
      if(e.button!==0)return;
      e.preventDefault();b.setPointerCapture(e.pointerId);start(key);
    };
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>end(key);
    b.oncontextmenu=e=>e.preventDefault();
    b.onclick=e=>{if(e.detail===0){start(key);end(key)}};
  }
  const keys={KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'};
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented)return;
    const key=keys[e.code];
    if(!key||locked()||e.metaKey||e.altKey||e.ctrlKey)return;
    if(e.target.matches('select'))return;

    e.preventDefault();
    if(!e.repeat)start(key);
  });
  document.addEventListener('keyup',e=>{if(keys[e.code])end(keys[e.code])});
  window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',stop);
  $('#info').addEventListener('click',stop);
  view.addEventListener('webglcontextlost',stop);
  let at;
  view.addEventListener('pointerdown',e=>{at=e.isPrimary&&e.button===0?[e.clientX,e.clientY]:null});
  view.addEventListener('pointerup',e=>{
    if(onboard()||disabled()||!at||Math.hypot(e.clientX-at[0],e.clientY-at[1])>4)return;
    at=null;
    const rect=view.getBoundingClientRect();
    const ray=new T.Raycaster();
    ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera);
    const hits=ray.intersectObjects(list.map(r=>r.base),true);
    if(!hits.length)return;
    let obj=hits[0].object;
    while(obj&&!list.some(r=>r.base===obj))obj=obj.parent;
    if(obj)pick(list.find(r=>r.base===obj),true);
  });
  return {enable,reset,tick,preset,label,stop,pick,mount,dismount,set,nudge,start,end,show,...(__CHECK__?{snap}:{}),get selected(){return selected},get sound(){return sound}};
}
