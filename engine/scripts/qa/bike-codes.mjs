// SPDX-License-Identifier: MIT
// Reuse the same near slots across parking zones. All expected names come
// from the phone catalog. No vehicle is teleported or assigned a new name.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {Quaternion,Vector3} from 'three'
import {launch} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('debug','')
url.searchParams.set('capture','')
const mobile=process.env.MOBILE==='1'
const out=process.env.QA_OUT||'local/bike-codes'+(mobile?'-touch':'')
const data=file=>JSON.parse(readFileSync(file+'.json','utf8'))
const model=n=>data('content/vehicles/'+n)
const units=[...model('stock').units,...model('commuter').units]
const route=['001','002','life-009-01','life-001-01','008','009','pond-001-04','hs-067-09','life-020-03','001']
const views={
  blue:[[.216,.641,-.295],[0,.467,.11606],36],
  yellow:[[.187,.646,-.259],[0,.425,.0809],36],
  cycle:[[0,1.342,-.228],[0,1.0385,-.344],27],
  moped:[[.085,.627,1.15],[0,.542,.626],35]
}
const log=[],errors=[],browser=await launch()
const before=process.env.REFERENCE?data(process.env.REFERENCE+'/report'):undefined
try{
  mkdirSync(out,{recursive:true})
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:980,height:660},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,locale:'zh-CN'})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|shader error/i.test(m.text()))errors.push(m.text().slice(0,500))})
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.frameFrom,null,{timeout:60000})
  await page.mouse.move(-8,-8)
  await page.evaluate(()=>{document.activeElement?.blur();wushan.command({type:'time',hour:9.5});wushan.renderSteps(35)})
  const names=await page.evaluate(()=>wushan.fleet({limit:500}).items.map(i=>[i.id,i.name]))
  const fleet=new Map(names)
  const all=units.map(({id})=>fleet.get(id)?.match(/ · (\d{3}|[HLP]\d{4})$/)?.[1])
  assert(all.every(Boolean),'unsupported phone code')
  assert.equal(new Set(all).size,units.length,'duplicate code')
  console.log(all.length,'unique short codes')
  for(const [i,key] of route.entries()){
    const {id,p,approach,asset}=units.find(u=>u.key===key)
    const name=fleet.get(id)
    assert.match(name,/ · (\d{3}|[HLP]\d{4})$/)
    const body=await page.evaluate(async ({id,p,at})=>{
      const yaw=Math.atan2(at[0]-p[0],at[2]-p[2])
      wushan.debug({type:'debug.pose',p:at,yaw,pitch:-.32})
      wushan.renderSteps(22)
      await wushan.warm()
      return wushan.data().objects[id]
    },{id,p,at:approach})
    const q=new Quaternion().fromArray(body.q)
    const offset=model(asset).box.size[1]*.5+.02
    const toWorld=([x,y,z])=>new Vector3(x,y-offset,z).applyQuaternion(q).add(new Vector3(...body.p)).toArray()
    const [eye,target,fov]=views[asset]
    const frame={eye:toWorld(eye),target:toWorld(target),fov}
    const {image,camera,active,hidden,hit,budget}=await page.evaluate(async f=>{
      wushan.frameFrom(f)
      wushan.renderSteps(0)
      await wushan.warm()
      const {camera,metrics:m,image}=wushan.renderSteps(0,true)
      const hit=wushan.pick(.5,.5).hits.find(h=>h.entity)?.entity
      wushan.frameFrom(null)
      return {image,camera,active:m.fleet.active,hidden:m.fleet.hidden,hit,budget:[m.draws,m.triangles,m.textures]}
    },frame)
    const file=i+'-'+name.split(' · ').at(-1)+'.jpg'
    writeFileSync(out+'/'+file,Buffer.from(image.split(',')[1],'base64'))
    const row={id,name,asset,camera,body,budget,hit,file}
    log.push(row)
    console.log(file,id,hit,budget)
    assert.deepEqual(errors,[])
    assert(active.includes(id)&&hidden.includes(id),id)
    assert.equal(hit,id)
    if(before)assert.deepEqual(row,before[i])
  }
  writeFileSync(out+'/report.json',JSON.stringify(log,null,2)+'\n')
}finally{await browser.close()}
