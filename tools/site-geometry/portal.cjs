// SPDX-License-Identifier: MIT
// Free walking, angled exits, closed sides and the gallery above the new doorway.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib')
const here=path.resolve(__dirname,'../../web/source/web')
const read=x=>fs.readFileSync(path.join(here,x))
const src=x=>read('src/'+x+'.js').toString()
const {ground,con,land,buildings}=require(path.join(here,'tools/check_contacts.cjs'))
const renderer={land,lift:0,gymFloor:0}
const WalkMap=new Function(read('src/arena/walk.mjs').toString().replace(/^export\s+/gm,'')+'\nreturn WalkMap')()
const a=new Function('WalkMap','renderer','rideSurface',src('arena-surface')+'\nreturn arenaSurface')(WalkMap,renderer,ground)
a.load(JSON.parse(zlib.gunzipSync(read('arena-indoor.gz'))))
const navigation=src('navigation'),immersion=src('immersion')
const code2=[
'const rad=Math.PI/180;let rig=1,view=null,incident=null,leap=null,gaitPhase=0;let outsideMap=()=>false,bayHit=()=>false,enterSpill=(...args)=>{throw Error(args.join())};',
navigation.slice(navigation.indexOf('function direction('),navigation.indexOf('function showRig(')),
navigation.slice(navigation.indexOf('function translate('),navigation.indexOf('function dolly(')),
immersion.slice(immersion.indexOf('function groundAt('),immersion.indexOf('function bikeContact(')),
'return {put(x,y,z,yaw=180,pitch=0){aim([x,y,z+1.65],yaw,pitch)},peek(){let [x,y,z]=eyeAt();return [x,y,z-1.65,view[4],view[5]]},move:translate}'
].join('\n')
const driver=new Function('renderer','arenaSurface','rideSurface','contacts','buildings',code2)(renderer,a,ground,con,buildings)

const close=(x,y,d=1e-5)=>Math.abs(x-y)<d
const setup=(x,y,z,yaw,pitch=17)=>{a.leave();driver.put(x,y,z,yaw,pitch)}
const result={roundTrips:0,diagonalExits:0,interiorSideStops:0,freePorch:0,outsideStops:0,galleryStops:0,steps:0,errors:[]}
const move=(d)=>{
 const before=driver.peek()
 driver.move(d,0);result.steps++
 const p=driver.peek()
 assert(Math.hypot(p[0]-before[0],p[1]-before[1])<=Math.abs(d)+1e-7,'snapped position')
 assert(close(p[3],before[3])&&close(p[4],before[4]),'snapped orientation')
 return p
}
const floor=a.lift+.101
assert(close(floor,6.1675))
for(const x of [145.01,145.10,146.5,147.90,147.99])for(const d of [.05,.17,.37,.63]){
 const start=x===146.5?-502:-506.2
 setup(x,start,ground(x,start),180)
 let before=false,entered=0,left=0
 for(const sign of [1,-1])for(let n=0;n<Math.ceil((start+520)/d);n++){
  const p=move(sign*d)
  if(a.active!==before){if(a.active)entered++;else left++;before=a.active}
  if(p[1]< -510.8)assert(close(p[2],floor), 'north threshold altitude')
 }
 assert.equal(entered,1);assert.equal(left,1);assert(!a.active);assert(close(driver.peek()[1],start))
 result.roundTrips++
}
for(const side of [-1,1])for(const degrees of [12,20,35,45,61,75])for(const d of [.05,.16,.37,.63]){
 const x=146.5+side*1.49,y=-516.825
 a.leave()
 const z=a.enter(x,y,floor);assert(z!=null)
 driver.put(x,y,z,side*degrees,20)
 let exits=0,prev=true,glitch=false
 for(let i=0;i<Math.ceil(4.6/d/Math.cos(degrees*Math.PI/180));i++){
  const [u,v,h]=move(d)
  if(prev&&!a.active)exits++
  if(v< -513.701&&(!a.inside(u,v)||a.camera(u,v,h+1.65)!==2||!close(h,floor)))glitch=true
  prev=a.active
 }
 if(glitch||exits!==1||a.active||driver.peek()[1]< -513.65)result.errors.push({case:'oblique',side,degrees,d,glitch,exits,final:driver.peek()})
 result.diagonalExits++
}
for(const side of [-1,1])for(const v of [-516.70,-516.40,-515.40,-514.52,-513.90,-513.4,-512.8]){
 setup(146.5,v,floor,side*90)
 for(let i=0;i<40;i++)move(.15)
 const p=driver.peek()
 if(v< -513.7){
  if(!a.inside(p[0],p[1])||a.camera(p[0],p[1],p[2]+1.65)!==2)result.errors.push({case:'side',side,y:v,final:p})
  result.interiorSideStops++
 }else{
  assert(Math.abs(p[0]-146.5)>4.5,'porch blocked')
  result.freePorch++
 }
}
for(const x of [144.5,144.8,145,148,148.3,149]){
 setup(x,-512.8,floor,180)
 for(let i=0;i<35;i++)move(.15)
 assert(!a.active&&driver.peek()[1]>-514.1,'walked through exterior wall')
 result.outsideStops++
}
for(const x of [145.1,146.5,147.9]){
 setup(x,-506.22,buildings.ground(x,-506.22,11.7),180)
 for(let i=0;i<48;i++)move(.14)
 const [u,v,h]=driver.peek()
 assert(!a.active&&v>-509&&h>11.45&&a.mix(u,v)===0,'gallery crossed into lobby')
 result.galleryStops++
}
const errorGroups=result.errors.reduce((counts,{case:k})=>({...counts,[k]:(counts[k]||0)+1}),{})
console.log(JSON.stringify({...result,errors:errorGroups,first:result.errors[0],lift:a.lift,floor},null,2))
assert.equal(result.errors.length,0)
