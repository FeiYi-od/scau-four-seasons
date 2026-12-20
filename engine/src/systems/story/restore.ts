// SPDX-License-Identifier: MIT
import {dist,plane,clamp} from '../../kernel/math'
import type {Save} from '../../kernel/protocol'
import type {Fact} from '../../kernel/events'
import type {World} from '../../kernel/world'
import type {Vec} from '../../content/schema'
import {remembers,responses,spoken,storyPage} from './state'

const object=(v:unknown)=>!!v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype
const fields=(v:unknown,allowed:string[])=>object(v)&&Object.keys(v!).every(k=>allowed.includes(k))
const count=(n:number,hi:number,lo=0)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi

function near(p:Vec,a:Vec,b:Vec,limit:number){
  const x=b[0]-a[0],z=b[2]-a[2]
  const u=clamp(((p[0]-a[0])*x+(p[2]-a[2])*z)/(x*x+z*z||1))
  return Math.hypot(a[0]+x*u-p[0],a[2]+z*u-p[2])<limit&&Math.abs(p[1]-a[1]-(b[1]-a[1])*u)<.68
}

/** The feet, selected graph edges and committed events must describe
 * one path. A terminal page reached on the way to another speaker is
 * deliberately not yet a completion. No scene assets are loaded here. */
export function validJournal(w:World,data:Save,facts:Map<number,Fact>,away:Set<string>){
  const {social:s,tick:t}=data.state,n=s!.journal
  const scenes=w.society.stories.scenes
  if(n!==undefined){
    if(!fields(n,['chapters','cue'])||!object(n.chapters))return false
    for(const [id,j] of Object.entries(n.chapters)){
      const scene=scenes.get(id)
      if(!scene||!fields(j,['id','history','page','journey','finished','receipt','recalled'])||j.id!==id||
        !Array.isArray(j.history)||!j.history.length||j.history.length>=scene.story.pages.length)return false
      const {cast,walk}=scene.story,guide=cast[0].id
      if(j.recalled!==undefined&&(j.finished===undefined||!Array.isArray(j.recalled)||!j.recalled.length||
        j.recalled.length>cast.length||new Set(j.recalled).size!==j.recalled.length||
        j.recalled.some(person=>!cast.some(v=>v.id===person))))return false
      let page=scene.story.pages[0],prior=0,depart:Fact|undefined
      for(const h of j.history){
        if(!fields(h,['page','choice','cause','variant'])||!count(h.cause,data.seq,prior+1))return false
        const a=responses(page,h.variant)?.find(a=>a.id===h.choice),f=facts.get(h.cause)
        if(h.variant!==undefined&&page.variants?.find(v=>remembers(s!,v.when,h.cause))?.id!==h.variant)return false
        if(!a||page.id!==h.page||!f||f.type!=='story.chosen'||f.target!==id||f.subject!=='player'||
          f.data?.page!==page.id||f.data.speaker!==page.who||f.data.choice!==h.choice||f.data.next!==a.next||
          f.data.variant!==h.variant||f.data.label!==a.label||!count(f.tick,t))return false
        if(a.walk){if(depart)return false;depart=f}
        page=storyPage(scene,a.next);prior=f.id
      }
      if(page.id!==j.page||!!depart!==(j.journey!==undefined))return false
      const k=j.journey
      if(depart&&k!==undefined){
        if(!walk||!fields(k,['at','next','line','cause','wait','missing','blocked','stalled','passed','arrived'])||
          k.at!==depart.tick||!count(k.next,walk.path.length-1,1)||!count(k.line,walk.lines.length)||
          k.stalled!==undefined&&k.stalled!==true||k.passed!==undefined&&k.passed!==true||
          [k.wait,k.missing,k.blocked].some(at=>at!==undefined&&!count(at,t,k.at)))return false
        const p=s!.people[guide]?.p
        if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))return false
        if(k.arrived===undefined){
          if(k.cause!==depart.id||prior!==k.cause||!near(p,walk.path[k.next-1],walk.path[k.next],k.next===1?5:3.6))return false
        }else{
          const f=facts.get(k.cause),end=walk.path.at(-1)!
          if(k.next!==walk.path.length-1||!count(k.arrived,t,k.at)||plane(p,end)>3.55||Math.abs(p[1]-end[1])>1||
            !f||f.type!=='story.arrived'||f.subject!==id||f.target!==guide||f.cause!==depart.id||
            f.tick!==k.arrived||!Array.isArray(f.data?.at)||dist(f.data.at as Vec,end)>.49)return false
        }
        away.add(guide)
      }
      if(j.finished!==undefined){
        if(!page.ending||!count(j.finished,t)||!count(j.receipt!,data.seq,prior+1)||k&&!k.arrived)return false
        const f=facts.get(j.receipt!)
        if(!f||f.type!=='story.completed'||f.subject!==id||f.target!==page.who||f.cause!==prior||
          f.data?.page!==page.id||f.data.ending!==page.ending||f.tick!==j.finished)return false
      }else if(j.receipt!==undefined)return false
    }
    if(n.cue!==undefined){
      const v=n.cue
      if(!fields(v,['story','who','tick','text','cause'])||!count(v.tick,t)||!Object.hasOwn(n.chapters,v.story)||
        !scenes.get(v.story)?.story.cast.some(c=>c.id===v.who)||typeof v.text!=='string'||v.text.length>80)return false
      const e=facts.get(v.cause)
      if(e?.type!=='story.spoken'||e.subject!==v.who||e.target!==v.story||e.tick!==v.tick||e.data?.text!==v.text)return false
    }
  }
  const r=s!.reply
  if(r?.kind!=='story')return r?.story===undefined
  if(!fields(r,['id','kind','line','story','tick','cause'])||!fields(r.story,['id','page','variant'])||
    !r.story||r.line!==0||!count(r.tick,t))return false
  const scene=scenes.get(r.story.id),j=n?.chapters[r.story.id]
  if(!scene||j?.journey&&j.journey.arrived===undefined)return false
  const p=storyPage(scene,j?.page),f=facts.get(r.cause)
  const variant=r.story.variant
  if(variant!==undefined&&p.variants?.find(v=>remembers(s!,v.when,r.cause))?.id!==variant)return false
  return p.id===r.story.page&&p.who===r.id&&!!p.ending===(j?.finished!==undefined)&&
    f?.type==='resident.replied'&&f.tick===r.tick&&f.subject===r.id&&f.target==='player'&&
    f.data?.story===scene.id&&f.data.page===p.id&&f.data.variant===variant&&f.data.text===spoken(s!,p,variant,r.cause)
}
