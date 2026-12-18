// SPDX-License-Identifier: MIT
const fs=require('node:fs'),zlib=require('node:zlib'),esbuild=require('esbuild');
process.chdir(__dirname);
const white=process.argv.includes('--white');
const v11=process.argv.includes('--v11');
const detail=v11||process.argv.includes('--detail');
const plan=require(v11?'./cache/v11/plan.json':detail?'./cache/detail/plan.json':'./cache/plan.json');
const stem=v11?'output/Xiyuan-v11':detail?'output/Xiyuan-detail':white?'output/Xiyuan-white':'output/Xiyuan';
const script=esbuild.buildSync({entryPoints:['viewer.js'],bundle:true,format:'iife',minify:true,write:false,legalComments:'inline'}).outputFiles[0].text;
const data=zlib.gzipSync(fs.readFileSync(stem+'.glb'),{level:6}).toString('base64');
const {survey,wash,facade,metrics:{line:counter,trayOrigin,origin,fit,store,lockerStart,lockerEnd,angles,sideDoor}}=plan;
const extraViews=v11?require('./v11_views.json'):[];
const conf=JSON.stringify({white,detail,v11,extraViews,detailViews:v11?require('./detail_views.json'):[],returns:facade.returns,upper:plan.upper,hallRoute:facade.hallRoute,edge:facade.edge,arc:plan.bend[0],poses:require(fs.existsSync('./cache/poses.json')?'./cache/poses.json':'./poses.json'),survey,wash,door:facade.entrance,site:facade.site,sink:facade.sink,lakeShop:facade.lakeShop,serviceBay:facade.serviceBay,glazing:plan.bend[1],wing:facade.glass.slice(0,5),room:{counter,trayOrigin,origin,fit,store,lockerStart,lockerEnd,angles,sideDoor}});
const notices=fs.readFileSync('NOTICE.txt','utf8')+'\n'+fs.readFileSync('LICENSE-MIT','utf8');
let template=fs.readFileSync('viewer.html','utf8');
if(white||detail) template=template.replace('西园 · 建筑模型','西园 · 白模').replace('建筑模型　07','白模　/　位置核对').replace('<nav>', '<nav><button data-key="firstPlan">一楼平面</button><button data-key="glassBooth">窗边卡座</button><button data-key="firstRows">长桌</button><button data-key="dumpling">窗口尽头</button><button data-key="wcPlan">卫生间</button><button data-key="courtPlan">湖边广场</button><button data-key="plantPlan">路边绿化</button><button data-key="notchPlan">内凹转角</button><button data-key="returnPlan">凹口平面</button><button data-key="returnBay">室内回收</button><button data-key="trayDeck">露天回收</button><button data-key="gatePlan">门柱</button><button data-key="porchPlan">洗手台</button><button data-key="topPlan">顶层</button><button data-key="stairFront">梯口正面</button><button data-key="towerHoods">梯塔双檐</button><button data-key="diningEnd">二楼最里</button><button data-key="junctionPlan">路网</button><button data-key="slopePlan">大楼梯</button><button data-key="reviewPlan">路口</button><button data-key="smoothPlan">外沿</button><button data-key="roofPlan">檐口</button><button data-key="approachPhoto">正门</button><button data-key="axisPlan">正门轴线</button><button data-key="stairApron">梯口俯看</button><button data-key="sidePlan">短阶</button><button data-key="roadPlan">临街俯视</button><button data-key="lakeFront">湖侧</button><button data-key="insidePlan">二楼剖面</button><button data-key="stairInside">上楼</button><button data-key="enterHall">三楼进门</button><button data-key="thirdPlan">三楼平面</button><button data-key="hallBend">左转</button><button data-key="deckWide">露台</button>').replace('<button data-key="one">一层</button>','<button data-key="one">一楼剖面</button>').replace('<button data-key="two">二层</button>','').replace('<button data-key="three">三层</button>','').replace('<button data-key="room">餐区</button>','').replace('<button data-key="plan">俯视</button>','').replace('</style>',`header .tag{white-space:nowrap}header .tag,header .tools{flex-shrink:0}header nav{min-width:0;max-width:calc(100vw - 48px);overflow-x:auto;scrollbar-width:thin;overscroll-behavior-x:contain}header nav button{flex-shrink:0}@media(max-width:1730px){.tag small{display:none}nav button{min-width:0;padding:7px}}@media(max-width:1450px){header nav{position:absolute;left:50%;transform:translateX(-50%);top:54px}}@media(max-width:1210px){nav{max-width:96vw;overflow-x:auto;flex-wrap:nowrap}nav button{flex-shrink:0}nav button{font-size:12px;padding:8px 5px}.tag small{display:none}} </style>`);
if(detail){
 template=template.replace('西园 · 白模','西园 · 实拍材质研究').replace('白模　/　位置核对','细化版　/　实拍材质')
   .replace('<nav>', '<nav><button data-key="approachPhoto">正门</button><button data-key="stairFront">梯口</button><button data-key="towerHoods">双檐</button><button data-key="lakeFront">湖侧</button><button data-key="diningEnd">二楼最里</button>')
   .replace(/<button data-key="(approachPhoto|stairFront|towerHoods|lakeFront|diningEnd)">[^<]+<.button>/g,((seen)=> (tag,key)=>{if(seen.has(key))return '';seen.add(key);return tag})(new Set()));
}
if(v11)template=template.replace('实拍材质研究','V11 · 餐厅与场地').replace('细化版　/　实拍材质','V11　/　实拍细化');
const html=template.replace('</body>',()=>'<pre hidden>'+notices+'</pre></body>').replace('__CONFIG__',()=>conf).replace('__SCRIPT__',()=>script.replaceAll('</script','<\\/script')).replace('__DATA__',()=>data);
fs.writeFileSync(stem+'.html',html);
console.log('Offline',html.length);
