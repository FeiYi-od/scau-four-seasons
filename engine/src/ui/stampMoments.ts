// SPDX-License-Identifier: MIT
import type {Milestones,Milestone} from '../systems/milestones'
import {Keepsakes} from '../view/keepsakes'

const preference='wushan.footprints.frames.1'

/** A receipt belongs to the player. The picture is optional and expendable.
 * A storage error or an old tab can never replace a newer detail view. */
export class StampMoments{
  readonly frames:Keepsakes
  enabled=true
  constructor(map:string,private store:Pick<Storage,'setItem'|'getItem'>){
    this.frames=new Keepsakes(map)
    try{this.enabled=store.getItem(preference)!=='off'}catch{this.enabled=false}
  }
  toggle(){
    this.enabled=!this.enabled
    if(!this.enabled)this.frames.request([])
    try{this.store.setItem(preference,this.enabled?'on':'off')}catch{/* session only */}
  }
  sync(key:string|null,value:string|null){
    if(key===preference){
      this.enabled=value!=='off'
      if(!this.enabled)this.frames.request([])
    }
  }
  remember(earned:readonly Milestone[],book:Milestones){
    if(!this.enabled||!book.persistent)return
    this.frames.request(earned.map(m=>({id:m.id,at:book.stamp(m.id).at!})))
  }
  async mount(panel:HTMLElement,book:Milestones,index:number,ready:()=>void){
    const rule=book.list[index]
    if(!rule)return
    const at=book.stamp(rule.id).at
    const host=panel.querySelector<HTMLElement>('.stamp-showcase')
    const remove=panel.querySelector<HTMLButtonElement>('[data-action="stamp-erase"]')
    if(!at||!host||!remove)return
    const stillHere=()=>panel.contains(host)&&book.stamp(rule.id).at===at
    const shot=await this.frames.get(rule.id,at)
    if(!shot||!stillHere())return
    const img=new Image()
    img.alt='首次获得「'+rule.title+'」时的游戏画面'
    img.className='stamp-memory'
    img.draggable=false
    const url=URL.createObjectURL(shot)
    try{
      img.src=url
      await img.decode()
      if(!stillHere())return
      host.prepend(img)
      host.classList.add('personal')
      remove.hidden=false
      ready()
    }catch{/* Keep the printed campus scene if the photograph failed. */}
    finally{URL.revokeObjectURL(url)}
  }
  async erase(panel:HTMLElement,book:Milestones,index:number,update:()=>void){
    const btn=panel.querySelector<HTMLButtonElement>('[data-action="stamp-erase"]')
    const id=book.list[index]?.id,at=id&&book.stamp(id).at
    if(!id||!at||!btn||btn.hidden||btn.disabled)return
    if(!btn.classList.contains('confirm')){
      btn.classList.add('confirm')
      btn.textContent='确认删除照片，保留成就'
      const cancel=()=>{
        btn.classList.remove('confirm')
        btn.textContent='删除留影'
      }
      // tapActions intentionally blurs touch and mouse buttons before
      // dispatch. Closing this page removes the armed node altogether.
      window.setTimeout(()=>{if(btn.isConnected&&!btn.disabled&&btn.classList.contains('confirm'))cancel()},4000)
      return
    }
    btn.classList.remove('confirm')
    btn.disabled=true
    await this.frames.forget(id,at)
    const remains=await this.frames.get(id,at)
    if(!panel.contains(btn))return
    if(!remains){update();return}
    btn.disabled=false
    btn.textContent='照片未删除，点此重试'
  }
}
