// SPDX-License-Identifier: MIT
// Original noise transients and looped rotor wash. Run with node bake-sfx.mjs [ffmpeg].
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const ff=process.argv[2] || 'ffmpeg'
let seed=365478
const noise=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2147483648)-1
const rate=44100
for(const [name,seconds,decay,cut] of [['gunshot',.65,14,.26],['cannon',1.6,5,.09],['explosion',2.6,3,.035],['heli',3,0,.055]]){
 const samples=new Float32Array(Math.round(rate*seconds))
 let bass=0,body=0
 for(let i=0;i<samples.length;i++){
  const t=i/rate,n=noise()
  bass+=.018*(n-bass)
  body+=cut*(n-body)
  const wash=.15+.85*Math.max(0,Math.sin(2*Math.PI*18*t))**2
  const v=decay ? Math.min(1,t*3000)*(n*.61*Math.exp(-93*t)+body*2*Math.exp(-decay*1.6*t)+bass*3.8*Math.exp(-decay*t)) :
    (body*.75+bass*1.3)*wash*Math.min(1,t*400,(seconds-t)*400)
  samples[i]=Math.tanh(v)*.88
 }
 const run=spawnSync(ff,['-hide_banner','-loglevel','error','-y','-f','f32le','-ar',String(rate),'-ac','1','-i','pipe:','-c:a','libvorbis','-q:a','4',fileURLToPath(new URL('./assets/sfx/'+name+'.ogg',import.meta.url))],{input:Buffer.from(samples.buffer),windowsHide:true})
 if(run.error||run.status)throw run.error||new Error(run.stderr.toString())
}
