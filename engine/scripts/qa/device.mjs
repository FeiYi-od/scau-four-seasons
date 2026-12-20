// SPDX-License-Identifier: MIT
// Real input and canvas readback, no debug movement or injected commands.
import {wakeControls,launch} from '../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
const b=await launch(),dir=process.env.QA_OUT||'local/device'
mkdirSync(dir,{recursive:true})
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const results=[]
try{
 for(const [width,height] of [[1280,760],[390,844],[320,568],[740,360],[568,320]]){
  if(process.argv.length>2&&!process.argv.includes(String(width)))continue
  const mobile=width!==1280,errors=[],report={width,height,shots:[],errors}
  const p=await b.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
  p.on('pageerror',e=>{console.error('PAGE',e.message);errors.push(e.message)})
  p.setDefaultTimeout(9000)
  const tick=n=>p.evaluate(t=>{wushan.renderSteps(t);return wushan.data().state},n)
  const node=id=>p.locator('#modal button[data-action="'+id+'"]').first()
  const press=async id=>mobile?node(id).tap():node(id).click()
  async function select(id){
    const next=p.locator('#handset button[data-turn="1"]')
    const count=await p.locator('.bike-pages i').count()
    for(let n=1;n<count&&!await node(id).count();n++)mobile?await next.tap():await next.click()
    await press(id)
  }
  async function phone(){
    await wakeControls(p,mobile)
    if(mobile)await p.locator('#quick [data-action=phone]').tap();else await p.keyboard.press('p')
    await p.waitForFunction(()=>document.querySelector('#modal').style.getPropertyValue('--lift')==='1.0000')
  }
  async function shot(tag){
    await p.mouse.move(-9,-9)
    await p.evaluate(()=>document.activeElement?.blur())
    await p.waitForTimeout(300)
    const result=await p.evaluate(()=>{
      const body=document.querySelector('#handset .phone-body')
      const c=body.querySelector('canvas.bike-preview')
      const r=body.getBoundingClientRect(),o=c?.getBoundingClientRect()
      const outside=[...body.querySelectorAll('button')].filter(e=>{
        const {x,y,width,height}=e.getBoundingClientRect()
        return !!width&&!!height&&(y<r.y-1||y+height>r.bottom+1||x<r.x-1||x+width>r.right+1)
      }).map(e=>e.dataset.action)
      if(!c)return {outside,dx:body.scrollWidth-body.clientWidth,dy:body.scrollHeight-body.clientHeight}
      const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data
      let opaque=0,key=0,silhouette=0
      for(let i=0;i<d.length;i+=4)if(d[i+3]>85){
        opaque++;silhouette=Math.imul(silhouette^i,16777619);key=Math.imul(key^i^d[i]^d[i+1]*31^d[i+2]*79,16777619)
      }
      return {outside,dx:body.scrollWidth-body.clientWidth,dy:body.scrollHeight-body.clientHeight,
        size:[o.width,o.height],silhouette,ratio:opaque/(d.length/4),key,spin:Number(c.dataset.spin)}
    })
    report.shots.push({tag,...result})
    console.log(width,tag,JSON.stringify(result))
    await p.screenshot({path:dir+'/'+width+'-'+tag+'.png',animations:'disabled'})
    assert.equal(result.dx,0)
    assert.equal(result.dy,0)
    assert.deepEqual(result.outside,[])
    if(result.ratio!==undefined)assert(result.ratio>.012&&result.ratio<.65)
    return result
  }
  try{
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.renderSteps,undefined,{timeout:60000})
    const before=await tick(12)
    await phone()
    await shot('home');await press('garage')
    const blue=await shot('blue')
    const group=async title=>{const b=p.getByRole('tab',{name:title,exact:true});if(mobile)await b.tap();else await b.click()}
    const canvasRef=await p.locator('.bike-preview').elementHandle()
    const anchors=()=>p.evaluate(()=>['.ride-groups','.bike-tabs','.bike-ops'].map(s=>document.querySelector(s).getBoundingClientRect().y))
    const baseline=await anchors()
    const turn=async d=>{const el=p.locator('#handset [data-turn="'+d+'"]');mobile?await el.tap():await el.click()}
    const current=()=>p.locator('.bike-tabs [aria-selected=true]').getAttribute('data-action')
    const initial=await current()
    await turn(1);assert.notEqual(await current(),initial)
    await turn(-1);assert.equal(await current(),initial)
    assert.equal(await p.locator('.bike-tabs').getByText(/上一组|下一组/).count(),0)
    await group('汽车')
    assert.deepEqual(await anchors(),baseline)
    assert(await canvasRef.evaluate(c=>c===document.querySelector('.bike-preview')))
    const car=await shot('car')
    assert.notEqual(car.key,blue.key)
    assert(await node('summon:fleet.so7').isVisible())
    await press('unit:fleet.cove')
    assert.notEqual((await shot('cove')).key,car.key)
    assert(await node('summon:fleet.cove').isVisible())
    await select('unit:fleet.street.teaching-sedan')
    assert.notEqual((await shot('sedan')).key,car.key)
    await group('校巴')
    const trolley=await shot('coach')
    assert.notEqual(trolley.key,blue.key)
    await select('unit:fleet.coach.paifang')
    assert.deepEqual(await anchors(),baseline)
    assert(await node('summon:fleet.coach.paifang').isVisible())
    await group('两轮')
    await press('unit:fleet.yellow')
    const yellow=await shot('yellow')
    assert.notEqual(blue.key,yellow.key)
    const canvas=p.locator('canvas.bike-preview')
    const rect=await canvas.boundingBox()
    const at=f=>({x:rect.x+rect.width*f,y:rect.y+rect.height*.58})
    if(mobile){
      const cdp=await p.context().newCDPSession(p)
      const touch=(type,n)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:n?[{id:1,...at(n)}]:[]})
      await touch('touchStart',.32);await touch('touchMove',.46);await touch('touchMove',.61);await touch('touchEnd')
    }else{
      const from=at(.32),to=at(.61)
      await p.mouse.move(from.x,from.y);await p.mouse.down();await p.mouse.move(to.x,to.y,{steps:5});await p.mouse.up()
    }
    const after=await shot('rotated')
    assert.notEqual(yellow.spin,after.spin)
    assert.notEqual(yellow.key,after.key)
    const read=()=>p.evaluate(()=>wushan.data().state)
    assert.deepEqual((await read()).vehicles,before.vehicles)
    await press('locate-bike:fleet.yellow')
    const rung=await tick(8)
    assert(rung.vehicles['fleet.yellow'].lastBell>=before.tick)
    assert.deepEqual(rung.vehicles['fleet.blue'],before.vehicles['fleet.blue'])
    const events=await p.evaluate(()=>wushan.events(0).events)
    const bell=events.find(e=>e.type==='vehicle.bell')
    assert(bell?.data?.remote&&bell.subject==='fleet.yellow')
    await p.waitForFunction(()=>document.querySelector('#modal').hidden)
    await phone();await press('garage')
    assert.equal(await node('unit:fleet.yellow').getAttribute('aria-selected'),'true')
    await press('summon:fleet.yellow');await tick(18)
    await p.waitForFunction(()=>document.querySelector('#modal').hidden)
    await phone();await press('garage')
    assert(await node('ride:fleet.yellow').isVisible())
    // The live vehicle can have different light and signal materials
    // after recall. Compare the actual projected shape in the same pose.
    const near=await shot('near')
    assert.equal(near.silhouette,yellow.silhouette)
    assert.equal(near.spin,yellow.spin)
    assert.equal(await node('unit:fleet.yellow').getAttribute('aria-selected'),'true')
    await press('ride:fleet.yellow')
    const riding=await tick(300)
    assert.equal(riding.actor.riding,'fleet.yellow')
    await p.waitForFunction(()=>document.querySelector('#modal').hidden)
    await phone();await press('garage')
    assert.equal((await shot('aboard')).spin,yellow.spin)
    assert.equal(await node('unit:fleet.yellow').getAttribute('aria-selected'),'true')
    await press('use')
    const final=await tick(295)
    assert.equal(final.actor.riding,null)
    assert.deepEqual(errors,[])
    results.push(report)
    writeFileSync(dir+'/device.json',JSON.stringify(results,null,2))
  }finally{await p.close()}
 }
}finally{await b.close()}
