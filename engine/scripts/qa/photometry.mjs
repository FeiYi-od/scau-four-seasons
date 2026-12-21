// SPDX-License-Identifier: MIT
// Compare the same player cameras and the same weather between builds.
// Profiling includes a readback, deliberately measuring more than sim time.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'

const cases=[
  ['plaza','arena.point.plaza',14.4],['morning','arena.point.plaza',7.73],['sunset','arena.point.plaza',17.95],
  ['north','arena.point.north',15.15],['library','campus.library',14.33],
  ['avenue','campus.avenue',16.75],['river','campus.ningyin',10.3],['bank','campus.east-bank',8.13],
  ['lake','campus.lake',17.9],['wet','campus.avenue',15.3,'rain'],['mist','campus.east-bank',8.3,'mist'],
  ['yard','campus.hs.yard',9.2],['courtyard','campus.js.tree',13.22],
  ['bakery','campus.xy.terrace',16.05],['bakeryNight','campus.xy.terrace',21],
  ['foyer','campus.xy.street',12.3],['hs','campus.hs.lobby',11.7],
  ['dining','campus.xy.dining',14.1],['street','campus.xy.fan',17.25],
  ['court','arena.point.court',16.45],['gate','campus.gate',8.6],
  ['dusk','campus.hs.yard',18.3],['night','arena.point.plaza',22.25]
]
const args=process.argv.slice(2)
const mobile=process.env.MOBILE==='1'
const viewport=mobile?{width:390,height:844}:{width:+(process.env.WIDTH||1344),height:+(process.env.HEIGHT||790)}
const target=process.env.QA_OUT||'local/photometry'
const count=+(process.env.SAMPLES??7)
const live=Number(process.env.LIVE_FRAMES??0)
assert(Number.isInteger(live)&&live>=0&&live<=600)
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const browser=await launch()
const errors=[],frames=[]
mkdirSync(target,{recursive:true})
try{
  const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,locale:'zh-CN'})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text())){
    if(errors.length<5)console.error(m.text().slice(0,2700))
    errors.push(m.text().slice(0,2700))
  }})
  const t=Date.now()
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.profile)
  const load=Date.now()-t
  await page.mouse.move(-8,-8)
  await page.evaluate(()=>document.activeElement?.blur())
  for(const [key,place,hour,mode='clear'] of cases){
    if(args.length&&!args.includes(key))continue
    const row=await page.evaluate(async({place,hour,mode,count,live})=>{
      const w=window.wushan
      const step=(cmd,n)=>{w.command(cmd);return w.renderSteps(n)}
      step({type:'cycle',pace:'paused'},1)
      step({type:'travel',id:place},23)
      step({type:'time',hour},5)
      step({type:'weather',mode,seconds:.5},90)
      for(let i=0;i<2;i++){await w.warm();w.renderSteps(6)}
      for(let i=0;i<28;i++)w.renderSteps(10)
      const state=w.data().state
      const cam=w.renderSteps(0).camera
      // Yield to the compositor so visibility results can reach WebGL.
      // Do not advance the simulation or change the comparison camera.
      const records=[]
      for(let i=0;i<live;i++){
        await new Promise(requestAnimationFrame)
        const start=performance.now()
        w.renderSteps(0)
        const cpu=performance.now()-start
        const {draws,triangles,water}=w.metrics()
        records.push({start,cpu,draws,triangles,reflection:water?.reflection,hidden:water?.hidden})
      }
      const profiles=[]
      for(let i=0;i<count;i++)profiles.push(w.profile().total)
      const image=w.renderSteps(0,true)
      const canvas=document.querySelector('canvas'),width=canvas.width,height=canvas.height
      const gl=canvas.getContext('webgl2')
      const pixels=new Uint8Array(width*height*4)
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      const hist=new Uint32Array(256)
      let brightness=0,clipped=0,black=0
      for(let i=0;i<pixels.length;i+=4){
        const y=Math.round(.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2])
        hist[y]++;brightness+=y;clipped+=y>=250?1:0;black+=y<=5?1:0
      }
      const n=width*height
      const quantiles=[.01,.05,.25,.5,.75,.95,.99].map(p=>{
        let c=0
        for(let i=0;i<256;i++)if((c+=hist[i])>=n*p)return i
      })
      return {image:image.image,width,height,quantiles,clipped:clipped/n,black:black/n,
        mean:brightness/n,profiles,records,tick:state.tick,actor:state.actor.p,weather:state.weather,
        camera:cam,metrics:w.metrics(),rejected:w.events(0).events.filter(r=>r.type==='command.rejected')}
    },{place,hour,mode,count,live})
    assert.equal(row.rejected.length,0,'rejected '+key)
    assert.equal(row.weather.mode,mode)
    assert(row.quantiles[5]>row.quantiles[1]+14,'empty frame '+key)
    writeFileSync(target+'/'+key+'.jpg',Buffer.from(row.image.split(',')[1],'base64'))
    delete row.image
    frames.push({key,place,hour,mode,...row})
    console.log(key,row.quantiles.join('/'),Math.round(row.mean),row.metrics.draws,
      row.profiles.slice().sort((a,b)=>a-b)[Math.floor(count/2)]?.toFixed(2))
    writeFileSync(target+'/report.json',JSON.stringify({load,viewport,errors,frames},null,2))
    assert.deepEqual(errors,[])
  }
  assert(frames.length)
}finally{await browser.close()}
