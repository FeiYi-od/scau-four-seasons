// SPDX-License-Identifier: MIT
import type {Activity,PhoneApp,WorldDef} from '../content/schema'
import type {TravelState} from '../kernel/protocol'

// Data-driven launchers are projections of current world state. No script
// handlers or DOM callbacks are loaded from a pack. Check again on invoke.
type Entry=PhoneApp['entries'][number]
const visible=(s:TravelState,app:PhoneApp)=>!app.zone||s.inside.includes('player/'+app.zone)
const eligible=(s:TravelState,e:Entry)=>!e.when||s.flags[e.when.key]===e.when.equals
export class Applications{
  private entries=new Map<string,{app:PhoneApp;entry:Entry}>()
  constructor(private def:WorldDef,private available:(a:Activity)=>boolean=()=>true){
    for(const app of def.apps??[])for(const entry of app.entries)
      this.entries.set(app.id+'.'+entry.id,{app,entry})
  }
  private enabled({cmd}:Entry){
    if(cmd.type!=='action')return true
    const a=this.def.actions.find(item=>item.id===cmd.id)
    return !a||this.available(a)
  }
  list(s:TravelState){
    return structuredClone((this.def.apps??[]).filter(app=>visible(s,app))
      .map(app=>({...app,entries:app.entries.filter(e=>eligible(s,e)&&this.enabled(e))
        .map(e=>({...e,id:app.id+'.'+e.id}))})).filter(app=>app.entries.length))
  }
  resolve(s:TravelState,id:string){
    const row=this.entries.get(id)
    if(row&&visible(s,row.app)&&eligible(s,row.entry)&&this.enabled(row.entry))return row.entry.cmd
  }
  find(id:string){
    return this.entries.get(id)?.entry??this.def.apps?.find(a=>a.id===id)
  }
}
