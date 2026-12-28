import {read,save} from './volumes'
import {board,noteText,cable,clamp,notice} from './props'
import {look} from 'ws/kernel/math'

export function rescue(K,token){
 const {S,A,xy,face,cast,now,closest,near,hud,receipt,say,help,knock,finish,fail,soft}=K
 const {ring,group,box,disk,limit,plaque}=S
 const points=[[1.88,-1.22,'四道　北岸',.98],[6.97,-1.22,'五道　北岸',.98]],name=i=>i?'五道':'四道'
 const signs=board(S,[4.313,1.72],-1.47,1.39,.81,1.334)
 signs.paint(1,(g,w,h)=>{
   g.fillStyle='#dfdccd';g.fillRect(0,0,w,h)
   noteText(g,'清池交班   08 / 04',30,54,34)
   for(let j=0;j<3;j++){
     let y=125+97*j
     g.fillStyle='#829491';g.fillRect(26,y-36,w-52,2)
     noteText(g,['泳道       手牌       湿脚印',' 04           1             1',' 05           1             0'][j],42,y+15,33,j===2?'#a34330':'#364c4b')
   }
 })
 const runs=points.map(([d,x,n],i)=>{
   const o=group(d,0,x);o.rotation.y+=1.57;limit(d,x,.29,.147)
   box(o,0,.55,0,.13,1.13,.127,0x385257)
   box(o,0,.113,0,.453,.166,.22,0x5e868a)
   plaque(o,n,0,1.22,0,.6)
   const spool=group(0);o.add(spool);spool.position.set(0,.846,.107);spool.rotation.set(0,0,0)
   disk(spool,0,0,0,.168,.099,0xe1d49b).rotation.x=1.57
   for(const s of [-1,1])disk(spool,0,0,.049*s,.204,.012,0x884031).rotation.x=1.57
   box(spool,.095,0,.077,.038,.037,.116,0x1d2524)
   const float=group(0),tor=ring(float,0,0,0,.371,.079,0xc65331);tor.rotation.x=-Math.PI/2
   for(let k=0;k<4;k++)box(float,.367*Math.cos(1.571*k),0,.367*Math.sin(1.571*k),.179,.143,.175,0xe9ddae)
   const wire=cable(S,[d,x,.858],[d,-6.83,-.08],0xd79954,.016)
   const cord=group(d,.878,x-.12);ring(cord,0,0,0,.085,.015,0xd9db98);cord.rotation.y+=1.51
   return {d,x,wire,float,spool,cord}
 })
 const observed=token?.observed??[false,false],tested=token?.tested??[false,false],force=[0,0],pull=[false,false],echoes=[]
 let actor=0,busy=0,when=0,locked=-1,first=-1,wound=token?.wound??false,special=read('choice.2')==='0',voice=-1,discovery=false
 const shade=['01','01']
 function key(k){
   const i=closest(points,1.46),t=now()
   if(i<0){
     if(k==='e'&&near([4.313,1.72],1.82)){
       say('清池单','两只手牌，都还了。<br>回更衣室的湿脚印只有一串。',5)
       return
     }
     return help('先沿池岸走，别下水。伸手够得着绳轮时再拉。')
   }
   if(k==='e'){
     pull[i]=true;observed[i]=true;locked=-1;busy=t;first=i
     force[i]=Math.min(1,force[i]+.49)
     knock(i?.55:-.55,true);A.room(.77)
     say('绳轮　／　'+name(i),'绳子绷直。对面像是也有人在试我的手劲。',2.82,false)
   }
   if(k==='q'){
     if(!pull[i])return help('先拉紧，才松得出一截绳头。')
     pull[i]=false;echoes.push([t+4,i,force[i]]);force[i]=0
     A.cue(218,.37,.202,.4,54);busy=t
     say('林夏','「咱俩都别碰，等一下。」',3.45,false);return
   }
   if(k==='1'){
     if(!tested[i])return help('看一轮放手后的回力。E 拉，Q 松。')
     if(!tested.every(Boolean))return help('林夏按住了我的手。「另一头，你也试过了吗？」')
     if(!i){
       if(locked!==0){locked=0;return say('四道','救生圈刚离手，水里也扔过来一只。<br>再按 1 仍留在这里。')}
       return fail('那头只会把拉力一模一样还回来。你松了手，有谁自己递回了一截？')
     }
     A.room(1);face([6.97,-5.8],-.36);runs[1].cord.visible=true
     say('林夏','「她还在。」<br>她一松手，绳上多了个极丑的活结。',4.12)
     save('rescue.knot','1');return finish('',4.26)
   }
 }
 A.room(.61);face(points[0],-.24);say('东区　／　早上八点','两杯豆浆。林夏又跑回去，多要了一根吸管。',4.7)
 function step(dt){
   const t=now(),i=closest(points,1.46)
   if(i!==locked)locked=-1
   if(!discovery&&t>5.24&&first===-1){
     discovery=true;say('林夏',special?'「昨晚把证件给我看就好了。许禾打的结，手一松就开。」':'「就算有人在里面拉，你也先别急着把她拉上来。」',5.68)
   }
   while(echoes.length&&echoes[0][0]<=t){
     let [,j,m]=echoes.shift()
     if(pull[j]){say('手心','两股力叠在一起了。再松手试一次。',3.5,false);continue}
     tested[j]=true;voice=j;when=t;force[j]=j?-.88:m
     if(j)wound=true
     knock(j?.68:-.65,true)
     say(name(j),j?'我没动。绳轮却朝我们转了半圈。<br>她把松下来的绳还给我了。':'拉了多少，它就拉回去多少。<br>连我手滑的那一下都有。',5.1)
   }
   for(let j=0;j<2;j++){
     const {wire,float,spool,d,x,cord}=runs[j]
     const k=force[j],u=Math.sin(t*2.53+j*1.87)
     const y=-.11+.04*u,far=-7.42+k*.96+.054*u
     wire.draw([d,x,.86],[d,far,y],.29-.25*k,.053*u)
     float.position.copy(wire.rod.position);float.position.y+=y;float.rotation.set(.072*u,S.yaw,.075*Math.sin(t*2.4))
     float.translateX(far);float.translateZ(-d)
     spool.rotation.z=1.87*k;cord.visible=j===1&&wound
     if(!pull[j])force[j]*=Math.exp(-dt*1.54)
   }
   cast('girl',[4.98,.99],dt,{yaw:S.yaw+1.26,pitch:-.24,min:.73})
   let target=tested[0]&&!tested[1]?points[1]:!tested[0]?points[0]:points[Math.max(0,i)]
   const summary=tested.every(Boolean)?'谁能主动送回松绳？':echoes.length?'松手了。等水下的回应。':pull.some(Boolean)?'绳子绷紧了，试试松手':tested.some(Boolean)?'去另一道，比较两边的回力':'手牌齐了，脚印没齐。试试岸边的绳。'
   const hint=i<0?'沿池边走　·　E 看交接单':'E 拉紧　·　Q 松手　·　1 选择这边放圈'
   receipt('清池　／　手牌 02',points.map((_,j)=>name(j)+'　<b>'+(pull[j]?'绷紧':echoes.some(e=>e[1]===j)?'手已松':tested[j]?(j?'送来松绳':'回拉原力'):'松弛')+'</b>').join('<br>'))
   hud(summary,hint,target)
 }
 return {key,step,checkpoint:()=>({observed,tested,wound}),get state(){return {observed,tested,pull,force,echoes,wound,locked}}}
}

export function jetty(K,token){
 const {S,A,xy,now,near,face,cast,receipt,hud,help,say,knock,finish,fail,soft,dark}=K
 const {box,group,disk,plaque}=S
 const lanes=[-1,1,1,-1,1,-1],start=2.24,run=1.72,water=0x79b8bd
 const station=j=>start+j*run
 const gap=j=>[station(j)-.82,0,'下一块木板',.07],solid=[station(4),.51,'退回会响的板',.05],sister=[.5,1.84,'桥头的林夏',1.3]
 const planks=lanes.map((v,i)=>[-1,1].map(s=>{
   const o=group(station(i),.045,.61*s)
   for(let j=-2;j<3;j++){
     box(o,0,.007,j*.333,1.173,.038,.314,(i+j)%2?0x815b3c:0x865f43)
     for(let k of [-1,1])disk(o,k*.47,.032,j*.333,.014,.008,0x2a2923)
   }
   const wet=box(o,0,.039,.53,.923,.005,.029,water,true)
   const line=box(o,0,.04,.6,.98,.006,.012,water,true)
   return {o,wet,line,y:o.position.y}
 }))
 for(let i=0;i<=6;i++)for(let s of [-1,1]){
   const o=group(station(i)-.86,.023,s*1.4)
   disk(o,0,.278,0,.052,.573,0x624b34)
   if(i<6)box(o,0,.46,-.86,.057,.053,1.724,0x473a2a)
 }
 S.limit(6.6,-1.4,5.31,.026);S.limit(6.6,1.4,5.31,.026)
 const blocked=S.limit(station(5),0,.244,1.43)
 let stage=token?.stage??0,heard=-2,miss=0,recede=false,armed=false,shout=0,open=token?.open??false,stepBack=false,moan=-99
 let scanned=-1,beat=-50,played=false,last=xy()[0],visit=0
 const side=n=>n<0?'左':'右'
 function tap(i){
   if(i===5&&!open){
     if(!armed){armed=true;moan=now();A.room(1)}
     say('最后一块','左右都没响。水下也没响。<br>能不能让桥头的人试试？',4.24)
     return
   }
   heard=i;beat=now();knock(lanes[i]*.85,true,.94);A.cue(325,.431,.136,lanes[i]*.66,148)
   say('木头下面',side(lanes[i])+'边托起来一点。',2.61,false)
 }
 function key(k){
   const [d,x]=xy()
   if(k==='q'&&armed&&!open){
     if(d>station(4)+.22)return help('离开空板，退到上一步响过的地方。')
     if(d<station(4)-1.55)return help('再近一点，最后那块稳板才接得到震动。')
     open=true;stepBack=false;A.room(.82);knock(.69,true,1.4);tap(5)
     say('桥头','「走什么走啊，你看看脚下！」<br>林夏跺了一脚。左边那块板终于响了。',5.9)
     return
   }
   if(k!=='e')return
   if(stage>=6)return
   if(recede)return help('先退回刚刚会响的地方，再试一次。')
   if(Math.abs(d-station(stage))>1.84)return help('靠近下一道板缝，别站得太远。')
   tap(stage)
 }
 face(gap(stage),-.43);say('桥头的林夏','「哥，第一块左边踩会响。」',4.5)
 function step(dt){
   let [d,x]=xy(),t=now()
   blocked(!open)
   cast('girl',sister,dt,{umbrella:true,yaw:S.yaw,rings:2})
   if(recede&&d<station(stage)-.6){recede=false;heard=-1;say('鞋底','水退回去了。',2.6,false)}
   if(!recede&&stage<6){
     if(d>=station(stage)-1.15&&d<station(stage)+.15&&scanned!==stage){
       scanned=stage;tap(stage)
     }
     if(d>station(stage)+.044&&(stage<5||open)){
       if(x*lanes[stage]>.135&&Math.abs(x)<1.33&&heard===stage){
         knock(x*.57,true);stage++;heard=-1;miss=0
       }else{
         recede=true;miss++;A.cue(74,.76,.25,-.33);if(!soft())A.hiss(.33)
         if(miss>2&&!soft())return fail('按 E 听板。先换到发响的那边，再往前走。水漫上来时往后退，上一块不扣。')
         say('鞋底','冷水从缝里挤了上来。往后退。',3.84)
       }
     }
   }
   if(stage===5&&!open){
     if(!armed&&d>station(5)-1.3)tap(5)
     if(armed&&t-moan>1.64+4*shout&&shout<2){
       shout++;knock(.93,true,.37);say('背后的林夏','「走啊。」',2.27)
     }
   }
   if(stage===6&&d>station(5)+.82){A.room(.74);return finish()}
   for(let i=0;i<6;i++)for(let j=0;j<2;j++){
     const {o,wet,line,y}=planks[i][j],right=j?1:-1,bright=heard===i&&lanes[i]===right
     wet.visible=bright||recede&&i===stage&&x*right>0
     line.visible=bright&&t-beat<1.44
     line.position.z=.6-.8*((t-beat)%1.44)
     o.position.y=y+(bright?.019*Math.exp(-2*(t-beat)):0)-(recede&&i===stage?.024:0)
   }
   let target=recede?[station(stage)-1.21,0,'退路',.16]:stage===6?[station(5)+1.45,0,'桥尾',.5]:stage===5&&armed&&!open?solid:gap(stage)
   let tip=stage===6?'走完最后一步':recede?'T 朝桥尾　·　S 退一步，换边再试':stage===5&&armed&&!open?'T 朝桥尾　·　S 退到上块稳板　·　Q 喊林夏跺脚':'E 试板　·　先 A / D 换边再向前走'
   receipt('西岸　／　脚下',stage+' / 6　块稳板<br><b>'+(recede?'漫水':stage===5&&armed&&!open?'两边都不响':heard===stage?side(lanes[stage])+'边有回声':'还没听清')+'</b>',recede)
   hud(stage===5&&armed&&!open?'为什么我没动，她就叫我走？':'响了再落脚。',tip,target)
   last=d
 }
 return {step,key,aim(){const [d,x]=xy();K.face([d+3,x],-.31)},checkpoint:()=>({stage,open}),rift(t){dark(.3*t);receipt('桥头','刚才是我，别过去。',true);hud('有人在我的头顶踩木板。','',null)},get state(){return {stage,lanes,heard,recede,armed,open,shout}}}
}

export function arboretum(K,token){
 const {S,w,A,xy,now,near,closest,world,cast,face,receipt,hud,say,help,finish,knock,fail,soft}=K
 const {group,disk,plaque,box,limit}=S
 const plates=[[2.19,-2.31,'香樟',1.34],[3.43,2.35,'白兰',1.34]]
 const forks=[[7.36,-1.87,'林道左边',1.38],[7.24,2.3,'林道右边',1.38]]
 const quiet=token?.quiet??(read('choice.2')==='1'?0:1)
 const nearBy=plates.map(([d,x,n],j)=>{
   const o=group(d,0,x);limit(d,x,.118,.12);o.rotation.y+=j?-.73:.81
   box(o,0,.862,0,.064,1.72,.073,0x505447)
   const face=group(0);o.add(face);face.position.set(0,1.46,.059);face.rotation.set(0,0,0)
   for(let i of [-1,1])box(face,.173*i,-.081,0,.008,.204,.008,0xad995f)
   box(face,0,-.263,0,.612,.281,.03,0x777f62)
   plaque(face,n,0,-.257,.02,.524)
   return face
 })
 forks.forEach(([d,x],i)=>{
   const o=group(d,0,x);limit(d,x,.129,.129)
   box(o,0,.832,0,.084,1.67,.084,0x584834)
   plaque(o,i?'东门廊　→':'←　南岔口',0,1.523,.05,.732)
   cable(S,[plates[i][0],plates[i][1],1.5],[d,x,1.6],0x393931,.011,12)
 })
 const grips=token?.grips?.slice()||[false,false]
 let last=-999,grace=0,repeat=-1,voice=0,turned=0,waiting=false,ask=0,observed=false,source='',decided=-1
 const side=i=>i?'右':'左'
 const level=point=>{
   const angle=look(w.actor.p,world(point))-w.actor.yaw
   return Math.cos(angle)
 }
 const scan=()=>{
   const left=level(forks[0]),right=level(forks[1])
   if(Math.max(left,right)<.74)return -1
   return right>left?1:0
 }
 function key(k){
   const i=closest(plates,1.38),j=closest(forks,1.48)
   if(k==='q'){
     ask++;last=now();knock(0,true,.56)
     if(!grips.every(Boolean))say('我喊了一声小名','左边说到。右边也说到。<br>两边都拖着我妈平常爱拖的那个长音。',4.35)
     else if(now()<grace)say('电话线上','还在响，声音在往前走。',2.91,false)
     else{
       const which=scan();turned++
       say('风停了',which<0?'转身，林子在背后。':which===quiet?'这边连虫声都断了。':'一声，又一声。<br>我小时候最喜欢有人这么喊我。',3.89)
     }
     return
   }
   if(k!=='e')return
   if(i>=0){
     if(!grips[i]){grips[i]=true;knock(i?.9:-.9);grace=now()+4;A.room(.91)}
     say(plates[i][2],grips.every(Boolean)?'我手里的铁牌停了。远处还有一块在响。':'林夏把牌子按在掌心。<br>「另一块交给你，别松。」',4.5)
     return
   }
   if(j>=0){
     if(!grips.every(Boolean))return help('风吹着两块名牌。先听听风停了是什么样子。')
     if(now()<grace)return help('有一阵回声还在路上。')
     if(j!==quiet){
       if(decided===j)return fail('手里的牌已经不响了。走向还在喊你那一边，是在找它的回声。')
       decided=j;knock(j?.9:-.9)
       return say('隔着一棵树','「别走了，你妈找你。」<br>再按 E 应它。也可以退回去。',5.6)
     }
     A.room(1);face(forks[j],-.093);say('树丛背后','有人忍了很久，打了个喷嚏。<br>「我手都麻了。」',4.7)
     return finish('',4.45)
   }
   help('走到树牌或岔口，靠近一点。')
 }
 face(plates[0],-.15);say('林夏','「妈给你起的小名，你在外面讲过吗？」',4.16)
 function step(dt){
   const t=now(),both=grips.every(Boolean),i=closest(plates,1.38),j=closest(forks,1.48)
   if(decided!==j)decided=-1
   if(both&&t>=grace&&!observed){observed=true;A.room(.97);say('最后一块铁牌','明明没有风。那边还有人在叫我。',4.17)}
   for(let n=0;n<2;n++)nearBy[n].rotation.x=grips[n]?0:.138*Math.sin(t*4.17+n*.77)
   if(t>repeat){
     repeat=t+1.51+.27*Math.sin(t)
     const n=!both||t<grace?(voice++%2):1-quiet
     const p=both?forks[n]:plates[n],theta=look(w.actor.p,world(p))-w.actor.yaw
     if(!grips[n]||both){
       A.cue(1094,.517,.066+.022*level(p),-Math.sin(theta),831)
       A.cue(273,.351,.087,-Math.sin(theta),151)
     }
   }
   cast('girl',grips[0]?[2.95,-2.13]:[1.38,1.39],dt,{pitch:-.14})
   if(observed&&near(forks[quiet],2.49))cast('xu',[forks[quiet][0]+.58,forks[quiet][1]-.25],dt,{pitch:-.27})
   const direction=j>=0?j:scan()
   receipt('林中　／　铁牌',grips.map((pressed,k)=>plates[k][2]+'　'+(pressed?'握住':'擦响')).join('<br>')+(both?'<br><b>'+(t<grace?'余响未停':direction<0?'身后':side(direction)+'　'+(direction===quiet?'无声':'有人喊'))+'</b>':''))
   let lead=both?([6.1,0,'岔路',1.13]):plates[grips[0]?1:0]
   hud(!both?'让两棵树上的铁牌停下来':t<grace?'风停了。等余音散去。':'在岔路听两边的回应，选一条路',!both?'E 抓住名牌　·　Q 喊一声':j>=0?'E 走进这条路　·　Q 再听':'鼠标转向树牌　·　Q 听前面',lead)
 }
 return {step,key,checkpoint:()=>({grips,quiet}),get state(){return {quiet,grips,grace,observed,decided,look:scan()}}}
}
