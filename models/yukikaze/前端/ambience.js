// SPDX-License-Identifier: MIT
import {audioOutput} from './effects.js';
import {Ferry,Engine} from './field.js';

export function shipAmbience(){
 let live=false,wind,engine,loading=false,lastHorn=-10,waterSample,lastImpact=-1;
 // Use overlapping ends instead of a discontinuity at every revolution.
 async function layer(ctx,bus,encoded){
   const src=ctx.createBufferSource(),lp=ctx.createBiquadFilter(),level=ctx.createGain();
   lp.type='lowpass';lp.Q.value=.46;level.gain.value=0;
   const raw=await ctx.decodeAudioData(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer);
   const n=raw.length,m=Math.floor(raw.sampleRate*.72),trim=Math.floor(raw.sampleRate*.066);
   const length=n-m-trim*2,clip=ctx.createBuffer(raw.numberOfChannels,length,raw.sampleRate);
   for(let ch=0;ch<clip.numberOfChannels;ch++){
     const x=raw.getChannelData(ch),y=clip.getChannelData(ch);
     y.set(x.subarray(trim,trim+length));
     for(let i=0;i<m;i++){
       const a=i/m*Math.PI*.5;
       y[i]=x[i+trim]*Math.sin(a)+x[i+trim+length]*Math.cos(a);
     }
   }
   src.buffer=clip;src.loop=true;
   src.connect(lp).connect(level).connect(bus);src.start();
   return (gain,speed,freq)=>{
     const t=ctx.currentTime;
     src.playbackRate.setTargetAtTime(speed,t,.36);
     level.gain.setTargetAtTime(gain,t,.13);
     lp.frequency.setTargetAtTime(freq,t,.13);
   };
 }
 function update(on,state,inside){
   const {audio,bus}=audioOutput();live=on;
   if(!audio)return;
   if(!loading&&bus.gain.value&&on){
     loading=true;
     Promise.all([layer(audio,bus,Ferry),layer(audio,bus,Engine)]).then(([w,e])=>{wind=w;engine=e}).catch(e=>console.warn('现场音解码失败',e));
   }
   const v=Math.min(1,Math.abs(state.speed)/16),d=Math.abs(state.telegraph);
   const muted=!live||document.hidden;
   wind?.(muted?0:(inside?.195:.75)*(.16+v*.8+Math.abs(state.turn)*1.4),.84+.28*v,inside?1200:11500);
   engine?.(muted?0:(inside?.53:.38)*(.35+.44*v+.39*d),.62+.25*v+.24*d,inside?1150:2350);
 }
 function horn(){
   const {audio:c,bus}=audioOutput();
   if(!c||!bus.gain.value||c.currentTime-lastHorn<1.65)return;
   const t=lastHorn=c.currentTime;
   for(const [f,amp] of [[94,.31],[141.2,.224],[188,.13],[284,.061],[377,.027],[474,.016]]){
     const o=c.createOscillator(),g=c.createGain();
     o.frequency.setValueAtTime(f*.95,t);o.frequency.exponentialRampToValueAtTime(f,t+.147);
     o.frequency.linearRampToValueAtTime(f*.993,t+1.13);o.frequency.linearRampToValueAtTime(f*.94,t+1.43);
     g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+.094);g.gain.linearRampToValueAtTime(amp*.86,t+1);
     g.gain.exponentialRampToValueAtTime(.0001,t+1.91);o.connect(g).connect(bus);
     o.start(t);o.stop(t+2);
   }
 }
 function impact(main,dist){
   const {audio:c,bus}=audioOutput();if(!c||!bus.gain.value||c.currentTime-lastImpact<(main?.061:.2))return;
   lastImpact=c.currentTime;
   if(!waterSample){
     waterSample=c.createBuffer(1,Math.round(c.sampleRate*1.42),c.sampleRate);
     const x=waterSample.getChannelData(0);let q=0;
     for(let i=0;i<x.length;i++){const t=i/c.sampleRate;q+=.036*(2*Math.random()-1-q);
       x[i]=Math.min(1,t*42)*(2.2*q*Math.exp(-t*4)+(.27*Math.random()-.135)*Math.exp(-t*2.9));
     }
   }
   const g=c.createGain(),o=c.createBufferSource();o.buffer=waterSample;
   o.playbackRate.value=main?.87:1.8;g.gain.value=(main?.93:.24)/(1+dist/150);
   o.connect(g).connect(bus);o.start(c.currentTime+.087);
 }
 return {update,horn,impact};
}
