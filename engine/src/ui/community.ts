// SPDX-License-Identifier: MIT
import type {Controls} from '../app/input'
import type {World} from '../kernel/world'
import {look,wave} from '../kernel/math'
import {HZ} from '../kernel/protocol'
import {remaining} from '../systems/handheld'
import {capacity} from '../content/loads'
import {ico} from './icons'
import {SubtitleChannel} from './subtitles'

const set=(el:Element,s:string)=>{if(el.textContent!==s)el.textContent=s}
const pad=(n:number)=>('0'+n).slice(-2)
const clock=(secs:number)=>Math.floor(secs/60)+':'+pad(secs%60)
export class CommunityHud{
  readonly subtitles=new SubtitleChannel(window)
  private el=document.createElement('div')
  private asking=false
  private readonly exchange:HTMLElement
  private readonly options:HTMLButtonElement[]
  private offered?:number
  private sent?:{cause:number;tick:number}
  private get=(id:string)=>this.el.querySelector<HTMLElement>('.'+id)!
  private mark=-1
  constructor(private root:HTMLElement,private w:World,private controls:Controls){
    const el=this.el
    el.id='community'
    el.innerHTML=`
      <section class="exchange" aria-label="交谈" hidden>
        <div role="status" aria-live="polite" aria-atomic="true"><strong></strong><p></p></div>
        <aside aria-label="回应">
          <button data-action="accept" class="join" aria-keyshortcuts="E"><span></span><kbd aria-hidden="true">E</kbd></button>
          <button data-action="other" class="other" aria-keyshortcuts="F" hidden><span></span><kbd aria-hidden="true">F</kbd></button>
          <button data-action="decline" class="later" aria-keyshortcuts="X"><span>再说吧</span><kbd aria-hidden="true">X</kbd></button>
        </aside>
      </section>
      <section class="escorting" hidden aria-label="圆廊对抗赛">
        <i aria-hidden="true">${ico('nav')}</i>
        <p aria-live="polite"><strong></strong><span></span></p>
        <button data-action="use" class="join" hidden><span></span><kbd>E</kbd></button>
        <button data-action="cancel" aria-label="退出组队">退出<kbd>X</kbd></button>
      </section>
      <section class="scoring" hidden aria-label="社团对抗赛">
        <div class="tableau"><strong>0</strong><div><time></time><small></small></div><strong>0</strong></div>
        <button data-action="cancel" aria-label="退出对局">${ico('close')}</button>
        <div class="supply"><span></span><small></small></div>
        <div class="point" hidden></div>
      </section>
      <section class="settled" hidden aria-live="polite"><strong></strong><p></p></section>`
    const speech=document.createElement('div')
    speech.className='courtside';speech.hidden=true;speech.setAttribute('aria-live','polite')
    speech.innerHTML='<strong></strong><span></span>'
    el.append(speech)
    this.exchange=this.get('exchange')
    this.options=[...this.exchange.querySelectorAll('button')]
    for(const button of this.options){
      button.addEventListener('pointerenter',e=>{
        if(e.pointerType==='mouse')this.highlight(button)
      })
      button.addEventListener('focus',()=>this.highlight(button))
    }
    root.append(el)
  }
  private highlight(option?:HTMLButtonElement){
    for(const b of this.options)b.classList.toggle('chosen',b===option)
  }
  action(cmd:string){
    const s=this.w.state.social
    if(!s?.reply)return false
    const sent=this.sent?.cause===s.reply.cause&&this.sent.tick===this.w.state.tick
    if(!sent&&!this.asking&&!(cmd==='other'&&s.reply.aside?.step==='open'))return false
    if(cmd==='prev-reply'||cmd==='next-reply'||cmd==='pick-reply'){
      const rows=this.options.filter(b=>!b.hidden),n=rows.length
      if(!n)return false
      const i=Math.max(0,rows.findIndex(b=>b.classList.contains('chosen')))
      if(cmd==='pick-reply')cmd=rows[i].dataset.action!
      else{
        const b=rows[(i+(cmd==='prev-reply'?n-1:1))%n]
        this.highlight(b)
        b.focus({preventScroll:true})
        return true
      }
    }
    if(!['use','escape','cancel','decline','accept','other'].includes(cmd))return false
    // A second device can release a key in the same simulation step.
    // Never let it answer the next page before it has even been drawn.
    if(sent)return true
    const id=s.reply.id
    const reply=this.w.society.dialogue
    const choice=cmd==='other'?reply?.other?.choice:undefined
    if(cmd==='other'&&!choice)return false
    const yes=cmd==='use'||cmd==='accept'||!!choice
    // Keep the cursor on the choices when the first question just opens
    // another line. Resume capture within the user's final click/keypress.
    const aside=s.reply.aside
    const continues=aside?.step==='open'?!!choice:
      aside?.step==='reply'?!!aside.resume:
      s.reply.story?this.w.society.stories.continues(choice):
      !s.reply.page&&this.w.society.games.has(reply?.offer??'')
    if(!yes||!continues){
      this.controls.mouse.resume()
      this.asking=false
    }
    this.sent={cause:s.reply.cause,tick:this.w.state.tick}
    this.w.request(yes?{type:'talk',id,...choice&&{choice}}:{type:'cancel'})
    return true
  }
  frame(hidden:boolean,first=false){
    const s=this.w.state.social
    if(!s)return this.subtitles.clear()
    const t=this.w.state.tick,r=this.w.society.dialogue,q=s.intro,b=s.match,result=s.result
    const aside=s.reply?.aside
    const ask=(!!r?.offer||aside?.step==='reply')&&!hidden
    if(this.sent&&this.sent.tick!==t)this.sent=undefined
    if(ask!==this.asking){
      if(ask)this.controls.mouse.suspend()
      else if(!hidden)this.controls.mouse.resume()
      this.asking=ask
    }
    this.root.classList.toggle('escorting-now',!!q&&!hidden)
    this.root.classList.toggle('in-dialogue',!!r&&!hidden)
    this.root.classList.toggle('on-court',!!b)
    if(this.el.hidden!==hidden)this.el.hidden=hidden
    if(hidden)return this.subtitles.clear()
    const dialog=this.exchange,lead=this.get('escorting'),board=this.get('scoring'),end=this.get('settled')
    const goal=q?this.w.society.objective():this.w.society.coaching??this.w.society.errands.cue()??this.w.society.stories.note()
    dialog.hidden=!r;lead.hidden=!goal||!!r;board.hidden=!b
    if(!r)this.offered=undefined
    if(r){
      set(dialog.querySelector('strong')!,r.name)
      set(dialog.querySelector('p')!,r.text)
      dialog.querySelector('aside')!.hidden=!ask&&!r.other
      dialog.querySelector<HTMLButtonElement>('.join')!.hidden=!ask
      dialog.querySelector<HTMLButtonElement>('.later')!.hidden=!ask||!!r.farewell
      set(dialog.querySelector('.later span')!,aside?.step==='reply'||r.page==='story'?'先走了':'下次吧')
      const alternative=dialog.querySelector<HTMLElement>('.other')!
      alternative.hidden=!r.other
      if(this.offered!==s.reply!.cause){
        this.offered=s.reply!.cause
        const focused=document.activeElement
        if(focused instanceof HTMLButtonElement&&dialog.contains(focused))focused.blur()
        this.highlight(ask?this.options[0]:undefined)
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
          dialog.querySelector('div')!.animate([{opacity:.42,transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}],
            {duration:158,easing:'ease-out'})
      }
      dialog.classList.toggle('small-talk',!ask&&!!r.other)
      set(alternative.querySelector('span')!,r.other?.label??'')
      set(dialog.querySelector('.join span')!,r.answer??'好啊')
    }
    if(goal){
      const errand=goal.phase==='errand'||goal.phase==='story'
      lead.setAttribute('aria-label',q?'圆廊对抗赛':errand?'校园委托':'投篮练习')
      lead.querySelector<HTMLButtonElement>('[data-action=cancel]')!.hidden=errand
      const a=this.w.actor
      const arrow=lead.querySelector('i')!,signal=lead.querySelector<HTMLButtonElement>('.join')!
      const spoken=!!goal.speaker
      lead.classList.toggle('spoken',spoken)
      lead.classList.toggle('eye-level',first&&spoken)
      const navigate=!spoken&&(goal.phase==='follow'||goal.phase==='cover')
      arrow.hidden=!navigate
      if(navigate)arrow.style.transform='rotate('+wave(a.yaw-look(a.p,goal.target)-Math.PI*.25).toFixed(3)+'rad)'
      signal.hidden=goal.action!=='use'
      lead.querySelector('p')!.hidden=!signal.hidden
      set(lead.querySelector('strong')!,goal.speaker??'')
      set(lead.querySelector('p span')!,signal.hidden?goal.label:'')
      set(signal.querySelector('span')!,signal.hidden?'':goal.label)
    }
    const speech=this.get('courtside')
    speech.hidden=!b?.call||t-b.call.tick>2.8*HZ||!!r
    if(r&&s.reply)this.subtitles.show(r.id,r.name,r.text,'dialogue',s.reply.cause,t)
    else if(!speech.hidden&&b?.call){
      const who=b.call.who
      this.subtitles.show(who,this.w.defs.get(who)!.name,b.call.line,'match',b.call.cause,t)
      speech.classList.toggle('visitor',b.slots.find(v=>v.id===who)?.team==='amber')
      set(speech.querySelector('strong')!,this.w.defs.get(who)!.name)
      set(speech.querySelector('span')!,b.call.line)
    }else this.subtitles.goal(s,goal,t)
    if(b){
      const g=this.w.society.games.get(b.id)!,d=this.w.actor.device
      const [left,right]=board.querySelectorAll('strong')
      set(left,String(b.score[0]));set(right,String(b.score[1]))
      set(board.querySelector('time')!,clock(Math.max(0,Math.ceil((b.end-t)/HZ))))
      set(board.querySelector('small')!,g.scrimmage.points+' 分制')
      const supply=this.get('supply'),tool=d&&d.kind==='blaster'?this.w.defs.get(d.id):undefined
      const count=tool&&remaining(tool,this.w.state)
      set(supply.firstElementChild!,tool?String(count):'')
      set(supply.lastElementChild!,!tool?'B  取回':d?.feed?'装填中':count?'/ '+capacity(tool):'R  装填')
      const tag=b.marker,hit=this.get('point')
      if(tag&&t-tag.at<62&&(tag.out||tag.target==='player')){
        if(tag.at!==this.mark){
          this.mark=tag.at
          set(hit,tag.out?'＋1':'被标记')
          hit.classList.toggle('opponent',!tag.out)
        }
        hit.hidden=false
        hit.style.opacity=Math.min(1,(62-t+tag.at)/22).toFixed(2)
      }else hit.hidden=true
    }
    end.hidden=!result||t-result.at>=HZ*(result.reason==='completed'?5:1.5)||!!(r||b||q)
    if(!end.hidden&&result){
      const label=result.winner==='draw'?'平局':result.winner==='jade'?'青队获胜':'橙队获胜'
      set(end.querySelector('strong')!,result.reason==='completed'?label:'已退出对局')
      set(end.querySelector('p')!,result.reason==='completed'?result.score.join('  ∶  ')+'　·　你命中 '+result.tags+' 次':'')
    }
  }
}
