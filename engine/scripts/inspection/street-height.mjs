// SPDX-License-Identifier: MIT
// Drive only the approach and boarding controls. Measure the animated crown
// against the underside of the authored roof, not the chassis' box height.
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {launch} from '../chrome.mjs'

const [out,...wanted]=process.argv.slice(2)
assert(out,'node scripts/inspection/street-height.mjs OUTPUT [wagon fastback sedan hatch]')
const json=f=>JSON.parse(readFileSync('content/vehicles/'+f+'.json','utf8'))
const cars=json('street-parked').units.filter(u=>u.key.startsWith('teaching-')&&(!wanted.length||wanted.includes(u.asset)))
assert(cars.length&&(!wanted.length||cars.length===wanted.length),'unknown or duplicate models')
mkdirSync(out)
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('debug','')
const browser=await launch()
const errors=[]
const format=x=>+x.toFixed(5)
try{
  const page=await browser.newPage({viewport:{width:1024,height:608},locale:'zh-CN'})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:60000})
  await page.mouse.move(-15,-15)
  for(const item of cars){
    const {asset,id}=item,spec=json(asset)
    const data=gunzipSync(readFileSync('public/models/'+asset+'.glb.gz'))
    const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
    scene.updateMatrixWorld(true)
    const body=scene.getObjectByName('body')
    body.material.side=T.DoubleSide
    const ray=new T.Raycaster()
    const roof=(x,z)=>{
      ray.set(new T.Vector3(x,spec.eye[1]-.08,z),new T.Vector3(0,1,0))
      const hit=ray.intersectObject(body).find(h=>Math.abs(h.face.normal.y)>.22)
      return hit?format(hit.point.y):null
    }
    const sections=[-.45,-.3,-.15,0,.1,.2].map(z=>({z,
      underside:Array.from({length:26},(_,i)=>[format(-.9+i*.025),roof(-.9+i*.025,z)]).filter(([,h])=>h!==null)
    }))
    await page.evaluate(async({approach,yaw,side})=>{
      document.activeElement?.blur()
      const w=window.wushan
      w.debug({type:'debug.pose',p:approach,yaw:yaw+(side??-1)*1.31,pitch:-.14})
      w.renderSteps(24)
      for(let i=0;i<3;i++){await w.warm();w.renderSteps(12)}
    },item)
    await page.keyboard.press('e')
    const sequence=await page.evaluate(id=>{
      const w=window.wushan
      let frame=w.renderSteps(1)
      const t=w.data().state.actor.transition
      if(t?.host!==id)throw Error('unexpected boarding target '+t?.host+' for '+id)
      const frames=[],images={}
      for(let i=1;i<=t.duration+15;i++){
        if(i>1)frame=w.renderSteps(1)
        const {head,crown,neck,hip}=frame.joints
        if(!crown)throw Error('capture runtime must include the crown marker')
        frames.push({i,head,crown,neck,hip})
        if([.54,.62,.68,.74,.81,.97].some(p=>Math.round(t.duration*p)===i))
          images[i]=w.renderSteps(0,true).image
      }
      if(w.data().state.actor.riding!==id)throw Error('boarding did not complete')
      return {duration:t.duration,side:t.side,frames,images}
    },id)
    for(const [i,img] of Object.entries(sequence.images))
      writeFileSync(join(out,asset+'-'+i+'.jpg'),Buffer.from(img.split(',')[1],'base64'))
    delete sequence.images
    for(const row of sequence.frames){
      const [x,y,z]=row.crown
      row.roof=roof(x,z)
      row.gap=row.roof===null?null:format(row.roof-y)
    }
    const crossings=sequence.frames.filter(f=>f.gap!==null&&f.gap<0)
    const worst=crossings.slice().sort((a,b)=>a.gap-b.gap)[0]
    const result={id,asset,...sequence,sections,collisionTicks:crossings.map(f=>f.i)}
    writeFileSync(join(out,asset+'.json'),JSON.stringify(result,null,2))
    console.log(asset,sequence.frames.length,'under roof',sequence.frames.filter(r=>r.roof!==null).length,
      'intrusions',crossings.length,'first',crossings[0]?.i,'last',crossings.at(-1)?.i,
      'worst',worst?.i,worst?.gap,'seated',sequence.frames.at(-1).gap)
    await page.keyboard.press('e')
    await page.evaluate(()=>{const w=window.wushan;w.renderSteps(204)
      if(w.data().state.actor.riding)throw Error('cannot leave occupied car')})
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
