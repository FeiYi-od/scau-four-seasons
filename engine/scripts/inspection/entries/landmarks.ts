// SPDX-License-Identifier: MIT
// Run after locations.py and the signed stair export. The source survey
// stores only x/z/yaw. locations.py uses the soil until steps are mounted.
// Usage: node --import tsx scripts/inspection/entries/landmarks.ts [NEW.json]
import {readFileSync,writeFileSync} from 'node:fs'
import {compileAtlas} from '../../../src/content/compileAtlas'
import type {Vec} from '../../../src/content/schema'

const {surface}=compileAtlas('content/campus/atlas.json')
const catalog:{id:string;kind:string;p:Vec;target:Vec}[]=JSON.parse(readFileSync('content/campus/locations.json','utf8'))
const cm=(y:number)=>Math.round(y*100)/100
const changes=[]
for(const row of catalog){
  if(row.kind!=='outdoor')continue
  const [x,y,z]=row.p
  const steps=surface.levels(x,z).filter(l=>l.id.startsWith('surface.architecture-steps-')&&cm(l.y)>y&&l.y-y<.28)
  if(!steps.length)continue
  const {id,y:h}=steps[0]
  // A post, riser or adjacent floor may not relocate a landmark. Require
  // one full tread under both feet, and keep the original camera angle.
  const fixed=cm(h)
  if(steps.length!==1||[[.2,0],[-.2,0],[0,.2],[0,-.2]].some(([dx,dz])=>
    !surface.levels(x+dx,z+dz).some(l=>l.id===id&&cm(l.y)===fixed)))
    throw Error('Review stair landing '+row.id)
  changes.push({id:row.id,tread:id,from:y,to:fixed})
  row.p[1]=fixed
  row.target[1]=Math.round((row.target[1]+fixed-y)*1e4)/1e4
}
console.log(JSON.stringify(changes))
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(catalog,null,2)+'\n',{flag:'wx'})
else if(changes.length)throw Error('Rebuild outdoor landings into a new file')
