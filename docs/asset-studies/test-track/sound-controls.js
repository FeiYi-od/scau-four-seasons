// SPDX-License-Identifier: GPL-3.0-only
import {Raycaster,Vector2} from 'three';
import {vehicleAudio} from './vehicle-audio.js';

// Vehicle sound has a separate signal path from the optional two-tab radio.
export function soundControls({el,canvas,cam,hand,canHonk,driverView,dialog}){
  const audio=vehicleAudio(),sound=el('sound'),horn=el('horn');
  const ray=new Raycaster(),point=new Vector2();
  const pads=hand.children.filter(part=>/^Cab\.Horn/.test(part.userData.name||part.name));
  let enabled=true,hold=null;
  function release(id){
    if(id!=null&&id!==hold)return;
    hold=null;
    audio.horn(false);
    horn.setAttribute('aria-pressed','false');
  }
  function refresh(){
    const quiet=!enabled||document.hidden||dialog.open;
    if(quiet)release();
    audio.mute(quiet);
    sound.setAttribute('aria-pressed',String(enabled));
    sound.textContent=enabled?'声音 · 开':'声音 · 关';
  }
  function unlock(){
    if(enabled&&!audio.status().running)audio.unlock().then(ok=>{
      if(!ok&&enabled)sound.textContent='点按启声';
    });
  }
  function toggle(){
    enabled=!enabled||sound.textContent==='点按启声';
    refresh();
    unlock();
  }
  function press(id){
    if(hold!==null||!enabled||!canHonk()||dialog.open)return;
    hold=id;
    horn.setAttribute('aria-pressed','true');
    audio.horn(true);
  }
  for(const type of ['keydown','pointerdown','click'])addEventListener(type,unlock,true);
  sound.onclick=toggle;
  horn.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    horn.setPointerCapture(e.pointerId);
    press(e.pointerId);
  });
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||!driverView()||!canHonk())return;
    const r=canvas.getBoundingClientRect();
    point.set((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height);
    ray.setFromCamera(point,cam);
    if(!ray.intersectObjects(pads,true).length)return;
    e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);press(e.pointerId);
  },true);
  for(const target of [horn,canvas])for(const type of ['pointerup','pointercancel','lostpointercapture'])
    target.addEventListener(type,e=>release(e.pointerId));
  addEventListener('keyup',e=>{if(e.code==='KeyH')release('key')});
  addEventListener('blur',()=>release());
  document.addEventListener('visibilitychange',refresh);
  dialog.addEventListener('close',refresh);
  new MutationObserver(refresh).observe(dialog,{attributes:true,attributeFilter:['open']});
  addEventListener('pagehide',e=>{release();if(!e.persisted)audio.dispose();else audio.mute(true)});
  addEventListener('pageshow',refresh);
  refresh();
  return {
    toggle,press:()=>press('key'),status:audio.status,
    reset(){release();audio.reset()},
    update(state,dt){
      horn.disabled=!canHonk()||!enabled;
      if(hold!==null&&horn.disabled)release();
      audio.update(state,dt);
    }
  };
}
