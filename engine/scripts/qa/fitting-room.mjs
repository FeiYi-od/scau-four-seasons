// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {launch,cleanShot} from '../chrome.mjs'

const url=process.argv[2]
const output=process.env.QA_OUT||'local/studio/fitting-room'
if(!url)throw Error('Pass the exported fitting room HTML or its URL')
const base=new URL(/^https?:/.test(url)?url:pathToFileURL(url))
base.searchParams.set('qa','')
const browser=await launch()
const report={},errors=[]
try{
  mkdirSync(output,{recursive:true})
  for(const [size,width,height,isMobile] of [['desk',1440,945,false],['portrait',390,844,true],['landscape',844,390,true]]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,isMobile,hasTouch:isMobile})
    const shot=name=>cleanShot(page,output+'/'+size+'-'+name+'.jpg')
    const press=selector=>isMobile?page.tap(selector):page.click(selector)
    const inspect=()=>page.evaluate(()=>window.fitting.inspect())
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,420))})
    page.on('pageerror',e=>errors.push(e.message.slice(0,300)))
    page.on('request',r=>{if(/^https?:/.test(r.url())&&r.url()!==base.href)errors.push('unexpected network dependency')})
    await page.goto(base.href)
    await page.waitForFunction(()=>window.fitting,undefined,{timeout:14000})
    await press('#play')
    assert.equal((await inspect()).playing,false)
    await shot('entry')
    for(const rate of [.5,.25,1]){
      await press('#speed');assert.equal(await page.locator('#speed').textContent(),rate+'×')
    }
    let swaps=0,directions=0
    const actors=await page.locator('[data-person]').evaluateAll(nodes=>nodes.map(n=>n.dataset.person))
    assert(actors.length&&new Set(actors).size===actors.length)
    for(const id of actors){
      if(id!==(await inspect()).id){
        await press('[data-person='+id+']')
        await page.waitForFunction(p=>window.fitting.inspect().id===p,id)
      }
      const initial=await inspect()
      if(['cen','lin','qiao'].includes(id))assert(initial.eyes)
      assert(initial.options.length>0&&new Set(initial.options).size===initial.options.length)
      assert.equal(await page.locator('[data-look]').count(),initial.options.length)
      const choices=initial.options.map((_,i)=>(i+1)%initial.options.length)
      for(const [n,age] of [[0,1.19],[1,1.49],[2,1.49],[3,1.07],[4,.4],[5,1.47],[6,1.25]]){
        await press('#motion button:nth-child('+(n+1)+')')
        assert.equal((await inspect()).action,n)
        await page.evaluate(([n,t])=>window.fitting.seek(n,t),[n,age])
        for(const i of choices){
          const from=await inspect()
          await press('[data-look="'+i+'"]')
          await page.waitForFunction(i=>window.fitting.inspect().active[i],i)
          const to=await inspect()
          for(const key of ['head','geometry','skeleton','pose','time','action','id'])assert.deepEqual(to[key],from[key],key)
          assert.deepEqual(to.active,initial.options.map((_,index)=>index===i))
          assert.equal(to.current,to.options[i])
          assert(to.pose.every(Number.isFinite)&&to.draws>2)
          if(from.current!==to.current)swaps++
          if((!isMobile||id===actors[0])&&[1,2,3,5,6].includes(n)&&i===1)await shot(id+'-'+n)
        }
        assert.equal(await page.isVisible('#way'),n===6||n===4)
        if(n===6){
          assert.equal(await page.locator('#way button').count(),7)
          const blocked=await page.evaluate(()=>[...document.querySelectorAll('button')].flatMap(el=>{
            const r=el.getBoundingClientRect()
            if(!r.width)return []
            const v=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('button')
            return v===el?[]:[el.id||el.textContent||el.ariaLabel]
          }))
          assert.deepEqual(blocked,[])
          for(const d of [1,2,3,4,5,6,0]){
            await press('[data-way="'+d+'"]')
            const mode=await inspect()
            assert.equal(mode.direction,d);assert(mode.playing)
            await page.evaluate(()=>window.fitting.seek(6,1.23))
            const still=await inspect()
            assert.equal(still.direction,d);assert.equal(still.action,6)
            assert(still.hip[1]>.47&&still.hip[1]<.63)
            assert(still.feet[1][0]-still.feet[0][0]>.09)
            assert(still.feet.flat().every(Number.isFinite))
            if(d===6){
              const samples=await page.evaluate(()=>[0,.25,.49,3.72,4.07,4.44].map(t=>{
                window.fitting.seek(6,t)
                return window.fitting.inspect().hip[1]
              }))
              assert(samples[0]>.84&&samples[0]>samples[1]&&samples[1]>samples[2])
              assert(samples[5]>.84&&samples[3]<samples[4]&&samples[4]<samples[5])
            }
            if(id===actors[0]&&d===1){
              await page.evaluate(()=>window.fitting.view(1.4,0))
              await shot('reverse');await press('#reset')
            }
            directions++
          }
          if(!isMobile)for(const [i,key] of ['w','s','a','d','w'].entries()){
            await page.keyboard.press(key)
            assert.equal((await inspect()).direction,i%4)
          }
        }
      }
      await page.evaluate(()=>window.fitting.seek(0,.46))
      if(initial.options.length>1)await press('[data-look="1"]')
      await press('#focus')
      await page.waitForFunction(()=>window.fitting.inspect().zoom===1)
      await shot(id+'-portrait')
      await press('#reset')
      await page.waitForFunction(()=>window.fitting.inspect().zoom===0)
    }
    const steady=(await inspect()).memory
    if(!isMobile){
      await page.mouse.move(650,500);await page.mouse.down();await page.mouse.move(835,482,{steps:6});await page.mouse.up()
      assert(Math.abs((await inspect()).angle)>.7)
      for(const id of [...actors].reverse().concat(actors)){
        await press('[data-person='+id+']')
        await page.waitForFunction(p=>window.fitting.inspect().id===p,id)
        await press('[data-look="0"]')
        if((await inspect()).options.length>1)await press('[data-look="1"]')
        await page.waitForTimeout(90)
      }
      assert.deepEqual((await inspect()).memory,steady)
    }
    await press('#auto')
    const pos=(await inspect()).angle
    await page.waitForFunction(p=>window.fitting.inspect().angle>p+.025,pos)
    await press('#auto')
    await press('#credits');await press('#details');assert(await page.locator('#legal').isVisible());await press('#close')
    await page.locator('#time').focus();await page.keyboard.press('Home')
    assert.equal((await inspect()).time,0)
    await press('#play')
    await page.waitForFunction(()=>window.fitting.inspect().time>.1)
    assert(await page.evaluate(()=>[...document.querySelectorAll('button')].every(el=>{
      const r=el.getBoundingClientRect()
      return !r.width||r.top>=-1&&r.left>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1
    })))
    report[size]={swaps,directions,steady}
    await page.close()
  }
  assert.deepEqual(errors,[])
  writeFileSync(output+'/test.json',JSON.stringify(report,null,2)+'\n')
  console.log(report)
}finally{
  if(errors.length)console.log(errors.slice(0,4))
  await browser.close()
}
