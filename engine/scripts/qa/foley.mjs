// SPDX-License-Identifier: MIT
// Isolated A/B. The same contacts, bearings and kick energy on all materials.
// Obtain campus gameplay takes separately with scripts/qa/soundscape.mjs.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {build} from 'esbuild'
import {launch} from '../chrome.mjs'

const out=process.env.QA_OUT||'local/foley'
mkdirSync(out,{recursive:true})
const {outputFiles}=await build({stdin:{resolveDir:process.cwd(),contents:`
  export {cueFor} from './src/systems/acoustics'
  export {mixTake} from './src/app/audio/take'
  export {surfaces} from './src/content/materials'
  export {HZ} from './src/kernel/protocol'
`},write:false,bundle:true,platform:'browser',format:'iife',globalName:'studio'})
const browser=await launch()
try{
  const page=await browser.newPage()
  await page.route('**/*',r=>r.abort())
  await page.addScriptTag({content:outputFiles[0].text})
  const scenes=await page.evaluate(()=>{
    const {surfaces,HZ,cueFor}=studio
    const w={defs:new Map([['ball',{body:{shape:'ball',mode:'dynamic'},grip:{dribble:true}}]]),
      state:{weather:{wet:0,covered:false}},actor:{p:[0,0,0],yaw:0},eye:[0,1.61,0]}
    const bed={tick:0,inside:false,under:false,wind:0,rain:0,current:0,
      rpm:0,speed:0,tyre:0,skid:0,pan:0,vehicle:0}
    const take=(events,seconds,beds=[bed])=>({take:{start:0,epoch:1,events,beds},until:seconds*HZ})
    const steps=surface=>Array.from({length:6},(_,i)=>{
      const x=(i%2?1:-1)*.12
      return cueFor(w,{id:20+i,tick:9+i*36,type:'actor.footstep',subject:'player',
        data:{surface,at:[x,0,-.1],speed:2.916,longitudinal:2.916,foot:x<0?'left':'right'}})
    })
    const entry=surface=>[...steps(surface),cueFor(w,{id:34,tick:238,type:'body.impact',subject:'ball',
      data:{at:[0,0,-.4],speed:5.42,impulse:4.8,normalSpeed:4.62,surface:'rubber',otherSurface:surface}})]
    const scenes=Object.fromEntries(surfaces.map(s=>[s,take(entry(s),3)]))
    const halls=[{...bed,inside:true,field:{close:.32,early:.64,side:0,room:.86}}]
    scenes.chamber=take(entry('wood'),3,halls)
    const night=(bearing=0,events=[])=>take(events,6,[{...bed,bearing,field:{day:0,wildlife:1}}])
    // A silent control pulse tests the reaction without masking it with a
    // real bell. Also verify a wall and long range suppress that reaction.
    const cue=cueFor(w,{id:1,tick:58,type:'vehicle.bell',subject:'player',data:{at:[0,1,-.75]}})
    const trigger={...cue,parts:[]}
    scenes.night=night()
    scenes.turned=night(Math.PI)
    scenes.near=night(0,[trigger])
    scenes.blocked=night(0,[{...trigger,occluded:true}])
    scenes.distant=night(0,[{...trigger,distance:15}])
    scenes.bell=night(0,[cue])
    return scenes
  })
  const rows={},samples={}
  for(const [name,scene] of Object.entries(scenes)){
    const {wav,...stats}=await page.evaluate(({take,until})=>studio.mixTake(take,until,take.epoch),scene)
    const data=Buffer.from(wav,'base64')
    assert(stats.peak<.96&&stats.peak>.0003&&!stats.skipped)
    assert.equal(stats.played,scene.take.events.length)
    assert.equal(data.length,44+4*stats.frames)
    writeFileSync(out+'/'+name+'.wav',data)
    const channel=(i,c)=>data.readInt16LE(44+4*i+c*2)/32768
    samples[name]=channel
    const rms=(from,to)=>energy(channel,stats.rate,from,to)
    rows[name]={peak:stats.peak,rms:stats.rms}
    if(scene.take.events[0]?.sole){
      rows[name].steps=rms(0,2.45)
      // Equal contact speed and stride. Normalised first difference is a
      // brightness proxy independent of raw step loudness.
      const diff=(i,c)=>channel(i+1,c)-channel(i,c)
      rows[name].edge=energy(diff,stats.rate,0,2.45)/rows[name].steps
      rows[name].release=rms(.225,.42)/rms(.1,.224)
      rows[name].tail=rms(2.45,2.64)
      rows[name].ball=rms(2.65,3)
      assert.equal(scene.take.events.filter(e=>e.label==='body.impact').length,1)
    }
  }
  assert(rows.stone.edge>1.25*rows.wood.edge)
  assert(rows.grass.release>rows.soil.release+.1)
  assert(rows.grass.ball<.77*rows.stone.ball)
  assert(rows.rubber.steps>1.5*rows.cloth.steps)
  const hz=44100
  const compare=(a,b,flip=false)=>energy((i,c)=>samples[a](i,c)-samples[b](i,flip?1-c:c),hz,0,6)
  assert(compare('night','turned',true)<.000003,'turning the listener should exchange bearings')
  assert.equal(compare('night','blocked'),0)
  assert.equal(compare('night','distant'),0)
  assert(rows.chamber.tail>rows.wood.tail+.00004,'same steps should leave an indoor reflection')
  // Difference between clean and startled recordings at the very same
  // simulation time. Disturbance must not change the opposite, far trill.
  const change=(i,c)=>samples.night(i,c)-samples.near(i,c)
  const before=energy(change,hz,0,.65),response=energy(change,hz,.84,1.47)
  const pan=.54*Math.sin(-.87),ratio=Math.tan((pan+1)*Math.PI/4)
  const far=energy(i=>change(i,1)-ratio*change(i,0),hz,.84,1.47)
  assert.equal(before,0)
  assert(response>.00009&&far<.000025)
  console.log(rows,{before,response,far})
  writeFileSync(out+'/report.json',JSON.stringify({rows,before,response,far,scenes},null,2))
}finally{await browser.close()}

function energy(sample,hz,from,to){
  let total=0
  const n=Math.round(to*hz),first=Math.round(from*hz)
  for(let i=first;i<n;i++)total+=sample(i,0)**2+sample(i,1)**2
  return Math.sqrt(total/(2*(n-first)))
}
