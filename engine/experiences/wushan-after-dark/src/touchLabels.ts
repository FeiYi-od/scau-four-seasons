// Each button invokes the same story command as its desktop binding.
// The table keeps a usable fallback even if a line of dialogue hides a hint.
type Binding=[string,string]
type ActionSet={primary:Binding[],choices:Binding[],aim:string}
const verbs:Record<string,string[]>={
 parcel:['查看','翻面','给她看','回拨林夏'],scale:['查看','跺脚','道谢'],pulse:['敲窗','重叫','递号纸'],
 hotel:['敲柜门','翻牌','挂牌','拧锁'],ultra:['查看','开关灯','抄人齐'],switchboard:['敲一下','放带','接通'],
 rescue:['拉紧','松手','放圈'],jetty:['试板','喊林夏'],echo:['抓名牌','喊一声'],
 shadow:['换灯','叫林夏','林夏','许禾'],sluice:['留声','重听','升','降'],tide:['听','再听','我下车了','我没走'],
 shelf:['推回','翻书','抽回'],lens:['曝光','取景'],loop:['开门','重听'],
 track:['放钥匙'],relay:['问一句','换接法'],feedback:['拔插','重听'],
 kite:['拿衣叉','举剪子','收绳','松绳'],film:['借过','','前一张','后一张'],carbon:['查印泥','翻面','上一行','下一行'],
 garage:['拉闸','闪光','留笔'],names:['记下'],deposition:['交还','听原话','第一联','第二联','第三联']
}
const short:Record<string,string>={
 '揭开塑封纸':'揭封纸','放回红线盒':'放回红盒','拿蓝线盒':'拿蓝盒','看红线盒':'看红盒','退底联':'退底联',
 '把盒子递给她':'递给她','给她看姓名':'给她看姓名','确认本人签收':'确认签收','扫朝外的一面':'扫码','翻转鞋盒':'翻盒',
 '读饭罐下的字':'读字条','拿起左拖鞋':'拿拖鞋','换一边叫号':'换窗口','请她开口':'请她开口','写「别说人齐」':'写别说人齐',
 '把电话接给这边':'接给这边','选择这边放圈':'放救生圈','喊林夏跺脚':'喊林夏','走进这条路':'走这边',
 '让林夏动一下':'叫林夏动','留下这句话':'留这句','抽回上一本':'抽回上本','举起取景器':'取景','换讲台输出':'换输出',
 '请林夏举起剪子':'举剪子','把笔留给他':'留笔给他','按她说的记下':'记下','听楼上报数':'听报数','翻到最后一页':'翻到末页',
 '我也下去了':'我下车了','我没离开车':'我没下车','收':'收绳','松':'松绳'
}
export function fieldActions(id:string,prompt:string):ActionSet{
 const defaults=verbs[id]||['查看']
 const primary:Binding[]=[],choices:Binding[]=[]
 const aim=id==='feedback'?'换音箱':id==='jetty'?'朝桥尾':id==='names'&&prompt.includes('回头')?'回头':'转向'
 const both=prompt.includes('E / Q')
 const commands=both?prompt.replace('E / Q','E'):prompt
 const words=new Map<string,string>()
 for(const match of commands.matchAll(/(?:^|[　\s·近])([EQ123])[\s　]+([^　·，。；、\s]+)/g)){
   const [,key,word]=match
   if(word==='/'||word==='至'||/^[123]$/.test(key)&&['film','carbon','deposition'].includes(id))continue
   words.set(key.toLowerCase(),short[word]||word)
 }
 if(both)words.set('q',words.get('e')||'放回')
 for(const [i,label] of defaults.entries()){
   if(!label)continue
   const key=['e','q','1','2','3'][i],verb=words.get(key)
   if(i>1){
     if(verb||['film','carbon','deposition'].includes(id)&&prompt.includes('1')||id==='kite'&&prompt.includes('收'))choices.push([key,verb||label])
   }else{
     // No fake scan, call or stomp buttons while the player is walking.
     // The chute note and the stamped shoe also work without the reticle.
     if(!verb&&id==='parcel'){
       if(i===0&&/卷帘|扫码头|退过|面向站内|倒车声|白线上/.test(prompt))primary.push([key,'读纸条'])
       continue
     }
     if(!verb&&id==='scale'){
       // A response may start while the player is waiting for the gate.
       if(i===1&&/朝出口一侧|空秤|白灯|正对闸口|走出去/.test(prompt))primary.push([key,'跺脚'])
       continue
     }
     // Keep both hands available during a timed response or between clues.
     if(!verb&&i===1&&['jetty','garage','shadow','kite','rescue','relay'].includes(id)&&!prompt.includes('Q'))continue
     if(!verb&&i===0&&id==='track')continue
     if(!verb&&id==='names'&&!prompt.includes('别替她答到'))continue
     primary.push([key,verb&&verb.length<=5?verb:label])
   }
 }
 return {primary,choices,aim}
}

// Apply only to visible text. Keep receipt numbers, entry codes, markup
// and the raw prompts intact for the desktop UI and story logic.
export function touchCopy(raw:string,mobile=document.body.classList.contains('night-mobile')){
 if(!raw||!mobile||!/[A-Z]|方向键|移动键|鼠标|空格|按 [123]/.test(raw))return raw
 return raw.split(/(<[^>]*>)/).map((s,i)=>i%2?s:s
   .replace(/1 2 3 换机位.+G 提示/,'点机位切换画面，来回对照后再上报')
   .replace('1、2、3 换机位，Q 在上轮与实况之间切换。','点机位换画面，点「看上轮」「看实况」来回对照。')
   .replace('读完按 R 或 Esc 回去','点第一项继续').replace('R 或 Esc 返回','点「回到现场」继续')
   .replace('再按 G　查看具体做法','查看具体做法')
   .replace('站到窗口按 E 开始等。第二声一响，再按一次 E 拿票','走到窗口点查看。第二声一响就点取票')
   .replace('按 E 或 F 答到','点「应声」').replace('按 E 开始听','点「听门外」')
   .replace('WASD 移动　·　T 转向　·　R 守则　·　G 提示','推摇杆走动，滑屏环顾　·　点转向对准目标')
   .replace('T 转向　·　E 查看　·　R 守则　·　G 提示','左手推摇杆，滑屏环顾。点转向对准目标，走近后点查看。')
   .replace('T 转向驾驶位','点「转向车门」').replace('T 转向后轮','点「转向后轮」')
   .replace(/T\s+面向站内/g,'点「转向」面向站内')
   .replace(/T (?:轮看|换看)音箱/g,'点「换音箱」').replace('T 回头','点「回头」').replace(/T (?:面)?朝桥尾/g,'点「朝桥尾」')
   .replace('E 按她说的记下','点「记下」').replace('「按她说的记下」，再按 E','「记下」再点')
   .replace('轻踩空格','轻点刹车').replace('按住 Shift 加速','把摇杆推到底加速')
   .replace('用 A 或 D 横挪','横推摇杆挪').replace(/（[AD]）/g,'')
   .replace(/出库机前?按 E/g,'出库机点扫码').replace('左拖鞋按 E','左拖鞋点拿拖鞋')
   .replace('每处按 E','每处点查看脚下').replace('在板缝前按 E','在板缝前点试板')
   .replace('面向两边按 Q','面向两边点听前面').replace('边按 E，别','边点走这边，别')
   .replace('各按一次 E','各点一次换灯').replace(/字句完整再按 E/g,'字句完整再点留这句')
   .replace('重合后按 E','重合后点曝光').replace('三号按 E','三号点试听')
   .replace('靠近按 E，先别冲刺','靠近点放钥匙，先别冲刺').replace('以后按 Q。','以后点举剪子。')
   .replace('登记单按 E','登记单点看登记单').replace('旧球台按 E','旧球台点听报数')
   .replace(/按 E，(?:见绿灯|绿灯亮了)/g,'点拉闸，等绿灯亮了')
   .replace('翻起夹层对光，按 Q','翻起夹层对光，点翻面')
   .replace('按 Q 看上轮，再按 Q 回实况','点「看上轮」，再点「看实况」')
   .replace(/2[　 ]回拨林夏/g,'点「回拨林夏」').replace('1 给她看姓名','点「给她看姓名」')
   .replace('按 E 上报','点「上报」').replace('实况按 E','实况点「上报」')
   .replace(/按 E (?:把他拽下来|拉人)/g,'点「拉下车」')
   .replace('按 F 坐进驾驶位','点「上车」').replace('按 W 起步','向前推摇杆起步')
   .replace('WASD 移动　·　T 转向驾驶位','左手推摇杆　·　滑动空白处转视角')
   .replace(/A \/ D 转向　·　空格刹车　·　C 切视角　·　R 线路簿/g,'推杆加速和转向　·　下拉倒车　·　按住刹车')
   .replace('WASD 走动　·　T 转向　·　R 合上　·　G 提示','左下摇杆走动，推到底跑。滑动空白处环顾，点「转向」对准线索。')
   .replace('J 出拳　·　K 踢击　·　WASD 走位','摇杆走位，滑动转身')
   .replace('J 出拳　K 踢击','点出拳或踢击').replace('F 下车','点下车')
   .replace('W + Shift','摇杆向前推到底').replace(/Shift 跑/g,'推到底跑')
   .replace(/方向键|移动键/g,'摇杆').replace(/WASD\s*/g,'推摇杆').replace(/鼠标/g,'滑屏')
   .replace(/A\s*\/\s*D/g,'左右推杆').replace(/A 左转/g,'向左打轮').replace(/D 右转/g,'向右打轮')
   .replace('按住空格','按住刹车').replace('空格刹车','按住刹车')
   .replace(/松开 W/g,'松开摇杆').replace(/「S」/g,'「下拉」')
   .replace(/(?:按住 |按 )?\bS\b[　 ]?/g,'下拉摇杆').replace(/(?:按住 |按 )?\bW\b[　 ]?/g,'上推摇杆')
   .replace(/C 切视角/g,'点视角切换').replace(/按 R /g,'点守则').replace(/按 G /g,'点提示')
   .replace(/R[　 ](?:翻看交接簿|交接簿|查看线路簿|查看全段|线路簿|复查)/g,'点「线路簿」')
   .replace(/\bT[　 ]+(?:转向)?/g,'点转向').replace('点转向转身','点转向')
   .replace(/按 E(?=[。，])/g,'点查看').replace(/按 Q(?=[。，])/g,'点重听')
   .replace(/(?:按 )?[EQ][　 ]*\/[　 ]*[EQ][　 ]*/g,'点')
   .replace(/(?:按 )?\b[EQ]\b[　 ]*/g,'点').replace(/按 ([123])/g,'点 $1')
   .replace(/(?:[RGHN])[　 ]+/g,'')
 ).join('')
}
