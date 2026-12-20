// SPDX-License-Identifier: MIT
// The same key presses on a legacy or current build. Stereo WAV comes
// from AudioBus's real graph at simulation time. Never use a microphone.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'
const out=process.env.QA_OUT||'local/field-sound',old=!!process.env.BASELINE
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
mkdirSync(out,{recursive:true})
const browser=await launch(),errors=[],rows={}
try{
  for(const section of ['lake','practice']){
    const p=await browser.newPage({viewport:{width:1104,height:664},locale:'zh-CN'})
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))})
    await p.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.audio,null,{timeout:70000})
    const pad=p.keyboard
    await pad.press('Shift')
    await p.waitForFunction(()=>wushan.audio.inspect().status==='running')
    if(!old){
      const library=await p.evaluate(()=>wushan.audio.ready())
      assert.deepEqual(library.failed,[])
      assert.deepEqual(library.ready.sort(),['field','motion','water'])
      assert(library.clips>=100)
    }
    const setup=async cmd=>p.evaluate(c=>{if(c)wushan.command(c);wushan.renderSteps(36)},cmd)
    const take=async(name,steps,cmd=null)=>{
      const {wav,...r}=await p.evaluate(async({steps,cmd})=>{
        const w=wushan
        const actor=()=>{const a=w.data().state.actor;return {p:a.p,v:a.v,water:a.water}}
        const start=actor(),tick=w.data().state.tick,after=w.events(0).events.at(-1)?.id??0
        w.audio.begin()
        if(cmd)w.command(cmd)
        for(let i=0;i<steps;i+=6)w.renderSteps(Math.min(steps-i,6))
        const end=actor()
        const {events,peak,rms,skipped,played,samples,wav}=await w.audio.finish()
        const facts=w.events(after).events.filter(q=>!q.type.startsWith('command.')||q.type==='command.rejected')
        return {start,end,tick,steps,peak,rms,skipped,played,samples,wav,
          facts:facts.map(e=>[e.tick,e.type,e.data?.mode]),labels:events.map(c=>c.label),
          cues:events.map(c=>[c.tick,c.label,c.samples?.map(s=>s.group)]),
          horizontal:Math.hypot(end.p[0]-start.p[0],end.p[2]-start.p[2])}
      },{steps,cmd})
      rows[name]=r
      writeFileSync(out+'/'+name+'.wav',Buffer.from(wav,'base64'))
      console.log(name,r.horizontal.toFixed(2),'m',r.peak.toFixed(3),r.rms[0].toFixed(4),JSON.stringify(r.samples??r.labels))
      assert(!r.skipped&&r.peak<.961&&r.rms.every(q=>q>0))
      assert(!r.facts.some(e=>e[1]==='command.rejected'))
      return r
    }
    if(section==='lake'){
      for(const c of [{type:'cycle',pace:'paused'},{type:'time',hour:13},
        {type:'weather',mode:'clear',seconds:0},{type:'travel',id:'campus.ningyin'}])
        await p.evaluate(c=>wushan.command(c),c)
      await setup()
      await p.evaluate(()=>{wushan.command({type:'look',yaw:118*Math.PI/180,pitch:-.085});wushan.renderSteps(12)})
      await pad.down('Shift');await pad.down('w')
      await take('enter',514)
      await pad.up('w');await pad.up('Shift')
      await take('settle',210)
      await take('float',540)
      await pad.down('w');await take('stroke',270);await pad.up('w')
      await pad.down('q');await take('dive',210);await pad.up('q')
      await pad.down('Space');await take('rise',250);await pad.up('Space')
      await pad.down('a');await take('side',264);await pad.up('a')
    }else{
      await setup()
      await take('jump',126,{type:'jump'})
      await take('racket',90,{type:'equip',id:'sport.racket'})
      await take('serve',330,{type:'swing',shot:'clear'})
      await take('miss',138,{type:'swing',shot:'drop'})
      await pad.down('p');await pad.up('p')
    }
    await p.close()
  }
  assert.deepEqual(errors,[])
  assert(rows.float.start.water?.swimming&&rows.float.end.water?.swimming)
  assert(rows.float.horizontal<.01&&rows.stroke.horizontal>3.5)
  assert(rows.serve.facts.some(e=>e[1]==='racket.hit')&&rows.miss.facts.some(e=>e[1]==='racket.missed'))
  if(!old){
    assert(!rows.float.labels.includes('swim.stroke'))
    assert(rows.stroke.samples.pull>=2&&rows.side.samples.splash)
    assert(rows.dive.samples.bubbles&&rows.rise.samples.emerge)
    assert(!rows.dive.samples.land&&!rows.dive.samples.pavement)
    assert.equal(rows.serve.samples.shuttle,1);assert.equal(rows.serve.samples.cork,1)
    assert.equal(rows.miss.samples.bat,1)
    for(const row of Object.values(rows)){
      const stroke=row.cues.filter(c=>c[1]==='swim.stroke')
      assert.deepEqual(stroke.map(c=>c[0]),row.facts.filter(e=>e[1]==='swim.stroke').map(e=>e[0]))
    }
  }
}finally{
  writeFileSync(out+'/signal.json',JSON.stringify({old,browser:browser.version(),rows,errors},null,2))
  await browser.close()
}
