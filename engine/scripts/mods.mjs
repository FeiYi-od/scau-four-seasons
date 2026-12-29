// SPDX-License-Identifier: MIT
// This compiler is the only source of executable capability. Its pinned
// directory is inside the integrity-checked engine, never a remote feed.
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {siteGzip} from './siteGzip.mjs'

export function validate(rows){
  const ids=new Set(),entries=new Set()
  for(const r of rows){
    if(!/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/.test(r.id)||r.id.length>63||ids.has(r.id)||
      !/^(0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/.test(r.version)||!['room','local','gear','solo','library'].includes(r.mode)||
      !/^[a-z][a-z0-9-]*$/.test(r.entry)||entries.has(r.entry)||!Array.isArray(r.requires)||
      r.touchControls!=null&&(typeof r.touchControls!=='string'||r.touchControls.length>=320)||
      !['title','summary','author','label','description','controls','icon'].every(k=>typeof r[k]==='string'&&r[k].length<320))
      throw Error('应用清单无效或重复 '+r.id)
    ids.add(r.id);entries.add(r.entry)
  }
  for(const r of rows){
    if(r.mode==='library'&&r.requires.length||new Set(r.requires).size!==r.requires.length||
      r.requires.some(id=>!rows.some(p=>p.id===id&&p.mode==='library')))
      throw Error('请声明独立共享组件 '+r.id)
  }
}

export async function buildMods({emit,manifest,def,defines={},disabled=[]}){
  const rows=JSON.parse(readFileSync('optional/catalog.json','utf8'))
  const entries=rows.filter(r=>!(r.entry==='convoy'&&disabled.includes('campus.collection')))
  validate(rows)
  const catalog=[]
  const {inventoryDefines,outingDefines}=await import('./outing/package.mjs')
  const scratch=mkdtempSync(join(tmpdir(),'outing-'))
  try{
    // Both aerial views must be derived from the same revision of the campus.
    const outing=defines.breakout??await outingDefines(scratch,def)
    for(const {entry,...item} of entries){
      const define=defines[entry]??(entry==='breakout'?outing:entry==='inventory'?inventoryDefines():{})
      const {outputFiles,metafile}=await build({
        entryPoints:['optional/'+entry+'/index.ts'],bundle:true,format:'iife',globalName:'pack',platform:'browser',
        target:['es2022','safari17','chrome118'],charset:'utf8',minify:true,write:false,metafile:true,
        outdir:scratch,define:{...define,__MODULAR__:'true'},legalComments:'inline',
        plugins:[
          ...(entry==='command'?[(await import('../optional/command/package.mjs')).commandPlugin(
            outing.__OUTING_SKYLINE__,def,manifest.files[manifest.maps.campus.overflight]
          )]:[]),
          ...(entry==='night'?[{name:'night-session',setup(ctx){
            ctx.onResolve({filter:/^\.\/session$/},()=>({path:'session',namespace:'night'}))
            ctx.onLoad({filter:/.*/,namespace:'night'},async()=>{
              const {default:compile}=await import('../experiences/wushan-after-dark/phone.cjs')
              return {contents:await compile()}
            })
          }}]:[]),
          {name:'shared-physics',setup(ctx){
            ctx.onResolve({filter:/^@dimforge\/rapier3d-compat$/},()=>({path:'physics',namespace:'engine'}))
            ctx.onLoad({filter:/.*/,namespace:'engine'},()=>({contents:'export default hostPhysics'}))
          }}
        ]
      })
      if(Object.keys(metafile.inputs).some(k=>k.includes('node_modules/three/')||k.includes('node_modules/@dimforge/'))||
        Object.values(metafile.outputs).some(f=>f.imports.length)||outputFiles.some(f=>!/[.](js|css)$/.test(f.path)))
        throw Error('应用必须复用宿主渲染和物理，且不能动态加载脚本 '+item.id)
      const js=outputFiles.find(f=>f.path.endsWith('.js')).text
      const css=outputFiles.find(f=>f.path.endsWith('.css'))?.text??''
      const data=Buffer.from('export default function(hostPhysics){\n'+js+'\nreturn {activate:pack.activate,css:'+JSON.stringify(css)+'}}')
      if(data.length>32*1024*1024)throw Error('应用超过解压上限 '+item.id)
      const payload=siteGzip(data,{level:9})
      const digest=createHash('sha256').update(payload).digest('hex')
      const path='campus/mod-'+entry+'.'+digest.slice(0,12)+'.gz'
      const ref=manifest.files[path]=emit(path,payload)
      catalog.push({...item,path,digest,bytes:ref.bytes,unpacked:data.length})
      console.log('Mod',item.id,ref.bytes,'bytes')
    }
  }finally{rmSync(scratch,{recursive:true,force:true})}
  return catalog
}
