// SPDX-License-Identifier: MIT
/* 在雪风号目录执行 node 前端/build.cjs 即可离线打包。 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const frontend = __dirname;
const esbuild = require('esbuild');
const modules = path.dirname(path.dirname(path.dirname(require.resolve('three'))));
const root = path.dirname(frontend);
const editions={mosaic:'打码版',original:'原旗版',red:'教官团红旗版',white:'教官团白旗版'};
const args=process.argv.slice(2);
const option=args.indexOf('--lake');
const site=option<0?null:path.resolve(args[option+1]||path.join(root,'湖上试航','build'));
if(site)args.splice(option,2);
const asked=args.filter(x=>Object.hasOwn(editions,x.slice(2))&&x.startsWith('--'));
if(asked.length>1||args.some(x=>x!=='--check'&&!asked.includes(x)))throw Error('使用 --mosaic / --original / --red / --white 之一');
const choice=asked[0]?.slice(2)||'mosaic',label=editions[choice];
if(site&&choice!=='mosaic')throw Error('湖上试航只使用默认打码版。');
const dir=choice==='mosaic'?root:path.join(root,label);
const check=process.argv.includes('--check');
const dest = site?path.join(site,check?'试航巡检.html':'雪风号湖上试航.html'):check?path.join(frontend,'巡检.tmp.html'):path.join(dir,'雪风号.html');
const source = file => fs.readFileSync(path.join(frontend,file),'utf8');
const bundle = esbuild.buildSync({
  entryPoints: [path.join(frontend,'viewer.js')],
  nodePaths: [modules], define:{__CHECK__:String(check)},
  loader:{'.mp3':'base64','.pcm':'base64'},
  format: 'iife', platform: 'browser', target: ['es2021'],
  charset: 'utf8', bundle: true, minify: true, write: false,
  legalComments: 'inline'
}).outputFiles[0].text;
function pack(file) {
  const bytes = fs.readFileSync(path.join(dir, file));
  if(bytes.readUInt32LE(0)!==0x46546C67 || bytes.readUInt32LE(4)!==2 ||
     bytes.readUInt32LE(8)!==bytes.length) throw new Error('GLB 文件不完整 '+file);
  const doc = JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString('utf8'));
  if([...(doc.buffers||[]),...(doc.images||[])].some(item=>item.uri&&!item.uri.startsWith('data:')))
    throw new Error('需先将外部素材嵌入 GLB '+file);
  const edition=doc.nodes.find(n=>n.name==='Ensign')?.extras?.edition;
  if(edition!==choice)throw Error('旗面版本不匹配');
  const names=new Set(doc.nodes.map(n=>n.name));
  for(const id of ['M1','M2',...Array.from({length:21},(_,i)=>'A'+String(i+1).padStart(2,'0'))]){
    const prefix='Rig_'+id;
    if(!names.has(prefix)||!names.has(prefix+'_Yaw'))throw Error(file+' 缺少炮座 '+id);
    const bars=id.startsWith('M')?2:Number(id.slice(1))<=5?3:1;
    for(let i=1;i<=bars;i++)for(const node of ['Pitch','Slide','Tip'])
      if(!names.has(prefix+'_'+node+i))throw Error(file+' 缺少节点 '+prefix+'_'+node+i);
  }
  for (const [start,count] of [['Seat_',5],['Door_',4],['Shell_Slide_',8],['Shell_Screw_',2],['Helm_Wheel',1],['Shell_Rudder',1],['Helm_Indicator',1]]) {
    if([...names].filter(n=>n.startsWith(start)).length!==count)throw Error('交互节点缺失 '+start);
  }
  const result = zlib.gzipSync(bytes,{level:6});
  console.log(file, (bytes.length/1048576).toFixed(1)+' MiB → gzip '+(result.length/1048576).toFixed(1)+' MiB');
  return result.toString('base64');
}
const license = fs.readFileSync(path.join(modules,'three/LICENSE'),'utf8');
let template = source('viewer.html');
if(site){
  const load=name=>fs.readFileSync(path.join(site,name));
  const lake=JSON.parse(load('lake.json')),shape=JSON.parse(load('shape.json'));
  const hash=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,'雪风号.glb'))).digest('hex');
  if(lake.key!=='hongze'||lake.shipSHA256!==hash)throw Error('请用当前打码版 GLB 重建洪泽湖数据');
  const payload=(id,type,data)=>'<script type="'+type+'" id="'+id+'">'+data+'</script>';
  const extra=payload('survey','application/json',JSON.stringify({lake,shape}).replaceAll('<','\\u003c'))
    +['scenery','plate'].map(id=>payload(id,'application/octet-stream',load(id+'.bin.gz').toString('base64'))).join('');
  const credit=load('CREDITS.txt').toString('utf8').replaceAll('&','&amp;').replaceAll('<','&lt;');
  template=template.replace('<script>/* PROGRAM */',()=>extra+'<script>/* PROGRAM */')
    .replace('<title>雪风号','<title>雪风号 · 洪泽湖试航')
    .replace('海上试航使用独立虚拟海域。远岛和浮标用于观察航向。','洪泽湖仅有一艘原大打码舰。默认航向可直行约 55 米。接近岸边自动停车，可挂反向车钟驶离。')
    .replace('</dialog>',()=>'<details><summary>地图与素材署名</summary><pre style="white-space:pre-wrap">'+credit+'</pre></details></dialog>');
}
const [modes,hud]=source('aboard.html').split('<!-- HUD -->');
const html = template.replace('<title>雪风号','<title>雪风号 · '+label).replace('1945 年春</div>','1945 年春 · '+label+'</div>').replace('/* STYLES */',()=>source('viewer.css')+'\n'+source('aboard.css'))
    .replace('<!-- MODES -->',()=>modes).replace('<!-- CONTROLS -->',()=>hud)
    .replace('/* PROGRAM */',()=> '/*\n'+license+'\n*/\n'+bundle)
    .replace('%%MODEL%%',()=>pack('雪风号.glb'));
fs.writeFileSync(dest,html,'utf8');
console.log(dest, (Buffer.byteLength(html)/1048576).toFixed(1)+' MiB');
