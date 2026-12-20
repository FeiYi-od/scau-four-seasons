// SPDX-License-Identifier: MIT
// Review the same animated skin under outdoor and indoor light. All close
// cameras use capture-only landmarks. Clothing changes go through the phone.
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.hash='north'
const out=process.env.QA_OUT??'local/runs/portrait'
mkdirSync(out,{recursive:true})
const browser=await launch()
try{
  const page=await browser.newPage({viewport:{width:1080,height:1080},locale:'zh-CN'})
  const errors=[],review=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(url.href)
  await page.waitForFunction(()=>!!window.wushan?.renderSteps)
  const still=async()=>{
    await page.mouse.move(-24,-24)
    await page.evaluate(()=>document.activeElement?.blur())
  }
  const command=c=>page.evaluate(c=>window.wushan.command(c),c)
  const advance=ticks=>page.evaluate(ticks=>{
    for(let n=0;n<ticks;n+=3)window.wushan.renderSteps(Math.min(ticks-n,3))
  },ticks)
  const warm=()=>page.evaluate(()=>window.wushan.warm())
  const click=action=>page.locator('[data-action="'+action+'"]:visible').first().click()
  async function outfit(name){
    await page.keyboard.press('KeyP')
    await click('settings')
    await click('closet')
    await click('outfit:'+name)
    await click('wear')
    await still()
    await advance(12)
  }
  async function shoot(name,angle=Math.PI,radius=.57,height=.055,focus='head'){
    const {image,...row}=await page.evaluate(orbit=>{
      const w=window.wushan,before=w.data().state.tick
      const {image,screen,tick,camera}=w.renderSteps(0,true,orbit)
      const anchor=screen[orbit.focus]
      return {image,before,tick,camera,anchor}
    },{angle,radius,height,focus})
    assert.equal(row.before,row.tick,'capture advanced simulation')
    if(row.anchor)assert(Math.hypot(...row.anchor.slice(0,2))<.002,name+' lost camera anchor')
    writeFileSync(out+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    review.push({name,...row})
  }
  await still()
  await warm()
  const yaw=await page.evaluate(()=>window.wushan.data().state.actor.yaw)
  await command({type:'look',yaw,pitch:-.02})
  await advance(69)
  await shoot('face',Math.PI,.576,.074)
  await shoot('oblique',2.57,.485,.062)
  await shoot('side',1.57,.56,.093)
  await shoot('nape',-.36,.59,.13)
  await shoot('chest',-2.97,.91,.088,'thorax')
  await shoot('back',-.22,1.16,.14,'thorax')
  await shoot('hand',1.64,.416,-.151,'handR')
  await shoot('shoe',1.06,.586,.08,'footR')
  await shoot('silhouette',2.49,2.54,.09,null)
  const turns=[.55,-.52,.01]
  for(const [i,pan] of turns.entries()){
    await command({type:'look',yaw:yaw+pan,pitch:-.071})
    await advance(28)
    await shoot('glance'+i,Math.PI-pan,.51,.064)
  }
  const draws=await page.evaluate(()=>window.wushan.profile().rows.filter(r=>r.node==='player-skin'))
  assert.equal(draws.length,1,'expected one skinned surface')
  assert.equal(draws[0].draws,1)
  assert(draws[0].triangles<=20000,'face detail exceeded the actor budget')
  const tick=await page.evaluate(()=>window.wushan.data().state.tick)
  await advance(217-tick)
  await shoot('blink',2.57,.485,.062)
  await advance(19)
  await shoot('open',2.57,.485,.062)
  await outfit('campus')
  await shoot('cotton',2.82,1.41,.12,'thorax')
  await shoot('profile',-2.65,.57,.039)
  await command({type:'time',hour:8})
  await advance(29)
  await shoot('morning',2.52,.56,.041)
  await outfit('sport')
  await command({type:'travel',id:'arena.point.court'})
  await advance(35)
  await warm()
  await shoot('indoor',-2.73,.67,.11)
  await shoot('indoor-shirt',.13,1.33,.08,'thorax')
  const id='sport.entryball'
  const {actor,centre}=await page.evaluate(id=>{
    const {state,objects}=window.wushan.data()
    return {actor:state.actor,centre:objects[id].p}
  },id)
  const target=Math.atan2(actor.p[0]-centre[0],actor.p[2]-centre[2])
  const look=pitch=>command({type:'look',yaw:target,pitch})
  await look(-.51)
  await advance(144)
  await command({type:'grab',id})
  await advance(13)
  await shoot('reach',-.74,1.15,.14,'thorax')
  await advance(42)
  assert.equal(await page.evaluate(()=>window.wushan.data().state.actor.held),id)
  await look(.36)
  await advance(45)
  await shoot('aim',2.18,1.28,.22,'thorax')
  await shoot('shoulder',.64,.937,.21,'thorax')
  await shoot('left-grip',-1.47,.47,.08,'handL')
  await shoot('right-grip',1.59,.40,.087,'handR')
  await command({type:'throw',charge:.87})
  await advance(7)
  await shoot('throw',-.57,1.23,.124,'thorax')
  await shoot('tension',2.37,1.37,.174,'thorax')
  await advance(52)
  await shoot('relax',-.57,1.23,.124,'thorax')
  const denials=await page.evaluate(()=>window.wushan.events(0,{type:'command.rejected'}).events)
  assert.deepEqual(errors,[])
  assert.deepEqual(denials,[])
  writeFileSync(out+'/report.json',JSON.stringify({review,draws},null,2)+'\n')
  console.log('PASS',review.length,'angles',draws[0].triangles,'triangles',draws[0].draws,'draw')
}finally{await browser.close()}
