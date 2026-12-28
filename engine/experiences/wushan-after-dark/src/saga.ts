import {site,entries} from './site'
import {plane,forward,vadd} from 'ws/kernel/math'
import {cases,codasByVolume,tag} from './catalog'
import {read,save,collection} from './volumes'
import {staging} from './staging'

const hours=[22.3,22.8,23.8,.12,1.1,8.03,18.9,21.08,22.92,23.96,18.2,19.21,21.53,22.68,.32,16.84,19.55,23.93,1.2,5.86,1.46,2.39,.78,6.1]
const letters=[
 ['林夏听过许禾的电话，带了半根打过活结的蓝线。','林夏没再问那通电话的事。'],
 ['林夏把原声备了一份。','她把被剪过的带子还给我。'],
 ['许禾收起了签过名的交接单。','那张单上，两个司机都叫零四。']
]
export function saga(ctx){
 const {w,view,A,ui,models,go,menu,phase,soft,clock,restart}=ctx
 const book=collection({menu,restart}),combatSpace=w.nightSpacing
 w.nightSpacing=d=>{if(S)S.block(d);else combatSpace?.(d)}
 const {light}=models
 let reading=false,c,S,play,started=0,last=0,reason='',action=''
 function clear(){
   play?.clear?.();A.room(0);reading=false;S?.clear();S=c=play=null;action=''
   view.first=false;ui.el.removeAttribute('data-volume')
 }
 function page(title,body,items,callback){menu('episode','story',tag(c),title,body,items,callback)}
 function start(item){
   clear();A.stop();c=item
   if(!c)return book.list()
   const u=new URL(location.href);u.searchParams.set('chapter',c.id);history.replaceState(null,'',u.href)
   save('route',c.id)
   w.run({type:'travel',id:c.anchor})
   const anchor=w.defs.get(c.anchor)
   if(plane(w.actor.p,anchor.p)>1.8)return page('通道未开放','等候场地就绪后再进入。',['重新进入','返回五卷目录'],i=>i?restart('books'):restart(c.id))
   w.run({type:'cycle',pace:'paused'});w.run({type:'time',hour:hours[c.index]})
   w.run({type:'weather',mode:['jetty','echo','sluice','track','kite','garage'].includes(c.id)?'rain':'clear',seconds:.1})
   view.first=true
   S=staging(w,view,c);action='intro'
   ui.el.dataset.volume=String(c.volume)
   const lead=c.number===1&&c.volume>2?read('choice.'+(c.volume-1)):null
   const letter=lead===null?'':letters[c.volume-3][+lead]+'<br><br>'
   page(c.title,letter+c.opening,[entries[c.id],'先看留下的字条','本卷目录'],i=>i===2?restart('vol'+c.volume):i?rules(true):begin())
 }
 function resume(){
   reading=false;go('field');last=clock()
 }
 function log(n){
   const notes=play.notes(),a=Math.max(0,notes.length-4*n-4),b=notes.length-4*n
   const buttons=[['回到刚才',resume],['再看守则',()=>rules()]]
   if(a>0)buttons.push(['更早的记录',()=>log(n+1)])
   if(n>0)buttons.push(['后来的记录',()=>log(n-1)])
   page('当晚记录',notes.length?notes.slice(a,b).join('<br><br>'):'暂时只有这一张纸。',buttons.map(x=>x[0]),i=>buttons[i][1]())
 }
 function rules(first=false){
   reading=true
   const items=[[first?entries[c.id]:'回到刚才',first?()=>begin():resume]]
   if(!first)items.push(['翻看当晚记录',()=>log(0)])
   items.push(['本章重来',()=>start(c)],['本卷目录',()=>restart('vol'+c.volume)],['五卷目录',()=>restart('books')])
   page(c.place,c.rule+'<br><br><span>WASD 走动　·　T 转向　·　R 合上　·　H 低刺激</span>',items.map(b=>b[0]),i=>{items[i][1]()})
 }
 function begin(token=null){
   action='field';resume()
   play=site(c,S,{...ctx,fail,done},token)
 }
 function done(){
   if(action!=='field')return
   action='complete';A.stop();A.room(.59)
   save('file.'+c.id)
   const closing=!!c.epilogue
   const next=closing?cases[(c.volume-1)*5]:c.number===5?codasByVolume[c.volume-2]:cases[c.index+1]
   save('route',closing?c.id:next.id)
   const label=closing?(c.volume===5?'摊开交接簿':'接起电话'):(c.number===5?'卷末调查　':'下一章　')+next.title
   const finding=play?.closing?.()||''
   if(finding)save('finding.'+c.id,finding)
   page(c.item,finding+c.found,[label,'查看物证','本卷目录'],i=>{
     if(i===1)return restart('vault'+c.volume)
     if(i===2)return restart('vol'+c.volume)
     if(closing&&c.volume===5)return book.last()
     if(closing)return book.between(cases[(c.volume-1)*5-1],start)
     start(next)
   })
 }
 function fail(why){
   if(action!=='field')return
   reason=why;action='rift';go('rift',true);started=clock()
   play.lose()
 }
 function rift(dt){
   const t=clock()-started
   play.rift(t,dt)
   if(t>(soft()?1.19:2.55)){
     save('error.'+c.id);A.stop()
     page(c.loss,c.why+'<br><br>'+reason,['退回刚才','从头开始','本卷目录'],i=>{
       if(i===2)return restart('vol'+c.volume)
       const token=play.checkpoint();start(c);if(!i)begin(token)
     })
   }
 }
 function key(k){
   if(!c||phase()!=='field')return false
   if(k==='r'||k==='escape'){rules();return true}
   return play.key(k)
 }
 function frame(dt){
   if(!S)return
   const a=w.actor,now=clock(),elapsed=Math.min(.2,Math.max(0,now-last));last=now
   const p=vadd(vadd(a.p,forward(a.yaw),.58),[0,1.45,0])
   light.position.fromArray(p);light.intensity=2.42
   light.color.setHex([0xffdcb0,0x9be5f6,0xe6e0c5,0xffc8a5][c.volume-2])
   if(phase()==='rift')return rift(dt)
   if(phase()==='field')play.step(elapsed)
 }
 return {book,start,clear,key,get reading(){return reading},frame,active:()=>!!c,get state(){
   return {code:c?.id,action,xy:S?.axes(),yaw:S?.yaw,play:play?.state}
 }}
}
