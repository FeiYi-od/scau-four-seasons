// SPDX-License-Identifier: MIT
// Lines are tied to the run, not to wall time. A stop files the whole leg
// so a driver who was busy braking can read what the radio missed.
type Message=[string,string]
type Leg=[Message,Message]
const outbound:Leg[]=[
  [['调度台','「04，你车上的女生，怎么知道我姓什么？」'],['驾驶台','我摸了摸对讲机。通话键一直是按下去的。']],
  [['读卡器','林夏，下车成功。'],['乘车记录','教四下车。日期是七天前。那晚我妹没回寝室。']]
]
const boarded:Leg[]=[
  [['最后一排','「哥，车窗别开。她不知道我坐哪儿。」'],['右侧车窗','有人沿着车窗敲过去。到最后一排，停了。']],
  [['最后一排','「哥，西园还有饭吗？我今天只吃了早饭。」'],['读卡器','西园食堂，扣款成功。消费时间，明早六点十分。']]
]
const leftBehind:Leg[]=[
  [['读卡器','林夏，上车成功。'],['驾驶台','我没开门。后排传来拧衣服的声音。']],
  [['最后一排','「哥，你刚才看见我了。怎么没开门？」'],['读卡器','西园食堂，扣款成功。消费时间，明早六点十分。']]
]
const points=[[.14,.54],[.09,.71],[.12,.49],[.19,.66]]
const leg=(i:number,picked:boolean)=>i<2?outbound[i]:(picked?boarded:leftBehind)[i-2]

export function rideNotes(){
 let current=-1,sent=0,until=-Infinity,caption=''
 function reset(){current=-1;sent=0;until=-Infinity;caption=''}
 function listen(i:number,picked:boolean,fraction:number,seconds:number,clear:boolean,ping:()=>void){
   if(i!==current){reset();current=i}
   if(!clear)return ''
   if(seconds<until)return caption
   if(seconds<until+2||sent>=2||fraction<points[i][sent])return ''
   const [from,words]=leg(i,picked)[sent++]
   caption='<b class="air">'+from+'</b>'+words
   until=seconds+5
   ping()
   return caption
 }
 function log(stops,i:number,picks:string,atStop:boolean){
   const rows:string[]=[]
   for(let n=0;n<=i;n++){
     const count=n<i||atStop?2:n===current?sent:0
     if(!count)continue
     const decision=picks[n]==='1'?'开门':picks[n]==='0'?'未开门':atStop?'已靠站':'途中'
     const lines=leg(n,picks[1]==='1').slice(0,count)
     rows.unshift('<b class="intent">0'+(n+1)+'　'+stops[n+1].name+'　·　'+decision+'</b>'+
       lines.map(([from,words])=>'<b class="air">'+from+'</b>'+words).join('<br>'))
   }
   return rows.join('')||'还没有录到通话。行车时先看路，靠站后可以回来查这一段。'
 }
 return {reset,listen,log}
}
