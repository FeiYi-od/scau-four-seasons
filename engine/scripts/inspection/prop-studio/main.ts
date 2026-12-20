// SPDX-License-Identifier: MIT
import {createElement,PackageOpen,FolderOpen,Download,Box,Focus,Orbit,Pause,X,RotateCcw,
  ArrowDownToLine,Package,Volleyball,Play,StepBack,StepForward,CircleHelp} from 'lucide'
import {specimen,dropTest} from '../../../src/authoring/drop'
import {response} from '../../../src/content/materials'
import courier from '../../../docs/examples/props/courier.json'
import {stage} from './scene'
import {byteLimit,limitMessage,paint,readPack,exportPack} from './pack'

const icons={PackageOpen,FolderOpen,Download,Box,Focus,Orbit,Pause,X,RotateCcw,
  ArrowDownToLine,Package,Volleyball,Play,StepBack,StepForward,CircleHelp}
type Icon=keyof typeof icons
const icon=(name:Icon)=>createElement(icons[name],{'aria-hidden':'true'})
for(const tag of document.querySelectorAll<HTMLElement>('[data-icon]'))
  tag.replaceWith(icon(tag.dataset.icon as Icon))
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const button=(id:string)=>el<HTMLButtonElement>(id)
const input=(id:string)=>el<HTMLInputElement>(id)
const select=(id:string)=>el<HTMLSelectElement>(id)
const file=input('file'),color=input('color'),mass=input('mass'),bounce=input('bounce'),time=input('time')
const surface=select('surface'),floor=select('floor')
const pause=button('pause'),prev=button('prev'),next=button('next'),drop=button('drop')
const timeline=el('timeline'),gesture=el('gesture'),result=el('result'),notice=el('notice')
const manual=el<HTMLDialogElement>('manual')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const readyText=result.textContent
let timer=0
function notify(message:string,error=false){
  clearTimeout(timer)
  notice.classList.toggle('error',error)
  notice.textContent=message
  notice.hidden=false
  timer=window.setTimeout(()=>notice.hidden=true,error?5500:2300)
}
function showError(e:unknown){
  notify(e instanceof Error?e.message:'无法处理这个文件',true)
}

function studio(){
  const scene=stage(el('scene'))
  let {pack,indices}=readPack(JSON.stringify(courier))
  // Display the parcel first without rearranging the entities being exported.
  indices.reverse()
  let original=structuredClone(pack),selected=indices[0]
  const current=()=>pack.entities[selected]

  type Trial=Awaited<ReturnType<typeof dropTest>>
  let trial:Trial|undefined,revision=0,raf=0
  function paused(){
    cancelAnimationFrame(raf)
    raf=0
    const title=time.value===time.max?'重新播放':'播放'
    pause.title=title
    pause.setAttribute('aria-label',title)
    pause.replaceChildren(icon('Play'))
  }
  function seek(frame:number){
    if(!trial)return
    const k=Math.max(0,Math.min(frame,trial.frames.length-1))
    time.value=String(k)
    prev.disabled=k===0
    next.disabled=k===trial.frames.length-1
    const t=(k/trial.hz).toFixed(2)
    el('seconds').textContent=t+' s'
    el('step').textContent=k+' / '+time.max
    const at=k/(trial.frames.length-1)
    el('head').style.left=(100*at)+'%'
    el('progress').setAttribute('d','M0 27H'+(270*at))
    time.setAttribute('aria-valuetext',t+' 秒，第 '+k+' 步')
    scene.pose(trial.frames[k])
  }
  function review(frame:number){
    if(!trial)return
    scene.playback(true)
    gesture.hidden=true
    timeline.hidden=false
    seek(frame)
    paused()
  }
  function play(){
    if(!trial||raf)return
    if(time.value===time.max)seek(0)
    const start=performance.now(),from=time.valueAsNumber,hz=trial.hz
    pause.title='暂停'
    pause.setAttribute('aria-label','暂停')
    pause.replaceChildren(icon('Pause'))
    function step(now:number){
      const frame=from+Math.round(Math.max(0,now-start)*hz/1000)
      if(frame!==time.valueAsNumber)seek(frame)
      if(time.value===time.max)paused()
      else raf=requestAnimationFrame(step)
    }
    raf=requestAnimationFrame(step)
  }
  function close(){
    if(timeline.hidden)return
    paused()
    timeline.hidden=true
    gesture.hidden=false
    scene.playback(false)
  }
  function invalidate(){
    revision++
    drop.disabled=false
    close()
    trial=undefined
    result.textContent=readyText
  }
  function measurement(label:string,frame:number,title:string){
    const jump=document.createElement('button')
    jump.textContent=label
    jump.title=title
    jump.onclick=()=>review(frame)
    return jump
  }
  drop.onclick=async()=>{
    const id=++revision
    drop.disabled=true
    paused()
    result.textContent='正在计算…'
    try{
      const data=await dropTest({entity:current(),height:.6,floor:floor.value})
      if(id!==revision)return
      trial=data
      time.max=String(data.frames.length-1)
      // Profile of the actual centre of mass. The separate rise readout uses
      // the solver's orientation-aware clearance beneath the box.
      const base=data.frames[0].p[1]-data.height
      const path=data.frames.map(({p},i)=>{
        const y=27-23*Math.max(0,p[1]-base)/data.height
        return (i?'L':'M')+(270*i/(data.frames.length-1))+' '+y.toFixed(2)
      }).join('')
      el('curve').setAttribute('d',path)
      el('area').setAttribute('d',path+'L270 27H0Z')
      result.replaceChildren(
        measurement('触地 '+data.contact.toFixed(2)+' s',data.impacts[0],'回看首次触地'),
        ' · ',
        measurement('首次反弹 '+(data.rise*100).toFixed(1)+' cm',data.apex,'回看首次反弹的最高点'))
      review(reduced.matches?data.apex:0)
      if(!reduced.matches)play()
    }catch{
      if(id!==revision)return
      invalidate()
      notify('试落失败，请确认浏览器支持 WebAssembly',true)
    }finally{if(id===revision)drop.disabled=false}
  }
  pause.onclick=()=>raf?paused():play()
  prev.onclick=()=>review(time.valueAsNumber-1)
  next.onclick=()=>review(time.valueAsNumber+1)
  time.onpointerdown=paused
  time.oninput=()=>review(time.valueAsNumber)
  button('close').onclick=close
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!manual.open)close()})
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&raf)paused()})
  reduced.addEventListener('change',()=>{if(raf&&reduced.matches)paused()})
  button('focus').onclick=()=>scene.fit()
  const hull=button('hull')
  hull.onclick=()=>{
    const visible=hull.getAttribute('aria-pressed')!=='true'
    hull.setAttribute('aria-pressed',String(visible))
    scene.hull(visible)
  }
  button('help').onclick=()=>{
    if(raf)paused()
    manual.showModal()
  }
  button('dismiss').onclick=()=>manual.close()

  const items=el('items')
  function update(){
    const e=current(),body=e.body!,material=response(body)
    color.value=paint(e)
    el('hex').textContent=color.value.toUpperCase()
    surface.value=body.surface??''
    mass.value=String(body.mass)
    bounce.value=String(material.restitution)
    el('kg').textContent=body.mass!.toFixed(2)+' kg'
    el('rate').textContent=material.restitution.toFixed(2)
    button('reset').disabled=JSON.stringify(e)===JSON.stringify(original.entities[selected])
  }
  function choose(i:number,preserve=false){
    invalidate()
    selected=i
    const e=current(),s=specimen({entity:e})
    const cm=s.size.map(n=>String(+(n*100).toFixed(2)))
    el('name').textContent=e.name
    el('key').textContent=e.id
    el('dimensions').textContent=(e.body!.shape==='ball'?'直径 '+cm[0]:cm.join(' × '))+' cm'
    for(const b of items.querySelectorAll('button'))b.setAttribute('aria-pressed',String(+b.value===i))
    update()
    scene.install(s,preserve)
  }
  function install(){
    items.replaceChildren()
    if(indices.length>2){
      const list=document.createElement('select')
      list.setAttribute('aria-label','选择物件')
      for(const i of indices){
        const e=pack.entities[i]
        list.add(new Option(e.name+' · '+e.id,String(i)))
      }
      list.onchange=()=>choose(+list.value)
      items.append(list)
    }else for(const i of indices){
      const e=pack.entities[i],b=document.createElement('button'),label=document.createElement('span')
      label.textContent=e.name
      b.title=e.name+' · '+e.id
      b.value=String(i)
      b.append(icon(e.body!.shape==='ball'?'Volleyball':'Package'),label)
      b.onclick=()=>choose(i)
      items.append(b)
    }
    choose(indices[0])
  }
  floor.onchange=invalidate
  color.oninput=()=>{
    current().view!.color=color.value.toUpperCase()
    choose(selected,true)
  }
  surface.onchange=()=>{
    const b=current().body!
    if(surface.value==='rubber'||surface.value==='wood')b.surface=surface.value
    else delete b.surface
    choose(selected,true)
  }
  mass.oninput=()=>{
    invalidate()
    current().body!.mass=mass.valueAsNumber
    update()
  }
  bounce.oninput=()=>{
    invalidate()
    current().body!.restitution=bounce.valueAsNumber
    update()
  }
  button('reset').onclick=()=>{
    pack.entities[selected]=structuredClone(original.entities[selected])
    choose(selected,true)
  }

  let reading=0
  async function load(f:File){
    const ticket=++reading
    try{
      if(!/\.json$/i.test(f.name))throw Error('请选择 .json 玩法包')
      if(f.size>byteLimit)throw Error(limitMessage)
      const bytes=await f.arrayBuffer()
      if(ticket!==reading)return
      let text
      try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{throw Error('请使用 UTF-8 编码的 JSON')}
      const incoming=readPack(text)
      pack=incoming.pack
      indices=incoming.indices
      original=structuredClone(pack)
      install()
      notify('已载入 '+indices.length+' 件道具')
    }catch(e){if(ticket===reading)showError(e)}
  }
  button('open').onclick=()=>file.click()
  file.onchange=()=>{
    const f=file.files?.[0]
    if(f)void load(f)
    file.value=''
  }
  document.addEventListener('dragover',e=>e.preventDefault())
  document.addEventListener('drop',e=>{
    e.preventDefault()
    const files=e.dataTransfer?.files
    if(files?.length===1)void load(files[0])
    else notify('请一次拖入一个 .json 文件',true)
  })
  button('save').onclick=()=>{
    try{
      const data=new Blob([exportPack(pack)],{type:'application/json'})
      const a=document.createElement('a')
      a.href=URL.createObjectURL(data)
      a.download=pack.id+'.edited.json'
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    }catch(e){showError(e)}
  }
  install()
  el('loading').hidden=true
}

try{studio()}catch(error){
  console.error(error)
  el('loading').textContent='无法打开三维预览，请使用支持 WebGL 2 的浏览器'
  for(const b of document.querySelectorAll('button'))b.disabled=true
}
