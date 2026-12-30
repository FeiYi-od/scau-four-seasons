// SPDX-License-Identifier: MIT
import {isStep,locomotions,stepOptions,type StepLibrary,type Locomotion,motionCatalogue,type MotionAction} from '../../systems/clips/locomotion'
import type {studio} from './stage'
import {icon} from './icons'
import {button} from './controls'
import {clips,duration} from './rehearsal'

const silhouettes={
  walk:[24,6,'M23 14 21 27M12 26 16 18 23 14 27 22 34 24M21 27 16 36 10 42M21 27 30 34 33 43'],
  run:[30,6,'M26 14 18 26M9 18 16 12 26 14 32 21 40 14M18 26 13 35 4 33M18 26 32 29 26 42'],
  crouch:[28,12,'M24 19 16 29M11 31 13 22 24 19 30 28 38 25M16 29 22 36 8 41M16 29 33 30 31 42'],
  pivot:[24,6,'M24 14 24 26M15 27 18 16 24 14 31 17 33 26M24 26 20 34 18 42M24 26 29 33 31 42']
} as const
function figure(k:Locomotion){
  const [x,y,path]=silhouettes[k]
  return `<svg aria-hidden="true" viewBox="0 0 48 48" width="46" height="46" fill="none">
    <circle cx="${x}" cy="${y}" r="4.2" fill="currentColor"/>
    <path stroke="currentColor" stroke-width="4.3" stroke-linecap="round" stroke-linejoin="round" d="${path}"/>
    ${k==='pivot'?'<path d="M12 28C-8 32 18 41 40 34L36 31M40 34 37 39" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>':''}</svg>`
}
const speeds=[.25,.5,1,1.5]
export const movementMarkup=()=>`
 <aside class="lab" hidden aria-label="动作工坊">
   <header><h1>动作预览</h1>${button('lab-close','返回角色造型',icon('back',16)+'角色造型')}</header>
   <div class="lab-moves" role="group" aria-label="移动动作">
     ${locomotions.map(key=>button('move-'+key,clips[key],figure(key)+'<span>'+clips[key]+'</span>')).join('')}
   </div>
   <section class="sources"><h2>动作来源</h2><div class="libraries"></div></section>
   <section class="rate"><h2>播放速度</h2><div>${speeds.map(s=>button('rate-'+s,'播放速度 '+s+' 倍',s+'×')).join('')}</div></section>
   <div class="lab-contact"><span>当前角色</span><div>${button('lab-prev','上一位角色',icon('back',17))}<b></b>${button('lab-next','下一位角色',icon('next',17))}</div></div>
   <div class="lab-note"><span></span><a href="#credits" target="_blank" rel="noopener">来源与许可 ↗</a></div>
 </aside>`

export function movementControls(root:ShadowRoot,stage:ReturnType<typeof studio>,sets:StepLibrary,refresh:()=>void){
  const lab=root.querySelector<HTMLElement>('.lab')!
  const edit=root.querySelector<HTMLElement>('.edit')!
  const list=lab.querySelector<HTMLElement>('.libraries')!
  const title=lab.querySelector<HTMLElement>('.lab-contact b')!
  const note=lab.querySelector<HTMLElement>('.lab-note span')!
  const rates=lab.querySelectorAll('button[data-cmd^=rate-]')
  const poses=lab.querySelectorAll('button[data-cmd^=move-]')
  let current:Locomotion='walk'
  let last=''
  const rows=new Map<string,HTMLButtonElement>()
  const remember=new Map<Locomotion,string>()
  const heading=lab.querySelector<HTMLElement>('.sources h2')!
  function sync(){
    if(lab.hidden)return
    title.textContent=root.querySelector('.who b')!.textContent
    const k=stage.view.motion
    if(!isStep(k)){close();return}
    current=k
    remember.set(k,stage.source)
    const sig=k+'-'+stage.source
    if(sig!==last){
      last=sig
      poses.forEach(n=>n.setAttribute('aria-pressed',String(n.getAttribute('data-cmd')==='move-'+k)))
      rows.clear()
      list.replaceChildren()
      heading.textContent=k==='crouch'?'蹲姿深度':'动作来源'
      list.classList.toggle('stances',k==='crouch')
      const choices=stepOptions(sets,k).map(set=>({
        id:set.id,label:set.label,license:set.entries[k==='pivot'?'turnL':k]!.source.license
      }))
      if(k==='walk'||k==='run')choices.push({id:'original',label:'原版动作',license:'五山'})
      for(const {id,label,license} of choices){
        const row=document.createElement('button')
        row.dataset.cmd='source-'+id
        row.setAttribute('aria-pressed',String(id===stage.source))
        const credit=document.createElement('small')
        credit.textContent=license.replaceAll('-',' ')
        if(k==='crouch'){
          const stance=sets.find(p=>p.id===id)!.stance!
          const name=document.createElement('strong')
          name.textContent=stance==='shallow'?'浅蹲':'深蹲'
          row.dataset.stance=stance
          row.append(name,label,credit)
        }else row.append(label,credit)
        rows.set(id,row);list.append(row)
      }
      info()
    }
    rates.forEach(n=>n.setAttribute('aria-pressed',String(n.getAttribute('data-cmd')==='rate-'+stage.rate)))
  }
  function close(){
    lab.hidden=true;edit.hidden=false
    root.querySelector('.scene')!.removeAttribute('data-lab')
  }
  function play(key:Locomotion){
    const id=key==='crouch'?undefined:remember.get(key)
    stage.set({motion:key,spin:false})
    if(id)stage.changeSource(id)
    refresh()
  }
  function open(){
    if(!sets.length)return
    edit.hidden=true;lab.hidden=false
    root.querySelector('.scene')!.setAttribute('data-lab','')
    const key=stage.view.motion
    if(isStep(key)){stage.set({framing:'whole'});refresh()}
    else play(current)
    stage.face(-48)
  }
  function command(key:string,value:string){
    if(key==='lab'){if(value==='open')open();else close()}
    else if(key==='move'&&isStep(value))play(value)
    else if(key==='source'){
      if(!rows.has(value))return
      stage.changeSource(value)
      sync()
      rows.get(value)?.focus({preventScroll:true})
    }else if(key==='rate'){stage.changeRate(Number(value));sync()}
  }
  function info(){
    if(lab.hidden)return
    const speed=stage.speed,contact=stage.contact
    const stance=contact===undefined?'原版':contact&3?contact&12?'双足支撑':'左足支撑':contact&12?'右足支撑':'腾空'
    const label=(current==='pivot'?'换步 90°':speed.toFixed(2)+' m/s')+'  ·  '+stance
    if(note.textContent!==label)note.textContent=label
  }
  // The public controller only accepts registered IDs. It cannot import,
  // write wardrobe state, or dispatch commands into the running game.
  const catalogue=()=>motionCatalogue(sets)
  function read(){
    const k=stage.view.motion,stance=sets.find(p=>p.id===stage.source)?.stance
    return {active:!lab.hidden,actor:root.querySelector<HTMLSelectElement>('#who')!.value,
      action:k==='crouch'?'crouch.'+stance:k,source:isStep(k)?stage.source:null,
      rate:stage.rate,frames:duration,...stage.cursor}
  }
  function preview(action:MotionAction,opts:{source?:string;rate?:number;frame?:number}={}){
    const choices=catalogue().filter(item=>item.action===action)
    const item=opts.source===undefined?choices[0]:choices.find(row=>row.source===opts.source)
    if(!item)throw Error('没有注册这组动作与来源')
    if(opts.rate!==undefined&&!speeds.includes(opts.rate))throw Error('不支持的播放倍率')
    if(opts.frame!==undefined&&(!Number.isInteger(opts.frame)||opts.frame<0||opts.frame>=duration))throw Error('动作帧越界')
    if(lab.hidden)open()
    if(stage.view.motion!==item.key)play(item.key)
    stage.changeSource(item.source)
    if(opts.rate!==undefined)stage.changeRate(opts.rate)
    if(opts.frame!==undefined)stage.seek(opts.frame)
    else if(!stage.cursor.playing)stage.playback('play')
    sync()
    return read()
  }
  const api=Object.freeze({list:catalogue,read,play:preview,pause(){
    if(!lab.hidden&&stage.cursor.playing)stage.playback('play')
    return read()
  }})
  return {open,close,command,sync,info,api,get active(){return !lab.hidden}}
}

export const movementCss=`
.lab{--line:#f0f3df28;display:flex;min-height:0;flex-direction:column;gap:clamp(16px,3.9vh,48px);overflow:auto;padding:calc(var(--u) + env(safe-area-inset-top)) var(--u) calc(var(--u) + env(safe-area-inset-bottom));background:linear-gradient(145deg,#273e38 0%,#192e2b 54%,#142824)}
.lab header,.lab h2,.lab-contact,.lab-contact div,.lab-note{display:flex;align-items:center;justify-content:space-between}
.lab header button,.lab a,.lab h2,.lab-contact,.lab-note{font-size:13px;font-weight:440;color:#d4dfd5}
.lab h2{letter-spacing:.12em;margin-bottom:14px}
.lab header button{border:1px solid var(--line);border-radius:6px;gap:6px;padding:8px 12px}
.lab a{color:var(--gold);text-decoration:none}
.lab-note span{font-variant-numeric:tabular-nums}
.lab-moves,.rate>div{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.lab-moves button,.rate button,.libraries button{border:1px solid var(--line);background:#e8f7ea08;border-radius:8px}
.lab button:hover{background-color:#ecffed11}
.lab-moves button{min-height:clamp(74px,12vh,126px);gap:11px;flex-direction:column;letter-spacing:.08em;font-size:14px}
.lab-moves button[aria-pressed=true],.rate button[aria-pressed=true]{color:#1b342c;background:#f5e2b0;border-color:#f5e2b0}
.libraries{display:grid;gap:7px}
.libraries button{padding:0 16px;height:clamp(40px,6.1vh,62px);font-size:15px;justify-content:flex-start;gap:12px;font-weight:560}
.libraries button:before{content:'';width:10px;height:10px;border:1px solid #c8dfd28a;border-radius:100%}
.libraries button[aria-pressed=true]{background:#edd39014;color:var(--gold);border-color:#ead29c99}
.libraries button[aria-pressed=true]:before{background:var(--gold);border-color:var(--gold);box-shadow:inset 0 0 0 2px #354337}
.stances button{font-size:13px;font-weight:430;letter-spacing:.02em}
.stances strong{font-size:16px;font-weight:590;letter-spacing:.10em}
.libraries small,.lab-note{font-size:11px;color:#b2c0b9;letter-spacing:.04em}
.libraries small{margin-left:auto;font-weight:470}
.rate button{height:40px;font-size:14px;font-variant-numeric:tabular-nums}
.lab-contact{border-top:1px solid var(--line);padding-top:16px;gap:8px}
.lab-contact div{gap:12px}.lab-contact b{font-size:16px;letter-spacing:.12em;color:#fff6dd}
.lab-contact button{height:35px;width:35px;background:#ffffff0c;border:1px solid var(--line)}
.lab-note{margin-top:auto}.lab-note a{font-size:12px}
.scene[data-lab] [data-cmd=lab-open]{display:none}
.scene[data-lab] .foot,.scene[data-lab] .act{display:none}
.scene[data-lab] .angles{right:var(--pad);left:auto;transform:none}
.scene[data-lab] .take{background:#1b302ec7}
@media(max-height:690px),(max-width:755px) and (orientation:portrait),(max-width:540px) and (min-height:515px){
 .lab{padding:14px var(--u) calc(12px + env(safe-area-inset-bottom));gap:14px}
 .lab h1{font-size:18px}.lab header button{padding:5px 10px}
 .lab-moves button{min-height:58px;gap:3px;font-size:12px}.lab-moves svg{height:28px;width:28px}
 .libraries{grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
 .libraries button{font-size:13px;gap:7px;padding:6px 9px;height:40px}
 .libraries small{font-size:9px;letter-spacing:0}.libraries button:before{height:8px;width:8px}
 .stances button{font-size:11px;gap:5px}.stances strong{font-size:14px;white-space:nowrap}.stances small{display:none}
 .lab h2{font-size:12px;margin-bottom:7px}.rate button{font-size:13px;height:34px}
 .lab-contact{padding-top:8px}.lab-contact button{height:32px}
 .scene[data-lab] .angles{right:auto;left:50%;transform:translateX(-50%);display:flex}
}
@media(max-width:960px) and (orientation:landscape),(max-width:365px){.libraries small{display:none}}
@media(max-height:460px){.lab{gap:9px;padding:10px 14px}.lab-contact{padding-top:4px}.lab-note{padding-bottom:6px}}
`
