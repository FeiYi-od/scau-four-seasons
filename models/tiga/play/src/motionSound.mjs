// Movement and collision events share the same sample bank.
// Only a support change emits a heel strike. No wall-clock footstep timers.
const cap=x=>Math.min(1,Math.max(0,x))
const weight={multi:1,sky:.92,power:1.12}
const tone={multi:1,sky:1.09,power:.89}
const variations=[.982,1.033,.959,1.013,1.045,.99,.942,1.018]
export function motionSound(cue){
 let shoe=0,wind=0,nextWind=0,crunchAt=0,sonicAt=0,aboveMach=false
 function reset(){
   nextWind=crunchAt=sonicAt=wind=shoe=0
   aboveMach=false
 }
 function student(events){
   for(const event of events)if(event.type==='actor.footstep'){
     const {speed,foot}=event.data
     const running=speed>3.1
     cue((running?'shoe':'grass')+shoe%3,.55+.37*cap(speed/5.7),variations[shoe%8],foot==='left'?-.105:.105)
     shoe++
   }
 }
 function impact(s,kind,strength,foot,speed){
   const gain=weight[s.form], pitch=tone[s.form]
   if(kind==='step'){
     if(s.air||s.flying||s.melee||s.dive||s.crouch>.18)return
     const running=s.run>.48,side=foot===0?-1:1
     const hit=(running?'dash':'stride')+(s.steps-1)%(running?3:5)
     const hard=s.floor>s.ground+1.2
     const level=gain*(.62+.15*s.run+.12*cap(speed/15))
     cue(hit,level,pitch*variations[(s.steps-1)%8]*(hard?1.085:1),side*.135)
     if(hard)cue('wall',.22,pitch*1.36,side*.07)
   }else if(kind==='wall'){
     cue('wall',gain*(.28+strength*.81),pitch*.93)
   }else if(kind==='land'){
     // Speed is pre-contact vertical speed, before the solver zeros it.
     // Mild drops stay soft. A dive and a long free fall have distinct tails.
     const hit=s.dive?'slam':speed<7?'settle':speed<18?'land':'stomp'
     cue(hit,gain*(.56+.53*cap(speed/30)),pitch*(1.055-.16*cap(speed/52)))
   }
 }
 function airborne(s,time,props){
   if(props>0&&time>=crunchAt){
     crunchAt=time+.23
     cue('crunch',.56+.12*Math.min(3,props),tone[s.form]*variations[s.steps%8])
   }
   if(!s.flying){nextWind=0;aboveMach=false;return}
   const speed=Math.hypot(s.vx,s.vy,s.vz)
   if(speed>343&&!aboveMach&&time>sonicAt){
     sonicAt=time+1.85;cue('sonic',.87,tone[s.form])
   }
   if(speed>343)aboveMach=true
   if(speed<301)aboveMach=false
   if(speed>17&&time>=nextWind){
     const ratio=.89+.19*cap(speed/115)+.15*cap(speed/1200)
     cue('wind'+wind%2,.22+.58*cap(speed/91)+.33*cap(speed/1400),ratio,wind%2?.18:-.18)
     nextWind=time+.6/ratio
     wind++
   }
 }
 function jump(s){
   const name=s.jumpStage===2?(s.bigJump?'airLeap':'airHop'):(s.bigJump?'leap':'launch')
   cue(name,weight[s.form],tone[s.form],s.jumpStage===2?.075:-.075)
 }
 function melee(s,prev){
   if(!s.melee)return
   const kick=s.melee==='kick'
   // Place peak airflow close to full extension, not at button down.
   const onset=kick?.045:.155
   if(prev<onset&&s.meleePhase>=onset)cue(s.melee,weight[s.form],tone[s.form],.15)
   if(kick&&prev<.86&&s.meleePhase>=.86)cue('replant',.82,tone[s.form],.12)
 }
 return {reset,student,impact,airborne,jump,melee}
}
