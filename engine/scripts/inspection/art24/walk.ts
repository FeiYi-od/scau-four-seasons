// SPDX-License-Identifier: MIT
import {readFileSync} from 'node:fs'
import type {Vec} from '../../../src/content/schema'
import {ready} from '../../../src/kernel/physics'
import {campus,walk} from '../ascent/walk'

const d=campus(false)
const routes:Record<string,Vec[]>=JSON.parse(readFileSync(process.argv[2],'utf8'))
await ready()
for(const id of ['entry','foyer','court','gallery','balcony','terrace','landing']){
  const r=walk(d,{id,zone:'district.art24',points:routes[id]})
  if(!r.ok)throw Error(id+' '+r.stage+' '+r.error+' '+JSON.stringify(r.obstacles.slice(-2)))
  console.log(id,Math.round(r.distance*10)/10,'m',r.steps,'ticks',r.longestAir,'air')
}
