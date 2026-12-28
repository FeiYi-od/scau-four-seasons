import {staging} from './staging'
import * as T from 'three'
import {look,forward,right,dot,delta,plane,vadd} from 'ws/kernel/math'

// All stations are travel anchors from the installed campus. Distances
// below run along the surveyed approach or down the centre of the aisle.
const places={
 supper:['campus.xy.street','第二章','西园 · 一人份','00 · 08'],
 gatehouse:['campus.hs.front','第三章','华山 · 熄灯以后','00 · 26'],
 twelve:['district.hs17.open','第三章','12 栋 · 六人间','00 · 31'],
 thirteen:['district.hs17.mixed','第三章','13 栋 · 六人间','00 · 37'],
 dawn:['campus.gate','终章','南门 · 失物招领','05 · 49']
}
const rules={
 supper:'一　单据上有几个人签字都只领一份饭。<br>二　取餐铃只响两次。听完第二声再拿票，不等第三声。<br>三　走过窗口，身后有人叫名字，别回头。',
 gatehouse:'一　先查亮灯的 12 栋，再去熄灯的 13 栋。<br>二　红灯亮起时，站住。恢复白光才能走。<br>三　六人间只认六个床位。有人在门外点名，等敲门声停，再决定要不要应。',
 twelve:'一　灯变橙就松开方向键。红灯时不能移动。<br>二　床牌按离门的远近排列。只记第六床留下的字。<br>三　在另一栋看见相同的床，不要碰第七张牌。',
 thirteen:'一　走到第六床，读完留言再返回门边。<br>二　敲三下，是舍友。敲四下，别出声。<br>三　宿管从来不点第七个人的名字。',
 dawn:'一　穿过牌坊前，先还掉不属于你的那张饭票。<br>二　林夏只和你约过一个见面的地方。<br>三　把伞还给她，别再让她坐车。'
}
const routes={
 supper:[[3.2,'取餐小票'],[7.9,'04 号窗口'],[13.5,'出口回收箱']],
 gatehouse:[[3.4,'夜间来访簿'],[9.8,'宿舍楼门禁']],
 twelve:[[1.35,'靠门的床牌'],[4.46,'第六床的纸条'],[.18,'回到门边']],
 thirteen:[[1.67,'点名册'],[4.48,'第六床'],[.18,'听门外的声音']],
 dawn:[[3.36,'旧票箱'],[7.62,'牌坊下的电话'],[11.18,'红伞']]
}
const starts={
 supper:['多出来的签名','调度室把 04 号刷卡机里的小票拍给我。西园已停止营业，出票时间却是八分钟后。<br>票背面写着林夏的名字，一连三遍。'],
 gatehouse:['门禁记录','饭票背面有两个刷卡时间。00 时 26 分，12 栋进。00 时 26 分，13 栋也进。<br>宿管把两把钥匙推过来。她的指尖压住了第三把。'],
 twelve:['没熄的灯','门缝下漏出一条白光。床梯上还挂着林夏的外套。<br>墙上的开关被胶带封住了。胶带边只露出一行小字。'],
 thirteen:['对面的房间','走廊另一头，灯全灭了。门没锁。这里的床、桌子和水杯，跟刚才房间里摆得一模一样。'],
 dawn:['最后一次点名','天快亮了。票根变成一张失物招领单。<br>物品　红雨伞一把。领取地点　南门。<br>失主那一栏，写着我的名字。']
}
// The room name is not enough to tell a returning player what to do.
const tasks={
 supper:['核对小票上的份数','去 04 号窗口等取餐铃','把饭票带到出口回收箱'],
 gatehouse:['查林夏昨晚的来访记录','拿钥匙去门禁处认楼号'],
 twelve:['从门口第一张床牌开始数','白灯亮后，读第六床的字条','回门口听舍友的敲门声'],
 thirteen:['先看门边的点名册','核对第六床多出来的牌','回门边，听完这次敲门声'],
 dawn:['在旧票箱退回多出的一张票','到牌坊下接林夏的电话','走到红伞旁，确认等我的人']
}
const purpose={
 supper:'林夏的饭卡刚在西园刷过。我要拿到那份饭，问问谁替她签了字。',
 gatehouse:'同一分钟，妹妹不可能进过两栋宿舍。先查门口的原始记录。',
 twelve:'12 栋还亮着。宿管说，今晚第六床给我留了话。',
 thirteen:'12 栋的第六床空着。我要去另一栋看一眼，到底是谁在替她答到。',
 dawn:'12 栋留下了儿时的约定，13 栋的倒影让我退明天的票。去南门接林夏回家。'
}
const directions={
 supper:[
  ['份数和签名的数量对得上吗？','按 E 读小票，只收最上面那张。'],
  ['窗口的铃只响两声。电话闹钟听起来也像铃。','站到窗口按 E 开始等。第二声一响，再按一次 E 拿票，别等下一声。'],
  ['有人在背后问我要不要筷子。收票的箱子却在前面。','不要回头。沿原方向走近回收箱按 E。走过了就按 S 倒退回来。']
 ],
 gatehouse:[
  ['两张刷卡记录只差了一栋楼。','先靠近夜间来访簿，按 E 读签名，抄下楼号。'],
  ['值班台下面的人，跟纸上说的先后正好相反。','到门禁按 E。先选有灯的 12 栋。']
 ],
 twelve:[
  ['从离门最近的床梯开始。','靠近门边第一张床牌，按 E 读便签。'],
  ['把橙色当作松手的信号。','松开方向键，等白灯亮。去里面第六床按 E，看清儿时约定。'],
  ['这里的声音能用来跟另一栋比对。','回到门口按 E 听敲门，别急着做别的，等她进来。']
 ],
 thirteen:[
  ['杯子里的那部手机还在放语音。','靠近门边点名册按 E，翻到背面。'],
  ['一间六人房，多出来的床位是给谁的？','在第六床按 E。选不碰纸牌，只看倒影。'],
  ['第三下之后可能还有一声。等到门外安静。','门口按 E 开始听。此后不要按 E 或 F 答到，等第四下过去。']
 ],
 dawn:[
  ['一张票淋过今晚的雨，一张还没等到它的雨。','旧票箱按 E，退掉写着明天日期的干票。'],
  ['回忆第六床的纸条，那是我十一岁时的字。','接电话后选南门牌坊，别跟着电话里的人说。'],
  ['有人只学得会我们的名字。她却还记得我不吃什么。','靠近红伞按 E，把伞交给她。']
 ]
}
const mistakes={
 '未取餐':'手伸早了。听到第二声才取票。',
 '同桌':'我把签名当成了份数。小票的数量只有壹。',
 '第三声':'我把手机闹钟也算进了取餐铃。第二声响完就该取票。',
 '第三个签名':'我在离开窗口后转了身。去回收箱的路上，别回应后面的叫声。',
 '背影':'我听了台下的声音，先去了熄灯的楼。守则让人先查亮灯的楼。',
 '多了一步':'红灯亮起时，我还在移动。橙灯先松手，白灯再走。',
 '空床':'第六床的倒影可以读，多出来的第七张牌不能摘。',
 '替她应到':'我替林夏答了到。第四声从窗户那头来，别回应。',
 '明晚见':'我把今天的湿票退了。倒影里说该退的是明天那张。',
 '接错的人':'电话里有人抢答。小时候的约定写在 12 栋第六床，走散了去南门牌坊。',
 '无人认领':'我又问了她的名字。妹妹一直让我认伞上的白线。'
}
const addY=(p,y)=>vadd(p,[0,y,0])
const clamp=t=>Math.min(1,Math.max(0,t))
const saved=k=>localStorage.getItem('night04.'+k)
const save=(k,v)=>localStorage.setItem('night04.'+k,v)
// A small lit paper prop faces the approaching player. Its print changes
// in-world when a ticket is taken or a name has been crossed out.
function paper(scene){
 const c=document.createElement('canvas');c.width=512;c.height=384
 const g=c.getContext('2d'),map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 const mesh=new T.Group(),leaf=new T.Mesh(new T.PlaneGeometry(.45,.338),new T.MeshBasicMaterial({map,side:T.DoubleSide}))
 const stand=new T.Group(),thread=new T.Group()
 const enamel=new T.MeshStandardMaterial({color:0x274044,roughness:.68})
 const copper=new T.MeshStandardMaterial({color:0xad7546,metalness:.42})
 const string=new T.MeshBasicMaterial({color:0x80211d})
 function block(parent,size,pos,mat){
  const obj=new T.Mesh(new T.BoxGeometry(...size),mat)
  obj.position.fromArray(pos);parent.add(obj)
 }
 mesh.add(stand,leaf,thread)
 block(stand,[.49,.38,.036],[0,0,-.022],enamel)
 block(stand,[.042,1.1,.048],[0,-.73,-.046],enamel)
 block(stand,[.33,.049,.23],[0,-1.196,-.045],enamel)
 block(stand,[.29,.012,.022],[0,-.192,0],copper)
 for(const x of [-.16,.16]){
   block(thread,[.003,1.03,.003],[x,.66,-.006],string)
   block(thread,[.018,.046,.014],[x,.157,.004],copper)
 }
 function mount(inside){
   stand.visible=!inside;thread.visible=inside
   leaf.rotation.z=inside?-.028:0
 }
 mesh.name='夜班簿 · 遗失的存根';mesh.visible=false;scene.add(mesh)
 function write(title,text){
   g.fillStyle='#d7ccb1';g.fillRect(0,0,512,384)
   g.strokeStyle='#614538';g.lineWidth=3;g.strokeRect(18,18,476,348)
   g.fillStyle='#242b2a';g.font='24px Consolas';g.fillText('WUSHAN      04 / NIGHT',42,65)
   g.font='bold 48px Microsoft YaHei';g.fillText(title,38,148,432)
   g.fillStyle='#99392b';g.font='bold 64px Microsoft YaHei';g.fillText(text,40,254,424)
   for(let i=0;i<60;i++)g.fillRect(42+7*i,302,(i*71)%5+1,35)
   map.needsUpdate=true
 }
 return {mesh,write,mount}
}
export function series({w,view,A,ui,models,menu,go,notify,focus,phase,soft,clock,home,nextBook}){
 const {light,ghost,girl,pose,umbrella,rings}=models
 let a=w.actor,room=null,badges=[],flipAt=-10,darkAt=-10,pauseAt=0,reading=false,attempted=0,replyAt=-10
 const note=paper(view.scene)
 let place='',index=0,origin,yaw,target,feet,started=0,mode='',bells=0,read=false
 let level=0,decision=null,retryAt=''
 let failReason='',failName='',sequence=[],armed=false,redOrigin
 const at=(d,h=0,x=0)=>addY(vadd(vadd(origin,forward(yaw),d),right(yaw),x),h)
 const elapsed=()=>clock()-started
 const isRoom=()=>place==='twelve'||place==='thirteen'
 const heading=()=>places[place].slice(1).join('　 /　')
 const targetName=()=>routes[place][index][1]
 const next=()=>activate(index+1)
 function panel(title,body,list,action,style='story'){
   menu('caseMenu',style,heading(),title,body,list,action)
 }
 function start(where){
   if(!places[where])return
   decision=null;level=0;room?.clear();room=null;badges=[];reading=false;attempted=0;flipAt=replyAt=-10
   a=w.actor;place=where;index=0;mode='';read=false;note.mesh.visible=false;A.stop();feet=target=null
   save('passage',where);save('route',where)
   const url=new URL(location.href)
   url.searchParams.set('chapter',where);history.replaceState(null,'',url.href)
   const [id]=places[where],anchor=w.defs.get(id)
   w.run({type:'travel',id})
   if(plane(a.p,anchor.p)>1.4){
     panel('门还没开','当前无法抵达，先离开座位或等待通道清空。',['重新进入','回到标题'],i=>i?home():start(where));return
   }
   w.run({type:'time',hour:place==='dawn'?5.82:.55})
   w.run({type:'weather',mode:place==='dawn'?'clear':'rain',seconds:1})
   origin=[...a.p];yaw=a.yaw;view.first=isRoom()
   if(isRoom()){
     room=staging(w,view,{ray:0})
     for(let j=0;j<6;j++){
       const x=j%2?.547:-.547,d=.98+1.574*Math.floor(j/2)
       const g=room.group(d,0,x);g.rotation.y+=j%2?-.96:.96
       for(let k of [-1,1])room.box(g,k*.101,1.67,0,.004,.44,.005,0x875337)
       const tag=room.plaque(g,'床 0'+(j+1),0,1.453,0,.315,'#fae2bc')
       const other=room.plaque(g,j===5?'床 07':'已 到',0,1.453,0,.315,'#d29684')
       other.visible=false;badges.push({tag,other,g})
     }
   }
   const [title,body]=starts[place]
   panel(title,body+'<b class="intent">'+purpose[place]+'</b>',['翻开本页规则','回到章节选择'],i=>i?home():book(true))
 }
 function instruction(){
   if(mode==='red')return '灯没变白之前先站稳。'
   if(mode==='bell')return '取餐铃已经响了 '+bells+' 声。'
   if(mode==='knock'||mode==='knock3')return '门外已经敲了 '+bells+' 下。'
   return tasks[place][index]
 }
 function book(first=false,depth=0){
   if(!reading)pauseAt=clock()
   reading=true;level=depth
   const extra=depth?directions[place][index][depth-1]:rules[place]
   const title=['夜间守则','再想想','具体做法'][depth]
   const list=[first?'收好规则，开始巡查':decision?'回到刚才的选择':'合上值班簿','从这处重来','章节选择']
   if(!first&&depth<2)list.push(depth?'G　查看具体做法':'G　给我一点提示')
   const context='<b class="intent">'+instruction()+'</b>'
   const note=read?'<span class="context">手记　'+read+'</span>':''
   panel(title,context+extra+note+'<span class="legend">'+(first?'T 转向　·　E 查看　·　R 守则　·　G 提示':'读完按 R 或 Esc 回去　·　计时暂停')+'</span>',list,i=>{
     if(i===3)return book(false,depth+1)
     reading=false;level=0
     if(i===2){decision=null;return home()}
     if(i===1)return start(place)
     if(first)return activate(0)
     const duration=clock()-pauseAt
     started+=duration
     if(flipAt>=0)flipAt+=duration
     if(decision)decision()
     else go('patrol')
   })
 }
 function help(k){
   if(!place)return false
   if(k==='g'&&(phase()==='patrol'||decision||reading&&mode&&mode!=='end')){
     if(level===2)return false
     book(false,level+1);return true
   }
   if(k==='r'&&decision&&!reading){book();return true}
   return false
 }
 function repeat(){
   const what=retryAt
   activate(index)
   if(what==='red')timed('red',[])
   if(what==='bell')timed('bell',[1,2.45,soft()?7.9:5.35])
   if(what==='knock')timed('knock',[.65,1.24,1.96,4.26])
 }
 function activate(k){
   go('patrol');index=k;mode='walk';bells=0;started=clock();armed=false;redOrigin=null
   const [d,label]=routes[place][k]
   feet=at(d);const back=isRoom()&&k===2
   target=at(d,isRoom()?1.31:1.21,isRoom()?(k%2?.32:-.31):-.56)
   note.mount(isRoom());note.write(label,place==='thirteen'&&k===1?'床位 07':place==='supper'?'凭单 04':places[place][3])
   note.mesh.position.fromArray(target);note.mesh.rotation.y=yaw+(back?Math.PI:0)
   if(place==='dawn'&&k===2)note.mesh.visible=false
   w.request({type:'look',yaw:yaw+(back?Math.PI:0),pitch:-.097})
   A.tap(back?-.6:.6)
 }
 function end(code,title,body,success=false){
   A.stop();save('ending.'+code,'1');if(code.startsWith('lost.'))save('violation.'+title,'1')
   if(success){save('passage','complete');save('resolved','1');save('route','parcel')}
   note.mesh.visible=false;mode='end'
   body+='<b class="intent">'+(success?'回家养脚的第一天，林夏发来一张取件码。寄件人那一栏写着她自己。':mistakes[title]||rules[place])+'</b>'
   panel(title,body,[success?'进入卷二　帮我带一下':'从刚才这一步再试','卷一目录','回到标题',...(success?['翻阅物证']:[])],i=>{
     if(i===2)return home(true)
     if(success&&i===0)return nextBook()
     if(success&&i===3)return home(false,true)
     if(i===1)return home()
     repeat()
   })
 }
 function fail(name,reason){
   retryAt=mode;failName=name;failReason=reason;mode='breach';started=clock();note.mesh.visible=false
   go('breach',true);A.cue(66,1.7,.34,-.74);A.hiss(.56);armed=false
 }
 function timed(type,times){
   go('patrol');mode=type;started=clock();sequence=times;bells=0;armed=false
 }
 function interact(){
   if(mode==='bell'){
     if(bells!==2)return fail('未取餐',(bells?'铃才响了一次，':'铃还没响，')+'我的手已经摸到了另一只手。<br>第二声响起时，我成了窗口里等人来领的那一份。')
     read='04 号只领一份。纸袋里是两把宿舍钥匙。'
     A.tap();next();return
   }
   if(mode==='knock3')return
   if(mode==='knock'&&bells<3)return
   if(mode==='knock'){fail('替她应到','你刚说了一声「到」，门外就有人说「第七个也齐了」。<br>对面的宿舍灯一下全亮了。');return}
   if(mode!=='walk'||plane(a.p,feet)>(isRoom()?.83:1.26)||Math.abs(a.p[1]-feet[1])>.82)return
   const pick=(title,body,list,fn)=>{
     decision=()=>panel(title,body+'<br><span class="legend">R 翻看守则和手记　·　G 提示</span>',list,i=>{
       decision=null;retryAt='walk';fn(i)
     },'speak')
     decision()
   }
   if(place==='supper'){
     if(index===0)return pick('一份晚饭','数量　壹。取餐人签名　林夏、林夏、林夏。<br>空窗口里伸出三张一模一样的票。',['只留最上面一张','三张都收下'],i=>{
       if(i)return fail('同桌','你拿了三张票。三把椅子同时往后挪。<br>等你坐下，左右两边的人也有了你的脸。')
       read='窗口只响两声。第二声响完，马上取票。';next()
     })
     if(index===1)return timed('bell',[1,2.45,soft()?7.9:5.35])
     return pick('回收箱','纸袋里掉出华山 12 栋、13 栋的钥匙。<br>回收口退出来两张小票。干燥的那张，写着明天的日期。',['收好两张票和钥匙，去华山'],()=>{
       save('receipt','1');start('gatehouse')
     })
   }
   if(place==='gatehouse'){
     if(!index)return pick('两次进门','来访簿上，林夏的签名从第六行一直拖到了纸的背面。<br>值班台下面有人轻轻说，先去没开灯的那栋。',['抄下来，去门禁处'],()=>{read='先进亮灯的 12 栋。';next()})
     return pick('钥匙上的号码','12 栋有一扇亮着的窗。13 栋的窗里，只有我站在门外的背影。',['先去 12 栋','先去 13 栋'],i=>i?fail('背影','锁芯转了两圈。你还站在楼下，窗里的背影已经进了宿舍。'):start('twelve'))
   }
   if(place==='twelve'){
     if(!index)return pick('从门边数','第一床的床牌后贴着张便签。<br>「往里走。有光的时候才能走。灯变红，一步也别动。」',['看着灯，去找第六床'],()=>{read='橙灯停步。白灯再走。';next();timed('red',[])})
     if(index===1)return pick('字迹还没干','隔着天井，对面有五个人。帘子里伸出两根手指，比了个耶。'+(saved('finger')?'连指甲上的那只飞虫都还在。':'')+'<br>我抬手，阿姨把我的手按了下去。<br><br>纸条上是我十一岁时的字。「走散了在南门牌坊下面等。」',['收好便签，回门边'],()=>{flipAt=clock();save('memo','1');read='第六床的约定地点是南门牌坊。';next()})
     return timed('knock3',[.65,1.24,1.96])
   }
   if(place==='thirteen'){
     if(!index)return pick('多出来的一行','五个女生，六部手机。林夏的那部搁在玻璃杯里放语音。<br>「你们谁最后一次跟她说过话？」<br><br>是我早上发的。上铺有人翻了个身。',['把名册翻到背面'],()=>{read='门外敲四下，保持沉默。';next()})
     if(index===1)return pick('床位 07','纸牌是反贴的。下面露出半个「六」字。<br>门那边的声音说，摘下来，就能看到我了。',['摘下第七张床牌','不碰它，读背面的倒影'],i=>{
       if(!i)return fail('空床','纸牌背面是你入学那年的证件照。<br>门外的宿管说，这张床终于有人睡了。')
       read='第六床倒影　把明天的票退掉。等第四声过去。';save('bed','1');next()
     })
     return timed('knock',[.65,1.24,1.96,4.26])
   }
   if(!index)return pick('两张票','回收口只够塞进一张。票面都是 04 号。<br>今晚的票还带着雨水。另一张很干。',['退掉今天的湿票','退掉明天的干票'],i=>{
     if(!i)return fail('明晚见','你把今天退掉了。<br>站牌上的日期翻了一页。调度室喊你回泰山九栋接班。')
     read='明天的票已经退掉。';next()
   })
   if(index===1)return pick('最后一通电话','「哥，你还记得，我们走散了在哪里等吗？」<br>电话里有人抢先回答，西园饭堂。',['西园饭堂','泰山九栋','南门牌坊'],i=>{
     if(i!==2)return fail('接错的人','她很高兴地说「答对了」。<br>你想起来了。小时候每次答错，她才会用这种语气。')
     A.cue(442,1.6,.18);next()
   })
   return pick('第三道白线','她没穿左脚那只鞋。我把饭给她，她用筷子把姜一片片挑到我盒盖上。小时候就这样。<br><br>那一下我才敢碰她的肩。<br>「这回你别开车了。我们走回去。」',['把伞递给林夏','再问她一次名字'],i=>{
     if(i)return end('again','无人认领','她把名字写在雾气里。等你擦掉雾，掌心是一把车钥匙。<br>泰山九栋　23 时 47 分。')
     end('home','天亮以前','我把伞往她那边挪了挪。她也往我这边挪了挪。<br><br>南门的保安打了个哈欠，问我们两个人怎么只带了一把伞。<br>这七天里，第一次有人说「你们」。<br><br>我问她这七天去了哪里。她说，「我每天都回来啊。她们一说人齐，我就进不去了。」<br><br>「哥，那天来接我的那个人呢？」',true)
   })
 }
 function key(k){
   if(phase()!=='patrol')return false
   if(k==='r'||k==='escape'){book();return true}
   if(k==='e'||k==='f'){interact();return true}
   if(k==='q'&&place==='supper'&&index===2){fail('第三个签名','你回头时，窗口里的人也转过身。她的名牌上印着你的名字。');return true}
   return ['q',' ','j','k'].includes(k)
 }
 function frame(dt){
   const current=phase()
   if(!place)return
   const time=elapsed(),playing=current==='patrol'
   const inside=isRoom()
   note.mesh.visible=playing&&!(place==='dawn'&&index===2)
   const torch=addY(vadd(a.p,forward(a.yaw),.46),1.47)
   light.position.fromArray(torch);light.color.setHex(place==='twelve'?0xfff7dd:inside?0xffdda6:0xb6d5f2)
   light.intensity=inside?2.18:2.8
   if(room)room.visible(playing)
   if(inside&&playing){
     for(let j=0;j<6;j++){
       const {tag,other,g}=badges[j]
       const swapped=place==='thirteen'&&(j===5||bells>0&&j+1<=bells)
       tag.visible=!swapped;other.visible=swapped;g.rotation.z=.016*Math.sin(clock()*2+j*.71)
     }
     note.mesh.rotation.z=.016*Math.sin(2.4*clock())+(mode==='knock'?.026*Math.exp(-9*Math.max(0,time-(sequence[bells-1]??-1))):0)
     if(place==='thirteen')light.intensity*=.63+.026*Math.sin(5.2*clock())
   }else note.mesh.rotation.z=0
   if(current==='breach'){
     const near=!soft(),s=clamp((time-1.27)/.34),eye=addY(a.p,1.53)
     const dir=dot(forward(yaw),delta(a.p,origin))>2.5?yaw+Math.PI:yaw
     const p=vadd(a.p,forward(dir),2.85-(near?2.24:0)*s*s)
     if(near){
       pose(ghost,p,dir+Math.PI,clock(),dt,{pitch:-.12})
       models.reveal.value=.32+.76*s
       focus(eye,addY(p,1.74),54-5*s,s*.038)
       if(s>.61&&!armed){armed=true;A.sting();ui.pulse(true)}
     }
     notify('值班簿　 /　违规记录',failName,near?'':'有人在纸背划掉了你的名字。')
     if(time>2.47)end('lost.'+place,failName,failReason)
     return
   }
   if(!playing)return
   const dist=plane(a.p,feet),close=dist<(inside?.83:1.26)
   let task=tasks[place][index],hint=close?'E 查看　·　R 守则　·　G 提示':'WASD 移动　·　T 转向　·　R 守则　·　G 提示'
   const from=dot(forward(yaw),delta(a.p,origin))
   if(mode==='bell'||mode==='knock'||mode==='knock3'){
     const knock=mode!=='bell',test=mode==='knock3'
     while(bells<sequence.length&&time>=sequence[bells]){
       if(knock){A.tap(bells===3?-.95:.77);if(bells===3)A.cue(2082,.469,.128,-.91,1414)}
       else{A.cue(784,.45,.27,-.35,697);if(bells<2)note.write('一人份',bells?'快拿票':'两双筷子')}
       bells++
     }
     task=(knock?'敲门声　':'取餐铃　')+'● '.repeat(bells)+(knock&&bells>=4?'　窗户里面':'')
     hint=knock?(bells>=3?'门外「林夏，到你了。」　·　保持沉默或按 E 应声':'先听完，留意声音从哪边来'):bells===2?'第二声　·　现在按 E 取票':'等第二声响，再按 E 取票'
     if(test)hint=bells<3?'宿管让我记住同学回来的声音。':'等一等，听她把手放下来。'
     if(test&&time>4.84){mode='walk';return panel('门开了','三下。学妹提着一袋刚洗好的衣服回来了。<br><br>阿姨朝对面指了指。我那只被她按下去的手，隔了四秒，在十三栋也被人按下去了。',['拿上另一把钥匙'],()=>start('thirteen'))}
     if(knock&&bells===4){light.intensity=soft()?1.42:.45;hint='第四下在我背后的窗上　·　等声音停下'}
     if(!knock&&bells===3&&time>(soft()?sequence[2]+.32:sequence[2]))return fail('第三声','第三声是你手机里的闹钟。你伸出手，里面的人已经把手伸了出来。')
     if(knock&&time>6.45){save('quiet','1');mode='walk';return panel('门外安静下来','门下滑进来一张湿票。背面是我十一岁时的字。<br>「你来晚了。我在牌坊下等你。」',['去南门还伞'],()=>start('dawn'))}
   }else if(mode==='red'){
     const stop=time>1.53&&time<4.4
     light.color.setHex(stop?0xe63829:0xffab42)
     task=stop?'红灯　站住':'橙灯　松开方向键';hint='白灯亮起后再走　·　'+Math.max(0,4.4-time).toFixed(1)+' 秒'
     if(stop){
       if(!redOrigin){redOrigin=[...a.p];A.tap(-1)}
       if(plane(redOrigin,a.p)>.134)return fail('多了一步','红灯下你走了一步。身后传来两声脚步。<br>第六床的留言改成了你的姓名。')
     }
     if(time>=4.4){light.color.setHex(0xfff7dd);mode='walk';A.cue(392,.62,.24);read='白灯亮了，可以继续走。'}
   }else if(place==='supper'&&index===2){
     if(!armed&&time>.82){A.cue(784,.45,.236,.96,697);if(!soft())A.hiss(-1);armed=true}
     hint=close?'E 查看回收箱　·　R 守则':from>routes.supper[2][0]?'走过了　·　S 倒退，别转身':armed?'身后「同学，筷子还要不要？」　·　沿原方向走，别回头':'沿原方向走，别回头　·　R 守则'
     if(time>1.12&&Math.cos(a.yaw-yaw)<-.2)return fail('第三个签名','你回头时，窗口里的人也转过身。她的名牌上印着你的名字。')
   }
   if(place==='thirteen'&&index===1&&from>2.36&&!armed){armed=true;A.hiss(-1);note.write('床位 07','已　到')}
   if(place==='dawn'&&index===2){
     const p=at(12.45)
     pose(girl,p,look(p,a.p),clock(),dt);umbrella.visible=true;rings.forEach(o=>o.visible=true)
     light.position.fromArray(addY(at(11.65),1.58));light.intensity=2.31
   }
   if(place==='twelve'&&index===2&&clock()-flipAt>4&&replyAt<0){replyAt=clock();A.tap(-.77);note.write('对面那只手','按下去了')}
   if(inside&&mode==='walk'&&index===2)hint=close?'E 听门外的动静　·　R 夜间守则':'沿过道返回门边　·　R 夜间守则'
   const retreat=place==='supper'&&index===2&&from>routes.supper[2][0]
   notify(heading(),task,hint,retreat||close||mode!=='walk'?null:target,targetName())
 }
 return {start,key,frame,help,get choosing(){return !!decision&&!reading},get reading(){return reading},active:()=>!!place,clear(){decision=null;level=0;room?.clear();room=null;badges=[];reading=false;place='';mode='';note.mesh.visible=false;view.first=false},
  aim(){
     if(!feet||mode!=='walk')return
     const bearing=look(a.p,feet),leave=place==='supper'&&index===2
     w.request({type:'look',yaw:leave&&Math.cos(bearing-yaw)<.2?yaw:bearing,pitch:-.11})
   },
  get state(){return {place,index,mode,feet,bells,origin,yaw}}}
}
