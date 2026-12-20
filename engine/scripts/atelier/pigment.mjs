// SPDX-License-Identifier: MIT
// Bake brush colour in metric bind space. Front-right brow & cheek and the
// profile pinna have disjoint islands. Eye whites, pupils and the opening
// of the lips are independent surfaces. Albedo follows the sculpt, never the view.
import {horizon} from './horizon.mjs'
import {launch} from '../chrome.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
export const width=256,height=352
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
async function sample(page,name,debug){
  const root='art/atelier/'+name
  const guide=JSON.parse(readFileSync(root+'.guides.json','utf-8'))
  const png=readFileSync(root+'.png')
  if(guide.digest&&createHash('sha256').update(png).digest('hex')!==guide.digest)
    throw Error('Turnaround and guides disagree • '+name)
  const raw=await page.evaluate(async (data)=>{
    const pic=new Image()
    pic.src='data:image/png;base64,'+data
    await pic.decode()
    if(pic.width!==2172||pic.height!==724)throw Error('Expected three 724px orthographic panels')
    const c=document.createElement('canvas');c.width=pic.width;c.height=pic.height
    const g=c.getContext('2d');g.drawImage(pic,0,0)
    const b=g.getImageData(0,0,c.width,c.height).data
    let str=''
    for(let i=0;i<b.length;i+=16384)str+=String.fromCharCode(...b.subarray(i,i+16384))
    return btoa(str)
  },png.toString('base64'))
  const data=Buffer.from(raw,'base64')
  const rgb=(x,y)=>{const i=(y*2172+x)*4;return [data[i],data[i+1],data[i+2]]}
  const male=name==='lin'||name==='jun',out=Buffer.alloc(width*height*4,Buffer.from([234,178,149,0]))
  const [cx,cy,cz]=guide.centres
  const s=guide.pixelsPerMm
  if(debug)for(const [x,y]of [[0,50],[0,27],[36,21],[39,19],[22,12],[34,-10],[0,-18],[53,-28],[35,-42],[14,-31],[0,-36],[8,-43],[0,-52],[0,-66],[0,-72],[0,-82],[0,-94],[20,-89]]){
    console.log(name,x,y,rgb(Math.round(cx+x*s),Math.round(cy-y*s)).join('/'))
  }
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const ear=i>=144
    const px=ear?i-144+1080:cx+i
    const py=j+216
    const x=i/s,y=(cy-py)/s,z=(cz-px)/s
    let gain=0
    function region(x,y,a,b){return smooth(1,.66,(x/a)**2+(y/b)**2)}
    if(ear){
      gain=region(z+80,y+22,24,25)*smooth(1079,1088,px)*smooth(1190,1185,px)
      if(!gain)continue
    }else{
      const skin=region(x,y-4,59,42)
      const lower=region(x,y+48,61,47)
      const jaw=region(x,y+88,29,16)
      const brow=region(x-34,y-20,26,17)
      gain=Math.max(skin,lower,jaw,brow)*smooth(63,57,x)*smooth(40,32,y)
      if(y>0){
        gain*=smooth(male?26.3:32,male?24.1:28,y)
        gain*=smooth(male?58:59,male?55:56,x)
      }
      // Eye apertures are independent animated surfaces. Preserve only
      // the pigment of the socket, fold, tear trough and malar region.
      const dy=male?(y+.88):(y+.77)
      const lens=Math.hypot((x-32)/19.8,(dy-(x-31)*.095)/(male?6.67:8.84))
      gain*=smooth(.98,1.19,lens)
      // Keep the painted colour of the lip cushions; the inner fold is
      // a real occluded surface, not a dark, painted slit.
      if(y<-47&&x<34){
        const [seam,span]=guide.lip
        const k=Math.min(1,i/span),j=(py-seam+(male?7:7.4)*k*k)
        if(Math.abs(j)<1.74&&k<.94)gain*=smooth(.08,1.69,Math.abs(j))
      }
      if(!gain)continue
    }
    const col=rgb(px,py)
    // Reject non-skin pixels near the temple and the hair above the ear.
    if((ear||i/s>55.8)&&col[0]<127)gain=0
    if(!ear&&name==='ning'&&y>10)gain*=smooth(59,53,x)
    if(gain<=.001)continue
    const k=(j*width+i)*4
    for(let n=0;n<3;n++)out[k+n]=col[n]&254
    out[k+3]=Math.round(255*gain)
  }
  return out
}
export async function bake(geom,out){
  const chrome=await launch()
  try{
    const page=await chrome.newPage()
    const faces=await Promise.all(['qiao','lin','ning','jun'].map(n=>sample(page,n,process.argv.includes('--inspect'))))
    if(geom.toString('ascii',0,4)!=='WSFC'||geom.readUInt16LE(4)!==4)
      throw Error('Expected the four topology cages without colour')
    const data=Buffer.concat([geom,horizon(geom),...faces])
    data.writeUInt16LE(6,4)
    writeFileSync(out,gzipSync(data,{level:9}))
  }finally{await chrome.close()}
}
if(process.argv[1]?.endsWith('pigment.mjs')){
  const [, ,input,out]=process.argv
  if(!input||!out||input===out)throw Error('pigment.mjs <geometry.gz> <model.gz> [--inspect]')
  await bake(gunzipSync(readFileSync(input)),out)
}
