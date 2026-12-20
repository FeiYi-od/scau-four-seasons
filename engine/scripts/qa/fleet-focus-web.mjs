// SPDX-License-Identifier: MIT
// Build and serve the matching campus bundle, then generate stations with
// node --import tsx scripts/qa/fleet-focus.ts. MOBILE=1 enables real taps.
// --all also visits the authored approach for every vehicle.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {launch,wakeControls} from '../chrome.mjs'

const file=process.env.FOCUS_INPUT??'local/fleet-focus/focus.json'
const {rows,controls}=JSON.parse(readFileSync(file,'utf8'))
const mobile=!!Number(process.env.MOBILE),all=process.argv.includes('--all')
const home=process.env.QA_OUT??'local/fleet-focus/'+(mobile?'touch':'desktop')
mkdirSync(home,{recursive:true})
const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('debug','')
// Regression cases were identified by comparing the actual centre-screen
// mesh hit to the prompt. Only ids and viewpoints are fixed, all transforms,
// target names and expected physical approvals come from the new run.
const cases=new Set()
const sample=(key,ids)=>ids.split(' ').forEach(id=>cases.add('fleet.'+(id.includes('.')?id:'stock.'+id)+'/'+key))
sample('end-front','002 026 159 167 195 199 215 219 227')
sample('end-rear','085 194 commuter.life-001-01 commuter.life-045-02 014 026 street.rice-07')
sample('diag-o-front','062 190')
sample('entry','street.rice-03 street.rice-07')
sample('diag-rear','street.rice-03 street.rice-07')
sample('diag-o-rear','street.rice-07')
const stations=rows.filter(r=>r.at&&!r.obstruction&&cases.has(r.id+'/'+r.key))
assert.equal(stations.length,cases.size,'rerun the complete headless fleet audit')
const models=new Set()
for(const r of rows)if(r.key==='approach'&&r.plan==='ok'&&(all||!models.has(r.asset))){
  stations.push(r)
  models.add(r.asset)
}
assert.equal(controls?.length,2,'rerun the complete headless fleet audit')
stations.push(...controls)
const errors=[],records=[],browser=await launch()
try{
  const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1192,height:672},hasTouch:mobile,isMobile:mobile,locale:'zh-CN'})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|shader error/i.test(m.text()))errors.push(m.text().slice(0,220))})
  await page.addInitScript(()=>localStorage.setItem('wushan.controls.guide','on'))
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.frameFrom,null,{timeout:60000})
  const button=action=>page.locator('[data-action="'+action+'"]:visible').first()
  const input=async (key,action)=>{
    if(!mobile)return page.keyboard.press(key)
    await wakeControls(page,true)
    await button(action).tap({timeout:5000})
  }
  await input('c','camera')
  for(const r of stations){
    const expected=r.plan==='ok'
    const found=await page.evaluate(async r=>{
      const w=window.wushan
      if(r.place)w.debug({type:'debug.place',id:r.id,p:r.place,yaw:0})
      w.debug({type:'debug.pose',p:[...r.at],yaw:r.yaw,pitch:r.pitch})
      w.renderSteps(15)
      await w.warm()
      let frame=w.renderSteps(10)
      const target=r.cabin&&!r.place?[r.body[0],r.body[1]+1,r.body[2]]:r.target
      // Aim from the camera, including the first-person player's head offset.
      for(let i=0;i<2;i++){
        const [x,y,z]=frame.camera.eye,dx=target[0]-x,dy=target[1]-y,dz=target[2]-z
        w.command({type:'look',yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz))})
        frame=w.renderSteps(9)
      }
      const hit=w.pick(.5,.5).hits.find(h=>h.entity&&h.entity!=='player')
      const fleet=frame.metrics.fleet
      return {target,hit:hit?.entity,path:hit?.path,eye:frame.camera.eye,view:w.actor().camera.view,
        active:fleet.active.includes(r.id),hidden:fleet.hidden.includes(r.id),at:w.data().state.actor.p}
    },r)
    await wakeControls(page,mobile)
    await page.mouse.move(-24,-16)
    await page.evaluate(()=>document.activeElement?.blur())
    const prompt=mobile?button('use'):page.locator('#interaction:visible strong').first()
    const text=await prompt.count()?(await prompt.textContent())?.trim():null
    const photo=r.id+'-'+r.key+'.jpg'
    if(!all||r.key!=='approach'||found.hit!==r.id||!text?.includes(r.name))
      await page.screenshot({path:home+'/'+photo,quality:92,animations:'disabled'})
    // With no available transfer the touch interface has no Use button.
    // Keyboard attempts must receive a real rejection from the kernel.
    if(!mobile||expected||text)await input('e','use')
    const result=await page.evaluate(()=>{
      const w=window.wushan
      w.renderSteps(2)
      const a=w.data().state.actor
      const event=w.events(0).events.at(-1)
      return {used:a.transition?.host||a.riding||a.held,denied:event?.type==='command.rejected'?event.data?.reason:null}
    })
    const ok=found.view==='first'&&found.hit===r.id&&found.active&&found.hidden&&
      (expected?text?.includes(r.name)&&result.used===r.id:!text&&!result.used&&(mobile||result.denied==='boarding-blocked'))
    records.push({id:r.id,key:r.key,plan:r.plan,name:r.name,text,...found,...result,ok:Boolean(ok)})
    if(!ok)errors.push(JSON.stringify(records.at(-1)))
    if(result.used)await page.evaluate(()=>{
      const w=window.wushan
      w.command({type:'cancel'})
      w.renderSteps(25)
    })
  }
}finally{
  await browser.close()
  writeFileSync(home+'/web.json',JSON.stringify({mobile,all,records,errors},null,2))
}
console.log({mobile,stations:stations.length,allowed:records.filter(r=>r.used===r.id).length,
  blocked:records.filter(r=>r.ok&&r.plan==='boarding-blocked').length,errors:errors.length})
assert.equal(errors.length,0,errors.slice(0,3).join('\n'))
