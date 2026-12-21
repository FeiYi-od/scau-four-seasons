// SPDX-License-Identifier: MIT
// Directed camera plates from the running browser. Check each pass at
// coarse intervals before rendering; never substitute this for play QA.
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

const scenes=[
  ['blossom','campus.avenue',7.68,135,[835.3,-1.72,481.6],[842.4,-2.21,481.01],[858,-1.24,484.3],[861,-.82,480.62],54],
  ['court','campus.hs.yard',8.26,108,[-1084.71,4.43,-382.83],[-1079.64,4.91,-381.88],[-1066.36,6.65,-378.35],[-1066.16,6.39,-383.19],57],
  ['garden','district.infobldg.gallery',11.6,90,[-536.1,5.93,53.3],[-537.98,5.86,53.41],[-537.4,5.29,51.33],[-538.6,5.34,51.36],52],
  ['shore','campus.ningyin',17.61,144,[-515.36,2.42,-294.79],[-522.25,2.32,-294.48],[-538.48,3.55,-286.17],[-542,3.94,-286.85],58],
  ['bays','campus.lake',17.92,117,[-822,-4.53,234],[-823,-4.88,241],[-847,-2.75,241.18],[-849,-2.12,243.68],57],
  ['reading','district.infobldg.gallery',18.83,102,[-491.18,6.82,47.79],[-493.26,7.71,51.16],[-513,10.32,44],[-511,9.97,42.4],54],
  ['lights','district.qilin37.yard',19.24,105,[845.5,-6.31,-280.2],[841.26,-5.88,-281.7],[827.39,-2.24,-278.51],[825,-.28,-281],55],
  ['walkway','district.qilin36.gallery',20.85,99,[915.01,-.026,-217.21],[910.87,-.026,-217.23],[890,-.68,-216.78],[888,-.61,-217.3],59],
  ['studio','district.maker18.door',20.25,150,[1052.67,.39,667.58],[1057.89,.405,667.64],[1060.36,.58,668.12],[1060.53,.42,667.71],53],
  ['art','district.maker18.door',20.25,108,[1059.39,.448,668.15],[1058.05,.382,668.28],[1058.42,.24,671.49],[1058.65,.13,671.35],52]
]
const proof=process.argv.includes('--proof')
const folder=resolve(process.env.QA_OUT||'local/light-route')
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
mkdirSync(folder,{recursive:true})
const viewport=proof?{width:960,height:540}:{width:1600,height:900}
const browser=await launch(),errors=[],rows=[]
const page=await browser.newPage({viewport,deviceScaleFactor:1,locale:'zh-CN'})
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|shader error/i.test(m.text()))errors.push(m.text().slice(0,390))})
try{
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.profile,null,{timeout:75000})
  await page.mouse.move(-12,-12)
  await page.evaluate(()=>document.activeElement?.blur())
  for(const [key,id,hour,length,a,b,x,y,fov] of scenes){
    const frame0=rows.length
    await page.evaluate(async({id,hour,a,x,fov})=>{
      const w=window.wushan
      const step=(cmd,n)=>{w.command(cmd);return w.renderSteps(n)}
      w.frameFrom(null)
      step({type:'cycle',pace:'paused'},1)
      step({type:'travel',id},23)
      w.frameFrom({eye:a,target:x,fov})
      step({type:'time',hour},5)
      step({type:'weather',mode:'clear',seconds:.5},90)
      for(let i=0;i<3;i++){await w.warm();w.renderSteps(9)}
      for(let i=0;i<16;i++)w.renderSteps(9)
    },{id,hour,a,x,fov})
    const frames=proof?5:length
    for(let j=0;j<frames;j++){
      const t=j/(frames-1)
      const s=.68*t+.32*(t*t*(3-2*t))
      const mix=(a,b)=>a.map((v,i)=>v+(b[i]-v)*s)
      const cam={eye:mix(a,b),target:mix(x,y),fov}
      const r=await page.evaluate(({cam,n})=>{
        const w=window.wushan
        w.frameFrom(cam)
        const {camera,image,tick,metrics}=w.renderSteps(n,true)
        return {image,camera,tick,draws:metrics.draws,triangles:metrics.triangles,errors:metrics.campus?.errors??[]}
      },{cam,n:proof?9:3})
      assert.deepEqual(errors,[])
      assert.deepEqual(r.errors,[])
      assert.deepEqual(r.camera.eye,cam.eye)
      if(j>0)assert.equal(r.tick-rows.at(-1).tick,proof?9:3)
      const {image,...row}=r
      const filename=(proof?key+'-'+j:String(rows.length).padStart(5,'0'))+'.jpg'
      writeFileSync(resolve(folder,filename),Buffer.from(image.split(',')[1],'base64'))
      rows.push({key,id,hour,filename,...row})
    }
    console.log(key,frame0,rows.length-1)
    writeFileSync(resolve(folder,'shots.json'),JSON.stringify({viewport,proof,errors,rows}))
  }
}finally{await browser.close()}
if(!proof)execFileSync('ffmpeg',['-loglevel','error','-n','-framerate','30','-i',resolve(folder,'%05d.jpg'),
  '-c:v','libx264','-preset','medium','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',resolve(folder,'light.mp4')])
