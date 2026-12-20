// SPDX-License-Identifier: MIT
import {writeFileSync,realpathSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {compile} from '../../../../src/content/compiler'
import {loadSources} from '../../../../src/content/load'
import {ready} from '../../../../src/kernel/physics'
import {courses,walk} from '../walk'
import {world} from './model'

export function course(){
  const js=courses().find(c=>c.id==='js')!
  const entry=js.points.slice(0,62)
  if(entry.at(-1)?.join(',')!=='-696,24.29,-106')throw Error('jsrf-corridor-mismatch')
  const extension=[[42.67,37.62,24.29],[43.36,37.06,24.29],[44.25,37.50,24.29],[44.255,38.2,24.29],
    [44.255,42.61,26.255],[42.645,42.61,26.255],[42.645,38.12,28.22],[43.45,37.33,28.22],
    [43.45,35.4,28.22],[43.45,32.53,28.22],[51,32.53,28.22]]
  return {...js,id:'jsrf',zone:'第三教学楼 · 西梯至屋面',points:[...entry,...extension.map(([u,v,h])=>world(u,v,h))]}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
  const [root,file]=process.argv.slice(2)
  if(!file)throw Error('walk.ts STAGED_ROOT TRACE.json')
  const out=resolve(file)
  process.chdir(root)
  const def=compile(loadSources('campus'),'campus')
  await ready()
  const r=walk(def,course())
  const top=r.marks.filter(m=>m.stage==='outbound').at(-1)
  if(r.ok&&(!top?.support?.startsWith('surface.architecture-roof-205503549.')||
    !r.marks.some(m=>m.support?.startsWith('surface.jsrf-deck.')))){
    r.ok=false;r.error='unverified-roof'
  }
  writeFileSync(out,JSON.stringify({version:def.version,layers:def.atlas?.layers,...r}),{flag:'wx'})
  console.log({ok:r.ok,distance:r.distance,steps:r.steps,low:r.low,high:r.high,air:r.longestAir,top,error:r.error,last:r.marks.at(-1)})
  if(!r.ok)process.exitCode=1
}
