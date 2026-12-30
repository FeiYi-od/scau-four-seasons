// SPDX-License-Identifier: MIT
// Local trial only. Intercept the unminified campus build inside Playwright.
// No listener, no writes to the main engine, its manifest, or the saved fleet.
import assert from 'node:assert/strict'
import {readFile, mkdir, writeFile} from 'node:fs/promises'
import {resolve, sep} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'

const project=fileURLToPath(new URL('../',import.meta.url))
const engine=resolve(process.argv[2]||resolve(project,'../../engine'))
const {launch,wakeControls}=await import(pathToFileURL(resolve(engine,'scripts/chrome.mjs')))
const dist=resolve(engine,'dist/worlds/campus')
const out=resolve(process.argv[3]||resolve(engine,'local/blue-whale'))
const origin='http://127.0.0.1:4894'
const id='fleet.blue'
const model=await readFile(resolve(project,'blue-whale.glb'))
const hash=b=>createHash('sha256').update(b)
const index=await readFile(resolve(dist,'index.html'),'utf8')
const [,script,integrity]=index.match(/<script src="\.\/(engine\.[a-z0-9]+\.js)" integrity="([^"]+)"/)||[]
assert(script,'Build the campus with --map=campus --dev first')
const js=await readFile(resolve(dist,script),'utf8')
assert.equal('sha256-'+hash(js).digest('base64'),integrity)
// Expose the existing view only in this disposable page. The simulation,
// terrain, assets, controls and player actions still come from main.
const local=js.replace(/const view = new View\([^;]+;/,'$& window.trial={view,loader:new GLTFLoader()};')
assert.notEqual(local,js,'Use an unminified build with a View binding')
const html=index.replace(integrity,'sha256-'+hash(local).digest('base64'))
await mkdir(out,{recursive:true})
const browser=await launch()
try{
  const p=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN'})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}})
  await p.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin!==origin)return route.abort()
    const key=decodeURIComponent(url.pathname.slice(1))
    if(!key)return route.fulfill({contentType:'text/html; charset=utf-8',body:html})
    if(key===script)return route.fulfill({contentType:'text/javascript; charset=utf-8',body:local})
    if(key==='trial.glb')return route.fulfill({contentType:'model/gltf-binary',body:model})
    const path=resolve(dist,key)
    if(!path.startsWith(dist+sep))return route.abort()
    return route.fulfill({path})
  })
  await p.goto(origin+'/?capture')
  await p.waitForFunction(()=>window.wushan?.review,null,{timeout:120000})
  const frames=[]
  async function step(n,label){
    const row=await p.evaluate(([n,id])=>{
      const api=window.wushan,frame=api.renderSteps(n,false),{state:s,objects}=api.data()
      const b=trial.view.bindings.get(id),v=s.vehicles[id],a=s.actor
      const stand=b?.mesh.getObjectByName('RunStand')
      let clearance
      if(stand){
        const vertex=stand.position.clone(),positions=stand.children[0].geometry.attributes.position
        const local=b.mesh.matrixWorld.clone().invert().multiply(stand.matrixWorld)
        clearance=Infinity
        for(let i=0;i<positions.count;i++)
          clearance=Math.min(clearance,vertex.fromBufferAttribute(positions,i).applyMatrix4(local).y)
      }
      return {tick:s.tick,clearance,xyz:objects[id]?.p,rider:a.riding,wearing:trial.view.activePlayer.rig.helmet.visible,basket:b?.helmet?.visible,grounded:a.grounded,action:a.transition?.kind,
        speed:v.speed,steer:v.steer,roll:v.roll,brake:a.motion.brake,terrain:frame.metrics.campus?.errors,
        wheel:b?.rear?.rotation.x,fork:b?.fork?.quaternion.toArray(),present:b?.mesh.getObjectByName('FrameAssembly')?.visible}
    },[n,id])
    assert.equal(row.terrain?.length,0)
    assert.deepEqual(errors,[])
    if(label){
      console.log(label,row.tick,row.xyz,row.rider,row.speed,row.steer,row.roll,row.clearance)
      await p.screenshot({path:resolve(out,label+'.jpg'),quality:94})
    }
    frames.push({label,...row})
    return row
  }
  async function closeup({xyz},label){
    const image=await p.evaluate(([x,y,z])=>{
      const api=window.wushan
      api.frameFrom({eye:[x+2.23,y+.48,z+1.73],target:[x,y+.18,z],fov:39})
      try{return api.renderSteps(0,true).image}
      finally{api.frameFrom(null)}
    },xyz)
    await writeFile(resolve(out,label+'.jpg'),Buffer.from(image.split(',')[1],'base64'))
  }
  const press=k=>p.keyboard.press(k)
  async function action(cmd){
    await wakeControls(p,false)
    await p.locator('#modal [data-action="'+cmd+'"]:visible').first().click({timeout:6000})
  }
  await step(12)
  await press('p')
  await action('garage')
  if(await p.locator('#modal [data-action="unit:'+id+'"]').getAttribute('aria-selected')!=='true')await action('unit:'+id)
  await action('summon:'+id)
  await step(18)
  // Replace only the one summoned chassis and link its moving parts to the
  // same drive. The campus transfers its own wearable helmet from the basket.
  const fit=await p.evaluate(async id=>{
    const b=trial.view.bindings.get(id)
    if(!b?.helmet)throw Error('Missing summoned vehicle or helmet')
    const {scene}=await trial.loader.loadAsync('./trial.glb')
    const part=name=>{
      const node=scene.getObjectByName(name)
      if(!node)throw Error('Missing '+name)
      return node
    }
    scene.updateMatrixWorld(true)
    const point=name=>part(name).getWorldPosition(scene.position.clone()).toArray()
    const spec=b.e.ride
    const anchors=['FrontWheel','RearWheel','Sit','PalmR','SoleR'].map((name,i)=>({
      name,actual:point(name),expected:[spec.frontHub,spec.rearHub,spec.seat,spec.grip,spec.foot][i]
    }))
    // Only the view binding is adapted. Distances in the original campus
    // drive are unchanged, both wheel hubs must agree to within a millimetre.
    const seat=point('Sit')
    seat[1]-=.017
    b.e={...b.e,ride:{...spec,grip:point('PalmR'),foot:point('SoleR'),seat}}
    scene.traverse(o=>{
      if(!o.isMesh)return
      o.castShadow=o.receiveShadow=true
      if(o.material.name.startsWith('Ink.')){
        o.material.transparent=false;o.material.alphaTest=.4
        o.material.polygonOffset=true;o.material.polygonOffsetFactor=-1;o.material.polygonOffsetUnits=-1
        o.castShadow=false
      }
    })
    // GLTFLoader converts transforms but the authored extras are still Blender Z-up.
    const stand=part('RunStand'),[x,y,z]=stand.userData.axis
    const axis=stand.position.clone().set(x,z,-y).normalize()
    b.stand=a=>stand.quaternion.setFromAxisAngle(axis,a.riding===id?stand.userData.folded:0)
    b.helmet.position.copy(part('Helmet').position)
    b.helmet.position.y-=.031
    part('Helmet').visible=false
    b.mesh.clear().add(scene,b.helmet)
    b.detail=undefined;b.rig=undefined
    b.front=part('FrontWheel');b.rear=part('RearWheel');b.fork=part('Steering')
    return anchors
  },id)
  for(const {name,actual,expected} of fit.slice(0,3)){
    assert(Math.hypot(...actual.map((x,i)=>x-expected[i]))<.001,name)
  }
  const start=await step(12,'01-arrival')
  assert(start.present&&start.basket)
  await press('e')
  async function finish(){
    for(let i=0;i<40;i++)if(!(await step(12)).action)return
    throw Error('Incomplete transfer')
  }
  await finish()
  const riding=await step(12,'02-helmet')
  assert.equal(riding.rider,id)
  assert(riding.wearing&&!riding.basket)
  await p.keyboard.down('w')
  const ride=await step(60,'03-ride')
  assert(ride.speed>1&&Math.abs(ride.wheel-riding.wheel)>.1&&ride.present)
  await p.keyboard.down('d')
  const turn=await step(48,'04-turn')
  assert(turn.steer<-.07&&turn.roll<-.04)
  assert(turn.clearance>.075&&Math.abs(start.clearance)<.02)
  assert.notDeepEqual(turn.fork,ride.fork)
  await closeup(turn,'04-turn-side')
  await p.keyboard.up('d')
  await p.keyboard.up('w')
  await p.keyboard.down('Space')
  assert((await step(24)).brake)
  const stop=await step(68,'05-brake')
  assert(Math.abs(stop.speed)<.001)
  assert(Math.hypot(...stop.xyz.map((x,i)=>x-start.xyz[i]))>1)
  await p.keyboard.up('Space')
  await step(12)
  await press('e')
  await finish()
  const exit=await step(12,'06-exit')
  assert(!exit.rider&&exit.present&&exit.grounded&&exit.basket)
  assert(Math.abs(exit.clearance-start.clearance)<.001)
  await closeup(exit,'06-exit-side')
  assert(!await p.evaluate(()=>wushan.record().steps.some(s=>s.origin==='debug')))
  assert.deepEqual(errors,[])
  await writeFile(resolve(out,'ride.json'),JSON.stringify({model:hash(model).digest('hex'),script,fit,frames},null,2))
  console.log('PASS',out)
}finally{await browser.close()}
