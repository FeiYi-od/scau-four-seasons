// SPDX-License-Identifier: MIT
import type {ModSpace,Change} from '../mods/runtime'
import {esc,ico} from './icons'
import {appRow,appTile,mark as badge} from './appMarks'
type Index=ReturnType<ModSpace['status']>
type App=Index['apps'][number]

function mark(a:App){
  return '<i aria-hidden="true" data-badge="'+esc(a.icon)+'" class="mod-mark">'+(badge(a.icon)||badge('mods'))+'</i>'
}
function shortcut(a:App,index:Index){
  const available=!!a.active&&!a.stale&&!(index.roomLocked&&(a.mode==='solo'||a.mode==='local'))
  const action=(available&&!index.job?'mods-launch:':'mods-detail:')+a.id
  const label=a.stale?'需要更新':!a.enabled?'已停用':!available?'已暂停':''
  return {available,action,label}
}
const offline=()=>typeof window!=='undefined'&&!!window.__packed
const size=(n:number)=>n>=1048576?(n/1048576).toFixed(2)+' MB':Math.ceil(n/1024)+' KB'
function button(act:string,title:string,cls='',disabled=false,aria=title){
  return '<button type="button" data-action="mods-'+esc(act)+'" class="mod-button '+cls+'" aria-label="'+esc(aria)+'"'+(disabled?' disabled':'')+'>'+esc(title)+'</button>'
}
type Transfer=NonNullable<Index['job']>
const inProgress=(a:App,job:Index['job'])=>job?.id===a.id&&job.total>0
const percentage=(job:Transfer)=>job.total?Math.min(100,Math.floor(100*job.done/job.total)):0
function meter(a:App,job:Transfer){
  const pct=percentage(job)
  return '<i class="mod-meter" role="progressbar" aria-label="正在安装'+esc(a.title)+'" aria-valuenow="'+pct+'" style="--loaded:'+pct+'%"></i>'
}
function main(a:App,index:Index,detail=false){
  const {job,roomLocked}=index
  if(job?.id===a.id){
    if(job.cancellable){
      return '<button type="button" data-action="mods-cancel" class="mod-button downloading" aria-label="取消下载">'+
        meter(a,job)+(detail?'<span>取消下载</span>':'')+'</button>'
    }
    return button('wait','处理中','',true)
  }
  const action=!a.installed||a.stale?'install':!a.enabled?'enable':'launch'
  const title=offline()&&action==='install'?'导入':!a.installed?'安装':a.stale?'更新':!a.enabled?'启用':detail?a.label:'打开'
  const lock=roomLocked&&(a.mode==='room'&&action!=='launch'||(a.mode==='solo'||a.mode==='local')&&action==='launch')
  return button(action+':'+a.id,lock?'联机中':title,detail?'main':a.active?'active':'',!!job||lock,title+a.title)
}
function progress(index:Index){
  const {job,error}=index
  const app=index.apps.find(a=>a.id===job?.id)
  return '<div class="mod-feedback" role="status" aria-live="polite">'+(error?'<p'+(error==='已取消安装'?' class="mod-cancelled"':'')+'>'+esc(error)+'</p>':
    job?.total&&app?'<span class="mod-transfer">正在安装'+esc(app.title)+'<span aria-live="off">'+size(job.done)+' / '+size(job.total)+'</span></span>':'')+'</div>'
}

export class AppShelf{
  private filter=false
  private focus=''
  private remove=false
  private transferring=false
  constructor(private mods:ModSpace,private refresh:()=>void,private blocked:(id:string)=>void){
    let pending=0
    mods.change=()=>{
      if(pending)return
      pending=requestAnimationFrame(()=>{
        pending=0
        const job=mods.status().job
        if(job?.cancellable&&this.transferring){
          // Keep the button under a finger stable. A filtered-out download
          // and the directory can have no visible meter at all.
          const m=document.querySelector<HTMLElement>('#handset .mod-meter')
          if(m){
            const pct=percentage(job)
            m.style.setProperty('--loaded',pct+'%')
            m.setAttribute('aria-valuenow',String(pct))
          }
          const text=document.querySelector('#handset .mod-transfer span')
          if(text)text.textContent=size(job.done)+' / '+size(job.total)
          return
        }
        this.transferring=!!job?.cancellable
        refresh()
      })
    }
  }
  icons(){
    const index=this.mods.status(),{job}=index
    return index.apps.filter(a=>a.installed||inProgress(a,job)).map(a=>{
      if(job&&inProgress(a,job)){
        return appTile('mods-detail:'+a.id,'cube',a.title,a.icon)
          .replace('class="app-tile"','class="app-tile installing" data-mod="'+esc(a.id)+'" aria-description="安装中，打开查看进度"')
          .replace('</button>',meter(a,job)+'</button>')
      }
      const {action,label}=shortcut(a,index)
      return appTile(action,'cube',a.title,a.icon).replace('class="app-tile"',
        'class="app-tile installed'+(label?' sleeping':'')+'" data-mod="'+esc(a.id)+'"'+
        (label?' aria-description="'+label+'，打开详情"':' aria-description="长按管理应用"'))
    }).join('')
  }
  shortcuts(){
    const index=this.mods.status()
    return appRow('mods','mods','应用空间','发现与管理校园玩法')+
      index.apps.filter(a=>a.installed).map(a=>{
        const {action,label}=shortcut(a,index)
        return appRow(action,a.icon,a.title,label||a.label)
      }).join('')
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
      try{this.mods.launch(id)}catch{this.blocked(id)}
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
      '</section>'
  }
  info(touch:boolean){
    const index=this.mods.status(),a=index.apps.find(r=>r.id===this.focus)
    if(!a)return ''
    const locked=index.roomLocked&&a.mode==='room'
    const description=a.shared.map(d=>esc(d.title)+' · '+(d.installed?'已安装':size(d.bytes))).join('、')
    const bytes=offline()&&(!a.installed||a.stale)?'从 apps 文件夹选择 '+esc(a.id)+'.wsmod':a.installed&&!a.stale?'应用大小 '+size(a.bytes):'需下载 '+size(a.downloadBytes)
    const state=a.stale?'待更新':a.installed?a.active?'已启用':a.enabled?'已暂停':'已停用':''
    const controls=touch&&a.touchControls?a.touchControls:a.controls
    return '<section class="mod-space mod-info" data-art="'+esc(a.icon)+'"><header>'+mark(a)+
      '<div><b>'+esc(a.title)+'</b><small>'+esc(a.summary)+'</small></div></header>'+
      '<div class="mod-credit"><span>'+esc(a.author)+'</span><span>v'+esc(a.version)+(state?' · '+state:'')+'</span></div>'+
      progress(index)+(this.remove?
        '<div class="mod-confirm"><b>卸载'+esc(a.title)+'？</b><p>本机进度会保留。其他应用仍在使用的组件也会留下。</p><div>'+
        button('keep','取消')+button('uninstall:'+a.id,'确认卸载','danger')+'</div></div>':
        '<div class="mod-actions">'+main(a,index,true)+(a.installed&&a.enabled&&!a.stale?button('disable:'+a.id,'停用','',!!index.job||locked):'')+'</div>')+
      (index.roomLocked&&['room','solo','local'].includes(a.mode)?'<p class="mod-hint">'+(locked?'离开房间后可更改联机玩法。':'离开房间后可使用这个单人应用。')+'</p>':'')+
      '<p>'+esc(a.description)+'</p><h3>'+(touch?'触屏操作':'操作')+'</h3><p>'+esc(controls)+'</p><footer>'+bytes+
      (description?'<br>共享组件 · '+description:'')+'</footer>'+
      (!this.remove&&a.installed?button('remove:'+a.id,'卸载应用','remove',!!index.job||locked):'')+'</section>'
  }
}
