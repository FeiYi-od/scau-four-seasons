// A listener at the current camera. Use filtered render snapshots only.
// Camera right in Three.js is forward cross world-up.
export function placement(rig,map,x,z){
 if(!Number.isFinite(x)||!Number.isFinite(z))return {gain:0,pan:0,cutoff:1000};
 const a=rig?.angle||0,d=map?430:Math.max(4,rig?.d||12);
 const dx=x-(rig?.x||0),dz=z-(rig?.z||0),r=Math.sqrt(dx*dx+dz*dz+d*d*.29);
 const lateral=map?dx:-Math.cos(a)*dx+Math.sin(a)*dz;
 const pan=Math.max(-.92,Math.min(.92,lateral/Math.max(4,r)))*(map?.52:.94);
 const gain=(map?.37:1)/(1+(r/96)**1.45);
 return {gain,pan,cutoff:Math.max(420,14600/(1+r/93))}
}

// One deterministic set of cues for the live game and scrubbable replay.
// Separate IDs prevent a hit from suppressing its launch sound. Only current
// events enter the deduplication table; rewinding clears the table.
export function fieldCues(){
 let prev=-1,nextCull=0;
 const heard=new Map();
 function reset(){prev=-1;nextCull=0;heard.clear()}
 function draw(s,rig,map=false){
  const time=s.time;
  if(time===prev)return [];
  if(time<prev||time-prev>1.1)reset();
  const window=prev<0?.075:Math.max(.105,time-prev+.035);
  prev=time;
  if(time>=nextCull){
   for(const [id,at] of heard)if(time-at>4)heard.delete(id);
   nextCull=time+1
  }
  const list=[];
  function sound(id,at,p,name,level,rate,duration,offset,seed){
   if(!p||!Number.isFinite(at)||time-at>window||time-at<-.002||heard.has(id))return;
   heard.set(id,time);
   const {gain,pan,cutoff}=placement(rig,map,p[0],p[2]??p[1]);
   const amp=gain*level;
   if(amp<.012)return;
   const jitter=((Math.imul(seed||1,1597334677)>>>0)/4294967296-.5)*.122;
   list.push({name,amp,pan,cutoff,rate:rate*(1+jitter),duration,offset})
  }
  for(const h of s.fx||[]){
   const u=s.u[h.from],n=h.n;
   if(u&&h.from>=0){
    if(u.k===1)sound('c'+n,h.t,h.a,'cannon',.68,.9,1.73,.082,n);
    else sound('g'+n,h.t,h.a,'gunshot',u.k===3?.57:.48,u.k===3?.88:1.07,.422,.15,n)
   }
   if(h.done&&(h.blast||h.blocked||h.tag==='rear'||h.tag==='flank')){
    sound('h'+n,h.t+h.duration,h.b,'explosion',h.blast?.78:.24,h.blast?.92:1.34,h.blast?2.23:.48,.083,n+5)
   }
  }
  for(const h of s.bursts||[])sound('a'+h.n,h.at,h.aa?h.low:h.high,'gunshot',.53,h.aa?.77:.94,.52,.15,h.n);
  for(const h of s.raids||[])if(h.done)sound('r'+h.n,h.until,h.end,'explosion',.92,.7,2.6,.082,h.n);
  // In a burst prefer the nearest sources. Distant events cannot use up
  // the listener's entire voice budget before a nearby sound is considered.
  return list.sort((a,b)=>b.amp-a.amp).slice(0,7)
 }
 return {draw,reset}
}

export function rotor(s,rig){
 let amp=0,pan=0,cutoff=700;
 for(const group of [s.air,s.sky])for(const a of group||[]){
  if(a.k===2||a.mode==='ready'||a.mode==='down'||a.dead)continue;
  const pos=placement(rig,false,a.x,a.z);
  if(pos.gain<=amp)continue;
  amp=pos.gain;pan=pos.pan;cutoff=pos.cutoff
 }
 return {pan,cutoff:Math.min(2450,cutoff),amp:amp*.28}
}

export function stereo(ctx,from,to,pan){
 if(!ctx.createStereoPanner){from.connect(to);return null}
 const out=ctx.createStereoPanner();out.pan.value=pan;
 from.connect(out);out.connect(to);return out
}
export function renderVoice(ctx,dest,buffer,cue,time){
 if(!buffer||buffer.duration<=cue.offset)return;
 const source=ctx.createBufferSource(),tone=ctx.createBiquadFilter(),gain=ctx.createGain();
 const len=Math.min(cue.duration,(buffer.duration-cue.offset)/cue.rate);
 source.buffer=buffer;source.playbackRate.value=cue.rate;
 tone.type='lowpass';tone.frequency.value=cue.cutoff;
 gain.gain.setValueAtTime(cue.amp,time);
 gain.gain.setValueAtTime(cue.amp,time+len*.81);
 gain.gain.linearRampToValueAtTime(0,time+len);
 source.connect(tone);tone.connect(gain);stereo(ctx,gain,dest,cue.pan);
 source.start(time,cue.offset);source.stop(time+len+.002);
 return source
}
export function output(ctx,dest){
 const master=ctx.createGain(),limit=ctx.createDynamicsCompressor();
 master.gain.value=.62;limit.threshold.value=-10;limit.knee.value=9;
 limit.ratio.value=7;limit.attack.value=.003;limit.release.value=.2;
 master.connect(limit);limit.connect(dest);
 return master
}
