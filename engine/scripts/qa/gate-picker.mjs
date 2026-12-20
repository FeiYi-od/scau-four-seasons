// SPDX-License-Identifier: MIT
// Test attribution through the same Three.js meshes, page splits and
// generated plinths an author sees. No world-space substitution for pick().
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {launch} from '../chrome.mjs'
const data=JSON.parse(readFileSync('content/campus/gate-profiles.json','utf8'))
const folder=process.env.QA_OUT||'local/gate-pick'
const touch=process.env.MOBILE==='1'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
mkdirSync(folder,{recursive:true})
const browser=await launch(),errors=[],results=[]
try{
  const viewport=touch?{width:390,height:844}:{width:1080,height:640}
  const page=await browser.newPage({viewport,deviceScaleFactor:1,isMobile:touch,hasTouch:touch})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text()))errors.push(m.text().slice(0,500))})
  page.setDefaultTimeout(90000)
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.profile)
  await page.mouse.move(-8,-8)
  await page.evaluate(async()=>{
    document.activeElement?.blur()
    const w=window.wushan
    w.command({type:'cycle',pace:'paused'})
    w.renderSteps(1)
    w.command({type:'travel',id:'campus.gate'})
    w.renderSteps(30)
    await w.warm()
  })
  for(const {id,kind,center:[x,y,z],source,foot} of data.profiles){
    for(const region of kind==='stone'?['globe','foot']:['bowl']){
      const plinth=region==='foot'
      const h=y+(plinth?(foot[0][0]+foot[1][0])*.5:region==='globe'?.09:.047)
      const range=plinth?.51:kind==='stone'?.92:1.12
      const eye=[x+.03,h,z+range],target=[x,h,z]
      const {hit,tick}=await page.evaluate(async({eye,target})=>{
        const w=window.wushan
        w.frameFrom({eye,target,fov:53})
        w.renderSteps(3)
        await w.warm()
        w.renderSteps(5)
        const view=w.pick(.5,.5)
        return {tick:view.tick,hit:view.hits[0]}
      },{eye,target})
      const tile=hit?.tile
      const sourceMatch=!!tile&&source.wsp.some(([p,c,f,n])=>tile.page===data.pages[p]&&tile.chunk===c&&tile.sourceFace>=f&&tile.sourceFace<f+n)
      const generated=hit?.path.some(s=>s.startsWith('gate.plinth.'))
      const pass=hit?.entity===id&&!!hit?.source&&sourceMatch&&plinth===generated
      results.push({id,region,eye,target,tick,pass,hit})
      if(!pass)console.error('Miss',id,region,hit?.entity,sourceMatch,hit?.path,tile?.page,tile?.chunk,tile?.sourceFace)
    }
  }
  writeFileSync(folder+'/gate-pick.json',JSON.stringify({viewport,errors,results},null,2))
  assert.deepEqual(errors,[])
  assert.equal(results.length,30)
  console.log('3D selections',results.filter(r=>r.pass).length,'/',results.length)
  assert(results.every(r=>r.pass))
}finally{await browser.close()}
