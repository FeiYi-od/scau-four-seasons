import {look} from 'ws/kernel/math'
import {cable,clamp,notice,noteText} from './props'
import {save} from './volumes'

// At closing time the first divergence should be something the player can
// prove. It has just copied four seconds of footsteps. Nobody told it to kneel.
export function afterClosing(K,pad,gate,post){
 const {S,A,xy,world,models,now,near,dist,say,face,hud,receipt,help,soft,finish,knock,fail}=K
 const {box,disk,group,limit,plaque}=S
 const slip=[-1.71,.764,'寄包台',.962],tray=group(slip[0],0,slip[1])
 tray.rotation.y+=Math.PI
 limit(slip[0],slip[1],.199,.357)
 for(const k of [-1,1])box(tray,k*.299,.429,0,.041,.86,.356,0x344248)
 box(tray,0,.859,0,.731,.052,.428,0xe3d3b0)
 box(tray,0,.972,.082,.084,.202,.033,0x365e5f)
 const stub=notice(S,tray,0,1.057,.116,.26,.166,314)
 stub.paint(1,(g,w,h)=>{
   g.fillStyle='#e2d9b7';g.fillRect(0,0,w,h);noteText(g,'夜诊　陪同',w*.5,43,26,'#657079','center')
   g.fillRect(12,73,w-24,2);noteText(g,'05',w/2,127,72,'#2b3939','center')
 })
 plaque(tray,'寄包台',0,.772,.207,.52)
 const boots=group(pad[0],.065,pad[1])
 // The shoe is on the surface of the plate. The free ends of the blue
 // string follow the fitted hands, even when the campus is sloping.
 const low=group(0);boots.add(low);low.position.set(0,0,-.361);low.rotation.set(0,-.22,0)
 box(low,0,.014,0,.136,.028,.213,0x43788d)
 for(const j of [-1,1])disk(low,0,.014,.105*j,.068,.028,0x43788d)
 box(low,0,.059,-.056,.14,.056,.084,0x659fb4)
 for(const j of [-1,1])box(low,0,.092,-.056,.12,.007,.012,0x83d8fd,true).rotation.y=j*.55
 const centre=S.at(0),strands=[-1,1].map(j=>cable(S,[0,0,0],[0,0,0],0x348bff,.006,9))
 let opened=-1,ask=0,probe=-1,answer=-1,tied=false,found=false,walk=0,bent=0
 models.duplicate()
 boots.visible=stub.screen.visible=false
 strands.forEach(c=>c.rod.visible=false)
 function start(){
   opened=now();face(pad,-.267);A.room(1)
   say('身后','「等下。」<br>明明是我的声音。',2.77)
 }
 function key(k){
   const t=now()
   if(k==='1'){
     if(ask&&t-ask<4.18)return fail('我把那句「谢谢」说完，他就把鞋带系到了我脚踝上。闭店条的最后一句是「别道谢」。下次等他系完，去寄包台拿纸。')
     ask=t;knock(.24,true,.56)
     return say('张了张嘴','「谢……」<br>他忽然抬起头。嘴也动了一下。',4.64)
   }
   if(k==='q'){
     if(probe>=0&&t-probe<4.75)return
     probe=t;ask=0;answer=-1;A.cue(101,.23,.21,0,48)
     return say('我试着跺了一脚','一下。',1.2,false)
   }
   if(k!=='e')return
   if(!tied)return say('我的鞋','两只都系得好好的。<br>秤上的那只手，在给谁打结？',2.21)
   if(!near(slip,1.34))return help('外面寄包台上，多了张对折的号纸。')
   found=true;save('scale.probe',answer>=0?'1':'0')
   A.tap(-.5);stub.screen.visible=false
   say('号纸的背面','「五号，请陪同人不要答到。」<br>折痕里面，还粘着两根蓝线。',4.08)
   finish((answer>=0?'我跺了一下。他还了两下。':'整整四秒，他没再动。')+'我没有蹲下来系过鞋带。',4.12)
 }
 function step(dt){
   const t=now(),f=t-opened,watching=t-ask<4.18&&ask>0
   if(f>2.05&&!tied){
     tied=true;stub.screen.visible=true
     A.cue(555,.154,.11,-.14,152);A.cue(282,.43,.085,.18,66)
     say('空秤','我没蹲过。<br>他在给我妹的拖鞋打结。',3.88)
   }
   if(probe>=0&&answer<0&&t-probe>=4&&!found){
     answer=t;knock(-.53,true)
     say('四秒以后','第一下，是从秤上来的。',1.37)
   }
   if(answer>=0&&t-answer>.61&&walk!==answer&&!found){
     walk=answer;knock(.93,false,soft()?.7:1.04)
     say('第二下','从我鞋底下。',2.26)
   }
   const other=models.duplicate()
   bent=clamp((f-.16)/1.32);bent=bent*bent*(3-2*bent)
   const yaw=look(world(pad),world([-.86,1.71]))
   boots.rotation.y=yaw
   const show=!!other&&dist(pad)>.94
   boots.visible=show&&bent>.28
   strands.forEach(c=>c.rod.visible=show&&bent>.61)
   if(show){
     const reach={}
     for(const j of [-1,1]){
       const pull=.058*Math.sin((f-1.4)*3.9+j*1.4)*Math.exp(-.224*Math.max(0,f-1.5))
       reach[j===-1?'L':'R']={x:-j*(.112+pull),y:-.567+pull,z:-.172-.042*j,weight:bent,curl:1.13}
     }
     models.pose(other,world(pad,.067),yaw,t,dt,{pitch:watching?.16:-.36-.262*bent,crouch:bent,crouchRoom:0,reach})
     S.guard('other',pad,.83)
     const point=(p)=>{
       const dx=p.x-centre[0],dz=p.z-centre[2],s=Math.sin(S.yaw),c=Math.cos(S.yaw)
       return [-s*dx-c*dz,c*dx-s*dz,p.y-centre[1]]
     }
     if(bent>.61){
       low.updateWorldMatrix(true,false)
       for(const j of [-1,1]){
         const hand=other.rig[j<0?'handL':'handR'].position.clone().applyQuaternion(other.root.quaternion).add(other.root.position)
         const eyelet=hand.clone().set(.041*j,.089,-.057).applyMatrix4(low.matrixWorld)
         strands[(j+1)/2].draw(point(eyelet),point(hand),.052,.029*Math.sin(f*4.5))
       }
     }
   }
   if(found){hud('我把纸塞进口袋。','',null);return}
   const pt=near(slip,1.34)
   receipt('清场　／　人数 1',watching?'<b>「谢……」</b>':probe>=0&&t-probe<4?'四秒以后……':answer>=0?'我　1　　他　2':tied?'遗留物　挂号纸':'我的鞋　系好了',watching)
   hud(!tied?'已出闸　·　看看他在给谁系鞋':watching?'他在等我把话说完。':pt?'带走今天的号纸':'去闸外寄包台找号纸',
     !tied?'E 看鞋　·　Q 跺脚':(pt?'E 拿走号纸':'T 转向寄包台')+'　·　Q 跺脚　·　1 '+(watching?'继续道谢':'开口道谢'),tied?slip:null)
 }
 return {start,key,step,get state(){return {opened,bent,tied,ask,probe,answer,found,second:walk,body:models.duplicate()?.root.visible}}}
}
