// SPDX-License-Identifier: MIT
'use strict'
const $=id=>document.getElementById(id)
const {rows,groups,initial,provenance:src,summary}=JSON.parse($('manifest').textContent)
const byId=new Map(rows.map(r=>[r.id,r]))
const nodes=(tag,text='',klass='')=>{
  const n=document.createElement(tag)
  n.className=klass
  n.textContent=text
  return n
}
function button(text,fn,klass){
  const b=nodes('button',text,klass)
  b.onclick=fn
  return b
}
const number=n=>n.toLocaleString('en-US')
const vec=xyz=>xyz.map(e=>e.toFixed(3)).join('  ')
const badge=(b,hit)=>b.setAttribute('aria-pressed',String(hit))
const photo=(r,pair=false)=>$((pair?'pair-':'live-')+r.id).textContent
const pageLabel=p=>[p.level,p.x,p.z,p.chunk].join('/')
const norm=s=>String(s).normalize('NFKC').toLowerCase()
const label=r=>r.label.replace(/^(?:HS|JS|XY)_/i,'').replaceAll('_',' · ').replace(/\s+/g,' ').trim()
const stateNames={standing:'原地可站',blocked:'身体受阻',unsupported:'脚下缺少支撑',both:'支撑缺失，身体受阻'}
const tol=src.method.tolerance*100
const unit=src.method.eyeHeight.toFixed(2)
const distance=hit=>!hit?'未命中':hit.id+' · '+(hit.delta>=0?'+':'')+(hit.delta*100).toFixed(1)+' cm'
function tags(row){
  const f=row.foot,v=row.comparison?.visibility.counts
  return [row.quarantine?'isolated':'',v?.complete?.interior?'complete':'',v?.partial?.interior?'partial':'',
    f.status==='standing'?'standing':'unverified',f.support?'':'unsupported',f.clear?'':'blocked',
    notes.has(row.id)?'reviewed':'toReview']
}
const textualTags={complete:'整件缺失 整块缺失',partial:'局部缺面 减面',isolated:'来源冲突 来源待核 隔离',standing:'原地可站',
  unverified:'站位未通过',unsupported:'支撑缺失 缺少支撑',blocked:'身体受阻',reviewed:'已记录',toReview:'未记录'}
const storageKey='wushan.parts.v1:'+src.world+':'+src.geometry
let saved=true,site='*',mode='split',current=byId.get(location.hash.slice(1))??byId.get(initial)
let visible=[],filtered=[]
const notes=new Map()
try{
  for(const [id,note] of JSON.parse(localStorage.getItem(storageKey)??'[]')){
    if(byId.has(id)&&note&&typeof note.text==='string'&&typeof note.decision==='string')notes.set(id,note)
  }
}catch{saved=false}
function noteCount(){
  $('nNotes').textContent=notes.size||''
  $('addNote').querySelector('span').textContent=notes.has(current.id)?'查看我的意见':'记录意见'
}
function filterRows(){
  const words=norm($('search').value).trim().split(/\s+/).filter(Boolean)
  const tag=$('filter').value
  const allowed=new Set(rows.filter(r=>{
    const ts=tags(r)
    if((site!=='*'&&site!==r.site)||(tag!=='all'&&!ts.includes(tag)))return false
    const terms=norm([r.id,r.siteName,r.label,label(r),r.origin.collection,r.origin.templateLabel,
      r.origin.object,...ts.map(t=>textualTags[t]),notes.get(r.id)?.text].join(' '))
    return words.every(w=>terms.includes(w))
  }).map(r=>r.id))
  filtered=groups.map(g=>({...g,match:g.members.filter(id=>allowed.has(id))})).filter(g=>g.match.length)
  visible=filtered.flatMap(g=>g.match)
  return visible
}

// Only the visible catalogue thumbnails and the open sample decode images.
const observer=new IntersectionObserver(changes=>{
  for(const e of changes){
    const img=e.target
    if(e.isIntersecting)img.src=photo(byId.get(img.dataset.id))
    else img.removeAttribute('src')
  }
},{root:$('list'),rootMargin:'65px 0px'})
function catalogue(){
  observer.disconnect()
  const items=$('list')
  items.replaceChildren()
  $('counts').textContent=summary.groups+' 组 · '+summary.viewpoints+' 视点'
  $('leftCount').textContent=filtered.length+' 组 · '+visible.length+' 个视点'
  for(const b of $('sites').children)badge(b,b.dataset.site===site)
  for(const g of filtered){
    const active=g.match.includes(current.id)
    const r=active?current:byId.get(g.match[0])
    const b=button('',()=>{select(r.id);menu(false)},'row'+(active?' active':'')+(r.quarantine?' warning':''))
    b.dataset.group=g.id
    if(active)b.setAttribute('aria-current','true')
    b.title=label(r)+' · '+r.id
    const crop=nodes('span','','crop'),img=nodes('img'),text=nodes('span','','text')
    img.alt='';img.dataset.id=r.id;img.decoding='async'
    crop.append(img)
    const info=r.quarantine?'来源待核':r.foot.status==='standing'?'可站':'站位未通过'
    text.append(nodes('b',label(r)),nodes('small',r.id.toUpperCase()+' · '+info+(notes.has(r.id)?' · 已记':'')))
    b.append(crop,text,nodes('span',g.match.length>1?'×'+g.match.length:'','qty'))
    items.append(b)
    observer.observe(img)
  }
  if(!visible.length)items.append(nodes('p','没有符合条件的视点','empty'))
  const active=items.querySelector('.active')
  if(active){
    const y=active.offsetTop-items.offsetTop
    if(y<items.scrollTop||y+active.offsetHeight>items.scrollTop+items.clientHeight)
      items.scrollTop=y-(items.clientHeight-active.offsetHeight)*.42
  }
}
function applyFilter(){
  filterRows()
  select(visible.includes(current.id)?current.id:visible[0])
}
function reset(){
  site='*';$('filter').value='all';$('search').value=''
  applyFilter()
}
function menu(show){
  document.body.classList.toggle('showMenu',show)
  $('menu').setAttribute('aria-expanded',String(show))
  document.querySelector('main').inert=show
  if(show)catalogue()
}
function table(parent,values){
  parent.replaceChildren()
  for(const [key,value,klass] of values)if(value!==undefined&&value!==null)
    parent.append(nodes('dt',key),nodes('dd',String(value),klass))
}
function setMode(next){
  mode=current.quarantine?'live':next
  $('preview').hidden=mode==='live'
  document.querySelector('.liveHeading h2').textContent=mode==='live'?'检查镜头':'游戏实景'
  $('stage').dataset.mode=mode
  for(const b of $('modes').children){
    badge(b,b.dataset.mode===mode)
    b.hidden=!!current.quarantine&&b.dataset.mode!=='live'
  }
  const ins={source:'仅替换这一实例，周边沿用交付几何',wsp:'签名场景的几何，不含游戏光照',
    split:'左右拖动分界线，检查同一机位的形体变化',live:'游戏内固定镜头，角色位置与镜头独立'}
  $('instruction').textContent=current.quarantine?'来源待核，已隔离几何对照':ins[mode]
  $('scale').textContent=mode==='split'?'':mode==='live'?current.live.viewport.width+' × '+current.live.viewport.height:
    current.images.pair.width/2+' × '+current.images.pair.height
  cut()
}
function cut(){
  const n=$('split').value
  $('stage').style.setProperty('--cut',n+'%')
  $('split').setAttribute('aria-valuetext','提取原件 '+n+'%，交付 WSP '+(100-n)+'%')
  if(mode==='split')$('scale').textContent=n+' / '+(100-n)
}
function showImages(r){
  $('thumb').src=$('live').src=photo(r)
  if(r.comparison)$('source').src=$('wsp').src=photo(r,true)
  else{$('source').removeAttribute('src');$('wsp').removeAttribute('src')}
  setMode(r.quarantine?'live':mode)
}
function zoom(){
  const d=$('zoom')
  if(d.open){d.close();return}
  d.append($('viewer'))
  $('expand').setAttribute('aria-label','退出放大')
  $('expandIcon').setAttribute('href','#i-close')
  d.showModal()
}
$('zoom').onclose=()=>{
  $('viewerDock').append($('viewer'))
  $('expand').setAttribute('aria-label','放大画面')
  $('expandIcon').setAttribute('href','#i-full')
}
function readout(r){
  const {foot,comparison:c,quarantine:q,origin:o}=r
  const stage=$('stages')
  stage.replaceChildren()
  $('evidence').classList.toggle('warning',!!q)
  $('evidenceTitle').textContent=q?'暂缓对照':'三角面变化'
  stage.hidden=!!q
  $('scope').textContent=q?'来源待核':'所拍实例 · 不透明三角面'
  if(q){
    $('diagnosis').textContent='来源冲突。'+number(q.ambiguousFaces)+' 个面归属不唯一'+(q.conflictingFaces?'，另有 '+number(q.conflictingFaces)+' 个面与缺失记录冲突':'')+'。已隔离此例，仅保留实景，不能据此确认缺件。'
  }else{
    const {extracted:a,web:b,wsp:w}=c.faces
    for(const [title,n] of [['原件提取',a],['旧站网页',b],['交付 WSP',w]]){
      const div=nodes('div'),bar=nodes('i')
      bar.style.setProperty('--fraction',n/Math.max(a,b,w,1)*100+'%')
      div.append(nodes('span',title),nodes('strong',number(n)),bar)
      stage.append(div)
    }
    const dropped=a-b
    $('diagnosis').textContent=(dropped>0?'进入旧站网页前已少 '+number(dropped)+' 面（'+(dropped/a*100).toFixed(1)+'%）。':'请核对提取与旧站的面数差异。')+
      (b===w?'旧站保留的面均在 WSP 中找到。':'旧站与 WSP 面数不同，需另查交付环节。')
  }
  const ok=foot.status==='standing'
  $('status').classList.toggle('warn',!ok)
  $('standing').textContent=stateNames[foot.status]
  $('explain').textContent=ok?'脚下有支撑，站立空间充足。尚未验证步行路线。':
    '该机位仅供检查形体。'+(!foot.support&&foot.belowFoot?'下方支撑距脚底 '+Math.abs(foot.belowFoot.delta).toFixed(2)+' 米。':'不代表常规游玩视角。')
  $('exposure').textContent=r.view.hour+':00 · '+r.view.pose.fov+'°'
  table($('location'),[
    ['提取集合',o.collection],['对象 / 模板','#'+o.object+' / #'+o.template,'mono'],
    ['模板实例',o.instances+' 个'],['交付分块',c?c.pages.length+' 个':'归属待核'],
    ['眼点 Y',r.view.pose.eye[1].toFixed(3)+' m','mono']])
}

function select(id){
  $('noMatch').hidden=!!id
  if(!id){
    catalogue()
    $('counter').textContent='无匹配'
    $('prev').disabled=$('next').disabled=true
    return
  }
  const r=byId.get(id),wasIsolated=current.quarantine
  current=r
  if(wasIsolated&&!r.quarantine)mode='split'
  const group=filtered.find(g=>g.match.includes(id))
  const heading=label(r)
  $('title').textContent=heading
  $('where').textContent=[r.siteName,r.id.toUpperCase(),r.quarantine?'来源待核':'实例核查'].join('  /  ')
  document.title=heading+' · '+id+' · 五山模型对照'
  try{history.replaceState(null,'','#'+r.id)}catch{/* file: URLs in private browsers */}
  $('counter').textContent=(visible.indexOf(id)+1)+' / '+visible.length
  $('prev').disabled=$('next').disabled=visible.length<2
  const v=$('variants')
  v.replaceChildren()
  if(group.members.length>1){
    v.append(nodes('span','组内变体'))
    for(const member of group.match){
      const b=button(member.toUpperCase(),()=>select(member))
      b.dataset.id=member;b.title=byId.get(member).label
      badge(b,id===member)
      v.append(b)
      if(id===member)v.scrollLeft=b.offsetLeft-v.offsetLeft-60
    }
  }
  noteCount()
  showImages(r)
  readout(r)
  catalogue()
  if(!$('zoom').open)document.querySelector('main').scrollTop=0
}
function browse(n){
  if(visible.length)select(visible[(visible.indexOf(current.id)+n+visible.length)%visible.length])
}
function panel(title){
  $('panelTitle').textContent=title
  $('panelBody').replaceChildren()
  if(!$('panel').open)$('panel').showModal()
  $('panel').scrollTop=0
  return $('panelBody')
}
function detail(){
  const r=current,c=r.comparison,q=r.quarantine,o=r.origin,f=r.foot
  const body=panel(r.id.toUpperCase()+' · 来源与机位')
  function section(title,entries){
    const list=nodes('dl');table(list,entries);body.append(nodes('h3',title),list)
  }
  section('所拍实例',[
    ['提取对象',o.objectName??'本次未绑定提取表'],['模板标签',o.templateLabel],['提取集合',o.collection],
    ['对象表',o.table+' ['+o.object+']','mono'],['模板数组',o.mesh+' · '+o.arrays.join(' / '),'mono'],
    ['站点布局',o.layout,'mono']])
  if(q)body.append(nodes('p','此例存在 '+number(q.ambiguousFaces)+' 个归属不唯一的面。来源待核，未发布对照与实例页归属。'))
  if(c){
    const {width,height,counts}=c.visibility
    section('缺面部件的可见内部像素',[
      ['整块缺失',number(counts.complete?.interior??0)+' px'],
      ['局部缺面',number(counts.partial?.interior??0)+' px']])
    body.append(nodes('p','独立深度检测为 '+width+' × '+height+'。仅计完整邻域，不代表整件物体消失或玩家遇见的频率。'))
    const detail=nodes('details')
    detail.append(nodes('summary','实例对应的 '+c.pages.length+' 个 WSP 分块'))
    for(const p of c.pages)detail.append(nodes('p',pageLabel(p)+' · '+p.page+' · '+number(p.faces)+' 面','mono'))
    body.append(detail)
  }
  const hit=r.live.rayHits[0]
  section('检查镜头 · 游戏坐标（米）',[
    ['眼点 XYZ',vec(r.view.pose.eye),'mono'],['目标 XYZ',vec(r.view.pose.target),'mono'],
    ['垂直视野',r.view.pose.fov+'°'],['中心首个命中',hit?.tile?pageLabel(hit.tile)+' · 面 '+hit.tile.sourceFace:hit?.entity??'无 WSP 命中','mono']])
  body.append(nodes('p','中心射线可能命中遮挡物。分块地址依次为层级、X、Z、块号。实景中的角色位置独立于检查镜头。'))
  section('站位复核 · '+stateNames[f.status],[
    ['脚底 XYZ',vec(f.foot),'mono'],['±'+tol+' cm 支撑',distance(f.support),'mono'],
    ['站立空间',f.clear?'足够':f.blocker??'受阻','mono'],
    ['脚底下射',distance(f.belowFoot),'mono'],['眼点下射',distance(f.belowEye),'mono']])
  body.append(nodes('p','下射 '+src.method.down+' 米。差值为表面高度减预期脚底高度。下方另一层地面不能替代脚下支撑。未测步行路线。'))
  section('核查版本',[
    ['上游',src.upstream,'mono'],['游戏',src.world,'mono'],['几何',src.geometry,'mono'],['接触',src.contact,'mono']])
  body.append(button('记录意见',comment,'primary'))
}
function guide(){
  const body=panel('如何阅读这份对照')
  for(const [title,text] of [
    ['从源头区分问题','左侧将一个实例换成原件的提取几何，右侧是同一机位、相同着色的 WSP 交付几何。提取脚本可能已略去隐藏物件、倒角或微面。要判断建模本身还需回到 Blender。'],
    ['按环节复核','三角面变化只统计所拍实例的不透明面。面数差可以包含筛面、量化退化等情况。交付量相同仍应核对着色与遮挡。游戏实景保留光照与材质。'],
    ['目录与组内变体','初筛 '+summary.candidates+' 个模板，选出 '+summary.viewpoints+' 个取景，按部件形态折为 '+summary.groups+' 组。其中 '+summary.pairs+' 项完成几何对照，'+summary.quarantined+' 项待核。整块指连通部件，不指整栋或整个物体。组内变体可能属于不同物件。'],
    ['检查视角与实际游玩','从眼点减 '+unit+' 米得到脚底。原机位 ±'+tol+' 厘米有支撑且角色能站直，共 '+summary.standing+' 个。其余仅用于检查几何。所有机位均未核验玩家能否走到。'],
    ['操作和导出','左右键切换筛选中的视点，滑杆可用方向键。意见只保存在本机浏览器，文件移动后可能无法读取，请导出 JSON 留存。点击来源定位可查看对象、分块、视线及物理证据。']
  ])body.append(nodes('h3',title),nodes('p',text))
}
function comment(){
  const id=current.id,note=notes.get(id)
  const body=panel('核查意见 · '+id.toUpperCase())
  const choice=nodes('select'),text=nodes('textarea'),hint=nodes('p')
  const title=nodes('label','处理建议'),subtitle=nodes('label','观察与复核建议')
  choice.id='choice';text.id='note';hint.id='saved';title.htmlFor=choice.id;subtitle.htmlFor=text.id
  for(const [value,label] of [['','暂未选择'],['fix','建议修复'],['check','需要核对'],['keep','建议保留']])
    choice.add(new Option(label,value))
  choice.value=note?.decision??''
  text.placeholder='缺少了什么？画面与几何有哪些不同？'
  text.value=note?.text??''
  function status(){hint.textContent=saved?'当前浏览器自动记录。导出 JSON 可与其他人或 Agent 共享。':'本机存储不可用，请在关闭前导出 JSON。'}
  function update(){
    if(text.value.trim()||choice.value)notes.set(id,{decision:choice.value,text:text.value,at:new Date().toISOString()})
    else notes.delete(id)
    try{localStorage.setItem(storageKey,JSON.stringify([...notes]));saved=true}catch{saved=false}
    status();noteCount()
  }
  status()
  choice.onchange=text.oninput=update
  body.append(nodes('h3',label(current)),title,choice,subtitle,text,hint,
    button('完成',()=>$('panel').close(),'primary'),button('导出此项和已记录的意见',()=>download(false)))
}
function download(all){
  const records=rows.filter(r=>all||r.id===current.id||notes.has(r.id)).map(r=>({...r,opinion:notes.get(r.id)??null}))
  const out={schema:1,kind:'wushan.parts.review',createdAt:new Date().toISOString(),provenance:src,
    current:current.id,scope:all?'all':'current-and-noted',summary,records}
  const blob=new Blob([JSON.stringify(out,null,2)+'\n'],{type:'application/json'})
  const a=nodes('a');a.href=URL.createObjectURL(blob)
  a.download='wushan-parts-'+(all?'all':current.id)+'-'+out.createdAt.replace(/\D/g,'').slice(0,14)+'.json'
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function exportPanel(){
  const body=panel('导出核查记录')
  const n=notes.size+(notes.has(current.id)?0:1)
  body.append(nodes('h3',current.id.toUpperCase()+' · '+label(current)),
    nodes('p','包含来源实例、WSP 分块、视线、站位、意见和图片校验值。隔离项只保留来源线索、实景与站位证据。'),
    button('当前项与已有意见 · '+n+' 条 JSON',()=>download(false),'primary'),
    button('全部视点 · '+rows.length+' 条 JSON',()=>download(true)))
}
for(const [value,text] of [['*','全部'],...new Map(rows.map(r=>[r.site,r.site==='hs'?'华山':r.siteName]))]){
  const b=button(text,()=>{site=value;applyFilter()})
  b.dataset.site=value;$('sites').append(b)
}
$('menu').onclick=()=>menu(true)
$('closeMenu').onclick=document.querySelector('.scrim').onclick=()=>menu(false)
$('search').oninput=$('filter').onchange=applyFilter
$('reset').onclick=reset
$('next').onclick=()=>browse(1)
$('prev').onclick=()=>browse(-1)
$('split').oninput=cut
for(const b of $('modes').children)b.onclick=()=>setMode(b.dataset.mode)
$('expand').onclick=zoom
$('preview').onclick=()=>{setMode('live');zoom()}
$('comment').onclick=$('addNote').onclick=comment
$('detail').onclick=detail
$('export').onclick=exportPanel
$('guide').onclick=guide
$('close').onclick=()=>$('panel').close()
$('panel').onclose=()=>{
  const before=visible
  filterRows()
  if(visible.length!==before.length||before.some((v,i)=>v!==visible[i]))applyFilter()
  else catalogue()
}
for(const d of ['zoom','panel'])$(d).onclick=e=>{
  if(e.target!==$(d))return
  const b=$(d).getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)$(d).close()
}
addEventListener('hashchange',()=>{
  const r=byId.get(location.hash.slice(1))
  if(r){current=r;reset()}
})
matchMedia('(min-width:1001px)').addEventListener('change',e=>{if(e.matches)menu(false)})
addEventListener('keydown',e=>{
  if($('panel').open||e.altKey||e.ctrlKey||e.metaKey)return
  if(e.key==='Escape'&&!$('zoom').open)menu(false)
  if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();browse(e.key==='ArrowLeft'?-1:1)}
})
applyFilter()
