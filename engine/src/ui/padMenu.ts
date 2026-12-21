// SPDX-License-Identifier: MIT
import type {PadState} from '../app/gamepad'

/** Use the actual controls and their click handlers. Pages can replace the
 * entire list after selection, so never cache a detached button. */
export class PadMenu{
  private direction=''
  private repeatAt=0
  private current?:HTMLButtonElement
  private scope=''
  private launcher?:string
  clear(){
    this.current?.classList.remove('pad-focus')
    this.current=undefined
    this.direction=''
    this.scope=''
    this.launcher=undefined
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
    if(!step&&!p.hit('a')&&same&&this.current&&!this.current.disabled&&this.current===document.activeElement&&root.contains(this.current))return
    const buttons=[...root.querySelectorAll<HTMLButtonElement>('button:enabled:not(.map-surface)')]
      .filter(b=>!b.closest('[hidden],[inert],[aria-disabled=true]')&&b.getClientRects().length)
    if(!buttons.length)return
    const focused=buttons.find(b=>b===document.activeElement)
    // Restore by semantic action after a list refresh. The old element may
    // already be detached. Returning home should land on the app just used.
    const saved=same?this.current?.dataset.action:scope==='home'?this.launcher:undefined
    const preferred=buttons.find(b=>b.matches('.launcher-grid button,.map-actions .solid,.mobility .solid,#place-list button,.phone-body nav button[aria-pressed=true]'))
    const restored=saved?buttons.find(b=>b.dataset.action===saved):undefined
    let target=focused??restored??preferred??buttons.find(b=>b.closest('.phone-body'))??buttons[0]
    if(step){
      const forward=direction==='ArrowDown'||direction==='ArrowRight'
      const i=buttons.indexOf(target),origin=target
      target=buttons[(i+(forward?1:-1)+buttons.length)%buttons.length]
      // Both rows and the dock share four columns, even with different
      // spacing and while the phone is animating or rotated on mobile.
      if(origin.closest('.launcher-grid,.launch-dock')&&(direction==='ArrowUp'||direction==='ArrowDown')){
        const apps=buttons.filter(b=>b.closest('.launcher-grid,.launch-dock'))
        const column=apps.indexOf(origin)+(forward?4:-4)
        target=apps[column]??(forward?apps[column%4]:buttons[buttons.indexOf(apps[0])-1])??target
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
    if(p.hit('a')&&focused===target&&target===document.activeElement)target.click()
  }
}
