// SPDX-License-Identifier: MIT
import {clips,duration,phaseLabel,timed} from './rehearsal'
import {nextSkin} from '../../systems/skinCycle'
import type {Cage} from '../../view/atelier/cage'
import {campusKits,looks,dyes,type ColorSlot,type Portrait} from '../../content/portrait'
import {genderOf,genderOptions,lookbook,type Gender} from '../../content/portraitPresets'
import {portraitVariation,variationModes,locks,type Pin,type VariationMode} from '../../content/portraitVariation'
import {icon,mark} from './icons'
import {button,symbol,panel,paintRange} from './controls'
import {tabs,modeName,skinSamples,irises,type Axis} from './catalogue'
import {session,type Settings,equal} from './session'
import {studio,type Motion,type Framing} from './stage'
import {movementControls,movementCss,movementMarkup} from './movement'
import type {StepLibrary} from '../../systems/clips/locomotion'
import {css} from './skin'
import {modelEditor,shelfButton,shelfCss,shelfMarkup} from './models'

const tool=(cmd:string,alt:string,sym:string)=>button(cmd,alt,icon(sym,21)+'<span>'+alt+'</span>','tool')
const angles=[['正面',0],['左侧',90],['背面',180],['右侧',-90]] as const
const motions=Object.keys(clips) as Motion[]
const frames=['face','bust','whole','neck'] as const
const lenses=['近景','半身','全身','颈肩'] as const
const genders={female:'女',male:'男',any:'不限'}
const keep={face:'脸型和五官',skin:'肤色和特征',hair:'发型和发色',body:'身形',attire:'衣装'}
const markup=(game:boolean,models:boolean,steps:boolean)=>`
<main>
 <section class="scene" aria-label="三维形象预览">
   <div class="foot"></div>
   <canvas class="preview" tabindex="0" aria-label="拖动旋转，滚轮或双指缩放，方向键环视，Tab 换装，Esc 返回编辑控件"></canvas>
   <header class="identity">${mark}<div><strong>五山</strong>人物工坊</div></header>
   <div class="camera">${[0,3,1,2].map(i=>button('view-'+i,lenses[i],lenses[i])).join('')}</div>
   <div class="toolbox">
    ${steps?tool('lab-open','动作','play'):''}
    ${tool('clay','白模','clay')}${tool('bare','隐藏发型','hair')}${tool('spin','旋转','rotate')}${tool('light','灯光','light')}
   </div>
   <div class="corner">
    <div class="who"><label><b></b>${icon('down',19)}<select id="who" aria-label="选择角色"></select></label>
     <div>${symbol('previous','上一位','back')}${symbol('next','下一位','next')}</div></div>
    <div class="details"><span id="ordinal"></span><span id="stature"></span></div>
   </div>
   <div class="angles">
    ${angles.map(([a,d])=>button('angle-'+d,a,a)).join('')}
   </div>
   <label class="act">${icon('play',15)}<span></span>${icon('down',14)}
    <select id="motion" aria-label="预览动作">${motions.filter(k=>steps||k!=='pivot').map(key=>'<option value="'+key+'">'+clips[key]+'</option>').join('')}</select>
   </label>
   <div class="take" hidden role="group" aria-label="动作检查">
    <button data-cmd="clip-previous" aria-label="上一帧">‹</button>
    <button data-cmd="clip-play">暂停</button>
    <button data-cmd="clip-next" aria-label="下一帧">›</button>
    <input id="seek" type="range" min="0" max="${duration-1}" step="1" aria-label="动作帧">
    <output id="phase"></output>
    <button data-cmd="clip-flip" aria-label="切换上车方向">左侧</button>
    <button data-cmd="clip-bones" aria-pressed="false" aria-label="显示控制骨架">骨架</button>
   </div>
   <div class="live" role="status"></div><div class="loader">正在准备人物…</div>
   <output class="state" aria-live="polite"></output>
 </section>
 ${steps?movementMarkup():''}
 <aside class="edit" aria-label="人物造型编辑">
   <header class="topline">
    <h1>角色造型</h1>
    <div class="actions">${symbol('undo','撤销')}${symbol('redo','重做')}${models?shelfButton():''}${symbol('more','导入、导出与重置','more')}
    ${game?symbol('exit','返回游戏','close'):''}</div>
   </header>
   <div class="generate">
    <div class="genders" role="group" aria-label="造型选择">${genderOptions.map(g=>button('gender-'+g,genders[g],genders[g])).join('')}</div>
    <div class="randomize">${button('roll','整套随机',icon('dice',18)+'整套随机')}${symbol('pins','锁定随机项目','pin')}</div>
   </div>
   <nav>${tabs.map((t,i)=>button('tab-'+i,t.name,icon(t.icon,22)+'<span>'+t.name+'</span>','tab')).join('')}</nav>
   <div class="body">
    <div class="bar"><div class="pills"></div>${symbol('reset','重置当前一组','reset')}</div>
    <div class="sliderwall"><div class="sliders"></div></div>
   </div>
   ${models?'<div class="external" hidden></div>':''}
   <footer>
    <div class="bottom">${button('vary','局部随机',icon('random',18)+'局部随机','sub')}
      ${button('compare','按住对比',icon('compare',18)+'按住对比','sub')}</div>
    ${button('apply','应用造型','<span>应用造型</span>'+icon('check',21),'apply')}
   </footer>
   <section id="pins" class="sheet" hidden aria-label="锁定随机项目">
    <div class="bar"><h2>整套随机时保留</h2>${symbol('dismiss','关闭锁定面板','close')}</div>
    <div class="modes">${locks.map(k=>button('pin-'+k,keep[k],icon('pin',14)+keep[k])).join('')}</div>
    <div class="choices">${button('unpin','全部解锁','全部解锁','sub')}${button('done','完成锁定','完成','apply')}</div>
   </section>
   ${models?shelfMarkup():''}
   <section id="files" class="sheet" hidden aria-label="角色文件">
    <div class="bar"><h2>角色文件</h2>${symbol('dismiss','关闭菜单','close')}</div>
    ${button('save','导出 JSON',icon('save')+'导出造型 JSON')}
    ${button('open','导入 JSON',icon('open')+'导入造型 JSON')}
    <input type="file" id="file" accept=".json,application/json" hidden>
    ${button('original','恢复初始造型',icon('refresh')+'恢复初始造型')}
    ${button('help','操作说明',icon('hint')+'操作说明')}
    <div class="help" hidden>拖动人物旋转，滚轮或双指缩放。按住 Shift 拖动可调整取景高度。双击滑杆名称可重置一项。<br>各角色单独保留草稿。应用后可撤销。导入只改当前草稿，导出包含全部造型参数。</div>
   </section>
   <section id="vary" class="sheet" hidden aria-label="局部随机">
    <div class="bar"><h2>局部随机</h2>${symbol('dismiss','关闭随机面板','close')}</div>
    <div class="modes">${variationModes.map(m=>button('mode-'+m,modeName[m],modeName[m])).join('')}</div>
    <label class="axis">变化幅度<input aria-label="变化幅度" id="amount" type="range" min="0" max="100" value="56"><output>56%</output></label>
    <div class="seed"><label>种子<input aria-label="随机种子" type="number" id="seed" min="-2147483648" max="2147483647" step="1"></label>
      ${button('again','再试一次',icon('random',17)+'再试一次','sub')}</div>
    <div class="choices">${button('revert','取消随机','取消','sub')}${button('take','保留这次变化','保留这次变化','apply')}</div>
   </section>
   <section id="quit" class="sheet" hidden aria-label="退出编辑">
    <h2>还有未应用的造型</h2>
    <div class="choices">${button('leave','放弃草稿并退出','放弃草稿','sub')}${button('dismiss','继续编辑','继续编辑','apply')}</div>
   </section>
 </aside>
</main>`

export function openAtelier(o:Settings&{player:ArrayBuffer,cage:Cage,fullBody?:boolean,neckDetail?:boolean,steps?:StepLibrary,loadSteps?:()=>Promise<StepLibrary>,movement?:boolean}){
  const s=session(o),host=document.createElement('div')
  host.dataset.workshop='wushan'
  const root=host.attachShadow({mode:'open'})
  const models=o.models?.canImport?o.models:undefined
  const canLoad=!!(o.steps?.length||o.loadSteps)
  root.innerHTML='<style>'+css+shelfCss+(canLoad?movementCss:'')+'</style>'+markup(!!o.onClose,!!models,canLoad)
  const $=<T extends HTMLElement=HTMLElement>(q:string)=>root.querySelector<T>(q)!
  const buttons=(selector:string)=>Array.from(root.querySelectorAll<HTMLButtonElement>(selector))
  const btn=(action:string)=>$<HTMLButtonElement>('[data-cmd="'+action+'"]')
  const active=(action:string,value:boolean)=>btn(action)?.setAttribute('aria-pressed',String(value))
  const live=$('.live'),scene=$('.scene'),canvas=$<HTMLCanvasElement>('.preview')
  const abort=new AbortController(),signal=abort.signal
  const actors=$<HTMLSelectElement>('#who'),motion=$<HTMLSelectElement>('#motion')
  // The separate fitting room has its own #credits view. In a campus page
  // opening that fragment instead would create another WebGL game and room.
  if(o.loadSteps){
    const link=$<HTMLAnchorElement>('.lab-note a')
    const notice=document.getElementById('wushan-notice')
    if(notice){
      let url=''
      link.addEventListener('click',()=>{
        url||=URL.createObjectURL(new Blob([notice.textContent??''],{type:'text/plain;charset=utf-8'}))
        link.href=url
      })
      signal.addEventListener('abort',()=>{if(url)URL.revokeObjectURL(url)},{once:true})
    }else link.href='./NOTICE.txt'
  }
  const compare=btn('compare')
  const file=$<HTMLInputElement>('#file'),seed=$<HTMLInputElement>('#seed'),amount=$<HTMLInputElement>('#amount')
  const library=models?modelEditor(models,$('.external'),$('.shelfList')):undefined
  const inputModel=$<HTMLInputElement>('#body-file')
  let transfer=0
  const previous=document.activeElement as HTMLElement|null
  document.body.append(host)
  let timer=0,destroyed=false
  function say(msg:string,lasting=false){
    clearTimeout(timer);live.textContent=msg
    if(!lasting)timer=window.setTimeout(()=>live.textContent='',2360)
  }
  function error(e:unknown){say(e instanceof Error?e.message:'无法完成这次操作')}
  const angle=(d:number)=>{
    for(const [,x] of angles)active('angle-'+x,Math.abs(x)===Math.abs(d)&&(!x||x===180||x===d))
  }
  let stage:ReturnType<typeof studio>
  try{stage=studio(canvas,o.player,o.cage,angle,reason=>say(reason,true),models,library?.state,o.steps)}
  catch(e){host.remove();throw e}
  const take=$('.take'),seek=$<HTMLInputElement>('#seek')
  stage.monitor((i,playing,side,lines)=>{
    lab?.info()
    if(seek.valueAsNumber!==i)seek.value=String(i)
    const phase=$('#phase'),text=phaseLabel(stage.view.motion,i)+' '+String(i+1).padStart(3,'0')
    if(phase.textContent!==text)phase.textContent=text
    const play=btn('clip-play'),label=playing?'暂停':'播放'
    if(play.textContent!==label)play.textContent=label
    const flip=btn('clip-flip'),direction=side<0?'左侧':'右侧'
    if(flip.textContent!==direction)flip.textContent=direction
    if(btn('clip-bones').getAttribute('aria-pressed')!==String(lines))active('clip-bones',lines)
  })
  motion.value=stage.view.motion
  for(const row of o.roster)actors.add(new Option(row.name,row.id))
  let tab=0,pane=0,controls:ReturnType<typeof panel>,mode:VariationMode='face'
  let sheet='',trial:Portrait|undefined,comparing=false
  const paneIndex=tabs.map(()=>0)
  const filters=new Map<string,{gender:Gender,pins:Set<Pin>,next:number}>()
  function filter(){
    const id=s.row().id
    if(!filters.has(id))filters.set(id,{gender:genderOf(s.p),pins:new Set(),next:-1})
    return filters.get(id)!
  }
  function matchGender(){
    const f=filter()
    if(f.gender!=='any')f.gender=genderOf(s.p)
  }
  function lockBar(){
    const f=filter()
    genderOptions.forEach(g=>active('gender-'+g,f.gender===g))
    locks.forEach(k=>active('pin-'+k,f.pins.has(k)))
    active('pins',!!f.pins.size)
    btn('pins').title=f.pins.size?'保留'+[...f.pins].map(k=>keep[k]).join('、'):'锁定随机项目'
    btn('unpin').disabled=!f.pins.size
    btn('roll').disabled=f.pins.size===locks.length
    btn('mode-cast').disabled=btn('roll').disabled
  }
  function variant(n:number,m:VariationMode,v:number){
    const f=filter()
    return portraitVariation(s.p,n,m,v,{gender:f.gender,locks:[...f.pins]},s.row().outfit)
  }
  function roll(){
    const f=filter()
    if(f.pins.size===locks.length||s.p.model!=='atelier')return
    if(f.next<0||f.next>=2147483647)f.next=12*Math.floor(Math.random()*170000000)
    const n=f.next++
    seed.value=String(n)
    s.set(variant(n,'cast',1))
    stage.set({hair:true,clay:false})
    toolbar()
    redraw()
  }
  const draft=()=>comparing?s.saved:trial??s.p
  const view=stage.view
  let lab=o.steps?.length?movementControls(root,stage,o.steps,toolbar):undefined
  const pivot=motion.querySelector<HTMLOptionElement>('option[value=pivot]')
  if(pivot&&!lab)pivot.hidden=pivot.disabled=true
  let loading:Promise<ReturnType<typeof movementControls>>|undefined
  async function openMotion(){
    if(!lab){
      if(!o.loadSteps||destroyed)throw Error('这里没有可供预览的动作库')
      const key=btn('lab-open')
      const text=key.querySelector('span')!
      key.disabled=true;key.setAttribute('aria-busy','true')
      const pending=window.setTimeout(()=>{text.textContent='载入中'},180)
      try{
        lab=await (loading??=o.loadSteps().then(sets=>{
          if(destroyed)throw Error('工坊已关闭')
          stage.installSteps(sets)
          if(pivot)pivot.hidden=pivot.disabled=false
          return movementControls(root,stage,sets,toolbar)
        }))
      }finally{
        clearTimeout(pending);text.textContent='动作'
        loading=undefined
        key.disabled=false;key.removeAttribute('aria-busy')
      }
    }
    if(destroyed)throw Error('工坊已关闭')
    if(!lab.active)lab.open()
    return lab.api
  }
  let lastId=''
  function toolbar(){
    frames.forEach((v,i)=>active('view-'+i,view.framing===v))
    active('clay',view.clay);active('bare',!view.hair);active('spin',view.spin);active('light',!!view.light)
    scene.dataset.light=view.clay?'clay':view.light?'cool':'warm'
    scene.dataset.frame=view.framing
    motion.value=view.motion
    take.hidden=!timed(view.motion)
    btn('clip-flip').hidden=view.motion!=='driver'&&view.motion!=='bike'&&view.motion!=='pivot'
    btn('clip-flip').setAttribute('aria-label',view.motion==='pivot'?'切换起转方向':'切换上车方向')
    lab?.sync()
    $('.act span').textContent=motion.selectedOptions[0].text
  }
  function historyButtons(){
    btn('undo').disabled=!s.canUndo();btn('redo').disabled=!s.canRedo()
  }
  function options(){
    const changed=s.changed()
    if(!changed&&!trial)comparing=false
    active('compare',comparing)
    compare.disabled=!changed&&!trial
    const p=draft()
    stage.fit(p,s.row().outfit)
    $('#stature').textContent=p.height+' cm'
    controls.sync(p)
    lockBar()
    const external=!!models&&s.p.model!=='atelier'
    $('.edit').toggleAttribute('data-external',external)
    btn('clay').disabled=btn('bare').disabled=external
    library?.sync(s.p)
    historyButtons()
    btn('apply').disabled=!changed
    $('.state').textContent=comparing?'应用前':trial?'随机预览':''
    $('.who').dataset.dirty=changed?'yes':'no'
  }
  function alignProportions(){
    if(controls.section!=='比例')return
    const scroll=$('.sliderwall')
    scroll.scrollTop=view.framing==='neck'?scroll.scrollHeight:0
  }
  function redraw(reset=false){
    if(lastId!==s.row().id){
      actors.selectedIndex=s.index;lastId=s.row().id
      $('.who b').textContent=s.row().name
      const pad=(n:number)=>String(n).padStart(2,'0')
      $('#ordinal').textContent=pad(s.index+1)+' / '+pad(o.roster.length)
    }
    tabs.forEach((_,i)=>active('tab-'+i,i===tab))
    btn('reset').hidden=tabs[tab].panes[pane][0]==='精选'
    $('.pills').innerHTML=tabs[tab].panes.map(([name],i)=>button('group-'+i,name,name)).join('')
    tabs[tab].panes.forEach((_,i)=>active('group-'+i,i===pane))
    const scroll=$('.sliderwall')
    const top=reset?0:scroll.scrollTop
    controls=panel($('.sliders'),stage,tab,pane,s.p)
    scroll.scrollTop=top
    if(reset)alignProportions()
    toolbar();options()
  }
  function section(t:number,i=paneIndex[t]){
    s.end()
    const before=tab
    tab=t;pane=paneIndex[t]=i
    // Keep a close inspection at the same angle across body and outfit panes.
    const inspect=tab===4&&view.framing==='neck'
    if(tab===4&&!inspect)stage.set({framing:i===1?'bust':'whole'})
    else if(tab!==4&&(before===4||view.framing==='whole'||view.framing==='neck'))stage.set({framing:'face'})
    if(tab===1)stage.detail(i)
    else if(before===1&&view.framing==='face')stage.set({framing:'face'})
    if(tab===3)stage.set({hair:true,clay:false})
    if(tab===2)stage.set({clay:false})
    if(!inspect){
      if(tab===4&&i===1)stage.face(-150)
      else if(tab===4||before===4)stage.face(-12)
    }
    redraw(true)
  }
  function pick(i:number){
    // A random preview is a complete portrait owned by the current actor.
    comparing=false;dismiss()
    s.swap(i);redraw(true)
  }
  function dismiss(){
    if(trial){trial=undefined;options()}
    if(sheet)$('#'+sheet).hidden=true
    sheet='';$('.edit').removeAttribute('data-open')
  }
  function show(id:string){
    if(sheet===id){dismiss();return}
    dismiss();sheet=id
    $('.edit').dataset.open=id
    $('#'+id).hidden=false
    if(id==='models')library?.choices(s.p)
    if(id==='vary'){
      mode=({下颌:'jaw',嘴唇:'mouth',眼睛:'eye',眼神:'iris',眉毛:'brow',鼻子:'nose',耳朵:'ears',衣装:'attire',精选:'face'} as Record<string,VariationMode>)[controls.section]??tabs[tab].mode
      generate(true)
    }
  }
  function generate(newSeed=false){
    if(newSeed)seed.value=String(Math.floor(Math.random()*90000+10000))
    const number=seed.valueAsNumber
    if(!seed.validity.valid||!Number.isSafeInteger(number)){
      trial=undefined;btn('take').disabled=true;options();return
    }
    const value=+amount.value/100
    paintRange(amount);amount.nextElementSibling!.textContent=amount.value+'%'
    variationModes.forEach(m=>active('mode-'+m,mode===m))
    trial=variant(number,mode,value)
    btn('take').disabled=equal(trial,s.p)
    options()
  }
  function close(){
    if(sheet)dismiss()
    else if(o.onClose){if(s.pending())show('quit');else o.onClose()}
  }
  function selectBody(id:string){
    if(!models)return
    transfer++
    dismiss()
    s.set({model:id})
    stage.set({framing:'whole',hair:true,clay:false})
    stage.face(-10)
    redraw()
  }
  async function importBody(files:File[]){
    if(!models||!files.length)return
    const seq=++transfer,row=s.row().id
    try{
      say('正在检查模型',true)
      const item=await models.add(files[0],files.slice(1))
      if(destroyed||seq!==transfer)return
      if(row!==s.row().id){say('已存入模型库');return}
      selectBody(item.id)
      say(item.stored?'已载入草稿': '本次可用，未写入本机存储')
    }catch(e){
      if(!destroyed&&seq===transfer)error(e)
    }
  }
  function download(data:Blob,name:string){
    const link=document.createElement('a')
    const url=URL.createObjectURL(data)
    link.href=url;link.download=name;link.click()
    window.setTimeout(()=>URL.revokeObjectURL(url),5000)
  }
  function change(cmd:string){
    const cut=cmd.indexOf('-')
    const key=cut<0?cmd:cmd.slice(0,cut),value=cmd.slice(cut+1)
    s.end()
    switch(key){
      case 'lab':
        if(value==='prev'||value==='next'){pick(s.index+(value==='prev'?-1:1));return}
        if(sheet)dismiss()
        if(value==='open'){
          void openMotion().catch(()=>{if(!destroyed)say('动作暂时没有加载好，请再试一次')})
        }else lab?.command(key,value)
        return
      case 'move':case 'source':case 'rate':lab?.command(key,value);return
      case 'clip':
        if(value==='play'||value==='previous'||value==='next'||value==='flip'||value==='bones')stage.playback(value)
        return
      case 'undo':case 'redo':
        if(key==='undo')s.undo();else s.redo()
        matchGender()
        redraw();return
      case 'exit':close();return
      case 'dismiss':case 'done':case 'revert':dismiss();return
      case 'gender':{
        const f=filter(),g=value as Gender
        if(f.gender!==g)f.next=-1
        f.gender=g
        if(g!=='any'&&g!==genderOf(s.p)){
          const model=lookbook.find(e=>e.gender===g)!.model
          if(!f.pins.size)s.set(model)
          else{
            s.set(variant(1187,'cast',1))
            if(f.pins.has('face')||f.pins.has('body'))say('已保留锁定的造型部分')
          }
          stage.set({hair:true,clay:false});redraw()
        }else lockBar()
        return
      }
      case 'preset':{
        const chosen=lookbook.find(e=>e.id===value)!
        filter().gender=chosen.gender
        s.set({...chosen.model})
        stage.set({hair:true,clay:false});redraw();return
      }
      case 'pins':show('pins');return
      case 'pin':{
        const pins=filter().pins,k=value as Pin
        if(!pins.delete(k))pins.add(k)
        lockBar();return
      }
      case 'unpin':filter().pins.clear();lockBar();return
      case 'roll':roll();return
      case 'leave':o.onClose?.();return
      case 'previous':pick(s.index-1);return
      case 'next':pick(s.index+1);return
      case 'tab':section(+value);return
      case 'group':section(tab,+value);return
      case 'shelf':case 'models':show('models');return
      case 'asset':selectBody(value);return
      case 'builtin':selectBody('atelier');return
      case 'loadbody':inputModel.value='';inputModel.click();return
      case 'writebody':{
        const id=s.p.model
        if(models)void models.bytes(id).then(bytes=>{
          if(!destroyed)download(new Blob([bytes],{type:'model/gltf-binary'}),id+'.glb')
        }).catch(error)
        return
      }
      case 'more':show('files');return
      case 'help':$('.help').hidden=!$('.help').hidden;return
      case 'vary':show('vary');return
      case 'mode':mode=value as VariationMode;generate();return
      case 'again':generate(true);return
      case 'take':if(trial)s.set(trial);dismiss();redraw();return
      case 'original':dismiss();s.original();matchGender();redraw();return
      case 'reset':{
        const keys:(keyof Portrait)[]=[...controls.axes]
        if(controls.section==='轮廓')keys.push('look')
        if(controls.section==='衣装')keys.push('attire')
        if(controls.section==='发型')keys.push('style')
        if(controls.section==='发色'||controls.section==='发型')keys.push('hairColor','dye')
        if(controls.section==='发色')keys.push('tipColor','browColor')
        if(controls.section==='眼神')keys.push('irisColor')
        if(controls.section==='嘴唇')keys.push('lipColor')
        if(controls.section==='眉毛')keys.push('browColor')
        s.restore(keys)
        if(controls.section==='轮廓')matchGender()
        redraw();return
      }
      case 'wear':s.set({attire:value as Portrait['attire']});break
      case 'frame':s.set({bodyFrame:+value*.5});break
      case 'look':s.base(looks.find(a=>a===value)!);matchGender();break
      case 'style':s.set(controls.choice[+value][1]);break
      case 'cut':s.set({style:value as Portrait['style']});break
      case 'dye':s.set({dye:dyes.find(a=>a===value)!,hairColor:'auto'});redraw();return
      case 'ink':s.set({irisColor:irises[+value][1]});break
      case 'tone':{const [,tone,warmth]=skinSamples[+value];s.set({tone,warmth});break}
      case 'clear':s.set(controls.section==='红斑'?{patch:0}:{mole:0});break
      case 'default':s.set({[value]:'auto'});break
      case 'view':{
        stage.set({framing:frames[+value] as Framing})
        alignProportions()
        toolbar();return
      }
      case 'angle':stage.face(+value);toolbar();return
      case 'bare':stage.set({hair:!view.hair});toolbar();return
      case 'clay':stage.set({clay:!view.clay});toolbar();return
      case 'spin':stage.set({spin:!view.spin});toolbar();return
      case 'light':stage.set({clay:false,light:view.light?0:1});toolbar();return
      case 'apply':s.apply();say(s.row().name+'的造型已应用');break
      case 'compare':return
      case 'save':{
        download(new Blob([s.export()],{type:'application/json'}),s.row().id+'.portrait.json')
        dismiss();return
      }
      case 'open':file.value='';file.click();return
    }
    options()
  }
  root.addEventListener('click',event=>{
    const target=event.target as HTMLElement
    if(sheet&&!target.closest('.sheet')&&!target.closest('.scene')&&!target.closest('[data-cmd=more],[data-cmd=vary],[data-cmd=pins],[data-cmd=shelf]')){
      dismiss();return
    }
    const command=target.closest<HTMLButtonElement>('[data-cmd]')?.dataset.cmd
    if(!command)return
    try{change(command)}catch(e){error(e)}
  })
  root.addEventListener('dblclick',event=>{
    const target=event.target as HTMLElement
    const slider=target.closest('.axis > span')?.parentElement?.querySelector<HTMLInputElement>('[data-axis]')
    if(slider){s.restore([slider.dataset.axis as Axis]);options()}
    if(target===canvas){stage.set({framing:view.framing});stage.face(0);toolbar()}
  })
  root.addEventListener('input',event=>{
    const input=event.target as HTMLInputElement
    if(input===seek){stage.seek(input.valueAsNumber);return}
    if(input===seed||input===amount){generate();return}
    const k=input.dataset.axis as Axis,ink=input.dataset.color as ColorSlot
    if(!k&&!ink)return
    try{
      if(k)s.assign(k,input.valueAsNumber)
      if(ink){
        const value=input.value as `#${string}`
        const tint=ink==='tipColor'&&!s.p.tint?{tint:.67}:{}
        s.set({[ink]:value,...tint},true)
      }
      options()
    }catch(e){error(e)}
  })
  if(models)for(const event of ['dragover','drop'] as const)host.addEventListener(event,e=>{
    if(!e.dataTransfer?.types.includes('Files'))return
    e.preventDefault();e.stopPropagation()
    if(event==='drop')void importBody(Array.from(e.dataTransfer.files))
  })
  root.addEventListener('change',async event=>{
    const input=event.target
    s.end()
    if(input===actors)pick(actors.selectedIndex)
    else if(input instanceof HTMLInputElement&&input.dataset.axis)historyButtons()
    else if(input===motion){
      stage.set({motion:motion.value as Motion})
      if(view.framing==='neck')alignProportions()
      toolbar()
    }
    else if(input===inputModel)await importBody(Array.from(inputModel.files??[]))
    else if(input===file){
      const f=file.files?.[0],actor=s.row()
      if(!f)return
      try{
        if(f.size>32768)throw Error('文件过大，请选择导出的造型 JSON')
        const text=await f.text()
        if(destroyed||actor!==s.row())return
        s.import(text);filter().gender=genderOf(s.p);dismiss();redraw();say('已载入草稿')
      }catch(e){dismiss();error(e)}
    }else if((input as HTMLElement)?.dataset?.color)redraw()
  })
  const release=()=>{if(comparing){comparing=false;options()}}
  compare.onpointerdown=e=>{
    if(compare.disabled||e.button!==0)return
    compare.setPointerCapture(e.pointerId);comparing=true;options()
  }
  compare.onpointerup=compare.onpointercancel=compare.onlostpointercapture=release
  compare.onkeydown=e=>{
    if(!e.repeat&&(e.code==='Space'||e.key==='Enter')){e.preventDefault();comparing=true;options()}
  }
  compare.onkeyup=e=>{if(e.code==='Space'||e.key==='Enter')release()}
  compare.onblur=release
  window.addEventListener('blur',release,{signal})
  const keydown=(e:KeyboardEvent)=>{
    if(e.isComposing||e.defaultPrevented)return
    const element=root.activeElement?.tagName
    if(e.key==='Escape'&&!e.repeat){
      e.preventDefault();e.stopPropagation()
      if(lab?.active){lab.close();btn('lab-open').focus();return}
      if(!sheet&&(root.activeElement===canvas||!root.activeElement))btn('more').focus()
      else close()
      return
    }
    if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'&&
      (element!=='INPUT'&&element!=='SELECT'||root.activeElement?.matches('input[data-axis]'))){
      e.preventDefault()
      if(!sheet)try{change(e.shiftKey?'redo':'undo')}catch(err){error(err)}
      return
    }
    if(element==='INPUT'||element==='SELECT')return
    if(lab?.active&&(element==='CANVAS'||!root.activeElement)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      const cmd=({Space:'play',Comma:'previous',Period:'next'} as Record<string,string>)[e.code]
      if(cmd){e.preventDefault();if(cmd!=='play'||!e.repeat)change('clip-'+cmd);return}
    }
    if(!sheet&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.code==='Tab'&&(root.activeElement===canvas||!root.activeElement)){
      e.preventDefault();e.stopPropagation()
      if(e.repeat)return
      if(models?.entries.length||s.p.model!=='atelier')selectBody(nextSkin(s.p.model,models?.entries??[],e.shiftKey))
      else{
        const index=campusKits.findIndex(k=>k===s.p.attire)
        s.set({attire:campusKits[(Math.max(index,e.shiftKey?0:-1)+campusKits.length+(e.shiftKey?-1:1))%campusKits.length]})
        if(view.framing!=='neck')stage.set({framing:'whole'})
        redraw()
      }
      return
    }
    if(!sheet&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.code==='KeyR'&&!e.repeat){
      e.preventDefault();change('roll');return
    }
    if(root.activeElement===canvas&&e.key.startsWith('Arrow')){
      e.preventDefault();stage.orbit(e.key==='ArrowRight'?.05:e.key==='ArrowLeft'?-.05:0,e.key==='ArrowDown'?-.04:e.key==='ArrowUp'?.04:0);toolbar()
    }
  }
  window.addEventListener('keydown',keydown,{signal,capture:true})
  const fingers=new Map<number,{x:number,y:number}>()
  const span=()=>{
    if(fingers.size!==2)return 0
    const [a,b]=Array.from(fingers.values())
    return Math.hypot(a.x-b.x,a.y-b.y)
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0)return
    if(sheet==='files')dismiss()
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    canvas.classList.add('grabbing')
  }
  canvas.onpointermove=e=>{
    const f=fingers.get(e.pointerId)
    if(!f)return
    const d=span(),dx=e.clientX-f.x,dy=e.clientY-f.y
    f.x=e.clientX;f.y=e.clientY
    if(fingers.size===2){
      stage.scale(Math.max(1,d)/Math.max(1,span()))
      stage.orbit(0,dy/(2*canvas.clientHeight),true)
    }else if(fingers.size===1)stage.orbit(-dx/Math.min(640,canvas.clientWidth),dy/canvas.clientHeight,e.shiftKey)
    toolbar()
  }
  canvas.onpointercancel=canvas.onpointerup=canvas.onlostpointercapture=e=>{
    fingers.delete(e.pointerId);if(!fingers.size)canvas.classList.remove('grabbing')
  }
  canvas.addEventListener('wheel',e=>{e.preventDefault();stage.scale(Math.exp(Math.min(.22,Math.max(-.22,e.deltaY*.0014))))},{passive:false})
  const prevent=(e:Event)=>e.stopPropagation()
  for(const type of ['keydown','keyup','pointerdown','pointerup','pointermove','touchstart','touchend','wheel','click'])
    root.addEventListener(type,prevent)
  if(o.neckDetail){
    stage.set({framing:'neck',motion:'pose'})
    section(4,0);stage.face(90)
  }else if(o.fullBody){section(4);stage.face(0)}
  else redraw(true)
  // The phone becomes inert behind the editor. Give the embedded panel
  // real focus so Escape immediately returns to the closet. Entering the
  // preview still reserves Escape for returning to its editing controls.
  if(o.onClose)btn('exit').focus({preventScroll:true})
  if(o.movement)lab?.open()
  return {openMotion,get motion(){return lab?.api},refresh(profile:Settings['roster'][number]){
    if(destroyed)return
    const {active,conflict}=s.refresh(profile)
    if(active){
      if(sheet==='vary')generate()
      redraw()
    }
    if(conflict)say(profile.name+' 的同一项已更新，保留了你的草稿，可按住对比')
  },select(id:string){
    if(destroyed)return
    const row=o.roster.findIndex(person=>person.id===id)
    if(row>=0&&row!==s.index)pick(row)
  },dispose(){
    if(destroyed)return
    destroyed=true;abort.abort();clearTimeout(timer);host.remove();stage.dispose()
    previous?.focus({preventScroll:true})
  }}
}
