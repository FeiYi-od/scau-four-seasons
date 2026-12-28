import './campaign13.css';
import {$} from './dom.js';
import {chapters,complement} from './organization.js';
import {campaignJournal} from './campaign13Journal.js';
import {choose,linked,muster,phase,chapterCapacity,strength,veterans,honours} from './campaign13State.js';

const journal=campaignJournal();
const replayScreens=new WeakSet();
const watch=['00:17  暴雨','02:46  阵雨','05:32  雨停'];
const travel=[
 '雨声盖过了演习台的点名。值班员阿禾把签到簿往干处挪了挪，在第一页写下「听见就回一声」。耳机里，只有一连报到。',
 {bus:'末班车开进雨棚，二连递来一张带着湿手印的签到纸。阿禾翻开第二页，等一间能让两路人通话的值班室。',
  relay:'第一箱中继灯到了。二连把签到纸贴在灯箱上，生怕淋湿。阿禾翻开第二页，等一间能让两路人通话的值班室。'},
 {bus:'雨停了。三连跟着早班车回到演习台，阿禾借着晨光把三张签到纸摊在一起。还差四座信标，广播就能开播。',
  relay:'三连的备用灯接上了。清晨的广播只试了半句，频道另一头就接了话。阿禾摊开三张签到纸，等四座信标同时亮起。'}
];
const letters=[
 '耳机里响起两声敲击。二连听见了。雨棚下还剩一辆车，车上只能再安排一趟接送。',
 '值班室的灯稳住了。阿禾听见三连报到，抬头看了一眼天色。离早班广播还够再跑一趟。'
];
const endings={
 busbus:'车门打开，三张签到纸随人传回了值班室。最后一个名字念完，阿禾翻到末页，给自己也打了个勾。',
 busrelay:'末班车接回的队员，把备用灯接在广播台上。天亮时，阿禾隔着起雾的玻璃，读完了第一份三连合签的值班记录。',
 relaybus:'昨夜送到的中继灯还亮着。返程车上的人挨个报了到，阿禾把耳机递给司机，让他听完这一声声「在」。',
 relayrelay:'两批器材撑过了整夜。晨光照进来时，阿禾挨个关了中继灯。广播里传来三连的声音，清清楚楚。'
};
const nameFor={bus:'接人归队',relay:'运送器材'};
const stars=(r,i)=>'★'.repeat(1+(strength(r)>=chapterCapacity(i)*.6)+(strength(r)>=chapterCapacity(i)*.85));
const elapsed=seconds=>Math.floor(seconds/60)+'′'+String(seconds%60).padStart(2,'0')+'″';
const endText=book=>endings[book.rows.slice(0,2).map(r=>r.choice).join('')];
const note=volatile=>volatile?'本地存储不可用。进度仅在本页保留，刷新后会丢失。':'本机自动存档，离开演习后从本章开头继续。';
const actionButton=(id,label,primary=false)=>'<button type="button" id="'+id+'"'+(primary?' class="primary"':'')+'>'+label+'</button>';
function returnToLobby(setup){
 // The menu opens above an existing result. Retire its controls first so
 // loading a pending decision cannot leave two identical buttons in the DOM.
 const panel=$('modal');
 panel.hidden=true;panel.replaceChildren();setup()
}
const ordinal=i=>['一','二','三'][i];
function header(title,book){
 const step=book?.rows.length||0;
 return '<div class="c13Mark">五山演习台　/　连续战役 <span>值班记录　'+step+' / 3</span></div>'+
  '<h2>'+title+'</h2><div class="c13Route">'+chapters.map((c,i)=>
   '<div class="'+(i<step?'passed':i===step?'current':'')+'"><span>'+(i<step?'✓':'0'+(i+1))+'</span>'+c.name+'</div>'
  ).join('')+'</div>'
}
function logbook(book){
 return '<div class="c13Log">'+book.rows.map((r,i)=>
  '<div><strong>'+chapters[i].name+' <span>'+stars(r,i)+'</span></strong>'+
  '<span>'+elapsed(r.seconds)+'　'+strength(r)+' 人在场</span>'+
  '<span>'+(r.choice?nameFor[r.choice]:i===2?'交班':'待签字')+(honours[i].earned(r)?' · '+honours[i].name:'')+'</span></div>'
 ).join('')+'</div>'
}
function tally(row,start){
 return '<div class="c13Tally"><span><b>'+strength(row)+' / '+strength(start)+'</b>在场 / 出发</span>'+
  '<span><b>'+Math.max(0,strength(start)-strength(row))+'</b>本章退出</span>'+
  '<span><b>'+veterans(row)+'</b>老练分队</span><span><b>'+row.zones+'</b>稳控据点</span></div>'
}
function options(book){
 const i=book.rows.length-1;
 return '<div class="c13Sign">下一章 · '+chapters[i+1].name+'　<span>签字后即保存并进入下一章</span></div>'+
  '<div class="c13Options">'+['bus','relay'].map(k=>{
   const team=muster(choose(book,k));
   return '<button type="button" id="campaign13'+(k==='bus'?'Bus':'Relay')+'" data-campaign13-choice="'+k+'">'+
    '<b>'+nameFor[k]+'　›</b><span>'+(k==='bus'?'补齐步兵，安排轮训':'各班补回一半缺额，余料折入物资')+'</span>'+
    '<strong>'+strength(team)+' 人出发　工程物资 '+team.supply+'</strong>'+
    '<span>提级 '+team.promoted.length+' 队，老练分队共 '+veterans(team)+' 队</span></button>'
  }).join('')+'</div><div class="c13Fine">车组均补齐。整队退出后资历清零，归队者保留资历。完成额外目标可多提级一队。</div>'
}
function bindOptions(root,book,launch,stale){
 for(const button of root.querySelectorAll('[data-campaign13-choice]'))button.onclick=()=>{
  const config=journal.decide(book,button.dataset.campaign13Choice);
  if(config)launch(config);else stale()
 }
}

export const campaignConfig=()=>journal.start();
export function campaignMenuHTML(){
 const {book,damaged}=journal.read();
 const label=damaged?'检查存档':!book?'启程':phase(book)==='complete'?'已交班':phase(book)==='choice'?'待签字':'继续';
 return '<button type="button" id="campaign13Open"><b>雨夜值班簿</b><span>连续战役 · '+(book?book.rows.length+' / 3':'三章')+'</span><strong>'+label+' ›</strong></button>'
}
export function bindCampaignMenu(box,launch){
 const opener=box.querySelector('#campaign13Open');
 opener.onclick=()=>{
  const dialog=document.createElement('dialog');
  dialog.id='campaign13Desk';dialog.className='campaign13Card';
  dialog.setAttribute('aria-label','雨夜值班簿');
  dialog.onkeydown=e=>e.stopPropagation();
  dialog.onclose=()=>{dialog.remove();if(opener.isConnected)opener.focus({preventScroll:true})};
  box.append(dialog);
  function render(confirm=null,message=''){
   const snapshot=confirm||journal.read(),{book,damaged,volatile}=snapshot;
   const status=book?phase(book):'ready';
   let content;
   if(confirm)content='<p>重新从第一章开始会替换本次值班簿，包括已完成的章节和整补选择。独立章节成绩会保留。</p>';
   else if(damaged)content='<p>值班簿无法读取。可以重新开始，或返回备战进入独立章节。</p>';
   else if(status==='complete')content='<p>'+endText(book)+'</p>'+logbook(book);
   else if(status==='choice')content=logbook(book)+'<p>'+letters[book.rows.length-1]+'</p>'+options(book);
   else{
    const i=book?.rows.length||0;
    content=(i?logbook(book):'<p>一夜，三次点名。接通信号、搭起值班室，赶在清晨让三个连同时报到。每次交班都由你安排唯一的一趟车。</p>')+
     '<div class="c13Task"><b>'+watch[i]+'　'+chapters[i].name+'</b><p>'+chapters[i].goal+'　·　'+(book?strength(muster(book)):138)+' 人出发</p></div>'+
     '<p>分队资历和退出人数随章结转。通过一章后再选整补方案，失败可按原编制重试。独立章节成绩另计。</p>'
   }
   dialog.innerHTML=header(confirm?'重新值班？':status==='complete'?'清晨交班':'雨夜值班簿',book)+
    (message?'<p role="alert">'+message+'</p>':'')+content+
    (!damaged&&!confirm?'<div class="c13Fine">'+note(volatile)+'</div>':'')+
    '<div class="c13Btns">'+(confirm?actionButton('campaign13Confirm','替换并开新局',true):
     (!damaged&&status==='ready'?actionButton('campaign13Resume',!book?'开始值班':'继续第'+ordinal(book.rows.length)+'章',true):'')+
     (book||damaged?actionButton('campaign13Reset','重新开始'):'') )+
    actionButton('campaign13Back',confirm?'取消':'返回备战')+'</div>';
   const stale=()=>render(null,'进度已在别处更新，请按最新记录继续。');
   const start=config=>{if(!config)return stale();dialog.close();launch(config)};
   const on=(id,fn)=>{const button=dialog.querySelector('#'+id);if(button)button.onclick=fn};
   on('campaign13Resume',()=>start(campaignConfig()));
   on('campaign13Confirm',()=>start(journal.restart(snapshot)));
   on('campaign13Reset',()=>render(snapshot));
   on('campaign13Back',()=>confirm?render():dialog.close());
   if(!confirm&&status==='choice')bindOptions(dialog,book,start,stale);
   dialog.scrollTop=0;
   if(dialog.open)dialog.querySelector(confirm?'#campaign13Back':'button')?.focus({preventScroll:true})
  }
  render();dialog.showModal()
 }
}

export function campaignBrief(config,s,{modal,close,setup,action}){
 if(!linked(config,s.rules))return false;
 const book=config.campaign13,i=book.rows.length,c=chapters[i],last=book.rows.at(-1);
 const start=muster(book),short=start.groups.map(([n],j)=>n<complement(j)?
  '蓝'+String(j+1).padStart(2,'0')+' '+n+'/'+complement(j)+' 人':'').filter(Boolean);
 const roster=start.groups.map(([n,v],j)=>
  n&&v?'蓝'+String(j+1).padStart(2,'0')+' '+('★'.repeat(v)):'').filter(Boolean);
 const carry=last?'<details><summary>上章 · '+nameFor[last.choice]+'　'+veterans(start)+' 支老练分队　工程物资 '+start.supply+'</summary>'+
  '<p>上章在场 '+strength(last)+' 人。'+(last.choice==='bus'?'班组已补齐。':'各步兵班已补回一半缺额，单数向上取整。')+
  '本次提级 '+start.promoted.length+' 队。'+(roster.length?'老练分队视野更广。':'')+'</p>'+
  (short.length?'<div class="c13Fine">缺员班组　'+short.join('　')+'</div>':'')+
  (roster.length?'<div class="c13Fine">老练分队　'+roster.join('　')+'</div>':'')+'</details>':'';
 modal('story','<div class="campaign13Card">'+header('雨夜值班簿 · '+c.name,book)+
  '<p><time>'+watch[i]+'</time>　'+(last?travel[i][last.choice]:travel[0])+'</p>'+carry+
  '<div class="c13Task"><b>'+c.goal+'</b><p>时限 '+c.limit/60+' 分钟　·　'+strength(start)+' 人出发　·　少于 '+Math.ceil(chapterCapacity(i)*.35)+' 人判负</p>'+
  '<p>'+c.tip+'</p><div class="c13Fine">额外记录「'+honours[i].name+'」　'+honours[i].goal+(i<2?'，下章多提级一队。':'。')+'</div></div>'+
  '<div class="c13Fine">'+note(journal.read().volatile)+'</div><div class="c13Btns">'+
  actionButton('storyGo','展开开战',true)+actionButton('back','自行部署')+actionButton('storyHome','返回备战')+'</div></div>');
 $('storyGo').onclick=()=>{close();action('front');action('pause')};
 $('back').onclick=close;$('storyHome').onclick=()=>{close();returnToLobby(setup)};
 return true
}

export function campaignEnd(config,s,{modal,setup,reset,report,startReplay,exportReplay,wasReplay}){
 if(!linked(config,s.rules))return false;
 if(wasReplay)replayScreens.add(s);
 const outcome=journal.settle(config,s,replayScreens.has(s));
 if(!outcome)return false;
 const {book,row,won,replay,active,volatile,valid}=outcome;
 const i=config.campaign13.rows.length,c=chapters[i],finished=won&&phase(book)==='complete';
 const award=honours[i].earned(row);
 const title=replay?'回放结束 · '+c.name:won?(finished?'清晨交班':c.name+'　'+stars(row,i)):'信号中断 · '+c.name;
 const decision=won&&active&&!finished;
 const caption=replay?'录像只读，值班簿未改动。':!valid?'章末记录不完整，保留原进度。':
  !active?'进度已变更，本局未覆盖值班簿。':volatile?note(true):
  !won?'已保留本章出发编制。':finished?'三章成绩已记入本机值班簿。':'本章已存档，也可回到备战稍后再签字。';
 const msg=won?finished?endText(book):letters[i]:c.goal+'。'+c.tip;
 modal('end','<div class="campaign13Card">'+header(title,book)+'<p>'+msg+'</p>'+
  tally(row,muster(config.campaign13))+
  '<div class="c13Fine">'+elapsed(row.seconds)+'　'+(won?(award?'已记录':'未达成')+'「'+honours[i].name+'」':s.reason)+'</div>'+
  (decision?options(book):finished?logbook(book):'')+'<div class="c13Fine" role="status" id="campaign13Status">'+caption+'</div>'+
  '<div class="c13Btns">'+(!won&&active?actionButton('again','重试本章',true):'')+
  actionButton('configure','返回备战',!decision&&(won||!active))+actionButton('replayBtn','回放本局')+actionButton('exportReplay','导出录像')+'</div>'+
  '<details><summary>本章演习复盘</summary>'+report(s,0)+'</details></div>');
 if(decision)bindOptions($('modal'),book,reset,()=>{
  $('campaign13Status').textContent='进度已在别处更新，请返回备战查看值班簿。';
  for(const b of $('modal').querySelectorAll('[data-campaign13-choice]'))b.disabled=true
 });
 if(!won&&active)$('again').onclick=()=>reset(config);
 $('configure').onclick=()=>returnToLobby(setup);$('replayBtn').onclick=startReplay;$('exportReplay').onclick=exportReplay;
 return true
}
