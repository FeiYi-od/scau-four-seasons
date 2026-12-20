// SPDX-License-Identifier: MIT
// node scripts/inspection/prop-studio/qa.mjs [path/to/index.html]
// Set WUSHAN_GAMEKIT_ROOT to check an actual download with the public kit.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {tsImport} from 'tsx/esm/api'
import {launch,cleanShot} from '../../chrome.mjs'

const root=fileURLToPath(new URL('../../../',import.meta.url))
const dir=resolve(root,'local/prop-studio')
const html=resolve(process.argv[2]??join(dir,'index.html'))
const file=pathToFileURL(html).href
const read=path=>readFile(resolve(root,path),'utf8')
const source=await read(html)
const courier=JSON.parse(await read('docs/examples/props/courier.json'))
const {dropTest}=await tsImport('../../../src/authoring/drop.ts',import.meta.url)
await mkdir(dir,{recursive:true})
const out=await mkdtemp(join(dir,'qa-'))
const report={html,bytes:Buffer.byteLength(source),digest:createHash('sha256').update(source).digest('hex'),
  requests:[],errors:[],warnings:[],licenses:[],shots:[],trials:[],blocked:[],layouts:[],checks:[]}
console.log(out)
const browser=await launch()
const done=label=>{report.checks.push(label);console.log('✓',label)}
const key=p=>p.locator('#key').textContent()
const tick=async p=>Number(await p.locator('#time').inputValue())
const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
async function open(width,height,mobile=false){
  const page=await browser.newPage({offline:true,viewport:{width,height},deviceScaleFactor:2,
    isMobile:mobile,hasTouch:mobile,reducedMotion:mobile?'reduce':'no-preference',acceptDownloads:true})
  page.setDefaultTimeout(8000)
  page.on('pageerror',e=>report.errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error')report.errors.push(m.text())
    if(m.type()==='warning'&&!report.warnings.includes(m.text()))report.warnings.push(m.text())
  })
  page.on('request',r=>report.requests.push(r.url().slice(0,500)))
  await page.goto(file)
  await page.locator('#loading').waitFor({state:'hidden'})
  assert.equal(await key(page),'courier.parcel')
  assert.equal(await page.locator('#scene canvas').evaluate(c=>!!c.getContext('webgl2')),true)
  await settle(page)
  return page
}
async function shot(p,name){
  await cleanShot(p,join(out,name+'.png'))
  report.shots.push(name+'.png')
}
async function signature(p){
  // Read the composited result rather than requesting a retained WebGL buffer.
  await p.mouse.move(-8,-8)
  await p.evaluate(()=>document.activeElement?.blur())
  await settle(p)
  const pixels=await p.locator('#scene').screenshot({animations:'disabled',scale:'css'})
  return p.evaluate(async bytes=>{
    const png=Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))
    const image=await createImageBitmap(new Blob([png],{type:'image/png'}))
    const canvas=document.createElement('canvas')
    canvas.width=96;canvas.height=72
    const pen=canvas.getContext('2d')
    pen.drawImage(image,0,0,96,72)
    image.close()
    const raw=Array.from(pen.getImageData(0,0,96,72).data)
    let blue=0,green=0,red=0
    for(let i=0;i<raw.length;i+=4){
      const r=raw[i],g=raw[i+1],b=raw[i+2]
      if(b-r>45&&b-g>10)blue++
      if(g-r>15&&g-b>20)green++
      if(r-g>55&&r-b>50)red++
    }
    return {raw,blue,green,red}
  },pixels.toString('base64'))
}
function difference(a,b){
  return a.raw.reduce((s,v,i)=>s+Math.abs(v-b.raw[i]),0)/a.raw.length
}
async function checkOffline(p){
  const csp=await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
  for(const tag of ['script','style']){
    const content=await p.locator(tag).textContent()
    const hash=createHash('sha256').update(content).digest('base64')
    assert.ok(csp.includes(tag+"-src 'sha256-"+hash+"'"))
  }
  assert.match(csp,/connect-src 'none'/)
  assert.match(csp,/default-src 'none'/)
  assert.doesNotMatch(csp,/'unsafe-inline'|'unsafe-eval'|https?:/)
  assert.equal(await p.locator('script[src],link[rel=stylesheet],iframe,object,embed').count(),0)
  const bundled=await p.locator('#licenses').textContent()
  for(const path of ['content/campus/LICENSE-MIT','node_modules/three/LICENSE','node_modules/lucide/LICENSE',
    'node_modules/zod/LICENSE','content/campus/Apache-2.0.txt']){
    assert.ok(bundled.includes((await read(path)).trim().replaceAll('\r\n','\n')),path)
    report.licenses.push(path)
  }
  for(const pkg of ['three','lucide','zod','@dimforge/rapier3d-compat']){
    const {version}=JSON.parse(await read('node_modules/'+pkg+'/package.json'))
    assert.ok(bundled.includes(version))
  }
  await p.click('#help')
  await p.click('#manual summary')
  assert.ok(await p.locator('#licenses').isVisible())
  await p.keyboard.press('Escape')
  done('校验单文件、CSP 哈希和 5 份完整许可')
}
async function trial(p,entity,floor='stone',reduce=false){
  await p.selectOption('#floor',floor)
  const expected=await dropTest({entity,height:.6,floor})
  assert.equal(expected.hz,90)
  assert.equal(expected.frames.length,271)
  if(reduce)await p.tap('#drop')
  else await p.click('#drop')
  await p.locator('#timeline').waitFor()
  if(!reduce)await p.click('#pause')
  const frame=await tick(p)
  await p.waitForTimeout(110)
  assert.equal(await tick(p),frame,'pause')
  if(reduce)assert.equal(frame,expected.apex)
  const result=await p.locator('#result').textContent()
  assert.equal(result,'触地 '+expected.contact.toFixed(2)+' s · 首次反弹 '+(100*expected.rise).toFixed(1)+' cm')
  const path=await p.locator('#curve').getAttribute('d')
  assert.equal(path.split('L').length,271)
  const buttons=p.locator('#result button')
  await buttons.first().click()
  assert.equal(await tick(p),expected.impacts[0])
  await p.click('#next')
  assert.equal(await tick(p),expected.impacts[0]+1)
  await p.click('#prev')
  assert.equal(await tick(p),expected.impacts[0])
  await buttons.last().click()
  assert.equal(await tick(p),expected.apex)
  report.trials.push({item:entity.id,floor,result,apex:expected.apex,firstImpact:expected.impacts[0],reducedMotion:reduce})
}
async function download(p,filename,expected){
  const [d]=await Promise.all([p.waitForEvent('download'),p.click('#save')])
  assert.equal(d.suggestedFilename(),expected.id+'.edited.json')
  const path=join(out,filename)
  await d.saveAs(path)
  const text=await read(path)
  assert.ok(Buffer.byteLength(text)<=256*1024)
  assert.deepEqual(JSON.parse(text),expected)
  return path
}
async function upload(p,source,name='objects.json',invalid=false){
  const buffer=Buffer.isBuffer(source)?source:Buffer.from(typeof source==='string'?source:JSON.stringify(source))
  const changed=p.evaluate(()=>new Promise((resolve,reject)=>{
    const node=document.querySelector('#notice')
    const timeout=setTimeout(()=>reject(Error('未收到导入结果')),5000)
    const observer=new MutationObserver(()=>{
      clearTimeout(timeout)
      observer.disconnect()
      resolve({text:node.textContent,error:node.classList.contains('error')})
    })
    observer.observe(node,{childList:true})
  }))
  await p.locator('#file').setInputFiles({name,mimeType:'application/json',buffer})
  const message=await changed
  assert.equal(message.error,invalid,name+' · '+message.text)
  return message.text
}
async function rejects(p){
  function mutation(label,edit){
    const pack=structuredClone(courier)
    edit(pack,pack.entities[0],pack.entities[1])
    return [label,pack]
  }
  const text=JSON.stringify(courier)
  const bad=[
    ['malformed','{'],['utf8',Buffer.from([0xff,0xfe,0xe9])],
    ['prototype',text.replace('{','{"__proto__":{"stolen":true},')],
    ['duplicate',text.replace('{','{"\\u0069d":"fake",')],
    ['deep','['.repeat(1024)+'0'+']'.repeat(1024)],
    ['size',' '.repeat(256*1024+1)],['extension',courier,'payload.html'],
    mutation('name',(_,e)=>e.name='<img src=https://invalid.test onerror=alert(1)>'),
    mutation('title',p=>p.title='</script><script>throw 1</script>'),
    mutation('color',(_,e)=>e.view.color='url(file:///tmp)'),
    mutation('asset',(_,e)=>e.view.asset='localfile'),
    mutation('script',p=>p.script='throw 1'),
    mutation('mode',(_,e)=>e.body.mode='fixed'),
    mutation('shape',(_,e)=>e.view.kind='box'),
    mutation('yaw',(_,e)=>e.yaw=0),
    mutation('width',(_,a,e)=>e.body.size[0]=.24),
    mutation('radius',(_,e)=>e.body.radius=.165),
    mutation('grip',(_,e)=>e.grip.reach=.37),
    mutation('mass',(_,e)=>e.body.mass=3.1),
    mutation('friction',(_,e)=>e.body.friction=.09),
    mutation('bounce',(_,e)=>e.body.restitution=.86),
    mutation('solid',(_,e)=>e.body.surface='solid'),
    mutation('duplicate-id',(_,a,b)=>b.id=a.id),
    mutation('no-items',p=>p.entities=[]),
    mutation('too-many', (p,e)=>p.entities=Array.from({length:17},(_,i)=>({...e,id:'courier.b'+i}))),
    mutation('section-cap', (p,e)=>p.entities=Array(129).fill(e))
  ]
  const before=await key(p)
  for(const [label,source,name] of bad){
    report.blocked.push({label,reason:await upload(p,source,name??'bad.json',true)})
    assert.equal(await key(p),before,label)
  }
  assert.equal(await p.evaluate(()=>({}).stolen),undefined)
  done('拒绝 '+bad.length+' 份异常输入，保留原有编辑')
}
async function desktop(){
  const p=await open(1440,900)
  await checkOffline(p)
  await shot(p,'desktop-crate')
  const original=await signature(p)
  assert.ok(original.blue>140,'蓝木箱应在画面中央清晰可见')
  await p.click('#hull')
  assert.equal(await p.locator('#hull').getAttribute('aria-pressed'),'true')
  await shot(p,'desktop-collider')
  assert.ok(difference(original,await signature(p))>.1)
  await p.click('#hull')
  await p.mouse.move(510,440)
  await p.mouse.down()
  await p.mouse.move(730,500,{steps:10})
  await p.mouse.up()
  const orbit=await signature(p)
  assert.ok(difference(original,orbit)>2)
  await p.mouse.move(500,450)
  await p.mouse.wheel(0,-180)
  const zoom=await signature(p)
  assert.ok(difference(orbit,zoom)>1)
  await trial(p,courier.entities[1])
  await p.click('#close')
  assert.ok(difference(zoom,await signature(p))<.5,'回到试落前的视角')
  await p.click('#focus')
  assert.ok(difference(original,await signature(p))<.5)
  await p.locator('#scene canvas').press('ArrowRight')
  await p.keyboard.press('=')
  assert.ok(difference(original,await signature(p))>1)
  await p.locator('#scene canvas').press('Home')
  assert.ok(difference(original,await signature(p))<.5)
  done('碰撞体、拖动、滚轮、键盘与回放视角恢复')
  await p.getByRole('button',{name:'青柠软球'}).click()
  assert.ok((await signature(p)).green>250)
  await shot(p,'desktop-ball')
  await p.click('#hull')
  await shot(p,'desktop-ball-collider')
  await p.click('#hull')
  await trial(p,courier.entities[0])
  await shot(p,'desktop-apex')
  await p.locator('#time').press('Home')
  assert.equal(await tick(p),0)
  await p.locator('#time').press('ArrowRight')
  assert.equal(await tick(p),1)
  await p.click('#pause')
  await p.waitForFunction(()=>document.querySelector('#time').value==='270')
  assert.equal(await p.locator('#seconds').textContent(),'3.00 s')
  await p.click('#pause')
  await p.waitForFunction(()=>+document.querySelector('#time').value<270)
  await p.keyboard.press('Escape')
  assert.ok(await p.locator('#timeline').isHidden())
  await trial(p,courier.entities[0],'wood')
  await trial(p,courier.entities[0],'rubber')
  done('真实 90 Hz 试落、三种地面、帧进退与完整重播')
  await p.getByRole('button',{name:'蓝木箱'}).click()
  await p.selectOption('#surface','rubber')
  assert.equal(await p.locator('#rate').textContent(),'0.74')
  await p.selectOption('#surface','')
  assert.equal(await p.locator('#rate').textContent(),'0.04')
  await p.fill('#color','#d75743')
  assert.ok((await signature(p)).red>140)
  await p.fill('#mass','2.18')
  await p.fill('#bounce','0.45')
  const edited=structuredClone(courier)
  const box=edited.entities[1]
  delete box.body.surface
  box.view.color='#D75743'
  box.body.mass=2.18
  box.body.restitution=.45
  await trial(p,box,'stone')
  await p.click('#close')
  await shot(p,'desktop-edited')
  await p.getByRole('button',{name:'青柠软球'}).click()
  await p.fill('#mass','1.21')
  await p.click('#reset')
  const sample=await download(p,'courier.edited.json',edited)
  await p.getByRole('button',{name:'蓝木箱'}).click()
  await p.click('#reset')
  await download(p,'courier.original.json',courier)
  await upload(p,edited)
  await p.getByRole('button',{name:'蓝木箱'}).click()
  assert.equal(await p.locator('#surface').inputValue(),'')
  assert.equal(await p.locator('#kg').textContent(),'2.18 kg')
  await rejects(p)
  await download(p,'courier.after-rejections.json',edited)
  const mixed=structuredClone(courier)
  mixed.entities.push({...box,id:'courier.box',name:'练习方盒',view:{kind:'box'}},
    {id:'courier.zone',name:'练习区',p:[0,0,0],zone:{size:[1,1,1]}})
  await upload(p,mixed)
  await p.selectOption('#items select','2')
  assert.equal(await key(p),'courier.box')
  assert.equal(await p.locator('#items option').count(),3)
  await download(p,'mixed.roundtrip.json',mixed)
  done('颜色、质量、恢复系数、按件还原、整包导出与混合实体重载')
  await p.close()
  return sample
}

async function touch(){
  const p=await open(390,844,true)
  await shot(p,'phone-crate')
  const before=await signature(p)
  const client=await p.context().newCDPSession(p)
  const touch=(type,points)=>client.send('Input.dispatchTouchEvent',{type,
    touchPoints:points.map(([x,y],id)=>({x,y,id,radiusX:3,radiusY:3,force:1}))})
  await touch('touchStart',[[165,186]])
  await touch('touchMove',[[244,200]])
  await touch('touchEnd',[])
  const dragged=await signature(p)
  assert.ok(difference(before,dragged)>1,'触屏转动')
  await touch('touchStart',[[145,240],[245,240]])
  await touch('touchMove',[[132,240],[258,240]])
  await touch('touchEnd',[])
  assert.ok(difference(dragged,await signature(p))>1,'双指缩放')
  await p.tap('#focus')
  assert.ok(difference(before,await signature(p))<.5)
  await p.getByRole('button',{name:'青柠软球'}).tap()
  await shot(p,'phone-ball')
  await trial(p,courier.entities[0],'stone',true)
  await shot(p,'phone-apex')
  await p.tap('#time')
  assert.ok((await tick(p))>100&&(await tick(p))<180)
  await p.tap('#pause')
  await p.waitForFunction(()=>+document.querySelector('#time').value>180)
  await p.tap('#pause')
  await p.tap('#close')
  assert.ok(await p.locator('#timeline').isHidden())
  done('模拟触屏单指旋转、双指缩放、低动态与手动回看')
  await trial(p,courier.entities[0],'rubber',true)
  for(const [width,height] of [[320,568],[360,640],[375,667],[390,844],[430,932],[568,320],[667,375],
    [740,412],[600,500],[768,1024],[1024,600],[1366,768],[1920,1080]]){
    await p.setViewportSize({width,height})
    await settle(p)
    const metrics=await p.evaluate(()=>{
      const rect=id=>document.getElementById(id).getBoundingClientRect()
      const panel=document.querySelector('aside')
      return {
        width:innerWidth,height:innerHeight,scroll:document.documentElement.scrollWidth,
        pan:panel.scrollWidth-panel.clientWidth,slider:Math.floor(rect('time').width),
        controls:['prev','pause','next','time','close'].every(id=>{
          const b=rect(id),outer=rect('timeline')
          return b.left>=outer.left&&b.right<=outer.right&&b.height>=44
        }),
        paint:rect('surface').right<=rect('color').left||rect('surface').bottom<=rect('color').top
      }
    })
    report.layouts.push(metrics)
    assert.equal(metrics.width,width)
    assert.ok(metrics.scroll<=width+1&&metrics.pan<=1&&metrics.paint&&metrics.controls&&metrics.slider>=42,JSON.stringify(metrics))
    if([320,390,568,667].includes(width)){
      await p.locator('#result button').first().tap()
      await p.mouse.move(-8,-8)
      await p.evaluate(()=>document.activeElement?.blur())
      await settle(p)
      const bytes=await p.locator('#scene').screenshot({animations:'disabled',scale:'css'})
      const gap=await p.evaluate(async bytes=>{
        const image=await createImageBitmap(new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],{type:'image/png'}))
        const floor=document.querySelector('#timeline').getBoundingClientRect().top-document.querySelector('#scene').getBoundingClientRect().top
        const canvas=document.createElement('canvas')
        canvas.width=1;canvas.height=image.height
        const pen=canvas.getContext('2d')
        pen.drawImage(image,-Math.floor(image.width/2),0)
        image.close()
        const column=pen.getImageData(0,0,1,canvas.height).data
        for(let y=Math.floor(floor)-1;y>0;y--){
          const i=4*y
          if(column[i+1]-column[i]>15&&column[i+1]-column[i+2]>20)return Math.floor(floor)-y
        }
        return -1
      },bytes.toString('base64'))
      assert.ok(gap>=6,'时间条遮挡触地点 '+width+'×'+height+'，间隔 '+gap+' px')
      metrics.contactGap=gap
      if(width===320||width===667)await shot(p,'compact-'+width)
    }
  }
  await p.close()
  done('检查 '+report.layouts.length+' 种竖屏、横屏、平板和桌面尺寸')
}

function publicKit(sample){
  const kit=process.env.WUSHAN_GAMEKIT_ROOT
  if(!kit)return
  // The sibling tool is optional. -B avoids writing any Python cache there.
  const check=execFileSync('python3',['-I','-B','-c',`
import json, runpy, sys
from pathlib import Path
base=Path(sys.argv[1])
load=lambda p: json.loads(p.read_text(encoding='utf8'))
compose=runpy.run_path(str(base/'tools/gamekit/packs.py'))['compose']
world=compose(load(base/'game/base.json'),{
  'game/packs/courier.edited.json':load(Path(sys.argv[2])),
  'game/packs/observer.json':load(base/'game/examples/observer.json')
})
assert {'courier.lime','courier.parcel','courier.throw','observer.count'}<=set(world['index'])
print(json.dumps({'packs':world['packs'][-2:],'linked':world['refs'].get('courier.throw',[])}))
`,resolve(kit),sample],{encoding:'utf8'})
  report.gamekit=JSON.parse(check)
  assert.ok(report.gamekit.linked.includes('observer.count'))
  done('公开 kit 合成真实下载包与 observer，保留跨包订阅')
}

try{
  const sample=await desktop()
  publicKit(sample)
  await touch()
  assert.deepEqual(report.errors,[])
  assert.deepEqual(report.requests,[file,file])
  done('所有页面仅加载本地 HTML，无额外请求和控制台错误')
  report.pass=true
}finally{
  await browser.close()
  await writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n')
}
