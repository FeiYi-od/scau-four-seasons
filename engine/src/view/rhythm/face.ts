// SPDX-License-Identifier: MIT
import {angle,keys,type SongData} from '../../systems/rhythm/songs'
import {rank,seconds,total,type Round,type Deck} from '../../systems/rhythm/session'
import {clamp} from '../../kernel/math'
import {HZ} from '../../kernel/protocol'
import {arc,contour,dot,halo,ink,plate,ramp,sparkle,tau,type Ink} from './ink'

const shift=(k:number,r:number)=>[r*Math.cos(angle(k)),r*Math.sin(angle(k))] as const
const padLabels=['Y','B','A','X','↓','←','↑','→']
const mint='#5afee9',coral='#ff8767',gold='#fff296',navy='#092139'
function control(c:Ink,x:number,y:number,w:number,caption:string){
  plate(c,x,y+5,w,80,40,'#009a99')
  plate(c,x,y,w,80,40,ramp(c,x,y-40,x,y+40,'#ffffff','#adfff0'))
  ink(c,x+17,y+1,caption,35,navy)
  const a=x-w*.5+43
  c.beginPath();c.moveTo(a-8,y-14);c.lineTo(a+12,y);c.lineTo(a-8,y+14);c.fill()
}
function arrow(c:Ink,x:number){
  c.save();c.translate(x,26)
  dot(c,0,0,42,'#051934cf')
  arc(c,0,0,41,0,tau,2,'#d1ffffb0')
  if(x<0)c.scale(-1,1)
  c.lineCap='round';c.lineJoin='round';contour(c,[-5,-14,9,0,-5,14],6,'white')
  c.restore()
}
function card(c:Ink,art:HTMLCanvasElement,s:SongData,selected:boolean,side:number,index:number,n:number,best:number,t:number){
  c.drawImage(art,-380,-380,760,760)
  if(selected){
    plate(c,0,-279,179,41,22,'#08182eba')
    ink(c,0,-278,'选 曲   '+(index+1)+' / '+n,23,'white')
    if(n>1){arrow(c,-292);arrow(c,292)}
  }else{
    plate(c,0,-273,189,46,23,'#061a36ec')
    ink(c,0,-272,side?'02   /   右 机':'01   /   左 机',23,'white')
  }
  const glow=1+Math.sin(t*3)*.04
  c.save();c.translate(0,26);c.transform(1,0,-.12,1,0,0)
  ink(c,-2,6,s.title,88,'#04223a')
  ink(c,1,0,s.title,88,'#fffef2')
  c.restore()
  ink(c,0,94,s.genre+'   /   '+s.bpm+' BPM',25,s.color,850)
  if(selected){
    ink(c,0,140,s.level+'    ·    '+s.notes.length+' 拍    ·    '+Math.ceil(s.duration)+' 秒',25,'#fff')
    c.save();c.translate(0,225);c.scale(glow,glow);control(c,0,0,249,'开始演奏');c.restore()
    if(best>0)ink(c,0,306,'最佳   '+best.toLocaleString('en-US'),24,gold)
  }else{
    for(let i=-12;i<=12;i++)plate(c,i*14,164,9,9+43*Math.pow(Math.sin(t*2.6+Math.cos(i*2.42)),2),5,i%4?s.color:'#fff')
    ink(c,0,243,'R I P P L E',30,'#ffffff')
  }
}
function result(c:Ink,art:HTMLCanvasElement,r:Round,s:SongData,best:number){
  c.drawImage(art,-380,-380,760,760)
  dot(c,0,0,382,'#041532a8')
  ink(c,0,-282,s.title+'   /   '+s.level,25,'#ffffff')
  halo(c,0,-153,162,s.color,.42)
  ink(c,0,-157,rank(r),196,gold,900,'center','italic')
  const combo=r.misses===0?'全连达成':'演奏结束'
  ink(c,0,-37,combo,31,s.color,800)
  ink(c,0,41,total(r).toLocaleString('en-US'),89,'white',900)
  ink(c,0,114,'精准 '+r.perfect+'    连击 '+r.peak+'    错过 '+r.misses,28,'#edf7ff')
  if(total(r)>0)ink(c,0,159,'个人最佳   '+Math.max(best,total(r)).toLocaleString('en-US'),23,gold)
  control(c,0,240,235,'再来一次')
  arrow(c,-292);arrow(c,292)
}
const tone=(lane:number)=>lane<4?coral:mint
function clockFace(c:Ink,art:HTMLCanvasElement,s:SongData,r:Round,tick:number){
  const t=seconds(r,tick),beat=t/s.beat-4,beatPhase=beat-Math.floor(beat)
  const pulse=Math.pow(1-beatPhase,3)
  c.drawImage(art,-380,-380,760,760)
  dot(c,0,0,380,'#011027d9')
  for(let l=0;l<8;l++){
    const a=angle(l),color=tone(l)
    arc(c,0,0,251,a-.36,a+.36,219,color+'0b')
    arc(c,0,0,350,a-.29,a+.29,8+pulse*5,color+'aa')
    arc(c,0,0,350,a-.1,a+.1,8,'#edffff')
    const [x,y]=shift(l,350)
    dot(c,x,y,11,navy)
    arc(c,x,y,11,0,tau,4,color)
  }
  for(let i=0;i<4;i++)arc(c,0,0,148+(beatPhase+i)*47,0,tau,1.5,'#96dce649')
  for(let i=0;i<84;i++){
    const a=i*tau/84
    arc(c,0,0,150,a,a+.043,5+5*Math.cos(i*2.4+beat*3)+8*pulse,i%7?'#adcaff78':'#f3ecff')
  }
  dot(c,0,0,139,'#07142ee8')
  arc(c,0,0,143,-Math.PI/2,-Math.PI/2+tau*clamp(t/s.duration),6,s.color)
  const recent=r.recent.at(-1),age=recent?(tick-recent.tick)/HZ:8
  if(beat<0){
    ink(c,0,-69,'预备',30,'white')
    ink(c,0,7,String(Math.ceil(-beat)),100+11*pulse,s.color)
    ink(c,0,86,'触线时按下',24,'white')
  }else{
    ink(c,0,-74,String(total(r)).padStart(6,'0'),31,'#e3fbff')
    ink(c,0,-9,String(r.combo),83+6*pulse,'white')
    ink(c,0,44,'C O M B O',17,s.color,700)
    if(r.judged.includes('hold'))ink(c,0,88,'按 住',31,gold)
    else if(recent&&age<.52){
      const mark=recent.grade
      ink(c,0,88,mark==='perfect'?'精准':mark==='good'?'漂亮':mark==='miss'?'错过':recent.error<0?'偏早':'偏晚',30,
        mark==='perfect'?gold:mark==='miss'?'#ff829d':'#eee8fd')
    }else ink(c,0,87,s.title,21,'#e6eefc')
  }
  // Lights run up short radial faders. The two colours always mean hands,
  // independent of record, chart speed, judgement or left/right console.
  const lookahead=Math.min(s.beat*2,1.04)
  for(let i=s.notes.length-1;i>=0;i--){
    const n=s.notes[i],flag=r.judged[i]
    if(n.at-t>lookahead||flag&&flag!=='hold')continue
    const u=clamp(1-(n.at-t)/lookahead),radius=169+181*u
    const color=tone(n.lane),a=angle(n.lane)
    c.save();c.rotate(a);c.lineCap='round'
    const length=n.length?181*clamp((n.at+n.length-t)/lookahead,0,n.length/lookahead):0
    const tail=Math.max(167,radius-length)
    if(n.length){
      contour(c,[tail,0,radius,0],35,'#ffdf58');contour(c,[tail,0,radius,0],15,'#fff9bd')
    }else{
      const fade=ramp(c,Math.max(154,radius-94),0,radius+1,0,color+'00',color+'ac')
      plate(c,radius-38,0,77,29,14,fade)
    }
    halo(c,radius,0,61,color,.52)
    plate(c,radius,0,41,74,19,'#042341')
    plate(c,radius,0,36,69,17,n.length?gold:color)
    plate(c,radius,0,17,48,9,'#ffffff')
    c.restore()
  }
  for(const h of r.recent){
    const fraction=(tick-h.tick)/32
    if(fraction<0||fraction>1)continue
    const [x,y]=shift(h.lane,341)
    c.save();c.globalAlpha=(1-fraction)**1.5
    const color=h.grade==='miss'?'#ff497e':tone(h.lane)
    arc(c,x,y,21+69*fraction,0,tau,8-5*fraction,color)
    if(h.grade!=='miss'){
      halo(c,x,y,83,color)
      for(let j=0;j<8;j++)sparkle(c,x+Math.sin(j*3)*102*fraction,y+Math.cos(j*5)*105*fraction,10,'#fffbd3')
    }
    c.restore()
  }
}
function keycap(c:Ink,l:number,side:number,s:SongData,d?:Deck,tick=0,t=0,pad=false){
  const a=angle(l),r=d?.round,playing=r&&!r.paused&&!r.finished
  const h=playing?r.recent.find(v=>v.lane===l&&tick-v.tick<16):undefined
  const hit=h&&h.grade!=='miss'
  const active=playing&&r.pressed[l]
  const hint=playing&&s.notes.some((n,i)=>n.lane===l&&!r.judged[i]&&n.at>seconds(r,tick)-.12&&n.at<seconds(r,tick)+.48)
  const returning=r?.paused&&s.notes.some((n,i)=>n.lane===l&&r.judged[i]==='hold')
  const color=returning?gold:d?tone(l):side?'#ffc08b':'#6effed',lit=!!(hit||hint||active||returning)
  c.save();c.rotate(a)
  arc(c,0,0,432,-.4,.4,112,active?'#ffffff':ramp(c,376,0,484,0,
    lit?color:'#b9d3de',lit?'#fff':'#fcfffe',lit?color:'#f4fffd',color))
  if(d&&!s.lanes.includes(l)&&!lit)arc(c,0,0,432,-.4,.4,106,'#1a40573b')
  arc(c,0,0,477,-.4,.4,12,lit?'white':color)
  arc(c,0,0,472,-.4,.4,2,'#ffffff')
  arc(c,0,0,388,-.4,.4,7,lit?color:'#476a77')
  for(const sign of [-1,1])for(let j=0;j<3;j++){
    c.save();c.rotate(sign*(.259+.019*j))
    plate(c,430,0,24-j*6,3,2,lit?'#fff':'#23657542');c.restore()
  }
  c.restore()
  const [x,y]=shift(l,431)
  if(d){
    if(lit)halo(c,x,y,85,color,.62)
    if(lit)dot(c,x,y,31,'#13283b')
    ink(c,x,y+1,pad?padLabels[l]:keys[l],47,lit?'white':s.lanes.includes(l)?'#183044':'#889fa8')
  }else{
    const v=.5+.5*Math.cos(3*t-l*.8)
    halo(c,x,y,56,color,v*.6)
    c.save();c.translate(x,y);c.rotate(a)
    for(let j=-2;j<=2;j++)plate(c,0,j*9,8+v*(3-Math.abs(j))*9,4,2,'#163550a6')
    c.restore()
  }
}
export function face(c:Ink,art:HTMLCanvasElement,s:SongData,side:number,tick:number,d?:Deck,best=0,pad=false){
  const t=tick/HZ,r=d?.round,px=c.canvas.width/1000
  c.setTransform(px,0,0,px,500*px,500*px)
  c.fillStyle='#101b30';c.fillRect(-500,-500,1000,1000)
  c.save()
  c.beginPath();c.arc(0,0,368,0,tau);c.clip()
  if(!d||!r)card(c,art,s,!!d,side,d?.index??0,d?.songs.length??1,best,t)
  else if(r.finished)result(c,art,r,s,best)
  else{
    clockFace(c,art,s,r,r.paused??tick)
    if(r.paused){
      dot(c,0,0,378,'#001229d6')
      ink(c,0,-90,'暂停',65,'#eafffc')
      ink(c,0,-20,r.judged.includes('hold')?'继续后长按亮键':s.title,27,s.color)
      control(c,0,93,231,'继续演奏')
    }
  }
  c.restore()
  arc(c,0,0,364,0,tau,5,'#092135')
  arc(c,0,0,359,0,tau,2,s.color)
  for(let l=0;l<8;l++)keycap(c,l,side,s,d,tick,t,pad)
}
