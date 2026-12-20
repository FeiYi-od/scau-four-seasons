// SPDX-License-Identifier: GPL-3.0-only
// Offline half-duplex radio. Dispatch uses the simulated bus state only.
// Optional voice is confined to other opted-in tabs for this same local page.
import {Vector2,Vector3,Raycaster} from 'three';

export function radioControls({node,run,canvas,cam,el,view}){
  const handset=node('Radio.Handset'),ptt=node('Radio.PTT');
  const jack=node('Radio.Plug'),cord=node('Radio.Cable'),up=new Vector3(0,1,0);
  const tx=node('Radio.TX'),rx=node('Radio.RX'),dir=new Vector3();
  const base=handset.position.clone(),raised=new Vector3(...handset.userData.raised_gltf);
  const button=el('radio'),label=el('radioStatus'),voice=el('localVoice');
  for(const light of [tx,rx]){
    light.traverse(o=>{if(o.isMesh)o.material.emissiveIntensity=3});
  }
  const released=ptt.position.clone(),press=new Vector3(...ptt.userData.press_gltf);
  const channelName='zijing/01/'+location.pathname;
  let level=7,previous=7,output;
  let active=null,lift=0,receive=0,delay=0,ctx,channel,session,player,voiceLine,timeout,hide;
  const ray=new Raycaster(),mouse=new Vector2();
  function message(text){
    clearTimeout(hide);label.textContent=text;
    hide=setTimeout(()=>{if(!active)label.textContent=''},5000);
  }
  function sound(){
    if(!window.AudioContext)return;
    ctx??=new AudioContext();
    if(!output){output=ctx.createGain();output.gain.value=level/10;output.connect(ctx.destination)}
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  }
  function chirp(f){
    if(!ctx)return;
    const osc=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime;
    osc.frequency.value=f;gain.gain.setValueAtTime(.038,now);
    gain.gain.exponentialRampToValueAtTime(.0001,now+.095);
    osc.connect(gain).connect(output);osc.start(now);osc.stop(now+.1);
  }
  function stopPlayback(){
    receive=delay=0;
    if(voiceLine){speechSynthesis.cancel();voiceLine=null}
    if(player){player.stop();player=null}
  }
  function dispatch(){
    receive=2.5;chirp(1090);
    const text=run.busy?'已收到，等候乘客上下车':!run.secured?'已收到，请确认全员系好安全带':
      run.emptyEndpoint?'已收到，端点空车可停放':'收到，前往'+run.stop.name+'，车上'+run.riders.length+'人';
    message('01　调度模拟 · '+text);
    // Never pass the announcement to a remote speech service.
    const synth=window.speechSynthesis,local=synth?.getVoices().find(v=>v.localService&&/^zh[-_]CN/i.test(v.lang));
    if(local&&level){
      voiceLine=new SpeechSynthesisUtterance(text);
      voiceLine.volume=level/10;voiceLine.voice=local;voiceLine.lang=local.lang;synth.speak(voiceLine);
      voiceLine.onend=()=>{voiceLine=null};
    }
  }
  function closeVoice(){
    channel?.close();channel=null;
    voice.textContent='双页语音 · 关';voice.setAttribute('aria-pressed','false');
  }
  async function incoming(event){
    const data=event.data,source=channel;
    if(active||!run.driverFree||!(data instanceof Blob)||data.size>1500000||!ctx)return;
    try{
      const buffer=await ctx.decodeAudioData(await data.arrayBuffer());
      if(active||!run.driverFree||source!==channel||buffer.duration>10)return;
      stopPlayback();player=ctx.createBufferSource();player.buffer=buffer;
      player.connect(output);player.start();
      const current=player;player.onended=()=>{if(player===current)player=null};
      receive=buffer.duration;message('01　接收中 · 本机试驾页');
    }catch{message('无法播放本次语音')}
  }
  voice.onclick=()=>{
    if(!run.driverFree||active)return;
    stopPlayback();
    if(channel){closeVoice();message('已切回模拟调度');return}
    if(!(navigator.mediaDevices?.getUserMedia&&window.BroadcastChannel&&window.MediaRecorder&&window.AudioContext)){
      message('此浏览器不支持本机语音，仍可模拟调度');return;
    }
    if(!confirm('开启本机双页语音？另一个相同试驾页也需开启。按住 V 或对讲键时才使用麦克风，松开后把最多 8 秒的语音发给本浏览器中同一地址且已开启的试驾页。不会上传或保存录音。'))return;
    sound();
    try{channel=new BroadcastChannel(channelName)}catch{message('无法打开双页语音');return}
    channel.onmessage=incoming;
    voice.textContent='双页语音 · 开';voice.setAttribute('aria-pressed','true');
    message('01　已开启 · 按住 V 录音，松开发送');
  };
  async function startRecording(ticket){
    let stream;
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(session!==ticket){stream.getTracks().forEach(t=>t.stop());return}
      const recorder=new MediaRecorder(stream);
      ticket.recorder=recorder;
      recorder.ondataavailable=({data})=>{
        if(ticket.send&&ticket.channel===channel&&data.size&&data.size<=1500000)channel.postMessage(data);
      };
      recorder.start();message('01　正在录音 · 松开发送，最长 8 秒');
    }catch{
      stream?.getTracks().forEach(t=>t.stop());
      if(session===ticket){finish(active,true);closeVoice();message('未能启用麦克风，已切回模拟调度')}
    }
  }
  function volume(point){
    // Convert from glTF to mic face coordinates, including its 3:4 mounting angle.
    const p=handset.worldToLocal(point);
    const u=.8*p.x+.6*p.z,v=.6*p.x-.8*p.z;
    if(Math.abs(u+.012)<.008&&Math.abs(v-.038)<.013){
      level=Math.max(0,Math.min(10,level+(v<.038?1:-1)));
    }else if(Math.hypot(u-.009,v-.038)<.011){
      level=level?0:previous;
    }else return false;
    if(level)previous=level;
    else if(voiceLine){speechSynthesis.cancel();voiceLine=null}
    sound();
    if(output)output.gain.value=level/10;
    chirp(550+level*60);message(level?'01　对讲音量 '+level+' / 10':'01　接收静音');
    return true;
  }
  function begin(key){
    if(run.personal||!run.driverFree||active!==null)return;
    sound();stopPlayback();active=key;chirp(760);
    button.setAttribute('aria-pressed','true');
    if(channel){
      message('01　等待麦克风 · 松开取消');
      session={channel,send:false};startRecording(session);
    }else message('01　呼叫模拟调度 · 松开上报车况');
    timeout=setTimeout(()=>finish(key),8000);
  }
  function finish(key,cancel=false){
    if(active===null||active!==key)return;
    active=null;clearTimeout(timeout);button.setAttribute('aria-pressed','false');
    if(session){
      const t=session;session=null;
      if(t.recorder){
        t.send=!cancel&&run.driverFree;
        if(t.recorder.state!=='inactive')t.recorder.stop();
        t.recorder.stream.getTracks().forEach(track=>track.stop());
      }
      message(t.send?'01　已发往本机对讲频道':'已取消录音');
    }else if(!cancel){delay=.4;message('01　车况已发出')}
    else message('');
  }
  function cancel(){finish(active,true);stopPlayback()}
  window.addEventListener('keydown',e=>{
    if(e.code==='KeyV'&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey)begin('V');
  });
  window.addEventListener('keyup',e=>{if(e.code==='KeyV')finish('V')});
  window.addEventListener('blur',()=>finish(active,true));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finish(active,true)});
  window.addEventListener('pagehide',()=>{cancel();closeVoice()});
  for(const target of [button,canvas]){
    target.addEventListener('pointerdown',e=>{
      if(run.personal||!run.driverFree||e.button!==0||active!==null)return;
      if(target===canvas){
        if(![1,4,5].includes(view()))return;
        const r=canvas.getBoundingClientRect();
        mouse.set((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height);
        ray.setFromCamera(mouse,cam);
        const hit=ray.intersectObject(handset,true)[0];
        if(!hit)return;
        if(volume(hit.point)){e.stopImmediatePropagation();return}
      }
      e.stopImmediatePropagation();target.setPointerCapture(e.pointerId);begin(e.pointerId);
    },true);
    target.addEventListener('pointerup',e=>finish(e.pointerId));
    for(const event of ['pointercancel','lostpointercapture'])target.addEventListener(event,e=>finish(e.pointerId,true));
  }
  function tick(dt){
    if(run.parked||run.door){
      if(channel||active!==null||receive||delay){cancel();closeVoice();message('')}
    }else if(delay>0){
      delay=Math.max(0,delay-dt);if(!delay)dispatch();
    }
    receive=Math.max(0,receive-dt);
    const target=active!==null||receive>0||delay>0;
    lift=Math.max(0,Math.min(1,lift+(target?dt:-dt)*3.6));
  }
  function pose(){
    const t=lift*lift*(3-2*lift),sending=active!==null;
    handset.position.lerpVectors(base,raised,t);
    handset.position.y+=.34*t*(1-t);
    handset.rotation.set(handset.userData.tilt_rad*t,handset.userData.twist_rad*t,0,'XYZ');
    ptt.position.copy(released).addScaledVector(press,sending?1:0);
    tx.scale.setScalar(sending?1:0);rx.scale.setScalar(receive>0&&!sending?1:0);
    dir.copy(jack.position).applyQuaternion(handset.quaternion).add(handset.position).sub(cord.position);
    cord.scale.y=dir.length()/cord.userData.rest_m;
    cord.quaternion.setFromUnitVectors(up,dir.normalize());
    voice.disabled=!run.driverFree||sending;
    button.textContent=sending?'V　发射':receive?'V　接收':'V　对讲';
    button.classList.toggle('on',sending||receive>0);
    return {level,tx:tx.scale.x,rx:rx.scale.x,lift:t,cable:cord.scale.y,pressed:ptt.position.distanceTo(released)};
  }
  return {tick,pose,cancel,inUse:()=>active!==null||lift>0||delay>0||receive>0};
}
