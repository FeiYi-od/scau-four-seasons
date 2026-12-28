// Offline checks for the story layer. No browser, http server or file output.
const assert = require('node:assert/strict')
const path = require('node:path')
const engine = path.resolve(process.env.ENGINE_ROOT || path.join(__dirname, '../..'))
const {buildSync} = require(path.join(engine,'node_modules/esbuild'))
const source = `export {Group,Mesh} from 'three'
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
