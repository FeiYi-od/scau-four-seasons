// SPDX-License-Identifier: MIT
// Run with node tests/audio-start-browser.mjs. Exercise a real user
// activation, including hosts that reject an early AudioContext.
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'

const js=await build({stdin:{resolveDir:process.cwd(),contents:"export {AudioBus} from './src/app/sound'"},
  bundle:true,write:false,platform:'browser',globalName:'studio'})
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||chromium.executablePath(),
  headless:true,args:['--disable-gpu','--disable-webgl']})
try{
  for(const requiresGesture of [false,true]){
    const p=await browser.newPage(),errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.addScriptTag({content:js.outputFiles[0].text})
    const before=await p.evaluate(async requiresGesture=>{
      let opened=0,activated=false
      document.addEventListener('keydown',e=>{activated=e.isTrusted},true)
      window.AudioContext=class extends AudioContext{
        constructor(options){
          if(requiresGesture&&!activated)throw new DOMException('Gesture required','NotAllowedError')
          super(options)
          opened++
          window.output=this
        }
      }
      const world={eye:[0,1.6,0],state:{tick:12,hour:13,vehicles:{},weather:{rain:0,cloud:.3,season:'spring'}},
        def:{},actor:{p:[0,0,0],v:[0,0,0],riding:null,yaw:0},events:{epoch:0,subscribe(){}},
        physics:{roof(){},cast(){},water:{bodies:[]}}}
      const sound=window.sound=new studio.AudioBus(world)
      window.opened=()=>opened
      await sound.prepare({})
      await sound.prepare({})
      sound.click()
      return [sound.inspect().status,sound.inspect().played,opened]
    },requiresGesture)
    assert.deepEqual(before,['locked',0,requiresGesture?0:1])
    if(!requiresGesture)await p.waitForFunction(()=>output.state==='suspended')
    await p.keyboard.press('KeyE')
    await p.waitForFunction(()=>sound.inspect().status==='running')
    assert.deepEqual(await p.evaluate(async()=>{
      sound.click()
      const first=sound.inspect().played
      sound.toggle();sound.click()
      const off=sound.inspect().played
      sound.toggle();sound.click()
      const on=sound.inspect().played
      await output.close()
      return [first,off,on,opened()]
    }),[1,1,2,1])
    assert.deepEqual(errors,[])
    await p.close()
  }
  console.log('PASS audio preparation, gesture fallback, one context and mute')
}finally{await browser.close()}
