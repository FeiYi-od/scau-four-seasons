// SPDX-License-Identifier: MIT
// Compare the same camera, input ticks and lighting in any two builds. Use
// a fresh QA_OUT directory per build and the same browser/GPU for both.
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const root=process.env.QA_OUT||'local/frontage'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const browser=await launch(),errors=[]
const witness={
  arcade:{eye:[135,2.1,482],target:[153,7.3,512],fov:56},
  west:{eye:[116.5,1.65,488.5],target:[120,4,500],fov:56},
  canopy:{eye:[97.1,1.76,490.1],target:[90.1,7.21,510.1],fov:56},
  pane:{eye:[140,1.75,505.6],target:[144,2.7,511],fov:56},
  closeShade:{eye:[92.9,1.7,502.4],target:[93.7,9.6,509.3],fov:57},
  plate:{eye:[137.3,6.1,500.2],target:[139.9,11.62,509.5],fov:45},
  stone:{eye:[96.65,1.24,469.2],target:[95.41,.058,470.9],fov:54},
  bench:{eye:[139.3,1.34,494.5],target:[136.95,.76,497.8],fov:55},
}
async function inspect(mobile){
  const path=root+'/'+(mobile?'compact':'desktop')
  mkdirSync(path,{recursive:true})
  const p=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1280,height:720},
    hasTouch:mobile,isMobile:mobile,locale:'zh-CN'})
  try{
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error'&&errors.length<5)errors.push(m.text().slice(0,1000))})
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.frameFrom)
    await p.mouse.move(-16,-16)
    await p.evaluate(()=>document.activeElement?.blur())
    const shots={}
    async function take(name,view=null,commands=[],steps=0){
      const {image,...data}=await p.evaluate(async({view,commands,steps,measure})=>{
        const w=window.wushan
        for(const input of commands)w.command(input)
        w.frameFrom(view)
        for(let i=0;i<steps;i+=10)w.renderSteps(Math.min(10,steps-i))
        w.renderSteps(0)
        await w.warm()
        for(let i=0;i<8;i++)w.renderSteps(0)
        await w.warm()
        const before=JSON.stringify(w.data())
        const {image,tick,camera,fixed,metrics:{draws,triangles,textures}}=w.renderSteps(0,true)
        const gl=document.querySelector('canvas').getContext('webgl2')
        const timings=[]
        if(measure){
          const pixel=new Uint8Array(4)
          // Completion time, including a single-pixel readback. This is not
          // an FPS claim and cannot predict timings on a physical phone.
          for(let i=0;i<15;i++){
            const t=performance.now()
            w.renderSteps(0)
            gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
            timings.push(performance.now()-t)
          }
        }
        const changed=before!==JSON.stringify(w.data()),conditions=w.environment()
        return {image,tick,camera,fixed,draws,triangles,textures,timings,changed,error:gl.getError(),
          hour:conditions.hour,rain:conditions.weather.rain,wet:conditions.roadWetness}
      },{view,commands,steps,measure:['spawn','north','rain','lamps'].includes(name)})
      assert.deepEqual(errors,[])
      assert.equal(data.error,0)
      assert(!data.changed,name+' changed the world at zero ticks')
      writeFileSync(path+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
      shots[name]=data
    }
    const around=hour=>({type:'time',hour})
    const travel=id=>({type:'travel',id:'arena.point.'+id})
    const weather=mode=>({type:'weather',mode,seconds:.6})
    await take('spawn',null,[],25)
    for(const [key,view] of Object.entries(witness))await take(key,view)
    await take('north',null,[travel('north')],25)
    await take('dawn',null,[around(7.3)],15)
    await take('noon',null,[around(12.5),travel('plaza')],25)
    await take('afternoon',witness.arcade,[around(17.72)],10)
    await take('sunset',null,[around(18.38)],15)
    await take('rain',null,[around(15),weather('rain')],600)
    assert(shots.rain.rain>.5&&shots.rain.wet>0)
    await take('rain-north',null,[travel('north')],36)
    await take('lamps',null,[around(20),travel('plaza'),weather('clear')],140)
    await take('night-north',null,[travel('north')],36)
    await take('night-close',witness.bench)
    assert.deepEqual(await p.evaluate(()=>wushan.events(0,{type:'command.rejected'}).events),[])

    const motion=await p.evaluate(async views=>{
      const w=window.wushan
      w.command({type:'time',hour:16.45})
      w.command({type:'travel',id:'arena.point.plaza'})
      for(let i=0;i<30;i++)w.renderSteps(20)
      const gl=document.querySelector('canvas').getContext('webgl2')
      const width=gl.drawingBufferWidth,height=gl.drawingBufferHeight
      const measurements={}
      for(const [name,camera] of Object.entries(views)){
        w.frameFrom(camera);w.renderSteps(0);await w.warm()
        const {eye,target,fov}=camera
        const length=Math.hypot(...eye.map((x,i)=>x-target[i]))
        const stride=length*2*Math.tan(fov*Math.PI/360)/height*.026
        const count=width*height,frame=new Uint8Array(count*4)
        const jumps=new Uint8Array(count),last=new Uint16Array(count)
        let sum=0,focus=0
        for(let i=0;i<18;i++){
          w.frameFrom({...camera,target:[target[0]+i*stride,target[1],target[2]]})
          w.renderSteps(0)
          gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,frame)
          for(let j=0;j<count;j++){
            const c=frame[j*4]+2*frame[j*4+1]+frame[j*4+2]
            const diff=Math.abs(c-last[j])/4
            if(i){
              if(diff>40)jumps[j]++
              sum+=diff
              const x=j%width,y=Math.floor(j/width)
              if(x>=width*.25&&x<width*.75&&y>=height*.25&&y<height*.75)focus+=diff
            }
            last[j]=c
          }
        }
        let repeated=0,central=0
        for(let i=0;i<count;i++)if(jumps[i]>=2){
          repeated++
          const x=i%width,y=Math.floor(i/width)
          if(x>=width*.25&&x<width*.75&&y>=height*.25&&y<height*.75)central++
        }
        measurements[name]={width,height,mean:sum/(17*count),repeated,
          centreMean:focus/(17*count*.25),centreRepeated:central}
      }
      return measurements
    },{plate:witness.plate,stone:witness.stone,pane:witness.pane,canopy:witness.canopy,closeShade:witness.closeShade})
    assert.deepEqual(errors,[])
    writeFileSync(path+'/metrics.json',JSON.stringify({shots,motion},null,2)+'\n')
    console.log(path,Object.keys(shots).length,'shots',motion)
  }finally{await p.close()}
}
try{
  if(process.env.MOBILE!=='1')await inspect(false)
  if(process.env.MOBILE!=='0')await inspect(true)
}finally{await browser.close()}
