// SPDX-License-Identifier: MIT
const {chromium}=require('playwright'),path=require('node:path'),{pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
// Optionally send the visible, posed rider to Blender for a surface overlap test.
// getVertexPosition applies skinning. The inverse bike matrix removes course motion.
async function captureLegs(page) {
  return page.evaluate(() => {
    const {actor,bike,rig,motion}=qa
    rig.updateMatrixWorld(true)
    const inv=bike.matrixWorld.clone().invert()
    const v=bike.position.clone()
    const meshes=[]
    actor.root.traverseVisible(o=>{
      if(!o.isMesh || !o.geometry.attributes.position)return
      o.skeleton?.update()
      const {attributes,index}=o.geometry
      const n=attributes.position.count
      const xyz=[]
      for(let i=0;i<n;i++){
        o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld).applyMatrix4(inv)
        xyz.push([v.x,-v.z,v.y]) // glTF Y-up to Blender Z-up
      }
      const faces=[]
      for(let i=0;i<(index?.count??n);i+=3){
        const face=[i,i+1,i+2].map(k=>index?index.getX(k):k)
        if(face.some(k=>xyz[k][2]<.45))faces.push(face)
      }
      if(faces.length)meshes.push({name:o.name,xyz,faces})
    })
    return {speed:motion.speed,meshes}
  })
}

const fit=process.argv.includes('--fit')
const poses=[]
;(async()=>{
 const chrome=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome',args:['--enable-gpu','--mute-audio','--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
 try {
 const p=await chrome.newPage({viewport:{width:1280,height:840},timezoneId:'Asia/Shanghai',hasTouch:true})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route(/^https?:/,route=>{errors.push('Unexpected network request: '+route.request().url());return route.abort()})
 await p.clock.setFixedTime(new Date('2026-12-28T22:00:00+08:00'))
 const page=pathToFileURL(path.join(__dirname,'../蓝鲸号试骑.html')).href+'#test'
 const status=()=>p.evaluate(()=>qa.read())
 const shot=async name=>{await p.waitForTimeout(450);await p.screenshot({path:path.join(__dirname,'test-'+name+'.jpg'),quality:95})}
 const click=id=>p.locator('#'+id).click({timeout:4000})
 const phase=n=>p.waitForFunction(i=>qa.read().phase===i,n,{timeout:13000})
 const key=k=>p.keyboard.press(k)
 const point=n=>p.evaluate(name=>{
   const o=qa.bike.getObjectByName(name)
   if(!o.geometry)o.children[0].geometry?.computeBoundingBox()
   o.geometry?.computeBoundingBox()
   let v=o.geometry?o.geometry.boundingBox.getCenter(o.position.clone()):o.position.clone().set(0,0,0)
   if(name==='Console'){
      const uv=o.geometry.attributes.uv,xyz=o.geometry.attributes.position
      let err=1
      for (let i=0;i<uv.count;i++){
        const d=Math.hypot(uv.getX(i)-.5,uv.getY(i)-.70)
        if(d<err){v.fromBufferAttribute(xyz,i);err=d}
      }
   }
   const pt=o.localToWorld(v).project(qa.camera)
   return [(pt.x+1)*innerWidth/2,(1-pt.y)*innerHeight/2]
 },n)
 async function open(){
   if(p.url()===page)await p.reload();else await p.goto(page)
   await p.waitForFunction(()=>window.qa)
   const res=await status()
   assert.match(res.code,/^HL\d{6}$/)
   assert(!res.lit&&!res.power&&!res.strap)
   return res.code
 }
 const start=await open()
 await click('near');await p.waitForTimeout(300)
 const dot=await point('Console')
 console.log('Console',dot)
 await p.mouse.click(...dot)
 await p.locator('#magnify').waitFor({state:'visible',timeout:3000})
 await shot('code')
 await key('Escape')
 for(const [name,target] of [['plate','Plate'],['rear','QR'],['cluster','Console'],['graphic',null]]){
   await click(name);await shot(name)
   if(target){
     await p.mouse.click(...await point(target))
     await p.locator('#magnify').waitFor({state:'visible',timeout:4000})
     await key('Escape')
   }
 }
 await click('near');await p.waitForTimeout(500)
 await p.mouse.click(...await point('Helmet'));await phase(1)
 assert.equal((await status()).to,1)
 await key('h');await phase(2);await key('e');await phase(3)
 assert((await status()).lit)
 await click('trill')
 await p.waitForFunction(()=>qa.read().notes===3&&qa.read().sound==='running')
 if(fit)poses.push(await captureLegs(p))
 await p.keyboard.down('w')
 if(fit){
   await p.waitForFunction(()=>qa.motion.speed>=25/3.6-1e-4)
   poses.push(await captureLegs(p))
 }
 await p.keyboard.down('d')
 await p.waitForFunction(()=>qa.motion.speed>=25/3.6-1e-4&&qa.motion.yaw>0)
 await p.keyboard.up('d');await key('h');await key('e')
 const s=await p.evaluate(()=>({...qa.read(),speed:qa.motion.speed,yaw:qa.motion.yaw}))
 assert(s.yaw>0&&s.power&&s.strap&&s.speed<=25/3.6)
 await p.clock.setFixedTime(new Date('2026-12-29T12:00:00+08:00'))
 await p.waitForFunction(()=>!qa.read().lit)
 await p.keyboard.up('w')
 await p.keyboard.down('s')
 await p.waitForFunction(()=>!qa.motion.speed)
 await p.keyboard.up('s')
 await click('reset')
 await p.setViewportSize({width:390,height:844})
 await shot('phone')
 const tap=id=>p.locator('#'+id).tap()
 await tap('equip');await phase(1);await tap('equip');await phase(2);await tap('power');await phase(3)
 await shot('phoneRide')
 await tap('first');await shot('phoneFirst')
 const cdp=await p.context().newCDPSession(p)
 const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 const pad=async(code,id)=>{
   const b=await p.locator('[data-key="'+code+'"]').boundingBox()
   assert(b,'missing '+code)
   return {id,x:b.x+b.width/2,y:b.y+b.height/2}
 }
 const down=()=>p.locator('[data-key].down').count()
 const gas=await pad('KeyW',1),right=await pad('KeyD',2),brake=await pad('KeyS',3)
 await touch('touchStart',gas,right)
 await p.waitForFunction(()=>qa.motion.speed>1&&qa.motion.steer>.1)
 assert.equal(await down(),2)
 await touch('touchCancel')
 await p.waitForFunction(()=>qa.motion.acceleration<=0&&Math.abs(qa.motion.steer)<.01)
 assert.equal(await down(),0)
 // Cancelling a touch must leave a physical key on the same control held.
 await p.keyboard.down('w')
 await touch('touchStart',gas)
 await touch('touchCancel')
 await p.waitForFunction(()=>qa.motion.speed>1.5&&qa.motion.acceleration>0)
 await p.keyboard.up('w')
 // A lost focus may arrive before Chrome sends pointercancel.
 await touch('touchStart',gas,right)
 await p.waitForFunction(()=>qa.motion.steer>.1)
 await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
 assert.equal(await down(),0)
 await p.waitForFunction(()=>qa.motion.acceleration<=0&&Math.abs(qa.motion.steer)<.01)
 await touch('touchCancel')
 await touch('touchStart',brake)
 await p.waitForFunction(()=>qa.read().braking&&!qa.motion.speed)
 await touch('touchEnd')
 await p.waitForFunction(()=>!qa.read().braking)
 assert.equal(await down(),0)
 await tap('power');await phase(2);await tap('store');await phase(0)
 assert.equal((await status()).power,false)
 const end=await open()
 assert.notEqual(start,end);assert.deepEqual(errors,[])
 console.log('OK • dashboard zoom, click helmet, night interlock, bell triple, speed cap, steering, movement locks, auto daylight, braking, mobile touch, random plate',start,end)
 } finally {await chrome.close()}
 if(fit){
   require('node:child_process').execFileSync(process.env.BLENDER||'blender',[
     '--factory-startup','-b',path.join(__dirname,'../蓝鲸号.blend'),
     '--disable-autoexec','--python-exit-code','1','-P',path.join(__dirname,'check_steering.py'),'--','--fit'
   ],{input:JSON.stringify(poses),stdio:['pipe','inherit','inherit'],windowsHide:true})
 }
})().catch(e=>{console.error(e);process.exitCode=1})
