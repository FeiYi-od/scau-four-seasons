import {read,save} from './volumes'

export function hospital(K,token){
 const {S,A,now,face,closest,near,fail,finish,soft,hud,receipt,say,record,help,knock,dark,lamp}=K
 const {group,box,disk,plaque,limit}=S
 const windows=[[3.91,-1.92,'一号窗',1.34],[3.91,1.92,'二号窗',1.34]]
 const bench=[1,-2.98,'陪同席',.63],seats=[],green=0x658f86,steel=0xa0b2ae
 const lamps=windows.map(([d,x,s])=>{
   const o=group(d,0,x);limit(d,x,.28,.84)
   box(o,0,.483,0,1.68,.95,.53,green)
   box(o,0,.964,.055,1.73,.065,.646,0xb9b49b)
   for(let i of [-1,1])box(o,i*.77,1.65,-.062,.066,1.46,.092,steel)
   box(o,0,1.65,-.17,1.51,1.286,.017,0x15201e)
   for(let i=-2;i<=2;i++)box(o,i*.165,1.309,-.05,.013,.36,.018,steel)
   box(o,0,1.121,-.055,1.54,.026,.039,steel)
   box(o,0,2.12,0,1.73,.374,.15,green)
   plaque(o,s,0,2.119,.086,.817)
   plaque(o,'夜诊　05',0,1.735,.022,.69)
   for(let j=0;j<3;j++)box(o,-.44+j*.443,.014,.849,.391,.013,.048,0xc9a962,true)
   return box(o,0,1.499,.012,.52,.023,.015,0x6cc381,true)
 })
 const bank=group(bench[0],0,bench[1]);bank.rotation.y+=1.57
 limit(bench[0],bench[1],.98,.29)
 for(let j=-1;j<2;j++){
   const o=group(0);bank.add(o);o.position.set(j*.605,.48,0);o.rotation.set(0,0,0)
   box(o,0,0,0,.535,.061,.5,green)
   const rest=box(o,0,.241,-.217,.539,.525,.067,green);rest.rotation.x=-.135
   box(o,0,.389,-.175,.23,.052,.017,0x223a35)
   for(let x of [-.211,.211])box(bank,j*.605+x,.238,0,.029,.467,.04,steel)
   seats.push(o)
 }
 let finding=token?.finding||[false,false],called=token?.called||[false,false],live=1
 let at=0,speaker=0,cut=false,probed=false,arm=-1,people=0,pressed=-1,prev=-1,answer=-999,arrival=0
 const chars=['请','林','夏','的','陪','同','人','到','窗','口']
 const duration=()=>soft()?6.8:4.7
 function ring(i){
   speaker=i;at=now();cut=probed=false;prev=-1
   A.cue(737,.39,.12,i?.91:-.91,710);arrival=1
 }
 function key(k){
   const i=closest(windows,1.42)
   if(i<0){
     if(near(bench,1.46)&&k==='e'){
       people=Math.max(1,people);pressed=now();knock(-.3,true);say('椅缝里','有人拿口香糖纸包着一张号。<br>「林夏，家属」。下面一张也是我。',4.5);return
     }
     if(k==='q')ring(speaker^1)
     else help('走近黄线。Q 能请那一扇重新叫号。')
     return
   }
   if(k==='q'){ring(i);return}
   if(k==='e'){
     if(i!==speaker||cut||now()-at>duration()){ring(i);return}
     knock(i?.68:-.68);probed=true;finding[i]=true;answer=now()
     if(i===live){
       cut=true
       say('二号窗　／　她把半截话咽了回去',called[i]?'「还敲？你手不疼我还嫌吵呢。」':'「知道了，别敲了。」',4.45)
       record('她在我敲的那个字停住，剩下的话没念。')
     }else{
       say('一号窗','她接着往下念。停顿的地方跟上次一模一样。',4.75)
       record('一号窗从头念到尾。')
     }
     called[i]=true;return
   }
   if(k==='1'){
     if(!finding[i])return help('先试一声。Q 重叫，E 趁她说话时敲玻璃。')
     if(i!==live){
       if(arm!==i){arm=i;say('一号窗','号纸被顶了回来。上头多了个「到」。<br>再按 1 仍把纸递给她。',4.8);return}
       return fail('她最后那几个字一个也没少。叫号时敲窗，看是谁肯把话咽回去。')
     }
     people=3;face(bench,-.24);A.room(1);save('pulse.both',finding.every(Boolean)?'1':'0')
     say('塑料椅','一张，两张，三张。<br>我坐过的那张空着。',3)
     return finish('',3.32)
   }
 }
 face(bench,-.261);say('靠墙的椅子','塑料弯下去的声音。<br>那儿根本没人。',3.7)
 function step(dt){
   const t=now(),i=closest(windows,1.42)
   if(i!==arm)arm=-1
   if(t>1.37&&!people){people=1;knock(-.73,true);pressed=t}
   if(!arrival&&t>3.66)ring(0)
   if(arrival&&t-at>duration()+1.57)ring(speaker^1)
   const speaking=arrival&&!cut&&t-at<duration()
   const n=Math.min(10,Math.max(1,Math.floor((t-at)/duration()*10)+1))
   if(speaking&&prev!==n){
     prev=n;A.cue(n%2?206:247,.14,.055,speaker?.71:-.71,134)
   }
   for(let j=0;j<2;j++)lamps[j].material.color.setHex(speaking&&speaker===j?0xf8ee9c:0x436358)
   for(let j=0;j<seats.length;j++)seats[j].position.y+=((.48-(j<people?.088:0))-seats[j].position.y)*Math.min(1,dt*6)
   if(speaking)lamp(windows[speaker],0xbdd6ce,2)
   const speech=!arrival?'请候诊':cut?'「别敲了。」':chars.slice(0,n).join('')+(speaking?'▏':'。')
   receipt('夜诊　05　／　陪同人',(!arrival?'':(speaker?'二':'一')+'号　')+'<b>'+speech+'</b><br>一窗　'+(finding[0]?'念完':'未敲')+'　　二窗　'+(finding[1]?'停住':'未敲'))
   const tip=i<0?(near(bench,1.46)?'E　看椅缝':'走近窗口　·　Q 换一边叫号'):'Q　重叫　·　E　'+(speaking&&i===speaker?'敲玻璃':'请她开口，再敲一次')+(finding[i]?'　·　1 递号纸':'')
   hud(finding.every(Boolean)?'把号纸交给肯停下来的人':speaking&&i===speaker?'现在敲窗，听她能不能被打断':'分别试试两个窗口的叫号',tip,windows[!finding[0]?0:!finding[1]?1:Math.max(0,i)])
 }
 return {key,step,checkpoint:()=>({finding,called}),rift(t){dark(t*.29);hud('陪同人请坐下。','「在。」',null);receipt('已就诊','一号窗<br><b>陪同　0 人</b>',true)},get state(){return {speaker,at,cut,finding,people,called}}}
}

export function lockers(K,token){
 const {S,A,xy,closest,face,now,hud,receipt,say,record,help,knock,lamp,dark,fail,finish,soft}=K
 const {box,plaque,disk,group,limit}=S
 const lockers=[[2.37,-3.26,'甲柜',1.34],[2.91,-.99,'乙柜',1.34],[2.34,1.23,'丙柜',1.34]]
 const marks=['／ ／','─　─','╲│╱'],voices=['叶片打在铁网上，转了三圈。','水滴落在搪瓷盆里。','指甲刚从塑料牌上拖过去。']
 const green=0x48594d,gold=0xbc8f52
 const doors=lockers.map(([d,x,label],i)=>{
   const o=group(d,0,x);limit(d,x,.32,.47)
   o.rotation.y+=i===0?.47:i===2?-.43:0
   box(o,0,.925,0,.961,1.85,.61,0x443936)
   const door=group(0);o.add(door);door.position.set(-.43,.94,.32);door.rotation.set(0,0,0)
   box(door,.43,0,0,.861,1.724,.059,green)
   for(let j=0;j<6;j++)box(door,.43,.57+j*.033,.032,.54,.014,.007,0x253629)
   plaque(door,label,.43,.331,.034,.47)
   disk(door,.72,.021,.082,.059,.093,gold).rotation.x=1.571
   for(let j=0;j<(i===2?3:2);j++){
     const line=box(door,.495+(j-1)*.052,.024-.059*j,.033,.009,.17,.008,0xdbb581,true)
     line.rotation.z=i===0?-.55:i===1?1.57:(j-1)*.5
   }
   const labelObj=plaque(door,'暂不领取',.474,-.255,.062,.57);labelObj.rotation.z=.163;labelObj.visible=false
   return {door,labelObj}
 })
 const order=token?.order?.slice()||[false,false,false]
 let back=!!token?.back,touched=token?.touched??false,why=-1,placed=-1,wait=-1,sequence=-1,last=-1,start=-99,reply=0,done=false
 const meter=['甲','乙','丙'],clock=now
 const source=i=>i===0?-.8:i===1?.05:.82
 function key(k){
   if(placed>=0)return
   const i=closest(lockers,1.51)
   if(k==='q'){
     touched=true;back=!back;A.tap(.55)
     say('塑料钥匙牌',back?'「暂不领取」　背面有三道从一点分开的刮痕。':'「请叫醒我」　没写时间。',4)
     return
   }
   if(i<0)return help('站到柜门前。Q 可以翻看手里的钥匙牌。')
   if(k==='e'){
     order[i]=true;last=i;start=clock();reply=0;why=-1;knock(source(i),true)
     say(meter[i]+'柜　／　门外的痕迹',marks[i]+'<br>'+voices[i],4.5);return
   }
   if(k==='2'){
     if(why!==i){why=i;knock(source(i),true);say('把手','拧不动。里面的人正在帮你拧。<br>再按 2 让它开门。',4.46);return}
     fail('登记处不收活物。你要做的事情，只需要碰柜门外面。');return
   }
   if(k!=='1')return
   if(!order[i])return help('先敲一声，再看门面上是怎么刮的。')
   if(!back){
     if(why===i)return fail('「请叫醒我」这面朝外，一松手，里面的人就要出来。')
     why=i;knock(source(i));return say('钥匙牌','「请叫醒我」朝着外面。<br>再按 1 挂上，或 Q 翻过来。')
   }
   if(i!==2){
     if(why===i)return fail('痕迹要能对上。这张钥匙牌背面有三道刮痕。')
     why=i;return say('门缝','塑料牌贴不平。有人在里面往外顶。<br>再按 1 强行挂上。')
   }
   placed=i;wait=clock();sequence=0;doors[i].labelObj.visible=true;A.room(1);knock(source(i))
   say('丙柜　／　很轻的一声','「哎呀，谢谢你。」',3.7)
   face(lockers[1],-.15)
 }
 face(lockers[1],-.116);A.cue(1422,.763,.17,0,1153);say('前台','铜铃在我手边，回话却从柜子里传来。',4.7)
 function step(dt){
   let t=clock(),i=closest(lockers,1.51),age=t-start
   if(why!==i)why=-1
   if(placed<0&&last>=0&&age>.36+reply*[.24,.55,.29][last]&&reply<3){
     const s=source(last)
     if(last===2)A.cue(1282,.321,.098,s,242)
     if(last===0)A.cue(125,.45,.24,s,74)
     if(last===1)A.cue(630,.261,.113,s,815)
     reply++
   }
   if(placed<0&&reply===3&&age>2.63){
     reply++;say(meter[last]+'柜　／　里面',['「我把风扇关了，你放我出来吧。」','「水开了，帮我开一下门嘛。」','「我不领。你给我把这个，反着挂回去。」'][last],4.3)
   }
   if(placed>=0){
     if(sequence<2&&t-wait>=4+.65*sequence){
       knock(source(sequence));A.cue(221,.48,.166,source(sequence),119)
       say(sequence===0?'甲柜':'甲柜　／　乙柜',sequence===0?'「哎呀，谢谢你。」':'「哎呀，谢谢你。」　「哎呀，谢谢你。」',3.5)
       sequence++
     }
     if(t-wait>6.45&&!done){done=true;return finish('另外两件行李也学会了说谢谢。')}
   }
   doors.forEach(({door},j)=>{
     const move=why===j?.019:placed<0&&last===j&&age<1.73?.008:0
     door.rotation.y=-move*(soft()?.45:1)*(1+.22*Math.sin(16*t))
   })
   if(i>=0)lamp(lockers[i],0xf1cd94,1.06)
   receipt('行李牌　／　'+(back?'背面':'正面'),'<b>'+(back?'暂不领取　╲│╱':'请叫醒我　＿时')+'</b><br>'+order.map((o,j)=>meter[j]+'　'+(o?marks[j]:'未查看')).join('<br>'),why>=0)
   const target=order.findIndex(v=>!v)
   hud(placed>=0?'我没和它说话。':target>=0?'敲三扇柜门，看看门外的刮痕':back?'找出和钥匙牌背面吻合的刮痕':'把钥匙牌翻过来，对一对痕迹',placed>=0?'':i<0?'靠近柜门　·　Q 翻牌':'E 敲柜门　·　Q 翻牌　·　1 挂牌　·　2 拧锁',lockers[target===-1?Math.max(i,0):target])
 }
 return {key,step,checkpoint:()=>({order,back,touched}),rift(t){dark(.32*t);hud('「麻烦你往里一点。」','门合上了。',null);receipt('寄存凭证','经手人　许禾<br>件数　4',true)},get state(){return {order,back,why,last,sequence,placed}}}
}

export function bunk(K,token){
 const {S,A,now,xy,face,near,closest,hud,receipt,say,record,help,knock,dark,lamp,models,fail,finish,soft}=K
 const {disk,box,group,plaque}=S
 const marks=[[1.61,-.13,'床梯',.09],[3.27,.23,'桌子下面',.1],[5.5,-.04,'阳台门槛',.12]]
 const bed=[2.01,-.52,'上铺',1.765],desk=[3.42,.41,'废草稿纸',.82]
 const prints=marks.map(([d,x],i)=>{
   const o=group(d,.033,x)
   const sole=disk(o,0,0,0,.066,.005,0x356ec3,true);sole.scale.z=2.36
   for(let a of [-.71,.67])box(o,0,.01,0,.011,.012,.186,0x9cc4ff,true).rotation.y=a
   for(let j=0;j<3;j++)box(o,.035*(j-1),.006,-.115,.018,.008,.022,0x9ccefb,true)
   o.rotation.y+=.37*(i%2?1:-1);return o
 })
 const cot=group(bed[0],0,bed[1])
 const phone=box(cot,0,1.76,0,.028,.16,.081,0x83c5ee,true)
 const paper=box(cot,.03,1.62,0,.004,.227,.168,0xeddfbf,true)
 const string=box(cot,.03,1.93,0,.009,.47,.009,0xeae2ce)
 const pen=group(desk[0],0,desk[1])
 box(pen,0,.812,0,.158,.008,.213,0xd4c9ad)
 box(pen,.036,.821,.01,.009,.011,.151,0x272d35).rotation.y=.34
 let lit=false,found=token?.found??0,mobile=!!token?.mobile,still=0,last=xy(),armed=-1,wait=-1,reply=-1,turn=-1,n=0,ghost=-1
 let heat=0,repeat=[],signal=0,line=-1,flipped=false,done=false
 const ar=[['梯子下面','湿拖鞋。线打在鞋帮上。'],['桌下','从外面一路走进来，椅子后缺了一步。'],['阳台','到门槛断了。脚趾却冲着床。']]
 const pocket=()=>turned()&&!lit&&still>.53
 const turned=()=>found===3
 function key(k){
   const t=now()
   if(reply>=0)return
   if(k==='q'){
     lit=!lit;A.tap(-.67);repeat.push([t+4,lit])
     if(lit&&!found)say('紫光下','一只鞋。一根蓝线。床帘上也映着我的手。',4.17)
     else if(!lit&&!mobile&&turned())say('室友','「别走了。你摸摸你的手机还在不在。」',4.34)
     return
   }
   if(mobile&&near(desk,1.16)&&k==='1'){
     if(armed<0){armed=t;knock(.59);return say('草稿纸','这行字已经有人写过。<br>再按 1，抄一遍「人齐」。')}
     return fail('有人已经替上铺报过到。把你真正想说的话写给室友。')
   }
   if(k!=='e')return
   if(!turned()){
     if(!lit)return help('Q 打开室友的紫光灯，往脚下看。')
     if(!near(marks[found],.91)){
       const j=closest(marks,.91)
       if(j>=0)return say(ar[j][0],ar[j][1],3.76)
       return help('光只能照清脚边一小块。')
     }
     const j=found++;say(ar[j][0],ar[j][1],4.1);knock(j===1?.72:-.8,true,.75)
     if(turned()){turn=t;face(bed,.034);A.room(1)}
     return
   }
   if(!mobile){
     if(!pocket())return help(lit?'手机的反光会被紫光盖住。':'先站稳，别让脚步声盖住它。')
     if(wait<0){
       wait=t;A.cue(104,.331,.21,-.48,81);say('我的裤袋','手机在。<br>我把它按灭了。',3.73)
       face(bed,.02)
     }
     return
   }
   if(!near(desk,1.16))return help('桌面上还有室友验算用的废纸。')
   if(lit)return help('字条上是两行我的影子。先关灯。')
   reply=t;face(bed,.043);A.tap(-.34)
   say('写给室友','「别说人齐。」<br>他指着我背后。',3.72)
 }
 face(marks[0],-.51);say('室友','「你刚才下来，是从哪边下来的？」',4.24)
 function step(dt){
   const t=now(),p=xy()
   still=Math.hypot(p[0]-last[0],p[1]-last[1])>.002?0:still+dt;last=p
   if(!near(desk,1.17))armed=-1
   heat=Math.max(0,Math.min(1,heat+(lit?dt*.79:-dt*1.51)))
   for(let j=0;j<3;j++)prints[j].visible=lit&&(near(marks[j],2.23)||found>j)
   if(lit){models.light.color.setHex(0x8974fe);models.light.intensity=2.86}
   else models.light.intensity=mobile?.82:1.17
   if(repeat.length&&t>=repeat[0][0]){
     let [,active]=repeat.shift()
     ghost=t;signal=active?1:0
     if(turn<0||t-turn>5)knock(-.69,true,.36)
   }
   if(signal&&t-ghost<2.7)lamp(bed,0x7e79e4,1.4,1.8)
   if(turn>=0&&t-turn>3.71&&!flipped&&wait<0){
     flipped=true;A.cue(135,.71,.16,-.65,96);say('阳台的风','上铺翻了个身。床帘上是我刚才摸床梯的手。',4.3)
   }
   phone.visible=wait>=0&&t-wait>=4
   if(phone.visible){
     lamp(bed,0x93e4ff,.96,1.74)
     if(!mobile){mobile=true;knock(-.81);A.cue(133,.76,.179,-.9,114);say('上铺　／　四秒后','枕头底下亮了一部手机。<br>我那部还在手里。',5)}
   }
   paper.visible=string.visible=reply>=0&&t-reply>=4
   if(paper.visible&&!done){
     const fall=Math.min(1,(t-reply-4)*1.89);paper.position.y=1.85-.41*fall
     string.position.y=paper.position.y+.228;paper.rotation.x=.074*Math.sin(t*4.2)
     if(!n){n=1;knock(-.52,true);say('上铺递下来一张纸','也是这四个字。底下还写了一行。',3.811)}
     if(t-reply>6.61){done=true;return finish()}
   }
   const target=found<3?marks[found]:!mobile||reply>=0?bed:desk
   let goal=found<3?'查鞋印　'+found+' / 3　·　'+marks[found][2]:reply>=0?'我把纸递给室友。':!mobile?wait>=0?'有人也在翻口袋。':'手机还在我身上吗？':'写张纸条，别让他答到。'
   const tip=found<3?'Q '+(lit?'关灯':'开灯')+'　·　E 查看脚下':reply>=0?'':!mobile?wait>=0?'':lit?'Q　关灯':'站定　·　E 摸口袋':lit?'Q 关灯':near(desk,1.16)?'E 写「别说人齐」　·　1 抄「人齐」':'走到室友的桌边'
   receipt('泰九　／　305',marks.map(([d,x,l],i)=>(i<found?'✓ ':'　')+l).join('<br>')+'<br><b>紫光灯　'+(lit?'亮':'灭')+'</b>'+(t-ghost<1.65?'　床帘 '+(signal?'亮':'暗'):''),mobile)
   hud(goal,tip,target)
 }
 return {key,step,checkpoint:()=>({found,mobile}),rift(t){dark(.36*t);receipt('泰九　305','屋里 4 人<br>门外 1 人',true);hud('「人齐了。」','室友把椅子挪回门口。',null)},get state(){return {lit,found,mobile,still,wait,reply,armed,signal}}}
}
