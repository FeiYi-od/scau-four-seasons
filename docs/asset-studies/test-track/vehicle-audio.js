// SPDX-License-Identifier: GPL-3.0-only
// Electric shuttle. All samples are synthesized locally at the context's rate.
const cycle=Math.PI*2;
const clamp=(x,upper=1)=>Math.max(0,Math.min(upper,x));
const wave=(hz,t)=>Math.sin(cycle*hz*t);

function synth(ctx,destination){
  const rate=ctx.sampleRate;
  const volume=ctx.createGain(),mix=ctx.createGain();
  const filter=(type,frequency,q=.67)=>{
    const f=ctx.createBiquadFilter();
    f.type=type;f.frequency.value=frequency;f.Q.value=q;
    return f;
  };
  const air=filter('lowpass',6000),limit=ctx.createWaveShaper();
  // Leave headroom if the horn, brakes and station chime coincide.
  limit.curve=Float32Array.from({length:4097},(_,i)=>.65*Math.tanh((i/2048-1)*1.65));
  mix.connect(filter('highpass',35)).connect(air).connect(limit).connect(volume).connect(destination);
  const sources=new Set();
  function play(source,output){
    source.connect(output);
    sources.add(source);
    source.onended=()=>sources.delete(source);
    source.start();
  }
  function layer(source){
    const node=ctx.createGain();
    node.gain.value=0;
    source.connect(node).connect(mix);
    return node.gain;
  }
  function tone(frequency,partials){
    const source=ctx.createOscillator();
    source.frequency.value=frequency;
    source.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(partials.length+1),
      Float32Array.from([0,...partials])));
    const gain=layer(source);
    sources.add(source);
    source.start();
    return {pitch:source.frequency,gain};
  }
  // A fixed sequence gives reproducible offline renders without loading samples.
  let seed=171;
  function noise(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/2147483648-1;
  }
  function sample(duration,fn,channels=1){
    const buffer=ctx.createBuffer(channels,Math.ceil(duration*rate),rate);
    for(let j=0;j<channels;j++){
      const data=buffer.getChannelData(j);
      for(let i=0;i<data.length;i++)data[i]=fn(i/rate);
    }
    return buffer;
  }
  function cue(buffer,pitch=1){
    const source=ctx.createBufferSource();
    source.buffer=buffer;source.playbackRate.value=pitch;
    play(source,mix);
  }
  const motor=tone(56,[1,.36,.08,.13,.04,.025]);
  const gear=tone(220,[1,.07,.04]);
  const tyres=ctx.createBufferSource();
  tyres.loop=true;tyres.buffer=sample(3.17,noise,2);
  const tread=filter('lowpass',650),scrub=filter('bandpass',1170,1.3);
  const breeze=filter('bandpass',2400,.79);
  const road=layer(tread),friction=layer(scrub),wind=layer(breeze);
  tyres.connect(scrub);tyres.connect(breeze);play(tyres,tread);
  const horns=[tone(405,[.73,1,.56,.24,.17,.07]),tone(506,[.9,1,.46,.26,.08,.06])];
  let hornUntil=0;
  function horn(pressed){
    const now=ctx.currentTime;
    // A short tap still excites the horn diaphragms. A second press cancels
    // the pending release without restarting either oscillator.
    if(pressed)hornUntil=now+.068;
    const at=pressed?now:Math.max(hornUntil,now);
    horns.forEach(({pitch,gain},i)=>{
      if(pressed){
        pitch.cancelScheduledValues(now);
        gain.cancelScheduledValues(now);
      }
      pitch.setTargetAtTime((i?506:405)*(pressed?1:.978),at,.022);
      gain.setTargetAtTime(pressed?(i?.154:.18):0,at,pressed?.009:.024);
    });
  }
  // Two short contacts in the buckle, then a damped metal and plastic body.
  function impact(t){
    if(t<0)return 0;
    return (1-Math.exp(-3500*t))*(noise()*.2*Math.exp(-305*t)+
      wave(2840,t)*.071*Math.exp(-157*t)+wave(472,t)*.123*Math.exp(-80*t));
  }
  const click=sample(.13,t=>.55*impact(t)+impact(t-.024));
  const release=sample(.13,t=>.8*impact(t)+.41*impact(t-.046));
  function bell(t,hz){
    if(t<0)return 0;
    return .097*(1-Math.exp(-155*t))*Math.exp(-5.7*t)*
      (wave(hz,t)+.16*wave(hz*2.008,t)+.086*wave(hz*3.97,t));
  }
  const stop=sample(1.48,t=>bell(t,740)+bell(t-.236,587));
  const reverse=sample(.276,t=>.061*clamp(t/.012)*clamp((.276-t)/.036)*
    (wave(924,t)+.14*wave(1848,t)));

  let lastBelts=0,stopping=false,nextAlert=0,lastSpeed=0;
  function update(state,dt){
    const now=ctx.currentTime;
    const {speed=0,steer=0,parked=false,interior=false,belted=0}=state;
    const v=parked?0:Math.abs(speed),roll=clamp(v/.78),pace=clamp(v/11);
    const acceleration=state.acceleration??(dt>0?(speed-lastSpeed)/dt:0);
    lastSpeed=speed;
    const force=acceleration*Math.sign(speed),load=clamp(force/2.8);
    const regen=clamp(-force/5),braking=clamp(+state.brake||0);
    const turning=clamp(Math.abs(steer)*2.3);
    // Smooth at audio rate. Keep the shaft frequency speed-locked even as
    // torque changes its loudness and the transmission's upper harmonics.
    air.frequency.setTargetAtTime(interior?4650:6950,now,.085);
    mix.gain.setTargetAtTime(interior?.96:.78,now,.075);
    motor.pitch.setTargetAtTime(48+17.4*v,now,.034);
    motor.gain.setTargetAtTime(roll*(.038+.022*pace+.05*load+.015*regen),now,.047);
    gear.pitch.setTargetAtTime(188+76*v,now,.039);
    gear.gain.setTargetAtTime(roll*(.005+.018*load+.011*regen),now,.055);
    tyres.playbackRate.setTargetAtTime(.71+.41*pace,now,.063);
    tread.frequency.setTargetAtTime(315+685*pace,now,.07);
    road.setTargetAtTime(Math.sqrt(pace)*.41,now,.056);
    wind.setTargetAtTime(pace*pace*.12,now,.099);
    scrub.frequency.setTargetAtTime(775+755*pace,now,.052);
    friction.setTargetAtTime(roll*(.195*braking+.08*turning*pace),now,.039);
    if(!parked){
      if(belted!==lastBelts)cue(belted>lastBelts?click:release,.96+(belted%4)*.026);
      if(state.stopping&&!stopping)cue(stop);
      if(speed<-.15&&now>=nextAlert){cue(reverse);nextAlert=now+.93}
    }
    lastBelts=belted;stopping=!!state.stopping;
  }
  function reset(){
    lastBelts=lastSpeed=nextAlert=0;stopping=false;
    for(const source of sources)if(source.buffer&&!source.loop)source.stop();
    horn(false);update({parked:true},0);
  }
  function dispose(){
    volume.disconnect();
    for(const source of sources)source.stop();
    sources.clear();
  }
  return {volume:volume.gain,horn,update,reset,dispose};
}

// Call unlock from a user gesture. An injected context is for offline renders
// and remains owned by the caller. All levels are local to this vehicle.
export function vehicleAudio({context,destination}={}){
  let ctx=context,engine,pressed=false,muted=false,level=.72,disposed=false;
  function output(){
    if(engine)engine.volume.setTargetAtTime(muted?0:level,ctx.currentTime,.012);
  }
  async function unlock(){
    if(disposed)return false;
    if(!ctx){
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!Audio)return false;
      try{ctx=new Audio()}catch{return false}
    }
    if(!engine){
      engine=synth(ctx,destination||ctx.destination);
      engine.volume.value=muted?0:level;
    }
    if(ctx.startRendering)return true;
    if(ctx.state!=='running'){
      try{await ctx.resume()}catch{return false}
    }
    return ctx.state==='running';
  }
  function horn(value){
    const on=!!value&&!muted&&!!engine;
    if(pressed===on)return;
    pressed=on;engine?.horn(on);
  }
  function mute(value){
    muted=!!value;
    if(muted)horn(false);
    output();
  }
  function volume(value){
    if(Number.isFinite(value)){level=clamp(value);output()}
    return level;
  }
  function update(state,dt){
    if(state.parked)horn(false);
    engine?.update(state,dt);
  }
  function reset(){pressed=false;engine?.reset()}
  function dispose(){
    if(disposed)return;
    disposed=true;pressed=false;
    engine?.dispose();engine=null;
    if(!context&&ctx)ctx.close().catch(()=>{});
  }
  return {unlock,update,horn,mute,volume,reset,dispose,
    status:()=>({running:!disposed&&ctx?.state==='running',muted,volume:level,horn:pressed})};
}
