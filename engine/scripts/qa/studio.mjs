// SPDX-License-Identifier: MIT
import {launch,wakeControls} from '../chrome.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {register} from 'tsx/esm/api'
register()
const {sample}=await import('../avatar/sample.ts')

const out=process.env.QA_OUT||'local/studio'
mkdirSync(out,{recursive:true})
const chrome=await launch(),url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
const glb=Buffer.from(sample()),hash=createHash('sha256').update(glb).digest('hex')
const touch={width:390,height:844},wide={width:1360,height:800}
try{
  for(const mobile of [false,true]){
    const label=mobile?'mobile':'desktop'
    if(process.argv.length>2&&!process.argv.includes(label))continue
    const ctx=await chrome.newContext({locale:'zh-CN',hasTouch:mobile,isMobile:mobile,viewport:mobile?touch:wide})
    const p=await ctx.newPage(),errors=[],checks=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))})
    p.setDefaultTimeout(35000)
    const click=async k=>{
      const target=p.locator('#modal:not(.stowing) [data-action="'+k+'"]:visible').first()
      if(mobile)await target.tap()
      else await target.click()
    }
    const phone=async()=>{
      if(mobile){
        await wakeControls(p,true);await p.locator('#play [data-action=phone]').tap()
      }else await p.keyboard.press('p')
      await p.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000'&&!document.querySelector('#modal').hidden)
    }
    const ready=()=>p.waitForFunction(()=>document.querySelector('.wear:enabled'))
    // Measure before any tap. Locator.tap would otherwise scroll a cropped
    // button into view and hide a regression in the initial layout.
    const checkControls=async()=>{
      const layout=await p.evaluate(()=>{
        const body=document.querySelector('#handset .phone-body'),box=body.getBoundingClientRect()
        const buttons=body.querySelectorAll('.dresser button')
        const controls={}
        for(const button of buttons){
          const r=button.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
          controls[button.dataset.action]={
            width:r.width,height:r.height,top:r.top-box.top,bottom:box.bottom-r.bottom,
            active:!button.disabled&&hit?.closest('button')===button
          }
        }
        return {w:innerWidth,h:innerHeight,scroll:body.scrollTop,controls}
      })
      checks.at(-1).layout=layout
      assert.equal(layout.scroll,0)
      for(const k of ['wear','models','equip-line','equip-mask','hood:visor','hood:silk']){
        assert(layout.controls[k],k)
      }
      for(const [name,r] of Object.entries(layout.controls)){
        const info=JSON.stringify({name,w:layout.w,h:layout.h,...r})
        assert(r.active&&r.top>=-1&&r.bottom>=-1,info)
        assert(r.width>=60&&r.height>=(layout.h<375?34:38),info)
      }
    }
    const state=()=>p.evaluate(()=>{
      const w=window.wushan,ui=document.querySelector('#handset .phone-body'),r=document.querySelector('#handset')?.getBoundingClientRect()
      const canvas=document.querySelector('.model-stage'),c=canvas?.getContext('2d')
      let coverage=null
      if(c){
        let n=0
        const {data}=c.getImageData(0,0,canvas.width,canvas.height)
        for(let i=3;i<data.length;i+=4)if(data[i]>12)n++
        coverage=n/(canvas.width*canvas.height)
      }
      return {coverage,overflow:ui?ui.scrollWidth-ui.clientWidth:0,visible:!ui||r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,
        body:w.body(),style:w.actor().appearance,location:w.data().state.actor.p,selected:document.querySelector('.wardrobe-response')?.textContent}
    })
    const shoot=async n=>{
      await p.mouse.move(-5,-5)
      await p.evaluate(()=>document.activeElement?.blur())
      await p.waitForTimeout(200)
      const r=await state()
      await p.screenshot({path:out+'/'+label+'-'+n+'.jpg',quality:94})
      console.log(label,n,r.coverage?.toFixed(3),r.style.model,r.style.outfit,r.body.kind)
      assert(r.visible&&r.overflow<=2,JSON.stringify(r))
      if(r.coverage!==null)assert(r.coverage>.021&&r.coverage<.79,JSON.stringify(r))
      checks.push({n,...r})
    }
    const use=async(model,outfit)=>{
      await click('wear')
      await p.waitForFunction(([model,outfit])=>{
        const w=window.wushan,style=w.actor().appearance
        return document.querySelector('#modal').hidden&&style.model===model&&style.outfit===outfit&&(model!=='custom'||w.body().active===style.asset)
      },[model,outfit])
      await p.waitForTimeout(450)
    }
    try{
      await p.goto(url.href)
      await p.waitForFunction(()=>window.wushan)
      await phone();await shoot('home');await click('closet');await ready();await shoot('cloth')
      for(const style of ['varsity','expedition','weave']){
        await click('outfit:'+style);await ready();await shoot(style+'-preview')
        assert.equal(await p.locator('#handset [data-action=equip-mask]').getAttribute('aria-checked'),String(style==='weave'))
      }
      await click('hood:visor');await ready()
      await use('human','weave')
      await p.reload()
      await p.waitForFunction(()=>window.wushan?.actor().appearance?.maskStyle==='visor')
      await shoot('restored-visor')
      await phone();await click('closet');await ready()
      await click('hood:silk');await ready()
      await click('fit-body');await shoot('weave-eyes')
      await checkControls()
      if(mobile){
        const line=p.locator('#handset [data-action=equip-line]'),original=await line.getAttribute('aria-checked')
        if(original==='false'){await click('equip-line');await ready()}
        assert.equal(await line.getAttribute('aria-checked'),'true')
        for(const [width,height,name] of [[320,568],[375,667,'narrow'],[390,844],[568,320],[667,375],[900,530],[932,430],[844,390,'landscape']]){
          await p.setViewportSize({width,height})
          await shoot('weave-'+(name||width+'x'+height));await checkControls()
        }
        await click('hood:visor');await ready();await shoot('visor-landscape');await checkControls()
        await click('hood:silk');await ready()
        if(original==='false'){await click('equip-line');await ready()}
        await p.setViewportSize(touch)
      }
      await click('fit-body')
      await click('outfit:trail');await ready()
      await click('turn-body');await click('fit-body');await shoot('detail')
      await use('human','trail');await shoot('trail')
      await phone();await click('settings');await click('models');await ready()
      await click('select-body:kite');await ready();await shoot('models')
      if(mobile){
        await p.setViewportSize({width:844,height:390});await shoot('landscape');await p.setViewportSize(touch)
      }
      await click('closet');await ready();await click('outfit:sport');await ready();await shoot('flight')
      await use('kite','court');assert((await state()).style.reel);await shoot('kite')
      await phone();await click('settings');await click('models');await ready()
      const upload=async (name,buffer)=>p.locator('#body-file').setInputFiles({name,mimeType:'model/gltf-binary',buffer})
      await upload('bad.glb',Buffer.from([1,2,3]))
      await p.waitForSelector('.wardrobe-response.error')
      assert.equal((await state()).style.model,'kite')
      await upload('无骨样件.glb',Buffer.from(sample('rigid')))
      await p.waitForFunction(()=>document.querySelector('.library [aria-pressed=true]')?.textContent?.includes('无骨样件'))
      await ready();await shoot('rigid')
      await upload('日晷.glb',glb)
      await p.waitForFunction(id=>document.querySelector('.library [aria-pressed=true]')?.dataset.action==='select-body:'+id,hash)
      await ready();await click('equip-line');await ready();await shoot('import')
      await use('custom','court')
      const kit=await state()
      assert.equal(kit.style.asset,hash);assert.equal(kit.body.kind,'skinned')
      assert.equal(kit.style.reel,true)
      await shoot('custom')
      await p.reload()
      await p.waitForFunction(id=>window.wushan?.body().active===id,hash)
      assert.deepEqual((await state()).style,kit.style)
      await shoot('restored')
      await phone();await click('closet');await ready()
      await click('models');await ready();await click('select-body:human');await ready()
      await use('human','court')
      assert.equal((await state()).body.active,null)
      assert.deepEqual(errors,[])
    }finally{
      writeFileSync(out+'/'+label+'-studio.json',JSON.stringify({checks,errors},null,2))
      await ctx.close()
    }
  }
}finally{await chrome.close()}
