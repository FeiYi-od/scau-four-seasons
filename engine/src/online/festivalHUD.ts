// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {distance,ico} from '../ui/icons'
import {canServe,chairs,food,handRadius,inside,line,menu,milkStops,nextRunner,onLine,panRadius,rounds,
  stoveReady,supplies,taskSlot,wok,type FestivalKind} from './festival'
import {festivalIcon,ingredientIcon} from './festivalArt'
import {horizontal,type Party} from './party'
import {RATE} from './types'

export function availableSeats(s:Party,seat:number){
  const r=s.seating!
  return r.mode==='line'||!r.armed[seat]?[line]:r.mode!=='dash'||r.owners.includes(seat)?[]:
    r.lit.flatMap((k,i)=>r.owners[i]<0?[chairs[k]]:[])
}
function task(s:Party,seat:number){
  const i=taskSlot(s,seat)
  if(i<0||s.stock![i]!==0)return wok
  return supplies[menu[s.stage].items[i]]
}
export function goals(s:Party,seat:number){
  if(s.kind==='milk')return [milkStops[s.stage]]
  if(s.kind==='cook')return [task(s,seat)]
  if(s.kind==='chairs')return availableSeats(s,seat)
  return []
}
/** One short instruction for this seat and, at most, one destination.
 * Kitchen orders, carrier and scores are taken only from the shared frame. */
export function festivalCue(kind:FestivalKind,s:Party,seat:number,p:Vec,tick:number){
  let icon=festivalIcon(kind),title='',text='',tone='',action='',caption=''
  let target:Vec|undefined,heat=false
  const ready=canServe(s,seat,p,tick)
  if(kind==='milk'){
    const finish=s.stage===milkStops.length-1
    const carrier=seat===s.carrier,receiving=!finish&&seat===nextRunner(s),stop=milkStops[s.stage]
    const here=inside(p,stop,handRadius)
    text='第 '+(s.stage+1)+' / '+milkStops.length+' 站'
    if(!here){target=stop;caption=finish?'冷柜':receiving?'接棒点':'集合点'}
    if(finish)title=carrier?'送进冷柜':'陪跑到终点'
    else if(carrier)title=here?s.called?'正在交接':'等同伴接棒':'带酸奶进金圈'
    else if(receiving){
      title=!here?'进圈接酸奶':s.called?'等酸奶送来':'伸手接棒'
      if(ready){tone='go';action='接酸奶'}
    }else{
      const ahead=(seat-s.carrier!+s.players.length)%s.players.length
      title=here?'等下一棒':'跟上队伍'
      text=ahead+s.stage<milkStops.length?'还差 '+(ahead-1)+' 次交接':'陪跑到终点'
    }
  }else if(kind==='cook'){
    const recipe=menu[s.stage],i=taskSlot(s,seat),item=i>=0?recipe.items[i]:-1
    const goal=task(s,seat),byPan=inside(p,wok,panRadius)
    text=recipe.title+' · '+(s.stage+1)+'/3'
    if(s.flipped!==undefined){
      title='出锅！';tone='go'
    }else if(goal!==wok){
      title='去拿'+food[item];icon=ingredientIcon[item]
      target=goal;caption=food[item]
    }else{
      if(!byPan){target=wok;caption='灶台'}
      if(stoveReady(s)){
        if(byPan){
          title=tick<(s.safe??0)?'再等一拍':'绿区翻锅'
          tone=tick<(s.safe??0)?'slow':'go'
          heat=true;action='翻锅'
        }else title='去锅边翻锅'
      }else if(i>=0&&s.stock![i]===1){title=food[item]+'下锅';icon=ingredientIcon[item]}
      else if(i>=0)title='等同伴下锅'
      else title=byPan?'准备掌勺':'去灶台帮忙'
    }
  }else{
    const r=s.seating!,got=r.owners.includes(seat)
    const seconds=Math.max(0,Math.ceil((s.next!-tick)/RATE))
    text='第 '+(s.stage+1)+' / '+rounds+' 轮 · '+s.score[seat]+' 分'
    if(r.mode==='rest'){title=got?'抢到了！':'差一步';tone=got?'go':'slow'}
    else if(r.mode==='line'||!r.armed[seat]){
      const here=onLine(p)
      title=here?'等亮灯 · '+seconds:'回到起跑线'
      tone='slow'
      if(!here){target=line;caption='起点'}
    }else if(got){title='得分，回起点';tone='go';if(!onLine(p)){target=line;caption='起点'}}
    else{
      title='抢亮灯的凳子';tone='go'
      target=availableSeats(s,seat).sort((a,b)=>horizontal(a,p)-horizontal(b,p))[0]
    }
  }
  const mark=target?{p:target,icon,caption:caption?caption+' '+distance(horizontal(p,target)):'',height:kind==='cook'?2.42:1.52}:undefined
  return {icon,title,text,tone,action,mark,heat}
}
