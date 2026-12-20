// SPDX-License-Identifier: MIT
// Review the actual skinned WebGL meshes in the same lighting and take.
import {launch} from '../../chrome.mjs'
import {pathToFileURL} from 'node:url'
import {existsSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const [html,target]=process.argv.slice(2)
if(!html||!target||existsSync(target))throw Error('Provide a fitting room and a fresh .jpg file')
const browser=await launch()
try{
  const scene=await browser.newPage({viewport:{width:1120,height:1120},locale:'zh-CN',reducedMotion:'reduce'})
  const url=pathToFileURL(html);url.search='qa'
  const issues=[]
  scene.on('pageerror',e=>issues.push(e.message))
  await scene.goto(url.href)
  await scene.waitForFunction(()=>window.fitting)
  const ids=await scene.locator('[data-person]').evaluateAll(list=>list.map(b=>b.dataset.person))
  const rows=[]
  for(const [index,id] of ids.entries()){
    await scene.locator('[data-person="'+id+'"]').evaluate(b=>b.click())
    await scene.waitForFunction(id=>window.fitting.inspect().id===id,id)
    const row=await scene.evaluate(index=>{
      const f=window.fitting,canvas=document.querySelector('#stage canvas')
      const image=(angle,zoom)=>{
        f.view(angle,zoom,.044)
        return canvas.toDataURL('image/png')
      }
      const sign=index===1?-1:1
      f.seek(0,.43);f.wear(0)
      const name=document.querySelector('#name').textContent
      const location=document.querySelector('#role').textContent
      const face=image(sign*.2,1)
      const items=[...document.querySelectorAll('[data-look]')].map((button,i)=>{
        f.wear(i)
        f.seek(0,.43)
        return {name:button.innerText,frame:image((i%2?.29:-.29),.104)}
      })
      return {face,items,name,location}
    },index)
    rows.push(row)
  }
  assert.deepEqual(issues,[])
  const count=Math.max(...rows.map(r=>r.items.length))
  const width=Math.max(1,rows.length)*536+104
  const board=await browser.newPage({viewport:{width,height:1154},locale:'zh-CN',deviceScaleFactor:1.5})
  await board.setContent(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>五山 · 角色试装</title>
  <style>
    *{box-sizing:border-box}body{margin:0;color:#122e2b;background:#f6f4ee;font-family:"PingFang SC","Microsoft Yahei",sans-serif;padding:0 62px}
    header,footer,.name,.by,.brand,.looks{display:flex;align-items:center}
    header,footer,.name{justify-content:space-between}
    header{height:134px}.brand{gap:16px;font-size:35px;font-weight:680;letter-spacing:.08em}
    .brand svg{width:57px}.brand i{height:35px;border-left:1px solid #96a79f;margin:0 7px}
    .brand em{font-style:normal;font-weight:410;letter-spacing:.12em;font-size:27px}
    .by{gap:15px;font-size:19px;color:#48615b;letter-spacing:.13em}
    .by:before{content:'';display:inline-block;width:10px;height:10px;border-radius:50%;background:#c45b38}
    main{display:grid;grid-template-columns:repeat(${rows.length},1fr);gap:20px}
    section{min-width:0;position:relative}
    .face{height:413px;overflow:hidden;background:radial-gradient(ellipse at 52% 25%,#f4f3df 0%,#c5d4c8 87%);position:relative}
    section:nth-child(3n+2) .face{background:radial-gradient(ellipse at 52% 25%,#f8f4ec 0%,#d9cec0 87%)}
    section:nth-child(3n+3) .face{background:radial-gradient(ellipse at 52% 25%,#f6f5ed 0%,#b8cbd0 87%)}
    .face img{position:absolute;width:125%;left:-12.5%;top:-5%}
    .name{height:99px;padding:0 6px 0 0}
    b{font:730 46px/1.1 "Songti SC","STSong",serif;letter-spacing:.05em}
    .name span{font-size:19px;letter-spacing:.06em;color:#4b5e55}
    .looks{align-items:stretch;gap:4px}
    figure{margin:0;flex:1;min-width:0;text-align:center;font-size:20px}
    .photo{height:375px;overflow:hidden;background:linear-gradient(#ebece5,#e7e7df 66%,#e9e8de);position:relative}
    .photo img{display:block;height:112%;position:absolute;left:50%;transform:translateX(-50%);top:-5%}
    figcaption{height:54px;line-height:54px;letter-spacing:.075em}
    footer{margin-top:13px;border-top:1px solid #c4cbc2;height:64px;font-size:16px;letter-spacing:.08em;color:#62736c}
  </style>
  <header><div class="brand"><svg viewBox="0 0 40 32"><path fill="#152f2c" d="M0 4h7l5 15L17 4h6l5 15 5-15h7l-9 25h-6l-5-14-5 14H9z"/><path d="M15 1h10" stroke="#bf5835" stroke-width="2"/></svg>五山<i></i><em>初夏 · 人物试装</em></div><div class="by">引擎实机画面</div></header>
  <main></main><footer><span>游历五山</span><span>人物原画与建模由 AI 辅助制作</span></footer></html>`)
  await board.evaluate(async rows=>{
    function add(parent,tag,cl,text){
      const el=document.createElement(tag)
      if(cl)el.className=cl
      if(text)el.textContent=text
      parent.append(el)
      return el
    }
    for(const {face,items,name,location} of rows){
      const section=add(document.querySelector('main'),'section')
      add(add(section,'div','face'),'img').src=face
      const title=add(section,'div','name')
      add(title,'b','',name);add(title,'span','',location)
      const looks=add(section,'div','looks')
      for(const item of items){
        const figure=add(looks,'figure')
        add(add(figure,'div','photo'),'img').src=item.frame
        add(figure,'figcaption','',item.name)
      }
    }
    await Promise.all([...document.images].map(e=>e.decode()))
    await document.fonts.ready;document.activeElement?.blur()
  },rows)
  await board.mouse.move(-20,-20)
  const bytes=await board.screenshot({type:'jpeg',quality:95,fullPage:true})
  writeFileSync(target,bytes,{flag:'wx'})
  console.log(rows.length+' performers, '+count+' looks, '+bytes.length+' B')
}finally{await browser.close()}
