// SPDX-License-Identifier: MIT
// Confirm the receipt against a fresh compile, before any file is installed.
import {readFileSync,writeFileSync} from 'node:fs'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {staleFlight} from './flightSource'

const [base,regions,out]=process.argv.slice(2)
if(!out)throw Error('Expected overflight.json regions.json report.json')
const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'))
const d=compile(loadSources('campus'),'campus')
const reason=staleFlight(d,read(base),read(regions))
if(reason)throw Error('Changed aerial sources: '+reason)
writeFileSync(out,JSON.stringify({version:d.version,compatibility:d.compatibility,
  destinations:d.entities.filter(e=>e.anchor?.travel).length,anchors:d.entities.filter(e=>e.anchor).length,
  layers:d.atlas!.layers,upgrades:d.upgrades?.flatMap(r=>r.from).length??0},null,2)+'\n',{flag:'wx'})
