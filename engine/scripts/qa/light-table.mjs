// SPDX-License-Identifier: MIT
// Feed this tool two matched exterior passes. An optional second pair
// adds the portrait viewport without cropping any landscape plate.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {isDeepStrictEqual} from 'node:util'

const catalogue=[
  ['path','创客空间 · 门廊','从门外看灯下的座椅与花盆。'],
  ['desk','泰山 · 创客空间','看字标、前台灯带和木饰的明暗变化。'],
  ['prints','创客空间 · 版画','花叶纹样分别装进现场原有的画框。'],
  ['sunTrail','紫荆路 · 晨光','看清晨阳光怎样穿过树冠，落到路面。'],
  ['lobbySun','华山 · 中庭','沿原树枝重新分布叶群，保留树干与树池。'],
  ['bed','信息楼 · 花池','叶片从土壤中长出，花池边缘有一道窄窄的压顶。'],
  ['veil','信息楼 · 弧窗','留意曲面上每一格玻璃反射的天光。'],
  ['reading','信息楼 · 入夜','看窗后明暗与白天同一处外墙的变化。'],
  ['greenway','宁荫湖 · 斜阳','沿着树冠间隙看向水面，比较树荫里的散射光。'],
  ['radiance','湖畔 · 楼群','背景体块按连续墙面排窗，楼层跨越分区边缘。'],
  ['closeBays','湖畔 · 近窗','靠近外墙，比较窗框、窗台与墙面的阴影。'],
  ['bayNight','湖畔 · 夜窗','楼层和窗位不变，天黑后部分房间亮灯。'],
  ['q37','启林南 · 37 栋','内院各层的灯分别照亮本层的檐底与栏杆。'],
  ['gallery','启林南 · 31 栋','看灯光沿着走廊衰减，保留室外的蓝色天光。'],
  ['stairLake','鄱阳湖 · 台阶','从路灯下看向台阶，检查两侧暗部。'],
  ['gateGlobe','东门 · 灯柱','比较球灯附近的柱身、地面与树影。']
]
const web=process.argv.includes('--web')
const dirs=process.argv.slice(2).filter(arg=>arg!=='--web')
const path=resolve(process.env.QA_OUT||'local/light-table','index.html')
assert(dirs.length===2||dirs.length===4,
  'light-table.mjs before after [portraitBefore portraitAfter] [--web]')
const passes=dirs.map(dir=>JSON.parse(readFileSync(join(dir,'report.json'),'utf8')))
const table=[]
for(const [key,title,caption] of catalogue){
  const rows=passes.map(pass=>pass.find(r=>r.key===key))
  if(!rows.some(Boolean))continue
  assert(rows.every(Boolean),'missing matching plate '+key)
  const record=rows[0]
  for(const [index,row] of rows.entries()){
    for(const k of ['place','hour','tick','weather','camera','actor'])assert(
      isDeepStrictEqual(row[k],record[k]),key+' / '+k+' mismatch at '+dirs[index])
    if(index%2)assert.deepEqual(row.viewport,rows[index-1].viewport,key+' / viewport')
    assert(index<2?row.viewport.width>row.viewport.height:row.viewport.height>row.viewport.width,key)
  }
  const time=new Date(Math.round(record.hour*60)*60000).toISOString().slice(11,16)
  const photos=dirs.map(dir=>'data:image/jpeg;base64,'+readFileSync(join(dir,key+'.jpg')).toString('base64'))
  table.push({key,title,caption,time,photos})
}
assert(table.length>0,'no matching plates, use QA_PANES=1')
mkdirSync(dirname(path),{recursive:true})
if(web){
  for(const r of table)r.photos=r.photos.map(uri=>{
    const bytes=Buffer.from(uri.slice(uri.indexOf(',')+1),'base64')
    const name=createHash('sha256').update(bytes).digest('hex').slice(0,24)+'.jpg'
    writeFileSync(join(dirname(path),name),bytes)
    return './'+name
  })
}
const template=readFileSync(new URL('./light-table.html',import.meta.url),'utf8')
const data=JSON.stringify(table).replaceAll('<','\\u003c')
writeFileSync(path,template.replace('/*frames*/[]',()=>data))
console.log('Light table',table.length,'scenes',dirs.length/2,'viewports',path)
