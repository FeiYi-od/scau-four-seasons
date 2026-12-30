import {afterClosing} from './closingTime'
import {read,save} from './volumes'
import {look} from 'ws/kernel/math'

// Position and footfall events share the same four-second time base. Interpolate
// between samples. Do not quantise the echo to a path or to a render frame.
export function trace4(){
 const log:number[][]=[],stamps:number[][]=[]
 let head=0
 function push(t,p){if(!log.length||t>log.at(-1)![0])log.push([t,p[0],p[1]])}
 function fetch(t){
   const time=t-4
   if(!log.length||log[0][0]>time)return
   while(head<log.length-1&&log[head+1][0]<=time)head++
   const a=log[head],b=log[head+1]||a
   const r=b===a?0:(time-a[0])/(b[0]-a[0])
   if(head>156){log.splice(0,head);head=0}
   return [(1-r)*a[1]+r*b[1],(1-r)*a[2]+r*b[2]]
 }
 function strike(t,p){stamps.push([t+4,p[0],p[1]])}
 function due(t){let n=0;while(stamps[n]?.[0]<=t)n++;return stamps.splice(0,n)}
 return {push,fetch,strike,due}
}
export function checkout(K,token){
 const {S,c,A,soft,now,xy,dist,near,world,face,finish,fail,hud,cast,receipt,say,help,knock,lamp,dark,models,w}=K
 const {box,plaque,disk,group,limit}=S
 const pad=[1.48,-1.07,'入口蓝秤',.08],lost=[4.21,-3.27,'日用品货道',1.18]
 const gate=[.18,1.74,'出口',1.11],via=[1.11,-2.96,'饭罐左侧',.78],queue=[1.17,1.74,'白灯下面',1.1],outside=[-.85,1.74,'闸外',.9]
 const white=0xcdd9cf,steel=0x535c60,teal=0x1566a5
 const plate=group(pad[0],.008,pad[1])
 box(plate,0,.016,0,1.33,.035,1.31,steel)
 box(plate,0,.038,0,1.22,.019,1.2,teal,true)
 for(let i=-3;i<=3;i++)box(plate,0,.05,i*.14,1.05,.004,.013,0x789cbc,true)
 for(let i of [-1,1])box(plate,.54*i,.051,0,.02,.005,1.05,0xb6d8d0,true)
 const dish=group(2.2,0,-1.69)
 limit(2.2,-1.69,.11,.12)
 disk(dish,0,.02,0,.139,.04,steel);disk(dish,0,.6,0,.021,1.2,steel)
 box(dish,0,1.15,0,.42,.25,.18,steel)
 const gauge=box(dish,0,1.16,.1,.33,.138,.014,0xfa5148,true)
 plaque(dish,'清场试秤',0,.91,0,.56)
 const stand=group(2.03,0,-2.047)
 limit(2.03,-2.047,.214,.23)
 box(stand,0,.45,0,.442,.90,.42,steel);box(stand,0,.913,0,.52,.026,.45,white)
 const paper=box(stand,-.06,.933,.099,.222,.004,.24,0xefe3bb,true)
 paper.rotation.y=-.36
 for(let j=0;j<4;j++)box(stand,-.069,.938,.128+j*.017,.119-j*.008,.002,.004,steel)
 for(let j=0;j<2;j++)disk(stand,0,.991+j*.086,0,.124,.083,0x909795)
 disk(stand,0,1.129,0,.131,.019,0xb2b9b9)
 box(stand,0,1.149,0,.09,.031,.011,steel)
 const arch=group(gate[0],0,gate[1])
 for(let i of [-1,1]){
   let x=.765*i
   limit(gate[0],gate[1]+x,.15,.1)
   box(arch,x,.58,0,.18,1.16,.31,steel)
   box(arch,x,.043,0,.24,.086,.37,0x393f41)
   box(arch,x,1.73,0,.041,1.14,.052,steel)
 }
 box(arch,0,2.24,0,1.59,.12,.065,steel)
 const stop=limit(gate[0],gate[1],.045,.672)
 const beam=group(0);arch.add(beam);beam.position.set(-.67,.99,0);beam.rotation.set(0,0,0)
 box(beam,.661,0,0,1.322,.071,.071,white)
 for(let i=0;i<6;i++)box(beam,.09+i*.218,0,0,.076,.075,.075,0xce322b)
 const lintel=box(arch,0,2.24,0,1.56,.043,.083,0xe34a40,true)
 plaque(arch,'闭店出口',0,1.91,-.063,.78).rotation.y=Math.PI
 const counter=group(lost[0],0,lost[1]);limit(lost[0],lost[1],.24,.47)
 box(counter,0,.435,0,.91,.87,.41,0x544331)
 box(counter,0,.889,0,1.01,.055,.49,white)
 box(counter,0,1.27,-.2,.88,.69,.051,0x73807a)
 plaque(counter,'闭店遗留物',0,1.6,-.158,.74)
 const slipper=group(0);counter.add(slipper);slipper.position.set(0,1.206,-.1);slipper.rotation.set(0,0,.3)
 box(slipper,0,0,0,.152,.332,.048,0x2079bc,true)
 for(const i of [-1,1])disk(slipper,0,.152*i,0,.076,.048,teal).rotation.x=1.57
 box(slipper,0,.093,.051,.187,.103,.126,0x508abc)
 box(slipper,-.049,.074,.121,.013,.084,.014,white,true)
 const cartons=group(2.63,.012,-3.06)
 for(let j=-1;j<=1;j++){let b=box(cartons,j*.41,.006,j*.25,.57,.012,.97,[0x8b6c43,0x755538,0x856f4f][j+1]);b.rotation.y=.18*j}
 // The duplicate casts a travelling shadow even with shadows disabled.
 const puddle=group(0),shadow=disk(puddle,0,.023,.14,.24,.008,0x040907,true)
 shadow.scale.z=2.05;shadow.material.transparent=true;shadow.material.opacity=.67
 const soles=[-1,1].map(i=>{
   const foot=group(0);puddle.add(foot);foot.position.set(.1*i,.04,0);foot.rotation.set(0,0,0)
   box(foot,0,.046,0,.126,.079,.258,0x1b2328)
   box(foot,0,.016,0,.132,.023,.272,0xb4bcb4,true)
   for(let j=0;j<3;j++)box(foot,0,.09,-.02*j,.09,.008,.01,0xc1bcb3,true)
   return foot
 })
 const track=Array.from({length:10},()=>{
   const g=group(0)
   for(let j of [-1,1]){
     const b=disk(g,0,.017,.082*j,.053,.008,0x6e8d96,true)
     b.scale.z=j===-1?1.48:1;b.material.transparent=true
   }
   g.visible=false;return {g,age:-88}
 })
 const ending=afterClosing(K,pad,gate,arch)
 const log=trace4(),called=read('parcel.name')==='1',call=read('parcel.call')
 let measured=false,strikes=0,answers=0
 let last=xy(),lastStep=xy(),touched=!!token,held=0,off=!!token,shoe=!!token,handAt=shoe?0:1e6,prevEcho=null,echo=null,latched=-1,howl=-1
 let waiting=false,canPass=false
 let beat=-1,iteration=0,stamped=-99,replied=-99,warning=0,release=-40,withdraw=-1,bar=0,stopped=false,door=false,given=false
 let demonstrated=false,numb=false,lastDanger=-10,lastSpeak=-9,escaped=-1,didStrike=false,storage=0,queued=false,previousX=0,progress=0
 const weighs=p=>!!p&&Math.abs(p[0]-pad[0])<=.61&&Math.abs(p[1]-pad[1])<=.62
 const wet=p=>p[0]>2.1&&p[0]<3.56&&p[1]<-2.35
 const tap=(p,other=false,weight=1)=>{
   const s=Math.max(-.96,Math.min(.96,(p[1]-xy()[1])*.44))
   A.cue(wet(p)?181:117,wet(p)?.28:.173,(other?.31:.2)*weight,s,49)
   if(wet(p))A.cue(343,.125,.073*weight,s,168)
   if(other){
     const hole=track[iteration++%track.length];hole.age=now()
     S.set(hole.g,p[0],weighs(p)?.062:.006,p[1]+(iteration%2?-.095:.095))
     hole.g.rotation.y=puddle.rotation.y
     hole.g.visible=true
   }
 }
 function key(k){
   const t=now()
   if(escaped>=0)return ending.key(k)
   if(k==='q'||k==='e'&&!near(lost,1.36)){
     if(!shoe){
       if(near(pad,1.38))say('饭罐下的便条','两个人来，一个帮忙踩着。<br>一个人来，绕着走。别踩上原来的脚印。',5)
       else help('蓝秤自己认脚。磨掉字的便条压在饭罐下面。')
       return
     }
     if(t-stamped>.16){
       stamped=t;log.strike(t,xy());strikes++;tap(xy(),false,1.6);didStrike=true
       say('我','在地上跺了一脚。',1.72,false)
     }
     return
   }
   if(k!=='e'||shoe)return
   if(!off)return help('饭罐底下的便条说，清场前先踩一次入口蓝秤，再下来。')
   shoe=true;handAt=t;tap(lost);A.room(.97);face(via,-.31)
   say('拖鞋里','左脚。鞋底的铁丝是我爸补的。<br>超市喇叭里，响起了我打给林夏的来电铃。',4.3)
 }
 if(token?.outside){
   // The campus spawn is already on the outside of the turnstile.
   escaped=0;face(pad,-.32);ending.start()
 }else{
   face(pad,-.47)
   say('泰山生活超市',shoe?'左鞋还在手里。试试在蓝秤上留一段不动的脚步。':'「请最后一位顾客先试入口蓝秤。」',4)
 }
 function step(dt){
   const t=now(),p=xy(),on=weighs(p)
   if(escaped>=0){
     // Let the visitor clear the striped arm before it drops.
     const gap=p[0]>gate[0]-.43&&p[0]<gate[0]+.39&&Math.abs(p[1]-gate[1])<.71
     if(!gap&&bar>0){
       bar=Math.max(0,bar-dt*1.59);beam.rotation.z=1.54*bar;stop(bar<.925)
       if(!bar){knock(.63,true,.57);lintel.material.color.setHex(0xfb4232)}
     }
     puddle.visible=false
     return ending.step(dt)
   }
   log.push(t,p)
   const copy=log.fetch(t)
   if(Math.hypot(p[0]-lastStep[0],p[1]-lastStep[1])>=.56){
     tap(p,false,.55);lastStep=p
     if(shoe)beat=t
   }
   if(on&&!touched){touched=true;say('收银台','空秤是红灯。站上来，白灯亮了。',3.5);lamp(gate,0xd4e7f9,2.6)}
   if(!on&&touched&&!off){off=true;say('栅门','一抬脚，门就合上了。<br>纸条被饭罐压着，下面还有字。',4.2)}
   slipper.visible=!shoe
   prevEcho=echo;echo=shoe?copy:null
   if(t<withdraw)echo=null
   const under=weighs(echo)
   if(shoe&&t-handAt>4.5&&!numb){
     numb=true;A.cue(127,1,.17,.77);say('超市喇叭',call==='answered'?'「哥，你先挂。」<br>我低头看手机。通话从快递站一直计到现在。':
       call==='declined'?'「刚才是谁把我挂掉的？」<br>收银台的座机自己亮了。':called?'「哥。请最后一位顾客回到入口。」':'「还有一位顾客在等您。」',3.55)
   }
   const delta=echo&&prevEcho?Math.hypot(prevEcho[0]-echo[0],prevEcho[1]-echo[1]):0
   puddle.visible=!!echo&&dist(echo)>.33
   if(echo){
     const angle=puddle.rotation.y
     S.set(puddle,echo[0],under?.063:0,echo[1])
     puddle.rotation.y=delta>.002?look(world(prevEcho),world(echo)):angle
     if(delta<.8)progress+=delta
     for(let j=0;j<2;j++){
       soles[j].position.z=(delta>.001?.149:0)*Math.sin(progress*5.18+Math.PI*j)
       soles[j].position.y=.039+(delta>.001?.059:0)*Math.max(0,Math.cos(progress*5.18+Math.PI*j))
     }
     if(storage+delta>=.52){storage=0;tap(echo,true,.92)}else storage+=delta
     if(dist(echo)<.46&&t-lastDanger>4&&delta>.009&&!on&&t-handAt>2.2&&t-release>1){
       // First contact is an experiment. Standing still is always safe.
       const moving=Math.hypot(p[0]-last[0],p[1]-last[1])>.013
       if(moving){
         warning++;lastDanger=t;withdraw=t+(soft()?1.2:2.11)
         A.cue(64,1.03,.29,-.5);if(!soft())A.hiss(-.56)
         say('两只左脚','我踩到一只空鞋。那几步声音不见了。<br>绕个弯，不要迎面走回去。',4.27)
         if(warning>=3&&!soft())return fail('我第三次迎面踩进了自己留下的脚印，回声也断了。先在空处跺一下，数到四，记住它重复哪一步。下秤往出口一侧绕。')
       }
     }
   }
   for(const [,d,x] of log.due(t)){
     tap([d,x],true,1.2);replied=t;answers++
     if(!measured){
       measured=true
       K.record('收银台的钟　我在原地跺了脚。过了四秒，那块地也响了一声。回声认地方。')
     }
     // The slip already shows every beat. Let the call finish speaking,
     // even if the player stamps twice just after picking up the shoe.
     if(!canPass&&t-lastDanger>2.2&&t-handAt>8.05)say('四秒前站过的地方','咚。<br>鞋底在'+(wet([d,x])?'湿纸板':'地砖')+'上。',2.95,false)
   }
   for(const {g,age} of track)if(g.visible){
     let f=Math.max(0,1-(t-age)/3.25)
     for(let b of g.children)b.material.opacity=.74*f
     if(!f)g.visible=false
   }
   if(on&&shoe){demonstrated=true;held+=dt;release=t}
   else held=0
   if(demonstrated&&under&&!on){
     latched=t+(soft()?3.6:1.68)
     if(!stopped){stopped=true;A.room(1);say('空秤','我已经下来了。灯还是白的。',3.8)}
   }else if(!under)stopped=false
   const whiteLight=on||under||t<latched
   const valid=demonstrated&&(under&&!on||t<latched)
   const inGap=p[0]>gate[0]-.42&&p[0]<gate[0]+.39&&Math.abs(p[1]-gate[1])<.65
   if(valid&&inGap)latched=Math.max(latched,t+.8)
   const unlock=whiteLight||inGap&&door
   if(door!==unlock){door=unlock;A.cue(door?221:174,.41,.22,.73,door?409:57);knock(.7,true,.64)}
   bar+=Math.sign(+door-bar)*Math.min(Math.abs(+door-bar),dt*4.37)
   beam.rotation.z=1.54*bar
   stop(!door||bar<.921)
   gauge.material.color.setHex(whiteLight?0xe6f8fd:0xfb4232);lintel.material.color.copy(gauge.material.color)
   if(!demonstrated&&under&&shoe&&howl<0){howl=t;K.record('货道尽头　我拿着拖鞋，身后的空秤白了一次。')}
   if(under&&!on)lamp(pad,0x95badf,1.4,.71)
   if(near(queue,1.05)&&p[0]>gate[0]+.16)queued=true
   if(p[0]>gate[0]+1.9||Math.abs(p[1]-gate[1])>1.28)queued=false
   if(valid&&bar>.921&&queued&&p[0]<gate[0]-.086&&Math.abs(p[1]-gate[1])<.673){
     escaped=t;save('scale.steps',String(iteration));ending.start();return
   }
   last=p
   canPass=valid&&!on
   waiting=!on&&demonstrated&&!valid&&t-release<4.25
   const byGate=queued&&Math.abs(p[1]-gate[1])<.66
   const target=!off?(on?via:pad):!shoe?(p[1]>-2.71&&p[0]<2.7?via:lost):
     on||waiting||canPass?(byGate?outside:queue):p[1]<-2.48&&p[0]>1.39?via:pad
   let text='',tip=''
   if(!touched){text='试踩入口的蓝秤，观察出口';tip=near(pad,1.38)?'走到秤面正中　·　E 读饭罐下的字':'WASD 走到蓝秤　·　T 转向'}
   else if(!off){text='松开蓝秤，听闸门的声音';tip='往饭罐左侧走下秤　·　E 读字条'}
   else if(!shoe){text='到日用品货道找左拖鞋';tip=near(lost,1.36)?'E　拿起左拖鞋':'从饭罐旁绕过货架　·　T 转向'}
   else if(on){text=held<1.3?'站稳，等身后的脚步靠近':'灯是白的。离开以后呢？';tip='朝出口一侧走下秤　·　绕开旧脚印'}
   else if(canPass){text=bar>.921?'空秤白灯亮了　·　现在过闸':'白灯亮了　·　等横杆抬起';tip=byGate?'T 对准闸外　·　W 走出去':'先站到白灯下，正对闸口'}
   else if(waiting){text='去闸内等。刚才的脚步还没到。';tip=byGate?'留在白灯下，等红灯变白':'走到闸内白灯下　·　别踩着旧脚印'}
   else {
     text=demonstrated?'过闸的机会错过了，再给它留一段脚步':'鞋到手了，怎么让空秤亮白灯？'
     tip=target===via?'绕过饭罐，回入口蓝秤　·　Q 跺脚':'再踩一次蓝秤　·　Q 跺脚试回声'
   }
   // The second shoe reveals its delay only after a deliberate test.
   // The visual record stays readable with sound off, including repeated taps.
   const echoLine=t-replied<1.96?'回声　'+answers+' / '+strikes+'　·　隔四秒':
     stamped>0&&t-stamped<4&&answers<strikes?'我跺了 '+strikes+' 下　·　'+Math.floor(t-stamped)+' 秒':
     measured&&on?'踩秤　'+(held>=10?'10 秒以上':(Math.floor(held*10)/10).toFixed(1)+' 秒'):
     measured&&waiting?'脚步落后我四秒':warning&&t-lastDanger<4?'踩到旧脚印　'+warning+' 次':''
   receipt('收银台　／　闭店', '<b>'+(whiteLight?'白　有人':'红　空秤')+'</b>　'+(door?'闸开':'闸合')+(shoe?'<br>秤上的我　'+(on?'在':'不在')+(echoLine?'<br>'+echoLine:''):''),!!warning&&t-lastDanger<2)
   hud(text,tip,target)
 }
 return {key,step,checkpoint:()=>({shoe:true,outside:escaped>=0}),rift(t){
   dark(Math.min(.7,t*.45));receipt('遗留物招领','左脚　× 2<br>领走　× 0',true);hud('「请最后一位顾客到入口来。」','我已经站在入口了。',null)
 },get state(){return {call,measured,strikes,answers,touched,off,shoe,echo,latched,valid:canPass,waiting,door,bar,held,on:weighs(xy()),under:weighs(echo),warning,iteration,queued,stamped,replied,escaped,finale:ending.state}}}
}
