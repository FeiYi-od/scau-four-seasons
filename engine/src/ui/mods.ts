// SPDX-License-Identifier: MIT
import type {ModSpace,Change} from '../mods/runtime'
import {esc,ico} from './icons'
import {row} from './controls'
import {gitMark} from './appMarks'
type Index=ReturnType<ModSpace['status']>
type App=Index['apps'][number]

const marks:Record<string,string>={
  convoy:'<path fill="#e2ffc3" d="M14 21h32l-3 29H18z"/><path fill="#699132" d="M22 25h4l1 20h-3zm11 0h4l-1 20h-3z"/><path fill="#f1ffdf" d="M11 15h10l2-4h13l2 4h10v5H11z"/><g stroke="#254033" stroke-width="4" fill="#ffe892"><circle cx="22" cy="49" r="4"/><circle cx="41" cy="49" r="4"/></g><path fill="#ffe15c" d="M47 25h14l-3 9 4 2-17 15 5-12-5-2z"/>',
  drop:'<path d="M10 29Q31 9 54 29L35 47h-6zM23 24l7 22m11-22-7 22" fill="none" stroke="#edfff6" stroke-width="2"/><path d="M7 30a25 21 0 0 1 50 0q-9-7-17 0-8-7-16 0-8-7-17 0" fill="#fff7de"/><path d="M17 26Q18 14 32 9q-9 9-8 21zm30 0Q46 14 32 9q9 9 8 21z" fill="#ffad51"/><rect x="24" y="42" width="16" height="13" rx="3" fill="#ffedb1"/><path fill="#b55429" d="M30 42h4v13h-4z"/>',
  line:'<path fill="none" stroke="#9af0ff" stroke-width="2.7" d="M4 43Q37 62 42 16M11 59Q39 46 53 7"/><path fill="#f2fdfd" d="M8 32q20-3 23-23l7 5 11-3-5 12 5 6Q27 32 24 52l-5-10-13 2 7-9z"/><path fill="#3f648d" d="M21 31l17-12-11 18z"/>',
  bag:'<rect x="24" y="9" width="16" height="14" rx="6" fill="none" stroke="#703c31" stroke-width="4"/><rect x="10" y="30" width="44" height="20" rx="6" fill="#853e29"/><rect x="15" y="15" width="34" height="40" rx="11" fill="#ffda93"/><rect x="18" y="31" width="28" height="21" rx="6" fill="#ffad51"/><path fill="#83452c" d="M21 35h22v3H21z"/><path fill="#fff6e4" d="M32 18l5 5-5 5-5-5z"/>'
}
function mark(row:App){
  const key=Object.hasOwn(marks,row.icon)?row.icon:'line'
  return '<i aria-hidden="true" class="mod-mark '+key+'"><svg viewBox="0 0 64 64">'+marks[key]+'</svg></i>'
}
const offline=()=>typeof window!=='undefined'&&!!window.__packed
const size=(n:number)=>n>=1048576?(n/1048576).toFixed(2)+' MB':Math.ceil(n/1024)+' KB'
function button(act:string,title:string,cls='',disabled=false,aria=title){
  return '<button type="button" data-action="mods-'+esc(act)+'" class="mod-button '+cls+'" aria-label="'+esc(aria)+'"'+(disabled?' disabled':'')+'>'+esc(title)+'</button>'
}
function main(a:App,index:Index,detail=false){
  const {job,roomLocked}=index
  if(job?.id===a.id){
    if(job.cancellable)return button('cancel','取消','',false,'取消下载')
    return button('wait','处理中','',true)
  }
  const action=!a.installed||a.stale?'install':!a.enabled?'enable':'launch'
  const title=offline()&&action==='install'?'导入':!a.installed?'安装':a.stale?'更新':!a.enabled?'启用':detail?a.label:'打开'
  const lock=roomLocked&&(a.mode==='room'&&action!=='launch'||(a.mode==='solo'||a.mode==='local')&&action==='launch')
  return button(action+':'+a.id,lock?'联机中':title,detail?'main':a.active?'active':'',!!job||lock,title+a.title)
}
function progress(index:Index){
  const {job,error}=index
  return '<div class="mod-feedback" role="status" aria-live="polite">'+(error?'<p>'+esc(error)+'</p>':
    job?.total?'<progress value="'+job.done+'" max="'+job.total+'" aria-label="下载进度"></progress>':'')+'</div>'
}

export class AppShelf{
  private filter=false
  private focus=''
  private remove=false
  constructor(private mods:ModSpace,private refresh:()=>void){
    let pending=0
    mods.change=()=>{if(!pending)pending=requestAnimationFrame(()=>{pending=0;refresh()})}
  }
  shortcuts(){
    const apps=this.mods.status().apps.filter(a=>a.active)
    return row('mods','cube','应用空间','发现与管理校园玩法')+
      apps.map(a=>row('mods-launch:'+a.id,'play',a.title,a.label)).join('')
  }
  reset(){this.filter=false;this.remove=false}
  detail(id:string){this.focus=id;this.remove=false}
  cancelRemoval(){
    if(!this.remove)return false
    this.remove=false;this.refresh();return true
  }
  action(name:string,id:string){
    if(name==='mods-all'||name==='mods-mine'){this.filter=name==='mods-mine';this.refresh();return}
    if(name==='mods-cancel'){this.mods.cancel();return}
    if(name==='mods-keep'){this.cancelRemoval();return}
    if(name==='mods-remove'){this.remove=true;this.refresh();return}
    if(name==='mods-launch'){
      try{this.mods.launch(id)}catch{/* retained in the app status */}
      return
    }
    const action=name.slice(5) as Change
    if(!['install','enable','disable','uninstall'].includes(action))return
    if(action==='uninstall'&&(!this.remove||this.focus!==id))return
    this.remove=false
    if(action==='install'&&offline()){
      const pick=document.createElement('input')
      pick.type='file';pick.accept='.wsmod'
      pick.onchange=()=>{
        const file=pick.files?.[0]
        if(file)void this.mods.api.importFile(id,file).catch(()=>{})
      }
      pick.click()
      return
    }
    void this.mods.apply(action,id).catch(()=>{/* the status region reports failures */})
  }
  page(){
    const index=this.mods.status(),installed=index.apps.filter(a=>a.installed)
    const segment=(mine:boolean)=>'<button aria-pressed="'+(this.filter===mine)+'" data-action="mods-'+(mine?'mine':'all')+'">'+(mine?'已安装 '+installed.length:'发现')+'</button>'
    const rows=(this.filter?installed:index.apps).map(a=>{
      const status=a.stale?'待更新':!a.installed?size(a.downloadBytes):a.active?'已启用':a.enabled?'已暂停':'已停用'
      return '<article><button class="mod-link" data-action="mods-detail:'+esc(a.id)+'" aria-label="'+esc(a.title)+'详情">'+mark(a)+
        '<span><b>'+esc(a.title)+'</b><small class="mod-summary">'+esc(a.summary)+'</small><small class="mod-note">'+status+'</small></span></button>'+main(a,index)+'</article>'
    }).join('')
    return '<section class="mod-space"><nav aria-label="应用列表">'+segment(false)+segment(true)+'</nav>'+progress(index)+
      (rows?'<div class="mod-list">'+rows+'</div>':'<div class="mod-empty">'+ico('unbox')+'<b>还没有安装应用</b>'+button('all','发现玩法')+'</div>')+
      (installed.length?'<footer>本机占用 '+size(index.storageBytes)+(installed.some(a=>a.shared.length)?' · 含共享组件':'')+'</footer>':offline()?'<footer>可从 apps 文件夹导入配套文件</footer>':'')+
      (this.filter?'':'<button class="mod-contribute" data-action="github">'+gitMark+'在 GitHub 参与共建'+ico('more')+'</button>')+'</section>'
  }
  info(){
    const index=this.mods.status(),a=index.apps.find(r=>r.id===this.focus)
    if(!a)return ''
    const locked=index.roomLocked&&a.mode==='room'
    const description=a.shared.map(d=>esc(d.title)+' · '+(d.installed?'已安装':size(d.bytes))).join('、')
    const bytes=offline()&&(!a.installed||a.stale)?'从 apps 文件夹选择 '+esc(a.id)+'.wsmod':a.installed&&!a.stale?'应用大小 '+size(a.bytes):'需下载 '+size(a.downloadBytes)
    return '<section class="mod-space mod-info"><header>'+mark(a)+'<div><b>'+esc(a.title)+'</b><small>'+esc(a.author)+' · '+esc(a.version)+'</small></div></header>'+
      progress(index)+(this.remove?
        '<div class="mod-confirm"><b>卸载'+esc(a.title)+'？</b><p>本机进度会保留。其他应用仍在使用的组件也会留下。</p><div>'+
        button('keep','取消')+button('uninstall:'+a.id,'确认卸载','danger')+'</div></div>':
        '<div class="mod-actions">'+main(a,index,true)+(a.installed&&a.enabled&&!a.stale?button('disable:'+a.id,'停用','',!!index.job||locked):'')+'</div>')+
      (index.roomLocked&&['room','solo','local'].includes(a.mode)?'<p class="mod-hint">'+(locked?'离开房间后可更改联机玩法。':'离开房间后可使用这个单人应用。')+'</p>':'')+
      '<p>'+esc(a.description)+'</p><h3>操作</h3><p>'+esc(a.controls)+'</p><footer>'+bytes+
      (description?'<br>共享组件 · '+description:'')+'</footer>'+
      (!this.remove&&a.installed?button('remove:'+a.id,'卸载应用','remove',!!index.job||locked):'')+'</section>'
  }
}
