// Offline checks for the story layer. No browser, http server or file output.
const assert = require('node:assert/strict')
const path = require('node:path')
const engine = path.resolve(process.env.ENGINE_ROOT || path.join(__dirname, '../..'))
const {buildSync} = require(path.join(engine,'node_modules/esbuild'))
const source = `export {trace4} from './src/checkout'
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
