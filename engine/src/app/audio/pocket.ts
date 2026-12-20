// SPDX-License-Identifier: MIT
import {clamp} from '../../kernel/math'
import type {Cue} from '../../systems/acoustics'

/** Cross the edge of the pocket once in each direction. A reversed
 * gesture before contact, a held screen, or tiny frame jitter is silent.
 * Render time can advance even when the world clock has been paused. */
export class Pocket{
  private previous=0
  private out=false
  private top=0
  move(progress:number,tick:number):Cue|undefined{
    if(!Number.isFinite(progress))return
    const now=clamp(progress),prior=this.previous
    this.previous=now
    const open=now>prior
    if(this.out){
      this.top=Math.max(this.top,now)
      if(open||now>Math.min(.46,this.top-.15))return
      this.out=false
    }else{
      if(!open||now<.215||prior>=.215)return
      this.out=true
      this.top=now
    }
    const drag=open?1:.89
    return {id:tick+(open?43:47),tick,label:open?'handset.out':'handset.in',gain:1,distance:0,
      pan:open?-.21:-.29,occluded:false,cutoff:9200,
      samples:[{group:open?'draw':'pocket',gain:open?.121:.064,speed:open?1.34:1.32}],parts:[
        {kind:'noise',hz:open?580:1480,end:open?1810:415,level:.092*drag,duration:.234,delay:0,attack:.033,hold:.021,q:.54},
        {kind:'noise',hz:open?1950:2720,end:926,level:.057,duration:.156,delay:.062,attack:.023,q:.69},
        {kind:'noise',hz:1270,end:514,level:.042,duration:.103,delay:.105,attack:.012,q:.46},
        {kind:'noise',hz:365,end:97,level:open?.084:.164,duration:.11,delay:open?.016:.109,attack:.007}]}
  }
}
