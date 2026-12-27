// SPDX-License-Identifier: MIT
const fs=require('node:fs'),path=require('node:path'),zip=require('node:zlib'),esbuild=require('esbuild')
const here=__dirname,read=p=>fs.readFileSync(path.join(here,p)),test=process.argv.includes('--test')
const local=!process.argv.includes('--duo')
const baked={plate:read('plate.bin.gz'),site:read('site.bin.gz')}
for(const [key,id] of (local?[['z','Z-20']]:[['u','UH-1H'],['f','F-16C']])){
 const b=read('../build/'+id+'.glb')
 if(b.readUInt32LE(0)!==0x46546c67||b.readUInt32LE(8)!==b.length)throw Error('bad glb')
 const doc=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)))
 if(doc.images.some(i=>i.uri)||!doc.animations.length)throw Error('incomplete asset')
 baked[key]=zip.gzipSync(b,{level:5})
}
if(!local)baked.gun=read('F16-burst.wav')
const code=esbuild.buildSync({entryPoints:[path.join(here,'viewer.js')],format:'iife',platform:'browser',target:['es2021'],bundle:true,minify:true,
  define:{__TEST__:String(test),__LOCAL__:String(local)},nodePaths:require('module').globalPaths,write:false,charset:'utf8',legalComments:'inline'}).outputFiles[0].text
const license=fs.readFileSync(path.join(path.dirname(require.resolve('three')),'../LICENSE'),'utf8')
const engineFiles=['LICENSE-MIT','LICENSING.md','src/vendor/LICENSES.txt','art/NOTICE.md',
 'content/campus/CREDITS.md','content/campus/LICENSE','content/campus/LICENSE-MIT']
const notice=[license,'Source: https://github.com/KevinYoung-Kw/scau-wushan/tree/main/models/wushan-flight',
 read('../MODELS.md'),...engineFiles.map(name=>read('../../../engine/'+name)),local?'':read('RECORDING.txt')]
 .join('\n\n').replaceAll('*/','* /').replace(/<\/script/gi,'< /script')
const data=JSON.stringify(Object.fromEntries(Object.entries(baked).map(([k,v])=>[k,v.toString('base64')])))
let html=read('index.html').toString()
if(local) html=html.replace(/<select id="type".*?<\/select>/,'<b id="type" style="padding:0 6px">直-20</b>').replace('飞越五山 ·','直-20 · 飞越五山 ·')
const page=html.replace('/* SCRIPT */',()=> '/*'+notice+'*/\nwindow.assets='+data+';\n'+code)
fs.writeFileSync(path.join(here,test?(local?'ztest.html':'test.html'):(local?'../build/飞越五山.html':'../build/双机展览.html')),page)
console.log('Offline',page.length,'bytes')
