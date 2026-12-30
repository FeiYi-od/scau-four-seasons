// All four recordings are original. Use a single output stage, also for transients.
export function sound(){
 let ctx,lim,mix,muted=false,soft=false
 const music=new Audio('assets/theme.ogg'),rain=new Audio('assets/rain.ogg'),breath=new Audio('assets/breath.ogg')
 music.loop=rain.loop=true
 const strike=new Audio('assets/horror.ogg')
 const tracks=[music,rain,breath,strike]
 let pan,goal=.38,room=0
 function init(){
  if(ctx){ctx.resume();return}
  ctx=new AudioContext()
  lim=ctx.createDynamicsCompressor();lim.threshold.value=-18;lim.ratio.value=7;lim.attack.value=.004
  mix=ctx.createGain();mix.gain.value=muted?0:.64;mix.connect(lim);lim.connect(ctx.destination)
  pan=ctx.createStereoPanner();pan.connect(mix)
  tracks.forEach((a,i)=>{a.volume=[.29,.38,.5,.32][i];ctx.createMediaElementSource(a).connect(i===2?pan:mix)})
  for(const a of [music,rain])a.play().catch(()=>{})
 }
 function cue(freq=75,len=.75,level=.33,side=0,end=29){
  if(!ctx)return
  const t=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain(),p=ctx.createStereoPanner()
  p.pan.value=side;o.type='triangle';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(end,t+len)
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(level,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+len)
  o.connect(g);g.connect(p);p.connect(mix);o.start(t);o.stop(t+len+.01)
 }
 function tap(side=1){cue(1240,.15,.18,side,204);cue(175,.26,.32,side,83)}
 function hiss(side=1){
  if(!ctx)return
  pan.pan.value=side*.82;breath.pause();breath.currentTime=0;breath.volume=soft?.12:.54;breath.play().catch(()=>{})
 }
 function sting(){
  if(!ctx||soft||muted)return
  strike.pause();strike.currentTime=0;strike.play().catch(()=>{})
 }
 function stop(){breath.pause();strike.pause()}
 function tick(dt,dread){
  goal=dread?.035:.37*(1-room)
  music.volume=Math.min(1,Math.max(0,music.volume+(goal-music.volume)*Math.min(dt*2,1)))
  rain.volume=dread?.09:.28-.216*room
 }
 function update(){if(mix)mix.gain.setTargetAtTime(muted||document.hidden?0:soft?.43:.68,ctx.currentTime,.05)}
 document.addEventListener('visibilitychange',update)
 return {room(v){room=Math.max(0,Math.min(1,v))},init,cue,tap,hiss,sting,stop,tick,mute(n){muted=n;update()},soft(n){soft=n;if(n){strike.pause();breath.volume=.12}update()}}
}
