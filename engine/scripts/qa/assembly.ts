// SPDX-License-Identifier: MIT
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
import {gunzipSync} from 'node:zlib'
import {build as bundle} from 'esbuild'
import {ready} from '../../src/kernel/physics'
import {compile} from '../../src/content/compiler'
import {assemble,inspect as probe,play as travel,type Assembly,type Route} from './assembly/fixture'
export {assemble,levels,preview} from './assembly/fixture'
export const build=(a:Assembly)=>compile([{file:'section.json',data:a.pack}],'section')
export const inspect=(a:Assembly)=>probe(a,build(a))
export const play=(a:Assembly,route:Route)=>travel(a,route,build(a))

async function page(grade:number,storey:number){
  const entry=(file:string)=>fileURLToPath(new URL('assembly/'+file,import.meta.url))
  const body=gunzipSync(readFileSync(new URL('../../public/models/player.bin.gz',import.meta.url))).toString('base64')
  const js=await bundle({entryPoints:[entry('replay.ts')],bundle:true,write:false,minify:true,
    target:'es2022',define:{GRADE:String(grade),STOREY:String(storey),BODY:JSON.stringify(body)}})
  const code=js.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
  return readFileSync(entry('section.html'),'utf8').replace('<!-- player -->',()=>'<script>'+code+'</script>')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  await ready()
  const grade=Number(process.env.GRADE??.12),storey=Number(process.env.STOREY??3.24),a=assemble(grade,storey)
  const out=process.env.QA_OUT??'local/section'
  const data={metrics:inspect(a),tracks:(['walk','drive','down','edge'] as const).map(m=>play(a,m))}
  mkdirSync(out,{recursive:true})
  for(const [id,q] of Object.entries({section:a.pack,levels:a.patches,measurements:data}))
    writeFileSync(resolve(out,id+'.json'),JSON.stringify(q,null,2)+'\n')
  console.log(JSON.stringify(data,null,2))
  assert.deepEqual(data.metrics.issues,[])
  for(const t of data.tracks){
    const upper=t.route==='edge'||t.route==='walk'
    assert(!t.recovered&&!t.air&&Math.abs(t.end[1]-(upper?a.well.top:a.well.bottom))<.02,t.route)
    assert(t.route==='edge'?t.stopped.includes('guard.end'):!t.stopped.length,t.route)
    assert(t.parts.includes(t.route==='edge'?'upper.entry':t.route==='walk'?'upper.landing':'lower.entry'),t.route)
  }
  writeFileSync(resolve(out,'section.html'),await page(grade,storey))
}
