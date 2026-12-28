// SPDX-License-Identifier: MIT
import {ico} from '../ui/icons'
import {studentButton,studentPage} from './student'
import {btn,gameOption,row} from './labels'

export type Page='student'|'home'|'join'|'public'|'connection'|'dial'|'room'|'crew'|'games'|'rules'|'bird'|'ball'|'share'|'manage'|'leave'
const title=(text:string)=>'<h2>'+text+'</h2>'
const field=(id:string,label:string,max:number,hint:string)=>'<label for="wl-'+id+'">'+label+'</label>'+
  '<input id="wl-'+id+'" placeholder="'+hint+'" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="'+max+'">'
export const headings:Partial<Record<Page,string>>={
  home:'五山同行',room:'我的房间',games:'一起玩',join:'加入好友房',public:'公共大厅',
  share:'邀请朋友',crew:'同伴',manage:'房间管理',bird:'羽毛球',ball:'五人制足球'
}
const pages:Record<Page,string>={
  student:studentPage,
  home:'<div class="wl-nav wl-prints">'+gameOption('create','open','创建好友房','最多 6 人')+
    gameOption('enter','join','加入好友房','粘贴邀请')+gameOption('public','hall','公共大厅','找人一起玩')+'</div>',
  join:'<div class="wl-form"><div id="wl-received"></div><div id="wl-manual">'+field('code','邀请链接或邀请码',768,'粘贴邀请链接或邀请码')+'</div>'+
    '<p id="wl-join-tip"></p>'+btn('join','加入房间'+ico('next'),'wl-primary')+'</div>',
  public:'<div id="wl-hall-tools" class="wl-meta">'+
    '<button type="button" class="wl-text" data-wl="filters" aria-controls="wl-filters" aria-expanded="false"></button>'+
    btn('refresh','<span id="wl-total" role="status"></span>'+ico('right'),'wl-text','刷新房间')+'</div>'+
    '<div id="wl-filters" role="group" aria-label="按活动筛选" hidden></div>'+
    '<div id="wl-halls"></div><div id="wl-making"></div>',
  connection:title('房间服务')+
    '<div id="wl-start" class="wl-form" hidden></div><div id="wl-manual-service" class="wl-form">'+field('address','服务地址',260,'ws:// 或 wss://')+
    '<div class="wl-row">'+btn('reset-address','恢复默认','wl-text')+btn('save-address','使用此地址'+ico('check'),'wl-primary')+'</div>'+
    '<div id="wl-instructions"></div></div>',
  dial:'<div class="wl-pending" role="status">'+ico('radio')+title('正在连接')+
    '<p>等待房间回应…</p>'+btn('stop','取消连接','wl-secondary')+'</div>',
  room:'<div id="wl-session"></div><section id="wl-bulletin" hidden aria-label="本局"></section>'+
    '<div id="wl-direct" hidden></div><div class="wl-nav wl-prints" id="wl-room-options">'+
    gameOption('share','invite','邀请朋友','发送邀请')+gameOption('games','play','一起玩','选择玩法')+gameOption('crew','crew','同伴','1 人')+'</div>',
  crew:'<div id="wl-friends"></div>'+
    '<div class="wl-nav">'+row('wave','hand','招手')+row('alerts','bell','邀请提醒','开启')+'</div>',
  games:'<div class="wl-nav"><div id="wl-outings" class="wl-prints" hidden></div>'+
    '<div id="wl-campus" class="wl-prints">'+gameOption('court-bird','bird','羽毛球','综合体育馆')+
    gameOption('court-ball','ball','五人制足球','六一运动场')+gameOption('info-chairs','chairs','抢板凳','北篮球场')+'<div id="wl-errand"></div></div>'+
    '<div id="wl-cup" class="wl-prints" hidden>'+gameOption('info-kart','kart','五山方程式','东区 · 3 圈')+
    gameOption('info-vault','vault','六一跨栏','六一 · 2 圈')+gameOption('info-duo','duo','五山两项','赛车 ＋ 跨栏')+'</div>'+
    '<div id="wl-dining" class="wl-prints" hidden>'+gameOption('info-milk','milk','送华农酸奶','酸奶文化馆')+
    gameOption('info-cook','cook','西园开饭','西园正门')+'</div></div>',
  rules:'<section id="wl-brief" aria-label="玩法"></section>',
  bird:'<div class="wl-nav">'+row('bird','person','单打','1 对 1')+row('doubles','friends','双打','缺人可补位')+row('spar','target','陪练','和阿澄练球')+'</div>',
  ball:'<div class="wl-nav">'+row('pair','friends','同队')+row('duel','ball','对阵')+row('drill','target','练习','单人')+'</div>',
  share:'<div id="wl-share-view"><div id="wl-qr" role="img" aria-label="好友房邀请二维码"></div><div class="wl-form">'+
    '<strong id="wl-share-name"></strong><p id="wl-share-help"></p>'+
    '<div id="wl-local" hidden>'+btn('second',ico('desktop')+'另开窗口加入','wl-primary')+'</div>'+
    btn('copy',ico('copy')+'复制邀请','wl-primary')+
    '<input id="wl-copy" aria-label="长按复制邀请" autocapitalize="off" readonly hidden>'+
    '</div></div>',
  manage:'<div id="wl-controls"></div>',
  leave:title('退出房间？')+'<p id="wl-depart"></p><div class="wl-row wl-actions">'+
    btn('stay','留下','wl-primary')+btn('exit-room','确认退出','wl-secondary')+'</div>'
}

function menu(){
 const all=Object.entries(pages).map(([k,v])=>'<div class="wl-page" data-sheet="'+k+'" hidden>'+v+'</div>').join('')
 return '<div id="wl-glass" hidden><section id="wl-panel" role="dialog" aria-modal="true" aria-label="五山同行">'+
   '<div class="wl-shade"></div>'+
   '<header class="wl-head">'+
    '<span id="wl-state" role="status"></span>'+studentButton+btn('leave',ico('leave')+'退出房间','wl-text')+'</header>'+
   '<div class="wl-games-head"><h2 id="wl-title"></h2>'+btn('room-info',ico('friends')+'房间','wl-text','打开房间，邀请和管理同伴')+
    '<div id="wl-shelves" role="group" aria-label="一起玩，切换类别" hidden>'+
    btn('shelf-party','派对')+btn('shelf-campus','校园')+btn('shelf-cup','竞速')+btn('shelf-dining','饭点')+'</div></div>'+
   '<div id="wl-content">'+all+'</div>'+
   '<footer class="wl-foot"><div class="wl-key-guide" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> 选择</span><span><kbd id="wl-key-ok">Enter</kbd> 确认</span></div>'+
    btn('back','<kbd id="wl-key-back">Esc</kbd>'+ico('back')+'<span>返回</span>','wl-back wl-text')+'</footer>'+
   '<div id="wl-error" role="status" aria-live="polite" hidden></div></section></div>'
}

export function buildDom(){
 const root=document.createElement('div')
 root.id='wushan-link'
 root.innerHTML=
   '<div id="wl-hike" hidden><div id="wl-strip"></div><div id="wl-points"></div></div>'+
   '<div id="wl-say" hidden role="status" aria-live="polite"></div>'+
   '<div id="wl-match" hidden>'+
     '<div id="wl-score"></div><div id="wl-call"><span id="wl-cue" aria-live="polite"></span><button type="button" data-wl="guide" aria-controls="wl-help"></button></div><canvas id="wl-pitch" width="228" height="338" hidden></canvas>'+
     '<div id="wl-timing" role="meter" aria-label="射门力度" hidden></div><div id="wl-help" hidden></div>'+
     '<div id="wl-move" class="game-stick"><i></i></div><div id="wl-shots" class="game-actions"></div>'+
     '<div id="wl-exit"></div><div id="wl-result" hidden></div><section id="wl-speed"></section></div>'+menu()
 document.body.appendChild(root)
 return root
}
