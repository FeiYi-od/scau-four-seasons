import {shiftLabel,ticket} from './runLog'
import {services} from 'ws/systems/shuttleLines'
import {cases,codasByVolume,volumes,volumeNo,tag,byId} from './catalog'
const prefix='night04.'
export const read=k=>localStorage.getItem(prefix+k)
export const save=(k,v='1')=>localStorage.setItem(prefix+k,v)
const earlyTitles=new Map([['watch','竞赛馆值班'],['inspect','站台认伞'],['drive','末班小巴'],['supper','西园的一人份'],
 ['gatehouse','华山熄灯以后'],['twelve','12 栋六人间'],['thirteen','13 栋六人间'],['dawn','南门失物招领']])
export function resumeChapter(){
 const id=read('route')||read('passage')
 const saved=id==='drive'&&ticket()
 if(saved)return {id:'continueBus',title:'小巴　'+shiftLabel(services.get('fleet.zijing').stops,saved)}
 return byId(id)??(earlyTitles.has(id)?{id,title:earlyTitles.get(id)}:undefined)
}
export const filed=c=>read('file.'+c.id)==='1'
const safeNote=(kind,id)=>(read(kind+'.'+id)||'').slice(0,1400).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/&lt;br&gt;/g,'<br>')
const observation=id=>safeNote('finding',id)
const count=v=>cases.filter(c=>c.volume===v&&filed(c)).length
export const closes=[
 ['代班','我把名字填进早班那一格。第二天，楼里的人路过都会叫我一声师傅。<br><br>过了四年，林夏来找我。她拿着我的照片，一个一个问。大家都说昨天刚坐过我的车。她问我住哪一间。<br><br>没人答得上来。'],
 ['两人份','我撕下她那张纸。我们去西园吃早餐。汤粉端上来，她又跑去拿了双筷子。<br><br>以后的每一顿都这样。老板说记住了，两碗，三双。<br>有一天我想把多的一双收走。林夏用筷子尾巴轻轻敲了下我的指节。<br><br>「等一下嘛。她还没坐下。」'],
 ['请再报一次','我把手台接到广播上。<br>「我说了谎。二十三点五十九分，我没看见许禾上车。」<br><br>全校安静了几秒。她在旁边轻轻应了一声。<br>楼上许多人打开了窗。有人第一次喊她的名字。<br><br>四秒以后，每一只已经关掉的喇叭里，许禾都答了到。'],
 ['还差一个','我写了五。寝室长下楼来，穿着两只不同颜色的拖鞋，一路骂着把林夏送到了三楼。<br><br>校队外套也记了未归。他要回家一趟，问问家里还记不记得他爱吃什么菜。许禾把笔揣进自己衣兜，怕我顺手把她那一格也划掉。<br><br>我们往西园走。九栋门簧响了一下。手机里，寝室长刚发来新的合照。']
]
const resolve=()=>read('resolved')&&codasByVolume.every(filed)&&cases.every(filed)&&[1,2,3,4,5].some(k=>read('end'+k))
const bridge=[
 ['把许禾的话告诉林夏','暂时瞒着这通电话','我把五号分机里听见的原话告诉林夏。她在电话里给我讲起一根蓝线，和一个松手就开的结。','林夏问我，夜班教学带是不是放完了。我说是。她把什么东西塞进包里，约我早上在泳场见。'],
 ['把四分钟的原声交给她','剪掉自己的回答','我把那句「人齐了」放给她听。林夏按了一次倒带。她在听是谁先下的车。','那一句被我抹掉了。林夏问我，为什么那几秒连雨都停了。再去试音，只能靠启动灯找这段。'],
 ['在交接簿里实名更正','先用工号留下记录','我当着两个女孩的面写下名字，承认那一晚根本没看见许禾上车。','我留下一个零四。林夏说，「那穿外套的那个呢？你俩谁是零四？」']
]
export function collection({menu,restart}){
 function list(){
   const last=resumeChapter()
   const lines=volumes.map(([name],i)=>'卷'+volumeNo[i+1]+'　'+name+'　'+(i?count(i+1)+' / 5':read('resolved')?'已归档':'开卷'))
   const items=[...lines,'物证柜与系列结局',...(last?['继续　'+last.title]:[]),'回到标题']
   menu('folio','story','五 山 怪 谈　 /　全 五 卷','夜间值班簿','从卷一追查林夏的下落。后四卷每卷五章，另有一次卷末调查。每章都能单独进入，R 翻笔记，G 分步求助。',items,i=>{
     if(i===0)return restart('chapters')
     if(i<5)return index(i+1)
     if(i===5)return archive()
     if(i===6&&last)return restart(last.id)
     restart('title')
   })
 }
 function index(v){
   const deck=[...cases.filter(c=>c.volume===v),codasByVolume[v-2]]
   menu('folio','story','卷'+volumeNo[v]+'　 /　'+count(v)+' 章已完成',volumes[v-1][0],volumes[v-1][1],
    [...deck.map(c=>(c.epilogue?'卷末':'0'+c.number)+'　'+c.title+(filed(c)?'　✓':'')),'本卷物证','返回五卷目录'],i=>i===7?list():i===6?evidence(v):restart(deck[i].id))
 }
 function missing(){
   const gaps=[...([1,2,3,4,5].some(n=>read('end'+n))?[]:[['小巴　完成任一结局','drive']]),
     ...(read('resolved')?[]:[['南门　和林夏一起走回去','dawn']]),
     ...[...cases,...codasByVolume].sort((a,b)=>a.volume-b.volume||a.number-b.number).filter(c=>!filed(c)).map(c=>['卷'+volumeNo[c.volume]+'　'+c.title,c.id])]
   function sheet(n){
     const start=n*5,items=gaps.slice(start,start+5)
     const nav=[...(start+5<gaps.length?[['后一页','next']]:[]),...(n>0?[['前一页','prev']]:[]),['回到物证柜','vault']]
     const terms=items.length?[...items,...nav]:[['回华山红砖内院','deposition'],...nav]
     menu('folio','story','物证柜　 /　第四种交班',gaps.length?'还差 '+gaps.length+' 项':'交接记录齐了',gaps.length?'点一项可从那里开始。已经取得的物证和结局会保留。':'回到楼下再听一次报数。最后一页能把没见到的人记为未归。',terms.map(e=>e[0]),i=>{
       const go=terms[i][1]
       if(go==='next'||go==='prev')return sheet(n+(go==='next'?1:-1))
       if(go==='vault')return archive()
       restart(go)
     })
   }
   sheet(0)
 }
 function archive(){
    const found=[...cases,...codasByVolume].filter(filed).length
    const logs=closes.map(([title],i)=>read('last.'+i)?title:'未查明')
    menu('folio','story','系列档案　 /　拾获 '+found+' 件','交接记录',logs.join('　·　')+'<br>完成小巴任一结局、南门团聚和后四卷全部章节与卷末调查，可在华山红砖内院尝试第四种交班。',
     ['卷一　结局与物证',...volumes.slice(1).map(([n],i)=>'卷'+volumeNo[i+2]+'　'+n),'查看结局手记','第四种交班　·　查缺项','返回五卷目录'],i=>{
       if(i===7)return list()
       if(i===6)return missing()
       if(!i)return restart('ledger')
       if(i===5)return menu('folio','story','系列档案','最后一页','可重读已经找到的结局。',logs.concat('返回'),j=>{
         if(j===4)return archive()
         menu('folio','story','值班员手记',logs[j],read('last.'+j)?closes[j][1]:'完成卷五的卷末调查，把夜班交给另一个人。',['返回物证柜'],archive)
       })
       evidence(i+1)
     })
 }
 function evidence(v){
   const deck=[...cases.filter(c=>c.volume===v),codasByVolume[v-2]]
   const decision=read('choice.'+v)
   menu('folio','story','卷'+volumeNo[v]+'　 /　物证柜',volumes[v-1][0],decision!==null&&bridge[v-2]?'我的选择　'+bridge[v-2][Number(decision)]:'翻看已找到的物证，或前往发现它的地点。',
    [...deck.map(c=>(c.epilogue?'卷末':'0'+c.number)+'　'+(filed(c)?c.item:'尚未取得')+(read('error.'+c.id)?'　·　'+c.loss:'')),'返回档案','五卷目录'],i=>{
     if(i===7)return list()
     if(i===6)return archive()
     const c=deck[i]
     menu('folio','story',tag(c),filed(c)?c.item:c.title,(filed(c)?observation(c.id)+c.found:'物证尚未归档。')+(read('error.'+c.id)?'<br><br>违规记录　'+(safeNote('incident',c.id)||c.why):''),['去这一章','返回'],j=>j?evidence(v):restart(c.id))
    })
 }
 function between(c,start){
   const row=bridge[c.volume-2],next=cases[c.index+1]
   menu('episode','story','卷'+volumeNo[c.volume]+'　 /　交班','电话那一头','林夏说，「先别挂。我想听你亲口说。」',row.slice(0,2),i=>{
     save('choice.'+c.volume,String(i));save('route',next.id)
     menu('episode','story','卷'+volumeNo[c.volume]+'　 /　卷末',volumes[c.volume-1][0],row[2+i],['下一卷　'+volumes[c.volume][0],'本卷物证','五卷目录'],j=>j===1?evidence(c.volume):j===2?list():start(next))
   })
 }
 function last(){
   const choices=[2,3,4].map(n=>read('choice.'+n))
   const txt=['林夏说出五号分机里那句话。','她把缺掉的四分钟补录了进去。','笔停在我写过的名字上。']
   const alt=['我这才告诉林夏是谁接了电话。','录音带只剩下一段很长的空白。','表格上只写着我的工号。']
   const history=choices.map((v,i)=>v===null?'':(v==='0'?txt:alt)[i]).join('')
   const items=['替他们值完明天的早班','撕下妹妹那一联，带她回家','接通广播，承认我没看见她']
   if(resolve())items.push('写五，记下未归的人，等她们上楼')
   menu('episode','story','卷五　 /　华山红砖内院 · 06 时 08 分','最后一次交班',history+'<br>值班簿里夹着那支笔。天已经亮了。'+(resolve()?'':'<br>物证柜中可查第四种交班条件。'),items,i=>{
     save('last.'+i);save('route','deposition')
     menu('finale','story','五山怪谈　 /　系列结局 0'+(i+1),closes[i][0],closes[i][1],[i===3?'打开寝室长的消息':'五卷片尾','重选交班方式','物证柜'],j=>{
       if(j===1)return last()
       if(j===2)return archive()
       const credits=()=>menu('finale','story','五山怪谈　 /　完','雨停以后','清晨，04 号照常发车。<br>售票盒上夹着一张手写的交接条。谁最后下车，请替我把夹子带回来。<br><br>《游历五山》校园与实机引擎　·　紫荆小巴 FeiYi-od<br>《五山怪谈》五卷　·　夜班档案 04<br><br>已找回 '+[...cases,...codasByVolume].filter(filed).length+' 件物证　·　系列结局 '+closes.filter((_,n)=>read('last.'+n)).length+' / 4',['回到五卷目录','翻阅记录'],n=>n?archive():list())
       if(i!==3)return credits()
       menu('finale','story','华山十三栋　／　06 时 19 分','刚才这张合照','最里面那张床梯旁，寝室长也站在里面，两只拖鞋颜色不一样。<br><br>她又发来一条。<br>「哥，我下来拿落在球台上的钥匙。怎么楼上又说人齐了？」<br><br>她拍下了自己脚边的红砖，两只拖鞋一蓝一黄。我划回合照。床梯旁的人也低下了头。',['转身回华山'],()=>{
         menu('finale','story','九栋门口　／　天亮','等我一下','我刚跑出去十几步，许禾在背后喊。<br>「喂，你先等等我呀。」<br><br>有人骑车来上课。有人推着一车刚出锅的包子。<br><br>我站在路口，一直等到她走上来，跟我肩并肩，才跟她一块儿往回跑。',['把早班还给早班'],credits)
       })
     })
   })
 }
 return {list,index,archive,evidence,between,last,missing}
}
