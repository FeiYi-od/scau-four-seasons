// SPDX-License-Identifier: MIT
// Run with node tests/audio-voices-browser.mjs. Force the live channel
// cache into an offline render so both paths get identical sample times.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'

const js=await build({stdin:{resolveDir:process.cwd(),contents:`
  export {Mixer} from './src/app/audio/mixer'
  export {SoundLibrary} from './src/app/audio/library'
  export {cueFor} from './src/systems/acoustics'`},
  bundle:true,write:false,platform:'browser',globalName:'studio'})
const kit=JSON.parse(readFileSync('content/packs/campus.kit.json','utf8')).entities
const files=['cloth','palm','run'].map(name=>[name,readFileSync('content/audio/'+name+'-0.wav').subarray(44).toString('base64')])
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||chromium.executablePath(),
  headless:true,args:['--disable-gpu','--disable-webgl']})
try{
  const page=await browser.newPage()
  await page.addScriptTag({content:js.outputFiles[0].text})
  for(const rate of [44100,48000]){
    const result=await page.evaluate(async({kit,files,rate})=>{
      const defs=new Map(kit.map(e=>[e.id,e]))
      defs.set('round',{tags:['softRound'],body:{shape:'ball',radius:.0235,mass:.021}})
      const world={eye:[0,1.61,0],actor:{p:[0,0,0],yaw:0},defs,physics:{cast(){}},state:{weather:{wet:0}}}
      const clips=new Map(files.map(([group,data])=>[group,[{group,id:group+'-0',rate:44100,
        pcm:new Int16Array(Uint8Array.from(atob(data),v=>v.charCodeAt(0)).buffer)}]]))
      const library=new studio.SoundLibrary()
      library.group=name=>clips.get(name)
      const bed={tick:0,inside:false,under:false,wind:0,rain:0,current:0,rpm:0,speed:0,tyre:0,skid:0,pan:0,vehicle:0}
      const cue=(n,kind=n%10)=>{
        const type=kind<6?'body.impact':kind===6?'scrimmage.tagged':kind===9?'resident.footstep':'toy.launched'
        const subject=kind<6?'round':kind===7?'kit.wave':kind===8?'kit.toy':'town.rain'
        const at=[(n%7-3)*1.7,1.4,-2-.25*(n%11)]
        return studio.cueFor(world,{id:n+21,tick:n*2+9,type,subject,target:'player',origin:'physics',
          data:{at,normalSpeed:6+n%5,speed:4,surface:kind===9?'stone':'rubber',
            otherSurface:['grass','metal','wood','stone','solid','rubber'][n%6]}})
      }
      async function render(reuse){
        const ctx=new OfflineAudioContext(2,7*rate,rate)
        let nodes=0
        for(const method of ['createStereoPanner','createGain','createBiquadFilter']){
          const make=ctx[method].bind(ctx)
          ctx[method]=()=>{nodes++;return make()}
        }
        const mixer=new studio.Mixer(ctx,library,reuse)
        mixer.bed(bed,false,0)
        // Identical left and right events on the same reusable path.
        const single={...cue(7),distance:1,gain:1,cutoff:15800}
        mixer.play({...single,pan:-.92},.1)
        mixer.play({...single,pan:.92},.7)
        for(let i=0;i<295;i++)mixer.play(cue(i),1.3+i*.015)
        // A cache miss must not change the existing 20-voice cap.
        for(let i=0;i<64;i++)mixer.play({...single,id:i+101},6.5)
        const rendered=await ctx.startRendering()
        const channels=[0,1].map(i=>rendered.getChannelData(i))
        const pool=mixer.voices.length
        mixer.bed(bed,false,12)
        return {channels,nodes,pool,idle:mixer.voices.length,played:mixer.played,skipped:mixer.skipped,peak:mixer.peak}
      }
      const reference=await render(false),live=await render(true)
      const rows=reference.channels.map((a,c)=>{
        const b=live.channels[c]
        let x=0,y=0,energy=0,left=0,right=0
        for(let i=0;i<a.length;i++){
          x+=a[i]**2;y+=b[i]**2;energy+=(a[i]-b[i])**2
          if(i<rate*.5)left+=b[i]**2
          else if(i<rate*1.1)right+=b[i]**2
        }
        return {db:10*Math.log10(y/x),relative:Math.sqrt(energy/x),left,right}
      })
      delete reference.channels;delete live.channels
      return {reference,live,rows}
    },{kit,files,rate})
    const {reference,live,rows}=result
    assert.equal(live.played,317)
    assert.equal(live.skipped,44)
    assert.equal(live.played,reference.played)
    assert.equal(live.skipped,reference.skipped)
    assert.equal(live.peak,20)
    assert.equal(live.peak,reference.peak)
    assert.ok(live.nodes<reference.nodes*.15)
    assert.ok(live.pool>0&&live.pool<=20)
    assert.equal(live.idle,0)
    assert.ok(rows[0].left>25*rows[1].left&&rows[1].right>25*rows[0].right)
    for(const row of rows)assert.ok(Math.abs(row.db)<.0001&&row.relative<.0001,JSON.stringify(row))
    console.log('PASS live / offline contacts',rate,result)
  }
}finally{await browser.close()}
