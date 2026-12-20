// SPDX-License-Identifier: MIT
// Offline, read-only recording sheet. Prints structured text, never sends a
// line, an asset or a credential to a speech service.
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import {clipKey} from '../../src/ui/subtitles'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'

const world=compile(loadSources('campus'),'campus')
const residents=world.entities.filter(e=>e.resident)
const names=new Map(residents.map(e=>[e.id,e.name]))
type Line={clip:string;speakerId:string;name:string;text:string;sources:string[]}
type Template=Omit<Line,'clip'>
const fixed=new Map<string,Line>(),variable=new Map<string,Template>()
function add(speakerId:string,path:string,text?:string){
  if(!text)return
  const name=names.get(speakerId)
  if(!name)throw Error('unregistered speaker '+speakerId)
  const clip=clipKey(speakerId,text)
  const line={speakerId,name,text,sources:[path]}
  const dynamic=/\{\w+\}/.test(text),pool=dynamic?variable:fixed
  const prev=pool.get(clip)
  if(prev){
    if(prev.text!==text||prev.speakerId!==speakerId)throw Error('ambiguous clip '+clip)
    if(!prev.sources.includes(path))prev.sources.push(path)
  }else if(dynamic)variable.set(clip,line)
  else fixed.set(clip,{clip,...line})
}
const response=new Set(['win','loss','draw','quiet','oneShort','byOne','played','substitute'])
const directed=new Set(['palLead','palTie','palFirst','palAgain','enemyPoint','allyReload'])
for(const {id,resident:r} of residents){
  if(!r||r.kit)continue
  const path='resident/'+id+'/'
  add(id,path+'invitation',r.invitation)
  add(id,path+'thanks',r.thanks)
  r.lines.forEach((v,i)=>add(id,path+'line/'+i,v))
  for(const a of r.asides??[]){
    const key=path+'aside/'+a.id+'/'
    add(id,key+'lead',a.lead)
    add(id,key+'reply',a.reply)
    for(const b of a.answers)add(id,key+b.id,b.reply)
  }
  if(r.courtMentor){
    // There are no other speakers in these two functions. Ignore partial
    // interpolation literals, debug strings and instructional HUD markup.
    for(const [source,fn] of [['cue','cue'],['cue','advice'],['assessment','advice']]){
      const file='src/systems/courtMentor/'+source+'.ts'
      const tree=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true)
      function read(v:ts.Node){
        if(ts.isStringLiteral(v)&&/\p{Script=Han}/u.test(v.text)&&/[。！？]$/.test(v.text)&&
          !ts.isBinaryExpression(v.parent))add(id,'lesson/'+source+'/'+fn,v.text)
        ts.forEachChild(v,read)
      }
      for(const v of tree.statements)if(ts.isFunctionDeclaration(v)&&v.name?.text===fn)read(v)
    }
    add(id,'lesson/streak','第{streak}球。手感不错啊。')
  }
}
for(const {id,story,errand:r,scrimmage:g} of world.actions){
  if(story){
    const {cast,pages,walk,topic}=story
    for(const p of pages){
      const k=id+'/'+p.id+'/'
      add(p.who,k+'default',p.text)
      add(p.who,k+'known',p.known?.text)
      for(const v of p.variants??[])add(p.who,k+v.id,v.text)
      p.memory?.forEach((m,i)=>add(cast[i].id,k+'recall/'+i,topic?m+' 今天也来一局？':m))
    }
    if(walk){
      for(const k of ['start','ahead','wait','back','blocked','arrive'] as const)add(cast[0].id,id+'/walk/'+k,walk[k])
      walk.lines.forEach((v,i)=>add(cast[0].id,id+'/walk/'+i,v.text))
    }
  }
  if(r){
    const by=r.kind==='deliver'?r.recipient:r.host
    add(r.host,id+'/request',r.request)
    add(by,id+'/received',r.received)
    add(by,id+'/recall',r.recall)
    if(r.kind==='deliver'){
      add(by,id+'/late',r.late)
      add(by,id+'/turn','转过身来，我接一下。')
      add(by,id+'/basket','袋子还在前筐里，我来接吧。')
      add(by,id+'/search',names.get(r.host)+'托你带的饭到了吗？')
    }
    for(const v of r.reactions??[]){
      add(by,id+'/'+v.id+'/received',v.received)
      add(by,id+'/'+v.id+'/late',v.late)
    }
  }
  if(g){
    const [partner]=g.roster,reserve=g.extra?.roster[0]
    for(const [k,text] of Object.entries(g.lines??{})){
      if(!text)continue
      const who=k==='left'||k==='right'||k==='relieve'?partner:k==='pass'?reserve:g.host
      const line=text.replaceAll('{partner}',names.get(partner)!).replaceAll('{host}',names.get(g.host)!)
        .replaceAll('{points}',String(g.points)).replaceAll('{reserve}',names.get(reserve??'')??'替补')
        .replaceAll('{guest}',names.get(g.extra?.roster[1]??'')??'对面队员')
      if(who)add(who,id+'/intro/'+k,(response.has(k)?'{jade} 比 {amber}。':'')+line)
    }
    const friends=[partner,g.host,...reserve?[reserve]:[]],others=[...g.roster.slice(1),...(g.extra?.roster.slice(1)??[])]
    for(const who of [...friends,...others]){
      const own=residents.find(e=>e.id===who)?.resident?.calls
      for(const [cue,lines] of Object.entries({...g.calls,...own})){
        if(others.includes(who)?!['enemyPoint','allyReload'].includes(cue):cue==='enemyPoint')continue
        lines?.forEach((v,i)=>add(who,id+'/call/'+cue+'/'+i,(directed.has(cue)?'{teammate}，':'')+v))
      }
    }
  }
}
const order=(a:Template,b:Template)=>a.speakerId.localeCompare(b.speakerId)||a.sources[0].localeCompare(b.sources[0])
console.log(JSON.stringify({schema:1,locale:'zh-CN',map:world.id,compatibility:world.compatibility,
  fixed:[...fixed.values()].sort(order),templates:[...variable.values()].sort(order)},null,2))
