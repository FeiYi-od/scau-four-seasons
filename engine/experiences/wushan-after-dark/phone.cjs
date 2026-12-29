// SPDX-License-Identifier: MIT
// Compile the same story as a function in the verified optional module.
// The campus supplies Three, Rapier, the resource directory and the shell.
// No executable URLs, eval, processed HTML, or runtime pack lookup.
const fs=require('node:fs'),path=require('node:path')
const compile=require('./build.cjs')
const local=p=>fs.readFileSync(path.join(__dirname,p))
const assets=['theme.ogg','breath.ogg','rain.ogg','horror.ogg','ghost-woman-in-white-dress.glb']
const shared={name:'night-host',setup(ctx){
 ctx.onResolve({filter:/^three$/},()=>({path:'graphics',namespace:'night'}))
 ctx.onResolve({filter:/^@dimforge\/rapier3d-compat$/},()=>({path:'physics',namespace:'night'}))
 ctx.onResolve({filter:/^three\/(addons|examples\/jsm)\/(loaders\/GLTFLoader|geometries\/RoundedBoxGeometry|utils\/BufferGeometryUtils)\.js$/},()=>({path:'graphics',namespace:'night'}))
 ctx.onLoad({filter:/.*/,namespace:'night'},a=>({contents:a.path==='physics'?'export default hostPhysics':'module.exports=hostGraphics'}))
 ctx.onLoad({filter:/[/\\]src[/\\]kernel[/\\]physics\.ts$/},a=>({loader:'ts',contents:fs.readFileSync(a.path,'utf8').replace('initialization??=R.init()','Promise.resolve()')}))
 ctx.onLoad({filter:/[/\\]src[/\\]app[/\\]assets\.ts$/},a=>({loader:'ts',contents:fs.readFileSync(a.path,'utf8').replace("payload:id=>document.getElementById(id)","payload:id=>hostDocument.getElementById(id)")}))
}}
function isolate(s){
 const sub=(a,b)=>{if(!s.includes(a))throw Error('night session: '+a);s=s.replace(a,b)}
 sub("status(82,'准备场地')","if(session.closed){endPrime();return}status(82,'准备场地')")
 sub("const capture=params.has('capture')","session.world=w;const capture=params.has('capture')")
 sub('const actors=prepareCast','session.view=view;const actors=prepareCast')
 sub("status(95,'绘制街景')","if(session.closed){endPrime();return}status(95,'绘制街景')")
 sub('const input=new Controls','if(session.closed){endPrime();return}const input=new Controls')
 sub('const night=await initNight','if(session.closed){endPrime();return}const night=await initNight')
 sub('function frame(t:number){','function frame(t:number){if(session.closed)return;')
 sub('Object.assign(window,{wushan:api})','if(session.closed)return;Object.assign(window,{wushan:api})')
 sub('console.error(e)','if(!session.closed)session.fail(e)')
 return s
}
module.exports=async function phone(){
 const files=await compile(isolate,shared)
 const code=files.find(f=>f.path.endsWith('.js')).text
 const css=local('src/style.css').toString()
 const media=Object.fromEntries(assets.map(name=>[name,local('assets/'+name).toString('base64')]))
 return [
   'export const style='+JSON.stringify(css),
   'const data='+JSON.stringify(media),
   'export function start(session,hostGraphics,hostDocument){',
   'const window=session.frame.contentWindow,document=window.document,self=window,globalThis=window;',
   'const location=new URL(hostDocument.baseURI);location.search="";location.hash="shuttle.taishan9";',
   'const history={replaceState(a,b,href){location.href=href}};',
   'const {Image,HTMLElement,HTMLCanvasElement,HTMLButtonElement,HTMLInputElement,Element,Node,Event,CustomEvent,KeyboardEvent,PointerEvent,ResizeObserver,MutationObserver,AbortController}=window;',
   'const requestAnimationFrame=window.requestAnimationFrame.bind(window),cancelAnimationFrame=window.cancelAnimationFrame.bind(window),addEventListener=window.addEventListener.bind(window),removeEventListener=window.removeEventListener.bind(window),matchMedia=window.matchMedia.bind(window);',
   'const setTimeout=window.setTimeout.bind(window),clearTimeout=window.clearTimeout.bind(window),setInterval=window.setInterval.bind(window),clearInterval=window.clearInterval.bind(window);',
   'const url=name=>{const bin=Uint8Array.from(atob(data[name]),x=>x.charCodeAt(0));const u=window.URL.createObjectURL(new Blob([bin],{type:name.endsWith("ogg")?"audio/ogg":"model/gltf-binary"}));session.media.push(u);return u};',
   'const Worker=class extends hostDocument.defaultView.Worker{constructor(...args){super(...args);session.workers.add(this);if(session.closed)this.terminate()}terminate(){session.workers.delete(this);super.terminate()}};',
   'const AudioContext=class extends window.AudioContext{constructor(...args){super(...args);session.audio.add(this);if(session.closed)this.close()}close(){session.audio.delete(this);return super.close()}};',
   'const Audio=function(name){const a=new window.Audio(url(name.slice(7)));session.sounds.push(a);return a};',
   'const fetch=(path,opts)=>session.closed?Promise.reject(new DOMException("closed","AbortError")):hostDocument.defaultView.fetch(typeof path==="string"&&path.startsWith("./assets/")?url(path.slice(9)):path,opts);',
   code,'}'
 ].join('\n')
}
