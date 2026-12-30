import {assetURL} from './assets.js';
import {fieldCues,output,renderVoice,rotor,stereo} from './fieldAudio.js';

// Initialise the output device while the scene is loading. Opening a cold
// device can stall the first camera gesture. Keep the graph empty and the
// context suspended until the player interacts, including on host re-entry.
export function createAudio(){
 let ctx=null,master=null,muted=false,disposed=false,loop=null;
 const cue=fieldCues(),buffers={},voices=new Set(),controller=new AbortController();
 let listenerTime=-1,lastLoop=-100;
 function open(){
  const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(AC)try{return new AC()}catch{/* Retry from a gesture on restricted devices. */}
  return null
 }
 if(!globalThis.document?.hidden){
  ctx=open();
  if(ctx?.state==='running')ctx.suspend().catch(()=>{})
 }
 function unlock(){
  if(muted||disposed)return;
  const c=ctx??=open();
  if(!c)return;
  if(!master){
   try{
    master=output(c,c.destination);
    for(const key of ['cannon','explosion','gunshot','heli']){
     fetch(assetURL('sfx/'+key+'.ogg'),{signal:controller.signal}).then(async res=>{
      if(!res.ok||disposed||ctx!==c)return;
      const data=await res.arrayBuffer();
      if(!disposed&&ctx===c)buffers[key]=await c.decodeAudioData(data)
     }).catch(()=>{})
    }
   }catch{c.close().catch(()=>{});ctx=master=null;return}
   // Resume even when a just-requested suspension has not yet settled.
   c.resume().catch(()=>{})
  }else if(c.state==='suspended'||c.state==='interrupted')c.resume().catch(()=>{})
 }
 function setMuted(v){
  muted=!!v;
  if(!muted)unlock();
  if(master&&ctx)master.gain.setTargetAtTime(muted?0:.62,ctx.currentTime,.037)
 }
 function helicopter({amp=0,cutoff=800,pan=0}={}){
  if(!loop&&buffers.heli&&amp>.014){
   const src=ctx.createBufferSource(),tone=ctx.createBiquadFilter(),gain=ctx.createGain();
   src.buffer=buffers.heli;src.loop=true;tone.type='lowpass';
   gain.gain.value=0;src.connect(tone);tone.connect(gain);
   loop={src,tone,gain,stereo:stereo(ctx,gain,master,pan)};
   src.start()
  }
  if(!loop)return;
  const t=ctx.currentTime;
  loop.gain.gain.setTargetAtTime(amp<.009?0:amp,t,.15);
  loop.tone.frequency.setTargetAtTime(cutoff,t,.12);
  loop.stereo?.pan.setTargetAtTime(pan,t,.12)
 }
 function reset(){
  cue.reset();listenerTime=-1;lastLoop=-100;
  if(loop)helicopter();
  for(const v of voices)try{v.stop()}catch{}
  voices.clear()
 }
 function update(g,rig){
  const s=g.s;
  if(!s||!master||!ctx||ctx.state!=='running'||disposed||muted)return;
  const time=ctx.currentTime;
  const map=!!g.big;
  const point=map?{x:g.mx,z:g.mz0}:rig;
  if(s.time<listenerTime-.12||listenerTime>=0&&s.time-listenerTime>1.1)reset();
  listenerTime=s.time;
  if(!g.paused&&s.win<0)for(const a of cue.draw(s,point,map)){
   if(voices.size>=26)break;
   const v=renderVoice(ctx,master,buffers[a.name],a,time);
   if(v){voices.add(v);v.onended=()=>voices.delete(v)}
  }
  if(time-lastLoop>=.075){
   lastLoop=time;
   helicopter(map||g.paused||s.win>=0?undefined:rotor(s,rig))
  }
 }
 function dispose(){
  if(disposed)return;
  disposed=true;controller.abort();reset();
  loop?.src.stop();loop=null;ctx?.close().catch(()=>{});
  ctx=null;master=null
 }
 return {unlock,setMuted,muted:()=>muted,playOrder(){},update,reset,dispose}
}
