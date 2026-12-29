// SPDX-License-Identifier: GPL-3.0-only
// Read the actual centimetre terrain lattice, without loading the retired shell.
import {compile} from '../../../../src/content/compiler.ts'
import {loadSources} from '../../../../src/content/load.ts'
import {surfaceFor} from '../../../../src/content/surface.ts'
import {writeFileSync} from 'node:fs'
const s=surfaceFor(compile(loadSources('campus'),'campus'))
const x=900,z=-410,grid=[],trees=[]
for(let j=0;j<=102;j++){
  const row=[]
  for(let i=0;i<=111;i++)row.push(Math.round(s.height(i+x,j+z)*100))
  grid.push(row)
}
for(let i=0;i<s.trees.length;i+=6){
  const [a,b,c,w,h]=s.trees.subarray(i,i+5)
  if(a>=x&&a<x+111&&c>=z&&c<z+102)trees.push([i/6,a,b,c,w,h].map((v,k)=>k?Math.round(v*100):v))
}
if(!(s.height(947,-314)<-11.8&&s.height(947,-314)>-12.6))throw Error('Re-survey south street')
writeFileSync(process.argv[2],JSON.stringify({x,z,grid,trees}))
