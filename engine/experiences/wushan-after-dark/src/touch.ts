import {fieldActions} from './touchLabels'
type Pair=[string,string]
type State={phase:string,choosing:boolean,riding:boolean,transition:boolean,shiver:boolean,site:string,prompt:string,watch?:any,patrol?:any}
const keys:Pair[]=Array.from('1234567890',n=>[n,n])
keys.push(['backspace','退格'])

// The campus HUD owns the original stick and its pointer capture. Move that
// same node outside the hidden campus overlay. Canvas swipes stay in Controls.
export function nightTouch(input,hud,ui,read:()=>State,dispatch:(id:string)=>void){
 const root=document.createElement('aside')
 root.id='night-touch'
 root.className='touch'
 root.setAttribute('aria-label','夜班触控')
 root.innerHTML='<div class="tools"></div><div class="hands"><div class="choices"></div><div class="actions"></div></div>'
 const tools=root.querySelector('.tools'),choices=root.querySelector('.choices'),actions=root.querySelector('.actions')
 const stick=document.getElementById('stick')
 const hands=root.querySelector('.hands')!,tip=ui.el.querySelector('.tip')
 // Measure only when the touch deck actually changes. Chinese labels,
 // font scaling and the second row can all change the available width.
 const resize=new ResizeObserver(entries=>{
   for(const entry of entries){
     const box=entry.borderBoxSize[0]
     const size=entry.target===hands?box.inlineSize:box.blockSize
     ui.el.style.setProperty(entry.target===hands?'--action-area':'--prompt-height',Math.ceil(size)+'px')
   }
 })
 let active=false,signature='',brake=-1,lastTap=-Infinity
 let menuTouch:{id:number,x:number,y:number,button:HTMLButtonElement}|undefined
 const down=new Map<number,HTMLButtonElement>()
 function attach(){
   if(active||!stick)return
   active=true
   document.body.classList.add('night-mobile')
   stick.setAttribute('aria-label','移动与驾驶摇杆')
   root.append(stick);document.body.append(root)
   resize.observe(hands);resize.observe(tip)
   ui.relabel()
   refresh()
 }
 function release(){
   if(!active)return
   menuTouch=undefined
   if(brake!==-1)input.braking=false
   brake=-1
   for(const button of down.values())button.classList.remove('held')
   down.clear()
   hud.releaseTouch?.()
 }
 function reset(){
   if(!active)return
   release();signature='';root.hidden=true
 }
 function act(id:string){
   if(!active||root.hidden||hud.paused||document.hidden)return
   dispatch(id)
   refresh()
 }
 // A second thumb does not produce a compatibility click on touch screens.
 // Resolve its tap by pointer id, cancelling if it slid off the control.
 root.addEventListener('pointerdown',e=>{
   const b=(e.target as Element).closest('button')
   if(!b||e.button!==0||hud.paused||Array.from(down.values()).includes(b))return
   e.preventDefault()
   b.setPointerCapture(e.pointerId)
   down.set(e.pointerId,b);b.classList.add('held')
   if(b.dataset.action==='brake'){brake=e.pointerId;input.braking=true}
 })
 function up(e:PointerEvent){
   // One gesture can reveal a choice directly underneath the finger.
   // Its compatibility click must never answer the newly opened menu.
   if(active&&e.type==='pointerup'&&e.pointerType==='touch')lastTap=performance.now()
   const b=down.get(e.pointerId)
   if(!b)return
   down.delete(e.pointerId);b.classList.remove('held')
   if(brake===e.pointerId){brake=-1;input.braking=false;return}
   if(e.type!=='pointerup'||!b.isConnected||!b.dataset.action)return
   const r=b.getBoundingClientRect()
   if(e.clientX>=r.left-6&&e.clientX<=r.right+6&&e.clientY>=r.top-6&&e.clientY<=r.bottom+6)act(b.dataset.action)
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,up,true)
 root.addEventListener('click',e=>{
   e.preventDefault()
   const id=(e.target as Element).closest('button')?.dataset.action
   if(e.detail===0&&id&&id!=='brake')act(id)
 })
 root.addEventListener('contextmenu',e=>e.preventDefault())
 // Releasing the stick just after a chapter ends can suppress the next
 // compatibility click. Accept a stationary tap on the original button,
 // leave pan-y to the browser, and consume the follow-up click only once.
 ui.el.addEventListener('pointerdown',(e:PointerEvent)=>{
   if(e.pointerType!=='touch'||!active)return
   const button=(e.target as Element).closest('button')
   if(!e.isPrimary&&!button?.classList.contains('journey'))return
   if(button)menuTouch={id:e.pointerId,x:e.clientX,y:e.clientY,button}
 })
 const cancelMenu=(e:PointerEvent)=>{
   if(e.pointerId===menuTouch?.id)menuTouch=undefined
 }
 ui.el.addEventListener('pointercancel',cancelMenu)
 ui.el.addEventListener('pointermove',(e:PointerEvent)=>{
   const m=menuTouch
   if(m&&m.id===e.pointerId&&Math.hypot(e.clientX-m.x,e.clientY-m.y)>12)cancelMenu(e)
 })
 ui.el.addEventListener('pointerup',(e:PointerEvent)=>{
   if(e.pointerType!=='touch'||!active)return
   const m=menuTouch
   if(!m||m.id!==e.pointerId)return
   menuTouch=undefined
   if(!m.button.isConnected||Math.hypot(e.clientX-m.x,e.clientY-m.y)>12||hud.paused)return
   const id=m.button.dataset.key
   if(id){e.preventDefault();dispatch(id);refresh()}
 })
 window.addEventListener('blur',release)
 window.addEventListener('resize',release)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)release()})
 function group(container:Element,commands:Pair[]){
   const hash=commands.map(a=>a.join(':')).join('|')
   if(container.getAttribute('data-items')===hash)return
   container.setAttribute('data-items',hash)
   // Crossing the bridge changes the neighbouring action. Keep each
   // unchanged button connected so a held brake retains pointer capture.
   commands.forEach(([id,text],i)=>{
     const old=container.children[i] as HTMLButtonElement|undefined
     if(old?.dataset.action===id&&old.dataset.label===text)return
     const button=document.createElement('button')
     button.type='button';button.dataset.action=id;button.dataset.label=text
     if(/^\d$/.test(id)&&text!==id){
       const mark=document.createElement('small');mark.textContent=id;button.append(mark)
     }
     button.append(text)
     if(old)old.replaceWith(button)
     else container.append(button)
   })
   while(container.childElementCount>commands.length)container.lastElementChild!.remove()
 }
 function refresh(){
   if(!active)return
   if(hud.paused||document.hidden){if(!root.hidden)reset();return}
   const {phase:p,choosing,riding,transition,shiver,watch,patrol,site,prompt}=read()
   const id=[p,+choosing,+riding,+transition,+shiver,site,p==='field'?prompt:'',watch?.turn,watch?.prior,watch?.camera,patrol?.place,patrol?.index,patrol?.mode].join('|')
   if(signature===id)return
   signature=id
   let top:Pair[]=[],choose:Pair[]=[],main:Pair[]=[],move=false,pad=false
   const help:Pair[]=[['r','守则'],['g','提示']]
   if(p==='watch'){
     top=help
     if(watch.turn===3){pad=true;choose=keys}
     else{
       choose=[['1','机位'],['2','机位'],['3','机位']]
       main=[['q',watch.prior?'看实况':'看上轮'],['e','上报']]
     }
   }else if(p==='field'){
     const set=fieldActions(site,prompt)
     move=true;top=help;choose=set.choices
     main=[['t',set.aim],...set.primary.slice().reverse()]
   }else if(p==='patrol'){
     move=true;top=help
     const {mode,place,index}=patrol
     if(mode==='walk')main.push(['t','转向'])
     if(place==='supper'&&index===2)main.push(['q','回头'])
     if(mode!=='red'&&mode!=='knock3')main.push(['e',mode==='bell'?'取票':mode==='knock'?'应声':index===2&&['twelve','thirteen'].includes(place)?'听门外':'查看'])
   }else if(p==='fight'){
     move=true;main=[['k','踢击'],['j','出拳']]
   }else if(p==='steal')main=[['e','拉下车']]
   else if(p==='walk'){move=true;main=[['t','转向后轮']]}
   else if(choosing)top=help
   else if(p==='stop')top=[['r','线路簿']]
   else if((p==='start'||p==='return'||p==='drive')&&!transition){
     move=true
     if(!riding)main=[['t','转向车门'],['f','上车']]
     else{
       top=[['r','线路簿'],['c','视角']]
       if(p==='start')main=[['w','起步']]
       else main=[shiver?['q','回头']:['f','下车'],['brake','刹车']]
     }
   }
   if(!move&&root.hasAttribute('data-move'))release()
   root.toggleAttribute('data-move',move)
   root.toggleAttribute('data-pad',pad)
   root.dataset.phase=p
   root.hidden=!(move||top.length||choose.length||main.length)
   group(tools,top);group(choices,choose);group(actions,main)
   if(p==='watch'&&!pad)Array.from(choices.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===watch.camera)))
 }
 window.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')lastTap=-Infinity},true)
 if(matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0&&!matchMedia('(hover:hover)').matches)attach()
 else window.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')attach()},{capture:true})
 return {refresh,reset,allowClick(e:MouseEvent){
   return e.detail===0||performance.now()-lastTap>650
 },before(){
   if(!active||hud.paused||root.hidden)return
   if(brake!==-1)input.braking=true
   if(root.dataset.phase==='start'&&Math.abs(input.joystick.y)>.22)act('w')
 }}
}
