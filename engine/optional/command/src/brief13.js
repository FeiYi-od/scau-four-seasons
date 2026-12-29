import {stages,stepName} from './breakthrough.js';
import './dialog13.css';

// Everything on the briefing is public match configuration, not an AI
// prediction or a second copy of the player's actual deployments.
export function siegeBrief(s,team){
 const r=s.rules,b=s.battle,long=r.pace==='realism',seat=team?'红方防守':'蓝方进攻';
 const spot=stages.map((ids,i)=>'<li><small>0'+(i+1)+'</small><b>'+stepName[i]+'</b><span>'+ids.map(k=>'ABCDEFGHI'[k]).join('　')+'</span></li>').join('');
 const item=(v,txt)=>'<div><b>'+v+'</b><small>'+txt+'</small></div>';
 const assigned=long?'2,205':'537';
 return '<div id="brief13" data-side="'+team+'">'+
 '<header><div><small>连续攻防　/　西门 → 启林南操场</small><h2>向东突破</h2></div>'+
 '<button id="reverseSide" title="对调进攻方与防守方">'+seat+'　⇄</button></header>'+
 '<div class="pace13"><button id="paceQuick" aria-pressed="'+!long+'">快速 <small>可调速</small></button>'+
 '<button id="paceLong" aria-pressed="'+long+'">拟真 <small>实时 1×</small></button></div>'+
 '<div class="facts13">'+item(assigned+' 人','每方编制')+item((r.sectorTime/60)+' 分钟','每区基础时限')+item(b.capacity+' 票','蓝方初始兵力票')+item(r.holdTime+' 秒','单点稳固时间')+'</div>'+
 '<ol>'+spot+'</ol>'+
 '<p class="briefGoal">'+(team?'守住本区至少一个目标直到超时，或耗尽蓝方兵力票。':'全校都能调兵，依次稳固金圈目标，最后夺取 I。蓝方票数耗尽或任一区超时即失败。')+'</p>'+
 '<p>争夺会暂停稳固，失守会清零。已稳固的点无法夺回。蓝方每损失 1 人扣 1 票，每突破一区补 '+b.bonus+' 票，最多 '+b.capacity+' 票。</p>'+
 '<details><summary>查看梯队与时限</summary><p>'+(long?'双方首批各 135 人，余部分批进场。':'双方分批进场。')+(b.defence?'红方到各区为止累计最多入场 '+b.defence.join(' / ')+' 人。':'')+
 '累计节省时间按 15 秒结转，'+(long?'每区最多 4 分钟。':'第二区最多 3 分钟，第三区起每区最多 '+r.sectorTime/60+' 分钟。')+'常规总时限 '+stages.length*r.sectorTime/60+' 分钟。'+
 (long?'':'终点到时，蓝方仍在圈内有效争夺、推进或稳固，可加时一次，最多 60 秒。连续 3 秒未能维持即结束。')+'</p></details>'+
 '<p class="briefHelp">左键选部队，右键下令。开战后按 O 看实时全校。<kbd>?</kbd> 操作指南</p>'+
 '<footer><button id="allSectors">全线图　O</button><button id="back">手动部署</button><button class="primary" id="siegeGo">协同开战</button></footer></div>'
}
