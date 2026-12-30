import {$,roomsEnabled} from './dom.js';
import {gameMeta,slotLabel} from './save13.js';
import './system13.css';
export function systemMenu(g,{modal,close,action,save,read,canSave,canLoad,review}){
 const weather=[['clear','晴日'],['overcast','阴天'],['dusk','黄昏']];
 const quality=[['auto','自动'],['high','精细'],['low','流畅']];
 const ledger=g.s.battle?.ledger;
 const buttons=(name,list)=>list.map(([value,label])=>'<button data-'+name+'="'+value+'">'+label+'</button>').join('');
 const can=canSave(),meta=gameMeta(),room=!!g.room;
 modal('system13','<div id="sysPanel13">'+
 '<header><strong>推演设置</strong><small>'+(room?'联机计时中':g.lab?'试验场':slotLabel(g.s,g.team))+'</small></header>'+
 '<div class="sysRow13"><b>光照</b>'+buttons('weather',weather)+'</div>'+
 '<div class="sysRow13"><b>画质</b>'+buttons('quality',quality)+'</div>'+
 '<div class="sysRow13"><b>声音</b><button id="sysMute13"></button><small>仅更改本机效果</small></div>'+
 (ledger?'<div class="sysLedger13"><div><b>本方兵力</b><small>建制 '+ledger.establishment+' 人 · 含补员最多累计入场 '+ledger.limit+' 人</small></div><div>'+[['在场',ledger.field],['损失',ledger.losses],['待进场',ledger.due],['待分配补员',ledger.reserve]].map(([name,n])=>'<span>'+name+'<b>'+n+'</b></span>').join('')+'</div><small>本段还可进场 '+ledger.admission+' 人。蓝方每损失一人扣一张兵力票。</small></div>':'')+
 '<div class="sysSlot13"><div><b>手动存档</b><small id="manualNote13"></small></div>'+
 '<button id="saveSolo" '+(can?'':'disabled')+'>保存本局</button><button id="readSolo" '+(canLoad()?'':'disabled')+'>读取</button></div>'+
 '<div class="sysSlot13"><div><b>自动存档</b><small id="autoNote13"></small></div><button id="readAuto13" '+(canLoad()?'':'disabled')+'>读取</button></div>'+
 '<p id="sysFeed13" role="status">'+(room?'联机中无法存取单人进度，战场仍会推进。':can?'攻防战每 3 分钟自动保存。两份进度独立保存在当前浏览器。':'当前为回放或试验场，无法存档。')+'</p>'+
 (!g.lab?'<div class="sysRow13"><b>界面</b><button id="sysClassic13">'+(g.hoiMode?.()?'切换微操':'返回指挥台')+'</button>'+(roomsEnabled()&&!room?'<button id="sysRoom13">局域网联机</button>':'')+'</div>':'')+
 '<footer>'+(review&&!room&&!g.lab?'<button id="review13">近景回看　F7</button>':'')+'<button id="sysHelp13">操作指南</button><button id="sysLobby13">'+(room?'房间':'备战大厅')+'</button><button id="back" class="primary">返回推演</button></footer></div>');
 if($('sysClassic13'))$('sysClassic13').onclick=()=>{close();$('hoiModeToggle').click()};
 if($('sysRoom13'))$('sysRoom13').onclick=()=>{close();action('room')};
 const feed=$('sysFeed13'),panel=$('sysPanel13');
 function describe(slot,n){
  const label=$(slot+'Note13');
  const stamp=n?.stamp?new Date(n.stamp).toLocaleString('zh-CN',{hour:'2-digit',minute:'2-digit',month:'numeric',day:'numeric'}):'';
  label.textContent=n?.label?n.label.replace(/^自动 · /,'')+'　'+stamp:'尚未保存'
 }
 describe('manual',meta.manual);describe('auto',meta.auto);
 const refresh=()=>{
  for(const key of ['quality','weather'])for(const b of panel.querySelectorAll('[data-'+key+']')){
   b.setAttribute('aria-pressed',String(g[key]===b.dataset[key]));
   b.onclick=()=>{g[key]=b.dataset[key];refresh()}
  }
  $('sysMute13').textContent=g.muted?'已静音':'已启用';
  $('sysMute13').setAttribute('aria-pressed',String(!g.muted))
 };
 refresh();$('sysMute13').onclick=()=>{action('sound');refresh()};
 $('back').onclick=close;
 if($('review13'))$('review13').onclick=()=>{close();action('echo13')};
 $('sysHelp13').onclick=()=>{close();action('help')};
 $('sysLobby13').onclick=()=>{close();action('lobby')};
 let armed='';
 function arm(name,info){
  if(armed===name)return true;
  armed=name;feed.textContent=info+' 再点一次确认。';return false
 }
 function run(task){
  const list=[...panel.querySelectorAll('button:not(:disabled)')];
  list.forEach(b=>b.disabled=true);
  Promise.resolve().then(task).catch(e=>{feed.textContent='操作失败 · '+e.message}).finally(()=>{armed='';list.forEach(b=>b.disabled=false)})
 }
 if(!meta.auto)$('readAuto13').disabled=true;
 if(!meta.manual)$('readSolo').disabled=true;
 $('saveSolo').onclick=()=>{
  if(gameMeta().manual&&!arm('save','将覆盖上一次手动进度。'))return;
  feed.textContent='正在保存…';
  run(async()=>{
   const ok=await save('manual');
   describe('manual',gameMeta().manual);$('readSolo').disabled=false;feed.textContent=ok?'已保存。下次可在备战大厅继续。':'已写入本机，请在此界面读取。'
  })
 };
 for(const [id,slot] of [['readSolo','manual'],['readAuto13','auto']])$(id).onclick=()=>{
  if(g.s.time>0&&!arm(id,'将离开本局，未保存的进度会丢失。'))return;
  feed.textContent='正在恢复…';run(()=>read(slot))
 }
}
