// SPDX-License-Identifier: MIT
import type {Listing, Lobby, Topic} from './types'
import {isOuting,validParty} from './party'
import {isCircuit} from './circuit'
import {festivalKind,needsFestival} from './festival'
import {helloFields,type Rules} from './packs'

export const topicNames:Record<Topic,string>={walk:'漫游',badminton:'羽毛球',football:'足球',parcel:'饭点'}
export const topics=Object.keys(topicNames) as Topic[]
export type Filter=Topic|'all'
export const isTopic=(x:unknown):x is Topic=>typeof x==='string'&&Object.hasOwn(topicNames,x)
const title=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<42&&!/[\u0000-\u001f\u007f]/.test(v)
const capacity=(n:unknown)=>n===undefined||typeof n==='number'&&Number.isInteger(n)&&n>=2&&n<=6
export function isLobby(v:any):v is Lobby{
  if(isCircuit(v?.party?.kind))return false
  if(v?.cup!==undefined&&(v.party!==undefined||v.disc!==undefined||v.festival!==undefined||!isCircuit(v.cup?.kind)||!validParty(v.cup)))return false
  if(v?.festival!==undefined&&(v.party!==undefined||v.disc!==undefined||!needsFestival(v.festival)||!validParty(v.festival)))return false
  if(v?.disc!==undefined&&(v.party!==undefined||v.disc?.kind!=='disc'||!validParty(v.disc)))return false
  return v&&(v.party===undefined||validParty(v.party))&&capacity(v.capacity)&&title(v.title)&&isTopic(v.topic)&&typeof v.open==='boolean'&&typeof v.locked==='boolean'&&
    typeof v.owner==='string'&&/^p[0-9a-z]{1,16}$/.test(v.owner)
}
export function parseListings(raw:unknown):Listing[]|undefined{
  if(!Array.isArray(raw)||raw.length>256)return
  const seen=new Set<string>()
  const list:Listing[]=[]
  for(const row of raw){
    if(!row||row.seeking!==undefined&&(row.seeking!==true||!row.outing)||row.outing!==undefined&&!isOuting(row.outing)||typeof row.id!=='string'||!/^[a-zA-Z0-9_-]{16}$/.test(row.id)||seen.has(row.id)||!title(row.title)||
       !isTopic(row.topic)||typeof row.locked!=='boolean'||!['idle','offer','badminton','football'].includes(row.activity)||
       !Number.isInteger(row.seats)||!Number.isInteger(row.online)||row.online<1||row.online>row.seats||!capacity(row.capacity)||row.seats>(row.capacity??6))return
    if(isCircuit(row.outing)||row.cup!==undefined&&(row.festival!==undefined||row.outing!==undefined||row.seeking!==undefined||
      row.disc!==undefined||!isCircuit(row.cup?.kind)||typeof row.cup.seeking!=='boolean'))return
    if(row.festival!==undefined&&(row.disc!==undefined||row.outing!==undefined||row.seeking!==undefined||
      !row.festival||!(festivalKind(row.festival.kind)||row.festival.kind==='still')||typeof row.festival.seeking!=='boolean'))return
    if(row.disc!==undefined&&(row.outing!==undefined||row.seeking!==undefined||row.disc!=='live'&&row.disc!=='offer'))return
    const {id,title:name,topic,seats,online,activity,locked}=row
    const outing=row.cup?.kind??row.festival?.kind??(row.disc?'disc':row.outing),seeking=row.cup?.seeking??row.festival?.seeking??(row.disc==='offer'||row.seeking)
    list.push({id,title:name,topic,seats,online,activity,locked,...(outing&&{outing}),...(seeking&&{seeking:true as const}),...(row.capacity&&{capacity:row.capacity})})
    seen.add(row.id)
  }
  return list
}
export function canJoin(r:Listing){return r.seats<(r.capacity??6)&&!r.locked}
export function playing(r:Listing){return r.activity==='badminton'||r.activity==='football'}
/** Guests may deliberately enter a busy room to meet friends. A quick
 * join promises something to do immediately, so it skips ongoing rounds. */
export const quickSeat=(r:Listing)=>canJoin(r)&&!playing(r)&&(!r.outing||r.seeking===true)
/** Both the room and the public filter follow the activity. The host's
 * default topic is left intact for when the group returns to campus. */
export function currentTopic(topic:Topic,outing?:Listing['outing'],activity?:Listing['activity']):Topic{
  if(outing==='milk'||outing==='cook'||outing==='tandem')return 'parcel'
  if(outing)return 'walk'
  return activity==='badminton'||activity==='football'?activity:topic
}
export function chooseRooms(list:Listing[],filter:Filter){
  const visible=list.filter(r=>filter==='all'||currentTopic(r.topic,r.outing,r.activity)===filter)
  // Keep listings with vacancies and open invitations first. Never shuffle
  // equal-rank buttons under a finger when the counts change mid-refresh.
  const rank=(r:Listing)=>!canJoin(r)?3:r.seeking||r.activity==='offer'?0:quickSeat(r)?1:2
  return visible.sort((l,r)=>rank(l)-rank(r))
}

/** Discovery does not create a seat and cannot become a game connection. */
export function queryRooms(url:string,world:string,signal:AbortSignal,mods:Rules=[]){
  return new Promise<Listing[]>((resolve,reject)=>{
    const unavailable='没连上大厅，请核对房间服务地址。'
    if(signal.aborted){reject(Error(unavailable));return}
    const ws=new WebSocket(url)
    let done=false
    function finish(rows?:Listing[],message=unavailable){
      if(done)return
      done=true
      window.clearTimeout(timer)
      signal.removeEventListener('abort',stop)
      ws.close()
      if(rows)resolve(rows)
      else reject(Error(message))
    }
    const stop=()=>finish()
    const timer=window.setTimeout(stop,5200)
    signal.addEventListener('abort',stop,{once:true})
    ws.onopen=()=>{if(!done)ws.send(JSON.stringify({type:'list',...helloFields(world,mods)}))}
    ws.onmessage=e=>{
      if(done)return
      if(typeof e.data!=='string'||e.data.length>65536){stop();return}
      try{
        const m=JSON.parse(e.data)
        if(m?.type==='list'){
          finish(parseListings(m.rooms),'大厅数据不兼容，请更新游戏包。')
        }else finish(undefined,m?.code==='quota'?'今日联机流量已用完，可用局域网继续。':m?.code==='rate'?'刷新太快，请稍后再试。':'服务暂不支持公共大厅。')
      }catch{stop()}
    }
    ws.onerror=ws.onclose=stop
  })
}
