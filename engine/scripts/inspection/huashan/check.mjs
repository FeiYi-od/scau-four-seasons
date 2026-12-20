// SPDX-License-Identifier: MIT
// Local visual walk-through, same camera poses on the untouched and integrated builds.
import {launch,settleCapture} from '../../chrome.mjs'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const views=[
  ['gatePlan',[-1102,17,-381],[-1101,0,-387.5],14.2,'hsyard'],
  ['gateBack',[-1094,3.35,-384.3],[-1106,-.85,-386.68],14.2,'hsyard'],
  ['gateSide',[-1102.5,2.3,-382],[-1102.45,.86,-392.3],14.2,'hsyard'],
  ['gateBase',[-1110.15,.12,-385.12],[-1098.19,1.29,-387.52],14.2,'hsyard'],
  ['eastRoad',[-1003.5,16.2,-419.8],[-1005,5.7,-391.4],15.2,'hsyard'],
  ['hall8',[-934.15,6.15,-263.15],[-948,5.61,-262.9],10.9,'hscourts'],
  ['hall10',[-986.3,7.75,-321.5],[-999.8,7.34,-320.55],10.9,'hscourts'],
  ['d15',[-1078.5,5.06,-454.8],[-1066.68,5.2,-456.05],10.85,'hsyard'],
  ['activity',[-963.5,3.36,-181.44],[-965,4.1,-206],15.12,'hsactivity'],
  ['stands',[-1375.4,-1.6,-280],[-1413,-4.5,-288],10.17,'hstrack'],
  ['arch',[-1236.12,-2.15,-348.35],[-1221,-4.7,-350.1],9.1,'hsarch'],
  ['chain',[-1228.42,-3.5,-373.4],[-1222.85,-4.7,-356.9],11.2,'hslinks'],
  ['west',[-1105.7,.32,-384.51],[-1094,2.36,-384.55],14.2,'hslane'],
  ['old13',[-1029.15,8.3,-395.8],[-1034,8.1,-405],15.1,'hsyard'],
  ['chem',[-1154,1.09,-48.8],[-1185,6.46,-54.3],8.55,'hschem'],
  ['chemSteps',[-1165.34,1.08,-57.84],[-1175.76,2.72,-53.84],8.54,'hschem'],
  ['ridge',[-1155,19,-50],[-1185,11,-54],9.38,'hschem'],
  ['agro',[-1145,1.04,-64.71],[-1114,6.56,-58.43],16.4,'hsagro'],
  ['agroSteps',[-1132.52,1.07,-57.73],[-1120,3.3,-59],16.3,'hsagro'],
  ['court',[-1150,34.35,-95],[-1150,-1.1,-47],16.32,'hsagro',69],
  ['edge',[-1154,-.04,-70.3],[-1154,-.8,-66.69],16.32,'hschem',68],
  ['bridge',[-1228.4,-3.55,-374.2],[-1219.4,-3.8,-338.8],9.78,'hsbank'],
  ['bridgeWest',[-1240,5,-355],[-1215,-4.5,-348],16.97,'hsbank'],
  ['dorm',[-1291,-3.67,-355.67],[-1295,-1.8,-373],10.45,'hsbank'],
  ['porch',[-1307,-2.8,-280.8],[-1303,.24,-273.9],9.65,'hsporch'],
  ['lane',[-1168,-2.24,-322],[-1167,-2.1,-304.2],15.18,'hslane'],
  ['track',[-1347,9.4,-253],[-1384,-4.1,-294],16.1,'hstrack'],
  ['pool',[-1396.6,7,-205.54],[-1397.4,-5,-162],14.54,'hspool'],
  ['gate',[-1396.8,.31,-131.1],[-1391.2,.64,-127],12.4,'hssouth'],
  ['court8',[-1035,4,-264],[-1003,6,-264],9.15,'hscourts'],
  ['yard',[-1085.6,6.3,-433.46],[-1069.6,8,-457],15.8,'hsyard'],
  ['steps',[-1309.3,4.2,0.2],[-1311,.56,7.31],8.3,'hsfarm'],
  ['return',[-1154,1.09,-48.8],[-1185,6.46,-54.3],8.55,'hschem']
]
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/worlds/campus/')
assert(['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&url.protocol==='http:')
url.searchParams.set('capture','')
const mobile=process.env.MOBILE==='1',baseline=process.env.BASELINE==='1'
const registry=JSON.parse(readFileSync('content/authoring/huashan/index.json','utf8'))
const dir=process.env.QA_OUT||'local/huashan'+(mobile?'-mobile':'')
const selected=process.argv.slice(2), frames=Number(process.env.SAMPLE_FRAMES??0)
assert(Number.isInteger(frames)&&frames>=0&&frames<=900)
mkdirSync(dir,{recursive:true})
const browser=await launch(),errors=[],shots=[]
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
  const t0=Date.now()
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  const boot=await page.evaluate(()=>({ms:performance.now(),coarse:matchMedia('(pointer: coarse)').matches,
    width:innerWidth,sites:window.wushan.metrics().campus?.stream?.sites}))
  console.log('start ms',Date.now()-t0,boot.coarse,boot.sites?.ready)
  assert.equal(boot.coarse,mobile)
  assert(!boot.sites?.ready.some(s=>s.startsWith('hs')),'Huashan loaded on initial plaza')
  await page.mouse.move(-10,-10)
  await page.evaluate(()=>document.activeElement?.blur())
  await settleCapture(page)
  for(const [name,eye,target,hour,asset,fov=56] of views){
    if(selected.length&&!selected.includes(name))continue
    const shot=await page.evaluate(async({eye,target,hour,fov,frames,checkRim})=>{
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
          w.renderSteps(1);const work=performance.now()-at
          const now=await next()
          if(i>=12){spans.push(now-t);cpu.push(work)}
          t=now
        }
        const p95=a=>Number(a.sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1].toFixed(1))
        sample={frames,fps:Math.round(1000*frames/spans.reduce((a,b)=>a+b,0)),p95:p95(spans),cpu95:p95(cpu)}
      }
      document.activeElement?.blur()
      const {camera,image,metrics}=w.renderSteps(0,true)
      const rim=checkRim?Array.from({length:101},(_,i)=>w.pick(.45,.42+i*.003).hits[0]?.distance??Infinity):undefined
      return {image,camera,warm,sample,rim,draws:metrics.draws,triangles:metrics.triangles,sites:metrics.campus?.stream?.sites,
        pick:w.pick(.5,.5).hits[0]}
    }, {eye,target,hour,fov,frames,checkRim:name==='edge'})
    const {image,...data}=shot
    writeFileSync(dir+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    console.log(name,Math.round(data.warm),data.triangles,data.draws,data.sample??'',data.sites?.ready,data.pick?.glb?.sourceId)
    shots.push({name,asset,...data})
  }
  writeFileSync(dir+'/report.json',JSON.stringify({boot,errors,shots},null,2))
  assert.deepEqual(errors,[])
  for(const s of shots){
    assert(!s.sites?.failed,s.name+' failed loading a model')
    if(baseline)continue
    assert(s.sites?.ready.includes(s.asset),s.name+' missed '+s.asset)
    if(s.name==='edge')assert(s.rim.every(d=>d>0&&d<12),'Visible gap next to the north path')
    if(s.pick?.glb?.asset?.startsWith('hs')){
      const row=registry.sites.find(row=>row.asset===s.pick.glb.asset)
      const sha=s.pick.glb.asset==='hs17'
        ?createHash('sha256').update(readFileSync('public/models/hs17.glb.gz')).digest('hex')
        :row?.glbSHA256
      assert.equal(s.pick.glb.sha256,sha,'Stale game build at '+s.name)
    }
  }
}finally{await browser.close()}
