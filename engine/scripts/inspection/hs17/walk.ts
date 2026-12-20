// SPDX-License-Identifier: MIT
// Round trips from the original exterior entrance. Input goes to World,
// including all turns, door gaps and the reversal behind the last bed.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {campus,courses,walk} from '../ascent/walk'
import {ready} from '../../../src/kernel/physics'
import type {Vec} from '../../../src/content/schema'

const [dir,...only]=process.argv.slice(2)
if(!dir)throw Error('walk.ts OUTPUT_DIRECTORY [COURSE ...]')
const def=campus(false)
await ready()
mkdirSync(dir,{recursive:true})
type Dorm={id:string;points:Vec[];end:Vec}
type Site={id:string;approach:Vec[];branches:Record<string,Vec[]>}
const site=(JSON.parse(readFileSync('content/campus/corridors.json','utf8')) as Site[]).find(s=>s.id==='hs')!
const demos=JSON.parse(readFileSync(join(dir,'../demos.json'),'utf8')) as Dorm[]
const list=[...courses().filter(r=>r.id.startsWith('hs')),
  ...demos.map(r=>({id:r.id.includes('/')?'room-'+r.id.replaceAll('/','-'):r.id,zone:r.id,points:[...site.approach,...r.points.slice(1),r.end]})),
  ...Object.entries(site.branches).filter(([k])=>!k.endsWith('sky')).map(([key,points])=>(
    {id:key.slice(10),zone:key,points:[...site.approach,...points.slice(1)]}))]
const summary=[]
for(const c of list){
  if(only.length&&!only.includes(c.id))continue
  const {trace,...s}=walk(def,c)
  const at=s.marks.at(-1)!
  console.log(s.id,s.ok?s.steps:s.error,Math.round(s.distance)+'m',s.longestAir,'air',
    s.ok?'':{...at,obstacles:s.obstacles.slice(-2)})
  writeFileSync(join(dir,c.id+'.json'),JSON.stringify({version:def.version,...s,trace}))
  summary.push(s)
}
if(!summary.length)throw Error('Empty inspection')
writeFileSync(join(dir,'report.json'),JSON.stringify(summary,null,2))
if(summary.some(s=>!s.ok))process.exitCode=1
