import {timerAlarm} from './alarm.mjs'
// Time advances on simulation steps, not browser wall-clock time.
export function lifetime(){
 const sound=timerAlarm()
 const full=180,warn=30
 let remain=full,phase=0,age=0,active=false
 function reset(){
   remain=full;phase=age=0;active=false
   sound.reset()
 }
 function start(){
   reset();active=true
 }
 function step(dt,drain=0){
   if(!active)return
   if(remain>0){
     remain=Math.max(0,remain-dt-drain)
     if(remain<=warn)phase=(phase+dt*(1.36+1.23*(1-remain/warn)**2))%1
   }else age+=dt
 }
 const low=()=>active&&remain>0&&remain<=warn
 const pulse=()=>low()&&phase<.515
 function display(mute){
   sound.update(!mute&&low(),pulse(),remain)

 }
 return {start,step,reset,display,unlock:()=>sound.unlock(),hush:()=>sound.reset(),
    get seconds(){return remain},get low(){return low()},get pulse(){return pulse()},
    get empty(){return active&&remain===0},get age(){return age}}
}
