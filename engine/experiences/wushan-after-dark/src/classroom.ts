import {read,save} from './volumes'
import {board,notice,noteText,cable,clamp} from './props'
import {look} from 'ws/kernel/math'

export function stacks(K,token){
 const {S,xy,now,A,closest,face,cast,receipt,hud,say,help,fail,finish,soft,knock,record}=K
 const {group,box,limit,plaque}=S
 const books=['园林树木','电工基础','普通地质','应用数学','校园图志']
 const times=['周二　23:59','周三　00:01','周二　23:56','周二　23:59','周二　23:57']
 const ink=['借出四次　每年九月一号','还书人　许禾　四年前','还书人　许禾　今年','补印　旧单已浸水','代还　无签名']
 const order=[1,0,3,4,2]
 const points=books.map((name,j)=>[2.31+j*2.18,1.927,name,1.09])
 const rack=group(6.67,0,1.927);rack.rotation.y-=Math.PI/2
 limit(6.67,1.927,5.47,.23)
 for(let i=0;i<6;i++)box(rack,5.45-i*2.18,.964,0,.041,1.93,.422,0x67412c)
 for(let i=0;i<5;i++)box(rack,0,.133+i*.438,0,10.93,.039,.498,0x735539)
 const volumes=points.map(([d,x,title],j)=>{
   const o=group(d,0,x);o.rotation.y-=Math.PI/2
   for(let y of [.318,.758,1.636]){
     box(o,0,y,0,2.03,.316,.33,y===.318?0x32463b:0x6e453c)
     for(let col=0;col<9;col++)box(o,(col-4)*.213,y,.17,.007,.293,.009,0xb89862)
   }
   const b=group(0);o.add(b);b.position.set(0,1.195,.062);b.rotation.set(0,0,0)
   box(b,0,0,0,.275,.331,.251,[0x6b8868,0x755337,0x665250,0x405167,0x805f2a][j])
   box(b,0,.038,.129,.233,.137,.011,0xe0dac2)
   plaque(b,title,0,.037,.137,.233)
   plaque(o,'0'+(j+1)+'　'+title,0,1.848,.252,1.04)
   const slip=notice(S,o,-.471,1.203,.245,.559,.332,410)
   slip.paint(j,(g,w,h)=>{
     g.fillStyle='#e1dbc7';g.fillRect(0,0,w,h)
     noteText(g,'归还　　0'+(j+1),23,52,36);noteText(g,times[j],23,128,46)
     g.fillStyle='#635a48';g.fillRect(22,80,w-44,2)
     noteText(g,'阅毕请推回',22,h-38,26,'#8c4935')
   })
   const led=box(o,.55,1.155,.231,.072,.059,.02,0x574838,true)
   return {b,led}
 })
 let sorted=token?.sorted?.slice()||[],seen=token?.seen?.slice()||Array(5).fill(false)
 let mirrored=token?.mirrored?.slice()||Array(5).fill(false),hand=-1,arm=-1,error=0,anim=-9,clue=-1,late=false,pressed=-1,show=-1
 const stamp=i=>'0'+(i+1)+'　'+times[i]
 function key(k){
   const i=closest(points,1.54)
   if(k==='1'){
     if(!sorted.length)return help('本架还没收过书。')
     const j=sorted.pop();hand=-1;A.tap();return say('取回上一本',books[j],2.18,false)
   }
   if(i<0)return help('在右手这排书架前，走近书脊。')
   if(k==='q'){
     seen[i]=true;hand=hand===i?-1:i
     if(hand===i){mirrored[i]=true;knock(.48,true,.47);say('翻开「'+books[i]+'」',ink[i]+'<br>'+stamp(i),4.62);record(stamp(i))}
     else{A.tap(.2);say('书脊朝外',stamp(i),2.74,false)}
     return
   }
   if(k!=='e')return
   if(sorted.includes(i))return help('这本已经归架了。按 1 可以抽回最后一本。')
   if(!seen[i]){seen[i]=true;say('借书单',stamp(i)+'<br>纸浸过水。按 Q 能翻到洇过去的那面。');return}
   const need=order[sorted.length]
   if(i!==need){
     error++;anim=now();pressed=i;A.cue(113,.54,.22,.61,52)
     if(error>=2&&arm===i&&!soft())return fail('同一刻归还，保留上架时的原顺序。周三的零点比周二夜里晚，先收回最晚那本。')
     arm=i
     return say('架子夹住了我的小指',times[i]===times[need]?'相同的两张单，按原来书架的先后。':error===1?'「这本回来以后，还有人来过。」<br>先找最后回来那本。':'「再看一眼日期。找 '+times[need]+'。」',4.98)
   }
   if(i===1&&!mirrored[i])return help('许禾压住了书脊。「翻过来。你看这一页。」')
   A.tap(.63);anim=now();sorted.push(i);hand=-1;arm=-1;error=0
   if(sorted.length===1)say('许禾','「我带过的第一批新生，上个月穿着学士服来还书了。」',5.37)
   else if(sorted.length===3)say('电话里　／　同一个班长','「许禾？她昨天帮我看过包。」<br>我发了张照片给他。他问这是谁。',5.41)
   else if(sorted.length===5){A.room(1);say('借书单对面的纸','「谁借这本书，帮我把照片撕下来。」',4.7);return finish('',4.47)}
   else say('归还',books[i]+'　／　'+times[i],2.56,false)
 }
 face(points[0],-.155);say('许禾','「谁最后来，还书机先吐谁的单。」<br>她的小指怎么伸也伸不直。',5.17)
 function step(dt){
   const i=closest(points,1.54),t=now()
   if(i!==arm)arm=-1
   if(i!==hand)hand=-1
   if(i>=0&&i!==show){show=i;seen[i]=true;record(stamp(i))}
   for(let j=0;j<5;j++){
     const {b,led}=volumes[j]
     const z=sorted.includes(j)?-.064:hand===j?.234:.054
     b.position.z+=(z-b.position.z)*Math.min(1,dt*9)
     b.rotation.y=(hand===j?.29:0)+(pressed===j?.055*Math.sin((t-anim)*28)*Math.exp(-4*(t-anim)):0)
     led.material.color.setHex(sorted.includes(j)?0xb3d796:i===j?0xe8b973:0x544739)
   }
   const next=points.findIndex((p,j)=>!seen[j])
   const ref=next>=0?next:Math.max(0,points.findIndex((p,j)=>!sorted.includes(j)))
   receipt('回单　／　'+sorted.length+' 本',books.map((_,j)=>(sorted.includes(j)?'✓ ':'　 ')+(seen[j]?stamp(j):'0'+(j+1)+'　未看')).join('<br>'),t-anim<.67&&arm>=0)
   cast('xu',[10.71,-.46],dt,{pitch:-.23})
   hud(i<0?'按时间从晚到早归架　'+sorted.length+' / 5':books[i]+'　·　'+times[i],i<0?'沿着书架找　·　T 转向':'Q 翻看对页　·　E 推回　·　1 抽回上一本',points[ref])
 }
 return {key,step,checkpoint:()=>({sorted,seen,mirrored}),get state(){return {sorted,seen,mirrored,hand,arm,error}}}
}

export function picture(K,token){
 const {S,w,A,xy,now,face,cast,receipt,hud,say,help,fail,finish,knock,ui,soft,world}=K
 const {box,disk,group}=S
 const photo=[9.94,0,'合影《全勤》',1.56]
 const frame=board(S,photo,0,3.29,1.87,1.49)
 const marks=[[3.49,.02],[6.31,0],[4.15,-1.53]]
 const whole=group(4,.014)
 for(let y of [3.56,6.32,4.21])for(let i=-2;i<=2;i++)box(whole,i*.74,0,4-y,.714,.005,.025,0xb9ab88)
 const overlay=document.createElement('div')
 overlay.className='focuser';ui.el.querySelector('.marginalia').appendChild(overlay)
 overlay.innerHTML='<i></i><b></b><small>135　　F 2.8　　1 / 60</small>'
 const ret=overlay.querySelector('b')
 let stage=token?.stage??0,held=false,miss=0,blink=-1,end=false,check=-1
 const cap=['学生胸前的值班牌','镜头后面的一只手','玻璃里腾出来的位置']
 function data(){
   const [d,x]=xy(),[z,u]=marks[Math.min(2,stage)]
   const parallel=x-u,long=d-z
   const dot=Math.cos(look(w.actor.p,world(photo))-w.actor.yaw)
   return {parallel,long,dot,fit:Math.abs(parallel)<(soft()?.68:.55)&&Math.abs(long)<(soft()?.68:.49)&&dot>.75}
 }
 function key(k){
   if(k==='q'){
     held=!held
     if(held)face(photo,-.031)
     A.tap(.67);return
   }
   if(k!=='e')return
   if(!held)return help('先按 Q 举起取景器。放下也能看原照。')
   if(!data().fit){
     if(++miss>4&&!soft())return fail('先走到对应砖缝。两只圆圈合拢后按 E 曝光。最后一张要退开中央。')
     knock(.27);return say('磨砂玻璃','两个人还叠在一起。移动脚步，等轮廓重上。',3.17,false)
   }
   knock(.37,true,1.21);blink=now();miss=0;stage++
   if(stage===1)return say('合影　／　第六个学生','衣服上有颗扣子系错了。<br>我妹每次洗衣服，都会来帮我系好那颗。',5)
   if(stage===2){A.room(.95);return say('镜头后面','那只手的小指弯不回去。<br>许禾说，「你往后退，别挡在正中。」',5.41)}
   end=true;held=false;cast('xu',[8.11,1.48],.016)
   say('我从取景器中央退开','第六个人空出来了。一个男生戴着我的车钥匙。',4.7)
   return finish('',4.8)
 }
 face(photo,-.058)
 say('美术馆　／　全勤','六个人的眼睛都在看同一个地方。<br>掌镜的那位站在哪儿？',5.42)
 function step(dt){
   const t=now(),{parallel,long,dot,fit}=data(),[d,x]=xy()
   overlay.hidden=!held
   ret.style.transform='translate('+clamp(-parallel*57,-110,110)+'%,'+clamp(long*41,-110,110)+'%)'
   overlay.classList.toggle('locked',fit)
   K.dark(t-blink<.16?.56:0)
   const px=clamp((x+1.53)*32,-78,92),pxY=clamp((d-4.15)*19,-56,50)
   frame.paint([Math.round(px),Math.round(pxY),stage,held].join('|'),(g,w,h)=>{
     g.fillStyle='#c8bea0';g.fillRect(0,0,w,h)
     g.fillStyle='#635d51';g.fillRect(24,23,w-48,h-87)
     for(let i=0;i<9;i++){
       g.fillStyle=i%2?'#504e43':'#827662'
       g.fillRect(25+i*74,24,62,h-88)
     }
     g.fillStyle='#383834';g.fillRect(25,h-188,w-50,122)
     for(let j=0;j<6;j++){
       const h0=136+17*Math.sin(j*5.43),cx=97+j*104
       g.save();g.translate(cx,h0)
       g.fillStyle=j===5&&end?'#633a35':j%3===1?'#3c4543':'#ccc4aa'
       g.beginPath();g.moveTo(-47,116);g.lineTo(-41,42);g.lineTo(-17,20);g.lineTo(19,20);g.lineTo(42,40);g.lineTo(48,116);g.fill()
       g.fillStyle='#b19772';g.beginPath();g.ellipse(0,-4,26,36,0,0,7);g.fill()
       g.fillStyle='#302c29';g.beginPath();g.ellipse(-2,-24,29,24,.18*j,Math.PI*.8,Math.PI*2.09);g.fill()
       g.fillRect(-14,-8,7,3);g.fillRect(6,-8,7,3);g.fillRect(-5,12,10,2)
       g.fillStyle='#e4d1a3';g.fillRect(9,45,22,15)
       if(j===5){
         g.fillStyle='#3b2b1b';for(let k=0;k<3;k++)g.fillRect(k===1?3:-5,55+18*k,4,4)
         if(end){g.strokeStyle='#fdcd76';g.lineWidth=5;g.beginPath();g.arc(-27,101,12,0,7);g.stroke();g.fillStyle='#f6bb6b';g.fillRect(-34,110,6,36)}
       }
       g.restore()
     }
     if(stage>=1){
       for(let j=0;j<(stage>1?2:1);j++){
         g.save();g.globalAlpha=j?.46:.89;g.translate(536+(j?px:0),105+(j?pxY:0))
         g.fillStyle='#302f29';g.fillRect(-60,-43,93,50)
         g.fillStyle='#9c8c72';g.beginPath();g.arc(-15,-20,21,0,7);g.fill()
         g.fillStyle='#c9ad8c';g.fillRect(17,-31,31,42)
         for(let z=0;z<4;z++)g.fillRect(15+z*9,z===3?-67:-41,6,z===3?40:17)
         g.fillStyle='#e7dfbb';g.fillRect(42,-60,6,11)
         g.restore()
       }
     }
     const sheen=g.createLinearGradient(119+px*2,0,468+px*2,h)
     sheen.addColorStop(0,'#d9f2e111');sheen.addColorStop(.53,'#d3e8e057');sheen.addColorStop(.59,'#d4ecf11f');sheen.addColorStop(1,'#d4ecf100')
     g.fillStyle=sheen;g.fillRect(24,24,w-48,h-89)
     noteText(g,'全　勤　 ／　 九月一日    '+(end?'重印 · 04':'接驳志愿队'),w/2,h-31,23,'#363229','center')
   })
   cast('xu',[8.17,1.89],dt,{yaw:S.yaw+Math.PI})
   let dir=Math.abs(long)>.47?long<0?'往前走':'往后退':Math.abs(parallel)>.52?parallel>0?'向左让开':'向右一点':dot<.75?'转向照片':'再靠近一点'
   receipt('展览　／　第 '+Math.min(3,stage+1)+' 张',end?'第六个人换了。':(held?'取景':'肉眼')+'<br><b>'+(!held?'原照':fit?'轮廓重合':dir)+'</b>')
   hud(end?'原来一直是她在照相。':(held&&data().fit?'已对准　·　':'对准　')+cap[stage],end?'':held?'WASD 调位置　·　E 曝光　·　Q 放下':'Q 举起取景器　·　T 转向合影',photo)
 }
 return {step,key,checkpoint:()=>({stage:Math.min(2,stage)}),get state(){return {stage,held,miss,...data()}}}
}

export function rollcall(K,token){
 const {S,xy,now,A,near,face,cast,receipt,hud,say,record,help,fail,finish,soft,knock,lamp}=K
 const {group,box,limit,plaque}=S
 const home=[.76,.05,'楼梯间',1.32],door=[12.11,.48,'后门',1.36]
 const plates=Array.from({length:4},(_,i)=>{
   const d=2.2+i*3.1,o=group(d,0,.738);o.rotation.y-=1.22
   box(o,0,1.721,0,.71,.321,.043,0x4e624f)
   const tag=plaque(o,['601 教室','603 教室','605 教室','晚课后门'][i],0,1.721,.025,.682)
   return {d,o,tag,signal:box(o,0,1.503,0,.391,.023,.032,0x473735,true)}
 })
 const sign=group(.21,0,.739);sign.rotation.y-=1.421
 plaque(sign,'六楼　南廊',0,1.39,0,.69)
 const end=group(12.71,0,.727);end.rotation.y-=Math.PI/2
 const receiver=notice(S,end,0,1.411,0,.845,.572,512)
 const transcripts=[
  ['林夏。','我妹吹了声口哨。里面也想吹。没吹响。','司机　04。','一张椅子轻轻往后退。「到。」'],
  ['许禾。','教室里有人说，早就来了。','司机　04。','「我来。」一张，一排，又一排。全是我自己的嗓子。'],
  ['林夏。','室友问，谁在她床上答的到。','司机　04。','黑板擦落回讲台。老师敲了两下空桌面。']
 ]
 let stage=token?.stage??0,spoken=-1,line=-1,answered=false,warning=0,returning=false,reset=-99,second=0,at=0,mark=0,hear=false,late=-99
 function play(j){
   if(line>=j)return
   line=j;spoken=now();const s=transcripts[stage][j]
   if(j===0){A.cue(616,.618,.14,.34,575)}
   else if(j===1){knock(.73,true,.52);A.cue(873,.235,.066,.85,976)}
   else if(j===2){A.room(.97);A.cue(123,.79,.21,-.73,89)}
   else{
     answered=true
     if(stage===2){knock(.9);second=now()+.31}
     else {A.cue(132,.87,.2,.87,66);if(stage===1&&!soft())A.hiss(-.9)}
     record('第'+(stage+1)+'遍　04 号　'+s)
   }
   say(['点名','教室里面','点名　／　靠窗的座位',stage===2?'没人回答':'门板后面'][j],s,j===3?5.86:3.31)
 }
 function key(k){
   const [d,x]=xy()
   if(k==='q'&&line>=0){const i=line;line--;play(i);return}
   if(k!=='e')return
   if(d<2&&answered){
     if(stage===2)return say('楼梯间','楼下有人在打球。刚才的空位还在等我。',4.6)
     at=now();stage++;answered=false;warning=0;line=-1;returning=false;face(door,-.077)
     A.tap(-.76);A.room(.71);knock(.56,true)
     say('楼层牌',stage===1?'下了一层。六楼。教三南廊。':'又下了一层。六。<br>「这回让他点空一次。」',5.03)
     return
   }
   if(!near(door,1.74))return help('楼梯口和教室后门在走廊的两头。')
   if(!answered)return help('许禾捂住了我的嘴。「听他点完。」')
   if(stage<2){
     if(!warning++){knock(.63);return say('门把手','里面有人也在拧门。「我替你上过了。」<br>还开吗？再按 E 推门，转身可以回去。',5.7)}
     return fail('教室里已经有一个你在。自己走回楼梯间再下楼。门里确实空了一声，才能进去。')
   }
   A.room(.49);knock(-.57,true);say('楼下','篮球撞在水泥地上。总算不是头顶了。',4)
   return finish('',4.1)
 }
 face(door,-.067)
 say('晚课补点名','教三六楼。我把手指抵在门板上，暖的。',4.23)
 function step(dt){
   const [d,x]=xy(),t=now()
   if(second&&t>=second){second=0;knock(.83)}
   if(line<0&&d>1.8)play(0)
   else if(line===0&&d>3.7&&t-spoken>1.39)play(1)
   else if(line===1&&d>7.46&&t-spoken>1.91)play(2)
   else if(line===2&&d>10.46&&t-spoken>(stage===2?3.35:1.84))play(3)
   for(let j=0;j<4;j++)plates[j].signal.material.color.setHex(j===line?answered?0xf6c290:0x96e7ca:0x4c4941)
   if(stage===1&&line>=2&&line<4&&d<10.3){
     cast('man',[11.36,-.096],dt,{pitch:-.19})
   }
   if(stage===1&&answered&&mark<5&&t-spoken>.62+.62*mark){
     mark++;A.cue(154+mark*7,.518,.136,mark%2?-.64:.85,82)
   }
   if(near(door,1.83))hear=true
   if(!returning&&answered&&d<9.4){returning=true;A.cue(86,.58,.21,-.67)}
   receiver.paint(stage+'/'+line,(g,w,h)=>{
     g.fillStyle='#e1dcca';g.fillRect(0,0,w,h);noteText(g,'晚课补点名',39,57,36)
     noteText(g,'林　夏　　　 到',37,134,34)
     noteText(g,'许　禾　　　 到',37,199,34)
     noteText(g,'司机 04　　 '+(answered&&stage<2?'到':'　'),37,268,36,'#8d382e')
   })
   if(near(door,2))lamp(door,0xffe091,1.4)
   receipt('教三　／　六楼　南廊','司机 04　'+(answered?stage===2?'<b>＿＿</b>':'<b>到</b>':line===2?'点名中':'未点')+'<br>座椅　'+(answered?['响了一次','还在拖动','没动过'][stage]:'安静'))
   const where=answered&&d>=2?home:door
   const post=near(door,1.74)
   const choice=answered&&(d<2||post)
   const task=!answered?'走到教室外，等点名结束':'门里有人代答吗？决定进门或下楼'
   hud(task,choice?(d<2?'E 下楼　·　Q 重听':'E 推门　·　T 转向楼梯间　·　Q 重听'):
     post?'在门外等一等　·　Q 重听':'沿走廊走　·　T 转向　·　Q 重听',where)
 }
 return {step,key,checkpoint:()=>({stage}),rift(t){K.dark(.29*t);hud('「你来替谁？」','「我来替我。」',null);receipt('教学楼','第七层　·　04 室',true)},get state(){return {stage,line,answered,warning,returning}}}
}
