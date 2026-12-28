import {read,save} from './volumes'
import {notice,noteText,cable,clamp} from './props'

export function fieldLights(K,token){
 const {S,A,now,xy,near,face,cast,receipt,hud,say,help,finish,fail,soft,knock,lamp}=K
 const {box,group,disk,ring}=S
 const keySpot=[2.61,-1.8,'最边上的空格',.28],end=[20.64,0,'边线',.39]
 for(let row=0;row<2;row++)for(let i=-1;i<=1;i++){
   const o=group(2.61+row*1.62,.038,i*1.8)
   for(let a of [-1,1]){
     box(o,.695*a,0,0,.044,.008,1.39,0xd7d5ba,true)
     box(o,0,0,.695*a,1.383,.008,.043,0xd7d5ba,true)
   }
 }
 const keys=group(2.61,.078,-1.8)
 ring(keys,0,.06,0,.092,.013,0xe8b966).rotation.x=1.57
 for(let i=0;i<3;i++)box(keys,i*.055-.09,.05,.114,.026,.018,.148,0xd5d0bb,true).rotation.y=.46*i
 const cord=cable(S,[2.61,-1.8,.115],[2.55,-1.68,.196],0x7b533e,.009,7)
 const stripes=[7.1,12.21,17.32]
 const circles=stripes.map((z,i)=>{
   const o=group(z,.06)
   let bg=disk(o,0,0,0,1.31,.009,0xffe9ad,true)
   bg.material.transparent=true;bg.material.opacity=.48;bg.material.depthWrite=false
   ring(o,0,.018,0,1.24,.021,0xe2c27a).rotation.x=1.57
   for(let j of [-1,1]){
     const mark=group(z,.042,j*2.6)
     box(mark,0,0,0,.06,.011,4.15,0xe3d399,true)
     disk(mark,0,.536,0,.027,1.06,0x34433e)
     box(mark,0,1.114,0,.141,.074,.167,0xeec773,true)
   }
   return o
 })
 const line=group(end[0],.04)
 box(line,0,0,0,5.32,.021,.105,0xdedde2,true)
 let active=!!token,drop=token?-7:1e6,spotted=false,readOut=!!token,struck=0,warning=0,streak=0,shown=-99,moved=false,done=false
 let stage=0,seen=0,hot=false,off=false,ghost=-1,beams=[],previous=xy(),last=0,flagged=false
 const radius=.912
 function key(k){
   if(k==='e'&&!active){
     if(!near(keySpot,1.39))return help('沿白线找离看台最远的空格。')
     drop=now();active=true;knock(-.64);A.cue(1660,.613,.139,-.71,850);face(end,-.218)
     say('草地上','那一格只有我的钥匙，没站人。',3.55)
   }
 }
 face(active?end:keySpot,-.26);say('六一运动场','喇叭念了十七个学号。<br>十七个方框里一个人都没有。',4.6)
 function step(dt){
   const t=now(),[d,x]=xy(),u=t-drop,trigger=soft()?2.18:1.24
   const endRun=ghost>=0
   keys.visible=cord.rod.visible=active
   if(active&&u>2.27&&!readOut){
     readOut=true;A.cue(705,.51,.112,-.67,625)
     say('主席台','「司机 04。到。」<br>「这位同学，请把身上的东西带好。」',4.36)
   }
   if(active&&!endRun){
     const float=clamp((u-4)*.57)
     S.set(keys,2.61,.08+.762*float,-1.8)
     cord.draw([2.61,-1.8,.122+.762*float],[2.55,-1.69,.186+.933*float],.063+.04*float)
     keys.rotation.y+=Math.sin(t*3.1)*.21
   }
   hot=false;off=Math.abs(x)>2.67&&d>5.41&&d<19.04
   for(let j=0;j<3;j++){
     const e=stripes[j],z=1.86*Math.sin(t*(soft()?.72:.963)+j*2.41+.34)
     beams[j]=z
     S.set(circles[j],e,.058,z)
     if(Math.hypot(d-e,x-z)<1.31)hot=true
   }
   if(!active&&d>4.4){off=true;hot=true}
   stage=stripes.filter(e=>d>e+1.31).length
   if(!endRun){
     const exposed=hot||off
     if(exposed&&seen<=0){A.cue(338,.613,.12,x>0?.65:-.65,538);shown=t}
     seen=clamp(seen+dt*(exposed?1:-1.77),0,4)
     if(seen>trigger){
       if(!active){seen=.56;return say('钥匙','先把车钥匙留下，试试广播认不认人。',2.77,false)}
       if(!flagged){flagged=true;seen=.33;A.hiss(.58);say('我身后的草地','有个声音抢先替我答了声「到」。<br>再慢一点，就要登记我了。',4.06)}
       else return fail(off?'越过两边的白边线也会被算到。':'影子扫过去需要时间。可以站在光圈前，看它转到另一边，再走。先回暗处就能取消登记。')
     }
     if(active&&stage===3&&Math.abs(x)<2.69&&d>20.24){
       ghost=t;face(keySpot,-.16);A.room(.94);say('主席台','「请把身上的东西带好。」<br>我没回头，听见钥匙跟了过来。',5.4)
     }
   }else{
     const a=t-ghost,z=2.61+clamp(a/4.45)*14.73
     S.set(keys,z,.936+.059*Math.sin(a*12),-1.8+.26*Math.cos(a*4))
     cord.draw([z,-1.8+.26*Math.cos(a*4),.995],[z-.18,-1.74,1.14],.076)
     if(a>last+.51){last=a;A.cue(1187,.29,.1,-.72,807);knock(-.56,true,.53)}
     if(a>4.72&&!done){done=true;return finish()}
   }
   receipt('出勤登记',!active?'当前　未检录':endRun?'04　已离场':('通过　'+stage+' / 3<br><b>'+(seen>0?'登记中 '+Math.min(99,Math.floor(seen/trigger*100))+'%':'阴影里')+'</b>'),seen>0)
   const target=!active?keySpot:endRun?null:end
   hud(!active?'到边线空格放下钥匙':endRun?'是谁替我捡起来了？':off?'退回两道白线里面。':hot?'灯照到我了。':'避开光圈，穿过三道灯　'+stage+' / 3',!active?'走到边上　·　E 留下钥匙':endRun?'':'A / D 躲开圆光　·　W 前进　·　回阴影能撤销登记',target)
   previous=[d,x]
 }
 return {key,step,checkpoint:()=>({active}),get state(){return {active,readOut,beams,stage,hot,off,seen,flagged,ghost}}}
}

export function relay(K,token){
 const {S,xy,near,closest,A,now,face,cast,hud,receipt,say,record,help,knock,soft,finish,fail}=K
 const {group,disk,box,plaque,limit}=S
 const points=[[1.24,-2.81,'01　我的话筒',1.18],[1.26,0,'02　隔壁机',1.18],[1.21,2.97,'03　讲台',1.17]]
 const choices=[['去隔壁','去讲台','拔下'],['送回一号','去讲台','拔下'],['外放','只听耳机']]
 const questions=['今天星期几？','明天呢？','昨天呢？']
 const screens=points.map(([d,x,n],i)=>{
   const o=group(d,0,x);limit(d,x,.224,.487)
   box(o,0,.818,0,.966,.059,.547,0x775639)
   for(let j of [-1,1])box(o,j*.406,.405,0,.041,.81,.441,0x344243)
   box(o,0,1.08,-.103,.071,.441,.062,0x393c40)
   box(o,0,1.236,-.091,.712,.401,.077,0x1a2026)
   const scr=notice(S,o,0,1.236,-.047,.666,.36,512)
   plaque(o,n,0,.689,.244,.655)
   disk(o,-.32,.887,.136,.081,.034,0x303633)
   disk(o,-.32,.969,.135,.012,.183,0x1c2323)
   disk(o,-.321,1.081,.136,.032,.073,0x424a46)
   for(let b of [-1,0,1])box(o,.11+b*.106,.876,.123,.079,.052,.081,0xb3a078)
   return scr
 })
 const lines=[[0,1],[0,2],[1,0],[1,2]].map(([u,v])=>cable(S,[1.09,points[u][1]+.21,.913],[1.09,points[v][1]-.23,.91],u?0xa68353:0x86bfbd,.013))
 let modes=token?.modes?.slice()||[0,0,0],heard=token?.heard??0,evidence=!!token?.evidence,repeats=0,broke=false,pending=-1,reply=0,id=-1,live=false,tail=-1,flash=-1
 function test(){
   const t=now();id=heard;pending=t;reply=0;A.cue(356,.26,.11,-.67,173)
   say('一号耳机　／　我',questions[id],3.74)
 }
 function key(k){
   const i=closest(points,1.44),t=now()
   if(i<0)return help('沿桌子横向走。靠近一台机器，就能动它自己的线。')
   if(pending>=0)return help('等它答完。电平条还在跳。')
   if(k==='q'){
     modes[i]=(modes[i]+1)%choices[i].length;A.tap((i-1)*.69);flash=t
     say('0'+(i+1)+'　插孔',choices[i][modes[i]],1.81,false)
     return
   }
   if(k!=='e')return
   if(heard<3){
     if(i!==0)return help('左手第一张桌子上，有我那只没拔掉的话筒。')
     if(modes[0]!==0)return help('先把我的声音送到隔壁。Q 调一号插头。')
     test();return
   }
   if(i!==2)return help('三号是讲台。只想录一遍自己这头的原话。')
   if(modes[0]===2)return help('一号那头什么都没收到。')
   if(modes[0]===0&&modes[1]===0||modes[2]===0){
     if(repeats++>=2&&!soft())return fail('一号把原话直接送到讲台。二号拔掉。讲台切回耳机，再试送。')
     A.cue(766,.55,.105,.8,858)
     return say('扩音器','「昨天，昨天，昨天……」<br>外放会被一号重新拾进去。',4.59)
   }
   if(modes[1]!==2||modes[0]!==1){
     return say('耳机','隔壁还连着。她问的那一句，又被「星期四」盖住了。',4.47)
   }
   live=true;A.room(1);save('relay.live','1')
   say('讲台边　／　许禾','「昨天你为什么说你能看见我？」<br>她把耳机摘了。嘴还没闭上。',5.48)
   return finish('',5.42)
 }
 face(points[0],-.2)
 say('许禾','「听见自己的话，别急着拔。你把线跟到头。」',5.3)
 function step(dt){
   const i=closest(points,1.44),t=now()
   if(pending>=0&&t-pending>=4){
     pending=-1;tail=t;reply=1;heard++;knock(.53)
     A.cue(214,.67,.19,.61,108)
     if(heard<3)say('隔壁机　／　四秒以后','「'+questions[id]+'」<br>「星期四。」',5.28)
     else{
       evidence=true;A.room(1)
       say('隔壁机　／　底下还压着一个人','「星期……」<br>「昨天，你为什么……」',5.32)
     }
   }
   for(let j=0;j<3;j++)screens[j].paint([modes[j],pending>=0,reply,heard,Math.floor(t*7)%7].join('/'),(g,w,h)=>{
     g.fillStyle='#0c201f';g.fillRect(0,0,w,h)
     noteText(g,'423     MIC 0'+(j+1),25,42,27,'#82c4af')
     noteText(g,choices[j][modes[j]],25,103,38,'#b6d6ae')
     const active=pending>=0&&j===0||t-tail<1.96&&j===1&&tail>=0||live&&j===2
     for(let n=0;n<27;n++){
       const mag=active?17+Math.abs(57*Math.cos(t*6.4+n*1.22)):3
       g.fillStyle='#80cfaa';g.fillRect(28+n*17,235-mag,10,mag)
     }
   })
   for(let j=0;j<4;j++)lines[j].rod.visible=modes[j>>1]===(j%2)
   receipt('423　／　声道',modes.map((v,j)=>'0'+(j+1)+'　'+choices[j][v]).join('<br>')+'<br><b>'+(pending>=0?'信号传送中':heard===3?'留下我的原声':questions[heard])+'</b>')
   const target=heard<3?points[0]:modes[0]!==1?points[0]:modes[1]!==2?points[1]:points[2]
   hud(pending>=0?'等隔壁回答完，留意它停顿的地方':heard<3?'在一号机问完三句话　'+heard+' / 3':'让一号的原声只进讲台耳机',
     i<0?'沿机房第一排走':pending>=0?'等电平条停下':heard<3?i===0?'E　问一句　·　Q　换接法':'回到一号话筒':i===2?'Q　换讲台输出　·　E　试听':'Q　换这台的接法',target)
 }
 return {key,step,checkpoint:()=>({heard,evidence,modes}),get state(){return {heard,evidence,modes,repeats,pending,live}}}
}

export function soundcheck(K,token){
 const {S,A,soft,now,closest,xy,near,face,cast,knock,help,say,receipt,record,hud,finish,fail}=K
 const {box,disk,group,limit,plaque,ring}=S
 const p=[[4.14,-2.7,'甲架',1.41],[6.7,.01,'乙架',1.41],[4.14,3.09,'丙架',1.41]]
 const lamp=p.map(([d,x,label],j)=>{
   const o=group(d,0,x);o.rotation.y+=(j===0?.72:j===1?0:-.72)
   limit(d,x,.28,.391);box(o,0,.84,0,.73,1.68,.529,0x28312e)
   for(let y of [.56,1.241]){
     disk(o,0,y,.267,.271,.064,0x101613).rotation.x=1.57
     ring(o,0,y,.306,.209,.012,0x796f57)
     disk(o,0,y,.287,.107,.052,0x3c3b34).rotation.x=1.57
   }
   plaque(o,label,0,1.87,.038,.5)
   return box(o,.23,1.58,.268,.083,.03,.029,0x43473f,true)
 })
 const edited=read('choice.3')==='1'
 let inspect=-1
 const order=[[1,2,0],[2,0,1]]
 let stage=token?.stage??0,when=0,cut=token?.cut?.slice()||[],spoken=0,wrong=0,confirm=-1,signal=-1,echo=0,active=true,previous=-1,rub=-1,hidden=false,done=false
 const letter=i=>'甲乙丙'[i]
 function reset(){
   when=now()+.55;spoken=0;active=true;signal=-1;confirm=-1;hidden=false;rub=-1
 }
 function key(k){
   if(done)return
   if(k==='q'){reset();return}
   if(active)return help('先让三只箱子都说完。')
   const i=closest(p,1.56)
   if(i<0)return help('走到扩音器边上。T 轮流查看甲、乙、丙三架。')
   if(k!=='e')return
   if(cut.includes(i)){cut=cut.filter(j=>j!==i);A.tap(-.43);return}
   if(i===order[stage][0]){
     if(confirm===i){
       if(!soft())return fail('保留最早说话的那只。被剪掉的那一段，先亮灯却没有人声。')
       return reset()
     }
     confirm=i;wrong++;knock(.51);say('插头里面','一拔，后面两声也小了。<br>再按 E 彻底拔掉。Q 重听。',4.5)
     return
   }
   cut.push(i);A.tap((i-1)*.78);confirm=-1
   if(cut.length===2){
     if(!stage){
       stage=1;cut=[];reset();when=now()+4.86
       return say('校队外套　／　雨太大了','「人没齐！人没齐！」<br>许禾说，「把报站器也拔了。再听。」',4.57)
     }
     done=true;A.room(1);save('feedback.original',edited?'0':'1')
     say('只剩我的手台','「我在这边能看见她。到了。人齐了。」<br>那晚我根本没看见许禾。',5.08)
     return finish('',5.21)
   }
 }
 face(p[1],-.074);reset();when=2.1
 say('闭馆以后',edited?'那四分钟被剪过。缺掉的声音还有启动灯。':'三只箱子在说同一句话。',4.1)
 function step(dt){
   const t=now(),i=closest(p,1.56),f=soft()?2.04:1.55
   if(confirm!==i)confirm=-1
   if(active&&spoken<3&&t>=when+spoken*f){
     signal=order[stage][spoken]
     rub=t;hidden=edited&&!spoken&&stage===0
     if(!cut.includes(signal)){
       if(!hidden){knock((signal-1)*.89);A.cue(222,.45,.16,(signal-1)*.86,87)}
       say(letter(signal)+'架　／　'+(!spoken&&hidden?'底片已剪':'扬声器'),hidden?'电流灯亮了一次。没有人声。':stage?'「我看见了。」':'「人齐了。」',f-.04,false)
     }
     spoken++
   }
   if(active&&spoken===3&&t-rub>f-.1){active=false;signal=-1;record('试音第'+(stage+1)+'轮　'+order[stage].map(letter).join('、'))}
   for(let j=0;j<3;j++)lamp[j].material.color.setHex(j===signal&&!cut.includes(j)?0xffc667:cut.includes(j)?0x211c17:0x598c7f)
   const left=order[stage].slice(0,spoken).map(letter)
   receipt('试音　／　'+(stage+1)+' 遍',(left.length?left.join('　→　'):'等待试音')+'<br><b>断开　'+(cut.map(letter).join('、')||'无')+'</b>')
   const hint=active?'Q 从头听':i<0?'T 轮看音箱　·　选定后走近':confirm===i?'E 确认拔掉　·　Q 再听一次':cut.includes(i)?'E 重新插上　·　Q 重听':'E 拔下这只　·　Q 重听'
   hud(active?'记下三架启动的顺序':'只留最先亮灯的一架　·　已断开 '+cut.length+' / 2',hint,p[Math.max(0,inspect)])
 }
 return {key,step,aim(){inspect=(inspect+1)%p.length;K.show(p[inspect])},checkpoint:()=>({stage,cut}),get state(){return {stage,cut,signal,spoken,edited,active,confirm,hidden}}}
}
