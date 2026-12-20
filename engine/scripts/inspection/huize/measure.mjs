// SPDX-License-Identifier: MIT
// One Chromium, serial trials. No external URL is reachable from the test pages.
import {strict as assert} from 'node:assert'
import {createServer} from 'node:http'
import {createReadStream,existsSync,mkdirSync,readFileSync,statSync,writeFileSync} from 'node:fs'
import {resolve,join,extname,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launch,wakeControls} from '../../chrome.mjs'

const [root,out]=process.argv.slice(2,4).map(v=>resolve(v))
assert(root&&out,'measure.mjs STAGE NEW-OUT [before whole core near fail corrupt cancel touch offline]')
const selected=process.argv.slice(4)
const cases=selected.length?selected:['before','whole','core','near','fail','corrupt','cancel','touch']
const rig={
  entry:{eye:[-830.9,-6.8,205.1],target:[-820.98,-6.04,209.38],fov:57},
  table:{eye:[-822.32,-7.55,209.25],target:[-820.97,-8.39,209.35],fov:62},
  roof:{eye:[-816,1,213],target:[-821,-5,209],fov:54},
  stairs:{eye:[-827.7,-7.98,207.89],target:[-822.52,-8.23,209.04],fov:62},
  away:{eye:[-830.9,-6.8,205.1],target:[-840,-6,200],fov:57},
  far:{eye:[-987,16,204],target:[-821,-4,209.38],fov:54},
  edge:{eye:[-925,10,204],target:[-821,-4,209.38],fov:54},
}
const save=(k,data)=>writeFileSync(join(out,k+'.json'),JSON.stringify(data)+'\n',{flag:'wx'})
const saveImage=(name,data)=>writeFileSync(join(out,name+'.jpg'),Buffer.from(data.split(',')[1],'base64'),{flag:'wx'})
const quantile=(list,p)=>[...list].sort((a,b)=>a-b)[Math.floor((list.length-1)*p)]
const ms=vals=>({p50:quantile(vals,.5),p90:quantile(vals,.9),max:Math.max(...vals)})
const mime={'.gz':'application/octet-stream','.js':'text/javascript','.json':'application/json','.html':'text/html'}
let dist
const server=createServer((req,res)=>{
  try{
    const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname)
    const file=resolve(dist,path==='/'?'index.html':'.'+path)
    if(!file.startsWith(dist+sep)||!statSync(file).isFile())throw Error()
    res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream')
    createReadStream(file).on('error',()=>res.destroy()).pipe(res)
  }catch{res.writeHead(404);res.end()}
})
const mode=async(browser,name)=>{
  const mobile=name==='touch',offline=name==='offline'
  const variant=['before','whole','core'].includes(name)?name:'near'
  dist=join(root,variant,'dist')
  const launchPage=offline?'五山引擎.html':'index.html'
  const byMap=join(dist,'worlds/campus')
  if(existsSync(join(byMap,launchPage))&&(offline||!existsSync(join(dist,launchPage))))dist=byMap
  const origin='http://127.0.0.1:'+server.address().port
  const entry=offline?pathToFileURL(join(dist,'五山引擎.html')).href:origin+'/'
  assert(existsSync(join(dist,offline?'五山引擎.html':'index.html')),entry)
  const page=await browser.newPage({
    viewport:mobile?{width:412,height:890}:{width:1280,height:800},deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,
    locale:'zh-CN',serviceWorkers:'block'
  })
  const data={mode:name,issues:[],requests:[],draw:{},states:[],origin:'loopback'}
  let delayed=false,allow
  const gate=new Promise(r=>{allow=r})
  page.on('pageerror',e=>data.issues.push(e.message))
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url())
    if(offline&&url.protocol==='file:'&&url.href.split('?')[0]===entry)return r.continue()
    if(offline||url.origin!==origin)return r.abort()
    if(/huize/i.test(url.pathname))data.requests.push(url.pathname)
    if(/huizeDetail\./.test(url.pathname)){
      if(name==='fail')return r.fulfill({status:404,body:'missing'})
      if(name==='corrupt'){
        const bytes=readFileSync(join(dist,url.pathname))
        bytes[bytes.length-12]^=1
        return r.fulfill({status:200,body:bytes})
      }
      if(['near','cancel'].includes(name)&&!delayed){delayed=true;await gate}
    }
    return r.continue()
  })
  const cdp=await page.context().newCDPSession(page)
  const state=async tag=>{
    const s=await page.evaluate(()=>window.__nearParts??null)
    data.states.push({tag,...s})
    return s
  }
  const observe=async(tag,pose,profile=false)=>{
    const {shot,image}=await page.evaluate(async({pose,iterations})=>{
      const w=window.wushan
      if(pose)w.frameFrom(pose)
      w.renderSteps(2)
      await w.warm()
      w.renderSteps(2)
      const {image,metrics,fixed,camera}=w.renderSteps(0,true)
      const cpu=[],sync=[]
      for(let i=0;i<iterations;i++){
        const p=w.profile()
        cpu.push(p.cpu);sync.push(p.total)
      }
      const hits=[]
      for(const u of [.32,.5,.7])for(const v of [.27,.4,.65]){
        const h=w.pick(u,v).hits[0]
        if(h?.glb?.asset?.startsWith('huize'))hits.push(h.glb)
      }
      return {image,shot:{fixed,camera,metrics,hits,cpu,sync}}
    },{pose,iterations:profile?13:0})
    const {metrics,cpu,sync}=shot
    const {draws,triangles,geometries,textures,software,scale}=metrics
    shot.metrics={draws,triangles,geometries,textures,software,scale,errors:metrics.campus?.errors}
    if(profile)shot.timingsMs={cpu:ms(cpu.slice(2)),sync:ms(sync.slice(2))}
    shot.heap=await cdp.send('Runtime.getHeapUsage')
    data.draw[tag]=shot
    saveImage(name+'-'+tag,image)
    return state(tag)
  }
  const orient=pose=>page.evaluate(p=>{wushan.frameFrom(p);wushan.renderSteps(1)},pose)
  const wait=async status=>page.waitForFunction(s=>window.__nearParts?.status===s,status,{timeout:45000})
  const move=async()=>{
    await page.evaluate(()=>{
      const w=window.wushan
      w.frameFrom(null)
      const t=Math.atan2(209.38-207.81573836,-820.98+825.96952566)
      const x=Math.cos(t),z=Math.sin(t)
      w.debug({type:'debug.pose',p:[-820.98-6.5*x,-8.2,209.38-6.5*z],yaw:Math.atan2(-x,-z),pitch:-.2})
      w.renderSteps(60)
    })
    data.input=mobile?'touch':'keyboard'
    const travel=async(key,n)=>{
      if(mobile){
        await wakeControls(page,true)
        const r=await page.locator('#stick').boundingBox()
        assert(r)
        const point={id:1,x:r.x+r.width*.5,y:r.y+r.height*.5}
        const stick=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
        await stick('touchStart',point)
        await stick('touchMove',{...point,y:point.y+r.width*(key==='w'?-.39:.39)})
        await page.evaluate(n=>wushan.renderSteps(n).fixed,n)
        await stick('touchEnd')
        return page.evaluate(()=>wushan.renderSteps(25).fixed)
      }
      await page.keyboard.down(key)
      await page.evaluate(n=>wushan.renderSteps(n).fixed,n)
      await page.keyboard.up(key)
      return page.evaluate(()=>wushan.renderSteps(25).fixed)
    }
    const start=await page.evaluate(()=>wushan.renderSteps(0).fixed)
    const inside=await travel('w',183)
    const end=await travel('s',179)
    data.walk={start,inside,end}
    if(variant!=='before'){
      assert(Math.abs(inside[1]+8.87)<.03&&Math.hypot(inside[0]+820.98,inside[2]-209.38)<1.15,JSON.stringify(data.walk))
      assert(Math.hypot(end[0]+820.98,end[2]-209.38)>6.4,JSON.stringify(data.walk))
    }
  }
  try{
    const start=performance.now()
    await page.goto(entry+'?capture&debug',{timeout:120000})
    await page.waitForFunction(()=>window.wushan?.debug,null,{timeout:120000})
    data.bootMs=performance.now()-start
    await page.evaluate(()=>{
      const w=window.wushan
      w.command({type:'cycle',pace:'paused'});w.command({type:'time',hour:15.35})
      w.command({type:'weather',mode:'clear',seconds:.1});w.renderSteps(24)
    })
    if(process.env.FILM==='1'&&['before','near'].includes(name)){
      allow()
      mkdirSync(join(out,name))
      await page.evaluate(async()=>{
        const w=window.wushan
        const t=Math.atan2(209.38-207.81573836,-820.98+825.96952566)
        const x=Math.cos(t),z=Math.sin(t)
        w.debug({type:'debug.pose',p:[-820.98-6.5*x,-8.2,209.38-6.5*z],yaw:Math.atan2(-x,-z),pitch:-.12})
        w.renderSteps(75)
        await w.warm()
      })
      if(name==='near')await wait('ready')
      await page.evaluate(async()=>{wushan.renderSteps(20);await wushan.warm()})
      data.track=[]
      for(const [key,frames]of [['',20],['w',61],['',18],['s',60],['',15]]){
        if(key)await page.keyboard.down(key)
        for(let i=0;i<frames;i++){
          const {image,...hit}=await page.evaluate(()=>{
            const {fixed,tick,camera,image}=wushan.renderSteps(3,true)
            return {fixed,tick,camera,image}
          })
          data.track.push({key,...hit})
          saveImage(name+'/'+String(data.track.length).padStart(4,'0'),image)
        }
        if(key)await page.keyboard.up(key)
      }
      assert.deepEqual(data.issues,[])
      console.log(name,'film frames',data.track.length,data.track.at(-1).fixed)
      return
    }
    const full=['before','whole','core','near'].includes(name)
    if(full)await observe('spawn',null,true)
    assert(!data.requests.some(s=>s.includes('huizeDetail.')),'Detail on initial spawn')
    await page.evaluate(()=>{
      wushan.debug({type:'debug.pose',p:[-835.8,-8.82,205.57],yaw:-1.88,pitch:-.1})
      wushan.renderSteps(45)
    })
    await orient(rig.entry)
    if(name==='near'||name==='cancel'){
      assert.equal((await observe('waiting',rig.entry)).status,'loading')
      if(name==='cancel'){
        await orient(rig.far)
        assert.equal((await state('cancel')).aborted,1)
      }
    }else if(full)await orient(rig.entry)
    allow()
    if(name==='cancel')await orient(rig.entry)
    const lost=name==='fail'||name==='corrupt'
    if(variant==='near')await wait(lost?'degraded':'ready')
    const initial=await observe('entry',rig.entry,full)
    if(variant==='near')assert.equal(initial.active,lost?0:1)
    if(full||lost||mobile)await observe('table',rig.table,full)
    if(full||mobile)await observe('stairs',rig.stairs)
    if(full||offline||mobile)await observe('roof',rig.roof,full)
    if(['near','touch','offline'].includes(name)){
      for(let i=0;i<6;i++)await orient(i%2?rig.entry:rig.away)
      await orient(rig.edge)
      const turned=await observe('return',rig.entry)
      assert.equal(turned.shown,1);assert.equal(turned.active,1);assert.equal(turned.released,0)
      await orient(rig.far)
      const far=await state('evict')
      assert.equal(far.active,0);assert.equal(far.released,1)
      await orient(rig.roof);await wait('ready')
      const back=await observe('reloaded',rig.entry)
      assert.equal(back.active,1);assert.equal(back.shown,2);assert.equal(back.errors,0)
    }
    if(['near','fail','corrupt','offline'].includes(name)){
      await orient(rig.far)
      const fall=await page.evaluate(async()=>{
        const w=window.wushan,path=[]
        const t=Math.atan2(209.38-207.81573836,-820.98+825.96952566),dx=Math.cos(t),dz=Math.sin(t)
        const p=[-820.98-2.25*dx,105,209.38-2.25*dz]
        w.debug({type:'debug.pose',p,yaw:Math.atan2(-dx,-dz),pitch:-.35})
        for(let i=0;i<100;i++){
          const pt=w.renderSteps(9).fixed
          w.frameFrom({eye:[pt[0]-4.5,pt[1]+2.35,pt[2]+1.2],target:[-821,-4.5,209.38],fov:59})
          const {tick}=w.renderSteps(0)
          const a=w.data().state.actor,detail=window.__nearParts
          path.push({tick,pt,grounded:a.grounded,active:detail.active,status:detail.status})
          if(a.grounded&&i>3)break
          await new Promise(r=>setTimeout(r,0))
        }
        return path
      })
      data.fall=fall
      const landing=fall.at(-1)
      await observe('landed',rig.roof)
      assert(landing.grounded&&landing.pt[1]>-5.1&&landing.pt[1]<-1.9,JSON.stringify(fall.slice(-3)))
      assert(fall.every(s=>s.active<=1))
    }
    const traces=Object.values(data.draw).flatMap(s=>s.hits)
    if(variant!=='before'){
      assert(traces.length&&traces.every(h=>h.sourceId?.startsWith('wsp.')))
      if(variant==='near'&&!lost)assert(traces.some(h=>h.asset==='huizeDetail'))
    }
    await move()
    await state('walk')
    if(variant!=='before'){
      data.mobileEntrance=await page.evaluate(()=>{
        wushan.command({type:'travel',id:'huize.approach'})
        return wushan.renderSteps(72).fixed
      })
      const [x,y,z]=data.mobileEntrance
      assert(Math.hypot(x+827.182335,y+9.542,z-207.435511)<.06,'West arrival '+JSON.stringify(data.mobileEntrance))
    }
    assert.deepEqual(data.issues,[])
    console.log(name,Math.round(data.bootMs),data.draw.entry.metrics.triangles,data.walk.inside,
      data.draw.entry.timingsMs?.sync.p50,initial?.status)
  }finally{
    allow()
    save(name,data)
    await page.close()
  }
}
mkdirSync(out,{recursive:false})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
let browser
try{
  browser=await launch()
  for(const name of cases)await mode(browser,name)
}finally{
  await browser?.close()
  server.closeAllConnections()
  server.close()
}
