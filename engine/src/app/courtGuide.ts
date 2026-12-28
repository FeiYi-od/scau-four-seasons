// SPDX-License-Identifier: MIT
/** Give each new set of controls real reading time. A movement packet,
 * scene load or hidden tab can't dismiss it. A deliberate toggle takes
 * precedence until the next match, even across changes of possession. */
export class CourtGuide{
  private pages=new Map<string,{read:number;used:boolean}>()
  private page?:{read:number;used:boolean}
  private last?:number
  private manual?:boolean
  reset(){
    this.pages.clear()
    this.page=this.last=this.manual=undefined
  }
  select(mode:string){
    const page=this.pages.get(mode)??{read:0,used:false}
    if(this.page===page)return
    this.pages.set(mode,page)
    this.page=page
    this.last=undefined
  }
  update(now:number,visible:boolean){
    if(!visible||!this.page){this.last=undefined;return false}
    if(this.last!==undefined&&this.expanded)this.page.read+=Math.max(0,Math.min(125,now-this.last))
    this.last=now
    return this.expanded
  }
  played(){
    if(!this.page||this.page.used)return
    this.page.used=true
    this.page.read=Math.min(this.page.read,5200)
  }
  get expanded(){return this.manual??(!!this.page&&(!this.page.used||this.page.read<7000))}
  toggle(){this.manual=!this.expanded}
}
