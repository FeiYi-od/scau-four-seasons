// SPDX-License-Identifier: MIT
// Offline checks against the shipped campus and generated airfield. Run with
// the same NODE_PATH as package.cjs. No GPU, browser or external images.
const {buildSync}=require('esbuild')
const fs=require('node:fs'),zlib=require('node:zlib'),path=require('node:path')
const assert=require('node:assert/strict')
const code=buildSync({stdin:{contents:`
 export * as T from 'three'
 export {campus,route} from './campus.js'
 export {addAirfield} from './airfield.js'
 export {createCollisions} from './collisions.js'
 export {start,stepFlight} from './physics.mjs'
 `,resolveDir:__dirname},bundle:true,write:false,platform:'node',format:'cjs',nodePaths:require('node:module').globalPaths})
const app={exports:{}}
new Function('module','exports','require',code.outputFiles[0].text)(app,app.exports,require)
const {T,campus,route,addAirfield,createCollisions,start,stepFlight}=app.exports
// campus() and addAirfield() use these APIs only to paint the colour maps.
// Geometry, seeded scenery layout and height samples all come from production.
const canvas=new Proxy({
 getContext(){return canvas},getImageData(){return {data:new Uint8Array(4)}},
 createLinearGradient(){return canvas}
},{get:(obj,k)=>obj[k]??(()=>{})})
global.document={createElement(){return canvas}}
global.createImageBitmap=async()=>({width:1,height:1,close(){}})
function unpack(file){
 const b=zlib.gunzipSync(fs.readFileSync(path.join(__dirname,file+'.bin.gz')))
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
}
const pose=(x,y,z,kind='z',other={})=>({x,y,z,kind,yaw:0,pitch:0,roll:0,speed:50,gear:kind==='f'?0:1,vs:0,...other})
const check=(hit,expect)=>{
 assert(hit,'contact missing: '+expect)
 assert.equal(hit.kind,expect,JSON.stringify(hit))
 assert(hit.t>=0&&hit.t<=1)
 assert(Math.abs(Math.hypot(hit.nx,hit.ny,hit.nz)-1)<1e-5)
 return hit
}
;(async()=>{
 const scene=new T.Group()
 const land=await campus(scene,unpack('plate'),unpack('site')),field=addAirfield(scene)
 console.time('index')
 const collision=createCollisions(land,field),{sweep,ray,ground,support}=collision
 console.timeEnd('index')
 const terrain={height:ground,ground,safe:field.safe,sweep,isWater:field.isWater}
 function travel(a,b,n){
    let prev=a
    for(let j=1;j<=n;j++){
       const next={...a,x:a.x+(b.x-a.x)*j/n,y:a.y+(b.y-a.y)*j/n,z:a.z+(b.z-a.z)*j/n}
       const hit=sweep(prev,next)
       if(hit)return hit
       prev=next
    }
    return null
 }
 for(const kind of ['f','u','z']){
    for(const mode of ['approach','start']){
       const m=start(kind,mode)
       const input=mode==='start'?{boost:true,altitudeHold:kind!=='f'}:{}
       for(let j=0;j<(mode==='start'?(kind==='f'?9:4):43)*90;j++){
          const prev={...m}
          if(mode==='start'&&kind==='f'&&m.speed>72)input.pull=1
          stepFlight(m,input,1/90,terrain)
          const h=sweep(prev,m)
          assert(!h&&!m.fault,JSON.stringify({kind,mode,t:j/90,h,m}))
       }
       assert.equal(m.grounded,mode==='approach')
       console.log(kind,mode,'PASS')
    }
 }
 const atlas=require('../../../engine/content/campus/atlas.json')
 if(atlas.layers?.some(r=>r.path==='campus/five.bin.gz')){
    // Probe the actual render mesh after quantisation. Ignore tree crowns
    // only for the vertical ray to small sheltered roofs, never for aircraft.
    for(const [site,x,z,y] of [
       ['piaoxiang73',1397,341,-16.1],['heyuan77',944.5,-344,-.1],
       ['house15',-725.8,86.5,12.5],['sanjiao89',-284,92.5,3.95],
       ['heishan90',-244.9,488.4,8.53]
    ]){
       const roof=check(ray({x,y:60,z},{x,y:ground(x,z),z},true),'building')
       assert(Math.abs(roof.y-y)<.08,site+' surface '+roof.y)
       console.log(site,'surface',roof.y.toFixed(2),'PASS')
    }
    for(const kind of ['z','u','f']){
       for(const [x,y,z,target] of [[-725.8,15.5,86.5,12.5],[944.5,3,-344,-.1],[-244.9,11.5,488.4,8.5]]){
          const m=Object.assign(start(kind,'start'),{mode:'manual',x,y,z,grounded:false,
             speed:kind==='f'?40:0,vs:-10,throttle:.15})
          stepFlight(m,{},.65,terrain)
          check(m.crash,'building')
          assert(m.fault&&m.crash.vy<0&&Math.abs(m.crash.y-target)<1.1)
          console.log(kind,'installed impact',x,m.crash.part,m.crash.y.toFixed(2),'PASS')
       }
    }
 }
 const south={yaw:-Math.PI/2}
 const tower=sweep(pose(-651,33,2025,'z',south),pose(-651,33,2154,'z',south))
 check(tower,'building');assert(tower.nz<-.95&&tower.t>.83&&tower.t<.91)
 assert(Math.abs(support(-651,2154,44)-43.45)<.01)
 assert(support(-651,2154)>47)
 const leg=ray({x:-651,y:33,z:2025},{x:-651,y:33,z:2154})
 check(leg,'building');assert(leg.nz<-.95)
 const wing=sweep(pose(-960,9,2112.45,'f'),pose(-920,9,2112.45,'f'))
 check(wing,'obstacle');assert(wing.part.includes('翼'))
 // A single step crosses the entire width of a narrow lamp post. Neither
 // endpoint intersects it. The wing or swept rotor alone extends far enough.
 assert(wing.t>.51&&wing.t<.58)
 const rotor=sweep(pose(-960,7,2110.2),pose(-920,7,2110.2))
 check(rotor,'obstacle');assert.equal(rotor.part,'主旋翼')
 assert.equal(sweep(pose(-960,7,2108),pose(-920,7,2108)),null)
 const tail=sweep(pose(-919,9,2117),pose(-938,9,2117))
 check(tail,'obstacle');assert.equal(tail.part,'尾旋翼')
 assert.equal(sweep(pose(-686,28,2154),pose(-674,28,2154)),null)
 const strike=sweep(pose(-1100,5,1900,'f',{roll:1.2}),pose(-1100,-1,1900,'f',{roll:1.2}))
 check(strike,'ground');assert(strike.part.includes('翼')&&strike.t>0&&strike.t<.8&&strike.ny>.99)
 const water=sweep(pose(0,3,4887,'z',{vs:-8}),pose(0,-1,4887,'z',{vs:-8}))
 check(water,'water');assert(Math.abs(water.y-.078)<.001)
 const ridge=ground(8000,-50168)
 assert(ridge>1000)
 check(sweep(pose(8000,ridge+5,-50168,'f'),pose(8000,ridge-3,-50168,'f')),'ground')
 const tree=sweep(pose(-1599.3,25,-482.5,'z',{vs:-8}),pose(-1599.3,1,-482.5,'z',{vs:-8}))
 check(tree,'tree')
 assert(Math.abs(support(-497,-6)-27.8)<.1)
 assert(ground(-497,-6)<5)
 for(const kind of ['z','u','f']){
    const from=pose(-577,20,-6,kind),to=pose(-497,20,-6,kind)
    const one=check(sweep(from,to),'building'),many=check(travel(from,to,120),'building')
    assert(Math.hypot(one.x-many.x,one.y-many.y,one.z-many.z)<.005)
    // End-to-end 90 Hz integration must stop at the facade and hand the
    // wreck animation the incident velocity before clearing powered flight.
    const m=Object.assign(start(kind),{mode:'manual',x:683,y:61,z:785,yaw:Math.PI/2,speed:kind==='f'?120:32})
    stepFlight(m,{altitudeHold:kind!=='f'},4,terrain)
    check(m.crash,'building')
    assert(m.fault&&m.crash.vz<-30&&m.speed===0&&m.z>712&&m.z<724)
    console.log(kind,'campus impact',m.crash.part,'PASS')
 }
 let count=0
 console.time('3000 tour steps')
 for(let i=0;i<3000;i++){
    const from=route.getPointAt(i/3000),to=route.getPointAt((i+1)/3000)
    if(sweep(pose(from.x,from.y,from.z),pose(to.x,to.y,to.z)))count++
 }
 console.timeEnd('3000 tour steps')
 assert.equal(count,0)
 console.log('real campus, airfield and flight collision PASS')
})().catch(e=>{console.error(e);process.exitCode=1})
