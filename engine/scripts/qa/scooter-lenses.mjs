// SPDX-License-Identifier: MIT
// Resolve actual emitter rows in a WebGL capture, with the original model
// mounted in game. No new materials, lights or source geometry in the test.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'

const dir=process.env.QA_OUT||'local/scooter-lenses'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const browser=await launch(),errors=[]
mkdirSync(dir,{recursive:true})
async function verify(model){
  const id='fleet.'+model,blue=model==='blue'
  const page=await browser.newPage({viewport:{width:800,height:476},locale:'zh-CN'})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,800))})
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.profile)
  await page.mouse.move(-8,-8)
  await page.evaluate(()=>document.activeElement?.blur())
  const advance=(ticks,cmd)=>page.evaluate(([n,c])=>{
    const w=window.wushan
    if(c)w.command(c)
    for(let i=0;i<n;i+=9)w.renderSteps(Math.min(9,n-i))
    return w.data().state.actor.riding
  },[ticks,cmd])
  await advance(22)
  await advance(20,{type:'travel',id:'arena.point.north'})
  await advance(9,{type:'summon',id})
  assert.equal(await advance(300,{type:'ride',id}),id)
  async function frame(key,eye,target,fov,rows=[],vertical=false){
    const {image,...result}=await page.evaluate(async ([eye,target,fov,rows,vertical])=>{
      const w=window.wushan,s=w.data().state,v=s.vehicles[s.actor.riding],p=s.actor.p
      const c=Math.cos(v.yaw),u=Math.sin(v.yaw)
      const at=q=>[p[0]+q[0]*c+q[2]*u,p[1]+q[1],p[2]-q[0]*u+q[2]*c]
      const camera={eye:at(eye),target:at(target),fov}
      w.frameFrom(camera)
      w.renderSteps(0)
      await w.warm()
      const {image}=w.renderSteps(0,true)
      w.frameFrom(null)
      const jpg=new Image()
      jpg.src=image
      await jpg.decode()
      const cv=document.createElement('canvas')
      cv.width=800;cv.height=476
      const ctx=cv.getContext('2d')
      ctx.drawImage(jpg,0,0,800,476)
      const pixels=ctx.getImageData(0,0,800,476).data
      const atPixel=(x,y)=>(y*800+x)*4
      const emitters=rows.map(([offset,a,b,cutoff])=>{
        let runs=0,on=0
        for(let i=a;i<=b;i++){
          const k=vertical?atPixel(offset,i):atPixel(i,offset)
          if(pixels[k+1]>cutoff){if(++on===4)runs++}
          else on=0
        }
        return runs
      })
      // The blue front mudguard lies under the projection's near plane.
      let clipped=0,red=0
      for(let y=351;y<455;y++)for(let x=175;x<593;x++){
        const k=atPixel(x,y)
        if(pixels[k]+pixels[k+1]+pixels[k+2]>690)clipped++
      }
      for(let y=180;y<289;y++)for(let x=315;x<486;x++)red+=pixels[atPixel(x,y)]
      return {image,camera,emitters,clipped,red:red/(171*109),tick:s.tick}
    },[eye,target,fov,rows,vertical])
    writeFileSync(dir+'/'+model+'-'+key+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    return result
  }
  const head=blue?.445:.579,tail=blue?.556:.387
  const face=(name,rows)=>frame(name,[.107,head+.027,-.967],[0,head,blue?-.475:-.438],14,rows)
  const rear=(name,rows)=>frame(name,[-.098,tail+.04,1.118],[0,tail,blue?.515:.67],12,rows,blue)
  await advance(3,{type:'time',hour:12.4})
  const day=await face('day')
  if(!blue)await frame('basket',[0,.79,-1.28],[0,.795,-.595],8.5)
  await advance(1,{type:'time',hour:21.6})
  const night=await face('night',(blue?[228]:[205,270]).map(y=>[y,258,532,232]))
  const running=await rear('running')
  await page.keyboard.down('Space')
  await advance(5)
  const stop=await rear('stop',blue?[[400,60,416,95]]:[[230,222,558,95]])
  await page.keyboard.up('Space')
  writeFileSync(dir+'/'+model+'.json',JSON.stringify({day,night,running,stop},null,2)+'\n')
  assert.deepEqual(night.emitters,blue?[6]:[5,5],model+' head')
  assert.deepEqual(stop.emitters,blue?[8]:[17],model+' stop')
  assert(stop.red>running.red+25,model+' brake intensity')
  if(blue)assert(night.clipped<120,'near-field clipping on the mudguard')
  console.log(model,'head',night.emitters,'stop',stop.emitters,'brake',running.red.toFixed(1),stop.red.toFixed(1),'spill',night.clipped)
  await page.close()
}
try{
  for(const model of ['blue','yellow'])await verify(model)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
