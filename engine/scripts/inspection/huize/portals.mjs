// SPDX-License-Identifier: MIT
// One offline page, normal map travel and player camera. Movement coverage
// belongs to the controller replays, not these independently loaded arrivals.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launch} from '../../chrome.mjs'

const dist=resolve(process.argv[2],'dist/worlds/campus'),out=resolve(process.argv[3])
const entry=JSON.parse(readFileSync(join(dist,'meta.json'))).manifest.maps.campus
const world=JSON.parse(readFileSync(join(dist,entry.path)))
const map=new Map(world.entities.map(e=>[e.id,e]))
const hasPavilion=map.has('huize.approach')
const visits=[
  ['campus.xy.fan'],['campus.xy.lake'],['campus.xy.dining'],['campus.lake'],
  ['huize.approach'],['east.south','eastlab'],['east.room','eastlab'],['east.roof','eastlab'],
  ['dorm9.room','dorm9'],['ts13.aisle','ts13'],[hasPavilion?'huize.approach':'campus.lake']
].filter(([id])=>id!=='huize.approach'||hasPavilion)
// Optional non-travel capture. Only accept an actual position from the walk
// output for this exact installation. Keep it separate from regular travel.
if(process.argv[4]){
  const proof=JSON.parse(readFileSync(process.argv[4]))
  assert.equal(proof.version,entry.version)
  assert.equal(proof.summary.unmatched+proof.summary.unsupported+proof.summary.air,0)
  const [a,b]=[proof.checks[2],proof.checks[5]]
  const yaw=Math.atan2(a.p[0]-b.p[0],a.p[2]-b.p[2])
  visits.splice(3,0,['xy.arcade',undefined,{p:a.p,yaw,name:'西园开间 · 台账取景'}])
}
const report={version:entry.version,regions:entry.regions,shots:[],errors:[]}
mkdirSync(out)
const browser=await launch()
try{
  const page=await browser.newPage({offline:true,viewport:{width:1360,height:850},
    locale:'zh-CN',serviceWorkers:'block',deviceScaleFactor:1})
  page.on('pageerror',e=>report.errors.push(String(e)))
  page.setDefaultTimeout(120000)
  await page.goto(pathToFileURL(join(dist,'五山引擎.html')).href+(process.argv[4]?'?capture&debug':'?capture'))
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  await page.mouse.move(-12,-12)
  await page.evaluate(()=>{
    document.activeElement?.blur()
    const w=window.wushan
    w.command({type:'cycle',pace:'paused'});w.command({type:'time',hour:15.35})
    w.command({type:'weather',mode:'clear',seconds:.1});w.renderSteps(32)
  })
  for(const [i,[id,asset,probe]] of visits.entries()){
    const goal=probe||map.get(id)
    assert(probe||goal?.anchor?.travel,'No travel point '+id)
    await page.evaluate(async({id,probe})=>{
      const w=window.wushan
      if(probe)w.debug({type:'debug.pose',p:probe.p,yaw:probe.yaw,pitch:-.16})
      else w.command({type:'travel',id})
      w.renderSteps(70)
      for(let i=0;i<3;i++){await w.warm();w.renderSteps(10)}
    },{id,probe})
    if(id==='huize.approach')await page.waitForFunction(()=>window.__nearParts?.status==='ready')
    const {image,...r}=await page.evaluate(()=>{
      const w=window.wushan
      const {fixed,metrics,camera,image}=w.renderSteps(24,true)
      const a=w.data().state.actor
      return {fixed,camera,image,version:w.pick(.5,.5).version,grounded:a.grounded,wet:!!a.water,
        draws:metrics.draws,triangles:metrics.triangles,stream:metrics.campus.stream.sites,
        errors:metrics.campus.errors,near:window.__nearParts,rejected:w.events(0).events.filter(e=>
          ['command.rejected','actor.recovered'].includes(e.type))}
    })
    const filename=String(i+1).padStart(2,'0')+'-'+id+'.jpg'
    const error=Math.hypot(...r.fixed.map((p,k)=>p-goal.p[k]))
    writeFileSync(join(out,filename),Buffer.from(image.split(',')[1],'base64'),{flag:'wx'})
    report.shots.push({id,mode:probe?'walk-sample':'travel',name:goal.name,filename,goal:goal.p,error,...r})
    writeFileSync(join(out,'checks.json'),JSON.stringify(report,null,2)+'\n')
    console.log(filename,r.fixed,error.toFixed(3),r.stream.ready,r.near?.status)
    assert.equal(r.version,entry.version)
    assert(r.grounded&&!r.wet&&error<.24,'Bad arrival '+id)
    assert.deepEqual([r.errors,r.rejected,r.stream.errors,report.errors],[[],[],[],[]])
    if(asset)assert(r.stream.ready.includes(asset)&&r.stream.masked>0,'Unprepared '+asset)
    else assert.deepEqual(r.stream.ready,[])
    if(id==='huize.approach')assert.equal(r.near.active,1)
  }
  const r=report.shots.at(-1)
  if(hasPavilion)assert(r.near.shown===2&&r.near.released===1)
  assert(r.stream.loads>=3&&r.stream.loads===r.stream.evicted)
}finally{await browser.close()}
