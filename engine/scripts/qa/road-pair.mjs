// SPDX-License-Identifier: MIT
// Compare real 960×996 WebGL frames at matching 90 Hz simulation ticks.
// Titles occupy a separate 84 px strip. Nothing overlays or crops the views.
import {spawnSync} from 'node:child_process'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {launch} from '../chrome.mjs'

const [left,right,out]=process.argv.slice(2)
assert.ok(left&&right&&out,'Supply the original panel folder, revised panel folder and output folder')
const cases=['xy.street-nside-blue','xy.street-nside']
const inputs=[],mix=[],sync=[]
mkdirSync(out,{recursive:false})
const browser=await launch()
try{
  const page=await browser.newPage()
  await page.route('**/*',r=>r.abort())
  for(const [i,trip] of cases.entries()){
    const path=root=>join(root,trip,'panel')
    const [a,b]=[left,right].map(root=>JSON.parse(readFileSync(join(path(root),'trace.json'))))
    for(const run of [a,b]){
      assert.deepEqual(run.errors,[])
      assert.deepEqual(run.viewport,{width:960,height:996})
    }
    assert.notEqual(a.first.version,b.first.version)
    assert.equal(a.rows.length,b.rows.length)
    const start=a.rows[0].tick
    for(const [frame,r] of a.rows.entries()){
      assert.equal(start+3*frame,r.tick)
      assert.equal(r.tick,b.rows[frame].tick)
    }
    assert.deepEqual(a.rows[0].fixed,b.rows[0].fixed)
    const title=await page.evaluate(mode=>{
      const el=document.createElement('canvas')
      el.width=1920;el.height=84
      const c=el.getContext('2d')
      c.fillStyle='#152128';c.fillRect(0,0,1920,84)
      c.textBaseline='middle'
      const write=(s,x,align,color,size,weight=500)=>{
        c.font=weight+' '+size+'px "PingFang SC","Microsoft YaHei",sans-serif'
        c.fillStyle=color;c.textAlign=align;c.fillText(s,x,43)
      }
      write('旧版',39,'left','#e7e5df',34,600)
      write('修正后',1881,'right','#bde9de',34,600)
      const title='西园湖西道  ·  '+mode
      write(title,928,'right','#f9fbfa',31)
      c.fillStyle='#52646d';c.fillRect(959,25,2,34)
      write('同步起步   1× 实速',991,'left','#c5d1d5',29)
      return el.toDataURL()
    },i?'步行':'骑行')
    const first=join(out,'bar-'+i+'.png'),n=a.rows.length
    writeFileSync(first,Buffer.from(title.split(',')[1],'base64'))
    for(const root of [left,right])inputs.push('-framerate','30','-i',join(path(root),'%04d.jpg'))
    inputs.push('-loop','1','-framerate','30','-i',first)
    const offset=i*3
    mix.push('['+offset+':v]['+(offset+1)+':v]hstack=inputs=2,format=yuv420p[world'+i+']',
      '['+(offset+2)+':v]format=yuv420p[title'+i+']',
      '[title'+i+'][world'+i+']vstack=inputs=2:shortest=1,trim=end_frame='+n+',setpts=PTS-STARTPTS[part'+i+']')
    sync.push({trip,frames:n,start,end:a.rows.at(-1).tick,original:a.first.version,updated:b.first.version})
  }
}finally{await browser.close()}
writeFileSync(join(out,'sync.json'),JSON.stringify(sync,null,2))
mix.push('[part0][part1]concat=n=2:v=1:a=0[out]')
const result=spawnSync('ffmpeg',['-v','error','-n',...inputs,'-filter_complex_threads','2','-filter_complex',
  mix.join(';'),'-map','[out]','-an','-c:v','libx264','-threads','4','-crf','16','-pix_fmt','yuv420p',
  '-movflags','+faststart',join(out,'西园湖西道 · 骑行与步行对照.mp4')],{stdio:'inherit'})
assert.equal(result.status,0)
