import {read,save} from './volumes'
import {notice,noteText,cable,clamp,board} from './props'
import {look} from 'ws/kernel/math'
import {bus} from './cabin'

export function washline(K,token){
 const {S,A,now,xy,near,face,cast,hud,say,help,receipt,knock,finish,fail,soft}=K
 const {box,group,disk,limit}=S
 const rail=[2.55,-.86,'收衣叉',1.42],last=[10.68,-1.74,'晾衣绳末端',1.52]
 for(let [d,x] of [rail,last]){
   const g=group(d,0,x);limit(d,x,.084,.097)
   disk(g,0,1.116,0,.033,2.232,0x405554)
   disk(g,0,2.057,0,.104,.11,0x9f7642).rotation.z=1.57
 }
 const line=cable(S,[2.55,-.86,2.04],[10.68,-1.74,2.04],0xcdaf8e,.014,20)
 const lever=group(rail[0],0,rail[1]);disk(lever,.139,.795,0,.023,1.59,0x917455)
 for(let s of [-1,1])box(lever,.14+.053*s,1.62,0,.031,.18,.034,0x917455).rotation.z=s*.43
 const shirts=[0x788984,0xbf966d,0xd8d9c7,0x394648,0x587782].map((color,j)=>{
   const o=group(0)
   for(let x of [-1,1]){
     const a=box(o,x*.148,-.131,0,.344,.021,.014,0x8f7659);a.rotation.z=-.37*x
     box(o,x*.31,-.276,0,.222,.269,.073,color).rotation.z=.53*x
   }
   box(o,0,-.481,0,.509,.706,.081,color)
   box(o,0,-.145,0,.142,.073,.086,0x616555)
   if(j===2){
     box(o,.104,-.467,.044,.158,.166,.016,0xafb7af)
     box(o,.099,-.362,.042,.126,.102,.008,0xb85b3b,true).rotation.z=.093
   }
   return o
 })
 let started=!!token,stage=token?.stage??0,echo=-1,pull=0,grip=0,noticed=false,bits=0,disturbed=0,unheld=-999,gesture=-1,returned=false,end=-1,waive=false
 const peg=()=>[7.22-3.65*pull,-1.365+.43*pull,'白色短袖',1.61]
 function key(k){
   const t=now()
   if(k==='e'){
     if(!started){
       if(!near(rail,1.31))return help('先拿晾衣绳这头的收衣叉。')
       started=true;A.tap();face(last,.017);say('许禾','「先轻轻地勾。风一停，你也试试松手。」',4.7)
       return
     }
     if(stage<2)return help('对面收，你先松手。别硬拉，听听那头什么时候肯放。')
     if(!near(peg(),1.68))return help('沿绳子靠近白色短袖。')
     if(pull<.86)return help('等握力松了，再按 1 收下最后一段。')
     end=t;A.room(.68);say('许禾','「别剪，是我的衣服。」<br>她自己走了过去。头一回，有什么东西主动给她让了路。',5.54)
     return finish('',5.38)
   }
   if(!started)return help('收衣叉还在柱子上。')
   if(k==='1'){
     if(echo>=0||grip>.52&&stage<2){
       if(++disturbed>=3&&!soft())return fail('越往回拉，对面越收紧。先松手，等那头主动放开，看绳子的软硬。')
       A.cue(277,.36,.16,.38,135);return say('绳结','绳子勒进晾衣叉。再绷就断了。',3.19)
     }
     if(stage<2){
       grip=.89;pull=stage*.287+.141;knock(-.49,true);return
     }
     pull=Math.min(1,pull+.22);grip=.47;knock(.41,true,.68)
   }
   if(k==='2'){
     if(grip<.58||echo>=0||stage>=2)return help('绳已经松了。')
     grip=.02;unheld=t;echo=t+4;noticed=true;A.room(.97)
     say('晾衣绳','我把叉子放下。绳还在往对面收。',3.76,false)
   }
   if(k==='q'){
     if(stage===1&&grip<.35&&echo<0){
       stage=2;pull=.67;grip=0;A.cue(121,.483,.18,-.72,58);gesture=t
       say('林夏拿起剪子','刀口还没碰到绳。<br>那边先把手缩了回去。',4.85)
     }else if(stage===0)help('先试试收、松，看那头会不会照做。')
     else if(stage===1)help('等绳子松下来，让她看得清。')
   }
 }
 face(rail,-.068);say('启林南　／　太阳雨','「我那年怎么没收到你的字条？」<br>「你收到过，拿它包剃须刀了。」',6.17)
 function step(dt){
   const t=now()
   if(echo>0&&t>=echo){
     knock(.73,true);echo=-1;stage=1;grip=.07;pull=.286
     say('屋顶另一头','跟着我一收一松，刚好隔了四秒。<br>「哥，要不让它看见我手里的剪子？」',5.03)
   }
   if(grip>.45&&stage===2)grip*=Math.exp(-dt*.7)
   const sag=.213-.174*grip
   line.draw([2.55,-.86,2.04],[10.68,-1.74,2.04],sag,.017*Math.sin(t*2.86))
   for(let j=0;j<5;j++){
     const d=7.22+(j-2)*1.39-pull*(j===2?3.65:j<2?3.73:1.11),f=Math.max(.044,(d-2.55)/8.13)
     const o=shirts[j];o.visible=(d>2.81&&(j!==2||end<0))
     o.position.copy(line.rod.position);o.rotation.set(0,S.yaw,0)
     o.translateX(-.86-.88*f);o.translateZ(-d)
     o.position.y+=2.04-sag*4*f*(1-f)
     o.rotation.y+=1.47+.087*Math.sin(t*2.41+j)
     o.rotation.x=(echo>=0?.31:.111)*Math.sin(t*2.76+j*.75)
   }
   lever.visible=!started
   cast('xu',[6.6,-.365],dt,{pitch:-.066})
   if(gesture>=0&&t-gesture<3.9)cast('girl',[3.31,.68],dt,{pitch:-.14})
   if(end>=0)hud('一张票根，从她胸袋里露出来。','',null)
   else hud(!started?'拿晾衣叉，找那件白色短袖。':stage<2?(echo>=0?'等绳子自己停下来':grip>.52?'绳子绷紧了，试试松手':stage?'试试让对面先躲开':'收一下，松一下，试试对面的反应'):'趁绳子肯松，把衣服接回来。',!started?'靠近 E 拿衣叉':stage===2?'1 收绳　·　E 取下短袖':'1 收　·　2 松　·　Q 请林夏举起剪子',started?peg():rail)
   receipt('晾衣绳',!started?'尚未收取':(echo>0?'往对面去':grip>.5?'拉紧':'松弛')+'<br><b>收回　'+Math.round(pull*100)+'%</b>',disturbed>0&&grip>.6)
 }
 return {key,step,checkpoint:()=>({stage}),get state(){return {started,stage,grip,pull,echo,disturbed,end}}}
}

export function seats(K,token){
 const {S,A,xy,near,face,cast,now,hud,say,help,receipt,record,finish,fail,soft,knock}=K
 const {box,group,plaque,limit,disk}=S
 const screen=[10.42,2.51,'迎新放映幕',1.82],film=board(S,screen,-.117,4.88,2.61,1.75)
 const spots=[[2.16,.22,'第一排',1.01],[4.86,1.37,'第二排',1.01],[7.35,.221,'末排',1.01]]
 const raw=[
   [['雨没停。她已经端着鞋站起来了。',2],['外面开始落雨。左脚的鞋带断了。',0],['鞋干了。人还没散。',4]],
   [['她蹲下，借蓝线穿过左脚的断口。',1],['她伸手交鞋，脚背上已经有个结。',2],['左脚鞋带又断一次。',0]],
   [['雨停。人先走了。鞋还在地上。',4],['人群还没让开。她又蹲下。',1],['她站起来，把补过的那只递回林夏。',3]]
 ]
 const target=[1,0,2],fold=token?.fold??0
 const chairs=spots.map(([d,x,n],j)=>{
   const row=group(d,0,x)
   const hinge=group(d,0,x),legs=[],stop=limit(d,x,.272,.282),stack=limit(d,x+.543,.28,.128)
   let seat,back
   for(let c=-2;c<=2;c++){
     const a=c*.989,m=c?row:hinge
     if(c!==0)limit(d,x+a,.242,.275)
     for(let off of [-1,1]){
       for(const side of [-1,1]){
         const leg=box(m,a+off*(side===1?.215:.188),.349,0,.022,.746,.023,0x687676)
         leg.rotation.x=side*.36
         if(!c)legs.push([leg,side])
       }
     }
     const rest=box(m,a,.746,.17,.523,.292,.044,0x5d4034)
     rest.rotation.x=.138
     const panel=box(m,a,.441,0,.549,.053,.473,0x8b533b)
     if(!c){seat=panel;back=rest}
   }
   plaque(row,n,.989,.81,.229,.431)
   return {seat,stop,stack,legs,hinge,back,d,x}
 })
 let stage=fold,pick=0,focus=false,flash=-20,tries=0,match=[...target.slice(0,fold)],closed=false,raised=0,pressAt=-2,done=false
 const behind=[8.61,1.58,'拍片人身后',1.2]
 function key(k){
   const t=now()
   if(stage===3){
     if(k==='e'&&near(behind,1.33)){
       done=true;A.room(.93);say('镜头后面','「这位同学，回到宿舍没有？」<br>他把每一张确认单垫在另一张上写。',4.92)
       return finish('',5.08)
     }
     return help('过了最后一排，到拍片的同学背后。')
   }
   if(!near(spots[stage],1.55))return help('要从白线中间走。先靠近下一排中间那张折椅。')
   if(k==='q'||k==='1'||k==='2'){
     pick=(pick+(k==='1'?2:1))%3;focus=true;knock(-.45,true,.63)
     say('停格　／　'+(pick+1),raw[stage][pick][0],4.44,false);return
   }
   if(k!=='e')return
   if(pick!==target[stage]){
     if(++tries>3&&!soft())return fail('找出鞋带断开、蹲下穿蓝线、起身还鞋的次序。画面的雨会停，动作不能倒着来。')
     A.cue(97,.683,.14,.58,61);flash=t
     return say('后排有人说话',['「鞋还没坏，她蹲下去干什么？」','「她还蹲着。别让她站起来。」','「谁把修好的鞋拿走了？」'][stage],4.3)
   }
   match.push(pick);pressAt=t;knock(.63,true,1.28);A.cue(611,.278,.113,.34,172)
   say('我说了声借过',['我前面的空椅子收起来了。','她的小指弯不直。是许禾。','「我想还给她。站里每次都说本人来过了。只好把两只分开寄。」'][stage],4.98)
   stage++;focus=false;pick=0;tries=0
 }
 face(spots[Math.min(2,stage)],-.125);say('红满堂　／　散场','草地上排着几行空折椅。<br>片子里的学生全在倒着往里挤。',4.71)
 function step(dt){
   const t=now(),s=Math.min(2,stage),on=near(spots[s],1.55)
   for(let j=0;j<3;j++){
     const {seat,stop,stack,legs,hinge,back,d,x}=chairs[j]
     const age=j>=stage?0:j===stage-1?t-pressAt:1
     const close=clamp(age*5),turn=clamp((age-.12)*4.25),u=clamp((age-.234)*4)
     const side=u*u*(3-2*u)
     seat.rotation.x=close*1.538;seat.position.z=-.087*close;seat.position.y=.441+.12*close
     back.rotation.x=.138*(1-close);back.position.z=.17-.095*close
     for(const [leg,sign] of legs){leg.rotation.x=sign*(.36-.285*close);leg.position.y=.373*Math.cos(leg.rotation.x)}
     S.set(hinge,d,0,x+.543*side);hinge.rotation.y+=turn*Math.PI*.5
     stop(side<.946,d,x+side*.22);stack(side>.33)
   }
   const shot=stage>2?3:raw[s][pick][1]
   film.paint([shot,Math.floor(t*5)%8,stage].join(':'),(g,w,h)=>{
     g.fillStyle='#131515';g.fillRect(0,0,w,h)
     for(let y=9;y<h;y+=25){g.fillStyle='#cec2ab';g.fillRect(7,y,13,13);g.fillRect(w-20,y,13,13)}
     g.fillStyle='#897c68';g.fillRect(31,16,w-62,h-32)
     for(let i=0;i<13;i++){
       let c=55+i*52
       g.fillStyle=i%2?'#5a574e':'#373637';g.beginPath();g.arc(c,113+11*Math.sin(i),19,0,7);g.fill()
       g.fillRect(c-21,129+11*Math.sin(i),42,120)
     }
     g.fillStyle='#bea579';g.fillRect(31,226,w-62,h-241)
     g.fillStyle='#3a3433'
     let py=shot===1?221:117,px=317+shot*7
     g.beginPath();g.arc(px,py,29,0,7);g.fill();g.fillRect(px-39,py+17,79,Math.min(115,290-py))
     g.fillRect(431,73,68,178);g.beginPath();g.arc(465,68,27,0,7);g.fill()
     g.lineWidth=12;g.strokeStyle='#403738';g.beginPath();g.moveTo(px+20,py+38);g.lineTo(shot===3?459:405,shot===3?199:278);g.stroke()
     g.fillStyle='#3b8099';g.fillRect(383,shot===3?204:274,69,17)
     if(shot===1||shot===2||shot===3){
       g.strokeStyle='#437fc7';g.lineWidth=4;g.beginPath();g.moveTo(405,shot===3?211:283);g.lineTo(438,shot===3?192:253);g.stroke()
     }
     if(shot<3)for(let i=0;i<77;i++){
       g.fillStyle='#efefde60';g.fillRect(38+(i*181)%652,(i*479+Math.floor(t*5)%8*40)%(h-50)+20,1,12)
     }
     noteText(g,'09.01    '+['散 场','补 鞋','断 带','归 还','空 镜'][shot],63,h-41,18,'#f1e6d4')
   })
   if(stage===3)cast('man',[9.14,.46],dt,{yaw:S.yaw+2.9,pitch:-.44})
   const cue=stage===3?'确认单下面还垫着什么？':on?raw[s][pick][0]:'沿白线挤过去，看看断的是哪只鞋。'
   receipt('散场　／　修复 '+stage+' 格',stage===3?'镜头外':('停格　'+(pick+1)+' / 3<br><b>'+['鞋带是怎么断的','她蹲下去做什么','她站起来给了谁'][s]+'</b>'))
   const prev=stage?spots[stage-1]:null
   const through=prev&&xy()[0]<prev[0]+.56?[prev[0]+.72,prev[1]-.07,'折椅间',.57]:null
   hud(cue,stage===3?'走到拍片人的背后　·　E 看登记单':on?'1 / 2 前后拨片　·　E 说借过':'靠近这一排的空位　·　T 转向',through||(stage===3?behind:spots[s]))
 }
 return {key,step,checkpoint:()=>({fold:stage}),get state(){return {stage,pick,match,tries}}}
}

export function sheets(K,token){
 const {S,A,now,xy,near,face,hud,receipt,say,record,help,knock,finish,fail,soft,lamp}=K
 const pt=[6.98,.09,'阅档灯箱',1.38],mid=[3.5,.04,'里间',1.31]
 const view=board(S,pt,0,1.84,1.28,1.38)
 const rows=[
   ['01　司机签字','01　舍长签字','04　紫荆夜班','许禾　05','擦痕　无'],
   ['02　报站完毕','02　楼道熄灯','二十三点五十六','零点已过','浅印　左右相反'],
   ['03　车已清空','03　全寝到齐','四站　司机确认','十三栋　六人间','重印　最后一捺压穿纸背'],
   ['04　交还钥匙','04　代收雨具','早班　未签名','一把红伞','擦痕　无']
 ]
 const bottom=['林夏','司机 04','许禾','寝室长']
 const header=['上联　行车交接','下联　夜间查寝','对光看背面','硬纸板夹层']
 let mode=token?.mode??0,light=token?.light??false,selected=0,looked=token?.looked??[false,false,false],errors=0,blocked=false,collected=0,show=0
 const tilt=()=>mode<3?rows[selected][mode===2?4:mode]:bottom[selected]
 function key(k){
   if(!near(pt,1.64))return help('走到灯箱前对光。字间的缝要放在眼前才看得清。')
   if(k==='q'&&mode<3){
     mode=(mode+1)%3;A.tap(.48);looked[mode]=true;face(pt,-.064)
     say(header[mode],mode===2?'印泥的蓝色从纸背透了出来。':'页脚　车队与宿舍共用一张硬纸板。',2.81,false);return
   }
   if(k==='1'||k==='2'){
     selected=(selected+(k==='1'?3:1))%4;knock(-.35,true,.29);blocked=false;return
   }
   if(k==='q'&&mode===3){
     light=!light;knock(.45)
     say('夹层下面',light?'底纸薄得透亮。有人把笔迹错开半个字，描过一遍。':'底下的纸没印表头。',3.98);return
   }
   if(k!=='e')return
   if(mode<3){
     if(!looked.every(Boolean)||mode!==2)return help('先翻两联，对光看背面。Q 翻页。')
     if(selected!==2){
       if(blocked&&!soft())return fail('沿一整行对齐两张表。哪一行盖在上一张纸上的章，最后一笔落到了下联？')
       blocked=true;return say('许禾','「手摸得到那一捺。你摸到的这个，只到第一张。」',4.22)
     }
     mode=3;selected=0;blocked=false;A.room(.98);A.tap()
     say('蓝粉沾了一手','「车已清空」恰好压在「全寝到齐」上面。<br>下面还有一张纸，没有表头。',5.17)
     return
   }
   if(!light)return help('翻起夹层对光，按 Q。')
   if(selected!==2){
     if(++errors>=3&&!soft())return fail('把底纸掀起来，找没有被人描过第二次的名字。')
     return say('底纸','这个名字看起来重影。有人写了两次。',3.42)
   }
   collected=now();save('carbon.lift','1')
   say('我把薄纸从簿子里抽出来','楼道里好多扇一直关着的门，一起开了一条缝。',4.92)
   return finish('最早那一张底稿上，许禾的名字只有一遍。',5.28)
 }
 face(pt,-.052);say('校档案馆','蓝粉在手指肚上，一碰又沾到下一张。',4.42)
 function step(dt){
   const up=near(pt,1.64),t=now()
   if(up&&mode<3)looked[mode]=true
   if(up)lamp(pt,0xffdd9c,1.41)
   view.paint([mode,selected,light,!!collected,blocked].join('/'),(g,w,h)=>{
     g.fillStyle=mode===3&&light?'#f1edd0':mode===2?'#aab7b3':'#d1c6ac';g.fillRect(0,0,w,h)
     noteText(g,header[mode],36,51,36,'#2b3340')
     noteText(g,'09 01　夜班登记',w-32,48,22,'#514839','right')
     for(let j=0;j<4;j++){
       const y=112+85*j
       if(selected===j){g.fillStyle='#7d483031';g.fillRect(20,y-9,w-40,78)}
       g.fillStyle='#505558';g.fillRect(20,y-9,w-40,2)
       if(mode<2){noteText(g,rows[j][mode],41,y+29,32);noteText(g,rows[j][mode+2],369,y+29,27)}
       else if(mode===2){
         noteText(g,rows[j][0],46,y+22,26,'#333a42')
         noteText(g,rows[j][1],46,y+52,24,'#4e5d88')
         noteText(g,rows[j][4],313,y+32,26,'#192950')
       }else{
         noteText(g,bottom[j],69,y+29,33,'#223158')
         if(light&&j!==2)noteText(g,bottom[j],81,y+27,33,'#3a5688b3')
         if(j===2)g.strokeRect(362,y+4,195,47)
       }
     }
     if(mode!==3||!light){
       g.save();g.translate(626,322);g.rotate(-.276)
       g.strokeStyle='#744338';g.lineWidth=6;g.strokeRect(-46,-52,92,106)
       noteText(g,'清',0,-19,36,'#744338','center');noteText(g,'点',0,21,36,'#744338','center');g.restore()
     }
   })
   if(collected&&show<5&&t-collected>.51*(show+1)){knock(show%2?-.8:.66,true);show++}
   receipt(header[mode],mode===3?'<b>'+tilt()+'</b><br>'+(light?(selected===2?'单笔迹':'复写两遍'):'纸背未掀'):('第 '+(selected+1)+' 行<br><b>'+tilt()+'</b>'))
   hud(!up?'把调度单和查寝单叠起来。':mode===3?'谁的名字只写了一遍？':'哪一行的章落到了下面？',!up?'向里走，靠近亮着的灯箱':'Q 翻面　·　1 / 2 选行　·　E '+(mode===3?'抽底纸':'查印泥'),xy()[0]<2?mid:pt)
 }
 return {key,step,checkpoint:()=>({mode,light,looked}),get state(){return {mode,light,looked,selected,blocked,collected}}}
}

// The chase has its own vehicle instance. Geometry and paint are shared with
// the shuttle the player drove. All distances refer to its surveyed front
// edge (-2.70 m), not the centre or a pair of floating lamps.
export function garage(K,token){
 const {S,w,view,models,A,xy,world,face,near,cast,now,receipt,hud,say,help,knock,lamp,fail,finish,soft}=K
 const {box,group,disk,limit,plaque}=S
 const stranger=[-1.52,-1.77,'左边的台阶',1.47],terminal=[.96,-1.25,'闸机总开关',1.16]
 const advance=[7.62,14.31,21.12],switches=advance.map((d,i)=>[d,-1.12,'闸 '+(i+1),1.16])
 const g=group(-6.7),v=view.bindings.get(bus).mesh.clone(true)
 v.position.set(0,0,0);v.quaternion.identity();v.visible=true;v.matrixAutoUpdate=true;v.updateMatrix();g.add(v)
 const bodyStop=limit(-6.47,0,2.69,1.017)
 const wheels=['wheelRL','wheelFL','wheelRR','wheelFR'].map(n=>v.getObjectByName(n)).filter(Boolean)
 const lights=[-1,1].map(s=>{
   const bulb=disk(g,s*.513,.557,-2.684,.092,.037,0xffedbb,true);bulb.rotation.x=1.571
   const strip=box(g,s*.535,.033,-4.53,.638,.012,3.78,0xded39a,true)
   strip.rotation.y=-s*.09;strip.material.transparent=true;strip.material.depthWrite=false;strip.material.opacity=.26
   return [bulb,strip]
 })
 const gates=switches.map(([d,x,n],i)=>{
   const o=group(d,0,-1.35);limit(d,-1.35,.25,.16)
   box(o,0,.561,0,.31,1.127,.4,0x5a605f)
   box(o,0,1.148,0,.41,.083,.431,0xc09d46)
   plaque(o,n,0,1.382,.042,.56)
   const light=box(o,0,.994,.21,.171,.075,.047,0xec9752,true)
   const gate=group(d-1.31,0,-1.61)
   limit(d-1.31,-1.61,.171,.154)
   box(gate,0,.469,0,.272,.941,.291,0xd2a056)
   const h=group(0);gate.add(h);h.position.set(0,.877,0);h.rotation.set(0,0,1.466)
   for(let j=0;j<12;j++)box(h,.131+j*.256,0,0,.257,.122,.075,j%2?0x963c35:0xe7dcc2)
   return {h,light,block:limit(d-1.31,-.073,.052,1.54),line:d-1.31}
 })
 gates.forEach(b=>b.block(false))
 const post=group(terminal[0],0,terminal[1]);limit(.96,-1.25,.17,.17)
 box(post,0,.691,0,.33,1.364,.311,0x596056)
 plaque(post,'启动分闸',0,1.374,.173,.64)
 disk(post,0,1.157,.166,.074,.043,0x9b251e).rotation.x=1.57
 for(let x of [-2.04,2.21])box(group(10,.023,x),0,0,0,.041,.012,29,0xdfb466,true)
 let started=!!token,chase=token?0:9999,stage=0,flashes=2,flash=-50,front=-3.77,speed=0,alarms=0,brake=-99,ahead=0,signal=-1
 let warning=0,last=-1,ending=-1,approach=0,reason=0,reported=false,arm=0
 let drop=[-1,-1,-1],halt=0,sound=0,played=0,backward=false
 const nearSwitch=()=>stage<3&&Math.abs(xy()[0]-advance[stage])<.938&&xy()[0]>gates[stage].line+.49&&Math.abs(xy()[1]+1.12)<1.63
 const vantage=n=>[advance[n],-.248,'闸 '+(n+1),1.07]
 function key(k){
   const [d,x]=xy(),t=now()
   if(k==='e'&&!started){
     if(!near(terminal,1.64)){
       if(near(stranger,1.81)){face(stranger,-.06);say('校队外套','「那天打疼你没有？」<br>「他们现在只听得见我干过最多的事。」',6);return}
       return help('靠近左侧总开关。')
     }
     started=true;chase=t;A.room(.94);A.cue(134,.93,.22,-.74,60)
     face(vantage(0),-.105)
     say('校队外套','「往上跑，三道杆子都得落下。」',3.62)
     return
   }
   if(stage===3){
     if(k!=='e'&&k!=='1')return
     if(t-ending<3.6)return help('他这次有别的话要说。')
     save('garage.return',k==='e'?'1':'0');reported=true
     say('我',k==='e'?'「走。你自己去签。」':'我把笔留在闸机上。',3.45)
     return finish(k==='e'?'他手心是干的，蹭了我一手圆珠笔油。':'有个人把那支笔捡了起来。',3.73)
   }
   if(!started)return
   if(k==='q'){
     if(t-flash<1.81)return help('电容还在冷却。')
     if(!flashes)return help('灯不亮了。看前面，靠近闸机拉杆。')
     flashes--;flash=t;A.cue(917,.527,.145,.31,185);speed=0
     if(!soft())K.ui.pulse(true)
     say('后视镜','就是我在泰九开的那辆。<br>方向盘左边的校队外套里没有人。',2.88,false)
     return
   }
   if(k!=='e')return
   if(!nearSwitch())return help('过了杆再拉。开关在左手边，走近一点。')
   if(front>gates[stage].line-.33){
     speed=0;flash=t-.53
     front=Math.min(front,d-.54)
     return fail('人先过，车头还没过的时候落杆。听见轮胎声，可以按 Q 让它停下。')
   }
   A.tap(-.73);knock(-.54,true,1.39);drop[stage]=t
   gates[stage].light.material.color.setHex(0x97ebae);stage++
   if(stage===3){
     ending=t;speed=0;A.room(1);face([17.63,-1.78],-.059)
     say('地库','最后一道杆子落下来。终于安静了。',3.27)
   }else face(vantage(stage),-.117)
 }
 face(started?vantage(0):stranger,-.07)
 if(!started)say('坡道底下　／　校队外套','「我说过好多回。你每次听见的，是不是『师傅，爆胎了』？」',6.27)
 function step(dt){
   const [d,x]=xy(),t=now(),u=t-chase,finished=stage===3
   if(!started){
     cast('man',stranger,dt,{pitch:-.079})
     if(near(terminal,1.93))lamp(terminal,0xf4be71,1.55)
   }
   for(let j=0;j<3;j++){
     const b=gates[j],age=t-drop[j],close=drop[j]>=0&&(j===2||age<3.02)
     b.h.rotation.z+=clamp((close?.011:1.466)-b.h.rotation.z,-dt*2.29,dt*2.28)
     b.block(b.h.rotation.z<.91)
   }
   const carOn=started&&u>.6
   const freeze=t-flash<(soft()?4:3.08)
   if(carOn&&!finished){
     if(u>1.91&&played<1){played=1;A.cue(464,1.1,.183,.58,76);K.record('先亮灯，再听见轮胎蹭地，车才追上来。')}
     let gate=gates.find(b=>b.h.rotation.z<1.27&&b.line>front-.05)
     speed=freeze||u<3.09?0:Math.min(soft()?1.283:1.867,speed+dt*1.631)
     const next=front+dt*speed
     if(gate&&next>=gate.line-.296){front=gate.line-.296;speed=0}
     else front=next
     const gap=d-front
     if(gap<.768||d>advance[stage]+1.87){
       if(gap<.768){front=d-.768;return fail('它贴上来了。两次闪光能让车暂时停下。W 前进，按住 Shift 加速。')}
       return fail('刚经过的分闸还亮着黄灯。走过杆子一点就按 E，绿灯亮了再跑。')
     }
     if(t>sound){
       sound=t+clamp(gap*.059,.22,.78)
       A.cue(48+speed*13,.598,.143+clamp(1-gap/9)*.073,x>.1?-.38:.35,34)
     }
     if(gap<5.56&&!freeze){models.light.color.setHex(0xffbc7e);models.light.intensity=2.51}
     if(gap<3.8&&warning<stage+1){warning=stage+1;knock(-.27,true);say('轮胎声','就在我后面。',1.48,false)}
   }
   bodyStop(true,front-2.70,0)
   S.set(g,front-2.7,.015)
   for(const wheel of wheels)wheel.rotation.x-=speed*dt/.285
   for(const [bulb,strip] of lights){bulb.visible=strip.visible=carOn&&!finished;strip.material.opacity=freeze?.084:.281}
   if(carOn)lamp([front-.13,0],0xffeabc,freeze?.73:3.45,.58)
   if(finished){
     const e=t-ending
     cast('man',[18.45,-1.03],dt,{pitch:-.12})
     if(e>3.38&&!reason){reason=1;say('校队外套','「我能不能也算未归？」',7.31)}
     receipt('紫荆　04','三道闸都落了。')
     hud('终于能听清他说什么。',e>=3.6?'E 回去牵他　·　1 把笔留给他':'',null)
     return
   }
   const range=Math.max(0,d-front)
   receipt('体育馆地库',!started?'总开关　关闭':('车头　<b>'+range.toFixed(1)+' m</b><br>分闸　'+stage+' / 3　闪光 '+flashes+'<br>'+(freeze?'车辆停住':!carOn?'启动中':u<1.91?'车灯亮了':u<3.09?'轮胎声':'车辆接近')),range<4)
   hud(!started?'听他把话说完，再走到总开关。':nearSwitch()?'拉下分闸！':'越过栏杆再拉左闸　·　还剩 '+(3-stage)+' 道',!started?'T 转向总开关　·　E 启动':'W 前进　·　Shift 跑　·　E 拉闸　·　Q 闪光',!started?terminal:vantage(stage))
 }
 return {key,step,checkpoint:()=>({started:true}),rift(t){
   K.dark(t*.36);receipt('车内广播','04　下一班<br><b>有位</b>',true);hud('有人把校队外套披到我身上。','车厢里的人全叫我师傅。',null)
 },get state(){return {stage,started,chase,flashes,front,drop,speed,ending,range:xy()[0]-front,ready:nearSwitch()}}}
}

export function blossom(K,token){
 const {S,w,xy,now,near,face,cast,A,say,hud,receipt,record,help,finish,fail,soft,knock}=K
 const {group,disk,box,ring}=S
 const stops=[6.47,12.56,18.71],names=['许禾','晚班司机　04','林夏']
 const lines=['「先别帮她说。她还没走到。」','「你不用应。你就在我旁边。」','「我还在路上。跟我哥在一起。我们走得有点慢。」']
 const end=[24.13,.037,'花径尽头',.53]
 for(let i=0;i<3;i++){
   const o=group(stops[i],0,-1.64)
   disk(o,0,1.45,0,.028,2.9,0x475951)
   box(o,0,2.82,0,.246,.168,.223,0x3f4a47)
   disk(o,.11,2.74,.09,.103,.151,0x8e886d).rotation.x=1.18
 }
 const petals=group(12,.031,0)
 for(let i=0;i<38;i++){
   let b=box(petals,1.98*Math.sin(i*7.67),.004,.609*i-11.46,.069,.009,.154,i%4?0x9d554b:0xbb8176)
   b.rotation.y=i*2.42
 }
 let stage=0,walk=1.44,waiting=-1,late=false,tempt=0,second=false,answer=false,accepted=false,off=-1,last=-9,lastWalk=0
 let wrote=[],finished=false
 const girl=()=>[walk,1.09,'林夏',1.39]
 const next=()=>[stops[stage]??end[0],.05,'路灯',1.33]
 const here=()=>stage<3&&Math.abs(xy()[0]-stops[stage])<1.82&&Math.abs(xy()[1])<2.36
 function key(k){
   if(k!=='e')return
   if(stage===3)return help('还有几步，和她一道走完。')
   if(!here()||waiting<0)return help('走到灯下，离她近些。让她自己到。')
   if(!answer){
     if(++tempt>1&&!soft())return fail('别替她接那声「到」。广播会重复旧的话。她抬起头说完，才能把整句记下。')
     return say('林夏把我的笔尖按住','「别老替我做决定。」',3.41)
   }
   knock(.48,true,.47);wrote.push(lines[stage]);record(lines[stage])
   stage++;waiting=-1;answer=second=false;tempt=0
   if(stage===3){A.room(1);say('林夏','「我自己来。」<br>她把两只凉鞋拎在一只手上。',5.16)}
   else say('实际记录','还在路上。',2.77,false)
   face(next(),-.137)
 }
 face(girl(),-.06);say('天快亮了','她鞋后跟进了水，磨得疼。<br>我伸手想接，她摇摇头。',5.33)
 function step(dt){
   const t=now(),[d,x]=xy(),diff=d-walk
   const max=stops[stage]??end[0],close=Math.abs(diff)<3.18&&Math.abs(x-1.09)<3.4
   const pace=close&&walk<max?1.14+.122*Math.sin(walk*.84):0
   if(pace>0){walk=Math.min(max,walk+dt*pace);if(t-last>.54){last=t;A.cue(129,.239,.106,.57,53)}}
   const offsetX=Math.abs(x-1.09)<.79?1.09+clamp((x-.23)*.743,0,.86):1.09
   const pupil=[walk,offsetX]
   cast('girl',pupil,dt,{speed:pace,yaw:pace||diff>1.74?S.yaw:undefined,pitch:stage===2&&waiting>=0&&!answer?-.381:-.084,min:.48})
   if(stage<3&&walk>=max&&here()&&waiting<0){
     waiting=t;A.cue(720,.387,.134,-.69,671)
     say('校园广播','「'+names[stage]+'。」',2.63)
   }
   const elapsed=t-waiting
   if(waiting>=0&&!second&&elapsed>1.46){
     second=true
     if(stage===2){knock(-.91);say('我们身后','「到！」<br>就像我妹以前似的，生怕迟到。',3.7)}
     else say('树顶','没人应。喇叭还开着。',2.43)
   }
   if(waiting>=0&&!answer&&elapsed>(stage===2?5.51:4.08)){
     answer=true;A.room(.989);say('就在身边的林夏',lines[stage],6.39)
   }
   if(stage===3&&!finished&&near(end,1.66)&&walk>end[0]-1.45){
     finished=true;save('names.walked','1');return finish('这是第一次，一整句话只在校园里响了一遍。')
   }
   const approach=diff>=3.18||Math.abs(x-1.09)>=3.4
   receipt('归寝登记',stage===3?'尚未抵达':names[stage]+'<br><b>'+(waiting<0?'同行':answer?'她说完了':'广播还开着')+'</b>')
   hud(stage===3?'不用说话。和她走完最后几步。':approach?'她停下了。':waiting<0?'陪林夏走到下一盏路灯　'+stage+' / 3':answer?'听清楚她刚才的话了吗？':'是谁在回答？',approach?'T 回头　·　回到她身边':waiting<0?'W 慢走　·　走快了她会等你':answer?'E 按她说的记下':'等一等　·　别替她答到',approach?girl():next())
 }
 return {key,step,checkpoint:()=>null,get state(){return {stage,walk,waiting,second,answer,wrote,tempt}}}
}

export function register(K,token){
 const {S,xy,now,face,cast,A,closest,near,hud,receipt,say,record,help,knock,finish,fail,soft,world}=K
 const {group,box,limit,plaque}=S
 const court=[5.26,-.62,'旧乒乓球台',.8],witnesses=[[4.46,-2.55,'许禾',1.48],[5.38,1.72,'林夏',1.49],[1.76,-2.31,'我',1.2]]
 const board=group(court[0],0,court[1])
 limit(5.26,-.62,.756,1.345)
 for(let i of [-1,1])for(let j of [-1,1])box(board,i*1.12,.381,j*.571,.052,.762,.061,0x45534f)
 box(board,0,.758,0,2.734,.06,1.527,0x3b655e)
 for(let i of [-1,0,1])box(board,0,.792,i*.727,2.688,.009,.016,0xc1cab6)
 for(let i of [-1,1])box(board,i*1.322,.794,0,.019,.008,1.474,0xc1c2b7)
 const sheets=[-1,0,1].map(j=>{
   const b=box(board,j*.63,.803,.302,.336,.01,.44,0xdecfb7);b.rotation.y=.07*j
   for(let k=0;k<4;k++)box(board,j*.63,.81,.206+.058*k,.25,.004,.005,0x58606a)
   return box(board,j*.63+.057,.813,.463,.089,.008,.052,0x9b3321)
 })
 const slab=group(1.76,0,-2.31);limit(1.76,-2.31,.19,.29)
 slab.rotation.y+=1.27;box(slab,0,.562,0,.498,1.112,.25,0x4e5448)
 plaque(slab,'04　驾驶员',0,1.344,.061,.69)
 const statements=['「你系鞋带的时候，车里还有一个你。」','「我在路上。你陪着我。我们走得有点慢。」','「我没有亲眼看见她上车。」']
 const names=['许禾','林夏','司机　04'],perm=[2,0,1],titles=['没有亲眼看见','系鞋带的两个人','还在路上']
 let stored=token?.stored?.slice()||[false,false,false],heard=token?.heard?.slice()||[false,false,false],paper=0,warning=-1,stamp=-1,wait=-1,done=false
 const speak=i=>{
   heard[i]=true;say(names[i],statements[i],5.16)
   record(names[i]+'　'+statements[i])
 }
 function key(k){
   const i=closest(witnesses,1.56)
   if(['1','2','3'].includes(k)){
     paper=+k-1;warning=-1;A.tap(-.49)
     say('手里的复写联',statements[perm[paper]],3.74,false);return
   }
   if(stored.every(Boolean)){
     if(k!=='e')return
     if(!near(court,2.24))return help('回到乒乓球台前。阿姨正在等这一张。')
     if(wait<0){
       wait=now();face(witnesses[1],-.071);A.room(.995);A.cue(184,.62,.17,.9,74)
       return say('十三栋楼上','「阿姨，六个齐了！林夏就在我后面啊。」<br>楼下的林夏还牵着我的手。',6.26)
     }
     if(now()-wait<2.8)return
     done=true;save('deposition.all','1')
     say('我身边的林夏','「她人还挺好。」<br>我们笑着笑着，她掉了眼泪。',4.67)
     return finish((read('garage.return')==='1'?'校队外套捏紧了我拉过他的那只手。':'')+(read('carbon.lift')==='1'?'两张纸已经分开。':'许禾替我把两张表分开。'),4.95)
   }
   if(i<0)return help('握着原话去找她。自己的那句，留在驾驶员工牌旁边。')
   if(k==='q'||!heard[i]){speak(i);return}
   if(k!=='e')return
   if(stored[i])return speak(i)
   if(perm[paper]!==i){
     if(warning===i&&!soft())return fail('让说这句话的人亲自认领。按 Q 听她怎么说。三个数字切换手里的原话。')
     warning=i;knock(.27,true)
     return say('签字的地方','「这句不是我说的。」<br>再按 E 仍然代签。1、2、3 换联。',4.84)
   }
   stamp=now();stored[i]=true;A.tap(.61)
   say('原话归还',names[i]+'　亲自确认。',3.63,false)
   const next=perm.findIndex(j=>!stored[j]);if(next>=0)paper=next
   warning=-1
 }
 face(witnesses[2],-.116)
 say('红砖内院','水管咣地震了一响。有人在刷牙。<br>很久没听见这么多活人的动静了。',5.53)
 function step(dt){
   const i=closest(witnesses,1.56),t=now()
   if(warning!==i)warning=-1
   cast('xu',witnesses[0],dt,{pitch:-.19})
   cast('girl',witnesses[1],dt,{pitch:wait<0?-.057:-.231})
   sheets.forEach((s,j)=>s.visible=stored[perm[j]])
   const complete=stored.every(Boolean),target=complete?court:witnesses[(i>=0&&!stored[i])?i:Math.max(0,stored.findIndex(a=>!a))]
   receipt('交班　／　六点零八分',complete?'华山十三栋<br><b>楼上 6　楼下 1</b>':'手里　<b>'+titles[paper]+'</b><br>'+names.map((s,j)=>(stored[j]?'✓ ':'　')+s).join('<br>'))
   hud(complete?wait>=0?'林夏怎么会在楼上？':'三张纸都在球台上了。':'把原话交还给本人　'+stored.filter(Boolean).length+' / 3',complete?wait<0?'回到球台　·　E 听楼上报数':t-wait>2.8?'E 翻到最后一页':'':i<0?'1、2、3 换联　·　走近当事人':'Q 听原话　·　1、2、3 换联　·　E '+(heard[i]?'交还':'听她说'),target)
 }
 return {key,step,checkpoint:()=>({stored,heard}),get state(){return {stored,heard,paper,warning,wait}}}
}
