// SPDX-License-Identifier: MIT
// Keyboard and touch, with an optional review angle for close inspection.
// All take timing is simulated at 90 Hz. No pose or velocity injection.
import {launch,cleanShot,wakeControls} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const opts=process.env,out=opts.QA_OUT??'local/runs/locomotion'
const url=new URL(opts.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.hash='court'
const camera=opts.REVIEW?{angle:Number(opts.REVIEW),radius:2.85,height:.175}:null
const film=opts.FILM==='1'
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const gap=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
const degrees=x=>Math.round(1800*x/Math.PI)/10
const max=(t,fn)=>Math.max(...t.map(fn))
const devices=process.argv.slice(2)
const browser=await launch()
try{
  for(const device of devices.length?devices:['desktop','touch']){
    const mobile=device==='touch',dir=out+'/'+device
    mkdirSync(dir,{recursive:true})
    const viewport=mobile?{width:412,height:844}:{width:1280,height:800}
    const p=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
    p.setDefaultTimeout(55000)
    const errors=[]
    const touch=mobile?await p.context().newCDPSession(p):null
    p.on('pageerror',e=>errors.push(String(e)))
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,350))})
    const key=p.keyboard
    const keys=new Set()
    let contact=false,strolling=true,first=false
    async function input(code='',pace='jog'){
      if(contact){
        await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
        contact=false
      }
      if(!mobile){
        if(code&&pace!=='run'&&strolling!==(pace==='walk')){
          await key.press('t');strolling=!strolling
        }
        const set=new Set(code)
        if(pace==='run')set.add('Shift')
        for(const k of keys)if(!set.has(k)){await key.up(k);keys.delete(k)}
        for(const k of set)if(!keys.has(k)){await key.down(k);keys.add(k)}
        return
      }
      if(!code)return
      await wakeControls(p,true)
      const b=await p.locator('#stick').boundingBox()
      assert(b,'missing joystick')
      const x=Number(code.includes('d'))-Number(code.includes('a'))
      const y=Number(code.includes('s'))-Number(code.includes('w'))
      const r=b.width*.34*(pace==='walk'?.405:pace==='jog'?1/1.24:1.084)/Math.hypot(x,y)
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
        {x:b.x+b.width/2+x*r,y:b.y+b.height/2+y*r,id:1}]})
      contact=true
    }
    async function switchView(){
      if(mobile){
        await wakeControls(p,true)
        await p.locator('#quick [data-action="camera"]').tap()
      }else await key.press('c')
      first=!first
    }
    const cmd=c=>p.evaluate(c=>window.wushan.command(c),c)
    const command=(yaw=0,pitch=-.077)=>cmd({type:'look',yaw,pitch})
    await p.goto(url.href)
    await p.waitForFunction(()=>!!window.wushan?.renderSteps)
    await p.mouse.move(-20,-20)
    await command()
    await p.evaluate(async()=>{
      document.activeElement?.blur()
      const w=window.wushan
      w.renderSteps(15);await w.warm()
      for(let i=0;i<20;i++)w.renderSteps(6)
    })
    if(film)await p.evaluate(()=>window.wushan.audio.begin())
    const encoder=film?spawn('ffmpeg',['-hide_banner','-v','error','-y','-nostdin','-f','image2pipe',
      '-framerate','30','-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-crf','16',
      '-preset','veryfast','-movflags','+faststart','-pix_fmt','yuv420p',dir+'/take.mp4'],{stdio:['pipe','ignore','inherit']}):null
    const encoded=encoder&&once(encoder,'exit')
    const tracks={},stats=[]
    let previous=null
    const take=async(label,ticks,code='',pace='jog',test='')=>{
      await input(code,pace)
      const track=tracks[label]=[]
      const start=previous
      for(let i=3;i<=ticks;i+=3){
        const snap=!!code&&[15,36,57,81,105,ticks].includes(i)
        const {image,...row}=await p.evaluate(([image,orb])=>{
          const w=window.wushan,r=w.renderSteps(3,image,orb),a=w.data().state.actor
          return {tick:r.tick,image:r.image,p:a.p,velocity:a.v,motion:a.motion,yaw:a.yaw,body:a.facing.yaw,
            stride:a.stride,held:a.held,bearing:r.bearing,joints:r.joints,camera:r.camera,errors:r.metrics.campus?.errors}
        },[snap||film,first?null:camera&&{...camera,radius:camera.radius*(mobile?1.42:1)}])
        if(image){
          const data=Buffer.from(image.split(',')[1],'base64')
          if(snap)writeFileSync(dir+'/'+label+'-'+i+'.jpg',data)
          if(encoder&&!encoder.stdin.write(data))await once(encoder.stdin,'drain')
        }
        assert.deepEqual(row.errors??[],[])
        if(previous){
          row.rate=Math.abs(wrap(row.body-previous.body))*30
          row.headRate=Math.abs(wrap(row.bearing.head-previous.bearing.head))*30
          row.speed=30*Math.hypot(row.p[0]-previous.p[0],row.p[2]-previous.p[2])
          row.swing=30*Math.max(...['handL','handR'].map(k=>gap(row.joints[k],previous.joints[k])))
          row.ankles=gap(row.joints.footL,row.joints.footR)
          assert(row.rate<7.68,label+' root snap '+row.rate)
        }
        previous=row
        track.push(row)
      }
      if(!start)return
      const intended=start.yaw+Math.atan2((code.includes('a')?1:0)-(code.includes('d')?1:0),
        (code.includes('w')?1:0)-(code.includes('s')?1:0))
      const end=track.at(-1),tail=track.slice(-10)
      const delta=degrees(Math.abs(wrap(end.body-(test==='focus'?end.yaw:intended))))
      const record={label,code,pace,test,delta,speed:+(tail.reduce((a,b)=>a+b.speed,0)/tail.length).toFixed(3),
        rate:+max(track,f=>f.rate).toFixed(2),headRate:+max(track,f=>f.headRate).toFixed(2),
        hands:+max(track,f=>f.swing).toFixed(2),ankles:+max(tail,f=>f.ankles).toFixed(3),
        headLead:degrees(max(track,f=>Math.abs(wrap(f.bearing.head-f.body))))}
      stats.push(record)
      if(!code)return
      console.log(device,JSON.stringify(record))
      assert.ok(Math.abs(wrap(end.yaw-start.yaw))<.002,label+' forced camera yaw')
      if(test==='tap'){
        assert(Math.abs(wrap(start.body-end.body))<.02)
        return
      }
      if(test==='hold')return
      if(test==='focus')assert.notEqual(end.motion.orient,'travel')
      else assert.equal(end.motion.orient,'travel')
      assert.ok(delta<2,label+' orientation '+delta)
      assert.ok(Math.abs(record.speed-(pace==='walk'?1.46:pace==='jog'?2.92:5.7))<(mobile?.2:.1),label+' did not move')
      if(test==='lead')assert.ok(record.headLead>10,label+' no anticipatory gaze')
      if(test==='focus')assert.ok(record.ankles<.685,'locked sidestep spread')
    }
    try{
      await take('ready',18)
      await take('walk',126,'w','walk')
      await take('plant',36)
      await take('tap-back',6,'s','jog','tap')
      await take('recover',27)
      await take('turn-back',132,'s','jog','lead')
      await take('stop',39)
      await take('walk-left',123,'a','walk','lead')
      await take('walk-right',129,'d','walk','lead')
      await take('accelerate',90,'wa','run','lead')
      await take('reverse',102,'sd','run','lead')
      await take('brake',66)
      if(!camera)await cleanShot(p,dir+'/stop.png')
      await switchView()
      await take('face',153)
      await take('strafe-left',114,'a','jog','focus')
      await take('strafe-right',114,'d','jog','focus')
      await take('retreat',108,'s','walk','focus')
      await take('rest',39)
      await switchView()
      await take('approach',111,'w','jog')
      await take('settle',39)
      // Turns, short brakes and the touch stick give slightly different
      // endpoints. Approach the actual ball with the same controls.
      const ball='sport.entryball'
      const locate=()=>p.evaluate(id=>{
        const {state,objects}=window.wushan.data()
        const a=state.actor.p,b=objects[id].p,x=a[0]-b[0],z=a[2]-b[2]
        return {yaw:Math.atan2(x,z),distance:Math.hypot(x,z)}
      },ball)
      const start=await locate()
      if(start.distance>1.18){
        await command(start.yaw,-.27)
        await take('line-up',24)
        const frames=Math.round((start.distance-.86)*30/1.46)
        await take('near-ball',3*frames,'w','walk')
        await take('settle-ball',39)
      }
      const near=await locate()
      assert.ok(near.distance<1.32,'warm-up ball is out of reach at '+near.distance)
      await command(near.yaw,-.76)
      await take('find',57)
      if(mobile){
        await wakeControls(p,true)
        await p.locator('#touch-buttons [data-action="use"]').tap({timeout:4000})
      }else await key.press('e')
      await take('receive',102)
      assert.equal(previous.held,ball,'warm-up ball was not received')
      await take('ball-left',126,'a','walk','hold')
      await take('ball-back',96,'s','jog','hold')
      await take('ball-right',126,'d','walk','hold')
      await take('finish',36)
      for(const label of ['ball-left','ball-back','ball-right']){
        const t=tracks[label]
        assert.ok(t.every(f=>f.held&&f.motion.orient!=='travel'))
        assert.ok(t.at(-1).speed>1.04)
        // At pickup a small glance leaves the feet planted. They turn
        // under the gaze only once movement resumes.
        const slip=t.map(f=>Math.abs(wrap(f.yaw-f.body)))
        assert.ok(slip.every((v,i)=>!i||v<=slip[i-1]+.002))
        assert.ok(slip[3]<.1&&slip.at(-1)<.003)
      }
      if(!camera)await cleanShot(p,dir+'/held.png')
      assert.deepEqual(errors,[])
    }finally{
      writeFileSync(dir+'/frames.json',JSON.stringify(tracks))
      writeFileSync(dir+'/stats.json',JSON.stringify(stats,null,2))
      writeFileSync(dir+'/inputs.json',JSON.stringify(await p.evaluate(()=>window.wushan.record())))
      if(encoder){
        encoder.stdin.end()
        assert.equal((await encoded)[0],0)
        const {wav,...levels}=await p.evaluate(()=>window.wushan.audio.finish())
        const path=dir+'/match.wav'
        writeFileSync(path,Buffer.from(wav,'base64'))
        writeFileSync(dir+'/mix.json',JSON.stringify(levels,null,2))
        assert.ok(levels.events.some(e=>e.label==='actor.footstep'))
        assert.ok(Math.max(...levels.rms)>.0007&&levels.peak<.997)
        execFileSync('ffmpeg',['-y','-v','error','-i',dir+'/take.mp4','-i',path,
          '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k',
          '-movflags','+faststart',dir+'/locomotion.mp4'])
      }
      await p.close()
    }
  }
}finally{await browser.close()}
