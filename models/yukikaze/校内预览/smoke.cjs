// SPDX-License-Identifier: MIT
const {chromium}=require('playwright'),fs=require('fs'),path=require('path')
const layout=path.resolve(process.argv[2]||path.join(__dirname,'../湖上列阵/build/fleet.json'))
const survey=JSON.parse(fs.readFileSync(layout,'utf8'))
const port=Number(process.argv[3]||4187)
assertPort(port)
function assertPort(n){if(!Number.isInteger(n)||n<1||n>65535)throw Error('Invalid port')}
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--mute-audio']})
 try{
 const triangles={}
 for(const test of ['zhaoyang','hongze-actual','none']){
  const [id,mode='fit']=test.split('-')
  const p=await browser.newPage({viewport:{width:1580,height:940}})
  const errors=[],ship=[]
  p.on('pageerror',err=>{console.error('page',err.message);errors.push(err.message)})
  p.on('console',msg=>{if(msg.type()==='error')console.error('console',msg.text().slice(0,100))})
  p.on('response',r=>{if(r.url().endsWith('yukikaze.glb'))ship.push(r.status())})
  p.setDefaultTimeout(110000)
  await p.goto('http://127.0.0.1:'+port+'/?capture&size='+mode+(id==='none'?'':'&yukikaze=all'))
  await p.waitForFunction(()=>!!window.wushan?.frameFrom)
  const lake=survey.lakes.find(v=>v.key===(id==='none'?'zhaoyang':id))
  const data=lake[mode]||lake.fit
  const {centers,yaw}=data
  const [x,z]=centers.reduce((t,p)=>t.map((v,i)=>v+p[i]/centers.length),[0,0])
  const target=[x,lake.level+4,z],a=Math.cos(yaw),b=Math.sin(yaw)
  const eye=[x-44*a+99*b,lake.level+94,z+44*b+99*a]
  const result=await p.evaluate(async pose=>{
   const w=window.wushan
   w.frameFrom(pose)
   for(let i=0;i<12;i++){
    w.renderSteps(1)
    if(i===1||i===6)await w.warm()
    await new Promise(r=>setTimeout(r,150))
   }
   const {camera,metrics}=w.renderSteps(1)
   return [camera.eye,metrics.triangles,metrics.campus?.errors]
  },{target,eye,fov:41})
  console.log(test,result,ship)
  await p.screenshot({path:path.join(path.dirname(layout),'map-'+test+'.jpg'),quality:96})
  assert.deepEqual(errors,[])
  assert.deepEqual(ship,id==='none'?[]:[200])
  assert.deepEqual(result[2],[])
  triangles[id]=result[1]
  await p.close()
 }
 assert(triangles.zhaoyang > triangles.none + 900000 * survey.lakes.find(l=>l.key==='zhaoyang').fit.centers.length)
 assert(triangles.hongze > 900000 * survey.lakes.find(l=>l.key==='hongze').actual.centers.length)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
