import {staging} from './staging'

// Three live cameras share the lobby. Compare only the reference settings
// of the props. There is no stored video, screenshot or prerecorded view.
export function watch({w,view,A,ui,models,menu,go,notify,focus,clock,restart}){
 let depth=0,looking=false
 let S,sets,turn=0,camera=0,prior=false,errors=0,last=0,selected=[],digits='',msg='',until=0
 const names=['取伞处','候车椅','寄存柜']
 const original=['红伞　2 把','号码　04','柜门　闭合']
 const shifted=['红伞　3 把','号码　40','柜门　开启']
 const values=[2,4,8]
 function clear(){depth=0;looking=false;S?.clear();S=null;sets=null}
 function start(){
  localStorage.setItem('night04.route','watch')
  const id='arena.point.lobby'
  w.run({type:'travel',id})
  w.run({type:'time',hour:23.6})
  S=staging(w,view,{id:'watch',epilogue:true,start:1.2,ray:6})
  const {box,disk,group,plaque,red,gold,metal,ring}=S
  sets=[]
  for(let i=0;i<3;i++){
   const q=group(5,0,(i-1)*3.48)
   box(q,0,.91,-.41,2.68,1.82,.05,0x233535)
   plaque(q,names[i],0,1.62,-.365,1.1)
   if(!i){
     box(q,0,.14,0,1.7,.27,.46,metal)
     for(let j=0;j<3;j++){
        const u=group(5,0,-3.48+(j-1)*.48)
        disk(u,0,.74,0,.017,1.2,gold,true)
        ring(u,0,1.29,0,.081,.013,gold)
        for(let n=0;n<10;n++)disk(u,0,.33+n*.079,0,.027+n*.017,.081,red,true)
        if(j===2)sets.push(x=>u.visible=x)
     }
   }else if(i===1){
     box(q,0,.5,0,2.12,.104,.56,0x924325)
     for(const s of [-1,1])box(q,s*.86,.24,0,.085,.5,.48,metal)
     const n1=plaque(q,'0 4',0,.98,-.33,1.25),n2=plaque(q,'4 0',0,.98,-.33,1.25)
     sets.push(x=>{n1.visible=!x;n2.visible=x})
   }else{
     box(q,0,.69,-.12,1.68,1.38,.39,metal)
     for(let j=-1;j<2;j++){
       const door=box(q,j*.54,.69,.1,.505,1.28,.052,0x426a6b)
       if(!j)sets.push(x=>{door.rotation.y=x?1.15:0;door.position.z=x?.34:.1;door.position.x=x?-.15:0})
     }
   }
  }
  turn=0;camera=0;selected=[2,1,0]
  if(localStorage.getItem('night04.watch'))for(let i=2;i>0;i--){let j=Math.floor(Math.random()*(i+1));[selected[i],selected[j]]=[selected[j],selected[i]]}
  prior=false;errors=0;digits='';last=clock();until=0
  go('watch',true)
 }
 function say(s){msg=s;until=clock()+1.7}
 function help(){
   if(looking&&depth===2){depth=0;looking=false;go('watch',true);return true}
   instructions(depth+1);return true
 }
 function instructions(step=0){
   depth=step;looking=true
   const entries=selected.slice(0,turn).map(i=>names[i]+' '+values[i]).join(' → ')
   const clue=step===0?'1、2、3 换机位，Q 在上轮与实况之间切换。每轮只有一处变化。在有变化的实况按 E 上报。三轮后，按上报次序输入柜号。':
     step===1?turn===3?'机位号和柜号是两件事。看每个地点后面登记的数字。':'红伞数目、椅背号码、柜门开合。挑一项对比，再换下一个机位。':
     turn===3?'按次序输入 '+selected.map(i=>values[i]).join('、')+'。退格能擦掉最后一位。':
     '这轮检查 '+(selected[turn]+1)+' 号机位的'+names[selected[turn]]+'。'+original[selected[turn]]+' 变成了 '+shifted[selected[turn]]+'。回到实况按 E。'
   menu('watchRules','story','序章　 /　值班须知',['监控值守','比对线索','具体做法'][step],
     '钥匙柜要三次异常记录才能打开。<b class="intent">'+(entries?'已登记　'+entries:'还没有记录')+'<br>误报　'+errors+' / 3</b>'+clue,
     ['继续值班','重新巡查','回到标题',...(step<2?['G　'+(step?'具体做法':'给我一点提示')]:[])],i=>{
       if(i===3)return help()
       depth=0;looking=false
       if(i===2)return restart('title')
       if(i===1)return restart('watch')
       go('watch',true)
     })
 }
 function key(k){
   if(k==='g')return help()
   if(k==='r'||k==='escape'){instructions();return true}
   if(turn===3){
     if(k==='backspace')digits=digits.slice(0,-1)
     if(/^\d$/.test(k)){
       digits+=k;A.tap()
       if(digits.length===3){
         if(digits===selected.map(n=>values[n]).join('')){localStorage.setItem('night04.watch','1');return restart('inspect')}
         digits='';say('号码不符　·　按记录顺序输入')
       }
     }
     return true
   }
   if(/^[123]$/.test(k)){camera=+k-1;A.tap(camera-1);last=clock()}
   if(k==='q'){prior=!prior;A.tap()}
   if(k==='e'){
     if(prior)say('切回实况再上报')
     else if(camera!==selected[turn]){
       A.hiss(-.65);say('这处没变　·　误报 '+(errors+1)+' / 3，换机位比对')
       if(++errors===3)menu('watchRules','story','序章　 /　巡查失误','空白记录','柜子自己上了锁。交接单上只剩下我的名字。<b class="intent">三次上报了没有变化的机位。按 Q 看上轮，再按 Q 回实况。数目、号码、开合有一处会变。</b>',['重新巡查','回到标题'],i=>i?restart('title'):restart('watch'))
     }else{
       A.cue(401,.32,.26);turn++;say('已登记　·　柜号 '+values[camera]);prior=false
     }
   }
   return true
 }
 function frame(){
   const t=clock(),x=(camera-1)*3.48
   sets.forEach((fn,j)=>fn(!prior&&selected[turn]===j))
   models.light.position.fromArray(S.at(3.64,1.88,x));models.light.intensity=prior?1.22:2.48
   models.light.color.setHex(prior?0x96bccc:0xffdaa6)
   focus(S.at(1.8,1.76,x+.28),S.at(5,.93,x),38,.009)
   if(turn===3){
     notify('序章　 /　钥匙柜','输入柜号　'+digits.padEnd(3,'＿'),t<until?msg:'依次输入　'+selected.map(n=>names[n]+' '+values[n]).join('　·　'))
   }else{
     notify('CAM 0'+(camera+1)+'　 /　'+(prior?'上轮记录':'实况')+'　 /　'+turn+' 次已登记',names[camera]+'　'+(!prior&&camera===selected[turn]?shifted[camera]:original[camera]),t<until?msg:'1 2 3 换机位　·　Q 对照上轮　·　E 上报变化　·　R 守则　·　G 提示')
   }
 }
 return {clear,start,key,help:()=>looking&&help(),frame,active:()=>!!S,get state(){return {turn,prior,camera,selected,digits}}}
}
