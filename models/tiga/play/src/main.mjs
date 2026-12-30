import {forms} from './forms.mjs'
import {targets} from './targets.mjs'
import {people as residentTargets} from './people.mjs'
import {flashVeil} from './flashVeil.mjs'
import {castLights} from './castLights.mjs'
import {combat} from './combat.mjs'
import {awakening} from './awakening.mjs'
import {lifetime} from './lifetime.mjs'
import {firstPerson} from './eyes.mjs'
import {contact} from './contact.mjs'
import {gesture} from './gesture.mjs'
import {makeTiga} from './tiga.mjs'
import {suit} from './suit.mjs'
import {makeLens} from './lens.mjs'
import {panel} from './panel.mjs'
import {physics} from './physics.mjs'
import {beacon} from './beacon.mjs'
import {fieldShadow} from './fieldShadow.mjs'
import {motionSound} from './motionSound.mjs'
import {actionSound} from './actionSound.mjs'
import {strike} from './strike.mjs'
import {effects} from './effects.mjs'

const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
function ease(v){const x=clamp(v);return x*x*(3-2*x)}
const mix=(a,b,t)=>a+(b-a)*t
export async function mount({T,R,w,view,GLTFLoader,DT}){
 const ph=w.physics,scene=view.scene, V=T.Vector3
 for(let i=0;i<12;i++)w.step()
 const start=[...w.actor.p],stand=[start[0]+.65,start[1]-.01,start[2]-.98]
 const [{scene:multi},{scene:tank}]=await Promise.all([
   new GLTFLoader().loadAsync(new URL('./tiga.glb',import.meta.url).href),
   new GLTFLoader().loadAsync(new URL('./target-m1.glb',import.meta.url).href)
 ])
 const fx=effects(T,scene),lens=makeLens(T),rig=makeTiga(T,multi)
 const lighting=suit(T,multi)
 const eyeMount=firstPerson(T,rig),life=lifetime()
 let arrive=0
 scene.add(lens.root,rig.root)
 const foley=motionSound(cue)
 const motor=physics({T,R,w,view},rig,start,(at,strength,kind,foot,speed)=>{
   fx.hit(at,strength)
   foley.impact(s,kind,strength,foot,speed)
 }),s=motor.s
 const shadowFx=fieldShadow(T,view,rig,start)
 const awaken=awakening(T,scene)
 const beaconFx=beacon(T,scene,stand)
 let form='multi',destination='multi'
 let pending=false,time=0,giant=false,held=false,take=0,dir=0,blend=0,eye=false,zoom=1,yaw=0,pitch=0,
     toast='',until=0,lastMove='',debounce=0,balance=0,mute=false
 const audio=await actionSound().catch(e=>{console.warn('音效载入失败',e);return {play(){},stop(){},unlock(){}}})
 let starting=true,landingY=0,fromY=0
 function cue(name,level=1,rate=1,pan=0){
   if(starting)return
   if(!mute)audio.play(name,level,rate,pan)
 }
 const vehicles=targets({T,R,w,view,tank})
 const people=residentTargets({T,w,view,ph,motor})
 const battle=combat({T,view,motor,vehicles,people,ph,fx,sound:cue,rig})
 const beam=strike({T,view,rig,motor,eyeMount,sound:cue,combat:battle})
 const emitLight=castLights(T,scene,rig),veilFX=flashVeil(T,scene)
 const ui=panel(T,makeLens(T),command)
 const shifting=()=>giant&&s.shiftTime<1.48
 const types={multi:'复合型',sky:'空中型',power:'强力型'}
 const keys=new Set()
 function say(text,life=2.3){toast=text;until=time+life}
 const close=()=>Math.hypot(...w.actor.p.map((v,i)=>v-stand[i]))<1.92
 function move(f,r,fast){
   const key=[f,r,fast,yaw,eye].join()
   if(key===lastMove)return
   lastMove=key
   w.request({type:'look',yaw,pitch:-.05})
   const scale=(fast?1:.5)/Math.max(1,Math.hypot(f,r))
   w.request({type:'move',forward:f*scale,right:r*scale,sprint:fast,brake:false,orient:'travel'})
 }
 function visit(p,angle){
   ph.ensure(p)
   if(!ph.canStand(p))return false
   const ev=w.run({type:'visit',p,yaw:angle,pitch:-.08})
   lastMove=''
   return ev.some(e=>e.type==='actor.travelled')
 }
 let liftKey=''
 const canLift=()=>giant&&s.air&&s.jumpStage===2&&!!s.priorLaunch&&!s.flying&&!s.dive
 // Find a human-sized landing below the giant. In mid-air the giant
 // descends while shrinking. Keep the last valid student position as fallback.
 function revert(forced){
   if(!forced&&(s.air||Math.hypot(s.vx,s.vz)>.5)){say('请先停稳，再解除变身');return}
   let placed=visit([s.x,s.floor+.018,s.z],yaw)
   if(!placed&&!forced){say('落脚处受阻，请换个位置');return}
   if(!placed){
     for(const r of [.65,1.3,2.5,4.5,7.5]){
       for(let j=0;j<12&&!placed;j++){
         const a=j*Math.PI/6,x=s.x+Math.cos(a)*r,z=s.z+Math.sin(a)*r
         const ground=ph.support([x,s.floor,z],.9,2.5,['player'])
         if(ground&&Number.isFinite(ground.y))placed=visit([x,ground.y+.018,z],yaw)
       }
       if(placed)break
     }
     if(!placed)visit([...start],yaw)
   }
   beam.clear();audio.stop();foley.reset();life.hush()
   cue('revert')
   people.reset();fromY=s.y;landingY=w.actor.p[1]
   s.vx=s.vy=s.vz=s.walk=s.crouch=0;s.air=false;s.shiftTime=1.48
   pending=false;s.flying=s.autoLand=s.dive=s.overdrive=s.edgeBrake=false;s.melee='';arrive=0;until=0;zoom=1
   keys.clear();move(0,0,false);lastMove='';dir=-1

   if(forced)say('能量耗尽 · 正在解除变身',2.02)
 }
 function change(){
   if(!held){say('靠近金色光环，按 E 拾取');return}
   if(!giant){
     if(time-take<.79){pending=true;return}
     const [x,y,z]=w.actor.p
     rig.root.scale.setScalar(1)
     if(motor.startAt(x,y,z,yaw)){say('这里空间不足，请移到空旷处');return}
     move(0,0,false);w.step()
     dir=1;cue('lift')
   }else return revert(false)
   life.reset();arrive=0
   form=destination='multi'
   keys.clear();until=0;zoom=1
 }
 const skillKeys=['slash','flash','cutter','freeze','dart','cyclone','burst']
 function command(name){
   if(name==='beamRelease')return beam.release('pointer')
   const hold=name==='beamHold'?'pointer':name==='beamKey'?'keyboard':''
   if(hold)name='beam'
   if(name==='inspect'){if(dir||beam.active||s.melee||shifting())return;keys.clear();ui.open();return}
   if(name==='wing'||name==='light'||name==='close'){cue(name==='wing'?'open':name==='close'?'close':'ignite');return}
   if(ui.isOpen())return
   if(name==='hide')return ui.hide()
   if(name==='sound'){mute=!mute;if(mute){life.hush();audio.stop()}else{life.unlock();audio.unlock()}say(mute?'已静音':'已开启音效');return}
   if(dir)return
   // Descend or dive at any time during an aerial cast or form change.
   if(giant&&(name==='drop'&&(s.air||!motor.ready())||s.flying&&(name==='jump'||name==='leap'))){
     if(s.air&&!s.dive)cue('dive')
     return motor.drop()
   }
   const high=name==='leap'||keys.has('ShiftLeft')||keys.has('ShiftRight')
   if(name==='leap')name='jump'
   if(name==='descent'){
     if(!giant)return
     if(!s.flying)return say('二段跳后再按 Shift 起飞')
     name='airControl'
   }
   if(name==='airControl'){
     if(!giant||(!s.flying&&!canLift()))return
     name='flight'
   }
   if(giant&&s.flying&&name==='flight'){return motor.toggleFlight()}
   if(shifting()||beam.active||s.melee)return
   if(giant&&(name==='punch'||name==='kick')){
     if(!motor.ready())return say('请落地后出拳或踢腿')
     arrive=until=0;s.melee=name;s.meleePhase=0
     if(eye)s.yaw=yaw
     s.vx=s.vz=0
     return
   }
   if(giant&&name==='flight'){
     arrive=until=0
     motor.toggleFlight()
     if(s.flying)cue('takeoff')
     return
   }
   if(giant&&(name==='beam'||name==='shield'||skillKeys.includes(name))){
     const kind=name==='beam'?(form==='multi'?'':form):name
     if(!beam.start(yaw,pitch,eye,kind,hold)){say(name==='beam'?'二段跳后按 Shift 起飞，或落地后释放大招':'此招需落地后使用');return}
     arrive=until=0
     if(!s.flying){keys.clear();s.vx=s.vz=0}
     return
   }
   if(name==='camera'||name==='first'||name==='third'||name==='jump'){
     arrive=0
   }
   if(life.empty&&!['camera','first','third'].includes(name))return
   if(giant&&Object.hasOwn(types,name)){
     if(name===form)return
     if(!motor.switchForm()){say('二段跳后按 Shift 起飞，或落地后切换形态');return}
     destination=name;s.shiftTarget=name;until=0;arrive=0;cue(name+'Shift')
     return
   }
   if(giant&&(name==='first'||name==='third')){
     if(eye===(name==='first'))return
     name='camera'
   }
   if(name==='camera'){
     // In flight the view also steers. Swapping views must not redirect thrust.
     if(giant&&!eye&&!s.flying)yaw=s.yaw
     eye=!eye
     if(!s.flying)pitch=eye?(giant?.476:.52):0
     return
   }
   if(name==='jump'&&giant)return motor.jump(high)
   if(name==='change'||(name==='interact'&&held))return change()
   if((name==='pick'||name==='interact')&&!held){
     if(!close()){say('请靠近金色光环');return}
     held=true;take=time;until=0;cue('pickup')
   }
 }
 const mapped={KeyT:'descent',KeyJ:'punch',KeyK:'kick',KeyL:'shield',KeyV:'beamKey',KeyC:'drop',
   KeyZ:'multi',KeyX:'sky',KeyB:'power',Tab:'camera',KeyQ:'inspect',KeyE:'pick',KeyF:'change',
   KeyH:'hide',Space:'jump',KeyM:'sound'}
 skillKeys.forEach((a,i)=>{mapped['Digit'+(i+1)]=mapped['Numpad'+(i+1)]=a})
 function unlock(){if(!mute){life.unlock();audio.unlock()}}
 addEventListener('keydown',e=>{
   if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return
   // The open viewer owns its exit keys, even when Q normally means descend.
   if(ui.isOpen()){
     if(e.code==='Escape'||e.code==='KeyQ'){e.preventDefault();command('inspect')}
     return
   }
   if(e.code==='Tab'&&document.activeElement?.matches('button,input,select'))return
   if(giant&&s.flying&&e.code==='KeyF'){e.preventDefault();keys.add('thrust');return}
   if(giant&&s.flying&&['KeyQ','KeyE'].includes(e.code)){e.preventDefault();keys.add(e.code);return}
   if(!mapped[e.code]&&!/^(Key[WASD]|ShiftLeft|ShiftRight)$/.test(e.code))return
   e.preventDefault();unlock();keys.add(e.code)
   // Only a new press after the second jump requests lift. Holding Shift
   // through a pair of high jumps is still two ordinary jumps.
   if(giant&&(e.code==='ShiftLeft'||e.code==='ShiftRight')){
     if(canLift())command('airControl')
     else if(motor.queuedSecond())liftKey=e.code
     return
   }
   if(mapped[e.code])command(mapped[e.code])
 })
 addEventListener('keyup',e=>{if(liftKey===e.code)liftKey='';keys.delete(e.code);if(e.code==='KeyF')keys.delete('thrust');if(e.code==='KeyV')beam.release('keyboard')})
 function releaseInput(){liftKey='';keys.clear();beam.release()}
 addEventListener('blur',releaseInput)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseInput()})
 addEventListener('pointerdown',unlock,true)
 const canvas=view.renderer.domElement
 canvas.style.touchAction='none';canvas.style.cursor='grab';canvas.style.pointerEvents='auto'
 const hud=document.querySelector('#hud');if(hud)hud.style.pointerEvents='none'
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing'}
 canvas.onlostpointercapture=()=>canvas.style.cursor='grab'
 canvas.onpointermove=e=>{
   if(!canvas.hasPointerCapture(e.pointerId)||ui.isOpen()||!eye&&!s.flying&&(shifting()||beam.active||dir))return
   yaw-=e.movementX*.0045
   pitch=clamp(pitch+e.movementY*.0037,eye||s.flying?-1.55:giant?-.49:-.39,eye||s.flying?(giant?1.55:1.25):1.03)
 }
 canvas.onwheel=e=>{
   e.preventDefault()
   if(!shifting())zoom=clamp(zoom*Math.exp(.00088*e.deltaY),.36,2.28)
 }
 addEventListener('resize',()=>view.resize())
 const pressed=k=>Number(keys.has(k))
 const growth=()=>ease((blend-.495)/.505)
 const lift=()=>ease((blend-.255)/.168)
 const arm=gesture(T,view.player)
 const fitHand=contact(T,view.player,lens.root)
 view.player.update=(f,layer)=>arm.frame(f,layer,held,time-take,blend/.45,eye)
 // Move the shadow frustum with the feet instead of the distant orbit camera.
 const sun=view.sky.sun,sd=new V(),sc=sun.shadow.camera
 const follow=view.sky.shadowGrid.follow.bind(view.sky.shadowGrid)
 view.sky.shadowGrid.follow=(light,camera,dir)=>{
   const a=growth(),span=mix(26,61,a)
   if(sc.right!==span){
     Object.assign(sc,{left:-span,bottom:-span,right:span,top:span,far:118+50*a})
     sc.updateProjectionMatrix()
   }
   follow(light,a>.001?sd.set(s.x,s.y+16*a,s.z):camera,dir)
 }
 // Keep ground and trees visible together even when the chase camera
 // is much higher than the flyer. Retain street-level detail budgets.
 const stream=view.landscape,skyDome=scene.getObjectByName('天空')
 const domeRadius=skyDome?.geometry?.parameters?.radius
 const base=stream&&{terrain:stream.range[0],trees:stream.woods.reach,limit:stream.limit,far:view.camera.far}
 let aerial=0,longView=0,farUntil=0,lastImpact=null,impactUntil=0
 function flightHorizon(eyeHeight,scale){
   if(!base)return
   aerial=scale*ease((eyeHeight-s.floor-65)/95)
   // Reserve the full path for the effect. Load only the surrounding
   // coarse tiles, avoiding a full-campus upload during a single shot.
   const shooting=beam.active&&(!s.skillKind||s.skillKind==='power'||s.skillKind==='sky')
   if(shooting){farUntil=time+1.3;longView=forms[s.form].reach+250}
   if(!giant||time>=farUntil)longView=0
   const focus=longView?ease((farUntil-time)/1.25):0
   aerial=Math.max(aerial,focus)
   const extra=Math.max((base.terrain<200?190:232)*aerial,(base.terrain<200?250:585)*focus)
   stream.range[0]=base.terrain+extra
   stream.woods.reach=base.trees+extra
   stream.limit=Math.round(base.limit*(1+1.25*aerial))
   // The sky draws last. Keep it behind the last streamed tiles.
   const far=Math.max(base.far+Math.ceil(extra),longView)
   if(domeRadius)skyDome.scale.setScalar(1+(far-base.far)/domeRadius)
   if(view.camera.far!==far){
     view.camera.far=far
     view.camera.updateProjectionMatrix()
   }
 }
 const render=view.renderScene.bind(view)
 const from=new V()
 const pixels=new Uint8Array(128*128*4)
 for(let j=0;j<128;j++)for(let i=0;i<128;i++){
   const dx=(i-63.5)/64,dy=(j-63.5)/64,r=Math.hypot(dx,dy)
   const bloom=clamp(1-r)**3,star=Math.exp(-Math.min(Math.abs(dx),Math.abs(dy))*91)*clamp(1-r)
   pixels.set([255,228,181,Math.round(255*clamp(.66*bloom+.93*star+Math.exp(-170*r*r)))],(j*128+i)*4)
 }
 const halo=new T.DataTexture(pixels,128,128)
 halo.magFilter=halo.minFilter=T.LinearFilter;halo.needsUpdate=true
 const glint=new T.Sprite(new T.SpriteMaterial({map:halo,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
 glint.renderOrder=6;scene.add(glint)
 view.renderScene=()=>{
   const a=growth(),pl=view.activePlayer
   pl.root.visible=a<.024
   if(pl.root.visible)pl.firstPerson(eye)
   if(eye&&!a&&pl.root.visible){
     const c=view.camera
     pl.fitEye(c.position,c.quaternion,c.fov*Math.PI/360+.012)
     c.updateMatrixWorld(true)
   }
   if(!pl.root.visible){view.shade.visible=false;for(const m of view.shoeShades??[])m.visible=false}
   lens.root.visible=a<.024
   if(lens.root.visible){
     from.set(stand[0],stand[1]+.898+.018*Math.sin(time*3),stand[2])
     pl.root.updateMatrixWorld(true)
     arm.mount(lens.root,from,time,held)
     lens.pose(ease((blend-.081)/.089),held?.04+lift()*.96:.58)
   }
   fitHand(held&&lens.root.visible?ease((time-take-.42)/.126):0)
   const flare=Math.max(dir>0?.64*ease((blend-.084)/.041)*(1-ease((blend-.136)/.042)):0,ease((blend-.33)/.102)*(1-ease((blend-.506)/.027)))
   glint.visible=flare>.001
   if(glint.visible){
     lens.root.localToWorld(glint.position.set(0,.165,.02))
     glint.scale.setScalar(.19+flare*.25+ease((blend-.445)/.07)*1.08)
     glint.material.opacity=.8*flare
   }
   if(beam.active)view.camera.updateMatrixWorld()
   awaken.update({blend,dir,lens:lens.root,rig,camera:view.camera,shiftTime:giant&&!dir?s.shiftTime:1.48,destination,eye})
   beam.paint(view.camera,eye)
   emitLight(s,beam,eye,time)
   veilFX(s,beam,eye)
   battle.update()
   shadowFx(s,a)
   const veil=stream?.horizon.value
   if(veil&&aerial>0){
     const density=veil.x
     veil.x=density*(1-.62*aerial)
     try{render()}finally{veil.x=density}
   }else render()
 }
 function tick(){
   time+=DT; battle.step(DT)
   if(pending&&time-take>=.79){pending=false;change()}
   const f=pressed('KeyW')-pressed('KeyS'),r=pressed('KeyD')-pressed('KeyA')
   const fast=keys.has('ShiftLeft')||keys.has('ShiftRight')
   if(dir){
     const old=blend
     blend=clamp(blend+dir*DT/(dir>0?4.65:2.05))
     if(dir>0){
       if(old<.088&&blend>=.088)cue('open')
       if(old<.306&&blend>=.306)cue('swing0',.44,1.17,.14)
       if(old<.365&&blend>=.365)cue('ignite')
       if(old<.506&&blend>=.506)cue('expand')
     }else{
       s.y=mix(landingY,fromY,growth())
       rig.root.position.set(mix(w.actor.p[0],s.x,growth()),s.y,mix(w.actor.p[2],s.z,growth()))
       if(old>.37&&blend<=.37)cue('close')
     }
     if(blend===1||blend===0){giant=blend===1;dir=0
       rig.root.scale.setScalar(1)
       if(giant){cue('land');fx.hit([s.x,s.floor,s.z],.52);life.start();arrive=1.33}
       else {if(life.empty)say('能量耗尽 · 已恢复人形',2);life.reset();form=destination='multi';lastMove='';w.step()}
     }
   }else if(giant){
     if(f||r){arrive=0}
     arrive=Math.max(0,arrive-DT)
     // Deduct only the fraction of each gesture actually performed. Clipping
     // the last tick keeps the total exactly 0.5 s per punch or 1 s per kick.
     const meleeStep=s.melee?Math.min(1-s.meleePhase,DT/(s.melee==='kick'?.88:.62)):0
     if(!shifting()&&!arrive)life.step(DT,beam.drain(DT)+meleeStep*(s.melee==='kick'?1:.5))
     if(life.empty){revert(true);fx.update(DT);return}
     if(beam.active)beam.updateAim(yaw,pitch)
     beam.step(DT)
     const c=Math.cos(yaw),k=Math.sin(yaw)
     const casting=!s.flying&&(shifting()||beam.active||!!s.melee)
     s.lookYaw=casting?s.yaw:eye||s.flying?yaw:null
     s.aimPitch=eye?pitch:pitch+.36
     if(shifting()){
       if(s.shiftTime<.24&&s.shiftTime+DT>=.24)cue('swing1',.43,1.4,-.1)
       if(s.shiftTime<.73&&s.shiftTime+DT>=.73)cue('swing2',.53,.91,.1)
       if(s.shiftTime+DT>=.70-1e-8)s.form=form=destination
     }
     if(!casting&&eye&&!s.flying)s.yaw=yaw
     const liftOff=s.jump,landed=s.landings,props=motor.props.count
     const oldPhase=s.meleePhase
     if(s.melee){
       s.meleePhase+=meleeStep
       if(s.meleePhase>=1){s.melee='';s.meleePhase=0}
     }
     if(casting)motor.tick(DT,0,0,false,time)
     else{
       // A shallow sightseeing angle holds altitude. Steeper forward
       // input progressively transfers horizontal thrust into climb.
       const vertical=pressed('KeyE')-pressed('KeyQ')
       const path=s.flying&&f>0&&!vertical&&!s.autoLand
         ?-Math.sign(pitch)*Math.PI*.5*ease((Math.abs(pitch)-.235)/1.275):0
       const forward=f*Math.cos(path)
       motor.tick(DT,r*c-forward*k,-forward*c-r*k,fast,time,vertical,f>0&&keys.has('thrust'),path)
     }
     if(s.melee){
       const contact=s.melee==='kick'?.52:.46
       if(oldPhase<contact&&s.meleePhase>=contact)battle.melee(s.melee)
     }
     foley.melee(s,oldPhase)
     foley.airborne(s,time,motor.props.count-props)
     if(liftOff!==s.jump)foley.jump(s)
     if(liftKey){
       if(keys.has(liftKey)&&canLift())command('airControl')
       if(!motor.queuedSecond()||!keys.has(liftKey))liftKey=''
     }
     if(landed!==s.landings){
       keys.delete('thrust')
       if(!eye)pitch=clamp(pitch,-.49,1.03)
     }
     if(beam.active)beam.afterPose()
     if(battle.last!==lastImpact){
       lastImpact=battle.last
       impactUntil=lastImpact?.ultimate&&Number.isFinite(lastImpact.distance)?time+1.9:0
     }
     if(s.contact&&time>debounce){
       say(s.flying?'前方是建筑 · 按 E 爬升':'前方是建筑 · 二段跳后按 Shift 起飞',.9)
       debounce=time+.68
     }
   }else{move(f,r,fast);foley.student(w.step())}
   fx.update(DT)
 }

 function draw(dt=.016){
   if(ui.isOpen()){ui.display(dt);return}
   const a=growth(),p=a>0?[s.x,s.y,s.z]:w.actor.p
   const [x,y,z]=p
   const switching=shifting()
   rig.root.visible=a>0
   if(a>0){
     rig.root.scale.setScalar(mix(.032,1,a))
     if(dir||arrive)rig.pose({time,entry:dir>0?1:dir<0?0:ease(arrive/.58)})
   }
   motor.group.visible=!switching&&!life.empty&&!arrive&&!(dir>0&&blend>=.51)
   beaconFx(time,blend,a,held,p)
   const u=Math.cos(yaw),v=Math.sin(yaw)
   const shake=motor.feedback(dt)*a
   const burst=switching?.85*ease((s.shiftTime-.52)/.18)*(1-ease((s.shiftTime-.70)/.16)):0
   life.display(mute||!!dir)
   lighting({time,form,low:life.low,pulseOn:life.pulse,empty:life.empty,flash:dir?1-ease((a-.08)/.71):burst,impact:shake,air:s.air?1:0,speed:Math.hypot(s.vx,s.vz)})
   const optics=eyeMount(eye&&a>0)
   let target,cam
   if(eye){
     cam=optics??[x,y+1.575,z]
     target=beam.active&&beam.sightPoint||[cam[0]-Math.cos(pitch)*v,cam[1]-Math.sin(pitch),cam[2]-Math.cos(pitch)*u]
   }else{
     const aim=(1-a)*.308,back=(1-a)*.45
     const pullback=shifting()?Math.sin(Math.PI*s.shiftTime/1.48):beam.active?beam.pullback():0
     const reveal=dir>0?ease((blend-.35)/.31):ease(arrive/.58)
     const distanceScale=zoom+(Math.max(zoom,1.13)-zoom)*Math.max(pullback,reveal)
     const narrow=clamp((.84-view.camera.aspect)/.38)
     const radius=mix(3.43,87.3+15*s.flight,a)*distanceScale*(1+.175*a*narrow)
     const steep=s.flight*ease((Math.abs(pitch)-.45)/1.04)
     // Offset the chase camera from the flight axis so the boots or
     // hands don't hide the whole figure when going straight up/down.
     const theta=clamp(pitch+(mix(.076,.28,a)+.22*s.flight*a)*(1-steep),-.32-.56*steep,1.32-.35*steep)
     const lead=back+15*s.cruise*a*(1-steep)
     target=[x+aim*u-lead*v,y+mix(.973,20.3+5*reveal,a)+lift()*.1+shake*.41*Math.sin(48*time)+(3+4*steep)*s.flight*a,z-aim*v-lead*u]
     const offset=radius*Math.cos(theta)
     cam=[target[0]+offset*v+shake*.28*Math.sin(time*34),Math.max(mix(y+.34,s.floor+1.8,steep),target[1]+radius*Math.sin(theta)),target[2]+offset*u]
     // A straight chase view hides the palms and the shot behind the torso.
     // Slide over the throwing shoulder, without changing the player's aim.
     if(s.skillKind==='flash'){
       // Let the expanding edge separate from the chest in the tracking view.
       // Delay the pan until the actor has turned; don't steer the shot with it.
       const arc=ease((s.skillPhase-.095)/.43)*(1-ease((s.skillPhase-.72)/.28))
       const angle=1.04*arc,depth=Math.sin(angle)*offset,backward=Math.cos(angle)*offset
       const ahead=radius*.24*arc
       target[0]-=v*ahead;target[2]-=u*ahead;target[1]+=6*arc
       cam[0]=target[0]+v*backward+u*depth
       cam[2]=target[2]+u*backward-v*depth
       cam[1]+=radius*.17*arc
     }else if(beam.active&&s.skillKind!=='shield'){
       const slide=radius*mix(.54,.4,s.flight)*pullback*Math.min(1,view.camera.aspect/1.25)
       cam[0]+=u*slide;cam[2]-=v*slide
       target[0]+=u*slide*.42;target[2]-=v*slide*.42
     }
     const axis=new V().fromArray(cam).sub(new V().fromArray(target)).normalize()
     const actualDistance=Math.hypot(...cam.map((c,i)=>c-target[i]))
     const barrier=a>.8?motor.env.ray?.(new V().fromArray(target),axis,actualDistance):ph.castCamera(target,cam,.14,['player'])
     if(barrier&&barrier.distance>.6&&barrier.distance<actualDistance-.3){
       const ratio=clamp((barrier.distance-.17)/actualDistance)
       cam=cam.map((q,i)=>mix(target[i],q,ratio))
     }
   }
   const frame={eye:cam,target,fov:eye?68:51}
   flightHorizon(frame.eye[1],a)
   view.frameFrom(frame)
   view.activityVista=a*(.42+.48*ease((Math.max(0,s.y-s.floor)+12*s.flight)/49))
   people.track(giant&&!dir)
   view.frame(clamp(dt,.001,.05))
   ui.paint({canLift:canLift(),overdrive:s.overdrive,edgeBrake:s.edgeBrake,hitDistance:time<impactUntil?lastImpact.distance:null,melee:s.melee,stats:forms[form],flying:s.flying,dive:s.dive,autoLand:s.autoLand,airborne:s.air,bigJump:s.bigJump,jumpStage:s.jumpStage,running:s.run>.5,skillKind:s.skillKind,skillPhase:s.skillPhase,beamTime:s.beamTime,reverting:dir<0,mute,seconds:life.seconds,empty:life.empty,giant,form,formName:types[form],shifting:switching,busy:!!dir||switching||beam.active||!!s.melee,close:close(),held,eye,air:giant?Math.max(0,s.y-s.floor):0,
     height:mix(1.71,53,a),speed:dir?0:giant?Math.hypot(s.vx,s.vy,s.vz):Math.hypot(w.actor.v?.[0]??0,w.actor.v?.[2]??0),
     msg:time<until?toast:''})
 }
 function run(elapsed){
   if(!ui.isOpen()){
     balance+=elapsed
     while(balance+1e-9>=DT){tick();balance-=DT}
   }
   draw(elapsed)
 }
 draw()
 await view.landscape?.settle()
 draw()
 starting=false
 let previous=performance.now()
 function frame(now){
   const dt=clamp((now-previous)*.001,0,.1)
   previous=now
   if(!document.hidden)run(dt)
   requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame)
}
