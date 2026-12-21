// SPDX-License-Identifier: MIT
import type {Milestone} from '../systems/milestones'
import {esc} from './icons'
import {medallion,rankName,type Rank} from './stampArt'

type Mode='all'|'special'|'silent'
const modes=['all','special','silent'] as const
const setting='wushan.footprints.alerts.1'
export const modeName={all:'全部提醒',special:'仅稀有与隐藏',silent:'静默收藏'}
const priority=(item:Milestone)=>item.rarity==='legendary'?3:item.rarity==='rare'?2:item.secret?1:0

/** A receipt is stored immediately. Its presentation can wait for an unoccupied
 * HUD. This is wall time, never the simulation/fast travel clock. */
export class StampNotice{
  private backlog:{item:Milestone;others:number}[]=[]
  private live?:{item:Milestone;others:number;until:number;left?:number}
  private gap=0
  private mode:Mode='all'
  get preference(){return this.mode}
  get busy(){return !!this.live||!!this.backlog.length}
  constructor(private node:HTMLElement,private chime:(rank:Rank)=>void){
    try{
      const saved=localStorage.getItem(setting)
      this.mode=modes.find(m=>m===saved)??'all'
    }catch{/* Private browsing still allows a session choice. */}
  }
  cycle(){
    this.mode=modes[(modes.indexOf(this.mode)+1)%modes.length]
    try{localStorage.setItem(setting,this.mode)}catch{/* session only */}
    this.backlog=this.backlog.filter(a=>this.wanted(a.item))
    if(this.live&&!this.wanted(this.live.item))this.clear()
  }
  private wanted(item:Milestone){return this.mode==='all'||this.mode==='special'&&priority(item)>0}
  push(rows:readonly Milestone[]){
    for(const item of rows){
      if(!this.wanted(item))continue
      // Imported packs can all listen to the same fact. Keep the celebration
      // bounded, never drop receipts from the collection.
      if(this.backlog.length<4)this.backlog.push({item,others:0})
      else{
        const tail=this.backlog[this.backlog.length-1]
        if(priority(item)>priority(tail.item))tail.item=item
        tail.others++
      }
    }
  }
  private clear(){
    this.node.replaceChildren()
    this.node.hidden=true
    this.live=undefined
  }
  frame(time:number,blocked:boolean,scored=false){
    // The score fades over 300 ms. Never stack two celebrations in the
    // same visual lane, even when the next basket arrives during an award.
    if(scored)this.gap=time+320
    if(blocked||time<this.gap){
      if(this.live&&this.live.left===undefined){
        this.live.left=Math.max(0,this.live.until-time)
        this.node.hidden=true
      }
      return
    }
    if(this.live){
      const live=this.live
      if(live.left!==undefined){
        if(live.left<650){this.clear();return}
        live.until=time+live.left;delete live.left
        this.node.hidden=false
        this.node.classList.add('resume')
      }
      if(time>=live.until){this.clear();this.gap=time+180}
      else if(time>=live.until-300)this.node.classList.add('leave')
      return
    }
    if(!this.backlog.length)return
    const {item,others}=this.backlog.shift()!
    const rank=item.rarity??'normal'
    this.live={item,others,until:time+(rank==='normal'?3400:4300)}
    const label=item.secret?'隐藏成就解锁':'成就解锁'
    const grade=rank==='normal'?'':'<em>'+rankName[rank]+'</em>'
    this.node.className='stamp-arrival '+rank
    this.node.hidden=false
    this.node.innerHTML='<div class="note-plate">'+
      '<span class="note-symbol" aria-hidden="true">'+medallion(item,false)+'</span>'+
      '<div class="note-copy"><small>'+label+grade+(others?' · 共 '+(others+1)+' 枚':'')+'</small>'+
      '<strong>'+esc(item.title)+'</strong></div>'+
      (rank==='normal'?'':'<i class="note-glint"></i>')+'</div>'
    // The challenge result already owns a four-note finish cue.
    if(item.event!=='activity.completed')this.chime(rank)
  }
}
