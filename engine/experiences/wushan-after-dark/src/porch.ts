import {read,save} from './volumes'
import {board,noteText,cable,clamp,notice} from './props'

export function silhouettes(K,token){
 const {S,A,xy,near,closest,face,cast,now,receipt,hud,help,say,knock,fail,finish,lamp,soft}=K
 const {box,group,disk,plaque,limit}=S
 const girls=[[4.52,-1.66],[4.55,.83]]
 const wall=board(S,[5.87,-.47],0,4.73,2.46,1.35)
 const pole=[[2.45,-2.63,'廊灯左座',1.1],[2.45,1.82,'廊灯右座',1.1]]
 const center=[5.1,-.47,'粉墙',1.31]
 const lamps=pole.map(([d,x,s],i)=>{
   const o=group(d,0,x);limit(d,x,.23,.226)
   disk(o,0,.04,0,.232,.08,0x37463e)
   disk(o,0,.64,0,.029,1.22,0x686f5f)
   disk(o,0,1.27,0,.149,.22,0x273b33).rotation.x=1.54
   plaque(o,s,0,.964,0,.44)
   return disk(o,0,1.27,-.12,.124,.013,0xffde71,true)
 })
 const prop=group(4.85,.035,-.43)
 disk(prop,0,.417,0,.027,.83,0x5b442b)
 box(prop,0,.833,0,.302,.044,.221,0x4b4538)
 const knob=disk(prop,0,1.049,0,.058,.391,0x8e7242)
 let lights=token?.lights?.slice()||[false,false],light=-1,move=-1,offset=0,stop=0,arm=-1,stage=token?.stage??0,answer=0,printed=false
 const text=['把两边的灯分别照向那支保温杯。','请两个人错身，看看影子跟着谁。','先替她签字，写到一半就松手。']
 function key(k){
   const i=closest(pole,1.45),t=now()
   if(k==='e'&&stage===2){
     if(answer===0){
       answer=1;move=t;knock(.22,true);say('我把食指弯了起来','中指压住笔杆。这毛病小时候挨过不少骂。<br>随时按 Q 松手。',5)
     }
     return
   }
   if(k==='e'){
     if(i<0)return help('走到廊灯旁，按一下灯座上的铜片。')
     light=light===i?-1:i
     if(light>=0)lights[i]=true
     A.tap(i?.6:-.6);face(center,-.057)
     if(stage===0){
       say('粉墙',light<0?'灯灭，杯子的影子也没了。':i?'右灯亮。保温杯的影子落在左边。':'左灯亮。影子往右。',3.65)
       if(lights.every(Boolean)){stage=1;A.room(.92);say('许禾','「先照一样死物。好了，换我们来。」',3.95)}
     }
     return
   }
   if(k==='q'){
     if(!stage)return help('先把两边廊灯各试一回。')
     if(stage===2){
       if(answer!==1)return help('先让它看见你握笔。')
       stop=t;answer=2;knock(-.56,true)
       say('我松开了手','墙上的那只手接着往下写。',4.55)
       save('shadow.nib','1')
       return finish('',4.56)
     }
     if(light<0)return help('没开灯，影子找不到墙。')
     move=t;arm=-1;offset=0
     say('林夏','「我往边上让一点。你盯住她，别看我。」',3.34)
     return
   }
   if(stage===1&&(k==='1'||k==='2')){
     if(offset<.92)return help('先按 Q 请她们动一下，看到底谁动了。')
     if(k==='2'){
       if(arm===2)return fail('许禾站在原地，两条影子却同时跟着另一个人横移。')
       arm=2;return say('许禾','「你再照一次。我刚才真没动。」<br>按 Q 再试。再选 2 就让她走。',5.15)
     }
     stage=2;face(center,-.065);knock(.34,true);move=-1
     say('许禾','「穿针，举手机，摸口袋……最后一个，咱们让他自己试。」',4)
   }
 }
 face(center,-.061);say('旧居东门廊','「我一走开，影子就跟她走。」<br>许禾抱着胳膊站在檐底下。',5.71)
 function step(dt){
   let t=now(),i=closest(pole,1.45)
   if(move>=0&&stage===1){
     offset=clamp((t-move)/1.58)
     if(t-move>1.59&&t-move<1.59+dt)K.record('许禾一直没动，两条影子都向左移了。')
   }
   const dx=.51*Math.sin(offset*Math.PI*.5)
   let first=[girls[0][0],girls[0][1]-dx]
   cast('girl',first,dt,{speed:stage===1&&offset>0&&offset<.96?.37:0})
   cast('xu',girls[1],dt,{pitch:-.12})
   for(let k=0;k<2;k++)lamps[k].visible=light===k
   if(light>=0)lamp(pole[light],0xe6c68c,3.75,1.33)
   prop.visible=stage===0
   const writing=answer===1?clamp((t-move)*.21,0,.46):answer===2?.46+.54*clamp((t-stop)/3.45):0
   wall.paint([light,stage,Math.round(offset*38),Math.round(writing*80),answer].join('/'),(g,w,h)=>{
     g.fillStyle=light<0?'#343d42':'#aa9865';g.fillRect(0,0,w,h)
     const bright=light!==-1,src=light===1?520:160
     if(bright){
       const lit=g.createRadialGradient(src,152,1,src,145,417)
       lit.addColorStop(0,'#fcdf9b');lit.addColorStop(1,'#897652')
       g.fillStyle=lit;g.fillRect(0,0,w,h)
     }
     for(let j=0;j<8;j++){g.fillStyle='#382b2011';g.fillRect(0,32+j*48,w,2)}
     g.fillStyle='#232322';g.globalAlpha=bright?.88:.12
     if(!stage){
       let a=light===1?235:467
       g.fillRect(a,173,31,77);g.fillRect(a+10,241,8,h);g.fillRect(a-31,244,86,9)
       return
     }
     const silhouette=(x,j)=>{
       g.save();g.translate(x,0);g.fillStyle='#232320'
       g.beginPath();g.moveTo(-41,h);g.quadraticCurveTo(-62,178,-39,151)
       g.lineTo(-11,138);g.lineTo(-8,126);g.lineTo(11,126);g.lineTo(15,139);g.lineTo(42,149)
       g.quadraticCurveTo(51,168,49,h);g.fill()
       g.beginPath();g.ellipse(0,102,30,41,j?-.1:.07,0,7);g.fill()
       if(j)g.fillRect(-31,92,66,40)
       else{g.beginPath();g.ellipse(36,122,11,47,-.28,0,7);g.fill()}
       g.restore()
     }
     if(stage===1){
       const shift=(light===1?-84:84)-110*dx
       silhouette(192+shift,0);silhouette(569+shift,1)
     }else{
       const x=181+390*writing,y=147+Math.sin(writing*92)*14
       g.lineWidth=5;g.strokeStyle='#3b3226';g.beginPath();g.moveTo(181,147)
       for(let j=0;j<writing*140;j++)g.lineTo(181+390*j/140,147+Math.sin(j*92/140)*14)
       g.stroke()
       g.save();g.translate(x,y);g.rotate(-.51);g.fillRect(-4,-138,8,142)
       g.beginPath();g.ellipse(23,-48,41,31,.35,0,7);g.fill()
       g.fillRect(35,-66,173,48);g.restore()
       noteText(g,answer===2?'到　　齐':'夜间交接',355,288,37,'#42352f','center')
     }
   })
   receipt('粉墙　／　灯座', (light===-1?'灯灭':light?'右灯':'左灯')+'<br><b>'+(stage===0?'试灯　'+lights.filter(Boolean).length+' / 2':stage===1?'脚步 1　影子 2':answer===2?'我的笔停了':'值班人签名')+'</b>')
   const lead=stage?center:pole[lights[0]?1:0]
   hud(text[stage],!stage?'E 开关廊灯　·　两边各试一次':stage===1?'E 换灯　·　Q 让林夏动一下　·　影子跟谁　1 林夏　2 许禾':answer===0?'E 落笔':answer===1?'Q 松手':'',lead)
 }
 return {key,step,checkpoint:()=>({lights,stage:0}),get state(){return {stage,light,lights,offset,arm,answer}}}
}

export function gauge(K,token){
 const {S,A,xy,near,face,now,hud,receipt,say,help,knock,finish,fail,soft}=K
 const {group,disk,box,plaque,limit}=S
 const pickup=[4.91,.19,'最干的栏杆',1.11]
 const stand=group(pickup[0],0,pickup[1])
 limit(4.91,.19,.094,1.35)
 for(let x of [-1.28,0,1.28])disk(stand,x,.541,0,.026,1.07,0x3c514c)
 for(let y of [.31,.76,1.07])disk(stand,0,y,0,.032,2.68,0x3f4947).rotation.z=1.57
 box(stand,0,1.161,0,.348,.089,.086,0x263032)
 for(let i of [-1,1])box(stand,.141*i,1.181,0,.073,.076,.143,0x26221d)
 const yard=group(4.91,.69,-.64)
 box(yard,0,.551,0,.18,1.45,.05,0xebe1bf)
 const tick=box(yard,0,0,.046,.231,.048,.043,0xd64737,true)
 const water=box(yard,0,0,.043,.241,.023,.045,0x82d1e1,true)
 for(let j=0;j<13;j++)box(yard,-.034,-.064+j*.102,.028,j%3?.042:.104,.009,.008,0x253532)
 plaque(stand,'水尺 · 夜间',.767,1.4,.017,.682)
 const waves=group(4.91,1.64,.19)
 const signal=Array.from({length:21},(_,i)=>box(waves,(i-10)*.044,0,0,.019,.13,.018,0x8cbcb5,true))
 const messages=['「等……等一下！」','「已经走了。别等了。」','「我在这边能看见她。」']
 const words=['等一下','已经走了','看得见她']
 const goals=[8,4,10]
 let started=false,stage=token?.stage||0,waterLvl=6,steady=0,collected=false,stored=false,errors=0,blink=0,heard=-1,noise=-1
 const slack=()=>soft()?1.35:.84
 function key(k){
   if(!near(pickup,1.52))return help('声音从贴着水尺的那段栏杆传来。')
   const t=now()
   if(!started&&k==='e'){
     started=true;A.room(.92);face(pickup,-.169);A.cue(261,.61,.12,-.4,81)
     say('许禾','「把听筒往低放，别拿起来。水面到红线就听得清。」',4.77)
     return
   }
   if(!started)return
   if(k==='1'||k==='2'){
     waterLvl=clamp(waterLvl+(k==='1'?1:-1),0,12);A.cue(156+waterLvl*4,.21,.117,-.29,86)
     return
   }
   if(k==='q'){
     collected=false;steady=0;heard=-1;return
   }
   if(k!=='e')return
   if(!collected){
     errors++;steady=0;knock(.4,true,.64)
     if(errors>=3&&!soft())return fail('让蓝线接近红线后稍等片刻。字句完整再按 E，错过可以按 Q 重听。')
     return say('电话手柄','「……」<br>还没听清，字就泡散了。',3.27)
   }
   K.record('水尺第'+(stage+1)+'段　'+messages[stage])
   if(++stage===3){stored=true;say('我自己的声音','「到了。人齐了。」<br>许禾按住听筒，不让我把它拿起来。',4.65);A.room(1);return finish('',4.92)}
   steady=0;collected=false;errors=0;heard=-1
   say('许禾','「再往'+(stage===1?'下':'上')+'一点。听听另外那句。」',3.57)
 }
 face(pickup,-.17);say('鄱阳湖','把手柄搁在最干的那根栏杆上。',3.63)
 function step(dt){
   const t=now(),isNear=near(pickup,1.52)
   const level=waterLvl+.33*Math.sin(t*2.46)
   const gap=Math.abs(level-goals[Math.min(stage,2)])
   water.position.y=-.067+level*.102;tick.position.y=-.064+goals[Math.min(stage,2)]*.102
   if(started&&isNear&&!stored){
     if(!collected){
       steady=clamp(steady+(gap<slack()?dt:-dt*2),0,1.54)
       if(steady>1.5){collected=true;heard=t;say('栏杆　／　第'+(stage+1)+'段',messages[stage],5.1);knock(-.12)}
     }
     if(t>noise){
       noise=t+.39+.33*steady
       A.cue(93+stage*12+.9*gap,.548,.135,.48,53)
     }
   }
   waves.visible=started
   for(let j=0;j<21;j++){
     signal[j].scale.y=.13+Math.abs(Math.sin(j*1.23+t*2.7))*(collected?.65:.26+.13*gap)
     signal[j].material.color.setHex(collected?0xf4cf92:0x8cbcb5)
   }
   const status=collected?'「'+(words[stage]||'人齐了')+'」':gap>2?'沙……沙……':steady>.54?'快听清了':'……下雨……'
   receipt('水尺　／　已录 '+stage+' / 3',started?'红　'+goals[Math.min(2,stage)]+'　蓝　'+waterLvl+'<br><b>'+status+'</b>':'沙沙的雨声')
   hud(!started?'找到震动的栏杆，搁下听筒':stored?'这是谁说的？':collected?'声音清楚了。留下这一段。':waterLvl===goals[stage]?'先别动，等这句说完':'让蓝色水面靠近红线',!started?'靠近 E 放下听筒':stored?'':'1 升　·　2 降　·　Q 重听　·　E 留下这句话',pickup)
 }
 return {key,step,checkpoint:()=>({stage:Math.min(2,stage)}),get state(){return {stage,started,waterLvl,steady,collected,errors}}}
}

export function rewind(K,token){
 const {S,A,now,closest,face,near,hud,say,help,receipt,knock,finish,fail,soft}=K
 const {group,box,disk,limit,plaque}=S
 const order=[[1.27,-1.21],[2.68,.83],[4.4,-1.11],[5.7,-2.74]]
 const tags=['23 · 56','23 · 57','23 · 58','23 · 59']
 const audio=['伞把撞在扶手上。一个人下去了。','另一人下车。车钥匙碰到收款盒。','一只手捂住话筒。雨声一下子近了。','「人齐了。」是我的声音。']
 const trail=order.map(([d,x],j)=>[d,x,tags[j],1.18])
 const lamps=order.map(([d,x],j)=>{
   const o=group(d,0,x);o.rotation.y+=(j===1?-.53:.53);limit(d,x,.133,.32)
   for(let s of [-1,1])disk(o,s*.267,.52,0,.029,1.043,0x4e574f)
   disk(o,0,1.041,0,.036,.822,0x75765d).rotation.z=1.57
   plaque(o,tags[j],0,1.29,0,.578)
   return box(o,0,.918,0,.37,.042,.046,0x453f3c,true)
 })
 let index=token?.index??3,rests=0,rolled=-1,play=-1,lost=-1,rewinding=false,stage=0,keyHead=-1,trial=-2,after=-1
 const playAt=i=>{
   const t=now();play=i;keyHead=t;A.room(.98)
   if(i===3)A.hiss(-.24)
   else if(i===2)A.cue(81,1.29,.24,.02,31)
   else if(i===1){A.cue(1610,.47,.14,.21,879);A.cue(976,.56,.1,.73,753)}
   else knock(-.79)
   say(tags[i].replace(' · ',' 时 ')+' 分',audio[i],4.36)
 }
 function key(k){
   const i=closest(trail,1.32)
   if(stage){
     if(k==='q')return playAt(1)
     if(k==='e')return playAt(3)
     if(k==='1'||k==='2'){
       if(k==='2'){
         if(trial===2)return fail('钥匙用旧鞋带拴在我右手上。我已经下车，后面那句话却是从驾驶位说的。')
         trial=2;return say('林夏','「那副钥匙，你不是总拴在手腕上吗？」<br>可以再听一次。',5.38)
       }
       say('许禾','「你也下去接过我。」',3.7)
       return finish('',3.87)
     }
     return
   }
   if(i<0)return help('在栏杆前听。要从离零点最近的那一分钟，往回倒。')
   if(k==='q'){playAt(i);return}
   if(k!=='e')return
   if(i!==index){
     playAt(i);rests++;return say('手柄','雨声压住了前面那一段。<br>下一段该是 '+tags[index]+'。',3.7)
   }
   if(play!==i||keyHead<0){playAt(i);return}
   if(now()-keyHead<.56)return help('让钥匙和收款盒碰完那一下。')
   lamps[i].material.color.setHex(0xcfe1b1);index--;play=-1;A.tap(.73)
   if(index<0){stage=1;say('我抬起右手','我用旧鞋带把钥匙拴在手腕上。<br>先后两份声音都是真的。',5.21);return}
   face(trail[index],-.18);say('带子倒过来','还有 '+(index+1)+' 分钟。',1.64,false)
 }
 face(trail[index],-.165)
 say('门廊','「从你说人齐的那一声往回听。一分钟一分钟来。」',5.08)
 function step(dt){
   const i=closest(trail,1.32)
   receipt('倒带　／　零点前',stage?'23 · 57　钥匙<br>23 · 59　我的声音':'下一段　<b>'+tags[index]+'</b><br>已收　'+(3-index)+' 分钟')
   hud(stage?'谁在五十七分下了车？':'从零点往回听　·　接回 '+tags[index]+' 的声音',stage?'Q 听钥匙　·　E 听说话　·　1 我也下去了　2 我没离开车':i<0?'走近栏杆　·　T 转身':play===i?'Q 再听　·　E 接进带子':'E 听这一分钟',stage?null:trail[index])
 }
 return {key,step,checkpoint:()=>({index}),get state(){return {index,play,stage,rests}}}
}
