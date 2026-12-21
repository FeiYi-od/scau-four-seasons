// SPDX-License-Identifier: MIT
import {esc} from './icons'

export const put=(e:HTMLElement,value:string)=>{
  if(e.dataset.last!==value){e.innerHTML=value;e.dataset.last=value}
}
export const askForGame=(name:string,key='E')=>'<kbd>'+key+'</kbd> 找'+esc(name)+'约球'
export const whistle=(title:string,detail='')=>'<div class="ws-whistle">'+
  (detail?'<small>'+esc(detail)+'</small>':'')+'<strong>'+esc(title)+'</strong></div>'

// The sides are plain text (including names from content packs). Only the
// centre slot is formatted by the sport, e.g. a clock or a rally counter.
export function scoreLine(left:string,right:string,score:readonly number[],centre:string,late=false){
  return '<span>'+esc(left)+'</span><b>'+score[0]+'</b><time class="'+(late?'last':'')+'">'+centre+
    '</time><b>'+score[1]+'</b><span>'+esc(right)+'</span>'
}
type SportFrame={
  playing?:boolean;listening?:boolean;drill?:boolean
  score?:string;message?:string;hint?:string
  exit?:{action:string;label:string;key?:string}
}

/** One persistent strip for all courts. Render a complete frame so captions,
 * exit actions and drill styling cannot leak across activities. */
export class SportHud{
  private readonly leave:HTMLButtonElement
  private readonly board:HTMLElement
  private readonly caption:HTMLElement
  private readonly note:HTMLElement
  constructor(readonly el:HTMLElement){
    el.innerHTML='<div class="ws-strip"><div class="ws-line" hidden></div>'+
      '<button type="button" class="ws-exit" hidden>退出<span></span><kbd>X</kbd></button></div>'+
      '<div class="ws-message" role="status"></div><div class="ws-cue"></div>'
    this.leave=el.querySelector('.ws-exit')!
    this.board=el.querySelector('.ws-line')!
    this.caption=el.querySelector('.ws-message')!
    this.note=el.querySelector('.ws-cue')!
  }
  frame(visible:boolean,{playing,listening,drill,score,message,hint,exit}:SportFrame={}){
    const play=this.el.parentElement!.classList
    play.toggle('ws-playing',!!playing)
    play.toggle('ws-drilling',!!drill)
    play.toggle('ws-listening',!!listening)
    if(this.el.hidden===visible)this.el.hidden=!visible
    if(!visible)return
    if(this.board.hidden===!!score)this.board.hidden=!score
    this.board.classList.toggle('ws-drill',!!drill)
    if(this.leave.hidden===!!exit)this.leave.hidden=!exit
    if(exit)put(this.leave.querySelector('kbd')!,exit.key??'X')
    if(exit&&(this.leave.dataset.action!==exit.action||this.leave.getAttribute('aria-label')!=='退出'+exit.label)){
      this.leave.dataset.action=exit.action
      this.leave.setAttribute('aria-label','退出'+exit.label)
      this.leave.querySelector('span')!.textContent=exit.label
    }
    put(this.board,score??'')
    put(this.caption,message??'')
    put(this.note,hint??'')
  }
}
