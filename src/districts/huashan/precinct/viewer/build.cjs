// SPDX-License-Identifier: MIT
// node build.cjs [input.glb] [output.html]
// Set HUASHAN_NODE_MODULES to a node_modules directory with three and esbuild.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const roots = [
  process.env.HUASHAN_NODE_MODULES, path.resolve(__dirname,'node_modules'),

  path.resolve(__dirname,'../../../../../models/xiyuan/node_modules'),
].filter(Boolean);
const modules = roots.find(dir => ['three','esbuild'].every(m => fs.existsSync(path.join(dir,m,'package.json'))));
if (!modules) throw Error('请用 npm install --no-save three@0.180.0 esbuild 安装本地依赖，或设置 HUASHAN_NODE_MODULES。');
const esbuild = require(path.join(modules,'esbuild'));
const read = (file) => fs.readFileSync(path.resolve(__dirname,file),'utf8').trim();
function pack(input = path.join(__dirname,'../Huashan.glb'), output = path.join(__dirname,'../华山漫游.html')) {
  const buffer = fs.readFileSync(input);
  if (buffer.toString('ascii',0,4) !== 'glTF' || buffer.readUInt32LE(4) !== 2 ||
      buffer.readUInt32LE(8) !== buffer.length || buffer.toString('ascii',16,20) !== 'JSON')
    throw Error('文件不是有效的 GLB 2.0 数据。');
  const info = JSON.parse(buffer.toString('utf8',20,20+buffer.readUInt32LE(12)));
  for (const item of [...(info.images || []), ...(info.buffers || [])])
    if (item.uri && !item.uri.startsWith('data:')) throw Error('GLB 内存在外部素材链接，请把素材打入 GLB。');
  for (const ext of info.extensionsRequired || [])
    if (['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu'].includes(ext))
      throw Error('当前查看器需要标准 GLB，请关闭编码器后再导出。 ' + ext);
  const build = esbuild.buildSync({
    absWorkingDir:__dirname, entryPoints:['viewer.js'], bundle:true, write:false,
    alias:{three:path.join(modules,'three')}, format:'iife', charset:'utf8',
    platform:'browser', minify:true, target:'es2020', legalComments:'inline'
  });
  const escape = str => str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const js = build.outputFiles[0].text.replace(/<\/script/ig,'<\\/script');
  const licenses = ['three.js r' + JSON.parse(read(path.join(modules,'three/package.json'))).version.split('.')[1],
    read(path.join(modules,'three/LICENSE')), 'esbuild', read(path.join(modules,'esbuild/LICENSE.md'))].join('\n\n');
  const packed = zlib.gzipSync(buffer,{level:6});
  const html = read('index.html').replace('<!-- PLATES -->',()=>JSON.stringify({views:JSON.parse(fs.readFileSync(path.join(path.dirname(input),'views.json'),'utf8')),images:Object.fromEntries(fs.readdirSync(path.join(path.dirname(input),'views')).filter(f=>f.endsWith('.jpg')).map(f=>[f.slice(0,-4),fs.readFileSync(path.join(path.dirname(input),'views',f)).toString('base64')]))})).replace('<!-- LICENSES -->',()=>escape(licenses))
    .replace('/* BUNDLE */',()=>js)
    .replace('<!-- GLB -->',()=>packed.toString('base64'));
  fs.mkdirSync(path.dirname(output),{recursive:true});
  fs.writeFileSync(output, html);
  console.log('GLB %s MB ｜ %s 节点 ｜ %s 材质 ｜ 网页 %s MB',
    (buffer.length/1048576).toFixed(2), info.nodes?.length, info.materials?.length, (Buffer.byteLength(html)/1048576).toFixed(2));
  console.log(path.resolve(output));
}
if (require.main === module) pack(...process.argv.slice(2,4).map(p=>path.resolve(p)));
module.exports={pack,modules};
