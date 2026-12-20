// SPDX-License-Identifier: MIT
import type {Activity,WorldDef} from '../content/schema'
import {matches,type Fact} from '../kernel/events'

type Result=NonNullable<Activity['result']>
export function measureText(metric:Result,n:number){
  return n.toFixed(metric.unit==='s'?2:metric.unit==='m'?1:0)+
    ({m:' 米',s:' 秒',points:' 分',count:' 次'} as const)[metric.unit]
}

/** The previous record can be higher than today's attempt. Delayed rules
 * have not run when this completion is shown. Read only the measurement
 * that caused the final stage, never an unrelated earlier score. */
export function attemptText(rules:WorldDef['rules'],a:Activity,path:readonly Fact[]){
  const metric=a.result
  if(!metric)return
  const event=path.at(-2)
  const source=event?.type==='activity.waypoint'||event?.type==='activity.progress'?path.at(-3):event
  if(!source||source.tick!==path.at(-1)?.tick)return
  for(const rule of rules){
    if(!matches(source,rule.on))continue
    for(const op of rule.do)if(op.op==='measure'&&op.key===metric.key){
      const value=source.data?.[op.field]
      if(typeof value==='number'&&Number.isFinite(value))return measureText(metric,value)
    }
  }
}
