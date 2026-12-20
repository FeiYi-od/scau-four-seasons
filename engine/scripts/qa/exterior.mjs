// SPDX-License-Identifier: MIT
// Full-size, locked exterior studies. Compare the same camera, simulation
// tick and sky in both builds. Run both passes with identical arguments.
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
// The same low angle can expose a gap concealed by the third-person camera.
const cameras=process.env.QA_FIXTURES==='1'?[
 ['gateFront','campus.gate',[-134.77,-2.35,561.74],[-133.95,-3.99,553.47],8.6],
 ['gateNoon','campus.gate',[-134.77,-2.35,561.74],[-133.95,-3.99,553.47],12.6],
 ['gateDusk','campus.gate',[-134.77,-2.35,561.74],[-133.95,-3.99,553.47],17.55],
 ['gateRain','campus.gate',[-134.77,-2.35,561.74],[-133.95,-3.99,553.47],12.6,'rain'],
 ['gateNight','campus.gate',[-134.77,-2.35,561.74],[-133.95,-3.99,553.47],21.7],
 ['gateSide','campus.gate',[-139.5,-4.06,558.75],[-137.15,-4.88,555.33],8.6],
 ['gateLow','campus.gate',[-138.65,-4.73,558.1],[-136.95,-4.87,556.4],8.6],
 ['pot','campus.gate',[-139.8,-3.93,556.18],[-138.14,-4.62,554.6],8.6],
 ['gateSweep','campus.gate',[-142.33,-2.86,562.15],[-133.4,-4.38,552.76],15.4],
 ['gateReverse','campus.gate',[-131.4,-3.41,550.24],[-135.15,-4.37,556.76],16.3]
]:[
 ['courtAM','campus.library',[-498,6,42],[-504,7.6,36.5],8.25],
 ['courtNoon','campus.library',[-482,6,38],[-475,8.3,34.3],12.66],
 ['eastDusk','campus.library',[-482,6,38],[-475,8.3,34.3],17.73],
 ['stepsNoon','campus.library',[-489,6,27.5],[-487.5,9.5,18],12.66],
 ['stepsDusk','campus.library',[-489,6,27.5],[-487.5,9.5,18],17.9],
 ['courtPM','campus.library',[-498,6,42],[-504,7.6,36.5],14.33],
 ['courtDusk','campus.library',[-498,6,42],[-504,7.6,36.5],17.9],
 ['courtNight','campus.library',[-498,6,42],[-504,7.6,36.5],21.2],
 ['courtRain','campus.library',[-498,6,42],[-504,7.6,36.5],14.33,'rain'],
 ['frame','campus.library',[-502,6,38],[-504,6.75,35.8],10.35],
 ['sill','campus.library',[-480,6.05,33],[-468,8.2,22.82],16.2],
 ['brick','campus.hs.yard',[-1078,4.34,-389],[-1076,5,-392.1],8.58],
 ['mural','campus.xy.fan',[-1090,10,-440],[-1066,12,-444],16.45],
 ['muralDark','campus.xy.fan',[-1090,10,-440],[-1066,12,-444],21],
 ['curved','campus.xy.fan',[-1124,3.25,-421],[-1128,3.7,-428],16.2],
 ['gloss','campus.library',[-487.3,4.01,51.6],[-487,2.64,49.15],9.5],
 ['asphalt','campus.avenue',[838,-3.39,482],[842,-4.65,481],16.75],
 ['asphaltWet','campus.avenue',[838,-3.39,482],[842,-4.65,481],16.75,'rain'],
 ['plaster','campus.avenue',[854,-3.28,491],[859,-1.75,495.35],9.23]
]
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const folder=process.env.QA_OUT||'local/exterior'
const args=process.argv.slice(2)
const compare=process.env.QA_COMPARE&&JSON.parse(readFileSync(process.env.QA_COMPARE+'/report.json','utf8'))
const mobile=process.env.MOBILE==='1'
const viewport=mobile?{width:390,height:844}:{width:+(process.env.WIDTH||1344),height:+(process.env.HEIGHT||790)}
mkdirSync(folder,{recursive:true})
const results=[]
const browser=await launch()
const errors=[]
try{
 const page=await browser.newPage({viewport,deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile})
 page.setDefaultTimeout(90000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text()))errors.push(m.text().slice(0,2700))})
 await page.goto(url.href)
 await page.waitForFunction(()=>window.wushan?.profile)
 await page.mouse.move(-8,-8)
 await page.evaluate(()=>document.activeElement?.blur())
 let place=null
 for (const [key,id,eye,target,hour,mode='clear'] of cameras) {
   if(args.length&&!args.includes(key))continue
   const frame=await page.evaluate(async({eye,target,hour,mode,id,place})=>{
     const w=window.wushan
     const step=(cmd,n)=>{w.command(cmd);return w.renderSteps(n)}
     if(place!==id){
       w.frameFrom(null)
       step({type:'cycle',pace:'paused'},1)
       step({type:'travel',id},23)
     }
     w.frameFrom({eye,target,fov:56})
     step({type:'time',hour},5)
     step({type:'weather',mode,seconds:.5},90)
     for(let i=0;i<2;i++){await w.warm();w.renderSteps(8)}
     for(let i=0;i<12;i++)w.renderSteps(10)
     const {camera,image,tick,metrics}=w.renderSteps(0,true)
     const rejected=w.events(0).events.some(e=>e.type==='command.rejected')
     const actor=w.data().state.actor.p
     return {camera,image,tick,actor,draws:metrics.draws,triangles:metrics.triangles,
       weather:w.data().state.weather,rejected,fixtures:metrics.campus?.stream?.fixtureShadows}
   },{eye,target,hour,mode,id,place})
   assert.deepEqual(errors,[])
   assert(!frame.rejected,key)
   assert.equal(frame.weather.mode,mode,key)
   if(process.env.QA_FIXTURES==='1'&&url.searchParams.get('fixtureShadows')==='1')
     assert(frame.fixtures>0&&frame.fixtures<=24,'expected resident round fittings '+key)
   assert.deepEqual(frame.camera.eye,eye,key)
   assert(Math.hypot(eye[0]-frame.actor[0],eye[2]-frame.actor[2])>.64||
     Math.abs(eye[1]-frame.actor[1])>2.2,'camera too close to actor '+key)
   if(compare){
     const ref=compare.find(r=>r.key===key)
     assert(ref,key)
     for(const k of ['camera','tick','weather'])assert.deepEqual(frame[k],ref[k],key+' '+k)
     assert.deepEqual({hour,viewport},{hour:ref.hour,viewport:ref.viewport},key)
   }
   place=id
   writeFileSync(folder+'/'+key+'.jpg',Buffer.from(frame.image.split(',')[1],'base64'))
   delete frame.image
   results.push({key,place,hour,viewport,...frame})
   console.log(key,frame.tick,frame.draws,frame.triangles)
 }
 assert(results.length)
 writeFileSync(folder+'/report.json',JSON.stringify(results,null,2))
}finally{await browser.close()}
