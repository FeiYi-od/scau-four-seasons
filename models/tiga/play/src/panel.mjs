// UI and isolated prop turntable, no remote dependencies.
import {soundSpeed} from './forms.mjs'
import {moves} from './skillList.mjs'
export function panel(T,lens,cmd){
 const host=document.createElement('div')
 document.body.appendChild(host)
 document.title='五山 · 六一运动场 | 迪迦'
 const root=host.attachShadow({mode:'open'})
 root.innerHTML=`<style>
 *{box-sizing:border-box} :host{--a:#ffdd8b;--g:#86edce;--bg:rgba(10,32,33,.9);position:fixed;inset:0;z-index:99;display:block;pointer-events:none;user-select:none;font:500 14px/1.42 "Microsoft YaHei UI","PingFang SC",sans-serif;color:#fffcf3}
 .pane,button{background:var(--bg);backdrop-filter:blur(14px);border:1px solid #f5f2c627;border-radius:14px;box-shadow:0 6px 24px #051b2321}
 button{font:inherit;color:inherit;cursor:pointer;pointer-events:auto;padding:11px 16px;display:flex;align-items:center;gap:10px}
 button:hover{background:#1d504a}button:active{transform:translateY(1px)} button:focus-visible{outline:2px solid var(--a)}
 header,.tool,.status,.btns,#bottom,#glass .bar{display:flex;align-items:center;gap:10px}
 header{position:absolute;left:24px;top:23px;padding:12px 18px;gap:15px}
 .brand{font:700 20px/1.35 "SimSun",serif;letter-spacing:.09em}
 small{font:600 10px/1.6 Consolas,monospace;letter-spacing:.1em;color:#b0cac4;display:block}
 .tool{position:absolute;top:23px;right:24px} .tool button{height:48px;font-weight:600}
 svg{display:block}.mark{color:var(--a)}
 .status{position:absolute;left:24px;bottom:26px;align-items:start;flex-direction:column;padding:16px 19px;gap:8px;min-width:216px}
 #mode{color:var(--g);font-weight:700;font-size:13px}.dat{display:flex;gap:19px;width:100%;border-top:1px solid #ffffff26;padding-top:10px}
 .dat label{font-size:12px;color:#b5d1c9}.dat b{display:block;font:600 21px/1.4 Consolas,monospace;color:white}.dat em{font:normal 11px Arial;color:#d0dcce}
 #bottom{flex-direction:column;position:absolute;bottom:26px;left:50%;transform:translateX(-50%);white-space:nowrap}
 .btns{padding:10px 15px;border-radius:12px;gap:15px;font-size:13px}
 kbd{border:1px solid #e2faf232;background:#d5fffc1f;border-radius:5px;padding:3px 6px;font:600 12px/1.5 Consolas,monospace;color:#fff}
 .action{color:#122724;background:var(--a);font-weight:700;padding:10px 21px;border-radius:30px;font-size:16px}
 .action:hover{background:#ffedbf}.action kbd{color:#fdecc7;background:#133730;border:0;padding:2px 7px}
 #msg{font-size:14px;color:white;border-radius:8px;padding:8px 14px;max-width:70vw;white-space:normal}
 #meter{width:100%;background:#ffffff19;border-radius:5px;overflow:hidden}
 #meter i{height:4px;background:var(--a);display:block;width:0}
 #bottom .btns span{display:flex;align-items:center;gap:7px}
 #glass{pointer-events:auto;position:absolute;inset:0;background:radial-gradient(ellipse at 50% 52%,#244951 0%,#142b34 39%,#07191f 84%);overflow:hidden}
 #glass canvas{position:absolute;inset:0;width:100%;height:100%;cursor:grab;touch-action:none}
 #glass h1{margin:6px 0 14px;font:600 clamp(28px,4vw,62px)/1.2 SimSun,serif;letter-spacing:.16em}
 .legend{position:absolute;top:10%;left:7%;pointer-events:none}.legend b{font:500 14px/1.8 Consolas,monospace;color:var(--g)}
 .legend p{border-top:1px solid #84b0b656;padding-top:17px;line-height:2;color:#cde0de;font-size:14px}
 #glass .bar{position:absolute;left:50%;bottom:5%;transform:translateX(-50%);white-space:nowrap}
 #glass .close{position:absolute;right:4%;top:5%}
 .forms{display:flex;gap:5px}
 .forms button{font-size:13px;gap:5px;border-radius:7px;padding:6px 8px;background:#d5fffc0c;backdrop-filter:none}
 .forms button:hover{background:#20635b}
 .forms button[aria-pressed=true],#views button[aria-pressed=true]{color:#062a28;background:var(--g)}
 .forms button[aria-pressed=true] kbd{background:#123e38;color:#fff}
 #views{display:flex;align-items:center;gap:2px;padding:5px;pointer-events:auto}
 #views button{display:block;border-radius:9px;padding:7px 11px;height:36px;background:transparent;border:none;box-shadow:none;backdrop-filter:none}
 #views kbd{margin:0 6px}
 [hidden]{display:none!important}
 @media(max-width:1160px){.status{top:104px;bottom:auto;left:17px;min-width:auto;gap:4px;padding:10px}.dat b{font-size:16px}.dat{gap:11px}header{left:16px;top:16px;padding:9px 12px}.tool{right:16px;top:16px}.btns{gap:8px}}
 @media(max-width:690px){.btns,.tool kbd,.legend p,header small{display:none}.tool{gap:5px}.tool button{font-size:12px;padding:8px;height:39px}header{font-size:11px;gap:6px;padding:6px}.brand{font-size:14px}header svg{width:23px}.status{top:72px}.dat{flex-direction:column;gap:6px}.legend{left:4%;top:4%}.legend small{font-size:9px}#glass .bar{bottom:2%}}
 @media(max-width:900px){.tool{gap:6px}.tool button{font-size:12px;padding:7px 9px}.forms kbd{display:none}#views button{padding:5px 7px}.status{font-size:11px}.forms button{font-size:11px}}
 @media(max-width:740px){.tool kbd{display:none}}
 @media(max-width:620px){header{display:none}.tool{left:8px;right:8px;justify-content:center}.status{display:none}.status:has(.forms:not([hidden])){display:block;top:64px;left:50%;transform:translateX(-50%);padding:5px}.status:has(.forms:not([hidden]))>:not(.forms){display:none}}
 @media(max-width:370px){.tool button{font-size:11px;padding:5px}.tool svg{display:none}#views button{padding:4px}}
 #charge{width:100%;display:flex;gap:8px;align-items:center;font-size:12px;color:var(--g);white-space:nowrap}
 #charge[data-low=true]{color:#ff8d82}
 #charge strong{font:700 15px/1.4 Consolas,monospace;min-width:5ch;text-align:right}
 #charge .track{flex:1;min-width:44px;height:6px;background:#cce5e124;overflow:hidden;border-radius:5px}
 #charge i{display:block;width:100%;height:100%;background:currentColor;transform-origin:left;border-radius:5px}
 button:disabled{opacity:.53;cursor:default}
 #others{display:flex;gap:5px}
 #others button{font-size:13px;padding:8px 11px;border-radius:22px;gap:6px}
 @media(max-width:760px){#others button{font-size:11px;padding:6px 8px}}
 #actions{display:flex;align-items:center;gap:8px}
 #beam{border-radius:26px;padding:10px 17px;background:#11363e;border-color:#81d4f3;color:#d0f4ff;font-weight:600}
 #beam:not(:disabled):hover{background:#175362}
 #beam:disabled{opacity:1}
 @media(max-width:550px){#actions button{font-size:13px;padding:8px 10px;gap:5px}}
 #gameUI[data-empty=true] #mode{color:#ffb6a6}
 #gameUI[data-empty=true] .btns{display:none}
 #byline{font:500 10px/1.6 "Microsoft YaHei UI",sans-serif;letter-spacing:.04em}
 @media(max-height:540px) and (min-width:751px){.status{bottom:12px;left:12px;top:auto;padding:8px;gap:5px}.status #byline,.status .dat,.status #meter,.btns{display:none}}
 @media(max-width:750px){
   #gameUI[data-giant=true] header{display:none}
   #gameUI[data-giant=true] .tool{top:8px;left:6px;right:6px;justify-content:center;gap:4px;flex-wrap:wrap}
   #gameUI[data-giant=true] .tool button{flex:none;font-size:12px;padding:5px 7px;gap:4px;height:36px;white-space:nowrap}
   #gameUI[data-giant=true] #views{padding:3px}
   #gameUI[data-giant=true] #views button{height:28px;padding:4px 6px}
   #gameUI[data-giant=true] .tool kbd,#gameUI[data-giant=true] .tool svg{display:none}
   #gameUI[data-giant=true] .status{top:52px;left:50%;bottom:auto;transform:translateX(-50%);padding:6px 8px;gap:5px;display:grid;grid-template-columns:minmax(0,1fr) auto;width:min(96vw,398px);min-width:0;align-items:center}
   #gameUI[data-giant=true] .status>:not(.forms,#charge){display:none}
   #gameUI[data-giant=true] .status .forms,#gameUI[data-giant=true] .status #charge{display:flex;gap:4px}
   #gameUI[data-giant=true] .status .forms button{font-size:11px;white-space:nowrap;gap:2px;padding:6px 4px;justify-content:center;flex:1}

   #gameUI[data-giant=true] #charge{grid-column:1 / -1;grid-row:1}
   #gameUI[data-giant=true] #charge .track{margin:0 4px;height:4px}
   #gameUI[data-giant=true] .btns{display:none}
   #bottom{bottom:15px}
 }
 @media(max-width:350px){
   #gameUI[data-giant=true] .tool button,#gameUI[data-giant=true] #views button{font-size:11px;padding:4px}
   #gameUI[data-giant=true] .status .forms button{font-size:10px;padding:6px 3px}
 }
 #sight{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:19px;height:19px;border:1px solid #edfffaec;border-radius:50%;filter:drop-shadow(0 1px 2px #00131f)}
 #sight:after{content:"";position:absolute;top:50%;left:50%;width:4px;height:4px;background:white;transform:translate(-50%,-50%);border-radius:50%;box-shadow:0 0 3px #072526}
 #sight[data-fire=true]{border-color:#ffc966;box-shadow:0 0 7px #ffcb57ac}
 #impactDistance{color:var(--a);font-weight:700;font-size:12px}
 #stats{font-size:11px;color:#bddbd3;font-variant-numeric:tabular-nums}
 #others{max-width:97vw;flex-wrap:wrap;justify-content:center}
 #actions [data-act=flight],#actions [data-act=jump],#actions [data-act=leap],#actions [data-act=drop]{padding:9px 14px;gap:6px;border-radius:24px}
 #gameUI[data-giant=true] .btns{font-size:12px;gap:11px}
 @media(min-width:1161px) and (max-width:1300px){.status{left:12px;padding:12px}.btns{padding:8px}}
 @media(max-width:700px){#actions,#others{width:96vw;max-width:96vw;flex-wrap:wrap;justify-content:center;gap:5px}#others kbd,#actions kbd{display:none}#others button{padding:7px}#actions button{font-size:12px!important;padding:7px!important}}
 #others{max-width:96vw;justify-content:center;flex-wrap:wrap}
 #others button{font-size:12px;padding:7px 10px}
 #others button:nth-child(-n+3){border-color:#96eac864}
 #others button kbd{color:#f1ce84}
 @media(max-width:1080px){#others{display:grid;grid-template-columns:repeat(5,1fr)}#others button{justify-content:center;white-space:nowrap;padding:6px}}
 @media(max-width:700px){#others{width:96vw;gap:3px}#others button{padding:7px 0;font-size:clamp(9px,2.9vw,12px);letter-spacing:0;border-radius:10px}}
 @media(max-height:500px){#others{display:flex;gap:3px}#others button{padding:4px 7px;font-size:11px}#others kbd{display:none}}
 @media(min-width:1161px) and (max-width:1680px){.status{top:105px;bottom:auto;padding:13px;min-width:0}}
 @media(max-width:750px){#gameUI[data-giant=true] .status .forms{grid-column:1/-1}}
 @media(min-width:1081px){#bottom{width:98vw}#others{flex-wrap:nowrap}#others button{padding:6px 9px}}
 @media(min-width:1580px){#gameUI[data-giant=true] .status{top:105px;bottom:auto}}
 @media(max-width:1080px) and (min-width:701px){#bottom{width:96vw}}
 @media(max-width:750px){#beam span{max-width:34vw;white-space:normal}}
 </style>
 <div id="gameUI"><div id="sight" hidden></div><header class="pane"><svg width="38" height="42" viewBox="0 0 40 44" fill="none" stroke="#ffdc8e" stroke-width="1.6" stroke-linejoin="round"><path d="M20 2 37 12V32L20 42 3 32V12Z M20 8 23 21 20 29 17 21Z M8 15 13 29 20 34 27 29 32 15 24 24 M8 15 16 24"/></svg><div><small>WUSHAN　/　01</small><div class="brand">六一运动场</div></div></header>
 <div class="tool"><button data-act="inspect"><svg class="mark" width="19" height="21" viewBox="0 0 19 21" stroke="currentColor" stroke-width="1.5" fill="none"><path d="M9 1 17 5V15L9 19 1 15V5Z M1 5 9 10 17 5 M9 10V19"/></svg>神光棒 <kbd>Q</kbd></button><button data-act="camera" id="camera">环视</button><div id="views" class="pane" hidden><button data-act="first">第一人称</button><button data-act="third">第三人称</button><kbd>Tab</kbd></div></div>
 <div class="status pane"><div id="mode">步行</div><div class="forms" hidden><button data-act="multi"><kbd>Z</kbd>复合型</button><button data-act="sky"><kbd>X</kbd>空中型</button><button data-act="power"><kbd>B</kbd>强力型</button></div><div id="charge" hidden><span>剩余能量</span><div class="track" role="meter" aria-label="剩余能量秒数" aria-valuemin="0" aria-valuemax="180"><i></i></div><strong>180 s</strong></div><div class="dat"><label>高度<b><span id="height"></span> <em>m</em></b></label><label>速度<b><span id="speed"></span> <em id="unit">m/s</em></b></label><label>离地<b><span id="air"></span> <em>m</em></b></label></div><div id="stats" hidden></div><div id="impactDistance" hidden></div><div id="meter"><i></i></div><small id="byline">按用户提供的图片重建网格<br>比例参考 · Extrazhang　CC BY-NC 4.0</small></div>
 <div id="bottom"><div id="msg" class="pane" hidden></div><div id="others" hidden><button data-act="punch" aria-keyshortcuts="J"><kbd>J</kbd>直拳</button><button data-act="kick" aria-keyshortcuts="K"><kbd>K</kbd>前踢</button><button data-act="shield" aria-keyshortcuts="L"><kbd>L</kbd>护盾</button><button data-act="slash" aria-keyshortcuts="1"><kbd>1</kbd>手掌光箭</button><button data-act="flash" aria-keyshortcuts="2"><kbd>2</kbd>计时器闪光</button><button data-act="cutter" aria-keyshortcuts="3"><kbd>3</kbd>迪迦切割</button><button data-act="freeze" aria-keyshortcuts="4"><kbd>4</kbd>冷冻光线</button><button data-act="dart" aria-keyshortcuts="5"><kbd>5</kbd>连射光弹</button><button data-act="cyclone" aria-keyshortcuts="6"><kbd>6</kbd>定身光波</button><button data-act="burst" aria-keyshortcuts="7"><kbd>7</kbd>闪耀爆裂</button></div><div id="actions"><button data-act="flight" hidden><kbd>T</kbd><span></span></button><button data-act="jump" hidden><kbd>空格</kbd><span></span></button><button data-act="leap" hidden><kbd>Shift+空格</kbd><span></span></button><button data-act="drop" hidden><kbd>C</kbd>快速落地</button><button id="beam" data-act="beam" aria-keyshortcuts="V" hidden><kbd>V</kbd><span>哉佩利敖光线</span></button><button class="action" data-act="interact"></button></div>
 <div class="btns pane"><span><kbd>WASD</kbd>移动</span><span><kbd>Shift</kbd><span id="fast">加速</span></span><span id="jump"></span><span id="aim">拖动环视</span><span>滚轮缩放</span><span><kbd>M</kbd><span id="soundStatus">静音</span></span><span><kbd>H</kbd>隐藏</span></div></div></div>
 <div id="glass" hidden><div class="legend"><small>01　 /　SPARK LENS</small><h1>神光棒</h1><b>210 × 68 × 50 mm</b><p>闭合尺寸　·　1 : 1<br>拖动旋转　滚轮调焦</p></div>
 <div class="bar"><button data-act="wing" class="action">展开双翼</button><button data-act="light">点亮透镜</button><button data-act="spin">暂停旋转</button></div><button class="close" data-act="inspect">返回校园　×</button></div>`
 const $=s=>root.querySelector(s)
 const glass=$('#glass'),ui=$('#gameUI'),isOpen=()=>!glass.hidden
 let render,cam,scene,twist,raising=0,shine=0,wing=0,light=0,spin=true,dist=.357
 function setup(){
   render=new T.WebGLRenderer({antialias:true,alpha:true})
   render.setPixelRatio(Math.min(2,window.devicePixelRatio||1))
   glass.prepend(render.domElement)
   cam=new T.PerspectiveCamera(43,1,.001,4)
   scene=new T.Scene()
   twist=new T.Group();scene.add(twist)
   const hero=lens.root
   hero.position.y=-.105;twist.add(hero)
   twist.rotation.set(-.09,.32,-.165,'YXZ')
   scene.add(new T.HemisphereLight(0xe5f5ff,0xb9a893,1.56))
   for(const [c,k,x,y,z] of [[0xffefcd,2.65,-2,4,3],[0xc9f7ff,1.66,3,-1,3],[0xffe8b9,3.9,2,2,-3],[0x9ccfff,2.8,-3,-1,-2]]){
     const l=new T.DirectionalLight(c,k);l.position.set(x,y,z);scene.add(l)
   }
   const sz=()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();render.setSize(innerWidth,innerHeight,false)}
   sz();addEventListener('resize',sz)
   const c=render.domElement
   c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);spin=false;$('[data-act=spin]').textContent='自动旋转'}
   c.onpointermove=e=>{if(c.hasPointerCapture(e.pointerId)){twist.rotation.y+=e.movementX*.013;twist.rotation.x=Math.max(-1.5,Math.min(1.5,twist.rotation.x+e.movementY*.009))}}
   c.onwheel=e=>{dist=Math.max(.118,Math.min(.69,dist*Math.exp(e.deltaY*.00088)))}
 }
 function open(){
   glass.hidden=!glass.hidden
   if(!glass.hidden&&!render)setup()
 }
 const trigger=$('#beam')
 trigger.style.touchAction='none'
 trigger.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0||trigger.disabled)return
   trigger.setPointerCapture(e.pointerId)
   cmd('beamHold')
 }
 trigger.onpointerup=trigger.onpointercancel=trigger.onlostpointercapture=e=>{
   if(e.isPrimary)cmd('beamRelease')
 }
 trigger.oncontextmenu=e=>e.preventDefault()
 root.querySelectorAll('button').forEach(el=>el.onclick=e=>{
   const action=el.dataset.act
   // Mouse/touch began at pointerdown. Keyboard and assistive clicks still tap.
   if(action==='beam'&&e.detail){el.blur();return}
   if(action==='wing'){raising=1-raising;cmd(raising?'wing':'close');el.textContent=raising?'收起双翼':'展开双翼'}
   else if(action==='light'){shine=1-shine;if(shine)cmd('light');el.textContent=shine?'关闭发光':'点亮透镜'}
   else if(action==='spin'){spin=!spin;el.textContent=spin?'暂停旋转':'自动旋转'}
   else cmd(action==='flight'?'airControl':action)
   el.blur()
 })
 function display(dt){
   if(!isOpen())return
   if(spin)twist.rotation.y+=dt*.38
   wing+=(raising-wing)*(1-Math.exp(-dt*8));light+=(shine-light)*(1-Math.exp(-dt*15))
   lens.pose(wing,light)
   cam.position.z=dist*Math.max(1,.73/cam.aspect);render.render(scene,cam)
 }
 let previous=''
 function paint(info){
   const {form,formName,shifting,giant,busy,held,close,air,speed,height,msg,eye}=info
   const {seconds=180}=info
   const left=Math.max(0,Math.min(180,Math.ceil(seconds)))
   const empty=!!info.empty||(giant&&left===0),low=left<=30
   const t=info.beamTime
   const ability=info.skillKind||form
   const special=moves[ability]?.name||'哉佩利敖光线'
   const launch=moves[ability]?.launch??(ability==='shield'?.33:.60)
   const stage=info.skillKind?info.skillPhase<launch?'聚能':info.skillPhase<.82?'释放':'收势':t<0?'':t<1.4?'聚能':t<2.8?'发射':'收势'
   const {melee,stats,flying,airborne,autoLand,dive,jumpStage,running}=info
   const key=[info.canLift,info.bigJump,info.overdrive,info.edgeBrake,ability,melee,flying,airborne,autoLand,dive,jumpStage,running,stage,info.reverting,info.mute,form,shifting,giant,busy,held,close,msg,eye,empty,low].join()
   if(key!==previous){
     previous=key
     ui.dataset.giant=String(!!giant)
     ui.dataset.empty=String(empty)
     $('#charge').hidden=!giant
     $('#charge').dataset.low=String(low)
     const normal=giant&&!empty&&!info.reverting&&!shifting
     $('#sight').hidden=!normal||!eye
     $('#sight').dataset.fire=String(!!stage)
     const flightControls=flying&&!empty&&!info.reverting
     $('#beam').hidden=!normal||(airborne&&!flying)||!!melee||!!info.skillKind&&!['sky','power'].includes(info.skillKind)
     $('[data-act=flight]').hidden=!flightControls&&(!normal||busy||!info.canLift)
     $('[data-act=flight] kbd').textContent=flying?'T':'Shift'
     $('[data-act=inspect]').title=flying?'飞行时 Q 下降，按此按钮查看神光棒':'Q 查看神光棒'
     $('[data-act=inspect] kbd').hidden=!!flying
     $('[data-act=flight] span').textContent=flying?(autoLand?'恢复悬停':'缓降'):'起飞'
     const canJump=normal&&!busy&&!dive&&!flying&&(!airborne||jumpStage<2)
     $('[data-act=jump]').hidden=$('[data-act=leap]').hidden=!canJump
     $('[data-act=jump] span').textContent=airborne?'二段小跳':'小跳'
     $('[data-act=leap] span').textContent=airborne?'二段大跳':'大跳'
     $('[data-act=drop]').hidden=!(flightControls||normal&&airborne&&!dive)
     $('#fast').parentElement.hidden=!!info.canLift
     $('#fast').textContent=flying?'加速飞行':giant?'疾跑':'加速'
     $('#aim').textContent=eye&&giant?'拖动瞄准':'拖动环视'
     $('#jump').innerHTML=flying?'<kbd>W</kbd>随视线升降 <kbd>E/Q</kbd>垂直升降':dive?'快速落地':info.canLift?'<kbd>Shift</kbd> 起飞':'二段跳后按 Shift 起飞'
     $('#stats').hidden=!giant
     $('#unit').textContent=flying?'km/h':'m/s'
     if(giant&&!flying)$('#stats').textContent='疾跑 '+stats.run+' m/s　大招 '+stats.reach+' m　冲击 ×'+stats.force
     $('#others').hidden=airborne||$('#beam').hidden||busy
     trigger.disabled=!!busy&&t<0&&!['sky','power'].includes(info.skillKind)
     $('#beam span').textContent=stage?special+' · '+stage:special+(form==='multi'?' · 点按 / 蓄力':' · 按住连发')
     trigger.title=form==='multi'?'点按短射，按住蓄力，松手收招':'点按单发，按住连续释放'
     $('#soundStatus').textContent=info.mute?'开启声音':'静音'

     $('#mode').textContent=empty?'能量耗尽':info.reverting?'解除变身':stage?special+' · '+stage:melee?(melee==='punch'?'直拳':'前踢'):busy?'形态转换中':giant?formName+'　/　'+(dive?'快速落地':autoLand?'自动缓降':info.edgeBrake?'边界减速':info.overdrive?'极速飞行':flying?'飞行':airborne?jumpStage?(jumpStage===2?'二段':'')+(info.bigJump?'大跳':'小跳'):'腾空':running?'疾跑':'地面'):held?'已持有　·　神光棒':'步行　／　六一运动场'
     $('#msg').textContent=msg;$('#msg').hidden=!msg
     $('.forms').hidden=!giant
     for(const button of root.querySelectorAll('.forms button')){
       button.setAttribute('aria-pressed',String(button.dataset.act===form))
       button.disabled=!!(busy||empty||(airborne&&!flying))
     }

     $('#camera').hidden=giant
     $('#views').hidden=!giant||busy||empty
     $('[data-act=first]').setAttribute('aria-pressed',String(eye))
     $('[data-act=third]').setAttribute('aria-pressed',String(!eye))
     $('#camera').innerHTML=(eye?'跟随':'第一视角')+' <kbd>Tab</kbd>'
     $('#camera').setAttribute('aria-label',eye?'切换到第三人称':'切换到第一人称')
     $('#jump').hidden=!giant
     $('#byline').hidden=!giant
     const act=$('.action')
     act.hidden=airborne||empty||busy||(!held&&!close)
     act.innerHTML=giant?'<kbd>F</kbd> 解除变身':held?'<kbd>F</kbd> 举起变身':'<kbd>E</kbd> 拾取神光棒'
   }
   if(giant&&$('#charge .track').getAttribute('aria-valuenow')!==String(left)){
     $('#charge .track').setAttribute('aria-valuenow',String(left))
     $('#charge strong').textContent=left+' s'
     $('#charge i').style.transform='scaleX('+(left/180)+')'
   }
   $('#height').textContent=height.toFixed(1);$('#air').textContent=air.toFixed(1);$('#speed').textContent=flying?Math.round(speed*3.6):speed.toFixed(1)
   const impact=$('#impactDistance')
   impact.hidden=!giant||info.hitDistance==null
   if(!impact.hidden)impact.textContent='命中距离　'+Math.round(info.hitDistance)+' m'
   if(flying)$('#stats').textContent=(speed/soundSpeed).toFixed(2)+' / '+stats.mach+' 马赫　'+(info.edgeBrake?'向地图内侧转向':info.overdrive?'松 F 减速':'按住 W + F 极速')
   const full=giant?(flying?(info.overdrive||speed>stats.boost?stats.mach*soundSpeed:stats.boost):stats.run):6.6
   $('#meter i').style.width=Math.min(100,100*speed/full)+'%'
 }
 return {open,isOpen,display,paint,hide(){ui.hidden=!ui.hidden}}
}
