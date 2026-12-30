// SPDX-License-Identifier: GPL-3.0-only
// Use the mounted GLB and the flight-compatible campus surface. Start at
// the registered arrival, then drive both controllers by movement input only.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {compile} from '../../../../src/content/compiler'
import {loadSources} from '../../../../src/content/load'
import {surfaceFor} from '../../../../src/content/surface'
import {World} from '../../../../src/kernel/world'
import {ready} from '../../../../src/kernel/physics'
import {Ground} from '../../../../next/src/ground'
import {blank,Game} from '../../../../next/src/sim'

await ready()
const map=compile(loadSources('campus'),'campus')
const site=JSON.parse(readFileSync(new URL('site.json',import.meta.url),'utf8'))
const ground=surfaceFor(map)!
const arrival='district.piaoxiang73.arrival'
const file=map.models.piaoxiang73
assert(file && map.entities.some(e=>e.id===arrival && e.anchor?.travel))
assert.equal(createHash('sha256').update(readFileSync('public/'+file.path)).digest('hex'),file.sha256)
assert(ground.levels(site.entry[0],site.entry[2]).some(h=>h.id.includes('piaoxiang73') && Math.abs(h.y-site.entry[1])<.015))
for(const [id,,,,x,y,z] of site.trees){
  const p=Array.from(ground.trees.slice(id*6,id*6+3))
  assert.deepEqual(p.map(t=>Math.round(t*100)),[x,y,z],'tree '+id)
}
console.log('world',map.version,'model',file.sha256)

type XZ=[number,number]
type State=[number,number,number,boolean]
const entry:XZ=[site.entry[0],site.entry[2]]
const routes:Record<string,XZ[]>={
  avenue:site.road.slice(0,-1).reverse().map(([x,,z]:number[])=>[x,z]),
  // Retain the original 188244784.0 and 603105946.0 centre lines. Cross
  // both edges of the brick platform and pass completely through D01.
  junction:[[1392.97,335.76],[1392.97,339.76]],
  westBranch:[[1392.97,335.76],[1392.97,337.76],[1385.45,337.81]],
  west:[[1392.42,335.4],[1392.42,348.9],[1392.27,352.7],[1392.27,378.45]],
  motor:[[1399.42,335.4],[1399.42,349.5],[1398.06,355.7],[1397.36,378.45]],
  // E01 is a real rail at x=1402.3 from z=328.65. Approach around its north end.
  exit:[[1396.4,327.32],[1403.31,327.32],[1403.31,331.25],[1403.31,349.97],[1403.23,363.8]],
  canopy:[[1392.42,335.4],[1392.42,348.9],[1392.25,353.36],[1389.43,353.36],
    [1389.43,348.2],[1389.43,343.35]]
}
function walk(controller:string,read:()=>State,advance:(yaw:number,move:number)=>void){
  for(const [name,via] of Object.entries(routes)){
    let length=0,jump=0,ticks=0
    for(const [tx,tz] of [...via,...via.slice(0,-1).reverse(),entry]){
      let idle=0
      for(let j=0;j<2700;j++){
        const [x,y,z]=read()
        const distance=Math.hypot(tx-x,tz-z)
        if(distance<.105)break
        advance(Math.atan2(tx-x,tz-z),Math.min(1,distance*2.3))
        const [nx,ny,nz,onGround]=read()
        const step=Math.hypot(nx-x,nz-z)
        length+=step; jump=Math.max(jump,Math.abs(ny-y)); ticks++
        idle=step<.00025?idle+1:0
        if(!onGround||step>.18||jump>.23||idle>30||j===2699)
          throw Error(JSON.stringify({controller,name,tx,tz,x,y,z,nx,ny,nz,onGround,jump,idle}))
      }
    }
    for(let i=0;i<24;i++)advance(0,0)
    const [x,y,z]=read()
    assert(Math.hypot(x-entry[0],z-entry[1])<.23 && Math.abs(y-site.entry[1])<.035)
    console.log(controller,name,length.toFixed(1)+' m',ticks,'ticks, largest step',jump.toFixed(3))
  }
}
const world=new World(map)
try{
  world.run({type:'travel',id:arrival})
  world.advance(40)
  const a=world.actor
  assert(Math.hypot(a.p[0]-entry[0],a.p[2]-entry[1])<.15)
  walk('World',()=>[...a.p,a.grounded],(yaw,move)=>{
    world.request({type:'look',yaw:yaw-Math.PI,pitch:-.12})
    world.request({type:'move',forward:move,right:0,orient:'travel'})
    for(const ev of world.step())
      assert(!/^(command\.rejected|actor\.(travelled|recovered))$/.test(ev.type),ev.type)
  })
}finally{world.dispose()}

const floor=new Ground(ground,[],[],false)
try{
  const game=new Game(floor,undefined,undefined,false)
  const player=game.p
  const [x,y,z]=site.entry
  player.place({x,y,z});player.last=player.point();game.refresh()
  for(let i=0;i<24;i++)game.step(blank())
  walk('Next',()=>[player.x,player.y,player.z,player.grounded],(yaw,move)=>game.step({...blank(),yaw,move}))
}finally{floor.world.free()}
