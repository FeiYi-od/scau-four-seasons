import {read,save} from './volumes'

export function tape(K,token){
 const {S,A,near,closest,face,now,finish,fail,hud,say,help,knock,lamp,record,soft,receipt,dark}=K
 const {box,group,limit,plaque,disk}=S
 const desk=[3.41,0,'夜班教学带',1.23],phones=[[2.87,-2.38,'西分机',1.31],[2.87,2.38,'东分机',1.31]]
 const live=token?.live??(read('parcel.name')==='1'?0:1)
 const isLive=i=>i===live
 const consoleUnit=group(desk[0],0,0)
 limit(desk[0],0,.28,.58)
 for(const i of [-1,1])for(const z of [-.21,.21])box(consoleUnit,i*.48,.418,z,.041,.836,.041,0x584029)
 box(consoleUnit,0,.837,0,1.21,.091,.61,0x704729)
 box(consoleUnit,0,.941,0,.98,.115,.49,0x353836)
 box(consoleUnit,0,1.264,-.053,.81,.579,.375,0x433f36)
 box(consoleUnit,-.062,1.27,.141,.606,.434,.059,0x181d1e)
 for(let j=0;j<8;j++)box(consoleUnit,.319,1.126+j*.022,.14,.099,.009,.009,0x111111)
 for(let i of [1,2])disk(consoleUnit,.32,1.24+i*.1,.158,.04,.037,0x808076).rotation.x=1.571
 const wheels=[-.228,.232].map(x=>{
   const o=group(0);consoleUnit.add(o);o.position.set(x,1.76,-.096);o.rotation.set(0,0,0)
   disk(o,0,0,0,.19,.027,0x242624).rotation.x=1.571
   disk(o,0,0,.024,.171,.024,0xa89474).rotation.x=1.571
   for(let j=0;j<3;j++)disk(o,Math.sin(j*2.094)*.101,Math.cos(j*2.094)*.101,.04,.05,.012,0x352e21).rotation.x=1.571
   disk(o,0,0,.052,.029,.042,0x757770).rotation.x=1.571
   return o
 })
 // A local CRT. Draw the time code, audio head and input transients on the
 // object itself. It cannot open a media stream or read microphone input.
 const scr=document.createElement('canvas');scr.width=480;scr.height=336
 const ctx=scr.getContext('2d')!
 const crt=plaque(consoleUnit,'',-.062,1.27,.175,.57)
 crt.scale.y=2.48
 const map=crt.material.map;map.image=scr;map.needsUpdate=true
 const rec=box(consoleUnit,.318,1.087,.143,.032,.012,.013,0xfa443b,true)
 for(let j=-3;j<=3;j++)box(consoleUnit,j*.103,.995,.208,.087,.04,.065,j===-3?0xc54534:0xdac8a6)
 const leds=phones.map(([d,x,label])=>{
   const o=group(d,0,x);o.rotation.y+=x>0?-.52:.52
   limit(d,x,.23,.25)
   box(o,0,.88,0,.43,1.76,.245,0x343f38)
   plaque(o,label,0,1.63,.132,.399)
   box(o,.051,1.23,.129,.211,.29,.026,0xb3ad97)
   for(let i of [-1,0,1])for(let j of [-1,0,1])box(o,.051+.05*i,1.232+.057*j,.154,.033,.04,.031,0x18201d)
   box(o,-.142,1.295,.184,.047,.334,.073,0x0e1717)
   for(let j of [-1,1])disk(o,-.142,1.295+.153*j,.213,.059,.083,0x152022).rotation.x=1.571
   for(let j=0;j<=10;j++)box(o,-.09+.05*Math.sin(j*.25),1.098-j*.043,.148,.014,.057,.021,0x141715)
   return box(o,.071,1.47,.148,.132,.024,.016,0xcffa9e,true)
 })
 let taps:number[]=token?.taps?.slice()??[],start=-1,head=-1,newTape=false,recording=true,lastPaint=-1,service=-1
 let decks=[0,0],trial=[false,false],response=[-1,-1],cut=[false,false],picked=-1
 let pass=0,flash=-3,playAt=token?4:99999,ring=0,offset=0,last=0
 const t=now,wick=i=>response[i]>=0&&response[i]+.24>t()
 const label=i=>i?'东':'西'
 const gap=()=>Math.max(0,(taps.at(-1)??0)-(taps[0]??0))
 const playing=()=>!recording&&t()>=playAt&&t()<playAt+gap()+(soft()?3.45:2.24)
 const running=()=>!recording&&t()<playAt+gap()+(soft()?3.45:2.24)
 const draw=()=>{
   const frame=Math.floor(t()*12);if(frame===lastPaint)return;lastPaint=frame
   const f=t()-playAt
   const text=(s,x,y,size=24)=>{ctx.font='bold '+size+'px Consolas,"Microsoft YaHei"';ctx.fillText(s,x,y)}
   ctx.fillStyle='#122728';ctx.fillRect(0,0,480,336)
   ctx.fillStyle='#c3ddc5'
   text('SCAU    SP    CH.05',26,43)
   text('华山  /  夜班查寝教学',26,96,33)
   if(!pass&&!taps.length){
     text('正确示范   01',26,151,38)
     text('请值班员先敲门',26,195,26)
   }else{
     ctx.fillRect(25,179,426,2)
     for(let i=0;i<taps.length;i++){
       const s=taps[i]-taps[0]
       ctx.fillStyle=recording||f>=s?'#d2ead2':'#608880'
       ctx.fillRect(35+s/(gap()+.5)*395,142+i%2*14,6,66-i%2*22)
     }
     ctx.fillStyle='#d2ead2'
     text(recording?'录入  '+taps.length:'回放  '+(cut[live]?'有人插话':'第 '+pass+' 遍'),25,258)
   }
   if(!soft()){
     ctx.fillStyle='#e6f5ec27';ctx.fillRect(0,frame*3%336,480,3)
     ctx.fillStyle='#000d1244';for(let j=0;j<336;j+=5)ctx.fillRect(0,j,480,1)
   }
   ctx.fillStyle=t()-flash<.17?'#ffe9b9':'#abcac7'
   text('2004.09.01   23:56:'+String((Math.floor(t())%60)).padStart(2,'0'),25,308,25)
   map.needsUpdate=true
 }
 function startPlayback(newInput){
   if(taps.length<2)return help('先录两下。停顿长短都可以。')
   pass++;recording=false;decks=[0,0];response=[-1,-1];cut=[false,false]
   if(newInput){trial=[false,false];picked=-1}
   playAt=t()+(newInput?4:.97);ring=0;A.room(1);A.cue(326,.26,.14,.2,54)
   say('宿管培训带　／　2004 年录制',newInput?'「查寝前，请按刚才的间隔敲门。」<br>两边的分机同时亮了。':'卷盘倒转。走到话筒边，趁它回敲时插一下。',newInput?3.8:2.1)
 }
 function key(k){
   const i=closest(phones,1.36),byDesk=near(desk,1.31)
   if(k==='q'){
     if(recording){if(!byDesk)return help('回到中间的录放机，按 Q 放带。');return startPlayback(true)}
     if(byDesk){
       taps=[];start=-1;recording=true;response=[-1,-1];cut=[false,false];trial=[false,false];picked=-1
       A.tap();say('抹音','敲一段不一样的，听它怎么学。',3.4);return
     }
     return startPlayback(false)
   }
   if(k==='e'){
     if(byDesk&&recording){
       if(start<0)start=t()
       taps.push(t()-start);flash=t();knock(.18,true)
       if(taps.length===5)startPlayback(true)
       return
     }
     if(i<0||recording)return help(recording?'录放机在两只分机中间。走到机身前。':'走到分机旁边，再把手放上去。')
     if(!playing()){
       if(running())return help('回敲还没开始。')
       startPlayback(false);return
     }
     if(cut[i])return
     trial[i]=true;cut[i]=true;knock(i?.88:-.88)
     if(isLive(i)){
       A.room(.9);A.cue(148,.46,.155,.65,82)
       say(label(i)+'分机　／　话音断了','「哎呀！你夹着我手了。」<br>她笑了。那头的敲门声停了。',4.25)
     }else{
       say(label(i)+'分机　／　磁头还在转','「查寝员请……依次……」<br>我敲上去。那头连停都没停。',4.25)
       A.cue(290,.19,.123,-.7,216)
     }
     return
   }
   if(k==='1'&&i>=0&&!recording){
     if(!trial[i])return help('先亲手试着打断这头。Q 倒回刚才。')
     if(picked!==i){picked=i;say('总机','确定让'+label(i)+'分机听到你现在的话？<br>再按一次 1 接通。换到另一头可撤销。',4.25,false);return}
     if(!isLive(i))return fail('回带的时候，注意你敲进去以后，哪一头会停下来跟你说话。')
     save('tape.live',String(i));save('tape.knocks',String(taps.length));A.room(1)
     say('值班室','「刚才是你吗？」<br>我说是。她在笑。',3.75)
     return finish('',3.6)
   }
 }
 if(token)startPlayback(true)
 face(desk,-.1);A.room(.95);say('华山　／　值班培训','「检查前请先轻敲。要等里面的人说完。」',4.4)
 function step(dt){
   const i=closest(phones,1.36),byDesk=near(desk,1.31),active=playing(),spin=recording&&taps.length||running()
   if(picked!==i)picked=-1
   if(!recording){
     for(let j=0;j<2;j++){
       while(decks[j]<taps.length&&t()>=playAt+taps[decks[j]]-taps[0]+j*.12){
         decks[j]++
         if(cut[j]&&isLive(j))continue
         knock(j?.75:-.75,!j,.81);response[j]=t()
       }
       leds[j].material.color.setHex(wick(j)?0xffc272:cut[j]&&isLive(j)?0x3c4744:active?0x9cedb9:0x577e6d)
     }
     if(!ring&&active){ring=1;record('录于 2004 年的带子，敲了我刚才那 '+taps.length+' 下。')}
   }else for(const led of leds)led.material.color.setHex(0x3c4640)
   for(const o of wheels)if(spin)o.rotation.z-=dt*2.6
   if(active&&i>=0)lamp(phones[i],0xbde2b7,1.52,1.43)
   rec.visible=recording
   draw()
   const pulse=j=>cut[j]&&isLive(j)?'中断　「哎呀」':(wick(j)?'<b>咚</b> ':'　 ')+('●'.repeat(decks[j])+'○'.repeat(taps.length-decks[j]))
   const rhythm=taps.length<2?'':taps.slice(1).map((e,k)=>(e-taps[k]).toFixed(2)).join(' · ')+' 秒'
   receipt('夜班培训　／　SP 05',recording?'录入　'+taps.length+' / 5<br><b>'+('●'.repeat(taps.length)||'等待敲门')+'</b>':('西　'+pulse(0)+'<br>东　'+pulse(1)+'<br>'+(active?'正在回敲':running()?'倒带中':'带子停了'))+(rhythm?'<br>'+rhythm:''))
   let tip=recording?byDesk?'E 敲一下　·　2 至 5 下　·　Q 放带':'先走到录放机前':i>=0?(active?'E 插一下':'Q 重放')+(trial[i]?'　·　1 '+(picked===i?'确认接通':'把电话接给这边'):''):byDesk?'去旁边试分机　·　Q 抹去重录':'靠近分机　·　Q 重放'
   const target=recording?desk:!trial[0]?phones[0]:!trial[1]?phones[1]:i<0?desk:phones[i]
   hud(recording?'随便敲几下，记住中间的停顿。':active?'趁它没敲完，打断它。':running()?'卷盘在转。':trial.some(Boolean)?'把电话接给还在听的人。':'站在分机旁边可以再听。',tip,target)
 }
 return {step,key,checkpoint:()=>({live,taps}),rift(t){
   dark(t*.26);receipt('夜班教学带','示范　02<br><b>今晚录制</b>',true);hud('「请新来的值班员跟我念。」','这是我的声音。',null)
 },get state(){return {live,taps,trial,cut,decks,recording,playAt,playing:playing(),picked,pass}}}
}
