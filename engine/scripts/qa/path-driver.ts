// SPDX-License-Identifier: MIT
import {cycleLock} from '../../src/systems/riding'
// Closed-loop control of normal player commands for route and grade tests.
import type {World} from '../../src/kernel/world'
import type {Vec} from '../../src/content/schema'
import type {Cmd} from '../../src/kernel/protocol'
import {clamp,look,plane,forward,vadd,wave,delta} from '../../src/kernel/math'

export function driver(w:World,id:string,go:(cmd:Cmd,n:number)=>void,aim:(point:number,target:Vec)=>void=()=>{}){
  const a=w.actor,s=w.state
  const walk=(path:Vec[])=>{
    for(let j=1;j<path.length;j++){
      const q=path[j];aim(j,q)
      let d0=Infinity,stalls=0
      for(let loops=0;loops<1000;loops++){
        const d=plane(a.p,q)
        if(d<.136&&Math.abs(a.p[1]-q[1])<.28)break
        if(d<d0-.01){d0=d;stalls=0}
        if(++stalls>22||loops===999)throw Error('cannot walk')
        const steep=Math.abs(q[1]-a.p[1])>.2*d
        w.request({type:'look',yaw:look(a.p,q),pitch:-.115},'agent')
        go({type:'move',forward:clamp(d*1.48,.15,1),right:0,sprint:d>2.4&&!steep},d<1.4?4:6)
      }
    }
    go({type:'move',forward:0,right:0},35)
  }
  const rideTo=(path:Vec[])=>{
    const v=s.vehicles[id],spec=w.defs.get(id)!.ride!,end=path.at(-1)!
    let j=0,stall=0
    for(let k=0;k<20000;k++){
      const p=vadd(a.p,forward(v.yaw),-spec.rearHub![2])
      const rem=plane(a.p,end)
      if(j>=path.length-4&&rem<.28+v.speed*v.speed/14.4)break
      // The test driver looks ahead for a bend. This affects only the
      // recorded player input, never the vehicle model or speed controls.
      let curveAhead=0
      for(let h=j+1;h+1<path.length&&plane(p,path[h])<6;h++){
        const at=path[h],to=path[h+1],from=path[h-1]
        if(plane(from,at)<.6||plane(at,to)<.6)continue
        const bend=Math.abs(wave(look(from,at)-look(at,to)))
        curveAhead=Math.max(curveAhead,bend)
      }
      let r=curveAhead>.5?1.48:clamp(1.56+v.speed*.37,1.57,4.1),best:Vec=p
      for(let i=j;i+1<path.length;i++){
        const at=path[i],to=path[i+1],x=to[0]-at[0],z=to[2]-at[2]
        const u=clamp(((p[0]-at[0])*x+(p[2]-at[2])*z)/(x*x+z*z||1))
        if(i===j&&(u>=.999||plane(p,to)<.48||plane(at,to)<.8)&&i+2<path.length){j++;continue}
        const q=i===j?vadd(at,delta(to,at),u):at,d=plane(q,to)
        if(d>r||i+2===path.length){best=vadd(q,delta(to,q),Math.min(1,r/(d||1)));break}
        r-=d
      }
      aim(j,best)
      const speed=v.speed,err=wave(look(p,best)-v.yaw)
      const curve=2*Math.sin(err)/Math.max(.5,plane(p,best))
      const max=cycleLock(spec,speed)
      const right=clamp(-Math.atan(spec.wheelbase*curve)/max,-1,1)
      const cruise=Math.min(spec.maxSpeed,curveAhead>.5?1.95:5.5,Math.sqrt(1.78/Math.max(.01,Math.abs(curve))),Math.sqrt(rem*11))
      go({type:'move',forward:cruise/spec.maxSpeed,right,brake:speed>cruise+.37},5)
      if(v.speed<.01)stall++;else stall=0
      if(stall>11||k>19998||plane(a.p,best)>9)throw Error('cannot ride')
    }
    go({type:'move',forward:0,right:0,brake:true},90)
    if(plane(a.p,end)>1.3)throw Error('overshoot')
  }
  return {walk,rideTo}
}
