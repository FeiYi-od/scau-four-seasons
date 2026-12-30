// Offline checks for the story layer. No browser, http server or file output.
const assert = require('node:assert/strict')
const path = require('node:path')
const engine = path.resolve(process.env.ENGINE_ROOT || path.join(__dirname, '../..'))
const {buildSync} = require(path.join(engine,'node_modules/esbuild'))
const source = `export {Group,Mesh} from 'three'
export {pages} from './src/casebook'
export {fieldActions,touchCopy} from './src/touchLabels'
export {advice,retry} from './src/hints'
export {lane} from './src/shuttleRoute'
export {decodeReceipt,shiftState,shiftLabel} from './src/runLog'
export {rideNotes} from './src/rideNotes'
export {services} from 'ws/systems/shuttleLines'
export {indexZones} from './src/zones'
export {sceneryTransforms} from './src/scenery'
export {trace4} from './src/checkout'
export {slide} from './src/barriers'
export {cases,codasByVolume} from './src/catalog'`
const file=buildSync({
  stdin:{contents:source,resolveDir:__dirname,loader:'ts'}, bundle:true, write:false, format:'cjs', platform:'node',
  alias:{ws:path.join(engine,'src')},nodePaths:[path.join(engine,'node_modules')]
}).outputFiles[0]
const m={exports:{}}
new Function('module','exports','require',file.text)(m,m.exports,require)
const {trace4,slide,cases,codasByVolume}=m.exports
assert.equal(cases.length,20)
assert.equal(codasByVolume.length,4)
const ids=new Set()
for(const c of [...cases,...codasByVolume]){
  assert.equal(ids.has(c.id),false)
  ids.add(c.id)
  assert.ok(c.anchor && c.opening && c.found && c.rule,c.id)
}
for(const fps of [12,30,60,90,144]){
  const echo=trace4()
  echo.strike(.31,[1,-1])
  let heard=0
  for(let i=0;i<fps*14;i++){
    const t=i/fps
    echo.push(t,[2*t,-t])
    const p=echo.fetch(t)
    if(t<4)assert.equal(p,undefined)
    else {assert.ok(Math.abs(p[0]-2*(t-4))<1e-6);assert.ok(Math.abs(p[1]+t-4)<1e-6)}
    for(const [at,d,x] of echo.due(t)){
      assert.ok(t>=at && t<at+1/fps+.00001)
      assert.deepEqual([d,x],[1,-1])
      heard++
    }
  }
  assert.equal(heard,1)
}
for(let side of [1,-1]){
  const wall=[[0,0,.3,.8]]
  for(const speed of [.001,.03,.5,1,5,19]){
    const [forward,lateral]=slide(side*.4,0,-side*speed,.023,wall)
    assert.ok(side*(side*.4+forward)>=.299999)
    assert.ok(Math.abs(lateral-.023)<1e-6)
  }
}
console.log('24 cases, 5 echo rates and 12 barrier sweeps passed')

// Compare broad-phase candidates with the engine's ordered strict bounds,
// including negative cells, overlaps, exact edges and just-inside samples.
const {indexZones,sceneryTransforms}=m.exports
const zones=Array.from({length:64},(_,i)=>({
  id:i,p:[(i%8-4)*17,i%5,(Math.floor(i/8)-4)*23],
  zone:{size:[(i%4+1)*13,12,(i%3+1)*24]}
}))
const find=indexZones(zones)
const match=p=>z=>z.p.every((c,i)=>Math.abs(p[i]-c)<z.zone.size[i]/2)
let queries=0
function check(p){
  assert.deepEqual(find(p).filter(match(p)),zones.filter(match(p)))
  queries++
}
for(let x=-125;x<=125;x+=2.5)for(let z=-130;z<=130;z+=3.5)check([x,2,z])
for(const {p,zone} of zones)for(const d of [-1,1])for(const e of [-1e-7,0,1e-7]){
  check([p[0]+d*zone.size[0]/2+e,p[1],p[2]])
  check([p[0],p[1],p[2]+d*zone.size[2]/2+e])
}
const {Group,Mesh}=m.exports
const scene=new Group(),cars=new Group(),terrain=new Group(),driver=new Group()
const car=new Mesh(),page=new Mesh(),fresh=new Mesh()
scene.add(cars,terrain,driver)
page.matrixAutoUpdate=fresh.matrixAutoUpdate=false
page.userData.chunk=0
fresh.userData.chunk=1
terrain.add(page)
cars.add(car)
car.position.x=-3
page.position.x=5
page.updateMatrix()
const refresh=sceneryTransforms(cars,terrain)
const update=()=>{scene.updateWorldMatrix(false,false);scene.children.forEach(refresh)}
update()
update()
assert.equal(car.matrixWorld.elements[12],-3)
assert.equal(page.matrixWorld.elements[12],5)
terrain.add(fresh)
fresh.position.x=4
fresh.updateMatrix()
driver.position.x=6
page.position.x=2
page.updateMatrix()
update()
assert.equal(page.matrixWorld.elements[12],2)
assert.equal(driver.matrixWorld.elements[12],6)
assert.equal(fresh.matrixWorld.elements[12],4)
scene.position.x=8
update()
assert.equal(page.matrixWorld.elements[12],10)
assert.equal(car.matrixWorld.elements[12],5)
console.log(queries+' ordered zone queries and scenery transform checks passed')

// The overnight driver uses the official outbound course. Check each
// junction from the approaching lane and project samples both ways.
const {lane,services,pages,advice,retry}=m.exports
const stops=services.get('fleet.zijing').stops
assert.deepEqual(stops.slice(1).map(x=>x.name),['教四','经管学院','教六','西南门'])
const {decodeReceipt,shiftState,shiftLabel,rideNotes}=m.exports
for(const raw of [null,'','04.1:1:0:1','04.1:1:0:01','04.1:2:1:','04.1:3:1:011','04.1:4:1:0100',
  '04.1:4:1:00','04.1:5:1:010','04.1:1:2:0','04.1:1:1:0\n','04.1:3:0:0<script>','04.2:1:0:0']){
  assert.equal(decodeReceipt(raw),null,String(raw))
}
let slots=0
for(const picked of [true,false])for(const photo of [true,false]){
  const run=picked?'010':'000'
  for(let stop=1;stop<=4;stop++){
    for(const pending of [true,false]){
      if(!pending&&stop===4)continue
      const picks=run.slice(0,stop-Number(pending))
      const saved=decodeReceipt('04.1:'+stop+':'+Number(photo)+':'+picks)
      assert.deepEqual(saved,{stop,photo,picks})
      const known=picks.length>=2
      assert.deepEqual(shiftState(saved),{pending,entry:picks.length,clue:photo,girlOn:known&&picked,
        wrong:Number(known&&!picked),past:stop>=2})
      assert.ok(shiftLabel(stops,saved).startsWith(stops[stop].name))
      slots++
    }
  }
  const notes=rideNotes()
  let pings=0
  const ping=()=>pings++
  for(let i=0;i<4;i++){
    const say=(n,on=true,f=.4)=>notes.listen(i,picked,f,n,on,ping)
    assert.equal(say(0,true,0),'')
    assert.equal(say(1,false),'')
    const line=say(2)
    assert.ok(line);assert.equal(say(2),line)
    assert.equal(say(3,false),'')
    assert.equal(say(7,true,.88),'')
    const next=say(10,true,.9)
    assert.ok(next);assert.notEqual(line,next)
    assert.equal(say(24,true,.96),'')
    assert.equal(pings,2*(i+1))
    const history=notes.log(stops,i,run.slice(0,i),true)
    assert.equal(history.match(/class="air"/g).length,2*(i+1))
    if(i>=2)assert.equal(history.includes('她不知道我坐哪儿'),picked)
  }
  notes.reset()
  assert.doesNotMatch(notes.log(stops,0,'',false),/air|undefined/)
}
console.log('Stop records, invalid data and radio branches passed:',slots)
const directions=[[-1,1],[1,-1],[1],[1,-1,-1]]
let samples=0
for(let i=0;i<4;i++){
  const line=lane(stops,i)
  assert.deepEqual(line.bends.map(x=>Math.sign(x.angle)),directions[i])
  assert.deepEqual(line.end,[stops[i+1].at[0],stops[i+1].at[2]])
  function position(d){
    const a=line.at(d-.02),b=line.at(d+.02),[x,z]=line.at(d)
    return [[x,0,z],Math.atan2(a[0]-b[0],a[1]-b[1])]
  }
  for(let d=.15;d<line.length;d+=.33){
    const [p,yaw]=position(d)
    const nav=line.locate(p,yaw,7.8)
    assert.ok(!nav.wrongWay&&!nav.offRoute)
    assert.ok(Math.abs(nav.along-d)<1e-6&&nav.gap<1e-6)
    assert.ok(Math.abs(nav.remain-(line.length-d))<1e-6)
    if(!nav.inside)assert.equal(line.locate(p,yaw+Math.PI,5).kind,'reverse')
    samples++
  }
  for(const bend of line.bends){
    for(const [prior,kind] of [[30,'soon'],[5,'turn']]){
      const [p,yaw]=position(bend.at-prior),nav=line.locate(p,yaw,6)
      assert.equal(nav.kind,kind)
      assert.equal(nav.direction[0],bend.angle<0?'左':'右')
    }
  }
  assert.equal(line.locate(...position(line.length-23),4).kind,'slow')
  assert.equal(line.locate(...position(line.length-6),2).kind,'stop')
  assert.equal(line.locate([999,0,999],0,4).kind,'off')
}
assert.deepEqual(Object.keys(pages).sort(),[...ids].sort())
for(const id of ids){
  const page=pages[id]
  assert.equal(page.length,3)
  assert.ok(page.every(line=>line.length>8&&!/[<>]/.test(line)))
  const state={finding:[false,false],trial:[false,false],tested:[false,false],grips:[false,false],sorted:[],stored:[false,false,false],
    taps:[],recording:true,stage:0,index:3,found:0,exit:-1,escaped:-1,heard:id==='jetty'?-2:0}
  const lines=advice(id,state)
  assert.equal(lines.length,2)
  assert.ok(lines.every(line=>line.length>=8&&!/undefined|NaN|翻阅字条，T/.test(line)),id)
  assert.notEqual(lines[0],lines[1])
  if(id!=='names')assert.notEqual(retry(id,{}),'重新进入现场',id)
}
assert.ok(advice('scale',{escaped:2,finale:{tied:true}})[1].includes('寄包台'))
assert.ok(advice('scale',{escaped:-1,shoe:true,off:true,valid:true})[1].includes('白灯'))
assert.ok(advice('parcel',{exit:-1,outlets:1})[1].includes('四秒'))
assert.ok(advice('parcel',{exit:-1,outlets:2})[1].includes('退底联'))
assert.ok(advice('parcel',{exit:12,back:true,inside:true})[1].includes('S'))
assert.notEqual(retry('scale',{outside:true}),retry('scale',{shoe:true}))
console.log('Navigation and casebook passed:',samples,'lane positions, 8 bends, 4 stops and 24 two-stage hints')
const {fieldActions,touchCopy}=m.exports
const actions=(site,prompt)=>{
 const layout=fieldActions(site,prompt)
 return Object.fromEntries([...layout.primary,...layout.choices])
}
for(const [id,verb,expected] of [
 ['parcel','E　拿蓝线盒　·　Q　看红线盒',{e:'拿蓝盒',q:'看红盒'}],
 ['parcel','E / Q　放回红线盒',{e:'放回红盒',q:'放回红盒'}],
 ['parcel','E　说没取到　·　1　给她看姓名　·　Q 翻面　·　2 回拨林夏',{e:'说没取到',q:'翻面',1:'给她看姓名',2:'回拨林夏'}],
 ['parcel','Q 挂断',{q:'挂断'}],
 ['parcel','E 接听　·　Q 挂断',{e:'接听',q:'挂断'}],
 ['parcel','先别走，留意出库次数',{}],
 ['scale','走到秤面正中　·　E 读饭罐下的字',{e:'读字条'}],
 ['scale','E 拿走号纸　·　Q 跺脚　·　1 继续道谢',{'1':'继续道谢',e:'拿走号纸',q:'跺脚'}],
 ['hotel','E 敲柜门　·　Q 翻牌　·　1 挂牌　·　2 拧锁',{1:'挂牌',2:'拧锁',e:'敲柜门',q:'翻牌'}],
 ['switchboard','E 敲一下　·　2 至 5 下　·　Q 放带',{e:'敲一下',q:'放带'}],
 ['shadow','E 换灯　·　Q 让林夏动一下　·　影子跟谁　1 林夏　2 许禾',{e:'换灯',q:'叫林夏动',1:'林夏',2:'许禾'}],
 ['names','等一等　·　别替她答到',{e:'记下'}],
 ['carbon','Q 翻面　·　1 / 2 选行　·　E 抽底纸',{q:'翻面',e:'抽底纸',1:'上一行',2:'下一行'}],
 ['deposition','Q 听原话　·　1、2、3 换联　·　E 交还',{q:'听原话',e:'交还',1:'第一联',2:'第二联',3:'第三联'}]
])assert.deepEqual(actions(id,verb),expected,id)
assert.match(advice('parcel',{call:'incoming'})[1],/挂断/)
assert.equal(fieldActions('jetty','').aim,'朝桥尾')
assert.equal(fieldActions('feedback','').aim,'换音箱')
for(const words of ['读完按 R 或 Esc 回去','五秒内按 E 拉人','按 W 起步','走到左前门，按 F 坐进驾驶位','T 转向　·　E 查看　·　R 守则　·　G 提示','W + Shift 沿坡跑']){
 assert.equal(touchCopy(words,false),words)
 assert.doesNotMatch(touchCopy(words,true),/\b[A-Z]\b|WASD|Esc|Shift/)
}
assert.equal(touchCopy('<b>登记 04</b>　2 至 5 下',true),'<b>登记 04</b>　2 至 5 下')
console.log('Touch controls, alternate choices and keyboard prompts passed')
