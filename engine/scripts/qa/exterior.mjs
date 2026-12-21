// SPDX-License-Identifier: MIT
// Full-size, locked exterior studies. Compare the same camera, simulation
// tick and sky in both builds. Run both passes with identical arguments.
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
// The same low angle can expose a gap concealed by the third-person camera.
const cameras=process.env.QA_PANES==='1'?[
 ['veil','district.infobldg.gallery',[-492,5.42,52],[-511,9.2,43],17.62],
 ['reading','district.infobldg.gallery',[-492,5.42,52],[-511,9.2,43],20.3],
 ['sweep','district.infobldg.gallery',[-499,8.2,49],[-509,10.4,47],20.3],
 ['doorIn','district.infobldg.gallery',[-536.65,5.9,52.1],[-537.63,5.62,58.4],11],
 ['doorOut','district.infobldg.gallery',[-535,5.65,59.8],[-537.43,5.6,53.42],17.6],
 ['bed','district.infobldg.gallery',[-537.09,5.69,53.19],[-538.1,5.283,51.32],10.3],
 ['bedNight','district.infobldg.gallery',[-537.09,5.69,53.19],[-538.1,5.283,51.32],21.5],
 ['archives','district.archives.entry',[-470,5.7,-67],[-466,8,-98],20.2],
 ['dingying','district.dingying.entry',[-509,1.3,117],[-507,5,98],18.53],
 ['dingyingPM','district.dingying.entry',[-509,1.3,117],[-507,5,98],14.33],
 ['hotel','district.zhuyuan.entry',[-215,2.9,313],[-214,6.4,286],20.2],
 ['qilin','district.qilin31.south',[977,-5.5,-82],[967,0,-105],21.3],
 ['qilin35','district.qilin35.front',[970,-6.32,-174],[970,3,-200],20.1],
 ['maker','district.maker18.north',[1049.4,.2,667.8],[1059.24,.75,667.87],21.6],
 ['makerPM','district.maker18.north',[1049.4,.2,667.8],[1059.24,.75,667.87],10.4],
 ['desk','district.maker18.door',[1056.29,.42,667.2],[1060.71,.15,667.9],19.94],
 ['lobby','district.maker18.door',[1057.84,.40,669.1],[1060.8,.24,667.6],10.2],
 ['path','district.maker18.north',[1052.47,.37,665.2],[1057.06,.28,668.3],19.3],
 ['gallery','district.qilin31.bridge',[976.69,-6.47,-103.99],[959,-6.69,-103.77],20.6],
 ['stairLake','district.poyang.court',[-318.22,-8.77,404.78],[-307.42,-6.58,400.03],19.25],
 ['gateGlobe','district.huijinggate.entry',[953.32,-5.63,711.33],[951.76,-5.77,705.02],19.36],
 ['poolHall','district.eastpool.hall',[702.15,-1.46,432.12],[696.63,-1.78,432.32],20.3],
 ['q32','district.qilin32.entry',[946.84,-3.39,-130.13],[917.21,-3.58,-130.09],18.8],
 ['q36','district.qilin36.gallery',[914.14,-.026,-217.21],[887.36,-.21,-217.10],21],
 ['q37','district.qilin37.yard',[843.2,-6.1,-281.2],[827.39,-1.54,-280.1],19.2],
 ['q40','district.qilin40.gallery',[833.19,-3.12,-296.53],[873.80,-3.05,-296.29],20.8],
 ['q40lamp','district.qilin40.front',[901.93,-6.29,-321.2],[905,-1.1,-305.2],20.8],
 ['prints','district.maker18.door',[1058.77,.41,668.42],[1058.96,.42,671.36],19.94],
 ['etch','district.maker18.door',[1057.84,.46,667.55],[1058.96,.36,664.46],13.44],
 ['sprout','district.maker18.door',[1058.98,.038,665.82],[1059.79,-.59,666.45],19.94],
 ['sunTrail','campus.avenue',[832.91,-2.06,484.09],[861,-.8,487.1],7.68],
 ['canopy','campus.avenue',[839.96,-2.45,479.74],[861,-2.1,481.17],8.12],
 ['shade','campus.avenue',[842.12,-2.45,491.1],[861,-.93,492.93],7.87],
 ['redSun','campus.avenue',[846.7,-2.86,490.83],[808,-.4,491.92],17.52],
 ['overcast','campus.avenue',[839.96,-2.45,479.74],[861,-2.1,481.17],8.12,'overcast'],
 ['canopyNight','campus.avenue',[839.96,-2.45,479.74],[861,-2.1,481.17],22.36],
 ['bankRise','campus.east-bank',[615.1,5.41,483.66],[645,6.12,485.16],7.43],
 ['greenway','campus.ningyin',[-517.78,2.11,-294.47],[-546,3.64,-289.2],17.61],
 ['bankShade','campus.ningyin',[-514.74,1.45,-294.7],[-482,2.39,-285.2],8.67],
 ['radiance','campus.lake',[-821.76,-4.6,238.09],[-847,-3.31,243],17.92],
 ['lobbySun','campus.hs.yard',[-1085.81,3.95,-383.14],[-1059,5.84,-380.1],8.1],
 ['hallSun','campus.hs.lobby',[-1080.1,3.19,-389.9],[-1068,3.47,-386.9],7.16],
 ['riseEast','campus.lake',[-821.76,-4.6,238.09],[-847,-3.31,243],8.3],
 ['bayNight','campus.lake',[-821.76,-4.6,238.09],[-847,-3.31,243],20.35],
 ['closeBays','campus.lake',[-841.41,-4.8,258.4],[-846,-2.32,250],9.35],
 ['alley','campus.lake',[-849,-5.55,245],[-859,-1.14,249.3],10.57],
 ['crossing','campus.lake',[-829,-4.5,227],[-858,-.32,255],10.26],
 ['bayRain','campus.lake',[-829,-4.5,227],[-858,-.32,255],17.12,'rain']
]:process.env.QA_FIXTURES==='1'?[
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
       weather:w.data().state.weather,rejected,practicals:metrics.practicals,fixtures:metrics.campus?.stream?.fixtureShadows}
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
     for(const k of ['camera','tick','weather'])assert.deepEqual(JSON.parse(JSON.stringify(frame[k])),ref[k],key+' '+k)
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
