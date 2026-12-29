// Each cue samples the shared 48 kHz effects reel using offsets in seconds.
import {giantCuts} from './giantCuts.mjs'
const rate=48000
const cuts={latch:[0,.81],rise:[1.19,2.84],boom:[4.30,5.32],build:[6.054,7.60],stream:[7.60,9.98],impact:[9.98,11.56]}
// Each layer is [source, level, pitch ratio, delay, trim, duration].
// Negative ratios read backwards, used for the receding light on reversion.
const patches={
 powerStart:[['boom',.22,.79],['build',.37,.73],['stream',.11,-1.15,.6,.24,1.46]],
 powerFire:[['impact',.64,1.29],['stream',.34,.8,0,0,.87]],
 skyStart:[['rise',.49,1.44],['build',.53,1.09,.39]],
 skyFire:[['stream',.49,2.06,0,0,.71],['rise',.37,1.71]],
 slashStart:[['latch',.51,-1.69,0,.1],['build',.37,2.18]],
 slashFire:[['stream',.43,2.21,0,0,.26]],
 shieldStart:[['rise',.52,1.24],['latch',.31,1.29]],
 shieldFire:[['stream',.17,-.83,0,.05,2.24],['rise',.36,-1.21,1.34,.25]],
 flashStart:[['build',.38,1.56]],
 flashFire:[['rise',.67,1.18],['latch',.38,1.65,.22],['latch',.28,1.47,.49],['latch',.23,1.39,.75]],
 cutterStart:[['latch',.49,-1.89,0,.075]],
 cutterFire:[['stream',.55,2.68,0,.22,.43],['rise',.28,2.49,.12,.34,.43]],
 freezeStart:[['rise',.34,1.64,0,.18,.98]],
 freezeFire:[['stream',.38,-1.68,0,.18,1.07],['latch',.27,2.13,.31,.13,.36]],
 dartStart:[['build',.37,2.5,0,.12,.54]],
 dartFire:[['stream',.46,2.18,0,.31,.195],['latch',.27,-2.83,0,.08,.17]],
 cycloneStart:[['stream',.27,-1.41,0,.77,.81]],
 cycloneFire:[['rise',.46,.91,0,.16,1.17],['stream',.34,1.36,.16,.36,.73]],
 burstStart:[['boom',.34,.86],['build',.49,1.34]],
 burstFire:[['impact',.46,1.16],['stream',.49,.96,.045,.16,.86]],
 pickup:[['latch',.46,1.19,0,.17]],
 lift:[['build',.28,-1.44,0,.94,.42]],
 open:[['latch',.67,1],['latch',.13,.88,.046]],
 ignite:[['rise',.69,.98],['rise',.26,.69,.17],['build',.17,-.8,.64,.26,.64]],
 expand:[['impact',.24,.68],['stream',.095,.81,.17,.31,1.37]],
 land:[['boom',.76,.84],['boom',.23,.63,.095]],
 multiShift:[['build',.38,1.65],['rise',.51,1.62,.43]],
 powerShift:[['build',.37,1.72],['boom',.61,1.18,.68],['stream',.23,.94,.69,0,.65]],
 skyShift:[['build',.42,1.96],['latch',.50,1.59,.63],['rise',.56,1.76,.57]],
 gather:[['latch',.44,1.35,0,.16],['stream',.17,-1.42,.46,.24,1.56],['rise',.24,.93,.34]],
 charge:[['build',.69,1.045],['build',.24,1.31,.177],['latch',.2,-1.2,.64]],
 fire:[['stream',.64,1.57,0,0,1.46],['stream',.31,.82,.016,0,1.41]],
 sustain:[['stream',.46,1.29,0,.5,.57],['stream',.32,.9,0,.8,.57]],
 quickFire:[['stream',.55,1.58,0,.07,.55],['rise',.27,2.1,0,.13,.44]],
 hit:[['impact',.52,.87],['boom',.38,.74,.025]],
 revert:[['build',.41,-.82],['rise',.42,-1.16,.04,.21],['latch',.32,.78,1.19,.17]],
 punch:[['stream',.33,1.74,0,.64,.29],['latch',.22,.62,.22,.27,.19]],
 kick:[['build',.53,1.5,.16,.62,.31],['boom',.19,1.36,.42,.04,.29]],
 dive:[['stream',.22,.83,0,.67,.64]],
 jump:[['build',.24,1.8,0,.43,.46]],
 close:[['latch',.33,.72,0,0,.215]]
}
function sampleBank(bytes,foley){
 const view=new DataView(bytes)
 if(view.getUint32(24,true)!==rate||view.getUint16(22,true)!==1||view.getUint16(34,true)!==16||view.getUint32(36)!==0x64617461)throw Error('Bad effects WAV')
 const pcm=new Int16Array(bytes,44),bank={}
 for(const [name,layers] of Object.entries(patches)){
   const data=new Float32Array(rate*4)
   let used=0
   for(const [sound,level,speed,delay=0,trim=0,limit=4] of layers){
     const [a,b]=cuts[sound],start=(speed>0?a+trim:b-trim)*rate
     const length=Math.floor(Math.min(limit,(b-a-trim)/Math.abs(speed))*rate)
     const offset=Math.round(delay*rate)
     for(let i=0;i<length;i++){
       const t=start+i*speed,n=Math.floor(t),f=t-n
       const envelope=Math.min(1,i/144,(length-1-i)/Math.min(3400,length*.14))
       data[offset+i]+=level*envelope*((1-f)*pcm[n]+f*pcm[n+1])/32768
     }
     used=Math.max(used,offset+length)
   }
   const gain=({pickup:1.65,lift:2.9,open:1.6,ignite:1.55,expand:1.2,shift:1.25,gather:1.4,jump:2.1,revert:1.25})[name]??1
   bank[name]=data.slice(0,used).map(v=>v*gain)
 }
 if(foley){
   const header=new DataView(foley)
   if(header.getUint32(24,true)!==rate||header.getUint16(22,true)!==1||header.getUint16(34,true)!==16||header.getUint32(36)!==0x64617461)throw Error('Bad Foley WAV')
   const data=new Int16Array(foley,44)
   for(const [name,[start,end]] of Object.entries(giantCuts)){
     if(end>data.length||end<=start)throw Error('Missing Foley cue '+name)
     bank[name]=Float32Array.from(data.subarray(start,end),v=>v/32768)
   }
 }
 return bank
}
export async function actionSound(){
 let ctx,master
 const samples=new Map(),voices=new Set()
 const read=async file=>{
   const response=await fetch(new URL(file,import.meta.url))
   if(!response.ok)throw Error(file+' '+response.status)
   return response.arrayBuffer()
 }
 const [main,foley]=await Promise.all([read('./field-sfx.wav'),read('./giant-sfx.wav').catch(e=>{console.warn('动作拟音载入失败',e)})])
 const bank=sampleBank(main,foley)
 function unlock(){
   const Audio=globalThis.AudioContext||globalThis.webkitAudioContext
   if(!Audio)return
   try {
     if(!ctx||ctx.state==='closed'){
       ctx=new Audio({latencyHint:'interactive'});samples.clear()
       // Soft limiting retains the short contact attack.
       master=ctx.createWaveShaper()
       master.curve=Float32Array.from({length:4097},(_,i)=>.94*Math.tanh(1.34*(i/2048-1)))
       master.connect(ctx.destination)
     }
     if(ctx.state!=='running')ctx.resume().catch(()=>{})
   }catch{ctx=undefined}
 }
 function play(name,level=1,ratio=1,pan=0){
   if(!ctx||document.hidden||!bank[name])return
   if(!samples.has(name)){
     const data=bank[name],sample=ctx.createBuffer(1,data.length,rate)
     sample.copyToChannel(data,0);samples.set(name,sample)
   }
   const source=ctx.createBufferSource(),gain=ctx.createGain()
   source.buffer=samples.get(name)
   source.playbackRate.value=ratio
   gain.gain.value=level
   const stereo=ctx.createStereoPanner()
   stereo.pan.value=pan
   source.connect(gain).connect(stereo).connect(master)
   const voice={source,gain}
   voices.add(voice)
   source.onended=()=>{source.disconnect();gain.disconnect();stereo.disconnect();voices.delete(voice)}
   source.start()
 }
 function stop(){
   for(const {source,gain} of voices){
     const t=ctx.currentTime
     gain.gain.setValueAtTime(gain.gain.value,t);gain.gain.linearRampToValueAtTime(0,t+.016)
     source.stop(t+.017)
   }
   voices.clear()
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 return {play,unlock,stop}
}
