// SPDX-License-Identifier: MIT
// Invoked by blender.mjs --panels in an independent empty project.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,readdirSync,statSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launch} from '../chrome.mjs'

const yaw=Math.PI/2,hatch='silver.hatch',shutter='silver.shutter',lens='silver.lens',slot='silver.slot'
const collection='银盐 · 器材室'
const pose=pitch=>({cmd:{type:'look',yaw,pitch},ticks:32})
const move=(forward,ticks)=>({cmd:{type:'move',forward,right:0},ticks})
const panel=(id,open)=>({cmd:{type:'panel',id,open},ticks:81})
const grab=()=>({cmd:{type:'grab',id:lens},ticks:62})
function trial(receipt=false){
  const steps=[{ticks:42},pose(-.35),panel(hatch,true),grab(),pose(-.46),move(1,32),move(0,75),
    {cmd:{type:'drop'},ticks:245},move(-1,30),move(0,40),pose(-.46),panel(hatch,false),
    {cmd:{type:'grab',id:lens},ticks:3,reject:'not-in-reach'},
    panel(hatch,true),move(1,12),move(0,40),pose(-.8),grab(),move(-1,19),move(0,48)]
  const expect=[{type:'gate.opened',subject:hatch},{type:'grip.taken',target:lens},{type:'gate.closed',subject:hatch},
    {type:'zone.settled',target:slot,subject:lens},{type:'zone.exited',subject:lens,target:slot}]
  const [opened,taken,closed,settled,removed]=expect
  const assertions=[
    {id:'settled',kind:'count',on:settled,equals:1},
    {id:'retrieve',kind:'order',events:[opened,taken,settled,closed,{type:'command.rejected',target:lens},opened,taken,removed]},
    {id:'end',kind:'held',equals:lens},{id:'open',kind:'gate',entity:hatch,open:true}]
  if(receipt)assertions.push(
    {id:'owner',kind:'cause',events:[settled,{type:'state.changed',subject:'receipt.count',where:{value:1}}],within:1},
    {id:'returns',kind:'flag',key:'receipt.returns',equals:1})
  return {steps,expect,assertions}
}
const counter=[{cmd:{type:'travel',id:'silver.counter'},ticks:24},pose(-.35),panel(shutter,true),panel(shutter,false)]

export async function playPanels(project,dir,version,verification){
  const browser=await launch(),frames={},errors=[]
  try{
    for(const mobile of [false,true]){
      const mode=mobile?'phone':'desktop',out=join(dir,mode)
      mkdirSync(out,{recursive:true})
      const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1240,height:770},
        deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',offline:true})
      const page=await ctx.newPage()
      page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|feedback loop|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text()))
        errors.push(m.text().slice(0,400))})
      const url=pathToFileURL(join(project,'dist/五山引擎.html'))
      url.searchParams.set('capture','')
      const started=performance.now()
      await page.goto(url.href)
      await page.waitForFunction(()=>window.wushan?.actor)
      await page.evaluate(()=>window.wushan.warm())
      const report=frames[mode]={loadMs:Math.round(performance.now()-started),shots:{}}
      const state=await page.evaluate(()=>({version:window.wushan.data().version,online:navigator.onLine}))
      assert.deepEqual(state,{version,online:false})
      async function step({ticks,cmd}){
        return page.evaluate(([n,cmd,hatch,lens])=>{
          const w=window.wushan
          if(cmd)w.command(cmd)
          for(let i=0;i<n;i+=12)w.renderSteps(Math.min(12,n-i))
          const {state:s,objects}=w.data()
          return {p:s.actor.p,held:s.actor.held,gate:s.gates[hatch],lens:objects[lens].p,
            storage:w.actor().storage,settled:s.settled}
        },[ticks,cmd,hatch,lens])
      }
      async function shot(label){
        await page.mouse.move(-8,-8)
        await page.evaluate(()=>document.activeElement?.blur())
        const {image,...meta}=await page.evaluate(()=>{
          const w=window.wushan,{image,tick,camera,metrics:{triangles,draws,software}}=w.renderSteps(0,true)
          const ms=Array.from({length:12},()=>w.profile().total).slice(1).sort((a,b)=>a-b)
          return {image,tick,camera,draws,triangles,software,medianMs:ms[5],hit:w.pick(.5,.5).hits[0]}
        })
        writeFileSync(join(out,label+'.jpg'),Buffer.from(image.split(',')[1],'base64'))
        report.shots[label]=meta
        console.log(mode,label,meta.draws,'draws',meta.triangles,'triangles',meta.hit?.entity)
        return meta
      }
      async function use(key,action){
        if(mobile)await page.locator('[data-action="'+action+'"]:visible').last().tap({timeout:3000})
        else await page.keyboard.press(key)
      }
      await step({ticks:42})
      await page.keyboard.press('c')
      await step(pose(-.35))
      report.preview=await page.evaluate(verify=>{
        const api=window.wushan,a=api.author,before=api.data()
        const plan=a.preview({schema:1,id:'atelier.try',author:'guest',base:a.status().base,...verify})
        return {unchanged:JSON.stringify(before)===JSON.stringify(api.data()),evidence:plan.assertions}
      },verification)
      assert(report.preview.unchanged)
      assert.equal(report.preview.evidence.find(q=>q.id==='returns').actual,1)
      assert.equal(report.preview.evidence.find(q=>q.id==='visits').actual,2)
      assert.equal(report.preview.evidence.find(q=>q.id==='silent').actual,0)
      const closed=await shot('closed')
      assert.equal(closed.hit?.entity,hatch)
      assert.equal(closed.hit?.blender?.object,'器材柜门')
      assert.equal(closed.hit?.blender?.collection,collection)
      await use('f','panel')
      await step({ticks:21})
      await shot('swing')
      assert.equal((await step({ticks:60})).gate.fraction,1)
      await step(pose(-1.18))
      await shot('pickup')
      await use('e','use')
      assert.equal((await step({ticks:62})).held,lens)
      await step(pose(-.46));await step(move(1,32))
      const stored=await step(move(0,75))
      assert.deepEqual(stored.storage,{id:slot,name:'器材层',inside:true})
      await shot('insert')
      await use('g','drop')
      assert((await step({ticks:245})).settled.includes(lens+'/'+slot))
      await step(move(-1,30));await step(move(0,40));await step(pose(-.46))
      await shot('stored')
      await use('f','panel')
      assert.equal((await step({ticks:81})).gate.fraction,0)
      await shot('shut')
      assert.equal((await step(grab())).held,null)
      await use('f','panel')
      assert.equal((await step({ticks:81})).gate.fraction,1)
      await step(move(1,12));await step(move(0,40));await step(pose(-.8))
      await use('e','use')
      assert.equal((await step({ticks:62})).held,lens)
      await step(move(-1,19));await step(move(0,48))
      await shot('retrieved')
      await use('g','drop')
      await step({ticks:90})
      await step(counter[0]);await step(counter[1])
      const sash=await shot('shutter')
      assert.equal(sash.hit?.entity,shutter)
      await use('f','panel')
      await step({ticks:85})
      await shot('window')
      await use('f','panel')
      await step({ticks:85})
      await page.keyboard.press('c')
      await step({ticks:36})
      await shot('overview')
      const events=await page.evaluate(()=>window.wushan.events(0).events)
      writeFileSync(join(out,'events.json'),JSON.stringify(events,null,2)+'\n')
      assert.equal(events.filter(e=>e.type==='command.rejected').length,1)
      assert.equal(events.filter(e=>e.type==='zone.settled'&&e.target===slot&&e.subject===lens).length,1)
      assert(events.some(e=>e.type==='zone.exited'&&e.target===slot&&e.subject===lens))
      assert(events.some(e=>e.type==='gate.opened'&&e.subject===shutter))
      assert(events.some(e=>e.type==='gate.closed'&&e.subject===shutter))
      await ctx.close()
    }
  }finally{await browser.close()}
  assert.deepEqual(errors,[])
  return frames
}

// Two people extend one behaviour file. Remove only the first contribution,
// audit it against the real local receipt, then test undo of that removal.
function coauthor(agent,write,digest,combined){
  const command=(op,body)=>agent(['atelier',op],body)
  const add=(author,id,value,create=false)=>command('commit',command('preview',{
    schema:1,map:'atelier',author,id,pack:'desk',...(create?{create:{title:'台账',requires:['silver']}}:{}),
    edits:[{op:'add',section:'rules',value}]
  }))
  const a=add('ling','ling.chime',{id:'desk.chime',on:{type:'gate.opened',subject:hatch},
    do:[{op:'notice',text:'器材柜已打开'}]},true)
  const b=add('yu','yu.visits',{id:'desk.track',on:{type:'grip.taken',target:lens},
    do:[{op:'increment',key:'desk.handled',amount:1}]})
  const file='content/packs/desk.json',both=digest(file)
  const chime={type:'ui.notice',subject:'desk.chime'}
  const observed=command('verify',{...combined,assertions:[
    ...combined.assertions,{id:'chime',kind:'count',on:chime,equals:2}]})
  assert.equal(observed.assertions.find(a=>a.id==='chime').actual,2)
  combined.assertions.push(
    {id:'visits',kind:'flag',key:'desk.handled',equals:2},
    {id:'silent',kind:'count',on:chime,equals:0})
  write('combined.json',combined)
  const undo=id=>command('inverse',{schema:1,id,author:'ling',receipt:a.receipt,verify:combined})
  const prepared=undo('ling.preview')
  assert(!prepared.inverse.removePack)
  const team=command('integrate',{schema:1,changes:[prepared.plan]})
  assert.equal(digest(file),both)
  const provisional=command('commit',prepared)
  assert.equal(provisional.event.to.version,team.version)
  command('rollback',provisional)
  assert.equal(digest(file),both)
  const final=command('commit',undo('ling.remove'))
  assert.equal(final.event.to.version,team.version)
  return {first:a.receipt,second:b.receipt,inverse:final.receipt,version:team.version,proof:team.checks[0].proof,
    before:observed.assertions.find(a=>a.id==='chime'),after:team.checks[0].assertions.find(a=>a.id==='silent')}
}

export async function reviewCabinet({dir,project,blender,run,tool,agent,write,digest,json}){
  const make=(variant,...flags)=>{
    mkdirSync(join(dir,variant))
    const output=join(dir,variant,'silver.blend')
    run(blender,['--factory-startup','--background','--disable-autoexec','--python-exit-code','1',
      '--python','scripts/blender/cabinet_sample.py','--',output,...flags])
    return output
  }
  const source=make('source'),plain=make('plain','--plain'),blocked=make('blocked','--blocked')
  const checksum=()=>createHash('sha256').update(readFileSync(source)).digest('hex'),initial=checksum()
  const op=(action,file,...args)=>[action,file,'--collection',collection,...args]
  const verify=trial()
  write('verify.json',verify)
  const preview=tool(op('preview',source,'--verify','verify.json'))
  const generated=join(project,preview.file)
  assert(!existsSync(generated)&&!existsSync(join(project,'public',preview.model)))
  assert.equal(preview.map,'atelier')
  const swing=preview.checked.find(p=>p.id===hatch),slide=preview.checked.find(p=>p.id===shutter)
  assert.deepEqual(swing.shelf,{id:slot,supports:['silver.shelf']})
  assert(swing.samples>=130&&Math.abs(swing.end.yaw)<1e-5)
  assert.deepEqual(slide.end.p,[1.9,1.227,-4.17])
  const annotated=tool(op('preview',plain,'--annotations',join(dir,'plain/silver.json')))
  assert.deepEqual(annotated.origins,preview.origins)
  assert.equal(annotated.compatibility,preview.compatibility)
  const installed=tool(op('apply',source,'--expect',preview.version,'--verify','verify.json'))
  assert(installed.applied)
  assert.equal(installed.model,preview.model)
  const stamp=statSync(generated).mtimeMs,pack=json(installed.file),stable=digest(installed.file)
  assert.equal(pack.entities.find(e=>e.id===hatch).slide.hinge.pivot[0],-.5)
  assert.deepEqual(pack.entities.find(e=>e.id===shutter).slide.travel,[0,0,-.85])
  const models=()=>readdirSync(join(project,'public/models')).sort()
  const before=models()
  const obstacle=tool(op('apply',blocked),/panel-obstructed/)
  assert.equal(obstacle.detail.blockedBy,'silver.post')
  assert(obstacle.detail.fraction>0&&obstacle.detail.fraction<1)
  for(const [changes,reason] of [
    [{ws_hinge:'缺失铰链'},/missing-link/],
    [{ws_end:'推窗全开中心'},/panel-motion/],
    [{ws_gate:'器材柜门'},/panel-gate/],
    [{ws_hinge:'托板'},/panel-marker/],
    [{ws_angle:90},/panel-angle/],
  ]){
    write('corrupt.json',{schema:1,objects:{'器材柜门':changes}})
    tool(op('apply',source,'--annotations','corrupt.json'),reason)
  }
  assert.deepEqual(models(),before)
  assert.equal(digest(installed.file),stable)
  // A second author adds a rule. It must survive a re-bake without
  // coupling the Blender source to hand-written logic or rewriting either.
  mkdirSync(join(project,'content/packs'),{recursive:true})
  const hand='content/packs/receipt.json'
  write(hand,{schema:1,id:'receipt',title:'归还登记',map:'atelier',requires:['silver'],entities:[],
    rules:[{id:'receipt.count',on:{type:'zone.settled',target:slot,subject:lens},
      do:[{op:'increment',key:'receipt.returns',amount:1}]}]})
  const rule=digest(hand)
  const combined=trial(true)
  write('combined.json',combined)
  const repeat=tool(op('apply',source,'--verify','combined.json'))
  assert(!repeat.applied&&repeat.newModelBytes===0)
  assert.equal(statSync(generated).mtimeMs,stamp)
  assert.equal(checksum(),initial)
  assert.equal(digest(hand),rule)
  const authors=coauthor(agent,write,digest,combined)
  const play=(steps)=>agent(['atelier','run'],{steps:steps.map(({reject,...step})=>step),version:authors.version})
  const game=play(verify.steps)
  const verified=agent(['atelier','verify'],combined)
  assert.equal(verified.proof,authors.proof)
  assert.equal(verified.assertions.find(x=>x.id==='returns').actual,1)
  assert.equal(game.snapshot.state.flags['receipt.returns'],1)
  assert.equal(game.snapshot.state.actor.held,lens)
  assert.deepEqual(agent(['atelier','replay'],game).snapshot,game.snapshot)
  assert.equal(game.history.events.filter(e=>e.type==='grip.taken'&&e.target===lens).length,2)
  const other=play(counter)
  assert(other.history.events.some(e=>e.type==='gate.opened'&&e.subject===shutter))
  assert(other.history.events.some(e=>e.type==='gate.closed'&&e.subject===shutter))
  assert.deepEqual(agent(['atelier','replay'],other).snapshot,other.snapshot)
  write('recording.json',game.recording)
  const part=agent(['atelier','parts'],{schema:1,query:'下铰链轴心',snapshot:game.snapshot}).items[0]
  assert.equal(part.id,hatch)
  assert.equal(part.host.gate.fraction,1)
  assert.equal(part.host.panel.pocket,slot)
  assert.equal(part.render.marker.kind,'hinge')
  assert.equal(tool(['trace','silver',part.render.marker.object]).links[0].id,hatch)
  assert.equal(tool(['trace','silver','铬色拉手']).links[0].id,hatch)
  assert.equal(tool(['trace','silver','推窗全开中心']).links[0].id,shutter)
  const ci=agent(['ci','--config'],{schema:1,maps:{atelier:{schema:1,checks:[{id:'return',...combined}]}}})
  assert.deepEqual(Object.keys(ci.maps),['atelier'])
  assert.equal(ci.maps.atelier.checks.find(c=>c.id==='return').proof,verified.proof)
  run(process.execPath,['scripts/build.mjs'])
  assert.deepEqual(Object.keys(json('dist/meta.json').manifest.maps),['atelier'])
  const bytes=statSync(join(project,'dist/五山引擎.html')).size
  const frames=await playPanels(project,dir,authors.version,combined)
  const all=Object.values(frames).flatMap(report=>Object.values(report.shots))
  const draws=Math.max(...all.map(s=>s.draws)),triangles=Math.max(...all.map(s=>s.triangles))
  assert(installed.bytes<=220*1024&&draws<=96&&triangles<=95000,'Review source or engine cost before raising the budget')
  return {map:repeat.map,version:authors.version,authors,model:installed.model,bytes:installed.bytes,repeatBytes:repeat.newModelBytes,
    standaloneBytes:bytes,draws,triangles,frames,swing,slide,obstacle:obstacle.detail,part,
    replayTicks:game.recording.ticks,receipt:game.snapshot.state.flags['receipt.returns'],
    check:ci.maps.atelier.checks.find(c=>c.id==='return')}
}
