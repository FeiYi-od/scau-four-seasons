// SPDX-License-Identifier: GPL-3.0-only
// No speakers, microphone, server or saved recordings. Measure the PCM
// rendered by the production graph at two common sample rates.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');

async function render({source,rate}){
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  const {vehicleAudio}=await import(url);
  URL.revokeObjectURL(url);
  const context=new OfflineAudioContext(2,rate*12,rate);
  const audio=vehicleAudio({context});
  await audio.unlock();
  const state={speed:0,acceleration:0,interior:true,belted:0};
  const drive=changes=>audio.update(Object.assign(state,changes),.1);
  drive({});
  const sequence=[
    [.25,()=>drive({belted:1})],
    [.55,()=>drive({belted:0})],
    [.85,()=>drive({stopping:true})],
    [1.9,()=>drive({speed:2,stopping:false})],
    [2.75,()=>drive({acceleration:2.8})],
    [3.55,()=>drive({speed:9.5,acceleration:0})],
    [4.4,()=>drive({acceleration:-6,brake:true})],
    [5.2,()=>drive({acceleration:0,brake:false,steer:.45,interior:false})],
    [5.85,()=>audio.mute(true)],
    [6.45,()=>{audio.volume(.18);audio.mute(false)}],
    [7.05,()=>audio.volume(.72)],
    [7.85,()=>drive({speed:-2,steer:0})],
    [8.8,()=>drive({})],
    [9.2,()=>drive({speed:0,parked:true})],
    [9.48,()=>{drive({parked:false});audio.horn(true);audio.horn(false)}],
    [9.8,()=>audio.horn(true)],
    [10.42,()=>audio.horn(false)],
    [10.88,()=>{
      audio.volume(1);audio.horn(true);
      drive({speed:11,brake:1,belted:1,stopping:true,steer:.45,interior:true});
    }],
    [11.4,()=>{audio.mute(true);audio.reset()}]
  ];
  const changes=sequence.map(([time,action])=>context.suspend(time).then(()=>{
    action();return context.resume();
  }));
  const [buffer]=await Promise.all([context.startRendering(),...changes]);
  const channels=[buffer.getChannelData(0),buffer.getChannelData(1)];
  let peak=0;
  for(const data of channels)for(const v of data)peak=Math.max(peak,Math.abs(v));
  function measure(from,to,frequency=0){
    let squares=0,s=0,c=0;
    const start=Math.round(from*rate),end=Math.round(to*rate);
    for(let i=start;i<end;i++){
      const v=(channels[0][i]+channels[1][i])/2;
      squares+=v*v;
      if(frequency){
        const phase=2*Math.PI*frequency*i/rate;
        s+=v*Math.sin(phase);c+=v*Math.cos(phase);
      }
    }
    return frequency?2*Math.hypot(s,c)/(end-start):Math.sqrt(squares/(end-start));
  }
  const stats={
    rate,peak,idle:measure(0,.23),belt:measure(.25,.34),release:measure(.55,.64),
    station:measure(.87,1.07,740),slow:measure(2.3,2.73),load:measure(3.15,3.5),
    shaftSlow:measure(2.3,2.73,82.8),shaftFast:measure(3.9,4.36,213.3),
    fast:measure(3.9,4.36),braking:measure(4.8,5.15),corner:measure(5.55,5.81),
    muted:measure(6.12,6.4),quiet:measure(6.7,7),normal:measure(7.35,7.8),
    reverse1:measure(7.9,8.05,924),gap:measure(8.25,8.64,924),reverse2:measure(8.84,9,924),
    tap:measure(9.5,9.55),hornLow:measure(10,10.4,405),hornHigh:measure(10,10.4,506),
    hornOff:measure(10.7,10.85),overlap:measure(10.9,11.36),end:measure(11.75,12)
  };
  audio.dispose();
  return stats;
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.QA_BROWSER,
    args:['--mute-audio']});
  try{
    const page=await browser.newPage();
    const source=readFileSync(join(__dirname,'vehicle-audio.js'),'utf8');
    for(const rate of [44100,48000]){
      const r=await page.evaluate(render,{source,rate});
      console.log(Object.fromEntries(Object.entries(r).map(([k,v])=>[k,+v.toFixed(5)])));
      assert(r.peak>.1&&r.peak<.7&&r.overlap>.04,'mix level or headroom');
      assert(r.idle===0&&r.muted<1e-5&&r.end<1e-5,'idle, mute or reset');
      assert(r.belt>.003&&r.release>.003&&r.station>.01,'latch and stop cues');
      assert(r.shaftSlow>.01&&r.shaftFast>.01&&r.load>1.25*r.slow,'motor pitch or torque');
      assert(r.fast>r.slow&&r.braking>r.fast&&r.corner>.008,'rolling and braking');
      assert(r.quiet>.002&&r.normal>3*r.quiet,'volume');
      assert(r.reverse1>.015&&r.reverse2>.015&&r.gap<.004,'reverse pulse train');
      assert(r.tap>.02&&r.hornLow>.02&&r.hornHigh>.02&&r.hornOff<.0001,'horn');
    }
    console.log('PASS: offline vehicle synthesis, levels, cues and mute');
  }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
