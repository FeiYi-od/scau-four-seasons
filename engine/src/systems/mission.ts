// SPDX-License-Identifier: MIT
import type {TravelState} from '../kernel/protocol'
import type {World} from '../kernel/world'

// Courts can host a rally without a corresponding Activity. The separator
// is outside the authored ID alphabet so a mod cannot shadow the match.
export const rallyId=(venue:string)=>'badminton:'+venue

/** Constant-time membership for commands, lifecycle checks and preflight.
 * All state comes from the candidate snapshot, including a paused walk.
 * Never compute view labels, plan a route or inspect live bodies here. */
export function activeMission(w:World,s:TravelState,id:string){
  if(typeof id!=='string'||!id)return false
  const z=s.social,b=s.badminton
  if(b&&b.phase!=='finished'&&id===rallyId(b.venue))return true
  if(z?.intro?.id===id||z?.match?.id===id)return true
  if(s.challenge?.id===id)return !w.society.stories.scenes.has(id)&&!w.society.errands.offers.has(id)&&!w.society.games.has(id)
  const job=z?.errands?.jobs[id]
  if(job?.id===id)return job.stage!=='done'&&job.finished===undefined
  const chapter=z?.journal?.chapters[id]
  if(chapter?.id===id)return chapter.finished===undefined
  const l=z?.coaching
  return l?.why==='asked'&&w.defs.get(l.host)?.resident?.courtMentor?.practice===id
}
