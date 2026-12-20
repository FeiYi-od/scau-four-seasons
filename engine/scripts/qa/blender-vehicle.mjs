// SPDX-License-Identifier: MIT
// Called from blender.mjs in its independent npm-ci project, with no campus.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launch} from '../chrome.mjs'

const id='coast.bike'
export async function playRig(project,dir){
  const errors=[],browser=await launch(),frames={}
  try{
    const ctx=await browser.newContext({viewport:{width:1320,height:860},serviceWorkers:'block'})
    await ctx.setOffline(true)
    const page=await ctx.newPage()
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,650))})
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
    await page.goto(pathToFileURL(join(project,'dist/五山引擎.html')).href+'?capture')
    await page.waitForFunction(()=>window.wushan?.profile)
    await page.mouse.move(-8,-8)
    await page.evaluate(()=>document.activeElement?.blur())
    async function step(n,cmd,orbit=null){
      return page.evaluate(([n,cmd,orbit,id])=>{
        const w=window.wushan
        if(cmd)w.command(cmd)
        for(let i=0;i<n;i+=8)w.renderSteps(Math.min(n-i,8),false,orbit)
        const {actor:a,vehicles,hour,tick}=w.data().state
        return {riding:a.riding,tick,hour,online:navigator.onLine,brake:a.motion.brake,beam:w.metrics().beam,...vehicles[id]}
      },[n,cmd,orbit,id])
    }
    async function capture(label,orbit=null){
      const state=await step(1,null,orbit)
      const {image,draws}=await page.evaluate(()=>{
        const w=window.wushan
        const {image}=w.renderSteps(0,true)
        return {image,draws:w.profile().rows.filter(r=>/^(Vehicle|Steering|FrontWheel|RearWheel)/.test(r.node))}
      })
      frames[label]={state,draws}
      writeFileSync(join(dir,'motor-'+label+'.jpg'),Buffer.from(image.split(',')[1],'base64'))
      return state
    }
    await step(18)
    assert.equal((await step(290,{type:'ride',id})).riding,id)
    await capture('profile',{angle:1.34,radius:2.72,height:-.3})
    await capture('front',{angle:-2.44,radius:2.67,height:-.19})
    await page.keyboard.press('c')
    await step(32)
    await page.keyboard.down('w')
    await step(44)
    const drive=await capture('dashboard')
    assert(drive.speed>1&&!drive.online)
    assert.equal(frames.dashboard.draws.filter(d=>d.node==='VehicleDisplay').length,1)
    await page.keyboard.up('w')
    await page.keyboard.down('Space')
    await step(9,{type:'time',hour:20.25})
    const stopped=await capture('brake')
    assert(stopped.brake&&stopped.speed<drive.speed)
    assert.equal(stopped.beam?.id,id)
    assert(stopped.beam.candela>0&&stopped.beam.direction[1]<0)
    await capture('tail',{angle:.61,height:-.3,radius:2.58})
    await capture('lens',{angle:-2.66,height:-.28,radius:2.77})
    assert.deepEqual(errors,[])
    return frames
  }finally{await browser.close()}
}

export async function reviewRig({dir,project,blender,run,tool,agent,write,digest}){
  const make=(name,...options)=>{
    const folder=join(dir,name)
    mkdirSync(folder)
    const file=join(folder,'runabout.blend')
    run(blender,['--factory-startup','--background','--disable-autoexec','--python-exit-code','1',
      '--python','scripts/blender/vehicle_sample.py','--',file,...options])
    return file
  }
  const initial=make('motor'),update=make('repaint','--teal')
  const collection='潮汐 · 巡岸车'
  const op=(cmd,file,...rest)=>[cmd,file,'--collection',collection,...rest]
  for(const [bad,reason] of [['hub',/axle-alignment/],['parent',/vehicle-parent/],['screen',/display-dimensions/],['hidden',/display-obstructed/]])
    tool(op('preview',make(bad,bad==='hidden'?'--hidden-screen':'--wrong-'+bad)),reason)
  const verify={steps:[
    {ticks:8},{cmd:{type:'ride',id},ticks:280},
    {cmd:{type:'move',forward:1,right:0},ticks:54},
    {cmd:{type:'move',forward:0,right:0,brake:true},ticks:45}
  ],expect:[{type:'vehicle.mounted',target:id}]}
  write('vehicle-check.json',verify)
  const preview=tool(op('preview',initial,'--verify','vehicle-check.json'))
  const installed=tool(op('apply',initial,'--expect',preview.version))
  assert.equal(installed.model,preview.model)
  const again=tool(op('apply',initial))
  assert(!again.changed&&!again.applied&&!again.newModelBytes)
  const hand=digest('content/packs/porter.json')
  const plan=tool(op('preview',update))
  assert.notEqual(plan.model,installed.model)
  assert.equal(plan.compatible,true)
  assert.equal(hand,digest('content/packs/porter.json'))
  const parts=agent(['tide','parts'],{schema:1,id:id+'.speed'}).items
  assert.equal(parts[0].host.id,id)
  assert.match(parts[0].render.source,/仪表表面$/)
  assert.equal(tool(['trace','coast','VehicleHeadlamp']).links[0].id,id+'.headlamp')
  const ride=agent(['tide','run'],{steps:verify.steps})
  const v=ride.snapshot.state.vehicles[id]
  assert.equal(ride.snapshot.state.actor.riding,id)
  assert(v.speed===0&&v.odometer>1)
  assert(!ride.history.events.some(e=>['actor.blocked','command.rejected'].includes(e.type)))
  const playback=agent(['tide','replay'],ride.recording)
  assert.deepEqual(playback.snapshot,ride.snapshot)
  run(process.execPath,['scripts/build.mjs'])
  const frames=await playRig(project,dir)
  return {bytes:installed.bytes,repeatBytes:again.newModelBytes,parts:parts[0],odometer:v.odometer,frames}
}
