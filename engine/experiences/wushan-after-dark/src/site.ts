import {touchCopy} from './touchLabels'
import {washline,seats,sheets,garage,blossom,register} from './lastShift'
import {stacks,picture,rollcall} from './classroom'
import {relay,soundcheck,fieldLights} from './broadcast'
import {jetty,rescue,arboretum} from './shore'
import {silhouettes,gauge,rewind} from './porch'
import {look} from 'ws/kernel/math'
import {tape} from './tape'
import {hospital,lockers,bunk} from './wards'
import {counter} from './counter'
import {checkout} from './checkout'

export const entries={
 kite:'跟她去收衣服',film:'请他再放一回',carbon:'摊开交接簿',garage:'把笔还给他',names:'陪她走一会儿',deposition:'回到楼下',
 shelf:'到二楼还书',lens:'凑近玻璃',loop:'上到六楼',track:'站到边线外',relay:'戴上她的耳机',feedback:'接上手台',
 rescue:'跟林夏去池边',jetty:'把伞留在桥头',echo:'走进树木园',shadow:'借门房的台灯',sluice:'接过没电的手柄',tide:'抬起右手',
 parcel:'推开玻璃门',scale:'放下购物篮',pulse:'抽一张号纸',hotel:'按前台的铃',ultra:'借室友的灯',switchboard:'揭下录音键上的胶布'
}
const scenes={kite:washline,film:seats,carbon:sheets,garage,names:blossom,deposition:register,shelf:stacks,lens:picture,loop:rollcall,track:fieldLights,relay,feedback:soundcheck,rescue,jetty,echo:arboretum,shadow:silhouettes,sluice:gauge,tide:rewind,parcel:counter,scale:checkout,pulse:hospital,hotel:lockers,ultra:bunk,switchboard:tape}
// All verbs run on the campus. A paused sheet never advances an interaction
// or a delayed echo. Only record facts observed by the current player.
export function site(c,S,ctx,token){
 const {w,ui,models,A,notify,soft,done,phase}=ctx
 const panel=document.createElement('aside')
 panel.className='marginalia'
 panel.innerHTML='<div class="slip"></div><div class="line"></div><div class="guide"></div>'
 ui.el.appendChild(panel)
 ui.el.dataset.site=c.id
 const [slip,line,guide]=Array.from(panel.children) as HTMLElement[]
 const setText=(el,s)=>{if(el.dataset.content!==s){el.dataset.content=s;el.innerHTML=touchCopy(s)}}
 setText(guide,'T 转向线索　　R 守则和笔记　　G 提示')
 const notes:string[]=[],seen=new Set<string>()
 let t=0,expiry=-1,lead=null,pin=null,pinTime=-1,sunset=0,tail='',complete=false
 let goal='',verb='',focus='',changed=0,nearest=Infinity
 const xy=S.axes
 const now=()=>t
 const dist=p=>Math.hypot(p[0]-xy()[0],p[1]-xy()[1])
 const near=(p,r=1.16)=>dist(p)<=r&&Math.abs(w.actor.p[1]-S.at(p[0],0,p[1])[1])<1
 const closest=(pts,r=1.2)=>pts.reduce((i,p,j)=>near(p,r)&&(i===-1||dist(p)<dist(pts[i]))?j:i,-1)
 const world=(p,h=0)=>S.at(p[0],h,p[1])
 const face=(p,pitch=null)=>{
   if(!p)return
   const dest=world(p)
   w.request({type:'look',yaw:dist(p)<.04?S.yaw:look(w.actor.p,dest),pitch:pitch??-Math.min(.77,Math.atan2(1.5-(p[3]??.9),Math.max(.53,dist(p))))})
 }
 const show=(p)=>{face(p);pin=p;pinTime=t+5.8}
 const leadTo=(p)=>{lead=p;changed=t}
 function record(s){if(!seen.has(s)){notes.push(s);seen.add(s)}}
 function say(title,words,duration=4,keep=true){
   if(keep)record(title+'　'+words.replace(/<[^>]+>/g,''))
   setText(line,'<small>'+title+'</small>'+words)
   line.classList.add('shown');expiry=t+duration
 }
 function receipt(top,body,urgent=false){
   setText(slip,body?'<small>'+top+'</small>'+body:'')
   slip.classList.toggle('urgent',!!urgent&&!soft())
 }
 function hud(summary,prompt,point=lead,tag=c.place){
   lead=point
   goal=summary;verb=prompt
   const label=point?.[2]||'',gap=point?dist(point):0
   if(focus!==label){focus=label;changed=t;nearest=gap}
   if(gap<nearest-.46){changed=t;nearest=gap}
   const selected=point&&pin&&t<pinTime&&Math.hypot(pin[0]-point[0],pin[1]-point[1])<.24
   const visible=point&&label&&gap>(selected?.69:1.15)&&!complete
   const invitation=!complete&&t-changed>19
   ui.el.toggleAttribute('data-offer-hint',invitation)
   setText(guide,complete?'':(invitation?'G 下一条提示　·　查看时暂停':(point?(c.id==='jetty'?'T 面朝桥尾　　':c.id==='feedback'?'T 换看音箱　　':'T 转向线索　　'):'')+'R 守则和笔记　　G 提示'))
   notify(tag,summary,prompt,visible?world(point,point[3]??1.1):null,label)
 }
 function cast(who,p,dt,opts={} as any){
   const pt=world(p,opts.height??0)
   if(opts.solid!==false)S.guard(who,p,opts.radius??.636)
   if(dist(p)<(opts.min??.44))return
   const yaw=opts.yaw??look(pt,w.actor.p)
   models.pose(models[who],pt,yaw,t,dt,{speed:opts.speed??0,locomotion:!!opts.speed,pitch:opts.pitch??0})
   if(who==='girl'){
     models.umbrella.visible=!!opts.umbrella
     models.rings.forEach((obj,i)=>obj.visible=i<(opts.rings??2))
   }
   if(who==='ghost')models.reveal.value=soft()?Math.min(.16,opts.alpha??.16):(opts.alpha??.76)
 }
 function lamp(p,color=0xfbd398,power=2,h=1.5){
   models.edge.position.fromArray(world(p,h));models.edge.color.setHex(color)
   models.edge.intensity=power
 }
 function knock(side=0,wood=false,gain=1){
   A.cue(wood?365:460,.118,.22*gain,side,wood?72:137)
   A.cue(wood?135:198,.235,.26*gain,side,wood?46:75)
 }
 function finish(text='',delay=0){
   if(complete)return
   complete=true;tail=text?text+'<br><br>':''
   if(delay>0)sunset=t+delay
   else done()
 }
 function help(s='走近一点，再试一次。'){say('手边',s,2.8,false)}
 function dark(v){ui.el.style.setProperty('--veil',String(soft()?0:Math.max(0,Math.min(.8,v))))}
 A.room(.8)
 const tools={...ctx,fail:why=>{if(!complete)ctx.fail(why)},S,c,xy,dist,near,closest,face,show,leadTo,world,now,record,say,receipt,hud,cast,lamp,knock,finish,help,dark}
 const scene=scenes[c.id](tools,token)
 scene.step(0)
 return {
   key(k){
     if(complete)return true
     if(k==='t'){if(scene.aim)scene.aim();else if(lead)show(lead);return true}
     if(['w','a','s','d','shift','arrowleft','arrowright','arrowup','arrowdown'].includes(k))return false
     if(['1','2','3','4','q','e','f',' ','z','x'].includes(k)){
       const before=notes.length
       scene.key(k)
       if(notes.length!==before)changed=t
       if(phase()==='field'&&!complete)scene.step(0)
     }
     return true
   },
   step(dt){
     S.step();t+=dt
     if(t>expiry)line.classList.remove('shown')
     if(complete&&sunset&&t>=sunset){sunset=0;done();return}
     scene.step(dt)
   },
   notes:()=>notes.slice(),
   current:()=>({goal,verb,focus,distance:lead?dist(lead):0}),
   checkpoint:()=>scene.checkpoint?.()??null,closing:()=>tail,
   lose(){A.room(1);A.cue(76,1.52,.26,.47,32);scene.lose?.()},
   rift(age,dt){
     if(scene.rift)scene.rift(age,dt)
     else {dark(.38*Math.min(age,1));notify(c.place,c.loss,c.why)}
   },
   clear(){scene.dispose?.();panel.remove();dark(0);delete ui.el.dataset.site;ui.el.removeAttribute('data-offer-hint');models.edge.color.setHex(0xffba82)},
   get state(){return {t,lead,pin,notes,complete,goal,verb,focus,...scene.state}}
 }
}
