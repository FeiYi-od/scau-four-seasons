import {notice,noteText,clamp} from './props'
import {save} from './volumes'
export function counter(K,token){
 const {S,c,A,soft,xy,cast,near,closest,face,now,finish,fail,hud,record,receipt,say,help,knock,lamp,dark}=K
 const {box,plaque,disk,group,limit}=S
 const chime=[.14,1.13,'门口计数器',1.44],shelf=[.98,-3.43,'大件架',1.18],reader=[4.74,.08,'出库机',1.21],dock=[-1.19,-1.26,'卸货台',.92]
 const girl=[2.43,-1.86,'撑伞的人',1.52],way=[1.64,-.5,'货架过道',1.16]
 const avoid=limit(2.43,-1.89,.19,.38);avoid(false)
 const steel=0x364247,ivory=0xdacfb2,card=0xb68a5b,ink=0x24333d,blue=0x279cef
 const booth=group(chime[0],0,chime[1]);booth.rotation.y-=1.68
 limit(chime[0],chime[1],.31,.12)
 box(booth,0,1.12,-.08,.14,2.24,.12,steel)
 box(booth,0,1.48,.045,.53,.33,.15,ink)
 for(let i=-1;i<=1;i++)box(booth,i*.129,1.48,.13,.115,.207,.022,0x151818)
 const pad=plaque(booth,'0 0 1',0,1.48,.149,.48,'#fae3ba')
 const zero=plaque(booth,'0 0 0',0,1.48,.15,.48,'#fae3ba')
 plaque(booth,'入站人数',0,1.79,.01,.52)
 const bell=disk(booth,0,1.246,.18,.085,.12,0xc99a51)
 box(booth,0,1.044,.045,.37,.35,.02,ivory)
 plaque(booth,'夜班交接',0,1.1,.06,.355)
 for(let j=0;j<5;j++)box(booth,-.02,.99-j*.023,.056,.28-.09*(j%2),.006,.004,ink)
 const rack=group(shelf[0],0,shelf[1]);rack.rotation.y+=1.48
 limit(shelf[0],shelf[1],.66,.27)
 for(let i=-1;i<=1;i+=2)for(let j of [-1,1])box(rack,.64*i,.95,.24*j,.027,1.9,.035,steel)
 for(let y of [.19,.62,.98,1.53,1.88])box(rack,0,y,0,1.34,.043,.52,steel)
 for(let j=0;j<3;j++)for(let i=-1;i<=1;i++){
   const y=[.39,.805,1.69][j],h=[.34,.3,.26][j]
   box(rack,i*.41,y,0,.388,h,.413,[0x9a754a,card,0x7b695c][(i+j+1)%3])
   box(rack,i*.41,y,.211,.049,h,.007,ivory)
 }
 const carton=(side,color,label)=>{
   let o=group(0);rack.add(o);o.position.set(side*.314,1.142,0);o.rotation.set(0,.06*side,0)
   box(o,0,0,0,.505,.26,.38,card);box(o,0,.1,0,.531,.073,.407,0xc39b6c)
   box(o,0,.14,0,.033,.01,.421,color,true)
   box(o,0,.143,0,.535,.013,.026,color,true)
   box(o,0,0,.211,.03,.29,.012,color,true)
   plaque(o,label,.107,-.018,.218,.25)
   return o
 }
 const shoe=carton(-1,blue,'09 · 51'),fake=carton(1,0xb95441,'09 · 51')
 plaque(rack,'华山九栋　大件',0,1.5,.26,.73)
 const post=group(reader[0],0,reader[1])
 limit(reader[0],reader[1],.23,.34)
 box(post,0,.49,0,.57,.98,.39,steel)
 box(post,0,.972,.01,.7,.06,.51,ivory)
 box(post,0,1.245,-.173,.55,.52,.12,ink)
 plaque(post,'自助出库',0,1.39,-.109,.49)
 const led=box(post,0,1.137,-.1,.419,.011,.019,0xf07156,true)
 box(post,0,1.012,0,.33,.019,.27,ink)
 const paper=box(post,0,1.036,.19,.141,.004,.31,ivory,true);paper.rotation.x=.1
 const flap=group(dock[0],0,dock[1]);flap.rotation.y+=Math.PI
 limit(dock[0],dock[1],.22,.45)
 box(flap,0,.53,0,.91,1,.35,steel)
 box(flap,0,.861,.18,.55,.065,.02,0x131416)
 plaque(flap,'卸货　退联口',0,1.158,0,.77)
 box(flap,0,.827,.22,.58,.022,.11,card)
 // One opening on the actual diagonal path past the loading counter.
 const bay=[-1.54,-.183,'卸货帘',1.38],stripe=[-.92,-.177,'台前的白线',.11],gate=group(bay[0],0,bay[1])
 gate.rotation.y+=Math.PI
 const doorStop=limit(bay[0],bay[1],.065,.684)
 for(let j of [-1,1]){
   box(gate,j*.682,1.135,0,.071,2.27,.151,steel)
   limit(bay[0],bay[1]+j*.682,.075,.041)
   for(let k=0;k<4;k++)box(gate,j*.682,.29+k*.281,.085,.069,.105,.018,0xc79238,true)
 }
 box(gate,0,2.255,0,1.54,.175,.211,steel)
 const slats=group(0);gate.add(slats);slats.position.set(0,0,0);slats.rotation.set(0,0,0)
 for(let j=0;j<15;j++)box(slats,0,.083+j*.148,0,1.306,.147,.041,j%2?0x667676:0x677473)
 const hatchLight=box(gate,0,2.193,.112,.72,.024,.018,0xf16d46,true)
 const rules=plaque(gate,'勿二次扫码',0,2.035,.14,.64)
 const line=group(stripe[0],.014,stripe[1])
 for(let i of [-1,1]){
   box(line,i*.21,0,0,.34,.005,.04,ivory,true)
   box(line,i*.12,0,.046,.147,.007,.026,ivory,true).rotation.y=-i*.68
 }
 const inner=[1.14,-.188,'玻璃门里面',1.34]
 const signs=group(.09,0,.668)
 box(signs,.154,1.106,.015,.046,2.212,.05,steel)
 const glass=box(signs,.39,1.098,.015,.39,2.191,.01,0x729b98,true)
 glass.material.transparent=true;glass.material.opacity=.145;glass.material.depthWrite=false
 box(signs,.16,1.08,-.05,.017,.26,.095,ivory)
 limit(.09,.944,.041,.176)
 const note=notice(S,post,0,1.274,-.092,.493,.19,436)
 // Warm air, ink creeping across thermal paper, then the same sound behind you.
 const tailInk=Array.from({length:8},(_,i)=>box(post,0,1.044-i*.003,.127+i*.027,.114-i%3*.017,.002,.009,ink))
 const facingIn=()=>Math.cos(K.w.actor.yaw-S.yaw)>.68
 let raised=0,back=false,clear=-1,farewell=false,alarmed=false,inside=false
 function shutter(dt){
   const p=xy(),x=p[1],d=p[0],t=now(),e=t-exit
   const centered=Math.abs(x-bay[1])<.352
   const inBay=centered&&d<-1.12&&d>-1.93
   const insideNow=facingIn()
   if(d>-1.27&&d<-.16&&centered)inside=true
   back=insideNow&&centered
   if(rolled<3&&e>.31+rolled*.72){++rolled;A.cue(877,.36,.16,-.61,877)}
   if(bangs.length&&repeat<bangs.length&&e>=2.48+Math.min(1.55,(bangs[repeat]-bangs[0])*.6)){bellSound(.72);repeat++}
   if(e>1.61){
     const foot=[.54,.42]
     cast('girl',foot,dt,{umbrella:false,pitch:-.07})
     lamp(foot,0xeedfc5,1.23)
   }
   if(!farewell&&e>=2.37){
     farewell=true
     say('玻璃门里面',bangs.length?'我刚才拨过几次门簧，她也拨了几次。<br>「哥，你也没进来。」':'她拎着一只拆开的鞋盒。<br>「哥，你也没进来。」',3.43)
   }
   if(!alarmed&&e>6.48&&clear<0){
     alarmed=true;A.cue(621,.36,.1,.42,731)
     say('帘上的红线','帘下也有个扫码头。<br>纸箱抱在胸前，得背对着它往外退。',5)
   }
   // Keep the shutter raised until the entire body has cleared the threshold.
   const opening=clear<0&&((insideNow&&e>1.88&&d<.19&&centered)||(inBay&&raised>.83))
   raised=clamp(raised+dt*(opening?.92:-.76))
   if(clear<0&&inBay&&raised>.86)raised=Math.max(raised,.944)
   for(let j=0;j<slats.children.length;j++){
     const bar=slats.children[j],bottom=.009+j*.148+2.185*raised
     const h=Math.min(.147,2.219-bottom)
     bar.visible=h>0
     if(h>0){bar.scale.y=h/.147;bar.position.y=bottom+h*.5}
   }
   rules.visible=raised<.16
   hatchLight.material.color.setHex(opening?0x98dcbd:0xf86942)
   doorStop(raised<.934)
   if(clear<0&&d<-1.96&&inside&&Math.abs(x-bay[1])<.51&&raised>.9){
     clear=t
     A.cue(74,1.12,.16,.08,25)
     say('我的手机','妈妈把吹风机关了。<br>她说，「刚才谁在那头跟我说谢谢？」',3.32)
     finish(bangs.length?'她照我的样子，拨了'+['零','一','两','三','四','五'][bangs.length]+'下门簧。<br>从货架后面，根本看不见门。':'隔着玻璃，她正试着解开鞋盒上的蓝线。<br>盒子分明在我手里。',3.63)
   }
   const atLine=centered&&d<.16
   const target=clear>=0?null:atLine?[inner[0],x,inner[2],inner[3]]:stripe
   const hint=clear>=0?'':!atLine?'站到卸货台边的白线上　·　T 转向':!insideNow?'T　面向站内':e<1.88?'听倒车声':raised<.934?'等卷帘抬起':'S　背对扫码头，退过卷帘'
   receipt('入站　000',clear>=0?'已退联':(rolled?'倒车灯　'+['','●','● ●','● ● ●'][rolled]:'等待倒车')+'<br><b>'+(raised>.934?'卸货口　开':'卸货口　合')+'</b>')
   hud(clear>=0?'里面还有人。':!atLine?'把箱子带出卸货口':!insideNow?'转身，让箱子背向红光':raised>.934?'保持朝向，倒退出帘':'等帘子升起，别转身',hint,target)
 }
 let picked=!!token,flipped=token?.flipped??false,revealed=token?.revealed??false,stared=false,read=token?.read??false
 let denied=false,asking=0,bag=false,scanned=-1,outlets=0,opened=0,who=-1
 let pickTime=picked?0:9999,ringAt=0,tried=false,repeat=0,bangs:number[]=token?.bangs?.slice()||[],exit=-1,rolled=0
 // A voluntary test. No time limit and no penalty for ignoring the call.
 // The following chapter can tell an unanswered call from a rejected one.
 let call=token?.call||'',dialled=-1,quietUntil=-1
 const calling=()=>call==='dial'||call==='incoming'
 function phone(k,act){
   if(calling()){
     if(k==='q'){
       call='declined';quietUntil=now()+4.1
       say('已挂断','屏幕暗下去了。鞋盒里有人小声说，<br>「她挂了。换你接。」',4.1)
     }else if(k==='e'&&call==='incoming'){
       call='answered';quietUntil=now()+5.2
       knock(-.56,true,.58)
       say('林夏的号码','是我自己的声音。<br>「左脚在超市。你手里那只，别让她穿上。」',5.2)
     }
     return true
   }
   if(k!=='2'||call||act!==4||!picked||!opened||outlets)return false
   call='dial';dialled=now()
   knock(.36,true,.43)
   say('拨给林夏','她把两只手都摊开了。<br>我怀里的纸箱震了一下。',2.35)
   return true
 }
 const clock=()=>now()-pickTime
 const bellSound=(pan=1)=>{A.cue(1830,.59,.135,pan,1650);A.cue(1090,.44,.077,pan,795);ringAt=now()}
 function lastSlip(){
   read=true;record('夜班条　卷闸已落。玻璃门进一人翻一字。别把姓名给数字没记的人看。')
 }
 function display(){
   const top='门上　入站 00'+(exit>=0?'0':'1')
   const sheet=bag?'红线盒　寄往九栋':picked?(flipped?'代取底联':'林夏　姓名面')+' 朝外':'代取码　09 - 51 □'
   receipt(top,exit>=0?'卸货口　退联中':sheet+(picked?'<br><b>'+(outlets?'出库成功　× '+outlets:asking?'本人签收？':denied?'代取人　哥哥':'未签收')+'</b>':tried?'<br>铃响了，数字没动':''),outlets>1||!!asking)
 }
 function expose(){
   revealed=true;asking=1;who=now()
   A.room(1);knock(.48)
   say('伞底下','「林夏。」她念了一遍。<br>「哥，现在你可以把我给我了。」',5)
 }
 function sceneTarget(){
   if(outlets>1)return xy()[0]>2.7?way:dock
   if(outlets)return null
   if(!picked)return !bag&&!read&&!tried&&xy()[1]>-.85?chime:shelf
   if(!denied&&!asking&&opened&&clock()<6&&K.dist(reader)>1.95)return girl
   return xy()[1]<-1.48?way:reader
 }
 function key(k){
   if(exit>=0){
     if(k==='e'||k==='q')say('旧纸条的背面','「退联以后，抱好箱子，背朝卸货口。<br>让前面的光扫着名字，就又算一个了。」',4.19)
     return
   }
   const act=closest([chime,shelf,reader,dock,girl],1.32)
   if(phone(k,act))return
   if(k==='q'&&picked&&!outlets){
     flipped=!flipped;asking=0;A.tap(-.41)
     say('手里的鞋盒',flipped?'底联在外。手心里压着林夏两个字。':'姓名在外。小字写着「仅限本人」。',2.8,false)
     return
   }
   if(k==='q'&&act===0&&!picked){
     lastSlip();say('揭起塑封纸','数上没来的人，要件就说没取到。<br>别让她看见姓名。',6);return
   }
   if(k==='q'&&act===1&&!picked){
     if(bag){bag=false;A.tap();say('放回红线盒','寄件联。地址在学校里面。',3);return}
     bag=true;A.tap();say('红线盒','寄件人也叫林夏。收件人是我。<br>寄出时间在明天下午。',5);return
   }
   if(k==='1'&&picked&&opened&&act===4&&!outlets){
     if(denied)return
     if(!revealed||!asking)return expose()
     return fail('她出现时，计数器仍是 001。我却把写着林夏的盒子递给了她。听见她要件，可以按 E 回绝，Q 把姓名收在里面。')
   }
   if(k!=='e')return
   if(act===0){
     if(outlets>1){knock(.95);say('门缝','玻璃门外，一双手也在往里推。<br>「重复出库请走卸货台。」');return}
     if(outlets){say('正门','闸机正在核销。等指示灯熄灭。',2.5,false);return}
     tried=true;bellSound();if(bangs.length<5)bangs.push(now())
     lastSlip()
     say('门簧　／　入站 001','铃响了，数字没动。<br>「喇叭会自己响。认数。」',4.9);return
   }
   if(act===1&&!picked){
     if(bag){bag=false;say('红线盒','先放回去。妹妹说她打的是蓝色的十字结。',3.8);return}
     picked=true;pickTime=now();knock(-.66,true);A.room(1);lastSlip()
     say('纸箱里','有东西踢了一下纸板。胸前的吹风机停了。',2.45)
     return
   }
   if(act===4&&picked&&opened&&!outlets){
     denied=true;asking=0;A.room(.97);who=now()
     say('我','「没取到。」<br>她点点头，把手伸给我。',3.2)
     return
   }
   if(act===2){
     if(!picked)return help('两只鞋盒捆的线颜色不同。妈妈说，蓝线那只是她昨晚亲手系的。')
     if(outlets)return help('机器早就停了。票还湿着。')
     if(!flipped){
       if(asking)return fail('我把姓名朝外，又确认了「本人签收」。代取要用另一面。用 Q 翻出底联再扫。')
       expose();return
     }
     scanned=now();outlets=1;asking=0;A.cue(1085,.29,.174,.12,1132)
     say('出库机　／　一次','「出库成功。」<br>滚轮停了。',3.35)
     return
   }
   if(act===3){
     if(outlets<2)return help('退件口里面压着小纸条。「第二次响了再来。只撕底联。」')
     exit=now();save('parcel.name',revealed?'1':'0');save('parcel.rang',String(bangs.length));save('parcel.call',call)
     A.room(1);A.tap(-.69);say('卸货台','门上的数字翻回了零。<br>我人在里面。帘子下面，还亮着一道扫码的红光。',3.29)
     avoid(false)
     return
   }
   help('靠近要碰的东西。T 能帮你转身。')
 }
 if(picked){lastSlip();say('退回大件架','纸盒还在手上。门上仍是 001。');face(way)}
 else{bellSound();face(chime,-.09);say('玻璃门　／　咔嗒','门簧响了一声。入站人数从零翻到一。<br>妈妈还在给林夏吹头发。',5.1)}
 function step(dt){
   const t=now(),u=clock()
   for(let j=0;j<tailInk.length;j++)tailInk[j].visible=outlets>0&&t-scanned>.122*j
   note.paint(outlets*4+Number(asking)+2*Number(flipped),(g,w,h)=>{
     g.fillStyle='#112428';g.fillRect(0,0,w,h)
     const v=outlets>1?'重 复 出 库':outlets?'核 销 成 功':asking?'林夏  /  本人':flipped?'代 取 联':'自 助 出 库'
     noteText(g,v,w*.5,h*.31,42,outlets>1?'#ef927a':'#a2cbbb','center')
     noteText(g,outlets>1?'请到卸货台退联':outlets?'本人尚在站内':'姓名面  /  底联',w*.5,h*.71,24,'#edd1a0','center')
   })
   pad.visible=exit<0;zero.visible=!pad.visible
   bell.rotation.z=Math.sin((t-ringAt)*29)*.22*Math.exp(-4*(t-ringAt))
   shoe.visible=!picked;fake.visible=!bag;paper.visible=outlets>0
   led.material.color.setHex(outlets===2?0xb23b33:outlets?0x8afc99:0xf1714a)
   if(exit>=0)return shutter(dt)
   if(picked&&u>1.7){
     avoid(true)
     if(!opened){opened=1;A.cue(105,.6,.21,.85);say('货架那一头','「哥，找着了吗？」',3.45);if(!outlets&&K.dist(reader)>1.95)face(girl,-.075)}
     if(opened===1&&u>5.55&&!outlets&&who<0&&!calling()&&t>quietUntil){opened=2;bellSound(-.86);say('自助机','「收件人本人已到店，请当面交还。」<br>来时那扇门没有动。',5.2)}
     if(who>=0&&t-who>3.4&&!outlets&&!stared&&!calling()&&t>quietUntil){stared=true;say('胸前的手机','「妈，拿根皮筋给我。」<br>伞底下，她的指头刚好捏成了一个圈。',5)}
     const want=-1.97+Math.max(-.21,Math.min(.33,(xy()[1]+2)*.18))
     const speed=Math.max(-.42,Math.min(.42,(want-girl[1])*3))
     girl[1]+=speed*dt
     cast('girl',girl,dt,{umbrella:true,rings:2,speed:Math.abs(speed),pitch:-.055})
     lamp(girl,0xe6f2ce,1.2,1.61)
     if(u<2.4&&!soft())K.models.light.intensity*=.75
   }
   if(calling()){
     if(call==='dial'&&t-dialled>=2.4){
       call='incoming';knock(-.24,true,.62)
       say('来电　／　林夏','屏幕上有两个林夏。<br>我还在拨给她。她也在拨给我。',4.6)
     }
     const incoming=call==='incoming'
     receipt('门上　入站 001','呼出　林夏<br><b>'+(incoming?'来电　林夏':'正在呼叫')+'</b>',incoming)
     hud(incoming?'我没挂。怎么又打进来一个？':'听听铃声是从哪儿来的',incoming?'E 接听　·　Q 挂断':'Q 挂断',girl)
     return
   }
   if(outlets===1&&t-scanned>=4){
     outlets=2;A.cue(1085,.29,.174,-.66,1132);knock(-.62,true,.71);A.room(1)
     say('抱在手里的纸箱','「出库成功。」<br>这一声贴着我的胸口。',5.27)
   }
   const act=closest([chime,shelf,reader,dock,girl],1.32)
   const target=sceneTarget()
   let summary='',tip=''
   if(!picked){
     if(bag){summary='核对红线盒的寄出时间';tip=act===1?'E / Q　放回红线盒':'回到大件架，把红线盒放回去'}
     else if(target===chime){summary='试试门铃和入站数字是不是一回事';tip=act===0?'E　试门簧　·　Q　揭开塑封纸':'走到玻璃门旁的计数器'}
     else {
       summary='在大件架找林夏说的蓝线鞋盒'
       tip=act===1?'E　拿蓝线盒　·　Q　看红线盒':act===0?'E　试门簧　·　Q　揭开塑封纸　·　T 转向大件架':'WASD 走到大件架　·　靠近后检查'
     }
   }else if(outlets===1){
     summary='只扫过一次。等机器核销。'
     tip='先别走，留意出库次数'
   }else if(outlets===2){
     summary='重复出库　·　带着原件去退底联'
     tip=act===3?'E　退底联，留下箱子':target===way?'从货架过道往门口折返':'去卸货台　·　别再扫箱子'
   }else{
     summary=asking?'机器把这次代取当成了本人签收':target===girl?'她进来时，门上数字变了吗？':target===way?'穿过货架间的过道，去出库机':'替林夏办出库　·　核对朝外的一面'
     tip=act===4&&opened&&!denied?'E　说没取到　·　1　'+(asking?'把盒子递给她':'给她看姓名')+'　·　Q 翻面':
       act===2?'Q　翻面　·　E　'+(asking?'确认本人签收':'扫朝外的一面'):
       act===0?'E　拨门簧　·　Q　翻面':'Q　翻转鞋盒　·　T　转向'
   }
   if(picked&&opened&&act===4&&!call&&!outlets)tip+='　·　2 回拨林夏'
   display()
   hud(summary,tip,target)
 }
 return {step,key,checkpoint:()=>({flipped,read,revealed,bangs,call:calling()?'':call}),rift(t,dt){
   dark(t*.32);cast('girl',girl,dt,{umbrella:false})
   receipt('取件成功','入站　001<br>出站　001<br><b>遗留物　哥哥</b>',true)
   hud('数字翻到零了。','我还在门里面。',null)
 },get state(){return {call,picked,read,flipped,revealed,denied,asking,bag,outlets,scanned,tried,bangs,girl,exit,raised,inside,clear,back,rolled,repeat}}}
}
