// SPDX-License-Identifier: MIT
// Paired render of one dry physical impact in two real fields. These
// fixtures are isolated from the game to null the breeze and traffic bed.
import {build} from 'esbuild'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {launch} from '../chrome.mjs'

const out=resolve(process.env.QA_OUT??'local/runs/soundscape')
const load=name=>JSON.parse(readFileSync(resolve(out,name+'.json'),'utf8'))
const positions=load('listener'),dribble=load('dribble')
const ball=dribble.mix.events.find(e=>e.label==='body.impact')
const browser=await launch()
const errors=[]
async function stage(root,baseline=false){
  const page=await browser.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  const contents=`
    import {Mixer} from './src/app/audio/mixer'
    import {mixTake} from './src/app/audio/take'
    ${baseline?'':"import {Pocket} from './src/app/audio/pocket'"}
    window.measure=async({bed,cue})=>{
      const elapsed=[]
      for(let i=0;i<8;i++){
        const ctx=new OfflineAudioContext(2,44100*4,44100)
        const start=performance.now(),m=new Mixer(ctx),constructed=performance.now()
        for(let j=0;j<120;j++)m.bed({...bed,tick:3*j},false,j/30)
        for(let j=0;j<18;j++)m.play(cue,.03+j*.21)
        const scheduled=performance.now()
        await ctx.startRendering()
        if(i>0)elapsed.push([constructed-start,scheduled-constructed,performance.now()-scheduled])
      }
      const med=k=>elapsed.map(t=>t[k]).sort((a,b)=>a-b)[3]
      return {createMs:med(0),scheduleMs:med(1),render4sMs:med(2)}
    }
    ${baseline?'':`
    window.take=async({event,bed,pocket})=>{
      const take={start:0,epoch:0,events:[],beds:[{...bed,wind:0,current:0,rain:0,tick:0,
        field:{...bed.field,wildlife:0,bank:0}}]}
      if(pocket){
        const cloth=new Pocket()
        for(let t=0;t<186;t++){
          const cue=cloth.move(t<=72?(t-9)/50:1-(t-94)/50,t)
          if(cue)take.events.push(cue)
        }
      }else take.events.push({...event,tick:9})
      return mixTake(take,pocket?186:108,0)
    }`}
  `
  const {outputFiles}=await build({stdin:{contents,resolveDir:root,loader:'ts'},bundle:true,write:false,platform:'browser'})
  await page.addScriptTag({content:outputFiles[0].text})
  return page
}
try{
  const p=await stage(process.cwd())
  const tones={}
  for(const [name,spot] of [['outside',0],['court',5],['near',0],['far',1],['pocket',0]]){
    const {bell,bed}=positions[spot]
    const event=name==='near'||name==='far'?bell:ball
    const {wav,events,peak,rate,rms}=await p.evaluate(f=>window.take(f),{bed,event,pocket:name==='pocket'})
    const data=Buffer.from(wav,'base64')
    writeFileSync(resolve(out,name+'.wav'),data)
    function energy(start,duration){
      const a=Math.floor(start*rate),end=a+Math.floor(duration*rate)
      let sum=0
      for(let i=2*a;i<2*end;i++)sum+=(data.readInt16LE(44+2*i)/32768)**2
      return Math.sqrt(sum/(2*(end-a)))
    }
    const t=.106+Math.min(.102,event.distance/343)
    tones[name]={peak,rms,first:energy(t,.081),second:energy(t+.367,.081),
      between:energy(t+.194,.12),tail:energy(t+.34,.32),events}
    assert(peak<.98)
  }
  const {court,outside,near,far,pocket}=tones
  assert.equal(court.events[0].id,outside.events[0].id)
  assert(court.tail>outside.tail*8&&court.tail>.00001)
  assert(near.first>far.first*5&&near.first>near.between*20)
  assert(Math.abs(near.first-near.second)<.1*near.first)
  assert.deepEqual(pocket.events.map(e=>e.label),['handset.out','handset.in'])
  assert(pocket.peak>.005&&pocket.peak<.14)
  const measure=page=>page.evaluate(f=>window.measure(f),{bed:positions[5].bed,cue:ball})
  const timing={current:await measure(p)}
  if(process.env.AUDIO_REFERENCE)timing.reference=await measure(await stage(resolve(process.env.AUDIO_REFERENCE),true))
  assert.deepEqual(errors,[])
  writeFileSync(resolve(out,'room-response.json'),JSON.stringify({tones,timing},null,2))
  console.log('Tail RMS',outside.tail,court.tail,'locator',near.first,near.second,far.first,'timing',timing)
}finally{await browser.close()}
