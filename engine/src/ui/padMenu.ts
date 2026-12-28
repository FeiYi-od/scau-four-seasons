// SPDX-License-Identifier: MIT
import type {PadState} from '../app/gamepad'
import {screenBox} from '../app/display'

interface Cell{top:number;bottom:number;x:number;rail?:boolean}

/** Move to a real adjacent row, keeping the intended column through short
 * rows and section breaks. A sticky tab bar is always the first logical row,
 * even while it covers buttons that have scrolled out of sight. */
export function padRow(cells:readonly Cell[],index:number,down:boolean,column=cells[index].x){
  const origin=cells[index]
  let best=-1
  for(let i=0;i<cells.length;i++){
    const cell=cells[i]
    if(origin.rail){
      if(!down||cell.rail)continue
    }else if(cell.rail){
      if(down)continue
    }else if(down?cell.top<origin.bottom-1:cell.bottom>origin.top+1)continue
    const previous=cells[best]
    if(previous){
      if(!!cell.rail!==!!previous.rail){
        // When moving up, visit earlier content before the pinned rail.
        if(cell.rail)continue
      }else{
        const gap=down?cell.top-previous.top:previous.bottom-cell.bottom
        if(gap>1||gap>=-1&&Math.abs(cell.x-column)>=Math.abs(previous.x-column))continue
      }
    }
    best=i
  }
  return best
}

type Control=HTMLButtonElement|HTMLAnchorElement

function cell(button:Control):Cell{
  const r=screenBox(button),nav=button.closest('nav')
  return {top:r.top,bottom:r.bottom,x:r.left+r.width/2,rail:!!nav&&getComputedStyle(nav).position==='sticky'}
}

/** The right stick scrolls independently from focus. A first confirmation
 * on a covered or off-screen button should only reveal the selection. */
export function confirmPad(button:Control){
  const r=button.getBoundingClientRect()
  const hit=button.ownerDocument.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
  if(button.contains(hit))button.click()
  else button.scrollIntoView({block:'center',inline:'nearest'})
}

/** Use the actual controls and their click handlers. Pages can replace the
 * entire list after selection, so never cache a detached button. */
export class PadMenu{
  private direction=''
  private repeatAt=0
  private current?:Control
  private scope=''
  private launcher?:string
  private column?:number
  clear(){
    this.current?.classList.remove('pad-focus')
    this.current=undefined
    this.direction=''
    this.scope=''
    this.launcher=undefined
    this.column=undefined
  }
  navigate(root:HTMLElement,p:PadState,dt:number){
    if(root.closest('[hidden],[inert]'))return
    const now=performance.now()
    const scope=root.dataset.page??root.id
    const same=scope===this.scope
    const direction=p.navigation??''
    const step=direction&&(direction!==this.direction||now>=this.repeatAt)
    if(step)this.repeatAt=now+(direction===this.direction?135:360)
    this.direction=direction
    if(Math.abs(p.right.y)>.2){
      const scroll=root.querySelector<HTMLElement>('.fleet-results,#place-list')??root.querySelector<HTMLElement>('.phone-body')
      if(scroll)scroll.scrollTop+=p.right.y*650*dt
    }
    if(!step&&!p.hit('a')&&same&&this.current&&!this.current.matches(':disabled')&&this.current===document.activeElement&&root.contains(this.current))return
    const buttons=[...root.querySelectorAll<Control>('button:enabled:not(.map-surface),.phone-body a[href]')]
      .filter(b=>!b.closest('[hidden],[inert],[aria-disabled=true]')&&b.getClientRects().length)
    if(!buttons.length)return
    const focused=buttons.find(b=>b===document.activeElement)
    // Restore by semantic action after a list refresh. The old element may
    // already be detached. Returning home should land on the app just used.
    const saved=same?this.current?.dataset.action:scope==='home'?this.launcher:undefined
    const preferred=buttons.find(b=>b.matches('.launcher-grid button,.map-actions .solid,.mobility .solid,#place-list button,.phone-body nav button[aria-pressed=true]'))
    const restored=saved?buttons.find(b=>b.dataset.action===saved):undefined
    let target=focused??restored??preferred??buttons.find(b=>b.closest('.phone-body'))??buttons[0]
    if(!same||this.current!==target)this.column=undefined
    if(step){
      const forward=direction==='ArrowDown'||direction==='ArrowRight'
      const i=buttons.indexOf(target),origin=target
      target=buttons[(i+(forward?1:-1)+buttons.length)%buttons.length]
      const vertical=direction==='ArrowUp'||direction==='ArrowDown'
      const body=origin.closest('.phone-body')
      if(!vertical)this.column=undefined
      else if(origin.closest('.launcher-grid,.launch-dock')){
        // The dock starts its own row. A partially filled last row must
        // not shift the dock by one to three columns after an install.
        const apps=buttons.filter(b=>b.closest('.launcher-grid,.launch-dock'))
        const cells=apps.map(cell),at=apps.indexOf(origin)
        this.column??=cells[at].x
        const next=padRow(cells,at,forward,this.column)
        const wrap=forward?apps[at-apps.findIndex(b=>b.closest('.launch-dock'))]:buttons[buttons.indexOf(apps[0])-1]
        target=apps[next]??wrap??target
        if(next<0)this.column=undefined
      }else if(body){
        const options=buttons.filter(b=>body.contains(b))
        const cells=options.map(cell),at=options.indexOf(origin)
        this.column??=cells[at].x
        const next=padRow(cells,at,forward,this.column)
        // Up from the first row and down from the last still reach the
        // phone chrome. Left and right visit every enabled action in order.
        const edge=forward?buttons.indexOf(options[options.length-1])+1:buttons.indexOf(options[0])-1
        target=options[next]??buttons[edge]??target
        if(next<0)this.column=undefined
      }
    }
    this.scope=scope
    if(scope==='home'&&target.classList.contains('app-tile'))this.launcher=target.dataset.action
    if(this.current!==target||target!==document.activeElement){
      this.current?.classList.remove('pad-focus')
      this.current=target
      target.classList.add('pad-focus')
      target.focus({preventScroll:true})
      target.scrollIntoView({block:'nearest',inline:'nearest'})
    }
    if(p.hit('a')&&focused===target&&target===document.activeElement)confirmPad(target)
  }
}
