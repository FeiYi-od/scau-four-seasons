// SPDX-License-Identifier: MIT
import type {PadState} from '../app/gamepad'

/** Use the actual controls and their click handlers. Pages can replace the
 * entire list after selection, so never cache a detached button. */
export class PadMenu{
  private direction=''
  private repeatAt=0
  private current?:HTMLElement
  clear(){
    this.current?.classList.remove('pad-focus')
    this.current=undefined
    this.direction=''
  }
  navigate(root:HTMLElement,p:PadState,dt:number){
    const now=performance.now()
    const {x,y}=p.left
    const direction=p.direction??(Math.max(Math.abs(x),Math.abs(y))<.55?'':
      Math.abs(x)>Math.abs(y)?x<0?'ArrowLeft':'ArrowRight':y<0?'ArrowUp':'ArrowDown')
    const step=direction&&(direction!==this.direction||now>=this.repeatAt)
    if(step)this.repeatAt=now+(direction===this.direction?135:360)
    this.direction=direction
    if(Math.abs(p.right.y)>.2){
      const scroll=root.querySelector<HTMLElement>('.phone-body,#place-list')
      if(scroll)scroll.scrollTop+=p.right.y*650*dt
    }
    if(!step&&!p.hit('a')&&this.current&&this.current===document.activeElement&&root.contains(this.current))return
    const buttons=[...root.querySelectorAll<HTMLButtonElement>('button:enabled:not(.map-surface)')]
      .filter(b=>!b.closest('[hidden],[inert],[aria-disabled=true]')&&b.getClientRects().length)
    if(!buttons.length)return
    const focused=buttons.find(b=>b===document.activeElement)
    let target=focused??buttons.find(b=>b.matches('.apps button,.map-actions .solid,.mobility .solid,#place-list button'))??buttons[0]
    if(step&&focused){
      const forward=direction==='ArrowDown'||direction==='ArrowRight'
      const i=buttons.indexOf(focused)
      target=buttons[(i+(forward?1:-1)+buttons.length)%buttons.length]
      // Phone apps are a grid. Up/down preserve the column.
      const grid=focused.closest('.apps')
      if(grid&&(direction==='ArrowUp'||direction==='ArrowDown')){
        const column=buttons.filter(b=>grid.contains(b)&&b.offsetLeft===focused.offsetLeft)
        target=column[column.indexOf(focused)+(forward?1:-1)]??target
      }
    }
    if(this.current!==target||target!==document.activeElement){
      this.current?.classList.remove('pad-focus')
      this.current=target
      target.classList.add('pad-focus')
      target.focus({preventScroll:true})
      target.scrollIntoView({block:'nearest',inline:'nearest'})
    }
    if(p.hit('a'))target.click()
  }
}
