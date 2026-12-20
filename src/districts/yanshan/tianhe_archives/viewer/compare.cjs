// SPDX-License-Identifier: MIT
// node viewer/compare.cjs path-to-prior-plates.json
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'');
const before=JSON.parse(read(process.argv[2])), after=JSON.parse(read(path.join(__dirname,'plates.json')));
const md=read(path.join(root,'review.md'));
const records=md.split(/\r?\n/).filter(x=>/^\| \d/.test(x)).map(x=>x.split('|').slice(1,5).map(v=>v.trim()));
assert.equal(records.length,100);
records.forEach(([id],i)=>assert.equal(+id,i+1));
const keys=['front','detail','gate','roads','street','aerial','lobby','reading','prelude','gallery','kapok','family','lecture'];
const titles=['南立面','门廊','院门','路网','沿街','鸟瞰','前台','查阅席','抗战展序厅','展柜与吊饰','红棉展','家风展','报告厅'];
const srcs=[...md.matchAll(/\[([^\]]+)\]\((https:[^)]+)\)/g)].map(m=>m.slice(1));
const esc=x=>x.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
let out=`<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>燕山 · 档案馆复核</title><style>
*{box-sizing:border-box}body{background:#f3efe7;color:#292a24;margin:0 auto;padding:24px 4vw 70px;max-width:1680px;font:15px/1.62 "Microsoft YaHei",sans-serif}
h1{font:600 30px/1.25 "SimSun",serif;margin:6px 0}small,strong,a{color:#893622}a{display:inline-block;margin-right:15px}
button,select,input{border:1px solid #bfb7a9;background:transparent;color:inherit;padding:7px 12px;border-radius:5px;font:inherit}button{cursor:pointer}button:hover,button.active{background:#823124;color:#fff}
nav,aside{display:flex;flex-wrap:wrap;gap:7px;padding:14px 0;align-items:center}section{display:grid;grid-template-columns:1fr 1fr;background:#1b1b19;gap:3px}figure{margin:0;display:grid;align-content:center;position:relative}
img{width:100%;height:auto;display:block}figcaption{position:absolute;top:8px;left:8px;color:white;background:#221c18c9;padding:3px 12px}p{color:#686057;margin:8px 0}table{width:100%;border-collapse:collapse;text-align:left}th,td{border-bottom:1px solid #d9d2c4;vertical-align:top;padding:10px 8px}th{background:#e8e1d4;position:sticky;top:0}td:first-child{color:#843324;font-variant-numeric:tabular-nums}td:nth-child(2){white-space:nowrap}tr:hover{background:#fffaf1}input{max-width:190px}
@media(max-width:740px){section{grid-template-columns:1fr}body{font-size:13px;padding:15px}h1{font-size:22px}td,th{padding:6px 3px}}
</style><small>华南农业大学　/　燕山　/　紫薇路 1 号</small><h1>天河区国家档案馆 · 100 项复核</h1>
<p>两侧均为模型渲染。部分镜头重新取景，画幅、亮度和透视有所不同。未取得实测尺寸。</p>
<nav>${titles.map((t,i)=>'<button data-i="'+i+'">'+t+'</button>').join('')}</nav>
<section><figure><figcaption>原版　7eb3d578</figcaption><img alt="原版"></figure><figure><figcaption>本次修订</figcaption><img alt="修订版"></figure></section>
<p>查阅原始资料　${srcs.map(([t,u])=>'<a rel="noopener" target="_blank" href="'+esc(u)+'">'+esc(t)+'</a>').join('')}</p>
<aside><select id="type">${['全部依据','图像','总图','建模','推定'].map(t=>'<option>'+t+'</option>').join('')}</select><button id="all" class="active">全部部位</button><button id="area">当前部位</button><input placeholder="检索编号或关键词"><strong></strong></aside>
<table><thead><tr><th>编号</th><th>依据</th><th>旧版问题</th><th>本次处理</th></tr></thead><tbody>${records.map(row=>'<tr>'+row.map(t=>'<td>'+esc(t)+'</td>').join('')+'</tr>').join('')}</tbody></table>
<script>
const sets=${JSON.stringify([before,after])},keys=${JSON.stringify(keys)},buttons=[...document.querySelectorAll('nav button')],ranges=[[1,15],[16,34],[35,47],[48,57],[1,15],[1,15],[58,61],[62,67],[68,77],[68,89],[90,94],[95,95],[96,100]];
let pos=0,local=false;
const $=s=>document.querySelector(s);
function filter(){let count=0;const t=$('select'),q=$('input').value.trim(),[a,b]=ranges[pos];
for(const tr of document.querySelectorAll('tbody tr')){
 const i=+tr.cells[0].textContent;
 tr.hidden=(local&&(i<a||i>b))||(t.selectedIndex>0&&tr.cells[1].textContent!==t.value)||!tr.textContent.includes(q);
 if(!tr.hidden)count++;
}
$('strong').textContent=count+' 项';$('#all').classList.toggle('active',!local);$('#area').classList.toggle('active',local)}
function show(i){pos=i;buttons.forEach((b,n)=>b.classList.toggle('active',n===i));document.querySelectorAll('img').forEach((im,n)=>im.src='data:image/jpeg;base64,'+sets[n][keys[i]]);filter()}
buttons.forEach((b,n)=>b.onclick=()=>show(n));$('#all').onclick=()=>{local=false;filter()};$('#area').onclick=()=>{local=true;filter()};$('select').onchange=filter;$('input').oninput=filter;show(0)
</script></html>`;
for(const k of keys)assert(before[k]&&after[k]);
fs.writeFileSync(path.join(root,'新旧对照.html'),out);console.log(records.length,'checks',srcs.length,'sources');
