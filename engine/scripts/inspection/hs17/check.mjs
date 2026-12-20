// SPDX-License-Identifier: MIT
// Fixed comparison cameras, all in the campus XYZ frame. Keep the source
// camera poses independent from placement code to catch a changed transform.
import {launch,settleCapture} from '../../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const shots=[
  ['approach',[-1012,7.91,-384.8],[-1043,11.2,-384.8],9.5],
  ['south',[-1058,9.3,-345],[-1057,12,-370],9.3],
  ['west',[-1114,31,-367],[-1056,9.3,-386],9.3],
  ['inner',[-1072,4.32,-391.06],[-1051,9.7,-392.65],11.9],
  ['corridor',[-1034.34,8.17,-376.36],[-1050,7.96,-376.36],13.1],
  ['stairs',[-1036.55,8.18,-376.49],[-1036.55,9.4,-371],12.2],
  ['north',[-1072,7.3,-417],[-1050,11,-401],16.3],
  ['bike',[-1059.93,4.31,-405.01],[-1062,3.65,-402.66],10.2],
  ['open',[-1031.65,8.1,-373.95],[-1031.63,7.78,-367.32],11.5,72],
  ['booth',[-1042.83,8.02,-367.5],[-1042.83,7.92,-373.66],14.2,75],
  ['mixed',[-1041.514,8.13,-395.88],[-1041.52,7.72,-402.22],10,73],
  ['gallery',[-1052.54,8.12,-403.98],[-1073.9,8.17,-403.81],10,63],
  ['terrace',[-1078.36,18.99,-372.33],[-1068.3,19.51,-375.08],9.5,70],
  ['basement',[-1034.64,4.42,-365.3],[-1034.73,4.04,-372.95],11.7,70],
  ['westpass',[-1059.78,4.44,-365.28],[-1059.81,4.1,-375.22],10.9,65],
  ['sill',[-1034.44,4.55,-358.06],[-1039.4,4.52,-368.4],9.7,72],
  ['base',[-1069.51,4.22,-359.86],[-1059.72,3.41,-365.51],10.7,70],
  ['threshold',[-1031.7,8.17,-376.22],[-1031.68,6.74,-373.98],12.9,70],
  ['walkway',[-1053.2,4.59,-404.91],[-1064.21,3.61,-404.12],12.4,68],
  ['laundry',[-1054.65,9.7,-357.4],[-1052.5,9.9,-366.2],10.5,60],
  ['landing',[-1035.66,8.13,-379.56],[-1030.52,7.88,-375.17],10.85],
  ['yard',[-1051.23,4.31,-390.96],[-1046.6,7.15,-394.18],10.2,67],
  ['plaza',[170,9,582],[152,11,533],10.7,64],
  ['return',[-1034.34,8.17,-376.36],[-1050,7.96,-376.36],13.1]
]
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:42473/worlds/campus/')
assert.equal(url.hostname,'127.0.0.1')
url.searchParams.set('capture','')
const mobile=process.env.MOBILE==='1',baseline=process.env.BASELINE==='1'
const selected=process.argv.slice(2), frames=Number(process.env.SAMPLE_FRAMES??0)
const dir=process.env.QA_OUT||'local/hs17'+(mobile?'-mobile':'')
mkdirSync(dir,{recursive:true})
const browser=await launch(),errors=[],records=[]
try{
  const page=await browser.newPage({viewport:mobile?{width:852,height:393}:{width:1440,height:868},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,locale:'zh-CN'})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text()))
      errors.push(m.text().slice(0,600))
  })
  await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  await page.mouse.move(-10,-10)
  await page.evaluate(()=>document.activeElement?.blur())
  await settleCapture(page)
  const boot=await page.evaluate(()=>({ms:performance.now(),coarse:matchMedia('(pointer: coarse)').matches,
    sites:window.wushan.metrics().campus?.stream?.sites}))
  assert.equal(boot.coarse,mobile)
  assert(!boot.sites?.ready.some(s=>s.startsWith('hs17')))
  for(const [name,eye,target,hour,fov=63] of shots){
    if(selected.length&&!selected.includes(name))continue
    const shot=await page.evaluate(async({eye,target,hour,fov,frames})=>{
      const w=window.wushan
      w.frameFrom({eye,target,fov})
      w.command({type:'time',hour})
      w.renderSteps(3)
      const start=performance.now()
      for(let i=0;i<3;i++){await w.warm();w.renderSteps(6)}
      const warm=performance.now()-start
      for(let i=0;i<9;i++)w.renderSteps(9)
      let sample
      if(frames){
        const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
        const spans=[],cpu=[]
        let t=await next()
        for(let i=0;i<frames+12;i++){
          const at=performance.now()
          w.renderSteps(1)
          const work=performance.now()-at,now=await next()
          if(i>=12){spans.push(now-t);cpu.push(work)}
          t=now
        }
        const p95=a=>Number(a.sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1].toFixed(1))
        sample={frames,fps:Math.round(1000*frames/spans.reduce((a,b)=>a+b,0)),p95:p95(spans),cpu95:p95(cpu)}
      }
      document.activeElement?.blur()
      const {camera,image,metrics}=w.renderSteps(0,true)
      return {image,camera,warm,sample,draws:metrics.draws,triangles:metrics.triangles,
        sites:metrics.campus?.stream?.sites,pick:w.pick(.5,.5).hits[0]}
    }, {eye,target,hour,fov,frames})
    const {image,...data}=shot
    writeFileSync(dir+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    console.log(name,Math.round(data.warm),data.triangles,data.draws,data.sample??'',data.sites?.ready,data.pick?.glb?.sourceId)
    records.push({name,...data})
    writeFileSync(dir+'/report.json',JSON.stringify({boot,errors,shots:records},null,2))
  }
  assert.deepEqual(errors,[])
  for(const s of records){
    assert(!s.sites?.failed,JSON.stringify(s.sites?.errors))
    if(!baseline)assert.equal(s.sites?.ready.includes('hs17'),s.name!=='plaza',s.name+' hs17 residency')
  }
}finally{await browser.close()}
