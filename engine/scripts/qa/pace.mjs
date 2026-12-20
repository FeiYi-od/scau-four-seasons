// SPDX-License-Identifier: MIT
// Only the keyboard moves the character. The observer reads fixed-tick input.
import {strict as assert} from 'node:assert'
import {launch} from '../chrome.mjs'
const browser=await launch()
try{
  const page=await browser.newPage({viewport:{width:1152,height:720},locale:'zh-CN'})
  const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
  url.hash='court'
  url.searchParams.set('capture','')
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const open=async first=>{
    if(first)await page.goto(url.href,{timeout:100000})
    else await page.reload({timeout:100000})
    await page.waitForFunction(()=>!!window.wushan?.renderSteps,null,{timeout:100000})
    await page.evaluate(()=>window.wushan.renderSteps(9,false))
  }
  const press=key=>page.keyboard.press(key)
  async function read(expected,sprint=false,diagonal=false){
    const k=page.keyboard
    await k.down('w')
    if(diagonal)await k.down('d')
    const m=await page.evaluate(()=>{
      window.wushan.renderSteps(8,false)
      return window.wushan.data().state.actor.motion
    })
    if(diagonal)await k.up('d')
    await k.up('w')
    console.log(m.forward,m.right,m.sprint)
    assert(Math.abs(Math.hypot(m.forward,m.right)-expected)<.001)
    assert.equal(m.sprint,sprint)
  }
  await open(true)
  await read(.5)
  await read(.5,false,true)
  await page.keyboard.down('Shift')
  await read(1,true)
  await page.keyboard.up('Shift')
  await read(.5)
  await press('t')
  await read(1)
  await open(false)
  await read(1)
  await press('t')
  await read(.5)
  await open(false)
  await read(.5)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
