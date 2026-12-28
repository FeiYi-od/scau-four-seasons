// SPDX-License-Identifier: MIT
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),esbuild=require('esbuild')
const base=path.join(__dirname,'..')
const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(base,'../../engine')
const r=(...p)=>fs.readFileSync(path.join(...p))
const audio=['单响A','单响B','连响'].map(n=>r(__dirname,'小蓝车铃-'+n+'.wav').toString('base64'))
const files={rows:r(__dirname,'code.txt').toString().trim().split(/\s+/),body:zlib.gunzipSync(r(root,'public/models/player.bin.gz')).toString('base64'),model:r(base,'blue-whale.glb').toString('base64'),sounds:audio}
esbuild.build({entryPoints:[path.join(__dirname,'app.mjs')],bundle:true,format:'iife',platform:'browser',target:'es2022',
  absWorkingDir:__dirname,write:false,minify:true,
  // Resolve Three.js from the same lockfile for the viewer and the engine's avatar.
  alias:{'three':'three','wushan-avatar':path.join(root,'src/view/avatar.ts')},plugins:[{name:'offline',setup(b){
    b.onResolve({filter:/^embedded$/},args=>({path:args.path,namespace:'inline'}))
    b.onLoad({filter:/.*/,namespace:'inline'},()=>({contents:JSON.stringify(files),loader:'json'}))
  }}]}).then(res=>{
  const code=res.outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script')
  const credit=[r(__dirname,'NOTICE.txt'),r(root,'src/vendor/LICENSES.txt')].join('\n')
  fs.writeFileSync(path.join(base,'蓝鲸号试骑.html'),r(__dirname,'page.html').toString().replace('/*PACK*/',()=>code).replace('</html>',()=>'<!--\n'+credit+'\n--></html>'))
  console.log('Bundled',code.length)
})
