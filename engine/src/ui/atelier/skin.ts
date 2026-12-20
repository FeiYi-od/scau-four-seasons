// SPDX-License-Identifier: MIT
export const css=`
:host{all:initial;position:fixed;inset:0;z-index:2147483646;display:block;contain:layout paint style;overflow:hidden;color:#f2f3e8;font:15px/1.45 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color-scheme:dark;letter-spacing:.025em;-webkit-font-smoothing:antialiased;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;cursor:default;touch-action:manipulation;--gold:#f5d595;--faint:#a8b8b1;--line:#e1efda21;--deep:#182725;--u:clamp(18px,2.05vw,35px);--pad:clamp(20px,2.8vw,60px)}
*{box-sizing:border-box}button,input,select{font:inherit;color:inherit;letter-spacing:inherit}button,select,input{cursor:pointer}button,select{appearance:none;border:0;background:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;white-space:nowrap;padding:0;line-height:1.25;transition:color .16s ease,background-color .16s ease,border-color .16s ease}svg{flex-shrink:0;display:block}
button{border-radius:5px}button:disabled{cursor:default;opacity:.36}
button:focus-visible,input:focus-visible,canvas:focus-visible,label:has(select:focus-visible){outline:2px solid var(--gold);outline-offset:2px}
[hidden]{display:none!important}select{position:absolute;inset:0;width:100%;height:100%;opacity:0}select option{color:#202724;background:#fff}h1,h2,div,p,header,nav,section,main,label{margin:0}h1{font-size:21px;font-weight:570;letter-spacing:.09em}h2{font-size:17px;font-weight:550}
main{position:absolute;inset:0;display:grid;grid-template-columns:minmax(0,1fr) clamp(372px,31vw,472px);background:#172422;isolation:isolate}
.scene{position:relative;overflow:hidden;min-width:0;min-height:0;isolation:isolate;background:radial-gradient(ellipse at 38% 42%,#eee1c4 2%,#cdc7af 24%,#89998b 65%,#546b64 100%)}
.scene[data-light=cool]{background:radial-gradient(ellipse at 59% 41%,#b5cacc,#658487 50%,#2a454d)}
.scene[data-light=clay]{background:radial-gradient(ellipse at 48% 48%,#a2a29c,#646967 62%,#404743)}
.scene:before,.scene:after{content:"";position:absolute;inset:0;pointer-events:none}
.scene:before{background:linear-gradient(119deg,#fffbd42b 0%,transparent 46%,#0426221a 65%),radial-gradient(ellipse at center,transparent 30%,#061b242a)}
.scene:after{background:linear-gradient(to bottom,#0a211e66,transparent 19%,transparent 66%,#0b2221bf);z-index:-1}
.preview{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab;z-index:-2;outline:0}
.preview.grabbing{cursor:grabbing}
.scene:has(.preview[data-ready]) .loader{display:none}.loader{position:absolute;top:48%;text-align:center;width:100%;color:#293836}
.foot{position:absolute;inset:78% 27% 9%;background:radial-gradient(ellipse at 49% 65%,#15211dd6,transparent 56%);opacity:0;z-index:-3}
.scene[data-frame=whole] .foot{opacity:.52}
.identity,.camera,.toolbox,.corner,.angles,.act,.live,.state{position:absolute;display:flex;align-items:center}
.identity,.camera{top:calc(var(--pad)*.85 + env(safe-area-inset-top));height:36px}
.identity{left:calc(var(--pad) + env(safe-area-inset-left));gap:13px;color:#fffae7;pointer-events:none;text-shadow:0 1px 8px #102c2430}
.identity div{display:flex;align-items:center;font-size:16px;letter-spacing:.15em;font-weight:500}
.identity strong{font-size:23px;font-weight:680;line-height:1.12;letter-spacing:.1em;margin-right:15px;padding-right:15px;border-right:1px solid #fffae780}
.camera,.angles,.act{border:1px solid #f7fbec45;background:#182e2e73;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border-radius:7px;color:#e9ede6}
.camera{right:var(--pad);padding:3px;gap:2px}
.camera button,.angles button,.act{font-size:13px;font-weight:500}
.camera button{height:100%;padding:0 13px}
.camera button[aria-pressed=true]{background:#fff6d9;color:#24312d}
.toolbox{flex-direction:column;gap:11px;left:calc(var(--pad) + env(safe-area-inset-left));top:46%;transform:translateY(-50%)}
.tool{width:68px;height:62px;flex-direction:column;gap:5px;color:#fbf9e9;background:#223d395e;border:1px solid #ffffff3b;border-radius:8px;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);font-size:12px;letter-spacing:.05em}
.tool[aria-pressed=true]{background:#1e3533eb;color:var(--gold);border-color:#f9db9ba3}
.corner{bottom:calc(var(--pad) + env(safe-area-inset-bottom));left:calc(var(--pad) + env(safe-area-inset-left));flex-direction:column;align-items:flex-start;gap:8px}
.who,.who label,.who div,.details,.topline,.actions,.edit .bar,.bottom,.choices,.paint,.paint label,.seed,.seed label{display:flex;align-items:center}
.who label{position:relative;gap:11px}
.who b{font-size:clamp(27px,2.6vw,48px);font-weight:590;line-height:1.25;letter-spacing:.08em;color:#fffce8}
.who[data-dirty=yes] b:after{content:"";display:inline-block;width:6px;height:6px;vertical-align:top;margin:6px -6px 0 0;background:var(--gold);border-radius:50%}
.who div{margin-left:12px}.who .symbol{width:29px;height:32px}
.details{gap:14px;letter-spacing:.145em;font:500 13px/1.4 system-ui;color:#f4f6ebd6;font-variant-numeric:tabular-nums}
.details span+span{border-left:1px solid #fff7;padding-left:14px}
.act,.angles{bottom:calc(var(--pad) + env(safe-area-inset-bottom));height:41px}
.act{right:var(--pad);gap:8px;padding:0 12px}
.angles{left:50%;transform:translateX(-50%);gap:2px;padding:3px}
.angles button{min-width:54px;height:100%}.angles button[aria-pressed=true]{color:var(--gold);background:#ffffff18}
.live,.state{left:50%;transform:translateX(-50%);border-radius:5px;padding:9px 17px;max-width:86%;background:#152622dc;pointer-events:none;white-space:nowrap;color:#fff6da}
.live{bottom:calc(120px + env(safe-area-inset-bottom))}.state{top:13%;font-size:13px}
.live:empty,.state:empty{display:none}
.take{position:absolute;display:flex;align-items:center;gap:3px;left:50%;transform:translateX(-50%);bottom:calc(var(--pad) + 55px + env(safe-area-inset-bottom));padding:3px 6px;width:min(452px,74%);font-size:12px;border-radius:9px;color:#faf9ed;border:1px solid #ffffef44;background:#132b2bd4;backdrop-filter:blur(12px)}
.take button{min-width:28px;height:30px;white-space:nowrap;padding:0 6px}.take button:first-child,.take button:nth-child(3){font-size:21px}
.take button[aria-pressed=true]{color:var(--gold);background:#fff2}
.take #seek{flex:1;min-width:20px;margin:0 6px;height:22px;cursor:ew-resize;accent-color:var(--gold);touch-action:none}
.scene:has(.take:not([hidden])) .live{bottom:calc(var(--pad) + 103px)}
.take output{white-space:nowrap;min-width:56px;text-align:center;font-variant-numeric:tabular-nums}
@media(max-width:1160px){.take{bottom:63px;width:min(414px,86%)}.scene:has(.take:not([hidden])) .details{visibility:hidden}}
@media(max-width:860px),(max-height:520px){.take{bottom:53px;gap:0;width:min(400px,94%);padding:1px 4px;font-size:11px}.take button{height:27px;min-width:22px;padding:0 4px}.take output{min-width:47px}.scene:has(.take:not([hidden])) .corner{display:none}.scene:has(.take:not([hidden])) .live{bottom:99px}}
@media(max-width:630px) and (orientation:landscape){.take output{display:none}}
.edit{background:linear-gradient(140deg,#243734,#192b29 49%,#172623);background-color:var(--deep);position:relative;display:flex;flex-direction:column;min-width:0;min-height:0;box-shadow:-16px 0 72px #092e281a;isolation:isolate;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) 0}
.topline{justify-content:space-between;flex-shrink:0;padding:clamp(17px,3.3vh,40px) var(--u) clamp(17px,2.5vh,27px)}
.actions{gap:3px}.symbol{width:36px;height:36px;color:#e5ece3}
nav{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));border-bottom:1px solid var(--line);margin:0 var(--u)}
.tab{position:relative;min-height:62px;gap:6px;font-size:14px;font-weight:520;flex-direction:column;padding-bottom:13px;color:#c1cec8;border-radius:4px 4px 0 0}
.tab[aria-pressed=true]{color:var(--gold)}
.tab[aria-pressed=true]:after{content:'';position:absolute;bottom:-1px;left:12%;right:12%;height:2px;background:currentColor}
.body{min-height:0;flex:1;display:flex;flex-direction:column}
.bar{justify-content:space-between;flex-shrink:0}
.body>.bar{padding:clamp(12px,2.1vh,26px) var(--u) 12px}
.pills{display:flex;gap:5px;min-width:0}
.pills:has(:nth-child(5)){gap:2px}
.body .pills:has(:nth-child(5)) button{padding-inline:clamp(5px,.64vw,10px);white-space:nowrap}
.pills button,.modes button{font-size:14px;padding:8px clamp(10px,1.04vw,17px);border-radius:5px;color:#c8d4cc}
.pills [aria-pressed=true],.modes [aria-pressed=true]{color:#ffe1a7;background:#e6cd931c}
.bar .symbol{color:var(--faint)}
.sliderwall{min-height:0;overflow:auto;padding:0 var(--u);scrollbar-gutter:auto;scrollbar-width:thin;scrollbar-color:#90a99c55 transparent;overscroll-behavior:contain}
.sliders{padding-bottom:14px}
.kicker{font-size:13px;color:#becfca;font-weight:500;margin-bottom:12px;letter-spacing:.11em}
.looks{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0}
.wear{padding:13px 8px;display:flex;gap:10px;align-items:center;border:1px solid var(--line);font-size:14px;border-radius:7px}
.wear span{width:28px;height:32px;background:linear-gradient(125deg,var(--fabric) 58%,var(--trim) 59%);border-radius:5px;box-shadow:inset 0 0 0 1px #fff2}
.wear[aria-pressed=true]{border-color:#efcf95;background:#e6cd931c;color:#ffe1a7}
.samples+.kicker{margin-top:18px}
.samples{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:2px 0 16px}
.sample{min-width:0;flex-direction:column;gap:7px;color:#c3cdc6;font-size:13px}
.imprint{position:relative;overflow:hidden;color:#203531;border-radius:5px;width:100%;aspect-ratio:1/1.1;background:radial-gradient(ellipse at 42% 23%,#cdd5c9,#738884)}
.imprint:after{content:'';position:absolute;inset:0;border:2px solid transparent;border-radius:inherit}
.imprint canvas{position:absolute;width:100%;height:auto;left:0;top:51%;transform:translateY(-50%)}.upper .imprint canvas,.lower .imprint canvas,.nose .imprint canvas{top:50%}
.imprint i{position:absolute;bottom:0;right:0;display:none;background:var(--gold);padding:3px;border-top-left-radius:4px}
.imprint i svg{stroke-width:2.8}
.sample[aria-pressed=true] .imprint i{display:block}
.sample[aria-pressed=true] .imprint:after{border-color:var(--gold)}
.sample[aria-pressed=true]{color:var(--gold)}
.cuts .imprint{aspect-ratio:1}.upper .imprint,.lower .imprint,.nose .imprint{aspect-ratio:1.27}
.eye .imprint{aspect-ratio:1.53}
.swatches{display:flex;gap:6px;justify-content:space-between;margin:0 0 14px}
.swatch{border:1.5px solid transparent;border-radius:50%;padding:3px;aspect-ratio:1;width:12.5%;max-width:42px}
.swatch span{border-radius:50%;display:block;width:100%;aspect-ratio:1;background:linear-gradient(145deg,#ffffff25,transparent 50%,#0001),var(--dot);box-shadow:inset 0 0 0 1px #ffffff23}
.eye-basics{margin-bottom:14px}
.swatches.dyes{display:grid;grid-template-columns:repeat(7,1fr);gap:3px 6px;margin:0 0 8px}
.dyes .swatch{width:100%;max-width:36px;justify-self:center}
.swatch[aria-pressed=true]{border-color:var(--gold)}
.paint{min-height:46px;font-size:14px;justify-content:space-between}
.paint label{flex:1;gap:10px}
.paint label span{min-width:84px}.paint input{width:48px;height:29px;border:1px solid #ffffff30;border-radius:4px;background:none;padding:2px}
.paint output{font:13px/1.3 ui-monospace,monospace;color:var(--faint)}
.paint button[aria-pressed=true]{color:var(--gold)}
.link{font-size:13px;min-width:42px;padding:8px 4px;color:var(--faint)}
.axes{margin-top:10px}
.axis{min-height:clamp(45px,6.12vh,67px);font-size:14px;display:grid;align-items:center;grid-template-columns:minmax(80px,auto) 1fr 58px;gap:8px;font-weight:450}
.axis output{font:500 13px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;font-variant-numeric:tabular-nums;text-align:right;color:#ebddbe;letter-spacing:0}
.axis input{appearance:none;height:32px;color:var(--gold);min-width:0;width:100%;margin:0;border:none;touch-action:pan-y;background:linear-gradient(to right,#b7c9be44 var(--start),currentColor var(--start),currentColor var(--end),#b7c9be44 var(--end)) center/100% 3px no-repeat}
.axis input::-webkit-slider-thumb{appearance:none;width:14px;height:14px;background:var(--gold);border:3px solid var(--gold);border-radius:50%;box-shadow:0 1px 5px #091d157d}
.axis input::-moz-range-thumb{border:none;width:14px;height:14px;border-radius:50%;background:var(--gold)}
.axis input:active::-webkit-slider-thumb{background:var(--deep)}
footer{padding:16px var(--u) clamp(19px,3.2vh,32px);border-top:1px solid var(--line)}
.bottom,.choices,.seed{justify-content:space-between;gap:12px}
.bottom{margin-bottom:13px}
.sub,.apply{height:43px;width:100%;font-weight:520;font-size:14px}
.sub{border:1px solid #d5e2d73d;color:#e0e7df}
.apply{height:50px;font-size:16px;font-weight:620;letter-spacing:.06em;color:#203531;background:#f5d595}
.apply:disabled{opacity:1;color:#42594d;background:#bdccba}
.sheet{margin:0;position:absolute;left:14px;right:calc(14px + env(safe-area-inset-right));border-radius:10px;padding:21px;z-index:3;background:#263d39;box-shadow:0 0 0 100vmax #0018106b,0 8px 43px #0c191b75;border:1px solid #cce6da36;max-height:calc(100% - 24px);overflow:auto;overscroll-behavior:contain}
#pins,#files{top:calc(12px + env(safe-area-inset-top))}#vary,#quit{bottom:calc(14px + env(safe-area-inset-bottom))}
#files>button{height:44px;width:100%;text-align:left;justify-content:flex-start;gap:13px;padding:0 6px;color:#e8eee3}
.help{font-size:13px;color:#c5d4c4;line-height:1.85;letter-spacing:.03em;padding:8px}
.modes{display:flex;gap:5px;flex-wrap:wrap;margin:14px 0}
.modes button{border:1px solid var(--line)}
.choices{margin-top:18px}
.choices .apply,.choices .sub{font-size:14px;height:44px;flex:1 1 0;min-width:0}
.seed label{gap:12px;font-size:14px;flex:1}.seed input{border:1px solid #f6f2da36;min-width:0;width:100px;border-radius:5px;background:#13302b;padding:9px;color:white}
.seed button{width:44%}
main:has(#vary:not([hidden])) .edit{overflow:hidden}
@media(hover:hover){
 button:not(:disabled):hover{color:var(--gold);background-color:#faffeb12}
 .sample:hover .imprint:after{border-color:#f5d595ab}
 button.apply:not(:disabled):hover{background:#ffe9b7;color:#192a21}
 .swatch:hover{border-color:#fff6cd88}
 .tool:hover{background:#183a34af}
}
@media(max-width:1130px){
 :host{--pad:23px;--u:18px}
 main{grid-template-columns:minmax(0,1fr) 364px}
 .identity strong{font-size:19px;margin-right:10px;padding-right:10px}.identity div{font-size:14px}.identity>svg{width:36px}
 .camera button{padding:0 9px}
 .tool{width:57px;height:57px;font-size:11px}
 .angles button{min-width:44px}.act{gap:6px;padding:0 9px}
 .who div{margin-left:3px}.who b{font-size:25px}.details{font-size:12px}
}
@media(max-width:965px){
 :host{--pad:16px;--u:16px}
 main{grid-template-columns:minmax(0,1fr) 335px}
 .identity{gap:7px}.identity div{font-size:13px}.identity>svg{width:29px}
 .identity strong{font-size:16px}
 .angles{bottom:calc(var(--pad) + 65px + env(safe-area-inset-bottom))}
 .toolbox{gap:7px}
 .pills{gap:2px}.pills button{padding:8px 10px;font-size:13px}
 .axis{gap:6px;font-size:13px}
}
@media(max-height:820px){
 .topline{padding-block:16px 14px}.tab{min-height:52px;padding-bottom:10px;gap:4px}
 .body>.bar{padding-block:12px 8px}
 .samples{gap:8px;margin-bottom:12px}
 .kicker{margin-bottom:7px}footer{padding-block:12px 16px}.bottom{margin-bottom:10px}
 .axis{min-height:43px}.apply{height:45px}.sub{height:39px}
}
@media(max-height:670px),(max-width:724px) and (orientation:landscape){
 :host{--pad:14px;--u:14px}
 main{grid-template-columns:minmax(0,1fr) clamp(288px,37vw,370px)}
 .topline{padding-block:6px}.symbol{width:32px;height:32px}h1{font-size:17px}
 .tab{min-height:40px;padding-bottom:6px;gap:4px;font-size:13px}.tab svg{width:18px;height:18px}
 footer{display:flex;gap:8px;padding-block:9px}
 .bottom{margin:0;gap:5px;width:54%}.bottom button,.apply{font-size:13px;height:39px;gap:5px}.bottom svg{display:none}footer .apply{flex:1}
 .axis{min-height:41px}
 .body>.bar{padding-block:6px}
 .pills button{padding:9px}
 .camera button,.act,.angles button{font-size:12px}
 .camera{height:32px}.camera button{padding:0 9px}
 .tool{width:48px;height:46px;font-size:10px;gap:2px}
 .tool svg{width:17px;height:17px}
 .act,.angles{height:35px}
 .who b{font-size:21px}
 .toolbox{top:47%;gap:5px}
 .details{font-size:11px}.corner{gap:4px}
 .live{bottom:115px}
}
@media(max-height:514px) and (orientation:landscape){
 main{grid-template-columns:minmax(0,1fr) calc(clamp(276px,36vw,356px) + env(safe-area-inset-right))}
 .identity div{font-size:12px}.identity strong{padding-right:6px;margin-right:6px}.identity>svg{display:none}
 .body>.bar{padding-block:4px}.edit .bar .symbol{height:32px}
 .tab{min-height:36px;padding:0}.tab svg{display:none}
 .pills button{font-size:12px;padding:7px 8px}
 .camera,.identity{top:9px;height:33px}
 .angles{bottom:calc(12px + env(safe-area-inset-bottom));height:33px}.angles button{min-width:35px}
 .corner,.act{bottom:calc(12px + env(safe-area-inset-bottom))}.details,.who div{display:none}
 .toolbox{top:48%}.tool{height:39px;width:42px}.tool span{display:none}
 .sample{gap:4px;font-size:12px}.samples{gap:7px}
 .axis{grid-template-columns:minmax(72px,auto) 1fr 49px;min-height:36px}
 .axis,.axis output{font-size:12px}
 .imprint{aspect-ratio:1.17}
 .sheet{padding:13px}
 .modes{margin-block:10px}.modes button{padding:7px 8px;font-size:13px}
 .seed input{width:77px}
 .choices{margin-top:9px}
 .scene[data-frame=face] .preview{transform:none}
 .scene:after{background:linear-gradient(#1436336e,transparent 28%,transparent 72%,#00181e8f)}
 .live{bottom:66px;font-size:12px}
}
@media(max-width:520px) and (orientation:landscape){
 main{grid-template-columns:1fr 52%}
 .identity,.angles,.act{display:none}
 .sample{font-size:11px}.pills button{padding:6px}
 .tool{height:32px;width:32px}.camera{padding:2px;gap:1px}
 .axis{grid-template-columns:minmax(66px,auto) 1fr 43px;font-size:11px}
}
@media(max-width:755px) and (orientation:portrait),(max-width:540px) and (min-height:515px){
 :host{--u:18px;--pad:16px}
 main{grid-template-rows:minmax(0,47fr) minmax(0,53fr);grid-template-columns:1fr}
 .edit{padding-block-start:0;box-shadow:0 -7px 24px #0e1f1826}
 .topline{height:43px;padding-block:4px}.topline h1{font-size:17px}
 .topline .symbol{height:35px;width:39px}.topline .symbol svg{width:19px;height:19px}
 .tab{font-size:14px;min-height:41px;gap:4px;padding:0 0 5px;flex-direction:row}
 .tab svg{width:17px;height:17px}
 .identity,.camera{top:calc(10px + env(safe-area-inset-top));height:30px}
 .identity{gap:6px}.identity strong{font-size:16px}.identity>svg{width:26px}
 .camera{right:12px;padding:2px}
 .camera button{padding:0 7px;font-size:12px}
 .corner{left:16px;gap:3px;bottom:54px}
 .details{gap:5px;font-size:11px;letter-spacing:.09em}.details span+span{padding-left:6px}
 .who b{font-size:22px}.who label{gap:5px}.who div{display:none}
 .angles,.act{bottom:11px;height:34px}
 .angles{left:16px;transform:none;padding:2px}.angles button{min-width:42px;font-size:12px}.act{font-size:12px}
 .toolbox{left:13px;top:43%;gap:7px}
 .tool{width:42px;height:42px}.tool span{display:none}
 .tool svg{width:21px;height:21px}
 .body>.bar{padding-block:7px 4px}
 .pills{gap:6px}.pills button{font-size:13px;padding:9px 13px}
 .sliders{padding-bottom:12px}.imprint{aspect-ratio:1.06}.sample{font-size:12px;gap:4px}
 .samples{gap:10px}.kicker{font-size:12px;margin-bottom:7px}
 .axis{min-height:44px;font-size:14px}
 .axis input::-webkit-slider-thumb{width:18px;height:18px}
 footer{display:flex;gap:10px;padding-block:10px}
 .bottom{margin:0;width:55%;gap:7px}.sub,.apply{height:43px;font-size:13px;gap:5px}
 .bottom svg{display:block;width:15px;height:15px}.apply{flex:1;font-weight:600;font-size:14px}
 .live{bottom:90px;font-size:12px;white-space:normal;max-width:90%;width:max-content}.state{font-size:12px;top:18%;left:auto;right:10px;transform:none}
 .sheet{bottom:10px;top:auto;max-height:calc(100% - 20px);padding:15px 17px}
 #files,#quit,#vary{top:auto;bottom:calc(11px + env(safe-area-inset-bottom))}
 .modes{margin:9px 0;gap:6px}.choices{margin-top:10px}
 .scene:after{background:linear-gradient(to bottom,#17373991,transparent 23%,transparent 58%,#10201ee0)}
}
@media(max-width:368px),(max-height:711px) and (orientation:portrait) and (max-width:755px){
 .identity>svg{display:none}.identity strong{margin-right:7px;padding-right:7px}
 .camera button{padding-inline:7px}.tab svg,.bottom svg{display:none}
 .toolbox{gap:4px;top:42%}.tool{width:36px;height:36px}
 .axis{font-size:13px;gap:5px;min-height:41px}
 .body>.bar{padding-block:4px 1px}.tab{min-height:34px}.topline{height:39px}
 .pills button{padding:7px 11px}.pills{gap:1px}
 .modes button{font-size:13px;padding:6px 8px}
 .details,.kicker{display:none}
 .corner{bottom:50px}.who b{font-size:19px}
 .act{padding:0 7px}
}
.generate,.genders,.randomize{display:flex;align-items:stretch;min-width:0}
.generate{margin:0 var(--u) clamp(9px,2vh,22px);gap:12px;flex-shrink:0;height:41px;justify-content:space-between;font-size:14px}
.genders{flex:1;padding:3px;background:#0003;border:1px solid var(--line);border-radius:7px}
.genders button{flex:1;color:#c5d4cd}
.genders button:last-child{flex:1.3}
.genders button[aria-pressed=true]{background:#47615a;color:#fffef3;box-shadow:0 1px 4px #0002}
.randomize{border:1px solid #d6b98470;color:var(--gold);border-radius:7px;background:#ffcf7910;flex:1.1}
.randomize button:first-child{flex:1;font-weight:520}
.randomize .symbol{width:39px;height:auto;border-left:1px solid #d6b98452;border-radius:0 6px 6px 0}
.randomize .symbol[aria-pressed=true]{background:var(--gold);color:var(--deep)}
.editions{grid-template-columns:repeat(3,1fr)}
#pins .modes button[aria-pressed=true]{border-color:#efcf95}
#pins .modes button[aria-pressed=false] svg{opacity:.39}
@media(hover:hover){.randomize button:not(:disabled):hover{background:#ebcc8724}.genders button[aria-pressed=false]:hover{color:white}}
@media(max-height:780px),(max-width:755px) and (orientation:portrait){
 .generate{height:36px;gap:9px;margin-bottom:7px;font-size:13px}
 .randomize .symbol{width:35px}
}
@media(max-height:514px) and (orientation:landscape),(max-width:355px){
 .generate{height:32px;font-size:12px;gap:6px;margin-bottom:3px}
 .randomize button{gap:4px}.randomize svg{width:16px}.randomize .symbol{width:31px}
 .pills{gap:1px}.pills button{font-size:12px;padding-inline:7px}
}
@media(max-width:404px),(max-width:850px) and (orientation:landscape){
 .identity>svg{display:none}.camera button{padding:0 7px}
}
@media(max-width:352px),(max-width:675px) and (orientation:landscape){
 .identity div{font-size:0}.identity strong{border:0;padding:0;margin:0}
}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`
